/**
 * Pure local calendar date helpers using YYYY-MM-DD strings.
 * NEVER uses Date.prototype.toISOString() for local calendar dates.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDate(year: number, month1: number, day: number): string {
  return `${year}-${pad2(month1)}-${pad2(day)}`;
}

export function formatLocalMonth(year: number, month1: number): string {
  return `${year}-${pad2(month1)}`;
}

export function getRealToday(): string {
  const now = new Date();
  return formatLocalDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const m = DATE_RE.exec(dateStr.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const maxDay = getDaysInMonth(year, month);
  if (day > maxDay) return null;
  return { year, month, day };
}

export function isValidLocalDate(dateStr: string): boolean {
  return parseDateParts(dateStr) !== null;
}

export function parseMonthParts(monthStr: string): { year: number; month: number } | null {
  const m = MONTH_RE.exec(monthStr.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month1: number): number {
  if (month1 === 2) return isLeapYear(year) ? 29 : 28;
  if (month1 === 4 || month1 === 6 || month1 === 9 || month1 === 11) return 30;
  return 31;
}

export function getMonthFromDate(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getDayOfMonth(dateStr: string): number {
  const p = parseDateParts(dateStr);
  return p ? p.day : 1;
}

export function addMonthsToMonth(monthStr: string, delta: number): string {
  const p = parseMonthParts(monthStr);
  if (!p) return monthStr;
  const total = p.year * 12 + (p.month - 1) + delta;
  const year = Math.floor(total / 12);
  const month = (total % 12 + 12) % 12 + 1;
  return formatLocalMonth(year, month);
}

export function compareDates(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function compareMonths(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function addDays(dateStr: string, deltaDays: number): string {
  const p = parseDateParts(dateStr);
  if (!p) return dateStr;
  // Construct local Date at noon to avoid DST edge cases
  const d = new Date(p.year, p.month - 1, p.day + deltaDays, 12, 0, 0, 0);
  return formatLocalDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function diffDays(fromDate: string, toDate: string): number {
  const a = parseDateParts(fromDate);
  const b = parseDateParts(toDate);
  if (!a || !b) return 0;
  // Use UTC midnight purely for integer day delta math between two local calendar tuples
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86400000);
}

export function getMonthStart(monthStr: string): string {
  return `${monthStr}-01`;
}

export function getMonthEnd(monthStr: string): string {
  const p = parseMonthParts(monthStr);
  if (!p) return `${monthStr}-28`;
  return formatLocalDate(p.year, p.month, getDaysInMonth(p.year, p.month));
}

export function enumerateMonths(startMonth: string, endMonth: string): string[] {
  if (compareMonths(startMonth, endMonth) > 0) return [];
  const result: string[] = [];
  let cursor = startMonth;
  let guard = 0;
  while (compareMonths(cursor, endMonth) <= 0 && guard < 1200) {
    result.push(cursor);
    cursor = addMonthsToMonth(cursor, 1);
    guard++;
  }
  return result;
}

export function getDaysInMonthStr(monthStr: string): number {
  const p = parseMonthParts(monthStr);
  if (!p) return 30;
  return getDaysInMonth(p.year, p.month);
}

export function formatReadableDate(dateStr: string): string {
  const p = parseDateParts(dateStr);
  if (!p) return dateStr;
  const d = new Date(p.year, p.month - 1, p.day, 12, 0, 0, 0);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const p = parseDateParts(dateStr);
  if (!p) return dateStr;
  const d = new Date(p.year, p.month - 1, p.day, 12, 0, 0, 0);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatMonthLabel(monthStr: string): string {
  const p = parseMonthParts(monthStr);
  if (!p) return monthStr;
  const d = new Date(p.year, p.month - 1, 1, 12, 0, 0, 0);
  return d.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatMonthShortLabel(monthStr: string): string {
  const p = parseMonthParts(monthStr);
  if (!p) return monthStr;
  const d = new Date(p.year, p.month - 1, 1, 12, 0, 0, 0);
  return d.toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
  });
}

export function getLocalTimestampLabel(date: Date = new Date()): string {
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
