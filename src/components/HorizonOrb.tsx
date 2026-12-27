import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { Calculator } from 'lucide-react';
import type { SafeToSpendResult } from '../types/finance';
import { AnimatedNumber } from './AnimatedNumber';
import { formatPaise } from '../lib/currency';

interface HorizonOrbProps {
  safeToSpend: SafeToSpendResult;
  onShowMath: () => void;
  onSetBudget: () => void;
}

export function HorizonOrb({ safeToSpend, onShowMath, onSetBudget }: HorizonOrbProps) {
  const {
    hasBudget,
    effectiveBudget,
    remaining,
    safeToSpendToday,
    overspendAmount,
    daysLeftIncludingToday,
    isPastMonth,
  } = safeToSpend;

  const fillRatio =
    !hasBudget || effectiveBudget <= 0 ? 0.16 : Math.max(0.06, Math.min(1, remaining / effectiveBudget));
  const fillPercent = Math.round(fillRatio * 100);
  const isOver = hasBudget && remaining < 0;
  const isTight = hasBudget && !isOver && fillRatio < 0.2;

  const statusWord = !hasBudget
    ? 'No budget set'
    : isPastMonth
      ? 'Closed month'
      : isOver
        ? 'Over budget'
        : isTight
          ? 'Pacing tight'
          : 'Healthy pace';

  const statusColor = isOver
    ? 'var(--danger)'
    : isTight
      ? 'var(--warning)'
      : 'var(--accent-emerald)';

  const waveTop = isOver ? '#FB7185' : isTight ? '#FBBF24' : '#34D399';
  const waveCrest = isOver ? '#FFE4E6' : isTight ? '#FEF3C7' : '#D1FAE5';
  const waveBack = isOver ? '#E11D48' : isTight ? '#D97706' : '#0284C7';

  const haloGradient = isOver
    ? 'radial-gradient(circle, rgba(251,113,133,0.22) 0%, transparent 72%)'
    : isTight
      ? 'radial-gradient(circle, rgba(251,191,36,0.20) 0%, transparent 72%)'
      : 'radial-gradient(circle, rgba(52,211,153,0.20) 0%, rgba(56,189,248,0.08) 46%, transparent 72%)';

  const liquidGradient = isOver
    ? 'linear-gradient(180deg, rgba(251,113,133,0.52) 0%, rgba(225,29,72,0.68) 54%, rgba(136,19,55,0.82) 100%)'
    : isTight
      ? 'linear-gradient(180deg, rgba(251,191,36,0.48) 0%, rgba(217,119,6,0.62) 54%, rgba(120,53,15,0.78) 100%)'
      : 'linear-gradient(180deg, rgba(52,211,153,0.44) 0%, rgba(16,185,129,0.56) 52%, rgba(6,78,59,0.78) 100%)';

  const rimTint = isOver
    ? 'rgba(251,113,133,0.46)'
    : isTight
      ? 'rgba(251,191,36,0.44)'
      : 'rgba(52,211,153,0.44)';

  const dispersionLeft = isOver
    ? 'rgba(251,113,133,0.42)'
    : isTight
      ? 'rgba(251,191,36,0.38)'
      : 'rgba(56,189,248,0.46)';

  const orbRef = useRef<HTMLButtonElement>(null);
  const [rippleKey, setRippleKey] = useState(0);
  const [glint, setGlint] = useState<{ x: number; y: number; active: boolean }>({
    x: 34,
    y: 26,
    active: false,
  });

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 220, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 220, damping: 24 });

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse' || !orbRef.current) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = orbRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    rawRotateY.set((nx - 0.5) * 10);
    rawRotateX.set((0.5 - ny) * 10);
    setGlint({ x: nx * 100, y: ny * 100, active: true });
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    setGlint((g) => ({ ...g, active: false }));
  };

  const handleOrbClick = () => {
    setRippleKey((k) => k + 1);
    if (hasBudget) onShowMath();
    else onSetBudget();
  };

  return (
    <div className="flex flex-col items-center justify-center gap-4 py-2">
      <div className="relative flex flex-col items-center" style={{ perspective: '900px' }}>
        {/* Soft realistic floor reflection disc echoing liquid state */}
        <div
          className="orb-shadow-breathe pointer-events-none absolute -bottom-3 h-6 w-40 rounded-full blur-md transition-all duration-500"
          style={{
            background: isOver
              ? 'radial-gradient(ellipse, rgba(251,113,133,0.42) 0%, rgba(225,29,72,0.16) 52%, transparent 76%)'
              : isTight
                ? 'radial-gradient(ellipse, rgba(251,191,36,0.38) 0%, rgba(217,119,6,0.14) 52%, transparent 76%)'
                : 'radial-gradient(ellipse, rgba(52,211,153,0.36) 0%, rgba(56,189,248,0.14) 52%, transparent 76%)',
          }}
          aria-hidden="true"
        />

        <motion.button
          ref={orbRef}
          type="button"
          onClick={handleOrbClick}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onPointerDown={() => setRippleKey((k) => k + 1)}
          whileTap={{ scale: 0.965 }}
          style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
          aria-label={
            hasBudget
              ? `Safe to spend today: ${formatPaise(safeToSpendToday)}. ${statusWord}. Remaining budget ${formatPaise(remaining)}. Click to show calculation.`
              : 'No monthly budget set. Click to set a budget.'
          }
          className="orb-levitate group relative flex h-56 w-56 sm:h-60 sm:w-60 items-center justify-center rounded-full select-none transition-transform duration-200 hover:scale-[1.018] focus-visible:outline-2 focus-visible:outline-[var(--accent-cyan)] focus-visible:outline-offset-4"
        >
          {/* Controlled ambient refraction halo */}
          <div
            className="absolute -inset-2.5 rounded-full opacity-65 blur-lg transition-opacity duration-300 group-hover:opacity-90"
            style={{ background: haloGradient }}
            aria-hidden="true"
          />

          {/* Curved outer meniscus glass ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full opacity-75"
            style={{
              background:
                'conic-gradient(from 310deg, rgba(255,255,255,0.65) 0deg, rgba(56,189,248,0.36) 65deg, rgba(255,255,255,0.08) 145deg, rgba(52,211,153,0.42) 235deg, rgba(255,255,255,0.18) 310deg, rgba(255,255,255,0.65) 360deg)',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 1.5px), black calc(100% - 1.5px))',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 1.5px), black calc(100% - 1.5px))',
            }}
          />

          {/* Liquid ripple burst on tap / click */}
          {rippleKey > 0 && (
            <span
              key={rippleKey}
              aria-hidden="true"
              className="orb-ripple-ring pointer-events-none absolute inset-0 rounded-full border"
              style={{ borderColor: waveTop }}
            />
          )}

          {/* Crystal-clear optical sphere shell — ZERO backdrop blur inside so text & liquid stay razor sharp */}
          <div
            className="relative h-full w-full overflow-hidden rounded-full border border-white/45 dark:border-white/35"
            style={{
              background:
                'radial-gradient(circle at 30% 18%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.05) 32%, rgba(6,10,15,0.38) 76%, rgba(4,6,9,0.68) 100%)',
              boxShadow: `
                inset 0 2px 3px rgba(255,255,255,0.72),
                inset 3px 0 8px ${dispersionLeft},
                inset -3px 0 8px ${rimTint},
                inset 0 -16px 28px rgba(0,0,0,0.48),
                0 24px 48px -16px rgba(0,0,0,0.76)
              `,
            }}
          >
            {/* Dynamic animated liquid fill synced to remaining budget */}
            <motion.div
              className="absolute inset-x-0 bottom-0"
              initial={false}
              animate={{ height: `${Math.max(10, Math.min(96, fillPercent))}%` }}
              transition={{ type: 'spring', stiffness: 72, damping: 18 }}
              style={{ background: liquidGradient }}
              aria-hidden="true"
            >
              {/* Back refraction wave (deeper color, crisp edge) */}
              <svg
                viewBox="0 0 400 32"
                preserveAspectRatio="none"
                className="orb-wave-track-slow absolute -top-[16px] left-0 h-4 w-[200%] opacity-52"
              >
                <path
                  fill={waveBack}
                  d="M0,16 C50,26 100,5 150,16 C200,26 250,5 300,16 C350,26 400,5 400,16 L400,32 L0,32 Z"
                />
              </svg>

              {/* Front translucent wave with crisp specular crest line */}
              <svg
                viewBox="0 0 400 32"
                preserveAspectRatio="none"
                className="orb-wave-track absolute -top-[19px] left-0 h-5 w-[200%] opacity-88"
              >
                <path
                  fill={waveTop}
                  fillOpacity="0.76"
                  d="M0,16 C50,4 100,28 150,16 C200,4 250,28 300,16 C350,4 400,28 400,16 L400,32 L0,32 Z"
                />
                <path
                  fill="none"
                  stroke={waveCrest}
                  strokeWidth="1.8"
                  strokeOpacity="0.82"
                  d="M0,16 C50,4 100,28 150,16 C200,4 250,28 300,16 C350,4 400,28 400,16"
                />
              </svg>

              {/* Internal liquid sheen & lower caustic rim reflection */}
              <div
                className="pointer-events-none absolute inset-x-4 top-2 h-8 rounded-full opacity-28"
                style={{
                  background: `linear-gradient(180deg, ${waveCrest} 0%, transparent 100%)`,
                }}
              />
              <div
                className="pointer-events-none absolute inset-x-7 bottom-1.5 h-3.5 rounded-full opacity-55"
                style={{
                  background: `radial-gradient(ellipse, ${waveCrest}, transparent 76%)`,
                }}
              />
            </motion.div>

            {/* Pointer-tracking internal refraction glint */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full transition-opacity duration-200"
              style={{
                opacity: glint.active ? 0.72 : 0,
                background: `radial-gradient(96px circle at ${glint.x}% ${glint.y}%, rgba(255,255,255,0.34), transparent 66%)`,
              }}
              aria-hidden="true"
            />

            {/* Crisp curved dome specular highlight (top-left optical reflection) */}
            <div
              className="pointer-events-none absolute top-2.5 left-6 h-16 w-32 -rotate-[24deg] rounded-full opacity-78"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.14) 48%, transparent 100%)',
              }}
              aria-hidden="true"
            />

            {/* Specular Arc 1 — primary outer upper optical curve */}
            <div
              className="pointer-events-none absolute inset-[5px] rounded-full border-t-[1.75px] border-l border-r-0 border-b-0 border-white/85"
              style={{
                maskImage: 'linear-gradient(148deg, black 0%, transparent 46%)',
                WebkitMaskImage: 'linear-gradient(148deg, black 0%, transparent 46%)',
              }}
              aria-hidden="true"
            />

            {/* Specular Arc 2 — secondary concentric inner curve (liquid glass refraction) */}
            <div
              className="pointer-events-none absolute inset-[13px] rounded-full border-t border-r border-l-0 border-b-0 border-white/55"
              style={{
                maskImage: 'linear-gradient(218deg, black 0%, transparent 42%)',
                WebkitMaskImage: 'linear-gradient(218deg, black 0%, transparent 42%)',
              }}
              aria-hidden="true"
            />

            {/* Crisp secondary pinpoint glint (top-right) */}
            <div
              className="pointer-events-none absolute top-6 right-8 h-2.5 w-5 rotate-[32deg] rounded-full bg-white/80 opacity-85"
              aria-hidden="true"
            />

            {/* Lower curved meniscus reflection arc */}
            <div
              className="pointer-events-none absolute inset-[6px] rounded-full border-b-[1.5px] border-white/55"
              style={{
                maskImage: 'linear-gradient(0deg, black 0%, transparent 30%)',
                WebkitMaskImage: 'linear-gradient(0deg, black 0%, transparent 30%)',
              }}
              aria-hidden="true"
            />

            {/* Center crisp financial readout (zero blur, high contrast) */}
            <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-5 text-center">
              <span className="text-[11px] font-semibold tracking-wide text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
                {hasBudget ? (isOver ? 'Overspent by' : 'Safe to spend / day') : 'Monthly target'}
              </span>

              {hasBudget ? (
                <div className="mt-1 font-display text-[32px] sm:text-[36px] font-bold tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.48)]">
                  <AnimatedNumber paise={isOver ? overspendAmount : safeToSpendToday} />
                </div>
              ) : (
                <span className="mt-2.5 inline-flex min-h-[40px] items-center rounded-xl bg-[var(--accent-emerald)] px-4 text-xs font-semibold text-[#050608] shadow-md">
                  Set budget
                </span>
              )}

              <span
                className="mt-2 rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] font-semibold tracking-tight transition-colors duration-300"
                style={{ color: isOver ? '#FDA4AF' : isTight ? '#FDE68A' : '#6EE7B7' }}
              >
                {statusWord}
                {hasBudget && !isPastMonth ? ` · ${daysLeftIncludingToday}d left` : ''}
              </span>

              {hasBudget && (
                <span className="mt-1.5 text-[11px] font-medium text-white/88 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
                  {formatPaise(remaining)} left ({Math.max(0, Math.min(100, Math.round((remaining / Math.max(1, effectiveBudget)) * 100)))}%)
                </span>
              )}
            </div>
          </div>
        </motion.button>
      </div>

      {hasBudget && (
        <button
          type="button"
          onClick={onShowMath}
          className="glass-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Show the Math</span>
        </button>
      )}
    </div>
  );
}
