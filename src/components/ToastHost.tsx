import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useFinance } from '../store/FinanceContext';

export function ToastHost() {
  const { toasts, dismissToast } = useFinance();

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2.5 px-4 sm:bottom-6 sm:items-end sm:px-6"
      aria-live="polite"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => {
          const isError = t.variant === 'error';
          const isWarning = t.variant === 'warning';
          const isSuccess = t.variant === 'success';

          const borderColor = isError
            ? 'border-[var(--danger)]/45'
            : isWarning
              ? 'border-[var(--warning)]/45'
              : isSuccess
                ? 'border-[var(--accent-emerald)]/45'
                : 'border-[var(--glass-border)]';

          const accentBar = isError
            ? 'bg-[var(--danger)]'
            : isWarning
              ? 'bg-[var(--warning)]'
              : isSuccess
                ? 'bg-[var(--accent-emerald)]'
                : 'bg-[var(--accent-cyan)]';

          const Icon = isError
            ? AlertCircle
            : isWarning
              ? AlertTriangle
              : isSuccess
                ? CheckCircle2
                : Info;

          const iconColor = isError
            ? 'text-[var(--danger)]'
            : isWarning
              ? 'text-[var(--warning)]'
              : isSuccess
                ? 'text-[var(--accent-emerald)]'
                : 'text-[var(--accent-cyan)]';

          const durationSec = (t.durationMs ?? (t.actionLabel ? 6500 : 4000)) / 1000;

          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className={`glass-modal pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-2xl border ${borderColor} text-sm text-[var(--text-primary)]`}
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <motion.span
                    initial={{ scale: 0.5, rotate: -18 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                    className={`inline-flex shrink-0 ${iconColor}`}
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </motion.span>
                  <span className="leading-snug">{t.message}</span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {t.actionLabel && t.onAction && (
                    <button
                      type="button"
                      onClick={() => {
                        t.onAction?.();
                        dismissToast(t.id);
                      }}
                      className="min-h-[34px] rounded-lg px-2.5 text-xs font-semibold text-[var(--accent-cyan)] transition-colors hover:bg-black/[0.06] dark:hover:bg-white/10"
                    >
                      {t.actionLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dismissToast(t.id)}
                    aria-label="Dismiss notification"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-black/[0.06] dark:hover:bg-white/10 hover:text-[var(--text-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Timed dismissal progress hairline */}
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: durationSec, ease: 'linear' }}
                className={`h-[2px] w-full origin-left opacity-80 ${accentBar}`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
