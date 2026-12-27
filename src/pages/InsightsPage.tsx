import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Calculator, ChevronDown, Globe2, Repeat, ShieldCheck } from 'lucide-react';
import { GlassCard } from '../components/GlassCard';
import { AnimatedInt } from '../components/AnimatedNumber';
import { GlassGlobe } from '../components/GlassGlobe';
import { useFinance } from '../store/FinanceContext';
import { getCategoryColor } from '../lib/categories';
import {
  calculateHealthScore,
  calculateMonthEndForecast,
  detectSpendingAnomalies,
  getActualIncomeForMonth,
  getBudgetVsActualChart,
  getCategoryBreakdownChart,
  getSixMonthTrend,
} from '../lib/calculations';
import { getMonthlyEquivalentCost, getYearlySubscriptionTotal } from '../lib/subscriptions';
import { formatPaise } from '../lib/currency';
import { formatMonthLabel, formatShortDate } from '../lib/dates';

const inrAxis = (v: number) =>
  v >= 1000 ? `₹${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : `₹${v}`;

const inrTooltip = (v: unknown) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(typeof v === 'number' ? v : Number(v ?? 0));

export function InsightsPage() {
  const { data, activeToday, activeMonth, resolvedTheme, openShowMath } = useFinance();
  const [globeOpen, setGlobeOpen] = useState(false);

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const trend = useMemo(
    () => getSixMonthTrend(data.transactions, data.subscriptions, activeToday),
    [data.transactions, data.subscriptions, activeToday]
  );

  const categoryData = useMemo(
    () => getCategoryBreakdownChart(data.transactions, data.subscriptions, activeMonth, activeToday),
    [data.transactions, data.subscriptions, activeMonth, activeToday]
  );

  const budgetVsActual = useMemo(
    () =>
      getBudgetVsActualChart(
        data.budgets,
        data.transactions,
        data.subscriptions,
        activeMonth,
        activeToday,
        data.settings.carryOver
      ),
    [data.budgets, data.transactions, data.subscriptions, activeMonth, activeToday, data.settings.carryOver]
  );

  const healthScore = useMemo(
    () =>
      calculateHealthScore(
        data.transactions,
        data.subscriptions,
        data.budgets,
        activeToday,
        data.settings.carryOver
      ),
    [data.transactions, data.subscriptions, data.budgets, activeToday, data.settings.carryOver]
  );

  const forecast = useMemo(
    () => calculateMonthEndForecast(data.transactions, data.subscriptions, activeMonth, activeToday),
    [data.transactions, data.subscriptions, activeMonth, activeToday]
  );

  const anomalies = useMemo(
    () => detectSpendingAnomalies(data.transactions, activeToday),
    [data.transactions, activeToday]
  );

  const incomeThisMonth = useMemo(
    () => getActualIncomeForMonth(data.transactions, activeMonth, activeToday),
    [data.transactions, activeMonth, activeToday]
  );

  const monthlySubEq = useMemo(
    () => getMonthlyEquivalentCost(data.subscriptions, activeToday),
    [data.subscriptions, activeToday]
  );
  const yearlySubTotal = useMemo(
    () => getYearlySubscriptionTotal(data.subscriptions, activeToday),
    [data.subscriptions, activeToday]
  );
  const subRatioPct = incomeThisMonth > 0 ? (monthlySubEq / incomeThisMonth) * 100 : 0;

  const hasTrendData = trend.some((t) => t.income > 0 || t.expense > 0);
  const topCategory = categoryData[0];

  const insightSentence = useMemo(() => {
    if (!hasTrendData) return 'Add transactions or load demo data to generate personalised spending insights.';
    const curr = trend[trend.length - 1];
    const prev = trend[trend.length - 2];
    const delta = prev && prev.expense > 0 ? ((curr.expense - prev.expense) / prev.expense) * 100 : null;
    if (topCategory && delta !== null) {
      return `${topCategory.category} leads ${formatMonthLabel(activeMonth)} at ${formatPaise(topCategory.paise)}. Total spend so far is ${Math.abs(delta).toFixed(0)}% ${delta >= 0 ? 'higher' : 'lower'} than last month's full spend.`;
    }
    if (topCategory) {
      return `${topCategory.category} leads ${formatMonthLabel(activeMonth)} spending at ${formatPaise(topCategory.paise)}.`;
    }
    return `You have recorded ${inrTooltip(curr.income)} in income this month with zero expenses so far.`;
  }, [activeMonth, hasTrendData, topCategory, trend]);

  const isDark = resolvedTheme === 'dark';
  const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(17,21,26,0.08)';
  const tickColor = isDark ? '#737D89' : '#626B76';
  const tooltipStyle = {
    backgroundColor: isDark ? 'rgba(14, 18, 26, 0.84)' : 'rgba(255, 255, 255, 0.88)',
    backdropFilter: 'blur(20px) saturate(180%)',
    WebkitBackdropFilter: 'blur(20px) saturate(180%)',
    border: `1px solid ${isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)'}`,
    borderRadius: '14px',
    boxShadow: isDark
      ? '0 16px 36px -12px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.22)'
      : '0 16px 36px -12px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.95)',
    color: isDark ? '#F1F3F5' : '#0F141A',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          Insights
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-2xl">{insightSentence}</p>
      </div>

      {/* Top quick analysis row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <GlassCard variant="secondary" className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Month-end forecast</span>
            <button
              type="button"
              onClick={() => openShowMath({ type: 'forecast', month: activeMonth })}
              className="text-[11px] font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
            >
              Math
            </button>
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {formatPaise(forecast.monthEndSpend)}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {forecast.isPastMonth ? 'Actual closed month' : `Official R9 forecast · Day ${forecast.dayOfMonth}/${forecast.daysInMonth}`}
          </p>
        </GlassCard>

        <GlassCard variant="secondary" className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Subscription cost</span>
            <Repeat className="h-3.5 w-3.5 text-[var(--silver)]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {formatPaise(monthlySubEq)}
            <span className="text-xs font-normal text-[var(--text-muted)]"> / mo</span>
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {formatPaise(yearlySubTotal)} / yr{incomeThisMonth > 0 ? ` · ${subRatioPct.toFixed(1)}% of income` : ''}
          </p>
        </GlassCard>

        <GlassCard variant="secondary" className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Health score</span>
            <button
              type="button"
              onClick={() => openShowMath({ type: 'health-score' })}
              className="text-[11px] font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
            >
              Breakdown
            </button>
          </div>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
            {healthScore.hasEnoughData ? (
              <>
                <AnimatedInt value={healthScore.totalScore} /> <span className="text-base font-medium text-[var(--text-muted)]">/ 100</span>
              </>
            ) : (
              'Not enough data'
            )}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {anomalies.length === 0 ? 'No anomalies flagged' : `${anomalies.length} anomaly flagged`}
          </p>
        </GlassCard>
      </div>

      {/* Chart 1: 6-month trend */}
      <GlassCard lightSweep className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Six-month income vs expense trend
          </h2>
          <span className="text-xs text-[var(--text-muted)]">INR</span>
        </div>

        {!hasTrendData ? (
          <div className="flex h-60 items-center justify-center text-sm text-[var(--text-muted)]">
            No transactions yet to plot a 6-month trend.
          </div>
        ) : (
          <div className="h-64 sm:h-72 w-full" aria-label="Six-month income versus expense line chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 12, left: -6, bottom: 0 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={inrAxis} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(val) => inrTooltip(val)} contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#34D399"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={!prefersReduced}
                  animationDuration={680}
                  animationEasing="ease-out"
                />
                <Line
                  type="monotone"
                  dataKey="expense"
                  name="Expense"
                  stroke={isDark ? '#C5CCD5' : '#374151'}
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={!prefersReduced}
                  animationDuration={720}
                  animationEasing="ease-out"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </GlassCard>

      {/* Chart 2 & 3 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <GlassCard className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Category breakdown
            </h2>
            <span className="text-xs text-[var(--text-muted)]">{formatMonthLabel(activeMonth)}</span>
          </div>

          {categoryData.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-[var(--text-muted)]">
              No expenses recorded in {formatMonthLabel(activeMonth)}.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-56 w-full" aria-label="Category spending donut chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="category"
                      innerRadius={54}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                      isAnimationActive={!prefersReduced}
                      animationDuration={640}
                      animationEasing="ease-out"
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell key={entry.category} fill={getCategoryColor(entry.category, idx)} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => inrTooltip(val)} contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {categoryData.map((entry, idx) => (
                  <div key={entry.category} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: getCategoryColor(entry.category, idx) }}
                      />
                      <span className="truncate text-[var(--text-secondary)]">{entry.category}</span>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatPaise(entry.paise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GlassCard>

        <GlassCard className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Budget vs actual
            </h2>
            <span className="text-xs text-[var(--text-muted)]">{formatMonthLabel(activeMonth)}</span>
          </div>

          {budgetVsActual.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-[var(--text-muted)]">
              Configure category budgets or add expenses to compare.
            </div>
          ) : (
            <div className="h-64 w-full" aria-label="Budget versus actual spending bar chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetVsActual} margin={{ top: 8, right: 8, left: -6, bottom: 8 }}>
                  <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: tickColor, fontSize: 10 }}
                    tickFormatter={(s: string) => (s.length > 10 ? `${s.slice(0, 9)}…` : s)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis tickFormatter={inrAxis} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val) => inrTooltip(val)} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="budget"
                    name="Budget"
                    fill={isDark ? '#2A313B' : '#CBD5E1'}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={!prefersReduced}
                    animationDuration={620}
                    animationEasing="ease-out"
                  />
                  <Bar
                    dataKey="actual"
                    name="Actual"
                    fill="#34D399"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={!prefersReduced}
                    animationDuration={700}
                    animationEasing="ease-out"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassCard>
      </div>

      {/* Health Score & Anomalies */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <GlassCard variant="secondary" className="lg:col-span-7 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
              <ShieldCheck className="h-5 w-5 text-[var(--silver)]" />
              <span>Financial Health Score</span>
            </h2>
            <button
              type="button"
              onClick={() => openShowMath({ type: 'health-score' })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3 text-xs font-medium text-[var(--silver)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text-primary)]"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Show the Math</span>
            </button>
          </div>

          {!healthScore.hasEnoughData ? (
            <div className="py-6 text-center space-y-1">
              <p className="font-display text-lg font-semibold text-[var(--text-primary)]">Not enough data</p>
              <p className="text-xs text-[var(--text-muted)]">{healthScore.reason}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-4xl font-bold tabular-nums text-[var(--accent-emerald)]">
                  <AnimatedInt value={healthScore.totalScore} />
                </span>
                <span className="text-sm text-[var(--text-muted)]">/ 100</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { title: 'Savings rate', data: healthScore.savingsRate },
                  { title: 'Budget adherence', data: healthScore.budgetAdherence },
                  { title: 'Subscription burden', data: healthScore.subscriptionBurden },
                  { title: 'Spending consistency', data: healthScore.spendingConsistency },
                ].map((item, idx) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-[var(--divider)] bg-black/[0.02] dark:bg-white/[0.02] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">{item.title}</span>
                      <span className="tabular-nums font-semibold text-[var(--silver-bright)]">
                        {item.data.score} / {item.data.max}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/[0.08]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${(item.data.score / item.data.max) * 100}%` }}
                        transition={{ duration: 0.65, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-full bg-[var(--accent-emerald)]"
                      />
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">{item.data.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GlassCard>

        <GlassCard variant="secondary" className="lg:col-span-5 p-5 sm:p-6 space-y-4">
          <div className="space-y-0.5">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
              <AlertTriangle className="h-5 w-5 text-[var(--warning)]" />
              <span>Spending anomalies</span>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Expenses &gt; 2.5× category median over previous 90 days (min. 5 prior samples)
            </p>
          </div>

          {anomalies.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              No statistical spending anomalies detected.
            </p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {anomalies.map((a) => (
                <div
                  key={a.transactionId}
                  className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {a.note || a.category}
                    </span>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-[var(--warning)]">
                      {formatPaise(a.amount)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {a.category} · {formatShortDate(a.date)} · Median {formatPaise(a.median)}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">{a.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Optional Interactive 3D Global Perspective */}
      <GlassCard variant="secondary" className="p-4 sm:p-5">
        <button
          type="button"
          onClick={() => setGlobeOpen((o) => !o)}
          aria-expanded={globeOpen}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--glass-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]">
              <Globe2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-sm font-semibold text-[var(--text-primary)]">
                Global perspective globe
              </span>
              <span className="block text-[11px] text-[var(--text-muted)]">
                Optional interactive 3D sphere · INR baseline
              </span>
            </span>
          </span>
          <motion.span
            animate={{ rotate: globeOpen ? 180 : 0 }}
            transition={{ duration: 0.22 }}
            className="text-[var(--text-muted)]"
          >
            <ChevronDown className="h-4 w-4" />
          </motion.span>
        </button>

        <AnimatePresence initial={false}>
          {globeOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="pt-5 border-t border-[var(--divider)] mt-4">
                <GlassGlobe isDark={isDark} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </GlassCard>
    </div>
  );
}
