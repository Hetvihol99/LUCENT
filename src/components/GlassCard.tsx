import React, { useRef } from 'react';
import { motion } from 'motion/react';

interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  variant?: 'primary' | 'secondary' | 'floating';
  interactive?: boolean;
  lightSweep?: boolean;
  animateIn?: boolean;
  delay?: number;
  onClick?: () => void;
  ariaLabel?: string;
}

export function GlassCard({
  children,
  className = '',
  variant = 'primary',
  interactive = false,
  lightSweep = false,
  animateIn = false,
  delay = 0,
  onClick,
  ariaLabel,
}: GlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || e.pointerType !== 'mouse' || !ref.current) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty('--pointer-x', `${e.clientX - rect.left}px`);
    ref.current.style.setProperty('--pointer-y', `${e.clientY - rect.top}px`);
  };

  const variantClass =
    variant === 'secondary'
      ? 'glass-secondary'
      : variant === 'floating'
        ? 'glass-floating'
        : '';

  const hoverClass = interactive
    ? variant === 'secondary'
      ? 'glass-interactive hover:-translate-y-[1px] active:scale-[0.996]'
      : variant === 'floating'
        ? 'glass-interactive hover:-translate-y-[3px] active:scale-[0.99]'
        : 'glass-interactive hover:-translate-y-[2px] active:scale-[0.992]'
    : '';

  const sharedClass = `glass-surface ${variantClass} ${hoverClass} ${
    onClick ? 'cursor-pointer' : ''
  } ${className}`;

  const keyHandler = onClick
    ? (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }
    : undefined;

  if (animateIn) {
    return (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 12, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, delay, ease: [0.16, 1, 0.3, 1] }}
        onPointerMove={handlePointerMove}
        onClick={onClick}
        aria-label={ariaLabel}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={keyHandler}
        className={sharedClass}
      >
        {lightSweep && <span className="glass-light-sweep" aria-hidden="true" />}
        {interactive && <span className="glass-sheen" aria-hidden="true" />}
        <div className="relative z-10 h-full">{children}</div>
      </motion.div>
    );
  }

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onClick={onClick}
      aria-label={ariaLabel}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={keyHandler}
      className={sharedClass}
    >
      {lightSweep && <span className="glass-light-sweep" aria-hidden="true" />}
      {interactive && <span className="glass-sheen" aria-hidden="true" />}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
