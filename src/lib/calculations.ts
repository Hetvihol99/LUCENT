import type {
  ActivityEntry,
  BudgetEvaluation,
  BudgetMonth,
  ForecastResult,
  HealthScoreResult,
  LucentAiPayload,
  LucentAiResponse,
  RenewalAlert,
  SafeToSpendResult,
  SpendingAnomaly,
  Subscription,
  Transaction,
} from '../types/finance';
import {
  addDays,
  addMonthsToMonth,
  compareDates,
  compareMonths,
  diffDays,
  enumerateMonths,
  formatMonthShortLabel,
  getDayOfMonth,
  getDaysInMonthStr,
  getLocalTimestampLabel,
  getMonthEnd,
  getMonthFromDate,
  getMonthStart,
} from './dates';
import {
  generateOccurrencesForMonth,
  generateOccurrencesInRange,
  getCurrentPrice,
  getMonthlyEquivalentCost,
  getSubscriptionStatusLabel,
} from './subscriptions';
import { formatPaise, paiseToRupeeNumber } from './currency';

/**
 * Pure financial calculations engine (R1–R9, Health Score, Anomalies, Analytics).
 * Never mutates inputs. Always uses the single shared subscription occurrence engine.
 */

export function getMonthTransactions(transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((t) => getMonthFromDate(t.date) === month);
}

export function getActualIncomeForMonth(
  transactions: Transaction[],
  month: string,
  activeToday: string
): number {
  return transactions
    .filter(
      (t) =>
        t.type === 'income' &&
        getMonthFromDate(t.date) === month &&
        compareDates(t.date, activeToday) <= 0
    )
    .reduce((sum, t) => sum + t.amount, 0);
}

export function getActualNonRecurringExpensesForMonth(
  transactions: Transaction[],
  month: string,
  activeToday: string
): number {
  return transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        getMonthFromDate(t.date) === month &&
        compareDates(t.date, activeToday) <= 0
    )
    .reduce((sum, t) => sum + t.amount, 0);
}

export function getScheduledNonRecurringExpensesForMonth(
  transactions: Transaction[],
  month: string,
  activeToday: string
): number {
  return transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        getMonthFromDate(t.date) === month &&
        compareDates(t.date, activeToday) > 0
    )
    .reduce((sum, t) => sum + t.amount, 0);
}

export function getActualExpensesForMonth(
  transactions: Transaction[],
  subscriptions: Subscription[],
  month: string,
  activeToday: string
): number {
  const txSum = getActualNonRecurringExpensesForMonth(transactions, month, activeToday);
  const subSum = generateOccurrencesForMonth(subscriptions, month, activeToday)
    .filter((o) => compareDates(o.date, activeToday) <= 0)
    .reduce((sum, o) => sum + o.amount, 0);
  return txSum + subSum;
}

export function getCategorySpendingForMonth(
  transactions: Transaction[],
  subscriptions: Subscription[],
  month: string,
  activeToday: string
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const t of transactions) {
    if (
      t.type === 'expense' &&
      getMonthFromDate(t.date) === month &&
      compareDates(t.date, activeToday) <= 0
    ) {
      totals[t.category] = (totals[t.category] ?? 0) + t.amount;
    }
  }
  const occs = generateOccurrencesForMonth(subscriptions, month, activeToday);
  for (const o of occs) {
    if (compareDates(o.date, activeToday) <= 0) {
      totals[o.category] = (totals[o.category] ?? 0) + o.amount;
    }
  }
  return totals;
}

/**
 * R5 — Budget inheritance:
 * Finds the month's own BudgetMonth or inherits the latest earlier month's base budget.
 */
export function resolveBaseBudgetForMonth(
  budgets: BudgetMonth[],
  targetMonth: string
): { budget: BudgetMonth | null; isInherited: boolean; inheritedFromMonth: string | null } {
  const exact = budgets.find((b) => b.month === targetMonth);
  if (exact) {
    return { budget: exact, isInherited: false, inheritedFromMonth: null };
  }
  const earlier = budgets
    .filter((b) => compareMonths(b.month, targetMonth) < 0)
    .sort((a, b) => compareMonths(b.month, a.month));
  if (earlier.length > 0) {
    return { budget: earlier[0], isInherited: true, inheritedFromMonth: earlier[0].month };
  }
  return { budget: null, isInherited: false, inheritedFromMonth: null };
}

/**
 * R5 & R6 — Computes budget evaluation chain across all months from the earliest budget month
 * up to targetMonth (inclusive). Carry-over is never stored permanently.
 *
 * For the first month with budget data: carryOver = 0
 * For every later month: carryOver(m) = effectiveBudget(m-1) - spent(m-1)
 * effectiveBudget(m) = baseBudget(m) + carryOver(m) (when carryOverEnabled is true)
 */
export function evaluateBudgetChain(
  budgets: BudgetMonth[],
  transactions: Transaction[],
  subscriptions: Subscription[],
  activeToday: string,
  carryOverEnabled: boolean,
  upToMonth?: string
): BudgetEvaluation[] {
  const activeMonth = getMonthFromDate(activeToday);
  if (budgets.length === 0) return [];

  const sortedBudgets = [...budgets].sort((a, b) => compareMonths(a.month, b.month));
  const firstBudgetMonth = sortedBudgets[0].month;

  let endMonth = upToMonth ?? activeMonth;
  const lastExplicit = sortedBudgets[sortedBudgets.length - 1].month;
  if (compareMonths(lastExplicit, endMonth) > 0 && !upToMonth) {
    endMonth = lastExplicit;
  }
  if (compareMonths(firstBudgetMonth, endMonth) > 0) {
    return [];
  }

  const months = enumerateMonths(firstBudgetMonth, endMonth);
  const evaluations: BudgetEvaluation[] = [];

  for (let i = 0; i < months.length; i++) {
    const m = months[i];
    const resolved = resolveBaseBudgetForMonth(budgets, m);
    const baseBudget = resolved.budget ? Math.max(0, Math.round(resolved.budget.overall)) : 0;
    const categoryBudgets: Record<string, number> = resolved.budget
      ? { ...resolved.budget.categories }
      : {};

    const prev = i > 0 ? evaluations[i - 1] : null;
    const carryOver =
      carryOverEnabled && prev ? prev.effectiveBudget - prev.spentToDate : 0;
    const effectiveBudget = baseBudget + carryOver;

    const spentToDate = getActualExpensesForMonth(transactions, subscriptions, m, activeToday);
    const categorySpent = getCategorySpendingForMonth(transactions, subscriptions, m, activeToday);

    const overallUtilisation =
      effectiveBudget > 0 ? spentToDate / effectiveBudget : 0;
    const overallAlert: BudgetEvaluation['overallAlert'] =
      effectiveBudget <= 0
        ? 'none'
        : overallUtilisation >= 1
          ? 'exceeded'
          : overallUtilisation >= 0.8
            ? 'warning'
            : 'ok';

    const categoryAlerts: BudgetEvaluation['categoryAlerts'] = [];
    for (const [category, catBudget] of Object.entries(categoryBudgets)) {
      if (!catBudget || catBudget <= 0) continue;
      const catSpent = categorySpent[category] ?? 0;
      const util = catSpent / catBudget;
      if (util >= 1) {
        categoryAlerts.push({
          category,
          budget: catBudget,
          spent: catSpent,
          utilisation: util,
          status: 'exceeded',
        });
      } else if (util >= 0.8) {
        categoryAlerts.push({
          category,
          budget: catBudget,
          spent: catSpent,
          utilisation: util,
          status: 'warning',
        });
      }
    }

    categoryAlerts.sort((a, b) => b.utilisation - a.utilisation);

    evaluations.push({
      month: m,
      hasBudget: resolved.budget !== null,
      isInherited: resolved.isInherited,
      inheritedFromMonth: resolved.inheritedFromMonth,
      baseBudget,
      carryOver,
      effectiveBudget,
      previousMonth: prev ? prev.month : null,
      previousEffectiveBudget: prev ? prev.effectiveBudget : 0,
      previousSpent: prev ? prev.spentToDate : 0,
      spentToDate,
      categoryBudgets,
      categorySpent,
      overallUtilisation,
      overallAlert,
      categoryAlerts,
    });
  }

  return evaluations;
}

export function evaluateBudgetForMonth(
  budgets: BudgetMonth[],
  transactions: Transaction[],
  subscriptions: Subscription[],
  month: string,
  activeToday: string,
  carryOverEnabled: boolean
): BudgetEvaluation {
  const chain = evaluateBudgetChain(
    budgets,
    transactions,
    subscriptions,
    activeToday,
    carryOverEnabled,
    month
  );
  const found = chain.find((e) => e.month === month);
  if (found) return found;

  const categorySpent = getCategorySpendingForMonth(transactions, subscriptions, month, activeToday);
  const spentToDate = getActualExpensesForMonth(transactions, subscriptions, month, activeToday);
  return {
    month,
    hasBudget: false,
    isInherited: false,
    inheritedFromMonth: null,
    baseBudget: 0,
    carryOver: 0,
    effectiveBudget: 0,
    previousMonth: null,
    previousEffectiveBudget: 0,
    previousSpent: 0,
    spentToDate,
    categoryBudgets: {},
    categorySpent,
    overallUtilisation: 0,
    overallAlert: 'none',
    categoryAlerts: [],
  };
}

/**
 * R8 — Safe-to-spend calculation:
 * remaining = effectiveBudget - spentToDate - futureSubscriptionChargesThisMonth - scheduledExpensesThisMonth
 * safeToSpendToday = max(0, remaining) / daysLeftIncludingToday
 */
export function calculateSafeToSpend(
  budgets: BudgetMonth[],
  transactions: Transaction[],
  subscriptions: Subscription[],
  month: string,
  activeToday: string,
  carryOverEnabled: boolean
): SafeToSpendResult {
  const activeMonth = getMonthFromDate(activeToday);
  const cmpMonth = compareMonths(month, activeMonth);
  const isPastMonth = cmpMonth < 0;
  const isFutureMonth = cmpMonth > 0;
  const evalMonth = evaluateBudgetForMonth(
    budgets,
    transactions,
    subscriptions,
    month,
    activeToday,
    carryOverEnabled
  );

  const daysInMonth = getDaysInMonthStr(month);
  const daysLeftIncludingToday = isPastMonth
    ? 0
    : isFutureMonth
      ? daysInMonth
      : Math.max(1, daysInMonth - getDayOfMonth(activeToday) + 1);

  const futureSubscriptionChargesThisMonth = generateOccurrencesForMonth(
    subscriptions,
    month,
    activeToday
  )
    .filter((o) => compareDates(o.date, activeToday) > 0)
    .reduce((sum, o) => sum + o.amount, 0);

  const scheduledExpensesThisMonth = getScheduledNonRecurringExpensesForMonth(
    transactions,
    month,
    activeToday
  );

  const remaining =
    evalMonth.effectiveBudget -
    evalMonth.spentToDate -
    futureSubscriptionChargesThisMonth -
    scheduledExpensesThisMonth;

  const safeToSpendToday =
    !evalMonth.hasBudget || evalMonth.effectiveBudget <= 0 || daysLeftIncludingToday <= 0
      ? 0
      : Math.round(Math.max(0, remaining) / daysLeftIncludingToday);

  const overspendAmount = remaining < 0 ? Math.abs(remaining) : 0;

  return {
    hasBudget: evalMonth.hasBudget && evalMonth.effectiveBudget > 0,
    effectiveBudget: evalMonth.effectiveBudget,
    baseBudget: evalMonth.baseBudget,
    carryOver: evalMonth.carryOver,
    spentToDate: evalMonth.spentToDate,
    futureSubscriptionChargesThisMonth,
    scheduledExpensesThisMonth,
    remaining,
    daysLeftIncludingToday,
    safeToSpendToday,
    overspendAmount,
    isPastMonth,
    isFutureMonth,
  };
}

/**
 * R9 — OFFICIAL MONTH-END FORECAST (Mandatory Formula):
 * Month-End Spend = (Non-recurring spend so far / Day of month * Days in month)
 *                   + All recurring expenses and subscriptions for that month.
 * Past months show actual spending instead of a forecast.
 */
export function calculateMonthEndForecast(
  transactions: Transaction[],
  subscriptions: Subscription[],
  month: string,
  activeToday: string
): ForecastResult {
  const activeMonth = getMonthFromDate(activeToday);
  const cmp = compareMonths(month, activeMonth);
  const isPastMonth = cmp < 0;
  const isFutureMonth = cmp > 0;
  const daysInMonth = getDaysInMonthStr(month);

  const monthOccurrences = generateOccurrencesForMonth(subscriptions, month, activeToday);
  const totalSubscriptionsInMonth = monthOccurrences.reduce((sum, o) => sum + o.amount, 0);

  const nonRecurringSpendSoFar = getActualNonRecurringExpensesForMonth(
    transactions,
    month,
    activeToday
  );
  const actualTotalSpend = getActualExpensesForMonth(
    transactions,
    subscriptions,
    month,
    activeToday
  );

  if (isPastMonth) {
    return {
      month,
      isPastMonth: true,
      isFutureMonth: false,
      actualTotalSpend,
      nonRecurringSpendSoFar,
      dayOfMonth: daysInMonth,
      daysInMonth,
      projectedNonRecurring: nonRecurringSpendSoFar,
      totalSubscriptionsInMonth,
      monthEndSpend: actualTotalSpend,
    };
  }

  if (isFutureMonth) {
    return {
      month,
      isPastMonth: false,
      isFutureMonth: true,
      actualTotalSpend: 0,
      nonRecurringSpendSoFar: 0,
      dayOfMonth: 0,
      daysInMonth,
      projectedNonRecurring: 0,
      totalSubscriptionsInMonth,
      monthEndSpend: totalSubscriptionsInMonth,
    };
  }

  const dayOfMonth = Math.max(1, getDayOfMonth(activeToday));
  const projectedNonRecurring = (nonRecurringSpendSoFar / dayOfMonth) * daysInMonth;
  const monthEndSpend = Math.round(projectedNonRecurring + totalSubscriptionsInMonth);

  return {
    month,
    isPastMonth: false,
    isFutureMonth: false,
    actualTotalSpend,
    nonRecurringSpendSoFar,
    dayOfMonth,
    daysInMonth,
    projectedNonRecurring: Math.round(projectedNonRecurring),
    totalSubscriptionsInMonth,
    monthEndSpend,
  };
}

/**
 * R4 — Renewal alerts for the next 7 days (inclusive of today: 0..7 days).
 */
export function getRenewalAlerts(
  subscriptions: Subscription[],
  activeToday: string,
  daysAhead = 7
): RenewalAlert[] {
  const endDate = addDays(activeToday, daysAhead);
  const occs = generateOccurrencesInRange(subscriptions, activeToday, endDate, activeToday);
  return occs.map((occurrence) => {
    const daysUntil = diffDays(activeToday, occurrence.date);
    const urgency: RenewalAlert['urgency'] =
      daysUntil === 0 ? 'today' : daysUntil === 1 ? 'tomorrow' : 'soon';
    return { occurrence, daysUntil, urgency };
  });
}

/**
 * Combines stored transactions and derived subscription occurrences for Activity.
 * Never mutates stored transactions.
 */
export function buildActivityEntries(
  transactions: Transaction[],
  subscriptions: Subscription[],
  activeToday: string
): ActivityEntry[] {
  const entries: ActivityEntry[] = [];

  for (const t of transactions) {
    entries.push({
      id: `tx::${t.id}`,
      source: 'transaction',
      type: t.type,
      amount: t.amount,
      category: t.category,
      date: t.date,
      note: t.note,
      createdAt: t.createdAt,
      isScheduled: compareDates(t.date, activeToday) > 0,
      transaction: t,
    });
  }

  // Generate occurrences covering all relevant months (from earliest sub start to end of active month + 1)
  if (subscriptions.length > 0) {
    const earliestSub = subscriptions
      .map((s) => s.startDate)
      .sort(compareDates)[0];
    const txDates = transactions.map((t) => t.date).sort(compareDates);
    const startRange = earliestSub;
    const activeMonthEnd = getMonthEnd(addMonthsToMonth(getMonthFromDate(activeToday), 1));
    const latestTx = txDates.length > 0 ? txDates[txDates.length - 1] : activeMonthEnd;
    const endRange = compareDates(latestTx, activeMonthEnd) > 0 ? latestTx : activeMonthEnd;

    const occs = generateOccurrencesInRange(subscriptions, startRange, endRange, activeToday);
    for (const o of occs) {
      entries.push({
        id: `sub::${o.key}`,
        source: 'subscription',
        type: 'expense',
        amount: o.amount,
        category: o.category,
        date: o.date,
        note: o.subscriptionName,
        createdAt: 0,
        isScheduled: o.status === 'upcoming',
        subscriptionId: o.subscriptionId,
        occurrenceStatus: o.status,
      });
    }
  }

  return entries.sort((a, b) => {
    const cmp = compareDates(b.date, a.date);
    if (cmp !== 0) return cmp;
    if (a.source !== b.source) return a.source === 'transaction' ? -1 : 1;
    return b.createdAt - a.createdAt;
  });
}

/**
 * Financial Health Score (0–100):
 * - Savings rate: 35 pts (full at >= 20%)
 * - Budget adherence: 35 pts
 * - Subscription burden vs income: 15 pts (full at <= 5%, 0 at >= 20%)
 * - Spending consistency: 15 pts (across recent complete/active months)
 */
export function calculateHealthScore(
  transactions: Transaction[],
  subscriptions: Subscription[],
  budgets: BudgetMonth[],
  activeToday: string,
  carryOverEnabled: boolean
): HealthScoreResult {
  const activeMonth = getMonthFromDate(activeToday);
  const income = getActualIncomeForMonth(transactions, activeMonth, activeToday);
  const expenses = getActualExpensesForMonth(transactions, subscriptions, activeMonth, activeToday);
  const budgetEval = evaluateBudgetForMonth(
    budgets,
    transactions,
    subscriptions,
    activeMonth,
    activeToday,
    carryOverEnabled
  );
  const forecast = calculateMonthEndForecast(transactions, subscriptions, activeMonth, activeToday);

  // Need at least income OR meaningful spending + budget to produce a score
  if (transactions.length < 3 || (income <= 0 && !budgetEval.hasBudget)) {
    return {
      hasEnoughData: false,
      reason: 'Add at least 3 transactions along with monthly income or a budget to calculate your score.',
      totalScore: 0,
      savingsRate: { score: 0, max: 35, ratePct: 0, income, expenses, detail: 'Waiting for income data.' },
      budgetAdherence: {
        score: 0,
        max: 35,
        detail: 'Waiting for budget data.',
        utilisationPct: 0,
        effectiveBudget: budgetEval.effectiveBudget,
        spent: expenses,
      },
      subscriptionBurden: {
        score: 0,
        max: 15,
        ratioPct: 0,
        monthlySubEquivalent: 0,
        income,
        detail: 'Waiting for income data.',
      },
      spendingConsistency: {
        score: 0,
        max: 15,
        cv: 0,
        monthlySamples: 0,
        detail: 'Need at least 2 months of spending.',
      },
    };
  }

  // 1. Savings rate (35 pts, full at >= 20%)
  const projectedOrActualExpense = Math.max(expenses, forecast.isPastMonth ? expenses : forecast.monthEndSpend);
  const rate = income > 0 ? (income - expenses) / income : 0;
  const ratePct = Math.round(rate * 1000) / 10;
  const savingsScore =
    income <= 0
      ? 0
      : Math.round(Math.max(0, Math.min(1, rate / 0.2)) * 35);

  // 2. Budget adherence (35 pts)
  let adherenceScore = 0;
  let utilPct = 0;
  let adherenceDetail = 'Set a monthly budget to score adherence.';
  if (budgetEval.hasBudget && budgetEval.effectiveBudget > 0) {
    const util = forecast.isPastMonth
      ? expenses / budgetEval.effectiveBudget
      : projectedOrActualExpense / budgetEval.effectiveBudget;
    utilPct = Math.round((expenses / budgetEval.effectiveBudget) * 1000) / 10;
    if (util <= 1) {
      adherenceScore = 35;
      adherenceDetail = `Projected spend is within your ${formatPaise(budgetEval.effectiveBudget)} effective budget.`;
    } else if (util <= 1.5) {
      adherenceScore = Math.round(((1.5 - util) / 0.5) * 35);
      adherenceDetail = `Spending is pacing ${Math.round((util - 1) * 100)}% above your effective budget.`;
    } else {
      adherenceScore = 0;
      adherenceDetail = `Spending exceeds your effective budget by over 50%.`;
    }
  } else if (income > 0) {
    adherenceDetail = 'No budget set yet (0/35 until configured).';
  }

  // 3. Subscription burden (15 pts, full at <= 5%, 0 at >= 20%)
  const monthlySubEq = getMonthlyEquivalentCost(subscriptions, activeToday);
  const subRatio = income > 0 ? monthlySubEq / income : 1;
  const subRatioPct = Math.round(subRatio * 1000) / 10;
  let subScore = 0;
  if (income > 0) {
    if (subRatio <= 0.05) subScore = 15;
    else if (subRatio >= 0.2) subScore = 0;
    else subScore = Math.round(((0.2 - subRatio) / 0.15) * 15);
  }

  // 4. Spending consistency (15 pts) across previous up to 5 completed months
  const monthlyTotals: number[] = [];
  for (let i = 1; i <= 5; i++) {
    const m = addMonthsToMonth(activeMonth, -i);
    const total = getActualExpensesForMonth(transactions, subscriptions, m, activeToday);
    if (total > 0) monthlyTotals.push(total);
  }
  let consistencyScore = 10;
  let cv = 0;
  let consistencyDetail = 'Building historical spending baseline.';
  if (monthlyTotals.length >= 2) {
    const mean = monthlyTotals.reduce((a, b) => a + b, 0) / monthlyTotals.length;
    const variance =
      monthlyTotals.reduce((sum, val) => sum + (val - mean) ** 2, 0) / monthlyTotals.length;
    const stdDev = Math.sqrt(variance);
    cv = mean > 0 ? stdDev / mean : 0;
    // CV <= 0.10 -> 15 pts; CV >= 0.50 -> 0 pts
    if (cv <= 0.1) consistencyScore = 15;
    else if (cv >= 0.5) consistencyScore = 0;
    else consistencyScore = Math.round(((0.5 - cv) / 0.4) * 15);
    consistencyDetail = `Coefficient of variation is ${(cv * 100).toFixed(1)}% across ${monthlyTotals.length} prior months.`;
  }

  const totalScore = Math.max(0, Math.min(100, savingsScore + adherenceScore + subScore + consistencyScore));

  return {
    hasEnoughData: true,
    totalScore,
    savingsRate: {
      score: savingsScore,
      max: 35,
      ratePct,
      income,
      expenses,
      detail:
        income > 0
          ? `Saving ${ratePct.toFixed(1)}% of income to date (full points at 20%+).`
          : 'No income recorded this month.',
    },
    budgetAdherence: {
      score: adherenceScore,
      max: 35,
      detail: adherenceDetail,
      utilisationPct: utilPct,
      effectiveBudget: budgetEval.effectiveBudget,
      spent: expenses,
    },
    subscriptionBurden: {
      score: subScore,
      max: 15,
      ratioPct: subRatioPct,
      monthlySubEquivalent: monthlySubEq,
      income,
      detail:
        income > 0
          ? `Subscriptions are ${subRatioPct.toFixed(1)}% of monthly income (full at ≤5%, 0 at ≥20%).`
          : 'Add monthly income to measure subscription ratio.',
    },
    spendingConsistency: {
      score: consistencyScore,
      max: 15,
      cv,
      monthlySamples: monthlyTotals.length,
      detail: consistencyDetail,
    },
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Spending Anomaly Detection:
 * Flags an expense strictly greater than 2.5× its category median over the previous 90 days.
 * Requires at least 5 previous samples in that category.
 */
export function detectSpendingAnomalies(
  transactions: Transaction[],
  activeToday: string
): SpendingAnomaly[] {
  const expenses = transactions.filter(
    (t) => t.type === 'expense' && compareDates(t.date, activeToday) <= 0
  );
  const anomalies: SpendingAnomaly[] = [];

  for (const tx of expenses) {
    const windowStart = addDays(tx.date, -90);
    const priorSamples = expenses
      .filter(
        (other) =>
          other.id !== tx.id &&
          other.category === tx.category &&
          compareDates(other.date, windowStart) >= 0 &&
          compareDates(other.date, tx.date) <= 0 &&
          // Strictly earlier transactions (or earlier createdAt on same date)
          (compareDates(other.date, tx.date) < 0 || other.createdAt < tx.createdAt)
      )
      .map((other) => other.amount);

    if (priorSamples.length < 5) continue;
    const med = median(priorSamples);
    if (med <= 0) continue;
    const ratio = tx.amount / med;
    if (ratio > 2.5) {
      anomalies.push({
        transactionId: tx.id,
        date: tx.date,
        category: tx.category,
        amount: tx.amount,
        median: Math.round(med),
        ratio,
        sampleCount: priorSamples.length,
        note: tx.note,
        explanation: `${formatPaise(tx.amount)} is ${ratio.toFixed(1)}× your 90-day ${tx.category} median (${formatPaise(Math.round(med))} across ${priorSamples.length} prior entries).`,
      });
    }
  }

  return anomalies.sort((a, b) => compareDates(b.date, a.date));
}

export function getSixMonthTrend(
  transactions: Transaction[],
  subscriptions: Subscription[],
  activeToday: string
): Array<{ month: string; label: string; income: number; expense: number }> {
  const activeMonth = getMonthFromDate(activeToday);
  const result = [];
  for (let i = 5; i >= 0; i--) {
    const m = addMonthsToMonth(activeMonth, -i);
    const income = getActualIncomeForMonth(transactions, m, activeToday);
    const expense = getActualExpensesForMonth(transactions, subscriptions, m, activeToday);
    result.push({
      month: m,
      label: formatMonthShortLabel(m),
      income: paiseToRupeeNumber(income),
      expense: paiseToRupeeNumber(expense),
    });
  }
  return result;
}

export function getCategoryBreakdownChart(
  transactions: Transaction[],
  subscriptions: Subscription[],
  month: string,
  activeToday: string
): Array<{ category: string; value: number; paise: number }> {
  const totals = getCategorySpendingForMonth(transactions, subscriptions, month, activeToday);
  return Object.entries(totals)
    .filter(([, paise]) => paise > 0)
    .map(([category, paise]) => ({
      category,
      value: paiseToRupeeNumber(paise),
      paise,
    }))
    .sort((a, b) => b.paise - a.paise);
}

export function getBudgetVsActualChart(
  budgets: BudgetMonth[],
  transactions: Transaction[],
  subscriptions: Subscription[],
  month: string,
  activeToday: string,
  carryOverEnabled: boolean
): Array<{ category: string; budget: number; actual: number }> {
  const evalMonth = evaluateBudgetForMonth(
    budgets,
    transactions,
    subscriptions,
    month,
    activeToday,
    carryOverEnabled
  );
  const cats = new Set<string>([
    ...Object.keys(evalMonth.categoryBudgets),
    ...Object.keys(evalMonth.categorySpent),
  ]);
  return [...cats]
    .filter((c) => (evalMonth.categoryBudgets[c] ?? 0) > 0 || (evalMonth.categorySpent[c] ?? 0) > 0)
    .map((category) => ({
      category,
      budget: paiseToRupeeNumber(evalMonth.categoryBudgets[category] ?? 0),
      actual: paiseToRupeeNumber(evalMonth.categorySpent[category] ?? 0),
    }))
    .sort((a, b) => Math.max(b.budget, b.actual) - Math.max(a.budget, a.actual));
}

/**
 * Builds the privacy-preserving payload for POST /api/lucent-ai.
 * NEVER includes transaction notes or private descriptions.
 */
export function buildLucentAiPayload(
  transactions: Transaction[],
  subscriptions: Subscription[],
  budgets: BudgetMonth[],
  activeToday: string,
  carryOverEnabled: boolean
): LucentAiPayload {
  const activeMonth = getMonthFromDate(activeToday);
  const evalMonth = evaluateBudgetForMonth(
    budgets,
    transactions,
    subscriptions,
    activeMonth,
    activeToday,
    carryOverEnabled
  );
  const safe = calculateSafeToSpend(
    budgets,
    transactions,
    subscriptions,
    activeMonth,
    activeToday,
    carryOverEnabled
  );
  const forecast = calculateMonthEndForecast(transactions, subscriptions, activeMonth, activeToday);
  const income = getActualIncomeForMonth(transactions, activeMonth, activeToday);
  const nonRecurring = getActualNonRecurringExpensesForMonth(transactions, activeMonth, activeToday);
  const subTotalThisMonth = forecast.totalSubscriptionsInMonth;
  const monthlySubEq = getMonthlyEquivalentCost(subscriptions, activeToday);

  const cats = new Set<string>([
    ...Object.keys(evalMonth.categorySpent),
    ...Object.keys(evalMonth.categoryBudgets),
  ]);

  const activeSubs = subscriptions
    .filter((s) => getSubscriptionStatusLabel(s, activeToday) !== 'ended')
    .map((s) => ({
      name: s.name,
      amount: paiseToRupeeNumber(getCurrentPrice(s, activeToday)),
      cycle: s.cycle,
      category: s.category,
    }));

  return {
    activeDate: activeToday,
    month: activeMonth,
    monthTotals: {
      income: paiseToRupeeNumber(income),
      actualExpense: paiseToRupeeNumber(evalMonth.spentToDate),
      nonRecurringExpense: paiseToRupeeNumber(nonRecurring),
      subscriptionExpenseThisMonth: paiseToRupeeNumber(subTotalThisMonth),
      monthlyEquivalentSubscriptions: paiseToRupeeNumber(monthlySubEq),
    },
    categoryTotals: [...cats]
      .map((category) => ({
        category,
        spent: paiseToRupeeNumber(evalMonth.categorySpent[category] ?? 0),
        budget: paiseToRupeeNumber(evalMonth.categoryBudgets[category] ?? 0),
      }))
      .sort((a, b) => b.spent - a.spent),
    budget: {
      hasBudget: evalMonth.hasBudget,
      baseBudget: paiseToRupeeNumber(evalMonth.baseBudget),
      carryOver: paiseToRupeeNumber(evalMonth.carryOver),
      effectiveBudget: paiseToRupeeNumber(evalMonth.effectiveBudget),
      utilisationPct: Math.round(evalMonth.overallUtilisation * 1000) / 10,
    },
    forecast: {
      monthEndSpend: paiseToRupeeNumber(forecast.monthEndSpend),
      nonRecurringSpendSoFar: paiseToRupeeNumber(forecast.nonRecurringSpendSoFar),
      dayOfMonth: forecast.dayOfMonth,
      daysInMonth: forecast.daysInMonth,
      totalSubscriptionsInMonth: paiseToRupeeNumber(forecast.totalSubscriptionsInMonth),
    },
    safeToSpend: {
      remaining: paiseToRupeeNumber(safe.remaining),
      safeToSpendToday: paiseToRupeeNumber(safe.safeToSpendToday),
      daysLeftIncludingToday: safe.daysLeftIncludingToday,
    },
    subscriptions: activeSubs,
  };
}

/**
 * Deterministic rule-based fallback for Lucent AI (never invents figures).
 */
export function buildRuleBasedFallback(
  payload: LucentAiPayload,
  fallbackReason: string,
  dataHash: string
): LucentAiResponse {
  const { monthTotals, budget, forecast, safeToSpend, categoryTotals, subscriptions } = payload;
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0,
    }).format(n);

  const topCat = categoryTotals.find((c) => c.spent > 0);
  const exceededCats = categoryTotals.filter((c) => c.budget > 0 && c.spent >= c.budget);
  const warningCats = categoryTotals.filter(
    (c) => c.budget > 0 && c.spent >= c.budget * 0.8 && c.spent < c.budget
  );

  const spendingAnalysis =
    monthTotals.actualExpense === 0
      ? `No expenses have been recorded yet for ${payload.month}. Add transactions or subscriptions to unlock pace analysis.`
      : `So far in ${payload.month} (day ${forecast.dayOfMonth} of ${forecast.daysInMonth}), you have spent ${fmt(monthTotals.actualExpense)} against ${fmt(monthTotals.income)} in income. Your month-end forecast is ${fmt(forecast.monthEndSpend)}${topCat ? `, led by ${topCat.category} at ${fmt(topCat.spent)}` : ''}.`;

  const savingsRecommendations: string[] = [];
  if (monthTotals.income > 0) {
    const gap = monthTotals.income - forecast.monthEndSpend;
    const projRate = (gap / monthTotals.income) * 100;
    if (gap >= 0) {
      savingsRecommendations.push(
        `At the current forecast of ${fmt(forecast.monthEndSpend)}, your projected savings gap is ${fmt(gap)} (${projRate.toFixed(1)}% of recorded income).`
      );
    } else {
      savingsRecommendations.push(
        `Your forecast of ${fmt(forecast.monthEndSpend)} exceeds recorded income (${fmt(monthTotals.income)}) by ${fmt(Math.abs(gap))}.`
      );
    }
  }
  if (exceededCats.length > 0) {
    const over = exceededCats[0];
    savingsRecommendations.push(
      `Pausing discretionary spending in ${over.category} prevents further overrun past ${fmt(over.budget)} (currently ${fmt(over.spent)}).`
    );
  }
  if (safeToSpend.daysLeftIncludingToday > 0 && budget.hasBudget) {
    savingsRecommendations.push(
      `Keep daily non-subscription spending at or below ${fmt(safeToSpend.safeToSpendToday)} for the remaining ${safeToSpend.daysLeftIncludingToday} day(s) to finish on budget.`
    );
  }
  if (savingsRecommendations.length === 0) {
    savingsRecommendations.push('Set an overall monthly budget and record monthly income to track concrete savings targets.');
  }

  const subRatio =
    monthTotals.income > 0
      ? ((monthTotals.monthlyEquivalentSubscriptions / monthTotals.income) * 100).toFixed(1)
      : null;
  const subscriptionAnalysis =
    subscriptions.length === 0
      ? 'No active subscriptions are currently tracked.'
      : `You have ${subscriptions.length} active recurring commitment(s) averaging ${fmt(monthTotals.monthlyEquivalentSubscriptions)}/month (${fmt(monthTotals.subscriptionExpenseThisMonth)} scheduled in ${payload.month})${subRatio ? `, equal to ${subRatio}% of recorded income` : ''}.`;

  const budgetSuggestions: LucentAiResponse['budgetSuggestions'] = [];
  for (const cat of exceededCats.slice(0, 2)) {
    const suggested = Math.ceil((cat.spent * 1.05) / 500) * 500;
    budgetSuggestions.push({
      category: cat.category,
      currentBudgetInr: cat.budget,
      suggestedBudgetInr: suggested,
      reason: `Current spend (${fmt(cat.spent)}) has already exceeded your ${fmt(cat.budget)} budget.`,
    });
  }
  for (const cat of warningCats.slice(0, 1)) {
    const suggested = Math.ceil((cat.spent * 1.15) / 500) * 500;
    budgetSuggestions.push({
      category: cat.category,
      currentBudgetInr: cat.budget,
      suggestedBudgetInr: suggested,
      reason: `Currently at ${Math.round((cat.spent / cat.budget) * 100)}% of your ${fmt(cat.budget)} budget with days left in the month.`,
    });
  }

  const actionableNextSteps: string[] = [];
  if (budget.hasBudget && forecast.monthEndSpend > budget.effectiveBudget) {
    actionableNextSteps.push(
      `Forecast (${fmt(forecast.monthEndSpend)}) is ${fmt(forecast.monthEndSpend - budget.effectiveBudget)} above your effective budget (${fmt(budget.effectiveBudget)}). Review your largest flexible category.`
    );
  } else if (!budget.hasBudget) {
    actionableNextSteps.push('Set an overall monthly budget in Budgets to unlock safe-to-spend tracking.');
  }
  if (warningCats.length > 0) {
    actionableNextSteps.push(`Monitor ${warningCats.map((c) => c.category).join(', ')} closely — currently above 80% utilisation.`);
  }
  if (subscriptions.length > 0) {
    actionableNextSteps.push('Review active subscriptions before renewal dates and pause any unused services.');
  }
  if (actionableNextSteps.length === 0) {
    actionableNextSteps.push('Keep logging transactions consistently so your forecast and health score remain accurate.');
  }

  return {
    spendingAnalysis,
    savingsRecommendations,
    subscriptionAnalysis,
    budgetSuggestions,
    actionableNextSteps,
    source: 'fallback',
    fallbackReason,
    generatedAt: getLocalTimestampLabel(),
    dataHash,
  };
}

export function hashPayload(payload: LucentAiPayload): string {
  return JSON.stringify({
    d: payload.activeDate,
    m: payload.monthTotals,
    c: payload.categoryTotals,
    b: payload.budget,
    s: payload.subscriptions,
  });
}

export function getMonthStartAndEnd(month: string): { start: string; end: string } {
  return { start: getMonthStart(month), end: getMonthEnd(month) };
}
