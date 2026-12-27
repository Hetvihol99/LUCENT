import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { GlassCard } from '../components/GlassCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useFinance } from '../store/FinanceContext';
import { ALL_CATEGORIES } from '../lib/categories';
import { buildActivityEntries } from '../lib/calculations';
import { formatPaise, parseRupeeInputToPaise } from '../lib/currency';
import { compareDates, formatReadableDate } from '../lib/dates';
import type { ActivityEntry } from '../types/finance';

type SortKey = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

export function ActivityPage() {
  const {
    data,
    activeToday,
    openAddTx,
    openEditTx,
    deleteTransaction,
    openCsvModal,
    setPage,
  } = useFinance();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense' | 'subscription' | 'scheduled'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmt, setMinAmt] = useState('');
  const [maxAmt, setMaxAmt] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('date_desc');
  const [deleteTarget, setDeleteTarget] = useState<ActivityEntry | null>(null);

  const allEntries = useMemo(
    () => buildActivityEntries(data.transactions, data.subscriptions, activeToday),
    [data.transactions, data.subscriptions, activeToday]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minPaise = minAmt.trim() ? parseRupeeInputToPaise(minAmt) : null;
    const maxPaise = maxAmt.trim() ? parseRupeeInputToPaise(maxAmt) : null;

    const list = allEntries.filter((e) => {
      if (typeFilter === 'income' && e.type !== 'income') return false;
      if (typeFilter === 'expense' && e.type !== 'expense') return false;
      if (typeFilter === 'subscription' && e.source !== 'subscription') return false;
      if (typeFilter === 'scheduled' && !e.isScheduled) return false;
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (dateFrom && compareDates(e.date, dateFrom) < 0) return false;
      if (dateTo && compareDates(e.date, dateTo) > 0) return false;
      if (minPaise !== null && e.amount < minPaise) return false;
      if (maxPaise !== null && e.amount > maxPaise) return false;
      if (q) {
        const hay = `${e.note} ${e.category} ${e.date} ${e.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return compareDates(a.date, b.date);
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      return compareDates(b.date, a.date);
    });
  }, [allEntries, categoryFilter, dateFrom, dateTo, maxAmt, minAmt, search, sortBy, typeFilter]);

  const hasFilters =
    search !== '' ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '' ||
    minAmt !== '' ||
    maxAmt !== '';

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setDateFrom('');
    setDateTo('');
    setMinAmt('');
    setMaxAmt('');
  };

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const e of filtered) {
      if (e.isScheduled) continue;
      if (e.type === 'income') income += e.amount;
      else expense += e.amount;
    }
    return { income, expense };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Activity
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {filtered.length} entr{filtered.length === 1 ? 'y' : 'ies'} · Actual totals exclude Scheduled items
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCsvModal('import')}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--glass-border-hover)]"
          >
            <Upload className="h-4 w-4" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => openCsvModal('export')}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--glass-border-hover)]"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAddTx}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--bg-canvas)]"
          >
            <Plus className="h-4 w-4" />
            <span>Add entry</span>
          </button>
        </div>
      </div>

      {/* Filters (high-readability frosted form surface) */}
      <div className="glass-surface glass-secondary p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search transactions"
              placeholder="Search note, category, date…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="lucent-input min-h-[44px] sm:col-span-3 rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
            <option value="subscription">Subscriptions</option>
            <option value="scheduled">Scheduled</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="lucent-input min-h-[44px] sm:col-span-2 rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All categories</option>
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort activity"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="lucent-input min-h-[44px] sm:col-span-2 rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="date_desc">Newest</option>
            <option value="date_asc">Oldest</option>
            <option value="amount_desc">Highest ₹</option>
            <option value="amount_asc">Lowest ₹</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div>
            <label htmlFor="flt-from" className="mb-1 block text-[11px] text-[var(--text-muted)]">From date</label>
            <input
              id="flt-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="flt-to" className="mb-1 block text-[11px] text-[var(--text-muted)]">To date</label>
            <input
              id="flt-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-2.5 text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="flt-min" className="mb-1 block text-[11px] text-[var(--text-muted)]">Min ₹</label>
            <input
              id="flt-min"
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={minAmt}
              onChange={(e) => setMinAmt(e.target.value)}
              className="lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="flt-max" className="mb-1 block text-[11px] text-[var(--text-muted)]">Max ₹</label>
            <input
              id="flt-max"
              type="text"
              inputMode="decimal"
              placeholder="Any"
              value={maxAmt}
              onChange={(e) => setMaxAmt(e.target.value)}
              className="lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
            />
          </div>
          <div className="col-span-2 sm:col-span-1 flex items-end">
            <button
              type="button"
              disabled={!hasFilters}
              onClick={clearFilters}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--divider)] pt-3 text-xs tabular-nums">
          <span className="text-[var(--text-muted)]">Filtered actual totals (through {activeToday})</span>
          <div className="flex items-center gap-4">
            <span className="text-[var(--accent-emerald)] font-semibold">+{formatPaise(totals.income)}</span>
            <span className="text-[var(--text-primary)] font-semibold">−{formatPaise(totals.expense)}</span>
          </div>
        </div>
      </div>

      {/* Desktop opaque data table (md+) & Mobile compact cards (< md) — zero per-row blur */}
      <div className="rounded-[22px] border border-[var(--glass-border)] bg-[var(--surface-solid)] dark:bg-[#0D1015] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--text-primary)]">No matching entries</p>
            <p className="text-xs text-[var(--text-muted)]">
              {hasFilters ? 'Try clearing or widening your filters.' : 'Add your first income or expense entry to get started.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--divider)] bg-black/[0.02] dark:bg-white/[0.02] text-xs text-[var(--text-muted)]">
                    <th className="py-3 pl-5 pr-3 font-medium">Description</th>
                    <th className="py-3 px-3 font-medium">Category</th>
                    <th className="py-3 px-3 font-medium">Date</th>
                    <th className="py-3 px-3 font-medium">Type</th>
                    <th className="py-3 px-3 font-medium text-right">Amount</th>
                    <th className="py-3 pl-3 pr-5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--divider)]">
                  {filtered.map((entry) => (
                    <tr
                      key={entry.id}
                      className="transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.025]"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--divider)] ${
                              entry.type === 'income'
                                ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                : entry.source === 'subscription'
                                  ? 'bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                                  : 'bg-black/[0.03] dark:bg-white/[0.04] text-[var(--text-secondary)]'
                            }`}
                          >
                            {entry.type === 'income' ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : entry.source === 'subscription' ? (
                              <Repeat className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span className="truncate font-medium text-[var(--text-primary)] max-w-[260px]">
                            {entry.note || entry.category}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                        {entry.category}
                      </td>
                      <td className="py-3 px-3 text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                        {formatReadableDate(entry.date)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              entry.source === 'subscription'
                                ? 'bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                                : entry.type === 'income'
                                  ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-[var(--text-secondary)]'
                            }`}
                          >
                            {entry.source === 'subscription' ? 'Subscription' : entry.type === 'income' ? 'Income' : 'Expense'}
                          </span>
                          {entry.isScheduled && (
                            <span className="inline-flex items-center rounded-md bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--warning)]">
                              Scheduled
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                          entry.type === 'income'
                            ? 'text-[var(--accent-emerald)]'
                            : entry.isScheduled
                              ? 'text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {entry.type === 'income' ? '+' : '−'}
                        {formatPaise(entry.amount)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        {entry.source === 'transaction' && entry.transaction ? (
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => openEditTx(entry.transaction!)}
                              aria-label={`Edit ${entry.note || entry.category}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(entry)}
                              aria-label={`Delete ${entry.note || entry.category}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPage('subscriptions')}
                            className="min-h-[34px] rounded-lg px-2.5 text-xs font-medium text-[var(--silver)] hover:text-[var(--text-primary)]"
                          >
                            Manage
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile compact cards */}
            <div className="divide-y divide-[var(--divider)] md:hidden">
              {filtered.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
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

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {entry.note || entry.category}
                        </span>
                        {entry.source === 'subscription' && (
                          <span className="rounded bg-[var(--accent-cyan-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-cyan)]">
                            Subscription
                          </span>
                        )}
                        {entry.isScheduled && (
                          <span className="rounded bg-[var(--warning-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warning)]">
                            Scheduled
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {entry.category} · {formatReadableDate(entry.date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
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

                    {entry.source === 'transaction' && entry.transaction && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditTx(entry.transaction!)}
                          aria-label={`Edit ${entry.note || entry.category}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          aria-label={`Delete ${entry.note || entry.category}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete transaction?"
        description={`This will remove ${deleteTarget?.note || deleteTarget?.category} (${deleteTarget ? formatPaise(deleteTarget.amount) : ''}) and recalculate all subsequent carry-over months.`}
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteTarget?.transaction) {
            deleteTransaction(deleteTarget.transaction.id);
          }
        }}
      />

      {/* Keep GlassCard import usage explicit via optional subtle footer note */}
      <GlassCard variant="secondary" className="px-4 py-3 text-xs text-[var(--text-muted)]">
        Derived subscription charges appear with a <strong className="text-[var(--accent-cyan)]">Subscription</strong> label and are excluded from CSV exports to prevent double counting.
      </GlassCard>
    </div>
  );
}
