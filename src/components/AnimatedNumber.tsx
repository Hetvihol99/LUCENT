import { useEffect, useRef, useState } from 'react';
import { formatPaise, formatPaiseExact, formatPaiseWhole } from '../lib/currency';

function useAnimatedValue(target: number, duration = 360): number {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = target;

    if (startVal === target) {
      setDisplay(target);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(target);
      return;
    }

    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + (target - startVal) * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [duration, target]);

  return display;
}

interface AnimatedNumberProps {
  paise: number;
  mode?: 'auto' | 'whole' | 'exact';
  className?: string;
}

export function AnimatedNumber({ paise, mode = 'auto', className = '' }: AnimatedNumberProps) {
  const display = useAnimatedValue(paise, 360);

  const text =
    mode === 'whole'
      ? formatPaiseWhole(display)
      : mode === 'exact'
        ? formatPaiseExact(display)
        : formatPaise(display);

  return <span className={`tabular-nums ${className}`}>{text}</span>;
}

interface AnimatedIntProps {
  value: number;
  suffix?: string;
  className?: string;
}

export function AnimatedInt({ value, suffix = '', className = '' }: AnimatedIntProps) {
  const display = useAnimatedValue(Math.round(value), 420);
  return (
    <span className={`tabular-nums ${className}`}>
      {display}
      {suffix}
    </span>
  );
}
