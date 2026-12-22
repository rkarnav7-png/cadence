import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Check, X as XIcon } from 'lucide-react';
import type { CompletionMap, Habit, RoutineCompletionMap, RoutineItem } from '../types';
import {
  DAY_LABELS,
  formatReadableDate,
  formatTime12h,
  getMonthCalendarDays,
  getTodayKey,
  parseDateKey,
} from '../utils/dates';
import { getDaySummary } from '../utils/stats';

interface CalendarViewProps {
  habits: Habit[];
  completions: CompletionMap;
  routines: RoutineItem[];
  routineCompletions: RoutineCompletionMap;
  onToggleHabit: (habitId: string, dateKey: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  habits,
  completions,
  routines,
  routineCompletions,
  onToggleHabit,
}) => {
  const todayKey = getTodayKey();
  const todayDate = parseDateKey(todayKey);

  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const calendarDays = useMemo(
    () => getMonthCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const monthTitle = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [viewYear, viewMonth]
  );

  const selectedSummary = useMemo(
    () => getDaySummary(habits, completions, selectedDateKey),
    [habits, completions, selectedDateKey]
  );

  const selectedRoutineDone = useMemo(() => {
    const activeIds = new Set(routines.map((r) => r.id));
    return (routineCompletions[selectedDateKey] ?? []).filter((id) => activeIds.has(id)).length;
  }, [routines, routineCompletions, selectedDateKey]);

  const monthStats = useMemo(() => {
    let completed = 0;
    let total = 0;
    let perfectDays = 0;
    for (const day of calendarDays) {
      if (!day.inCurrentMonth || day.dateKey > todayKey) continue;
      const s = getDaySummary(habits, completions, day.dateKey);
      completed += s.completed;
      total += s.total;
      if (s.total > 0 && s.completed === s.total) perfectDays += 1;
    }
    return {
      completed,
      total,
      percent: total > 0 ? Math.round((completed / total) * 100) : 0,
      perfectDays,
    };
  }, [calendarDays, habits, completions, todayKey]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(todayDate.getFullYear());
    setViewMonth(todayDate.getMonth());
    setSelectedDateKey(todayKey);
  };

  const isFutureDate = selectedDateKey > todayKey;

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect completed and missed habits by date and update past records anytime.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <span>{monthStats.percent}% month rate</span>
          <span aria-hidden="true">·</span>
          <span>{monthStats.perfectDays} perfect day{monthStats.perfectDays === 1 ? '' : 's'}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Monthly Grid */}
        <section className="xl:col-span-8 rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-5">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{monthTitle}</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goToday}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {DAY_LABELS.map((d) => (
              <div
                key={d}
                className="text-center text-xs font-medium text-slate-500 dark:text-slate-400 py-1"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((day) => {
              const summary = getDaySummary(habits, completions, day.dateKey);
              const isSelected = day.dateKey === selectedDateKey;
              const isToday = day.dateKey === todayKey;
              const isFuture = day.dateKey > todayKey;

              let cellStyle = 'bg-slate-50/70 dark:bg-[#0F172A]/60 text-slate-700 dark:text-slate-300';
              if (!isFuture && summary.total > 0) {
                if (summary.percent === 100) {
                  cellStyle =
                    'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200';
                } else if (summary.percent >= 50) {
                  cellStyle =
                    'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-900 dark:text-indigo-200';
                } else if (summary.completed > 0) {
                  cellStyle =
                    'bg-orange-50 dark:bg-orange-500/15 text-orange-900 dark:text-orange-200';
                } else {
                  cellStyle =
                    'bg-slate-100/80 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400';
                }
              }

              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(day.dateKey)}
                  className={`min-h-[58px] sm:min-h-[68px] p-1.5 sm:p-2 rounded-lg flex flex-col justify-between items-start text-left transition-all cursor-pointer border ${cellStyle} ${
                    !day.inCurrentMonth ? 'opacity-40' : ''
                  } ${
                    isSelected
                      ? 'border-indigo-600 dark:border-indigo-400 ring-1 ring-indigo-600 dark:ring-indigo-400'
                      : isToday
                      ? 'border-slate-400 dark:border-slate-500'
                      : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <span
                    className={`text-xs font-mono tabular-nums font-medium ${
                      isToday ? 'text-indigo-600 dark:text-indigo-300 font-bold' : ''
                    }`}
                  >
                    {day.dayNumber}
                  </span>

                  {!isFuture && summary.total > 0 && (
                    <span className="text-[11px] font-mono tabular-nums leading-none opacity-90">
                      {summary.completed}/{summary.total}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-100 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/40" />
              All done (100%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-indigo-100 dark:bg-indigo-500/25 border border-indigo-300 dark:border-indigo-500/40" />
              Good progress (50–99%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-orange-100 dark:bg-orange-500/25 border border-orange-300 dark:border-orange-500/40" />
              Partial (1–49%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              Missed (0%)
            </span>
          </div>
        </section>

        {/* Selected Date Detail Panel */}
        <section className="xl:col-span-4 rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {selectedDateKey === todayKey ? 'Today' : isFutureDate ? 'Upcoming date' : 'Selected date'}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {formatReadableDate(selectedDateKey, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
            </h2>
            {selectedSummary.total > 0 && (
              <div className="mt-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5 font-mono tabular-nums">
                  <span>{selectedSummary.completed} of {selectedSummary.total} habits</span>
                  <span>{selectedSummary.percent}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      selectedSummary.percent === 100
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : 'bg-indigo-600 dark:bg-indigo-500'
                    }`}
                    style={{ width: `${selectedSummary.percent}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {habits.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create habits first to see daily completion records on the calendar.
            </p>
          ) : selectedSummary.total === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isFutureDate
                ? 'This date is in the future. Habit tracking opens when the day arrives.'
                : 'No habits were active or scheduled on this date.'}
            </p>
          ) : (
            <div className="space-y-4">
              {/* Completed habits */}
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Completed ({selectedSummary.completed})
                </h3>
                {selectedSummary.completedHabits.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500">None logged yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {selectedSummary.completedHabits.map((h) => (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => onToggleHabit(h.id, selectedDateKey)}
                          className="w-full py-2.5 flex items-center gap-3 text-left hover:opacity-80 transition-opacity cursor-pointer"
                        >
                          <span className="w-5 h-5 rounded bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {h.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {h.category} · {h.targetDurationMinutes} min
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Missed / Pending habits */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  {selectedDateKey < todayKey ? 'Missed' : 'Pending'} ({selectedSummary.pending})
                </h3>
                {selectedSummary.pendingHabits.length === 0 ? (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    Every scheduled habit completed!
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {selectedSummary.pendingHabits.map((h) => (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => onToggleHabit(h.id, selectedDateKey)}
                          disabled={isFutureDate}
                          className={`w-full py-2.5 flex items-center gap-3 text-left transition-opacity ${
                            isFutureDate ? 'opacity-60 cursor-default' : 'hover:opacity-80 cursor-pointer'
                          }`}
                        >
                          <span className="w-5 h-5 rounded border border-orange-300 dark:border-orange-500/50 text-orange-500 flex items-center justify-center shrink-0">
                            <XIcon className="w-3 h-3" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                              {h.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {h.category}
                              {h.reminderEnabled && ` · ${formatTime12h(h.reminderTime)}`}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {routines.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>Daily routine activities completed</span>
                  <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                    {selectedRoutineDone}/{routines.length}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
