import { useMemo, useState } from 'react';
import { CalendarClock, History, Pause, Pencil, Play, Plus, Repeat, StopCircle, Trash2 } from 'lucide-react';
import { GlassCard } from '../components/GlassCard';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useFinance } from '../store/FinanceContext';
import {
  getCurrentPrice,
  getMonthlyEquivalentCost,
  getNextRenewalOccurrence,
  getSubscriptionStatusLabel,
  getYearlySubscriptionTotal,
} from '../lib/subscriptions';
import { getRenewalAlerts } from '../lib/calculations';
import { formatPaise } from '../lib/currency';
import { addDays, formatReadableDate, formatShortDate } from '../lib/dates';
import type { Subscription } from '../types/finance';

export function SubscriptionsPage() {
  const {
    data,
    activeToday,
    openAddSub,
    openEditSub,
    pauseSubscription,
    resumeSubscription,
    endSubscription,
    deleteSubscription,
  } = useFinance();

  const [deleteTarget, setDeleteTarget] = useState<Subscription | null>(null);
  const [endTarget, setEndTarget] = useState<Subscription | null>(null);

  const metrics = useMemo(() => {
    const monthlyEq = getMonthlyEquivalentCost(data.subscriptions, activeToday);
    const yearlyTotal = getYearlySubscriptionTotal(data.subscriptions, activeToday);
    const renewals = getRenewalAlerts(data.subscriptions, activeToday, 30);
    return { monthlyEq, yearlyTotal, renewals };
  }, [data.subscriptions, activeToday]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Subscriptions
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Recurring rent, EMIs, bills, and plans — derived automatically with zero duplicate entries
          </p>
        </div>
        <button
          type="button"
          onClick={openAddSub}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--bg-canvas)]"
        >
          <Plus className="h-4 w-4" />
          <span>Add subscription</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <GlassCard className="p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">Monthly equivalent</span>
          <div className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            <AnimatedNumber paise={metrics.monthlyEq} />
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Active non-paused plans</p>
        </GlassCard>

        <GlassCard className="p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">Yearly commitment</span>
          <div className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[var(--silver-bright)]">
            <AnimatedNumber paise={metrics.yearlyTotal} />
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Projected 12-month cost</p>
        </GlassCard>

        <GlassCard className="p-5">
          <span className="text-xs font-medium text-[var(--text-muted)]">Next 30 days</span>
          <div className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            {metrics.renewals.length} renewal{metrics.renewals.length === 1 ? '' : 's'}
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {formatPaise(metrics.renewals.reduce((s, r) => s + r.occurrence.amount, 0))} total due
          </p>
        </GlassCard>
      </div>

      {data.subscriptions.length === 0 ? (
        <GlassCard className="p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--glass-border)] bg-[var(--accent-silver-soft)] text-[var(--silver)]">
            <Repeat className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-[var(--text-primary)]">No subscriptions tracked yet</p>
          <p className="mx-auto max-w-sm text-xs text-[var(--text-muted)]">
            Add rent, broadband, EMIs, or streaming plans. Occurrences are generated automatically across every calendar month.
          </p>
          <button
            type="button"
            onClick={openAddSub}
            className="min-h-[44px] rounded-xl bg-[var(--accent-primary)] px-5 text-xs font-semibold text-[var(--bg-canvas)]"
          >
            Add First Subscription
          </button>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          {/* Subscription cards */}
          <div className="lg:col-span-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.subscriptions.map((sub) => {
              const status = getSubscriptionStatusLabel(sub, activeToday);
              const currentPrice = getCurrentPrice(sub, activeToday);
              const nextOcc = getNextRenewalOccurrence(sub, activeToday);

              const statusColor =
                status === 'active'
                  ? 'text-[var(--accent-emerald)]'
                  : status === 'paused'
                    ? 'text-[var(--warning)]'
                    : status === 'ended'
                      ? 'text-[var(--text-muted)]'
                      : 'text-[var(--accent-cyan)]';

              return (
                <GlassCard key={sub.id} variant="secondary" interactive className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-base font-semibold text-[var(--text-primary)]">
                          {sub.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {sub.category} · <span className="capitalize">{sub.cycle}</span> ·{' '}
                          <span className={`font-semibold capitalize ${statusColor}`}>{status}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">
                          {formatPaise(currentPrice)}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          /{sub.cycle === 'monthly' ? 'mo' : 'yr'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span>Anchor: {formatReadableDate(sub.startDate)}</span>
                      {nextOcc && status !== 'ended' && (
                        <span className="inline-flex items-center gap-1 text-[var(--silver-bright)]">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Next: {formatShortDate(nextOcc.date)}
                        </span>
                      )}
                      {sub.endDate && <span>Ends: {formatReadableDate(sub.endDate)}</span>}
                    </div>

                    {sub.priceHistory.length > 1 && (
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <History className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {sub.priceHistory.length} price changes · latest from {sub.priceHistory[sub.priceHistory.length - 1].from}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--divider)] pt-3">
                    <button
                      type="button"
                      onClick={() => openEditSub(sub)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--glass-border-hover)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    {status !== 'ended' &&
                      (status === 'paused' ? (
                        <button
                          type="button"
                          onClick={() => resumeSubscription(sub.id, addDays(activeToday, -1))}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] px-3 text-xs font-semibold text-[var(--accent-emerald)]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Resume</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => pauseSubscription(sub.id, activeToday)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--warning)]/35 bg-[var(--warning-soft)] px-3 text-xs font-semibold text-[var(--warning)]"
                        >
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </button>
                      ))}

                    {status !== 'ended' && (
                      <button
                        type="button"
                        onClick={() => setEndTarget(sub)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <StopCircle className="h-3.5 w-3.5" />
                        <span>End</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(sub)}
                      aria-label={`Delete ${sub.name}`}
                      className="ml-auto inline-flex min-h-[38px] items-center justify-center rounded-xl px-2.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </GlassCard>
              );
            })}
          </div>

          {/* Refined vertical renewal timeline */}
          <GlassCard className="lg:col-span-4 p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Renewal timeline
            </h2>

            {metrics.renewals.length === 0 ? (
              <p className="py-4 text-xs text-[var(--text-muted)]">No renewals in the next 30 days.</p>
            ) : (
              <div className="relative pl-5 space-y-4 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-[var(--divider)]">
                {metrics.renewals.slice(0, 10).map((r) => (
                  <div key={r.occurrence.key} className="relative flex items-start justify-between gap-3">
                    <span
                      className={`absolute -left-5 top-1.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--bg-canvas)] ${
                        r.urgency === 'today'
                          ? 'bg-[var(--danger)] shadow-[0_0_10px_var(--danger)]'
                          : r.urgency === 'tomorrow'
                            ? 'bg-[var(--warning)] shadow-[0_0_10px_var(--warning)]'
                            : 'bg-[var(--silver)] shadow-[0_0_8px_rgba(197,204,213,0.45)]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {r.occurrence.subscriptionName}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {r.urgency === 'today'
                          ? 'Due today'
                          : r.urgency === 'tomorrow'
                            ? 'Due tomorrow'
                            : formatShortDate(r.occurrence.date)}
                        {' · '}
                        {r.occurrence.cycle}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatPaise(r.occurrence.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
        description="Deleting this subscription removes ALL of its derived charge history across past and future months, which will recalculate historical totals and carry-over budgets. Ending it instead preserves past history while stopping future charges."
        confirmLabel="Delete permanently"
        secondaryActionLabel="End instead (safer)"
        onSecondaryAction={() => {
          if (deleteTarget) endSubscription(deleteTarget.id, addDays(activeToday, -1));
        }}
        onConfirm={() => {
          if (deleteTarget) deleteSubscription(deleteTarget.id);
        }}
      />

      <ConfirmDialog
        open={endTarget !== null}
        onClose={() => setEndTarget(null)}
        title={`End "${endTarget?.name ?? ''}"?`}
        description={`No new charges will be generated after ${activeToday}. All earlier charge history stays intact.`}
        confirmLabel="End subscription"
        confirmVariant="primary"
        onConfirm={() => {
          if (endTarget) endSubscription(endTarget.id, activeToday);
        }}
      />
    </div>
  );
}
