import type { LucentAiChatMessage, LucentAiPayload } from '../types/finance';
import { getLocalTimestampLabel } from './dates';

const fmtInr = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0,
  }).format(n);

/**
 * Deterministic rule-based Q&A fallback for conversational Lucent AI.
 * Strictly cites only real calculated values from the provided payload — never invents figures.
 */
export function buildChatRuleBasedFallback(
  question: string,
  payload: LucentAiPayload,
  fallbackReason: string
): LucentAiChatMessage {
  const q = question.toLowerCase();
  const { monthTotals, categoryTotals, budget, forecast, safeToSpend, subscriptions } = payload;

  const sortedCats = [...categoryTotals].filter((c) => c.spent > 0).sort((a, b) => b.spent - a.spent);
  const topCat = sortedCats[0];
  const sortedSubs = [...subscriptions].sort((a, b) => {
    const aEq = a.cycle === 'yearly' ? a.amount / 12 : a.amount;
    const bEq = b.cycle === 'yearly' ? b.amount / 12 : b.amount;
    return bEq - aEq;
  });
  const topSub = sortedSubs[0];
  const exceededCats = categoryTotals.filter((c) => c.budget > 0 && c.spent >= c.budget);
  const warningCats = categoryTotals.filter((c) => c.budget > 0 && c.spent >= c.budget * 0.8 && c.spent < c.budget);

  let answer = '';
  const factsCited: string[] = [];
  const suggestions: string[] = [];
  const followUpPrompts = [
    'Where did I spend the most money?',
    'Which subscriptions cost me the most?',
    'Am I exceeding my budget?',
  ];

  if (q.includes('sub') || q.includes('recurring')) {
    if (sortedSubs.length === 0) {
      answer = 'You currently have no active subscriptions recorded.';
    } else {
      const topEq = topSub.cycle === 'yearly' ? Math.round(topSub.amount / 12) : topSub.amount;
      answer = `Your highest recurring commitment is ${topSub.name} at ${fmtInr(topSub.amount)} per ${topSub.cycle === 'monthly' ? 'month' : 'year'} (≈${fmtInr(topEq)}/month). Across ${sortedSubs.length} active plan(s), your monthly equivalent is ${fmtInr(monthTotals.monthlyEquivalentSubscriptions)}.`;
      factsCited.push(`Monthly-equivalent subscriptions: ${fmtInr(monthTotals.monthlyEquivalentSubscriptions)}`);
      factsCited.push(`Scheduled in ${payload.month}: ${fmtInr(monthTotals.subscriptionExpenseThisMonth)}`);
      if (monthTotals.income > 0) {
        const pct = ((monthTotals.monthlyEquivalentSubscriptions / monthTotals.income) * 100).toFixed(1);
        factsCited.push(`Subscription ratio vs income: ${pct}%`);
      }
      suggestions.push(`Review whether ${topSub.name} or any lower-priority plan can be paused before its next renewal date.`);
    }
  } else if (q.includes('save') || q.includes('saving')) {
    const gap = budget.hasBudget ? budget.effectiveBudget - forecast.monthEndSpend : null;
    const targetMatch = question.replace(/,/g, '').match(/(\d{3,6})/);
    const requestedTarget = targetMatch ? Number(targetMatch[1]) : null;
    if (topCat) {
      factsCited.push(`Largest category: ${topCat.category} (${fmtInr(topCat.spent)})`);
    }
    factsCited.push(`Month-end forecast: ${fmtInr(forecast.monthEndSpend)}`);
    if (budget.hasBudget) {
      factsCited.push(`Effective budget: ${fmtInr(budget.effectiveBudget)}`);
    }
    if (requestedTarget && safeToSpend.daysLeftIncludingToday > 0) {
      const perDayTrim = Math.ceil(requestedTarget / safeToSpend.daysLeftIncludingToday);
      answer = `To save ${fmtInr(requestedTarget)} over the remaining ${safeToSpend.daysLeftIncludingToday} day(s) of ${payload.month}, reducing flexible spending by roughly ${fmtInr(perDayTrim)}/day would cover it.`;
      suggestions.push(`Start with your largest flexible spend category${topCat ? ` (${topCat.category})` : ''}.`);
    } else if (gap !== null && gap < 0) {
      answer = `Your forecast (${fmtInr(forecast.monthEndSpend)}) is currently ${fmtInr(Math.abs(gap))} above your effective budget (${fmtInr(budget.effectiveBudget)}).`;
      suggestions.push(`Trimming discretionary expenses toward ${fmtInr(safeToSpend.safeToSpendToday)}/day helps close the gap.`);
    } else {
      answer = `You have spent ${fmtInr(monthTotals.actualExpense)} so far against ${fmtInr(monthTotals.income)} in income, with a month-end forecast of ${fmtInr(forecast.monthEndSpend)}.`;
      suggestions.push(`Keep daily non-recurring spending within ${fmtInr(safeToSpend.safeToSpendToday)}/day for the remaining ${safeToSpend.daysLeftIncludingToday} day(s).`);
    }
  } else if (q.includes('exceed') || q.includes('budget') || q.includes('over')) {
    if (!budget.hasBudget) {
      answer = `You have not set an overall budget for ${payload.month} yet. Set one on the Budgets page to track utilisation and safe-to-spend.`;
    } else {
      const over = forecast.monthEndSpend > budget.effectiveBudget;
      answer = `You have used ${budget.utilisationPct.toFixed(1)}% of your ${fmtInr(budget.effectiveBudget)} effective budget so far (${fmtInr(monthTotals.actualExpense)}). Your month-end forecast is ${fmtInr(forecast.monthEndSpend)}, which is ${over ? `${fmtInr(forecast.monthEndSpend - budget.effectiveBudget)} over budget` : `${fmtInr(budget.effectiveBudget - forecast.monthEndSpend)} under budget`}.`;
      factsCited.push(`Effective budget: ${fmtInr(budget.effectiveBudget)}`);
      factsCited.push(`Safe to spend today: ${fmtInr(safeToSpend.safeToSpendToday)}/day`);
      if (exceededCats.length > 0) {
        factsCited.push(`Exceeded categories: ${exceededCats.map((c) => `${c.category} (${fmtInr(c.spent)}/${fmtInr(c.budget)})`).join(', ')}`);
      }
      if (warningCats.length > 0) {
        suggestions.push(`Watch ${warningCats.map((c) => c.category).join(', ')} closely — already above 80% utilisation.`);
      }
    }
  } else if (q.includes('most') || q.includes('where') || q.includes('top') || q.includes('category')) {
    if (!topCat) {
      answer = `No expenses have been recorded yet in ${payload.month}.`;
    } else {
      const share = monthTotals.actualExpense > 0 ? ((topCat.spent / monthTotals.actualExpense) * 100).toFixed(1) : '0';
      answer = `Your highest spending category in ${payload.month} is ${topCat.category} at ${fmtInr(topCat.spent)} (${share}% of actual spending so far).`;
      for (const c of sortedCats.slice(0, 3)) {
        factsCited.push(`${c.category}: ${fmtInr(c.spent)}${c.budget > 0 ? ` / ${fmtInr(c.budget)} budget` : ''}`);
      }
      suggestions.push(`Focusing on ${topCat.category} gives the fastest leverage on your month-end total.`);
    }
  } else {
    answer = `In ${payload.month} (day ${forecast.dayOfMonth} of ${forecast.daysInMonth}), actual spending is ${fmtInr(monthTotals.actualExpense)} against ${fmtInr(monthTotals.income)} in income. Your official month-end forecast is ${fmtInr(forecast.monthEndSpend)}.`;
    if (budget.hasBudget) {
      factsCited.push(`Effective budget: ${fmtInr(budget.effectiveBudget)} (${budget.utilisationPct.toFixed(1)}% used)`);
      factsCited.push(`Safe to spend: ${fmtInr(safeToSpend.safeToSpendToday)}/day (${safeToSpend.daysLeftIncludingToday}d left)`);
    }
    if (topCat) {
      factsCited.push(`Top category: ${topCat.category} (${fmtInr(topCat.spent)})`);
    }
    suggestions.push('Try asking about your top spending category, subscriptions, budget status, or a specific savings goal.');
  }

  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'assistant',
    content: answer,
    factsCited,
    suggestions,
    followUpPrompts,
    source: 'fallback',
    fallbackReason,
    timestamp: getLocalTimestampLabel(),
  };
}
