import React, { useEffect, useRef, useState } from 'react';

interface StreakBadgeProps {
  currentStreak: number;
  bestStreak?: number;
  showBest?: boolean;
  size?: 'sm' | 'md';
  forcePulseKey?: number;
  className?: string;
}

export const StreakBadge: React.FC<StreakBadgeProps> = ({
  currentStreak,
  bestStreak,
  showBest = false,
  size = 'sm',
  forcePulseKey = 0,
  className = '',
}) => {
  const prevStreakRef = useRef<number>(currentStreak);
  const [popping, setPopping] = useState(false);

  useEffect(() => {
    const increased = currentStreak > prevStreakRef.current;
    prevStreakRef.current = currentStreak;
    if (increased || forcePulseKey > 0) {
      if (currentStreak > 0) {
        setPopping(false);
        const raf = window.requestAnimationFrame(() => setPopping(true));
        const timer = window.setTimeout(() => setPopping(false), 580);
        return () => {
          window.cancelAnimationFrame(raf);
          window.clearTimeout(timer);
        };
      }
    }
  }, [currentStreak, forcePulseKey]);

  const active = currentStreak > 0;
  const paddingCls = size === 'md' ? 'px-3 py-1.5 text-sm gap-1.5' : 'px-2.5 py-1 text-xs gap-1';
  const emojiCls = size === 'md' ? 'text-base leading-none' : 'text-sm leading-none';

  return (
    <div className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      <span
        className={`inline-flex items-center rounded-full font-mono font-bold tabular-nums whitespace-nowrap transition-transform ${paddingCls} ${
          active
            ? 'bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-400 text-slate-950 shadow-sm shadow-orange-500/30 ring-1 ring-amber-300/60 dark:ring-amber-400/50'
            : 'bg-slate-100 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 ring-1 ring-slate-200 dark:ring-slate-700'
        } ${popping ? 'animate-streak-pop' : ''}`}
        title={
          bestStreak !== undefined
            ? `Current streak: ${currentStreak} day${currentStreak === 1 ? '' : 's'} · Best: ${bestStreak} day${bestStreak === 1 ? '' : 's'}`
            : `Current streak: ${currentStreak} day${currentStreak === 1 ? '' : 's'}`
        }
      >
        <span
          aria-hidden="true"
          className={`inline-block ${emojiCls} ${active ? 'streak-fire-icon' : 'grayscale opacity-45'}`}
        >
          🔥
        </span>
        <span>{currentStreak}</span>
      </span>

      {showBest && bestStreak !== undefined && (
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
          Best {bestStreak}
        </span>
      )}
    </div>
  );
};
