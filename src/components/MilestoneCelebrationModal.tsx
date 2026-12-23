import React, { useEffect, useMemo } from 'react';
import { X, Trophy } from 'lucide-react';
import type { StreakMilestone } from '../types';

export interface CelebrationPayload {
  milestone: StreakMilestone;
  habitName: string;
  streakCount: number;
}

interface MilestoneCelebrationModalProps {
  celebration: CelebrationPayload | null;
  onClose: () => void;
}

const CONFETTI_COLORS = [
  '#F97316',
  '#F59E0B',
  '#FACC15',
  '#FB923C',
  '#EF4444',
  '#FDE047',
  '#10B981',
  '#6366F1',
];

export const MilestoneCelebrationModal: React.FC<MilestoneCelebrationModalProps> = ({
  celebration,
  onClose,
}) => {
  useEffect(() => {
    if (!celebration) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [celebration, onClose]);

  const confettiPieces = useMemo(() => {
    if (!celebration) return [];
    return Array.from({ length: 24 }, (_, i) => {
      const leftPct = 4 + ((i * 93) % 92);
      const drift = ((i % 2 === 0 ? 1 : -1) * (10 + ((i * 17) % 34)));
      const spin = (i % 2 === 0 ? 1 : -1) * (200 + ((i * 45) % 240));
      const delay = (i % 8) * 0.06;
      const duration = 1.65 + (i % 5) * 0.22;
      const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      return {
        id: i,
        style: {
          left: `${leftPct}%`,
          backgroundColor: color,
          ['--confetti-drift' as string]: `${drift}px`,
          ['--confetti-spin' as string]: `${spin}deg`,
          ['--confetti-delay' as string]: `${delay}s`,
          ['--confetti-duration' as string]: `${duration}s`,
        } as React.CSSProperties,
      };
    });
  }, [celebration]);

  if (!celebration) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="milestone-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-[#131C31] border border-amber-200/80 dark:border-amber-500/30 shadow-2xl overflow-hidden animate-celebration-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top orange/yellow accent gradient band */}
        <div className="h-1.5 w-full bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300" />

        {/* Confetti burst overlay */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {confettiPieces.map((piece) => (
            <span key={piece.id} className="confetti-piece" style={piece.style} />
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close celebration"
          className="absolute top-3.5 right-3.5 z-10 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative z-10 px-6 pt-8 pb-7 text-center">
          {/* Glowing Fire Icon Emblem */}
          <div className="mx-auto w-20 h-20 rounded-full bg-gradient-to-br from-orange-500 via-amber-400 to-yellow-300 p-[3px] shadow-lg shadow-orange-500/30">
            <div className="w-full h-full rounded-full bg-orange-50 dark:bg-[#1E1B18] flex items-center justify-center">
              <span className="text-4xl leading-none animate-fire-glow streak-fire-hero" aria-hidden="true">
                🔥
              </span>
            </div>
          </div>

          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-orange-500 to-amber-400 text-slate-950 text-xs font-mono font-bold tabular-nums shadow-sm">
            <Trophy className="w-3.5 h-3.5" />
            {celebration.streakCount}-Day Streak
          </div>

          <h2
            id="milestone-modal-title"
            className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
          >
            {celebration.milestone.title}
          </h2>

          <p className="mt-1.5 text-sm font-medium text-orange-600 dark:text-amber-400">
            {celebration.habitName}
          </p>

          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {celebration.milestone.encouragement}
          </p>

          <button
            type="button"
            onClick={onClose}
            className="mt-6 w-full py-2.5 px-5 rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-400 hover:from-orange-600 hover:via-amber-500 hover:to-yellow-500 text-slate-950 font-semibold text-sm shadow-md shadow-orange-500/25 transition-all cursor-pointer"
          >
            Keep the Streak Alive
          </button>
        </div>
      </div>
    </div>
  );
};
