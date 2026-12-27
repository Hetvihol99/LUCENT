import { useMemo } from 'react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../store/FinanceContext';
import {
  calculateHealthScore,
  calculateMonthEndForecast,
  calculateSafeToSpend,
  evaluateBudgetForMonth,
} from '../lib/calculations';
import { formatPaise, formatPaiseExact } from '../lib/currency';
import { formatMonthLabel } from '../lib/dates';

function MathRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div
      className={`flex items-center justify-between gap-4 py-2.5 ${
        highlight ? 'border-t border-[var(--glass-border)] pt-3 font-semibold' : 'border-b border-[var(--divider)]'
      }`}
    >
      <span className={highlight ? 'text-sm text-[var(--text-primary)]' : 'text-xs text-[var(--text-secondary)]'}>
        {label}
      </span>
      <span
        className={`tabular-nums text-right ${
          highlight ? 'text-base text-[var(--accent-emerald)]' : 'text-sm text-[var(--text-primary)]'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

export function ShowMathModal() {
  const { mathTopic, closeShowMath, data, activeToday, activeMonth } = useFinance();

  const content = useMemo(() => {
    if (!mathTopic) return null;

    if (mathTopic.type === 'safe-to-spend') {
      const month = mathTopic.month ?? activeMonth;
      const safe = calculateSafeToSpend(
        data.budgets,
        data.transactions,
        data.subscriptions,
        month,
        activeToday,
        data.settings.carryOver
      );
      return {
        title: 'Safe-to-Spend — Show the Math',
        subtitle: `${formatMonthLabel(month)} · As of ${activeToday}`,
        formula:
          'remaining = effectiveBudget − spentToDate − futureSubscriptions − scheduledExpenses\nsafeToSpendToday = max(0, remaining) ÷ daysLeftIncludingToday',
        rows: [
          { label: 'Base monthly budget', value: formatPaise(safe.baseBudget) },
          {
            label: data.settings.carryOver ? 'Carry-over from previous month' : 'Carry-over (disabled)',
            value: `${safe.carryOver >= 0 ? '+' : '−'}${formatPaise(Math.abs(safe.carryOver))}`,
          },
          { label: 'Effective budget', value: formatPaise(safe.effectiveBudget) },
          { label: 'Spent to date (incl. charged & due today subs)', value: `−${formatPaise(safe.spentToDate)}` },
          { label: 'Future subscription charges this month', value: `−${formatPaise(safe.futureSubscriptionChargesThisMonth)}` },
          { label: 'Scheduled non-subscription expenses this month', value: `−${formatPaise(safe.scheduledExpensesThisMonth)}` },
          { label: 'Remaining balance', value: formatPaiseExact(safe.remaining) },
          { label: 'Days left including today', value: `${safe.daysLeftIncludingToday} day(s)` },
          {
            label: safe.remaining < 0 ? 'Overspend amount' : 'Safe to spend per day',
            value:
              safe.remaining < 0
                ? formatPaiseExact(safe.overspendAmount)
                : formatPaiseExact(safe.safeToSpendToday),
            highlight: true,
          },
        ],
      };
    }

    if (mathTopic.type === 'forecast') {
      const month = mathTopic.month ?? activeMonth;
      const f = calculateMonthEndForecast(data.transactions, data.subscriptions, month, activeToday);
      if (f.isPastMonth) {
        return {
          title: 'Month-End Spend — Actual',
          subtitle: `${formatMonthLabel(month)} (Completed month)`,
          formula: 'Past months display actual total spending rather than a forecast.',
          rows: [
            { label: 'Non-recurring expenses', value: formatPaise(f.nonRecurringSpendSoFar) },
            { label: 'Recurring & subscription charges', value: formatPaise(f.totalSubscriptionsInMonth) },
            { label: 'Actual total spend', value: formatPaiseExact(f.actualTotalSpend), highlight: true },
          ],
        };
      }
      return {
        title: 'Month-End Forecast — Show the Math',
        subtitle: `${formatMonthLabel(month)} · Official R9 formula`,
        formula:
          'Month-End Spend = (Non-recurring spend so far ÷ Day of month × Days in month) + All recurring charges for that month',
        rows: [
          { label: 'Non-recurring spend so far (excl. subscriptions)', value: formatPaiseExact(f.nonRecurringSpendSoFar) },
          { label: 'Day of month', value: `${f.dayOfMonth}` },
          { label: 'Days in month', value: `${f.daysInMonth}` },
          {
            label: 'Projected non-recurring spend',
            value: formatPaiseExact(f.projectedNonRecurring),
          },
          {
            label: 'All subscription occurrences in month (charged + upcoming)',
            value: `+${formatPaiseExact(f.totalSubscriptionsInMonth)}`,
          },
          {
            label: 'Official month-end forecast',
            value: formatPaiseExact(f.monthEndSpend),
            highlight: true,
          },
        ],
      };
    }

    if (mathTopic.type === 'carry-over') {
      const ev = evaluateBudgetForMonth(
        data.budgets,
        data.transactions,
        data.subscriptions,
        mathTopic.month,
        activeToday,
        data.settings.carryOver
      );
      return {
        title: 'Carry-Over — Show the Math',
        subtitle: formatMonthLabel(mathTopic.month),
        formula:
          'carryOver(month) = effectiveBudget(prevMonth) − spent(prevMonth)\neffectiveBudget(month) = baseBudget(month) + carryOver(month)',
        rows: [
          {
            label: 'Previous month',
            value: ev.previousMonth ? formatMonthLabel(ev.previousMonth) : 'First budget month',
          },
          {
            label: 'Previous effective budget',
            value: ev.previousMonth ? formatPaiseExact(ev.previousEffectiveBudget) : '—',
          },
          {
            label: 'Previous month spending',
            value: ev.previousMonth ? formatPaiseExact(ev.previousSpent) : '—',
          },
          {
            label: data.settings.carryOver ? 'Carry-over into this month' : 'Carry-over (currently off)',
            value: `${ev.carryOver >= 0 ? '+' : '−'}${formatPaiseExact(Math.abs(ev.carryOver))}`,
          },
          {
            label: ev.isInherited && ev.inheritedFromMonth
              ? `Base budget (inherited from ${ev.inheritedFromMonth})`
              : 'Base budget',
            value: formatPaiseExact(ev.baseBudget),
          },
          {
            label: 'Effective budget',
            value: formatPaiseExact(ev.effectiveBudget),
            highlight: true,
          },
        ],
      };
    }

    const hs = calculateHealthScore(
      data.transactions,
      data.subscriptions,
      data.budgets,
      activeToday,
      data.settings.carryOver
    );
    return {
      title: 'Financial Health Score — Show the Math',
      subtitle: `${formatMonthLabel(activeMonth)} · 0–100 scale`,
      formula: 'Savings Rate (35) + Budget Adherence (35) + Subscription Burden (15) + Spending Consistency (15)',
      rows: [
        {
          label: `Savings rate (${hs.savingsRate.ratePct.toFixed(1)}%, full at ≥20%)`,
          value: `${hs.savingsRate.score} / 35`,
        },
        {
          label: `Budget adherence (${hs.budgetAdherence.utilisationPct.toFixed(1)}% used)`,
          value: `${hs.budgetAdherence.score} / 35`,
        },
        {
          label: `Subscription burden (${hs.subscriptionBurden.ratioPct.toFixed(1)}% of income)`,
          value: `${hs.subscriptionBurden.score} / 15`,
        },
        {
          label: `Spending consistency (${hs.spendingConsistency.monthlySamples} prior mos)`,
          value: `${hs.spendingConsistency.score} / 15`,
        },
        {
          label: 'Total health score',
          value: hs.hasEnoughData ? `${hs.totalScore} / 100` : 'Not enough data',
          highlight: true,
        },
      ],
    };
  }, [activeMonth, activeToday, data.budgets, data.settings.carryOver, data.subscriptions, data.transactions, mathTopic]);

  return (
    <BottomSheet
      open={mathTopic !== null}
      onClose={closeShowMath}
      title={content?.title ?? 'Calculation details'}
      subtitle={content?.subtitle}
    >
      {content && (
        <div className="space-y-4">
          <pre className="whitespace-pre-wrap rounded-xl border border-[var(--glass-border)] bg-black/5 dark:bg-white/[0.04] p-3 text-xs leading-relaxed text-[var(--text-secondary)] font-mono">
            {content.formula}
          </pre>
          <div>
            {content.rows.map((r, i) => (
              <MathRow key={i} label={r.label} value={r.value} highlight={r.highlight} />
            ))}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            All derived figures are recalculated live from stored transactions, budgets, and the shared subscription occurrence engine.
          </p>
        </div>
      )}
    </BottomSheet>
  );
}
