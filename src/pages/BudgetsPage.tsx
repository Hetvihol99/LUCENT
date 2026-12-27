import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Calculator, ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { GlassCard } from '../components/GlassCard';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { useFinance } from '../store/FinanceContext';
import { EXPENSE_CATEGORIES } from '../lib/categories';
import { evaluateBudgetChain, evaluateBudgetForMonth } from '../lib/calculations';
import { formatPaise, paiseToCsvRupeeString, parseRupeeInputToPaise } from '../lib/currency';
import { addMonthsToMonth, formatMonthLabel } from '../lib/dates';

export function BudgetsPage() {
  const {
    data,
    activeToday,
    activeMonth,
    upsertBudgetMonth,
    openShowMath,
    pushToast,
  } = useFinance();

  const [selectedMonth, setSelectedMonth] = useState(activeMonth);
  const [overallInput, setOverallInput] = useState('');
  const [overallError, setOverallError] = useState(false);
  const [categoryInputs, setCategoryInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    setSelectedMonth(activeMonth);
  }, [activeMonth]);

  const evalMonth = useMemo(
    () =>
      evaluateBudgetForMonth(
        data.budgets,
        data.transactions,
        data.subscriptions,
        selectedMonth,
        activeToday,
        data.settings.carryOver
      ),
    [data.budgets, data.transactions, data.subscriptions, selectedMonth, activeToday, data.settings.carryOver]
  );

  const carryOverHistory = useMemo(
    () =>
      evaluateBudgetChain(
        data.budgets,
        data.transactions,
        data.subscriptions,
        activeToday,
        data.settings.carryOver
      ).reverse(),
    [data.budgets, data.transactions, data.subscriptions, activeToday, data.settings.carryOver]
  );

  useEffect(() => {
    setOverallInput(evalMonth.baseBudget > 0 ? paiseToCsvRupeeString(evalMonth.baseBudget) : '');
    const map: Record<string, string> = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const val = evalMonth.categoryBudgets[cat] ?? 0;
      map[cat] = val > 0 ? paiseToCsvRupeeString(val) : '';
    }
    setCategoryInputs(map);
  }, [evalMonth.month, evalMonth.baseBudget, evalMonth.categoryBudgets]);

  const handleSave = () => {
    const overallPaise = overallInput.trim() ? parseRupeeInputToPaise(overallInput) : 0;
    if (overallPaise === null || overallPaise < 0) {
      setOverallError(true);
      pushToast({ message: 'Enter a valid non-negative overall budget amount.', variant: 'error' });
      return;
    }
    setOverallError(false);

    const categories: Record<string, number> = {};
    for (const [cat, raw] of Object.entries(categoryInputs)) {
      if (!raw.trim()) continue;
      const p = parseRupeeInputToPaise(raw);
      if (p === null || p < 0) {
        pushToast({ message: `Invalid budget value for ${cat}.`, variant: 'error' });
        return;
      }
      if (p > 0) categories[cat] = p;
    }

    upsertBudgetMonth({
      month: selectedMonth,
      overall: overallPaise,
      categories,
    });
  };

  const utilPercent = evalMonth.effectiveBudget > 0 ? evalMonth.overallUtilisation * 100 : 0;
  const barWidth = Math.min(100, Math.max(0, utilPercent));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Budgets
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Base budgets inherit forward automatically · Carry-over recalculates live
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-1">
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => addMonthsToMonth(m, -1))}
            aria-label="Previous month"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[132px] text-center text-sm font-semibold text-[var(--text-primary)]">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedMonth((m) => addMonthsToMonth(m, 1))}
            aria-label="Next month"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Overall overview */}
      <GlassCard className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Effective budget
              {evalMonth.isInherited && evalMonth.inheritedFromMonth
                ? ` · Inherited from ${evalMonth.inheritedFromMonth}`
                : ''}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <span className="font-display text-3xl sm:text-4xl font-bold tabular-nums text-[var(--text-primary)]">
                {evalMonth.hasBudget ? <AnimatedNumber paise={evalMonth.effectiveBudget} /> : 'Not set'}
              </span>
              {evalMonth.hasBudget && (
                <span className="text-xs tabular-nums text-[var(--text-secondary)]">
                  Base {formatPaise(evalMonth.baseBudget)}{' '}
                  <span className={evalMonth.carryOver >= 0 ? 'text-[var(--accent-emerald)]' : 'text-[var(--danger)]'}>
                    {evalMonth.carryOver >= 0 ? '+' : '−'} {formatPaise(Math.abs(evalMonth.carryOver))} carry-over
                  </span>
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => openShowMath({ type: 'carry-over', month: selectedMonth })}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3 text-xs font-medium text-[var(--silver)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text-primary)]"
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>Show the Math</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-[var(--text-secondary)]">Spent {formatPaise(evalMonth.spentToDate)}</span>
            <span
              className={`font-semibold ${
                evalMonth.overallAlert === 'exceeded'
                  ? 'text-[var(--danger)]'
                  : evalMonth.overallAlert === 'warning'
                    ? 'text-[var(--warning)]'
                    : 'text-[var(--accent-emerald)]'
              }`}
            >
              {evalMonth.effectiveBudget > 0 ? `${utilPercent.toFixed(1)}% used` : 'Set a budget'}
              {evalMonth.overallAlert === 'exceeded'
                ? ' · Exceeded'
                : evalMonth.overallAlert === 'warning'
                  ? ' · Warning'
                  : evalMonth.effectiveBudget > 0
                    ? ' · On track'
                    : ''}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--divider)] bg-black/10 dark:bg-white/[0.08] p-[1px]">
            <motion.div
              initial={false}
              animate={{ width: `${barWidth}%` }}
              transition={{ type: 'spring', stiffness: 120, damping: 22 }}
              className="h-full rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
              style={{
                background:
                  evalMonth.overallAlert === 'exceeded'
                    ? 'linear-gradient(90deg, #E11D48, #FB7185)'
                    : evalMonth.overallAlert === 'warning'
                      ? 'linear-gradient(90deg, #D97706, #FBBF24)'
                      : 'linear-gradient(90deg, #10B981, #34D399, #38BDF8)',
              }}
            />
          </div>
        </div>

        {evalMonth.categoryAlerts.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {evalMonth.categoryAlerts.map((ca) => (
              <div
                key={ca.category}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  ca.status === 'exceeded'
                    ? 'border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]'
                    : 'border-[var(--warning)]/35 bg-[var(--warning-soft)] text-[var(--warning)]'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {ca.category}: {Math.round(ca.utilisation * 100)}% ({ca.status === 'exceeded' ? 'Exceeded' : 'Warning'})
                </span>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* Budget editor (opaque surface for clean numeric entry) */}
      <div className="rounded-[22px] border border-[var(--glass-border)] bg-[var(--surface-solid)] dark:bg-[#0D1015] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Base budgets for {formatMonthLabel(selectedMonth)}
          </h2>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--accent-emerald)] px-4 text-xs font-semibold text-[#050608]"
          >
            <Save className="h-4 w-4" />
            <span>Save Budget</span>
          </button>
        </div>

        <div className="max-w-xs">
          <label htmlFor="overall-budget" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Overall monthly base budget (₹)
          </label>
          <input
            id="overall-budget"
            type="text"
            inputMode="decimal"
            placeholder="e.g., 30000"
            value={overallInput}
            onChange={(e) => {
              setOverallInput(e.target.value);
              if (overallError) setOverallError(false);
            }}
            className={`lucent-input min-h-[46px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] ${
              overallError ? 'shake-error' : ''
            }`}
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 pt-3 border-t border-[var(--divider)]">
          {EXPENSE_CATEGORIES.map((cat) => {
            const catBudget = evalMonth.categoryBudgets[cat] ?? 0;
            const catSpent = evalMonth.categorySpent[cat] ?? 0;
            const catUtil = catBudget > 0 ? (catSpent / catBudget) * 100 : 0;
            const catState =
              catBudget <= 0 ? 'none' : catUtil >= 100 ? 'exceeded' : catUtil >= 80 ? 'warning' : 'ok';

            return (
              <div key={cat} className="space-y-2 rounded-xl border border-[var(--divider)] bg-black/[0.015] dark:bg-white/[0.02] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`cat-${cat}`} className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {cat}
                  </label>
                  <span className="text-xs tabular-nums text-[var(--text-muted)] shrink-0">
                    {formatPaise(catSpent)}
                  </span>
                </div>

                <input
                  id={`cat-${cat}`}
                  type="text"
                  inputMode="decimal"
                  placeholder="Optional ₹"
                  value={categoryInputs[cat] ?? ''}
                  onChange={(e) => setCategoryInputs((p) => ({ ...p, [cat]: e.target.value }))}
                  className="lucent-input min-h-[42px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />

                {catBudget > 0 && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/[0.08]">
                      <motion.div
                        initial={false}
                        animate={{ width: `${Math.min(100, catUtil)}%` }}
                        transition={{ type: 'spring', stiffness: 140, damping: 24 }}
                        className="h-full rounded-full"
                        style={{
                          backgroundColor:
                            catState === 'exceeded'
                              ? 'var(--danger)'
                              : catState === 'warning'
                                ? 'var(--warning)'
                                : 'var(--accent-emerald)',
                        }}
                      />
                    </div>
                    <p
                      className={`text-[11px] font-medium tabular-nums ${
                        catState === 'exceeded'
                          ? 'text-[var(--danger)]'
                          : catState === 'warning'
                            ? 'text-[var(--warning)]'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {catUtil.toFixed(0)}% used ·{' '}
                      {catState === 'exceeded' ? 'Exceeded' : catState === 'warning' ? 'Warning' : 'On track'}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Carry-over history */}
      <div className="rounded-[22px] border border-[var(--glass-border)] bg-[var(--surface-solid)] dark:bg-[#0D1015] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Carry-over history
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            {data.settings.carryOver ? 'Carry-over enabled · Click any row for math' : 'Carry-over disabled in Settings'}
          </span>
        </div>

        {carryOverHistory.length === 0 ? (
          <p className="py-4 text-sm text-[var(--text-muted)]">
            Save a monthly budget above to begin tracking carry-over across months.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--divider)] text-xs text-[var(--text-muted)]">
                  <th className="py-2.5 pr-4 font-medium">Month</th>
                  <th className="py-2.5 px-3 font-medium text-right">Base</th>
                  <th className="py-2.5 px-3 font-medium text-right">Carry-over</th>
                  <th className="py-2.5 px-3 font-medium text-right">Effective</th>
                  <th className="py-2.5 px-3 font-medium text-right">Spent</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--divider)] tabular-nums">
                {carryOverHistory.map((row) => {
                  const balance = row.effectiveBudget - row.spentToDate;
                  return (
                    <tr
                      key={row.month}
                      onClick={() => openShowMath({ type: 'carry-over', month: row.month })}
                      className="cursor-pointer transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.025]"
                    >
                      <td className="py-3 pr-4 font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {formatMonthLabel(row.month)}
                        {row.isInherited && (
                          <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">(inherited)</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right text-[var(--text-secondary)]">
                        {formatPaise(row.baseBudget)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-medium ${
                          row.carryOver > 0
                            ? 'text-[var(--accent-emerald)]'
                            : row.carryOver < 0
                              ? 'text-[var(--danger)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {row.carryOver >= 0 ? '+' : '−'}
                        {formatPaise(Math.abs(row.carryOver))}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-[var(--text-primary)]">
                        {formatPaise(row.effectiveBudget)}
                      </td>
                      <td className="py-3 px-3 text-right text-[var(--text-secondary)]">
                        {formatPaise(row.spentToDate)}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-semibold ${
                          balance >= 0 ? 'text-[var(--accent-emerald)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {balance >= 0 ? '+' : '−'}
                        {formatPaise(Math.abs(balance))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
