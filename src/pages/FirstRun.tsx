import { ArrowRight, Database, ShieldAlert, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { GlassCard } from '../components/GlassCard';
import { LucentLogo } from '../components/LucentLogo';
import { useFinance } from '../store/FinanceContext';

export function FirstRun() {
  const { loadDemoData, startFresh, corrupted, recoverCorruptedStorage } = useFinance();

  const atmosphere = (
    <div className="obsidian-atmosphere" aria-hidden="true">
      <div className="ambient-orb ambient-orb-silver" />
      <div className="ambient-orb ambient-orb-emerald" />
      <div className="ambient-orb ambient-orb-cyan" />
      <div className="ambient-horizon" />
      <div className="ambient-grain" />
    </div>
  );

  if (corrupted) {
    return (
      <div className="relative flex min-h-[100dvh] items-center justify-center p-4">
        {atmosphere}
        <GlassCard variant="floating" className="relative z-10 w-full max-w-lg p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3 text-[var(--warning)]">
            <ShieldAlert className="h-6 w-6 shrink-0" />
            <h1 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              Saved data needs attention
            </h1>
          </div>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Lucent detected unreadable or unsupported data in browser storage. To protect your records, nothing has been overwritten automatically.
          </p>
          {corrupted.message && (
            <p className="rounded-xl border border-[var(--glass-border)] bg-black/5 dark:bg-white/[0.04] p-3 text-xs text-[var(--text-muted)] font-mono">
              {corrupted.message}
            </p>
          )}
          <button
            type="button"
            onClick={recoverCorruptedStorage}
            className="min-h-[48px] w-full rounded-2xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-[var(--bg-canvas)]"
          >
            Back up & start fresh
          </button>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center p-4 sm:p-8">
      {atmosphere}

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-2xl"
      >
        <GlassCard variant="floating" className="p-7 sm:p-12 text-center space-y-7">
          <div className="flex flex-col items-center gap-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.06 }}
            >
              <LucentLogo size="xl" />
            </motion.div>
            <div>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[var(--text-primary)]">
                Lucent
              </h1>
              <p className="mt-2 text-base sm:text-lg text-[var(--silver)]">
                Money, made clear.
              </p>
            </div>
          </div>

          <p className="mx-auto max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
            Expense tracking, recurring subscriptions, carry-over budgets, and month-end forecasting in INR — stored privately in your browser with no account required.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={loadDemoData}
              className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--bg-canvas)] shadow-lg transition-transform hover:-translate-y-[1px] active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Load Demo Data</span>
            </button>

            <button
              type="button"
              onClick={startFresh}
              className="glass-btn flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-[var(--text-primary)] active:scale-[0.98]"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>Start Fresh</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            Demo data includes 6 months of realistic Indian spending, 6 subscriptions, and sample budgets. Clear all data anytime in Settings.
          </p>
        </GlassCard>
      </motion.div>
    </div>
  );
}
