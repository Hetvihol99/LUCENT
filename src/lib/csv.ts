import Papa from 'papaparse';
import type { Subscription, Transaction, TransactionType } from '../types/finance';
import { normalizeCategoryForType } from './categories';
import { paiseToCsvRupeeString, parseRupeeInputToPaise } from './currency';
import { compareDates, isValidLocalDate } from './dates';
import { generateOccurrencesInRange } from './subscriptions';

export const CSV_HEADER = ['date', 'type', 'category', 'amount', 'note'] as const;

/**
 * Protects against spreadsheet formula injection (=, +, -, @) on export.
 */
export function sanitizeCsvText(text: string): string {
  const safe = text ?? '';
  if (/^[=+\-@]/.test(safe)) {
    return `'${safe}`;
  }
  return safe;
}

/**
 * Removes protective leading apostrophe added for formula injection safety on import.
 */
export function unsanitizeCsvText(text: string): string {
  const trimmed = (text ?? '').trim();
  if (/^'[=+\-@]/.test(trimmed)) {
    return trimmed.slice(1);
  }
  return trimmed;
}

/**
 * Exports ONLY stored transactions (never derived subscription occurrences).
 * UTF-8 with exact header: date,type,category,amount,note
 */
export function exportTransactionsToCsv(transactions: Transaction[]): string {
  const sorted = [...transactions].sort((a, b) => compareDates(a.date, b.date));
  const rows = sorted.map((t) => [
    t.date,
    t.type,
    sanitizeCsvText(t.category),
    paiseToCsvRupeeString(t.amount),
    sanitizeCsvText(t.note),
  ]);
  return Papa.unparse({
    fields: [...CSV_HEADER],
    data: rows,
  });
}

export function createCsvTemplate(): string {
  return Papa.unparse({
    fields: [...CSV_HEADER],
    data: [
      ['2026-12-01', 'income', 'Salary', '65000', 'Monthly salary'],
      ['2026-12-05', 'expense', 'Food & Dining', '450.50', 'Lunch with friends'],
      ['2026-12-08', 'expense', 'Groceries', '1280', 'Weekly vegetables'],
    ],
  });
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export type CsvRowStatus = 'valid' | 'invalid' | 'duplicate';

export interface ParsedCsvRow {
  rowNumber: number;
  status: CsvRowStatus;
  reason?: string;
  raw: {
    date: string;
    type: string;
    category: string;
    amount: string;
    note: string;
  };
  normalized?: {
    date: string;
    type: TransactionType;
    category: string;
    amount: number; // integer paise
    note: string;
  };
}

export interface CsvPreviewResult {
  headerValid: boolean;
  headerError?: string;
  rows: ParsedCsvRow[];
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
}

function makeDuplicateKey(
  date: string,
  type: TransactionType,
  category: string,
  amountPaise: number,
  note: string
): string {
  return `${date.trim()}|${type}|${category.trim().toLowerCase()}|${Math.round(amountPaise)}|${note.trim()}`;
}

/**
 * Parses and validates an imported CSV string against:
 * - exact header: date,type,category,amount,note
 * - valid real calendar date YYYY-MM-DD
 * - valid type (income | expense)
 * - valid category for type
 * - positive numeric amount
 * - duplicate check against existing stored transactions, derived subscription charges, and earlier valid rows in same file.
 */
export function parseAndValidateCsv(
  csvText: string,
  existingTransactions: Transaction[],
  subscriptions: Subscription[],
  activeToday: string
): CsvPreviewResult {
  // Strip optional UTF-8 BOM
  const cleanedText = csvText.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<string[]>(cleanedText, {
    skipEmptyLines: 'greedy',
  });

  if (!parsed.data || parsed.data.length === 0) {
    return {
      headerValid: false,
      headerError: 'The CSV file is empty.',
      rows: [],
      validCount: 0,
      invalidCount: 0,
      duplicateCount: 0,
    };
  }

  const headerRow = parsed.data[0].map((h) => (h ?? '').trim());
  const exactMatch =
    headerRow.length === CSV_HEADER.length &&
    CSV_HEADER.every((col, idx) => headerRow[idx] === col);

  if (!exactMatch) {
    return {
      headerValid: false,
      headerError: `Invalid header. Expected exactly: ${CSV_HEADER.join(',')}`,
      rows: [],
      validCount: 0,
      invalidCount: 0,
      duplicateCount: 0,
    };
  }

  const dataRows = parsed.data.slice(1);

  // Build existing duplicate key set from stored transactions
  const seenKeys = new Set<string>();
  for (const t of existingTransactions) {
    seenKeys.add(makeDuplicateKey(t.date, t.type, t.category, t.amount, t.note));
  }

  // Also include derived subscription occurrences covering min..max dates present in import
  const candidateDates: string[] = [];
  for (const r of dataRows) {
    const d = (r[0] ?? '').trim();
    if (isValidLocalDate(d)) candidateDates.push(d);
  }
  if (candidateDates.length > 0 && subscriptions.length > 0) {
    candidateDates.sort(compareDates);
    const occs = generateOccurrencesInRange(
      subscriptions,
      candidateDates[0],
      candidateDates[candidateDates.length - 1],
      activeToday
    );
    for (const o of occs) {
      seenKeys.add(makeDuplicateKey(o.date, 'expense', o.category, o.amount, o.subscriptionName));
    }
  }

  const rows: ParsedCsvRow[] = [];
  let validCount = 0;
  let invalidCount = 0;
  let duplicateCount = 0;

  for (let i = 0; i < dataRows.length; i++) {
    const rawArr = dataRows[i];
    const rowNumber = i + 2; // 1-indexed including header

    const raw = {
      date: (rawArr[0] ?? '').trim(),
      type: (rawArr[1] ?? '').trim(),
      category: unsanitizeCsvText(rawArr[2] ?? ''),
      amount: (rawArr[3] ?? '').trim(),
      note: unsanitizeCsvText(rawArr[4] ?? ''),
    };

    if (rawArr.length !== 5) {
      invalidCount++;
      rows.push({
        rowNumber,
        status: 'invalid',
        reason: `Expected 5 columns, found ${rawArr.length}.`,
        raw,
      });
      continue;
    }

    if (!isValidLocalDate(raw.date)) {
      invalidCount++;
      rows.push({
        rowNumber,
        status: 'invalid',
        reason: 'Invalid date. Use a real calendar date in YYYY-MM-DD format.',
        raw,
      });
      continue;
    }

    const typeLower = raw.type.toLowerCase();
    if (typeLower !== 'income' && typeLower !== 'expense') {
      invalidCount++;
      rows.push({
        rowNumber,
        status: 'invalid',
        reason: 'Type must be "income" or "expense".',
        raw,
      });
      continue;
    }
    const txType: TransactionType = typeLower;

    const normalizedCategory = normalizeCategoryForType(raw.category, txType);
    if (!normalizedCategory) {
      invalidCount++;
      rows.push({
        rowNumber,
        status: 'invalid',
        reason: `Unknown ${txType} category "${raw.category}".`,
        raw,
      });
      continue;
    }

    const paise = parseRupeeInputToPaise(raw.amount);
    if (paise === null || paise <= 0) {
      invalidCount++;
      rows.push({
        rowNumber,
        status: 'invalid',
        reason: 'Amount must be a positive number (up to 2 decimal places).',
        raw,
      });
      continue;
    }

    const dupKey = makeDuplicateKey(raw.date, txType, normalizedCategory, paise, raw.note);
    if (seenKeys.has(dupKey)) {
      duplicateCount++;
      rows.push({
        rowNumber,
        status: 'duplicate',
        reason: 'Exact match with existing transaction, subscription charge, or earlier row.',
        raw,
        normalized: {
          date: raw.date,
          type: txType,
          category: normalizedCategory,
          amount: paise,
          note: raw.note,
        },
      });
      continue;
    }

    seenKeys.add(dupKey);
    validCount++;
    rows.push({
      rowNumber,
      status: 'valid',
      raw,
      normalized: {
        date: raw.date,
        type: txType,
        category: normalizedCategory,
        amount: paise,
        note: raw.note,
      },
    });
  }

  return {
    headerValid: true,
    rows,
    validCount,
    invalidCount,
    duplicateCount,
  };
}
