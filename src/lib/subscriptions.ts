import type {
  OccurrenceStatus,
  Subscription,
  SubscriptionOccurrence,
} from '../types/finance';
import {
  compareDates,
  enumerateMonths,
  formatLocalDate,
  getDaysInMonth,
  getMonthFromDate,
  parseDateParts,
  parseMonthParts,
} from './dates';

/**
 * Single shared subscription occurrence engine (R2 & R3).
 *
 * Rules:
 * - Preserves original anchor billing day whenever possible (31 Jan -> 28/29 Feb -> 31 Mar).
 * - Yearly 29 Feb renewals fall on 28 Feb in non-leap years.
 * - Price changes apply from their effective `from` date onward (never retroactively to earlier renewals).
 * - Paused periods (inclusive start..end, or open-ended end: null) generate NO charges.
 * - Ended subscriptions generate NO charges strictly after endDate.
 * - Status relative to activeToday:
 *   - date < activeToday -> 'charged'
 *   - date === activeToday -> 'due_today'
 *   - date > activeToday -> 'upcoming'
 */

export function getEffectivePriceForDate(subscription: Subscription, renewalDate: string): number {
  if (!subscription.priceHistory || subscription.priceHistory.length === 0) return 0;
  const sorted = [...subscription.priceHistory].sort((a, b) => compareDates(a.from, b.from));
  let applicable = sorted[0].amount;
  for (const entry of sorted) {
    if (compareDates(entry.from, renewalDate) <= 0) {
      applicable = entry.amount;
    } else {
      break;
    }
  }
  return Math.max(0, Math.round(applicable));
}

export function getCurrentPrice(subscription: Subscription, activeToday: string): number {
  return getEffectivePriceForDate(subscription, activeToday);
}

export function isDatePaused(subscription: Subscription, dateStr: string): boolean {
  if (!subscription.pauses || subscription.pauses.length === 0) return false;
  return subscription.pauses.some((p) => {
    if (compareDates(dateStr, p.start) < 0) return false;
    if (p.end === null) return true;
    return compareDates(dateStr, p.end) <= 0;
  });
}

export function isSubscriptionPausedNow(subscription: Subscription, activeToday: string): boolean {
  return isDatePaused(subscription, activeToday);
}

export function getSubscriptionStatusLabel(
  subscription: Subscription,
  activeToday: string
): 'active' | 'paused' | 'ended' | 'scheduled' {
  if (subscription.endDate && compareDates(subscription.endDate, activeToday) < 0) {
    return 'ended';
  }
  if (isDatePaused(subscription, activeToday)) {
    return 'paused';
  }
  if (compareDates(subscription.startDate, activeToday) > 0) {
    return 'scheduled';
  }
  return 'active';
}

export function computeBillingDateInMonth(
  startDate: string,
  cycle: Subscription['cycle'],
  targetYear: number,
  targetMonth1: number
): string | null {
  const anchor = parseDateParts(startDate);
  if (!anchor) return null;

  const targetMonthStr = `${targetYear}-${String(targetMonth1).padStart(2, '0')}`;
  const startMonthStr = getMonthFromDate(startDate);
  if (targetMonthStr < startMonthStr) return null;

  if (cycle === 'yearly') {
    if (targetMonth1 !== anchor.month) return null;
  }

  const maxDay = getDaysInMonth(targetYear, targetMonth1);
  const clampedDay = Math.min(anchor.day, maxDay);
  const candidate = formatLocalDate(targetYear, targetMonth1, clampedDay);

  if (compareDates(candidate, startDate) < 0) return null;
  return candidate;
}

export function getOccurrenceStatus(dateStr: string, activeToday: string): OccurrenceStatus {
  const cmp = compareDates(dateStr, activeToday);
  if (cmp < 0) return 'charged';
  if (cmp === 0) return 'due_today';
  return 'upcoming';
}

/**
 * Generates all non-paused, non-ended subscription occurrences for a given calendar month (YYYY-MM).
 * Guaranteed zero duplicates per (subscriptionId, date).
 */
export function generateOccurrencesForMonth(
  subscriptions: Subscription[],
  monthStr: string,
  activeToday: string
): SubscriptionOccurrence[] {
  const mp = parseMonthParts(monthStr);
  if (!mp) return [];

  const seen = new Set<string>();
  const results: SubscriptionOccurrence[] = [];

  for (const sub of subscriptions) {
    const renewalDate = computeBillingDateInMonth(sub.startDate, sub.cycle, mp.year, mp.month);
    if (!renewalDate) continue;
    if (sub.endDate && compareDates(renewalDate, sub.endDate) > 0) continue;
    if (isDatePaused(sub, renewalDate)) continue;

    const key = `${sub.id}::${renewalDate}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      key,
      subscriptionId: sub.id,
      subscriptionName: sub.name,
      category: sub.category,
      date: renewalDate,
      amount: getEffectivePriceForDate(sub, renewalDate),
      cycle: sub.cycle,
      status: getOccurrenceStatus(renewalDate, activeToday),
    });
  }

  return results.sort((a, b) => {
    const d = compareDates(a.date, b.date);
    if (d !== 0) return d;
    return a.subscriptionName.localeCompare(b.subscriptionName);
  });
}

/**
 * Generates all occurrences across an inclusive date range [startDate, endDate].
 */
export function generateOccurrencesInRange(
  subscriptions: Subscription[],
  startDate: string,
  endDate: string,
  activeToday: string
): SubscriptionOccurrence[] {
  if (compareDates(startDate, endDate) > 0) return [];
  const startMonth = getMonthFromDate(startDate);
  const endMonth = getMonthFromDate(endDate);
  const months = enumerateMonths(startMonth, endMonth);

  const seen = new Set<string>();
  const results: SubscriptionOccurrence[] = [];

  for (const m of months) {
    const monthOccs = generateOccurrencesForMonth(subscriptions, m, activeToday);
    for (const occ of monthOccs) {
      if (compareDates(occ.date, startDate) < 0 || compareDates(occ.date, endDate) > 0) {
        continue;
      }
      if (seen.has(occ.key)) continue;
      seen.add(occ.key);
      results.push(occ);
    }
  }

  return results.sort((a, b) => {
    const d = compareDates(a.date, b.date);
    if (d !== 0) return d;
    return a.subscriptionName.localeCompare(b.subscriptionName);
  });
}

/**
 * Returns the next upcoming renewal date (>= activeToday) for a subscription, or null if ended/paused indefinitely.
 */
export function getNextRenewalOccurrence(
  subscription: Subscription,
  activeToday: string
): SubscriptionOccurrence | null {
  const startMonth = getMonthFromDate(activeToday);
  const horizonMonths = subscription.cycle === 'yearly' ? 24 : 18;
  const endParts = parseMonthParts(startMonth);
  if (!endParts) return null;

  let year = endParts.year;
  let month = endParts.month;

  for (let i = 0; i < horizonMonths; i++) {
    const mStr = `${year}-${String(month).padStart(2, '0')}`;
    const occs = generateOccurrencesForMonth([subscription], mStr, activeToday);
    const next = occs.find((o) => compareDates(o.date, activeToday) >= 0);
    if (next) return next;
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
  }
  return null;
}

/**
 * Monthly-equivalent cost across active (non-ended, non-paused-now) subscriptions.
 */
export function getMonthlyEquivalentCost(
  subscriptions: Subscription[],
  activeToday: string
): number {
  let total = 0;
  for (const sub of subscriptions) {
    const status = getSubscriptionStatusLabel(sub, activeToday);
    if (status === 'ended' || status === 'paused') continue;
    const price = getCurrentPrice(sub, activeToday);
    if (sub.cycle === 'monthly') {
      total += price;
    } else {
      total += Math.round(price / 12);
    }
  }
  return total;
}

/**
 * Yearly total cost across active (non-ended, non-paused-now) subscriptions.
 */
export function getYearlySubscriptionTotal(
  subscriptions: Subscription[],
  activeToday: string
): number {
  let total = 0;
  for (const sub of subscriptions) {
    const status = getSubscriptionStatusLabel(sub, activeToday);
    if (status === 'ended' || status === 'paused') continue;
    const price = getCurrentPrice(sub, activeToday);
    if (sub.cycle === 'monthly') {
      total += price * 12;
    } else {
      total += price;
    }
  }
  return total;
}
