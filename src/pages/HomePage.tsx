import { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CalendarClock,
  ChevronRight,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { GlassCard } from '../components/GlassCard';
import { HorizonOrb } from '../components/HorizonOrb';
import { AnimatedInt, AnimatedNumber } from '../components/AnimatedNumber';
import { useFinance } from '../store/FinanceContext';
import {
  buildActivityEntries,
  calculateHealthScore,
  calculateMonthEndForecast,
  calculateSafeToSpend,
  detectSpendingAnomalies,
  evaluateBudgetForMonth,
  getActualIncomeForMonth,
  getRenewalAlerts,
} from '../lib/calculations';
import { formatPaise } from '../lib/currency';
import { formatMonthLabel, formatReadableDate, formatShortDate } from '../lib/dates';

export function HomePage() {
  const {
    data,
    activeToday,
    activeMonth,
    isSimulatedDate,
    setPage,
    openAddTx,
    openShowMath,
    loadDemoData,
  } = useFinance();

  const summary = useMemo(() => {
    const budgetEval = evaluateBudgetForMonth(
      data.budgets,
      data.transactions,
      data.subscriptions,
      activeMonth,
      activeToday,
      data.settings.carryOver
    );
    const safeToSpend = calculateSafeToSpend(
      data.budgets,
      data.transactions,
      data.subscriptions,
      activeMonth,
      activeToday,
      data.settings.carryOver
    );
    const forecast = calculateMonthEndForecast(
      data.transactions,
      data.subscriptions,
      activeMonth,
      activeToday
    );
    const income = getActualIncomeForMonth(data.transactions, activeMonth, activeToday);
    const renewalAlerts = getRenewalAlerts(data.subscriptions, activeToday, 7);
    const healthScore = calculateHealthScore(
      data.transactions,
      data.subscriptions,
      data.budgets,
      activeToday,
      data.settings.carryOver
    );
    const anomalies = detectSpendingAnomalies(data.transactions, activeToday);
    const recent = buildActivityEntries(data.transactions, data.subscriptions, activeToday).slice(0, 6);

    return {
      budgetEval,
      safeToSpend,
      forecast,
      income,
      renewalAlerts,
      healthScore,
      anomalies,
      recent,
    };
  }, [activeMonth, activeToday, data.budgets, data.settings.carryOver, data.subscriptions, data.transactions]);

  const isEmpty =
    data.transactions.length === 0 && data.subscriptions.length === 0 && data.budgets.length === 0;

  if (isEmpty) {
    return (
      <GlassCard className="p-8 sm:p-14 text-center space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--glass-border)] bg-[var(--accent-silver-soft)] text-[var(--text-primary)]">
          <Plus className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
          Money, made clear.
        </h1>
        <p className="mx-auto max-w-md text-sm text-[var(--text-secondary)]">
          Your ledger is empty and ready. Record your first transaction, set a monthly budget, or load realistic demo data to explore Lucent immediately.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={openAddTx}
            className="min-h-[46px] w-full sm:w-auto rounded-xl bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--bg-canvas)]"
          >
            Add Transaction
          </button>
          <button
            type="button"
            onClick={() => setPage('budgets')}
            className="min-h-[46px] w-full sm:w-auto rounded-xl border border-[var(--glass-border)] px-5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--glass-border-hover)]"
          >
            Set Monthly Budget
          </button>
          <button
            type="button"
            onClick={loadDemoData}
            className="min-h-[46px] w-full sm:w-auto rounded-xl border border-[var(--glass-border)] bg-[var(--accent-silver-soft)] px-5 text-sm font-semibold text-[var(--text-primary)]"
          >
            Load Demo Data
          </button>
        </div>
      </GlassCard>
    );
  }

  const hasBudgetAlerts =
    summary.budgetEval.overallAlert === 'warning' ||
    summary.budgetEval.overallAlert === 'exceeded' ||
    summary.budgetEval.categoryAlerts.length > 0;

  return (
    <div className="space-y-6">
      {/* Cockpit Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {formatReadableDate(activeToday)}
            {isSimulatedDate ? ' · Simulated Time Lens' : ''}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            {formatMonthLabel(activeMonth)}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage('ai')}
            className="glass-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-[0.98]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask Lucent AI</span>
          </button>
          <button
            type="button"
            onClick={openAddTx}
            className="btn-sheen inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--bg-canvas)] shadow-[0_8px_22px_-8px_rgba(0,0,0,0.55)] transition-transform hover:-translate-y-[1px] active:scale-[0.97]"
          >
            <Plus className="h-4 w-4" />
            <span>New entry</span>
          </button>
        </div>
      </div>

      {/* Asymmetric Liquid Glass Bento Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        {/* Hero Horizon Orb Card */}
        <GlassCard variant="floating" lightSweep animateIn className="lg:col-span-5 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Daily safe-to-spend
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {summary.budgetEval.hasBudget
                  ? `${formatPaise(summary.budgetEval.effectiveBudget)} effective budget`
                  : 'Set a budget to activate the orb'}
              </p>
            </div>
            {summary.budgetEval.hasBudget && (
              <span className="text-xs font-medium tabular-nums text-[var(--silver)]">
                {Math.round(summary.budgetEval.overallUtilisation * 100)}% used
              </span>
            )}
          </div>

          <HorizonOrb
            safeToSpend={summary.safeToSpend}
            onShowMath={() => openShowMath({ type: 'safe-to-spend', month: activeMonth })}
            onSetBudget={() => setPage('budgets')}
          />

          <div className="grid grid-cols-2 gap-4 border-t border-[var(--divider)] pt-4">
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Remaining budget</p>
              <p
                className={`mt-0.5 text-sm font-semibold tabular-nums ${
                  summary.safeToSpend.remaining < 0 ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {summary.budgetEval.hasBudget ? formatPaise(summary.safeToSpend.remaining) : '—'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[var(--text-muted)]">Upcoming subs</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--silver)]">
                {formatPaise(summary.safeToSpend.futureSubscriptionChargesThisMonth)}
              </p>
            </div>
          </div>
        </GlassCard>

        {/* Right Asymmetric Stack */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 content-start">
          {/* Monthly Income */}
          <GlassCard interactive animateIn delay={0.04} className="p-5 flex flex-col justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Monthly income</span>
            <div className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[var(--accent-emerald)]">
              <AnimatedNumber paise={summary.income} />
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
              Net cashflow: {formatPaise(summary.income - summary.budgetEval.spentToDate)}
            </p>
          </GlassCard>

          {/* Monthly Expenses */}
          <GlassCard interactive animateIn delay={0.08} className="p-5 flex flex-col justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Monthly expenses</span>
            <div className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              <AnimatedNumber paise={summary.budgetEval.spentToDate} />
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
              {summary.budgetEval.hasBudget
                ? `of ${formatPaise(summary.budgetEval.effectiveBudget)} effective budget`
                : 'No budget target set'}
            </p>
          </GlassCard>

          {/* Official Month-End Forecast */}
          <GlassCard interactive lightSweep animateIn delay={0.12} className="p-5 sm:col-span-2 flex flex-wrap items-center justify-between gap-4 border-l-2 border-l-[var(--accent-cyan)]">
            <div>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {summary.forecast.isPastMonth ? 'Actual month spend' : 'Month-end forecast'}
              </span>
              <div className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)]">
                <AnimatedNumber paise={summary.forecast.monthEndSpend} />
              </div>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Non-recurring pace + {formatPaise(summary.forecast.totalSubscriptionsInMonth)} recurring charges this month
              </p>
            </div>
            <button
              type="button"
              onClick={() => openShowMath({ type: 'forecast', month: activeMonth })}
              className="glass-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-3.5 text-xs font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Show the Math</span>
            </button>
          </GlassCard>

          {/* Financial Health Score with Animated Circular Ring */}
          <GlassCard variant="secondary" interactive animateIn delay={0.16} className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">Financial health</span>
              <button
                type="button"
                onClick={() => openShowMath({ type: 'health-score' })}
                className="text-[11px] font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
              >
                Breakdown
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                {summary.healthScore.hasEnoughData ? (
                  <>
                    <span className="font-display text-3xl font-bold tabular-nums text-[var(--text-primary)]">
                      <AnimatedInt value={summary.healthScore.totalScore} />
                    </span>
                    <span className="text-sm text-[var(--text-muted)]">/ 100</span>
                  </>
                ) : (
                  <span className="font-display text-lg font-semibold text-[var(--text-secondary)]">
                    Not enough data
                  </span>
                )}
              </div>

              {summary.healthScore.hasEnoughData && (
                <svg className="h-11 w-11 -rotate-90 shrink-0" viewBox="0 0 44 44" aria-hidden="true">
                  <circle
                    cx="22"
                    cy="22"
                    r="17"
                    fill="none"
                    stroke="var(--divider)"
                    strokeWidth="4"
                  />
                  <motion.circle
                    cx="22"
                    cy="22"
                    r="17"
                    fill="none"
                    stroke={
                      summary.healthScore.totalScore >= 70
                        ? 'var(--accent-emerald)'
                        : summary.healthScore.totalScore >= 45
                          ? 'var(--warning)'
                          : 'var(--danger)'
                    }
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={106.8}
                    initial={{ strokeDashoffset: 106.8 }}
                    animate={{
                      strokeDashoffset:
                        106.8 * (1 - Math.max(0, Math.min(100, summary.healthScore.totalScore)) / 100),
                    }}
                    transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                  />
                </svg>
              )}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--silver)]" />
              <span className="truncate">
                {summary.healthScore.hasEnoughData
                  ? `Savings ${summary.healthScore.savingsRate.score}/35 · Budget ${summary.healthScore.budgetAdherence.score}/35`
                  : 'Add income or budget'}
              </span>
            </div>
          </GlassCard>

          {/* Carry-over Summary */}
          <GlassCard variant="secondary" interactive className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {data.settings.carryOver ? 'Carry-over' : 'Carry-over (off)'}
              </span>
              {summary.budgetEval.hasBudget && (
                <button
                  type="button"
                  onClick={() => openShowMath({ type: 'carry-over', month: activeMonth })}
                  className="text-[11px] font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
                >
                  Math
                </button>
              )}
            </div>
            <div
              className={`mt-2 font-display text-3xl font-bold tabular-nums ${
                summary.budgetEval.carryOver > 0
                  ? 'text-[var(--accent-emerald)]'
                  : summary.budgetEval.carryOver < 0
                    ? 'text-[var(--danger)]'
                    : 'text-[var(--text-primary)]'
              }`}
            >
              {summary.budgetEval.hasBudget
                ? `${summary.budgetEval.carryOver >= 0 ? '+' : '−'}${formatPaise(Math.abs(summary.budgetEval.carryOver))}`
                : '—'}
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)] truncate">
              {summary.budgetEval.hasBudget
                ? `Base ${formatPaise(summary.budgetEval.baseBudget)}${summary.budgetEval.isInherited ? ' (inherited)' : ''}`
                : 'Configure a budget first'}
            </p>
          </GlassCard>
        </div>
      </div>

      {/* Budget & Anomaly Alerts Row */}
      {(hasBudgetAlerts || summary.anomalies.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {hasBudgetAlerts && (
            <GlassCard variant="secondary" className="p-5 space-y-3 border-l-2 border-l-[var(--warning)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
                  <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />
                  <span>Budget status alerts</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setPage('budgets')}
                  className="inline-flex min-h-[34px] items-center gap-1 text-xs font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
                >
                  <span>Budgets</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[var(--divider)]">
                {(summary.budgetEval.overallAlert === 'warning' ||
                  summary.budgetEval.overallAlert === 'exceeded') && (
                  <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="font-medium text-[var(--text-primary)]">Overall budget</span>
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        summary.budgetEval.overallAlert === 'exceeded'
                          ? 'text-[var(--danger)]'
                          : 'text-[var(--warning)]'
                      }`}
                    >
                      {summary.budgetEval.overallAlert === 'exceeded' ? 'Exceeded' : 'Warning'} ·{' '}
                      {Math.round(summary.budgetEval.overallUtilisation * 100)}%
                    </span>
                  </div>
                )}
                {summary.budgetEval.categoryAlerts.map((ca) => (
                  <div key={ca.category} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <span className="font-medium text-[var(--text-primary)]">{ca.category}</span>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {formatPaise(ca.spent)} of {formatPaise(ca.budget)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold tabular-nums ${
                        ca.status === 'exceeded' ? 'text-[var(--danger)]' : 'text-[var(--warning)]'
                      }`}
                    >
                      {ca.status === 'exceeded' ? 'Exceeded' : 'Warning'} · {Math.round(ca.utilisation * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}

          {summary.anomalies.length > 0 && (
            <GlassCard variant="secondary" className="p-5 space-y-3 border-l-2 border-l-[var(--warning)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Detected spending anomaly
                </h2>
                <button
                  type="button"
                  onClick={() => setPage('insights')}
                  className="inline-flex min-h-[34px] items-center gap-1 text-xs font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
                >
                  <span>Insights</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {summary.anomalies.slice(0, 2).map((a) => (
                <div
                  key={a.transactionId}
                  className="rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-soft)] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {a.category} · {formatShortDate(a.date)}
                    </span>
                    <span className="text-sm font-bold tabular-nums text-[var(--warning)]">
                      {formatPaise(a.amount)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{a.explanation}</p>
                </div>
              ))}
            </GlassCard>
          )}
        </div>
      )}

      {/* Renewals (7 days) & Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassCard variant="secondary" className="lg:col-span-5 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
              <CalendarClock className="h-4 w-4 text-[var(--silver)]" />
              <span>Upcoming subscriptions</span>
            </h2>
            <button
              type="button"
              onClick={() => setPage('subscriptions')}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
            >
              <span>Manage</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {summary.renewalAlerts.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              No renewals due in the next 7 days.
            </p>
          ) : (
            <div className="space-y-2">
              {summary.renewalAlerts.map((alert) => (
                <div
                  key={alert.occurrence.key}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                    alert.urgency === 'today'
                      ? 'border-[var(--danger)]/35 bg-[var(--danger-soft)]'
                      : alert.urgency === 'tomorrow'
                        ? 'border-[var(--warning)]/35 bg-[var(--warning-soft)]'
                        : 'border-[var(--divider)] bg-black/[0.02] dark:bg-white/[0.02]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {alert.occurrence.subscriptionName}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {alert.urgency === 'today'
                        ? 'Due today'
                        : alert.urgency === 'tomorrow'
                          ? 'Due tomorrow'
                          : `In ${alert.daysUntil} days (${formatShortDate(alert.occurrence.date)})`}
                      {' · '}
                      {alert.occurrence.cycle}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatPaise(alert.occurrence.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard variant="secondary" className="lg:col-span-7 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Recent activity
            </h2>
            <button
              type="button"
              onClick={() => setPage('activity')}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
            >
              <span>View all</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {summary.recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">No activity yet.</p>
          ) : (
            <div className="divide-y divide-[var(--divider)]">
              {summary.recent.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--divider)] ${
                        entry.type === 'income'
                          ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                          : entry.source === 'subscription'
                            ? 'bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                            : 'bg-black/[0.03] dark:bg-white/[0.04] text-[var(--text-secondary)]'
                      }`}
                    >
                      {entry.type === 'income' ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : entry.source === 'subscription' ? (
                        <Repeat className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {entry.note || entry.category}
                      </p>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        {entry.category} · {formatShortDate(entry.date)}
                        {entry.source === 'subscription' ? ' · Subscription' : ''}
                        {entry.isScheduled ? ' · Scheduled' : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-semibold tabular-nums ${
                      entry.type === 'income'
                        ? 'text-[var(--accent-emerald)]'
                        : entry.isScheduled
                          ? 'text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {entry.type === 'income' ? '+' : '−'}
                    {formatPaise(entry.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
