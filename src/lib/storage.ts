import type { PersistedDataV1 } from '../types/finance';

export const STORAGE_KEY = 'lucent_finance_data_v1';
export const BACKUP_KEY = 'lucent_finance_corrupted_backup';
export const CURRENT_VERSION = 1;

export interface StorageLoadResult {
  status: 'ok' | 'empty' | 'corrupted';
  data: PersistedDataV1;
  corruptedRaw?: string;
  errorMessage?: string;
}

export function createEmptyData(): PersistedDataV1 {
  return {
    version: CURRENT_VERSION,
    initialized: false,
    transactions: [],
    subscriptions: [],
    budgets: [],
    settings: {
      currency: 'INR',
      theme: 'dark',
      simulatedDate: null,
      carryOver: true,
      dismissedAlerts: [],
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateAndMigrate(parsed: unknown): PersistedDataV1 | null {
  if (!isRecord(parsed)) return null;

  // Safe migration path for future versions or legacy unversioned records
  const rawVersion = typeof parsed.version === 'number' ? parsed.version : 0;

  if (rawVersion > CURRENT_VERSION) {
    // Unknown future schema — do not silently overwrite
    return null;
  }

  const transactions = Array.isArray(parsed.transactions) ? parsed.transactions : null;
  const subscriptions = Array.isArray(parsed.subscriptions) ? parsed.subscriptions : null;
  const budgets = Array.isArray(parsed.budgets) ? parsed.budgets : null;

  if (!transactions || !subscriptions || !budgets) return null;

  // Basic structural checks on items
  for (const tx of transactions) {
    if (
      !isRecord(tx) ||
      typeof tx.id !== 'string' ||
      (tx.type !== 'income' && tx.type !== 'expense') ||
      typeof tx.amount !== 'number' ||
      !Number.isFinite(tx.amount) ||
      typeof tx.category !== 'string' ||
      typeof tx.date !== 'string'
    ) {
      return null;
    }
  }

  for (const sub of subscriptions) {
    if (
      !isRecord(sub) ||
      typeof sub.id !== 'string' ||
      typeof sub.name !== 'string' ||
      (sub.cycle !== 'monthly' && sub.cycle !== 'yearly') ||
      typeof sub.category !== 'string' ||
      typeof sub.startDate !== 'string' ||
      !Array.isArray(sub.priceHistory) ||
      !Array.isArray(sub.pauses)
    ) {
      return null;
    }
  }

  for (const b of budgets) {
    if (
      !isRecord(b) ||
      typeof b.month !== 'string' ||
      typeof b.overall !== 'number' ||
      !Number.isFinite(b.overall) ||
      !isRecord(b.categories)
    ) {
      return null;
    }
  }

  const rawSettings = isRecord(parsed.settings) ? parsed.settings : {};
  const theme =
    rawSettings.theme === 'light'
      ? 'light'
      : rawSettings.theme === 'system'
        ? 'system'
        : 'dark';
  const simulatedDate =
    typeof rawSettings.simulatedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawSettings.simulatedDate)
      ? rawSettings.simulatedDate
      : null;
  const carryOver = typeof rawSettings.carryOver === 'boolean' ? rawSettings.carryOver : true;
  const dismissedAlerts = Array.isArray(rawSettings.dismissedAlerts)
    ? rawSettings.dismissedAlerts.filter((x): x is string => typeof x === 'string')
    : [];

  return {
    version: CURRENT_VERSION,
    initialized: typeof parsed.initialized === 'boolean' ? parsed.initialized : true,
    transactions: transactions.map((tx) => ({
      ...(tx as PersistedDataV1['transactions'][number]),
      amount: Math.round(tx.amount),
      note: typeof tx.note === 'string' ? tx.note : '',
      createdAt: typeof tx.createdAt === 'number' ? tx.createdAt : Date.now(),
    })),
    subscriptions: subscriptions as PersistedDataV1['subscriptions'],
    budgets: budgets.map((b) => ({
      month: b.month,
      overall: Math.round(b.overall),
      categories: Object.fromEntries(
        Object.entries(b.categories as Record<string, unknown>)
          .filter(([, v]) => typeof v === 'number' && Number.isFinite(v))
          .map(([k, v]) => [k, Math.round(v as number)])
      ),
    })),
    settings: {
      currency: 'INR',
      theme,
      simulatedDate,
      carryOver,
      dismissedAlerts,
    },
  };
}

/**
 * Loads persisted state safely.
 * If localStorage contains corrupted JSON or invalid structure:
 * - Does NOT overwrite STORAGE_KEY.
 * - Returns status 'corrupted' with the raw string so user can inspect/recover.
 */
export function loadPersistedData(): StorageLoadResult {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null || raw.trim() === '') {
      return { status: 'empty', data: createEmptyData() };
    }
    const parsed: unknown = JSON.parse(raw);
    const migrated = validateAndMigrate(parsed);
    if (!migrated) {
      return {
        status: 'corrupted',
        data: createEmptyData(),
        corruptedRaw: raw,
        errorMessage: 'Saved data format is invalid or from an unsupported future version.',
      };
    }
    return { status: 'ok', data: migrated };
  } catch (err) {
    let raw: string | undefined;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY) ?? undefined;
    } catch {
      raw = undefined;
    }
    return {
      status: 'corrupted',
      data: createEmptyData(),
      corruptedRaw: raw,
      errorMessage: err instanceof Error ? err.message : 'Failed to parse saved data.',
    };
  }
}

export function savePersistedData(data: PersistedDataV1): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function backupCorruptedDataAndReset(raw: string | undefined): void {
  try {
    if (raw) {
      window.localStorage.setItem(BACKUP_KEY, raw);
    }
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getCorruptedBackup(): string | null {
  try {
    return window.localStorage.getItem(BACKUP_KEY);
  } catch {
    return null;
  }
}

export function clearAllPersistedData(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
