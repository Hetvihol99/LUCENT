import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

const SESSION_KEY = 'lucent_startup_seen_v1';

function shouldSkipStartup(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') return true;
  } catch {
    // Ignore storage access errors in private browsing contexts
  }
  return false;
}

export function StartupSequence() {
  const [visible, setVisible] = useState(() => !shouldSkipStartup());
  const [phase, setPhase] = useState<0 | 1 | 2>(0);

  const dismiss = useCallback(() => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (!visible) return;

    const t1 = window.setTimeout(() => setPhase(1), 420);
    const t2 = window.setTimeout(() => setPhase(2), 920);
    const t3 = window.setTimeout(dismiss, 1480);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('keydown', onKey);
    };
  }, [dismiss, visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Lucent startup animation"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          onClick={dismiss}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#050608] select-none cursor-pointer"
        >
          {/* Ambient emerging emerald & cyan light pool */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.78 }}
            animate={{
              opacity: phase >= 1 ? 0.36 : 0.08,
              scale: phase >= 1 ? 1.08 : 0.85,
            }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute h-[320px] w-[320px] rounded-full blur-[64px]"
            style={{
              background:
                'radial-gradient(circle, rgba(52,211,153,0.42) 0%, rgba(56,189,248,0.12) 48%, transparent 72%)',
            }}
          />

          {/* Liquid ripple ring radiating outward once the orb illuminates */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.55 }}
            animate={
              phase >= 1
                ? { opacity: [0, 0.6, 0], scale: [0.7, 1.85, 2.25] }
                : { opacity: 0, scale: 0.55 }
            }
            transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute h-40 w-40 rounded-full border border-[#34D399]/50"
          />

          {/* Central glass orb + Lucent emblem */}
          <motion.div
            initial={{ opacity: 0, scale: 0.86, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-32 w-32 items-center justify-center rounded-full border border-white/25"
            style={{
              background:
                'radial-gradient(circle at 32% 24%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 44%, rgba(5,6,8,0.68) 100%)',
              boxShadow:
                phase >= 1
                  ? 'inset 0 2px 4px rgba(255,255,255,0.42), inset 0 0 28px rgba(52,211,153,0.42), 0 24px 60px -12px rgba(52,211,153,0.32)'
                  : 'inset 0 2px 4px rgba(255,255,255,0.3), inset 0 -12px 24px rgba(0,0,0,0.6), 0 20px 50px -18px rgba(0,0,0,0.85)',
              backdropFilter: 'blur(18px) saturate(175%)',
              WebkitBackdropFilter: 'blur(18px) saturate(175%)',
              transition: 'box-shadow 480ms ease',
            }}
          >
            {/* Internal emerald liquid shimmer rise */}
            <motion.div
              aria-hidden="true"
              initial={{ height: '14%', opacity: 0.25 }}
              animate={{
                height: phase >= 1 ? '66%' : '20%',
                opacity: phase >= 1 ? 0.58 : 0.25,
              }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-full"
              style={{
                background:
                  'linear-gradient(180deg, rgba(52,211,153,0.36) 0%, rgba(16,185,129,0.52) 60%, rgba(6,78,59,0.68) 100%)',
                borderRadius: '0 0 9999px 9999px',
              }}
            />

            {/* Logo mark with metallic sheen sweep */}
            <div className="relative z-10 h-16 w-16 overflow-hidden rounded-[20px] border border-white/25 bg-[#050608] shadow-[0_12px_28px_-8px_rgba(0,0,0,0.85)]">
              <img
                src="/icons/lucent-mark.png"
                alt="Lucent"
                className="h-full w-full object-cover scale-[1.06]"
                draggable={false}
              />
              <span className="logo-sheen-sweep pointer-events-none absolute inset-0" aria-hidden="true" />
            </div>

            {/* Curved upper crystal dome reflection */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 left-4 h-12 w-20 -rotate-[24deg] rounded-full opacity-55"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0.08) 65%, transparent 100%)',
              }}
            />
          </motion.div>

          {/* Wordmark + tagline */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{
              opacity: phase >= 1 ? 1 : 0,
              y: phase >= 1 ? 0 : 12,
            }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 mt-7 text-center"
          >
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F1F3F5]">
              Lucent
            </h1>
            <p className="mt-1.5 text-xs font-medium tracking-[0.16em] uppercase text-[#A1A9B4]">
              Money, made clear.
            </p>
          </motion.div>

          {/* Subtle progress hairline */}
          <div className="relative z-10 mt-8 h-[2px] w-28 overflow-hidden rounded-full bg-white/10">
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: '0%' }}
              transition={{ duration: 1.38, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full rounded-full bg-gradient-to-r from-[#34D399] via-[#38BDF8] to-[#C5CCD5]"
            />
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismiss();
            }}
            className="absolute bottom-8 z-20 rounded-xl border border-white/18 bg-[#0D1117] px-3.5 py-1.5 text-[11px] font-medium text-[#C2CBD6] transition-colors hover:border-white/35 hover:text-[#F8FAFC]"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
