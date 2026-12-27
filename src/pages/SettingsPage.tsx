import { useState } from 'react';
import {
  CalendarClock,
  Download,
  Lock,
  Monitor,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { GlassCard } from '../components/GlassCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useFinance } from '../store/FinanceContext';
import { getCorruptedBackup } from '../lib/storage';
import type { ThemeMode } from '../types/finance';

export function SettingsPage() {
  const {
    data,
    activeToday,
    isSimulatedDate,
    setTheme,
    setSimulatedDate,
    resetSimulatedDate,
    updateSettings,
    loadDemoData,
    clearAllData,
    openCsvModal,
  } = useFinance();

  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const hasData =
    data.transactions.length > 0 || data.subscriptions.length > 0 || data.budgets.length > 0;
  const hasBackup = Boolean(getCorruptedBackup());

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dark', label: 'Obsidian', icon: Moon },
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Appearance, budget carry-over, Time Lens, currency, data tools, and privacy
        </p>
      </div>

      {/* Appearance & Budget rules */}
      <GlassCard variant="secondary" className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Appearance</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Choose Obsidian dark, crisp light, or follow system preference
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-2xl border border-[var(--divider)] bg-black/[0.04] dark:bg-[#0A0D12] p-1">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = data.settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-[var(--accent-primary)] text-[var(--bg-canvas)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--divider)] pt-5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Currency</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Stored in exact integer paise and formatted using the Indian locale (en-IN)
            </p>
          </div>
          <span className="rounded-xl border border-[var(--glass-border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]">
            INR (₹)
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--divider)] pt-5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Budget carry-over</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Roll previous month surplus or deficit into the next month&apos;s effective budget
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={data.settings.carryOver}
            onClick={() => updateSettings({ carryOver: !data.settings.carryOver })}
            className={`relative h-8 w-14 shrink-0 rounded-full border transition-all duration-200 ${
              data.settings.carryOver
                ? 'border-[var(--accent-emerald)] bg-[var(--accent-emerald)] shadow-[0_0_16px_-4px_rgba(52,211,153,0.65)]'
                : 'border-[var(--glass-border)] bg-black/15 dark:bg-white/12'
            }`}
          >
            <span
              className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.28)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                data.settings.carryOver ? 'left-[27px]' : 'left-[3px]'
              }`}
            />
          </button>
        </div>
      </GlassCard>

      {/* Time Lens */}
      <GlassCard variant="secondary" className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[var(--silver)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Time Lens (Simulated Date)</h2>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Inspect forecasts, carry-over math, and renewal alerts on any calendar date. All screens update live.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="settings-sim-date" className="mb-1 block text-[11px] text-[var(--text-muted)]">
              Reference date {isSimulatedDate ? '(Simulated)' : '(Real local today)'}
            </label>
            <input
              id="settings-sim-date"
              type="date"
              value={activeToday}
              onChange={(e) => {
                if (e.target.value) setSimulatedDate(e.target.value);
              }}
              className="min-h-[44px] rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
            />
          </div>
          <button
            type="button"
            disabled={!isSimulatedDate}
            onClick={resetSimulatedDate}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-4 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to Today</span>
          </button>
        </div>
      </GlassCard>

      {/* Data Tools */}
      <GlassCard variant="secondary" className="p-5 sm:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Data management</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => openCsvModal('export')}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--glass-border)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--glass-border-hover)]"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => openCsvModal('import')}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--glass-border)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--glass-border-hover)]"
          >
            <Upload className="h-4 w-4" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (hasData) setConfirmDemoOpen(true);
              else loadDemoData();
            }}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--accent-silver-soft)] px-4 text-xs font-semibold text-[var(--text-primary)]"
          >
            <Sparkles className="h-4 w-4" />
            <span>Load Demo Data</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 text-xs font-semibold text-[var(--danger)]"
          >
            <Trash2 className="h-4 w-4" />
            <span>Clear All Data</span>
          </button>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          Stored in versioned browser localStorage (v{data.version}): {data.transactions.length} transactions,{' '}
          {data.subscriptions.length} subscriptions, {data.budgets.length} budget months.
          {hasBackup ? ' A backup of previously unreadable data is preserved.' : ''}
        </p>
      </GlassCard>

      {/* Privacy */}
      <GlassCard variant="secondary" className="p-5 flex items-start gap-3">
        <Lock className="h-4 w-4 shrink-0 text-[var(--silver)] mt-0.5" />
        <div className="space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">Privacy & security</p>
          <p>
            All transactions, subscriptions, and budgets stay inside your browser&apos;s local storage with zero external database or login. Optional Lucent AI requests pass through the server-side Express endpoint with <code className="font-mono">store: false</code> and never include private transaction notes.
          </p>
        </div>
      </GlassCard>

      <ConfirmDialog
        open={confirmDemoOpen}
        onClose={() => setConfirmDemoOpen(false)}
        title="Replace existing data with Demo Data?"
        description="Loading demo data replaces your current transactions, subscriptions, and budgets with 6 months of realistic Indian spending data. Deterministic IDs prevent duplicates when reloaded."
        confirmLabel="Replace with Demo Data"
        confirmVariant="primary"
        onConfirm={loadDemoData}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Clear all financial data?"
        description="This permanently removes all transactions, subscriptions, budgets, and demo data from this browser. The app will remain empty after reload."
        confirmLabel="Clear All Data"
        confirmVariant="danger"
        onConfirm={clearAllData}
      />
    </div>
  );
}
