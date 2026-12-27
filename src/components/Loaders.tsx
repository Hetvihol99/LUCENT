import { motion } from 'motion/react';

/** Compact inline spinner that preserves button layout width */
export function ButtonSpinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border-2 border-current/25 border-t-current animate-spin ${className}`}
    />
  );
}

/** Crisp AI orb + 3-dot pulse thinking indicator (NO nested backdrop blur) */
export function AiOrbLoader({ label = 'Analyzing your numbers…' }: { label?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      role="status"
      aria-live="polite"
      className="max-w-sm rounded-2xl rounded-bl-md border border-[var(--divider)] bg-black/[0.03] dark:bg-[#141A22] p-4 space-y-3"
    >
      <div className="flex items-center gap-3">
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
          <span
            aria-hidden="true"
            className="ai-orb-pulse absolute inset-0 rounded-full blur-sm opacity-60"
            style={{
              background:
                'radial-gradient(circle, rgba(52,211,153,0.65) 0%, rgba(56,189,248,0.35) 60%, transparent 80%)',
            }}
          />
          <span
            aria-hidden="true"
            className="relative h-6 w-6 rounded-full border border-white/45"
            style={{
              background:
                'conic-gradient(from 0deg, rgba(52,211,153,0.9), rgba(56,189,248,0.9), rgba(197,204,213,0.75), rgba(52,211,153,0.9))',
              animation: 'ai-orb-spin 3.2s linear infinite',
            }}
          />
          <span
            aria-hidden="true"
            className="absolute h-2 w-2 rounded-full bg-white/95"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
            <span className="truncate">{label}</span>
            <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="ai-dot h-1.5 w-1.5 rounded-full bg-[var(--accent-emerald)]" style={{ animationDelay: '0ms' }} />
              <span className="ai-dot h-1.5 w-1.5 rounded-full bg-[var(--accent-cyan)]" style={{ animationDelay: '150ms' }} />
              <span className="ai-dot h-1.5 w-1.5 rounded-full bg-[var(--silver)]" style={{ animationDelay: '300ms' }} />
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">Real snapshot · notes stay private</p>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="glass-shimmer h-2.5 w-full rounded" />
        <div className="glass-shimmer h-2.5 w-4/5 rounded" />
      </div>
    </motion.div>
  );
}
