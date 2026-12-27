import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  ChevronRight,
  Home,
  LineChart,
  ListOrdered,
  Moon,
  MoreHorizontal,
  Plus,
  Repeat,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  Undo2,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFinance } from '../store/FinanceContext';
import type { PageId } from '../types/finance';
import { formatShortDate } from '../lib/dates';
import { BottomSheet } from './BottomSheet';
import { LucentLogo } from './LucentLogo';

interface NavItem {
  id: PageId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'home', label: 'Home', description: 'Financial cockpit', icon: Home },
  { id: 'activity', label: 'Activity', description: 'Transactions & ledger', icon: ListOrdered },
  { id: 'subscriptions', label: 'Subscriptions', description: 'Recurring plans', icon: Repeat },
  { id: 'budgets', label: 'Budgets', description: 'Targets & carry-over', icon: Wallet },
  { id: 'insights', label: 'Insights', description: 'Trends & health score', icon: LineChart },
  { id: 'ai', label: 'Lucent AI', description: 'Assistant & analysis', icon: Sparkles },
];

const MORE_ITEMS: NavItem[] = [
  { id: 'insights', label: 'Insights', description: 'Charts, anomalies & health score', icon: LineChart },
  { id: 'ai', label: 'Lucent AI', description: 'Conversational Gemini assistant', icon: Sparkles },
  { id: 'settings', label: 'Settings', description: 'Theme, Time Lens & data tools', icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    page,
    setPage,
    activeToday,
    isSimulatedDate,
    setSimulatedDate,
    resetSimulatedDate,
    resolvedTheme,
    setTheme,
    openAddTx,
    canUndo,
    undo,
    lastUndoLabel,
  } = useFinance();

  const [lensOpen, setLensOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Pause decorative background & orb animations when the browser tab is hidden
  useEffect(() => {
    const syncVisibility = () => {
      document.documentElement.classList.toggle('lucent-hidden-tab', document.hidden);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      document.documentElement.classList.remove('lucent-hidden-tab');
    };
  }, []);

  const toggleTheme = () => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  const currentNavLabel =
    PRIMARY_NAV.find((n) => n.id === page)?.label ??
    (page === 'settings' ? 'Settings' : 'Lucent');

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-clip">
      {/* Clean obsidian / porcelain lighting — no fog wash or particles behind text */}
      <div className="obsidian-atmosphere" aria-hidden="true">
        <div className="ambient-orb ambient-orb-silver" />
        <div className="ambient-orb ambient-orb-emerald" />
        <div className="ambient-orb ambient-orb-cyan" />
        <div className="ambient-grain" />
      </div>

      <div className="relative z-10 flex min-h-[100dvh] w-full sm:gap-4 sm:p-3 lg:p-4">
        {/* Tablet icon rail (640px–1023px) & Desktop Floating Liquid Glass sidebar (1024px+) */}
        <aside
          aria-label="Primary navigation"
          className="obsidian-sidebar hidden sm:flex sm:w-[76px] lg:w-[248px] shrink-0 flex-col sticky top-3 lg:top-4 h-[calc(100dvh-1.5rem)] lg:h-[calc(100dvh-2rem)] rounded-[26px] px-3 py-5 justify-between overflow-hidden"
        >
          <div className="space-y-6">
            {/* Brand mark + wordmark */}
            <button
              type="button"
              onClick={() => setPage('home')}
              className="flex w-full items-center justify-center lg:justify-start px-1.5 py-1 text-left transition-transform active:scale-[0.98]"
              aria-label="Lucent Home"
            >
              <LucentLogo size="md" />
              <span className="hidden lg:flex ml-3 flex-col leading-tight">
                <span className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                  Lucent
                </span>
                <span className="text-[10px] font-medium tracking-wide text-[var(--text-muted)] whitespace-nowrap">
                  Money, made clear.
                </span>
              </span>
            </button>

            <nav className="space-y-1">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPage(item.id)}
                    aria-current={active ? 'page' : undefined}
                    title={item.label}
                    className={`relative flex min-h-[44px] w-full items-center justify-center lg:justify-start gap-3 rounded-2xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="lucent-sidebar-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-2xl border border-[var(--glass-border)] bg-[var(--accent-silver-soft)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                        aria-hidden="true"
                      />
                    )}
                    <motion.span
                      animate={{ scale: active ? 1.08 : 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                      className={`relative z-10 inline-flex shrink-0 ${active ? 'nav-icon-active' : ''}`}
                    >
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </motion.span>
                    <span className="relative z-10 hidden lg:inline truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom data/settings controls */}
          <div className="space-y-1.5 border-t border-[var(--divider)] pt-4">
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={openAddTx}
              className="btn-sheen flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent-primary)] px-3 text-sm font-semibold text-[var(--bg-canvas)] shadow-[0_8px_22px_-8px_rgba(0,0,0,0.55)]"
              title="Add transaction"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline whitespace-nowrap">Add entry</span>
            </motion.button>

            <button
              type="button"
              onClick={() => setPage('settings')}
              aria-current={page === 'settings' ? 'page' : undefined}
              title="Settings"
              className={`flex min-h-[42px] w-full items-center justify-center lg:justify-start gap-3 rounded-2xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                page === 'settings'
                  ? 'bg-[var(--accent-silver-soft)] text-[var(--text-primary)] border border-[var(--glass-border)]'
                  : 'text-[var(--text-secondary)] border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[var(--text-primary)]'
              }`}
            >
              <Settings className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline truncate">Settings</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex min-h-[42px] w-full items-center justify-center lg:justify-start gap-3 rounded-2xl px-3 text-sm font-medium text-[var(--text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              )}
              <span className="hidden lg:inline whitespace-nowrap">
                {resolvedTheme === 'dark' ? 'Light theme' : 'Obsidian dark'}
              </span>
            </button>
          </div>
        </aside>

        {/* Main workspace column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Compact frosted glass header */}
          <header className="glass-chrome sticky top-0 sm:top-3 lg:top-4 z-30 flex items-center justify-between gap-2 border-b sm:border sm:rounded-[20px] px-3 sm:px-5 h-14 pt-safe">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setPage('home')}
                className="flex sm:hidden shrink-0"
                aria-label="Lucent Home"
              >
                <LucentLogo size="sm" />
              </button>
              <span className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap truncate">
                {currentNavLabel}
              </span>
              {isSimulatedDate && (
                <span className="hidden md:inline-flex items-center rounded-full border border-[var(--accent-cyan)]/35 bg-[var(--accent-cyan-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-cyan)] whitespace-nowrap">
                  Simulated: {formatShortDate(activeToday)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {canUndo && (
                <button
                  type="button"
                  onClick={undo}
                  title={lastUndoLabel ? `Undo: ${lastUndoLabel}` : 'Undo last action'}
                  aria-label="Undo last action"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                >
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden md:inline">Undo</span>
                </button>
              )}

              {/* Time Lens */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setLensOpen((o) => !o)}
                  aria-label="Open Time Lens date picker"
                  aria-expanded={lensOpen}
                  className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    isSimulatedDate
                      ? 'border-[var(--accent-cyan)]/40 bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                      : 'border-[var(--glass-border)] text-[var(--text-secondary)] hover:border-[var(--glass-border-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">{formatShortDate(activeToday)}</span>
                </button>

                <AnimatePresence>
                  {lensOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                      className="glass-modal absolute right-0 top-12 z-50 w-64 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">Time Lens</span>
                        {isSimulatedDate && (
                          <span className="text-[11px] font-medium text-[var(--accent-cyan)]">Simulated</span>
                        )}
                      </div>
                      <div>
                        <label htmlFor="time-lens-date" className="mb-1 block text-[11px] text-[var(--text-muted)]">
                          Active reference date
                        </label>
                        <input
                          id="time-lens-date"
                          type="date"
                          value={activeToday}
                          onChange={(e) => {
                            if (e.target.value) setSimulatedDate(e.target.value);
                          }}
                          className="min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            resetSimulatedDate();
                            setLensOpen(false);
                          }}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--glass-border)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reset</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLensOpen(false)}
                          className="min-h-[40px] rounded-xl bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--bg-canvas)]"
                        >
                          Done
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Mobile More menu for Insights, Lucent AI & Settings */}
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-label="More pages"
                className={`flex sm:hidden h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                  page === 'insights' || page === 'ai' || page === 'settings'
                    ? 'border-[var(--glass-border-hover)] bg-[var(--accent-silver-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--glass-border)] text-[var(--text-secondary)]'
                }`}
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
            </div>
          </header>

          {isSimulatedDate && (
            <div className="flex sm:hidden items-center justify-between gap-2 border-b border-[var(--accent-cyan)]/25 bg-[var(--accent-cyan-soft)] px-4 py-1.5 text-xs text-[var(--accent-cyan)]">
              <span className="font-medium truncate">Simulated Date: {activeToday}</span>
              <button
                type="button"
                onClick={resetSimulatedDate}
                className="font-semibold underline underline-offset-2 shrink-0"
              >
                Reset
              </button>
            </div>
          )}

          {/* Main content */}
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 sm:px-2 lg:px-4 pt-6 pb-28 sm:pb-12">
            <AnimatePresence mode="wait">
              <motion.div
                key={page}
                initial={{ opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.992 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Mobile floating Liquid Glass bottom dock (< 640px) */}
      <nav
        aria-label="Mobile navigation"
        className="glass-chrome fixed bottom-2 inset-x-2.5 z-40 grid sm:hidden grid-cols-5 items-center rounded-[24px] border shadow-[0_18px_40px_-14px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.28)] px-1.5 pt-1 pb-safe"
      >
        <MobileTab id="home" label="Home" icon={Home} active={page === 'home'} onSelect={setPage} />
        <MobileTab id="activity" label="Activity" icon={ListOrdered} active={page === 'activity'} onSelect={setPage} />

        <div className="flex items-center justify-center">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            whileHover={{ y: -2 }}
            onClick={openAddTx}
            aria-label="Add transaction"
            className="btn-sheen relative flex h-12 w-12 -mt-6 items-center justify-center rounded-2xl border border-white/30 bg-[var(--accent-primary)] text-[var(--bg-canvas)] shadow-[0_12px_28px_-6px_rgba(0,0,0,0.68),0_0_20px_-6px_rgba(52,211,153,0.45)]"
          >
            <Plus className="h-5 w-5" />
          </motion.button>
        </div>

        <MobileTab
          id="subscriptions"
          label="Subs"
          icon={Repeat}
          active={page === 'subscriptions'}
          onSelect={setPage}
        />
        <MobileTab id="budgets" label="Budgets" icon={Wallet} active={page === 'budgets'} onSelect={setPage} />
      </nav>

      {/* Mobile More menu sheet */}
      <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More" subtitle="Analytics, AI assistant & preferences">
        <div className="space-y-2">
          {MORE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(item.id);
                  setMoreOpen(false);
                }}
                className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                  active
                    ? 'border-[var(--glass-border-hover)] bg-[var(--accent-silver-soft)]'
                    : 'border-[var(--divider)] bg-black/[0.02] dark:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="h-5 w-5 shrink-0 text-[var(--silver)]" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{item.label}</p>
                    <p className="text-xs text-[var(--text-muted)] truncate">{item.description}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}

function MobileTab({
  id,
  label,
  icon: Icon,
  active,
  onSelect,
}: {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  onSelect: (id: PageId) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-current={active ? 'page' : undefined}
      className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 transition-colors ${
        active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
      }`}
    >
      {active && (
        <motion.span
          layoutId="lucent-mobile-dock-pill"
          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
          className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--accent-silver-soft)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
          aria-hidden="true"
        />
      )}
      <motion.span
        animate={{ scale: active ? 1.1 : 1, y: active ? -1 : 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 28 }}
        className={`relative z-10 inline-flex ${active ? 'nav-icon-active' : ''}`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </motion.span>
      <span className="relative z-10 text-[11px] font-medium leading-none">{label}</span>
    </button>
  );
}
