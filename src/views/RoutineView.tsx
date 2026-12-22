import React, { useMemo, useState } from 'react';
import {
  Plus,
  Check,
  Pencil,
  Trash2,
  Sunrise,
  Sun,
  Moon,
  Sparkles,
  Link2,
} from 'lucide-react';
import type { Habit, NavPage, RoutineCompletionMap, RoutineItem, RoutinePeriod } from '../types';
import { formatReadableDate, formatTime12h, getTodayKey } from '../utils/dates';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface RoutineViewProps {
  routines: RoutineItem[];
  routineCompletions: RoutineCompletionMap;
  habits: Habit[];
  onToggleRoutine: (routineId: string, dateKey: string) => void;
  onOpenNewRoutine: (period: RoutinePeriod) => void;
  onEditRoutine: (item: RoutineItem) => void;
  onDeleteRoutine: (routineId: string) => void;
  onNavigate: (page: NavPage) => void;
}

const PERIODS: Array<{
  id: RoutinePeriod;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'morning', label: 'Morning Routine', subtitle: 'Start your day with intention', icon: Sunrise },
  { id: 'afternoon', label: 'Afternoon Routine', subtitle: 'Protect focus and steady energy', icon: Sun },
  { id: 'evening', label: 'Evening Routine', subtitle: 'Unwind and prepare for rest', icon: Moon },
];

export const RoutineView: React.FC<RoutineViewProps> = ({
  routines,
  routineCompletions,
  habits,
  onToggleRoutine,
  onOpenNewRoutine,
  onEditRoutine,
  onDeleteRoutine,
  onNavigate,
}) => {
  const todayKey = getTodayKey();
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [deletingItem, setDeletingItem] = useState<RoutineItem | null>(null);

  const completedSet = useMemo(() => new Set(routineCompletions[todayKey] ?? []), [routineCompletions, todayKey]);
  const habitMap = useMemo(() => new Map(habits.map((h) => [h.id, h.name])), [habits]);

  const completedCount = routines.filter((r) => completedSet.has(r.id)).length;
  const totalCount = routines.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formatReadableDate(todayKey)}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Daily Routine
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Plan morning, afternoon, and evening activities in a calm timeline.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Build with AI
          </button>
          <button
            type="button"
            onClick={() => onOpenNewRoutine('morning')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Activity
          </button>
        </div>
      </div>

      {/* Completion Summary Bar */}
      {totalCount > 0 && (
        <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex-1">
            <div className="flex items-baseline justify-between gap-4 mb-2">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Daily routine completion
              </p>
              <p className="text-sm font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
                {completedCount}/{totalCount} · {percent}%
              </p>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  percent === 100
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : 'bg-indigo-600 dark:bg-indigo-500'
                }`}
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1120] self-start sm:self-center shrink-0">
            {(['all', 'pending', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Timeline Sections */}
      <div className="space-y-6">
        {PERIODS.map(({ id, label, subtitle, icon: Icon }) => {
          const allPeriodItems = routines
            .filter((r) => r.period === id)
            .sort((a, b) => a.time.localeCompare(b.time));

          const visibleItems = allPeriodItems.filter((item) => {
            const done = completedSet.has(item.id);
            if (filter === 'pending' && done) return false;
            if (filter === 'completed' && !done) return false;
            return true;
          });

          const periodDone = allPeriodItems.filter((r) => completedSet.has(r.id)).length;

          return (
            <section
              key={id}
              className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Icon className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {label}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {subtitle}
                      {allPeriodItems.length > 0 && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono tabular-nums">
                            {periodDone}/{allPeriodItems.length} done
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenNewRoutine(id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              {visibleItems.length === 0 ? (
                <div className="px-6 py-8 text-center">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {allPeriodItems.length === 0
                      ? `No ${id} activities scheduled yet.`
                      : `No ${filter} activities in your ${id} routine.`}
                  </p>
                </div>
              ) : (
                <div className="px-6 py-4">
                  <ol className="relative space-y-1">
                    {visibleItems.map((item, idx) => {
                      const done = completedSet.has(item.id);
                      const isLast = idx === visibleItems.length - 1;
                      const linkedName = item.linkedHabitId ? habitMap.get(item.linkedHabitId) : undefined;

                      return (
                        <li key={item.id} className="relative flex items-start gap-4 py-3">
                          {/* Timeline time column */}
                          <div className="w-20 shrink-0 pt-0.5 text-right">
                            <span className="text-xs font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                              {formatTime12h(item.time)}
                            </span>
                            <span className="block text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                              {item.durationMinutes} min
                            </span>
                          </div>

                          {/* Timeline vertical connector + node */}
                          <div className="relative flex flex-col items-center shrink-0 pt-0.5">
                            <button
                              type="button"
                              onClick={() => onToggleRoutine(item.id, todayKey)}
                              aria-label={done ? `Mark ${item.title} pending` : `Mark ${item.title} complete`}
                              className={`relative z-10 w-5.5 h-5.5 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                done
                                  ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 text-white'
                                  : 'bg-white dark:bg-[#131C31] border-slate-300 dark:border-slate-600 hover:border-indigo-500'
                              }`}
                            >
                              {done && <Check className="w-3 h-3 stroke-[2.75]" />}
                            </button>
                            {!isLast && (
                              <span
                                aria-hidden="true"
                                className="w-px flex-1 min-h-[28px] bg-slate-200 dark:bg-slate-700/80 mt-1"
                              />
                            )}
                          </div>

                          {/* Activity body */}
                          <div className="min-w-0 flex-1 pb-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p
                                  className={`text-sm font-medium ${
                                    done
                                      ? 'line-through text-slate-400 dark:text-slate-500'
                                      : 'text-slate-900 dark:text-slate-100'
                                  }`}
                                >
                                  {item.title}
                                </p>
                                {item.notes && (
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                    {item.notes}
                                  </p>
                                )}
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                  {linkedName && (
                                    <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                                      <Link2 className="w-3 h-3" />
                                      Linked to {linkedName}
                                    </span>
                                  )}
                                  {item.isSample && (
                                    <span className="text-indigo-600 dark:text-indigo-400">Sample</span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onEditRoutine(item)}
                                  aria-label={`Edit ${item.title}`}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingItem(item)}
                                  aria-label={`Delete ${item.title}`}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Delete routine activity?"
        description={`Remove "${deletingItem?.title ?? ''}" from your daily routine schedule?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => {
          if (deletingItem) {
            onDeleteRoutine(deletingItem.id);
            setDeletingItem(null);
          }
        }}
      />
    </div>
  );
};
