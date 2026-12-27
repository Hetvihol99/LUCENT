interface LucentLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LucentLogoProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-[10px]',
  md: 'h-9 w-9 rounded-[12px]',
  lg: 'h-14 w-14 rounded-[18px]',
  xl: 'h-20 w-20 rounded-[24px]',
};

export function LucentLogo({
  size = 'md',
  showWordmark = false,
  showTagline = false,
  className = '',
}: LucentLogoProps) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <span
        className={`relative shrink-0 overflow-hidden border border-black/15 dark:border-white/22 bg-[#050608] shadow-[0_8px_22px_-8px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.28)] ${SIZE_CLASSES[size]}`}
      >
        <img
          src="/icons/lucent-mark.png"
          alt="Lucent"
          className="h-full w-full object-cover scale-[1.06]"
          draggable={false}
        />
        <span
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, transparent 42%, rgba(52,211,153,0.08) 100%)',
          }}
          aria-hidden="true"
        />
      </span>
      {(showWordmark || showTagline) && (
        <span className="flex min-w-0 flex-col leading-tight">
          {showWordmark && (
            <span className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              Lucent
            </span>
          )}
          {showTagline && (
            <span className="text-[11px] font-medium tracking-wide text-[var(--text-muted)] whitespace-nowrap">
              Money, made clear.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
