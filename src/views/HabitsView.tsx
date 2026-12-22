import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Check,
  Pencil,
  Trash2,
  Flame,
  Bell,
  Database,
} from 'lucide-react';
import type { CompletionMap, Habit, HabitCategory } from '../types';
import { DAY_LABELS, formatTime12h, getTodayKey } from '../utils/dates';
import { getHabitCompletionRate, getHabitCurrentStreak, getHabitLongestStreak } from '../utils/stats';
import { ConfirmDialog } from '../components/ConfirmDialog';

const CATEGORY_OPTIONS: Array<'All' | HabitCategory> = [
  'All',
  'Health',
  'Fitness',
  'Learning',
  'Productivity',
  'Mindfulness',
  'Sleep',
  'Personal',
];

interface HabitsViewProps {
  habits: Habit[];
  completions: CompletionMap;
  onToggleHabit: (habitId: string, dateKey: string) => void;
  onOpenNewHabit: () => void;
  onEditHabit: (habit: Habit) => void;
  onDeleteHabit: (habitId: string) => void;
  onLoadSampleData: () => void;
  onRemoveSampleData: () => void;
}

export const HabitsView: React.FC<HabitsViewProps> = ({
  habits,
  completions,
  onToggleHabit,
  onOpenNewHabit,
  onEditHabit,
  onDeleteHabit,
  onLoadSampleData,
  onRemoveSampleData,
}) => {
  const todayKey = getTodayKey();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | HabitCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'sample'>('all');
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);
  const [confirmClearSamples, setConfirmClearSamples] = useState(false);

  const hasSamples = habits.some((h) => h.isSample);

  const filteredHabits = useMemo(() => {
    const q = search.trim().toLowerCase();
    const todaySet = new Set(completions[todayKey] ?? []);

    return habits.filter((h) => {
      if (categoryFilter !== 'All' && h.category !== categoryFilter) return false;
      if (statusFilter === 'pending' && todaySet.has(h.id)) return false;
      if (statusFilter === 'completed' && !todaySet.has(h.id)) return false;
      if (statusFilter === 'sample' && !h.isSample) return false;
      if (q) {
        const hay = `${h.name} ${h.description} ${h.goal} ${h.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [habits, completions, todayKey, search, categoryFilter, statusFilter]);

  const formatFrequencyLabel = (habit: Habit) => {
    if (habit.frequency === 'daily') return 'Daily';
    if (habit.frequency === 'weekly') return `Weekly (${habit.targetDaysPerWeek ?? 4}d/wk)`;
    const days = (habit.customDays ?? []).map((d) => DAY_LABELS[d]).join(', ');
    return days || 'Custom';
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            My Habits
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Create, edit, filter, and track daily completion across your habits.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {hasSamples && (
            <button
              type="button"
              onClick={() => setConfirmClearSamples(true)}
              className="px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Clear Samples
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewHabit}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Habit
          </button>
        </div>
      </div>

      {habits.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            No habits created yet
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Add your first habit with a custom frequency, target duration, and personal goal — or load our 6 sample habits to try everything out.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenNewHabit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create First Habit
            </button>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              Load Sample Habits
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Filter Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search habits..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | HabitCategory)}
                aria-label="Filter by category"
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] text-slate-700 dark:text-slate-200 outline-none"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All categories' : c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#131C31] border border-transparent dark:border-slate-800 self-start">
              {(hasSamples
                ? (['all', 'pending', 'completed', 'sample'] as const)
                : (['all', 'pending', 'completed'] as const)
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab
                      ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {/* Habits List */}
          {filteredHabits.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No habits match your current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('All');
                  setStatusFilter('all');
                }}
                className="mt-3 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
              {filteredHabits.map((habit) => {
                const doneToday = (completions[todayKey] ?? []).includes(habit.id);
                const streak = getHabitCurrentStreak(habit, completions, todayKey);
                const longest = getHabitLongestStreak(habit, completions, todayKey);
                const stats14 = getHabitCompletionRate(habit, completions, 14, todayKey);

                return (
                  <div
                    key={habit.id}
                    className="p-5 sm:px-6 flex flex-col md:flex-row md:items-center gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleHabit(habit.id, todayKey)}
                        aria-label={doneToday ? `Mark ${habit.name} as incomplete` : `Mark ${habit.name} as complete`}
                        className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          doneToday
                            ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1120] hover:border-indigo-500'
                        }`}
                      >
                        {doneToday && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <h3
                            className={`text-base font-semibold ${
                              doneToday
                                ? 'text-slate-500 dark:text-slate-400 line-through'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {habit.name}
                          </h3>
                          {habit.isSample && (
                            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                              Sample data
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-300">{habit.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatFrequencyLabel(habit)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{habit.targetDurationMinutes} min</span>
                          {habit.reminderEnabled && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Bell className="w-3 h-3" />
                                {formatTime12h(habit.reminderTime)}
                              </span>
                            </>
                          )}
                        </div>

                        {habit.description && (
                          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                            {habit.description}
                          </p>
                        )}
                        {habit.goal && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Goal: <span className="text-slate-700 dark:text-slate-300">{habit.goal}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-5 pl-10 md:pl-0 shrink-0">
                      <div className="text-left md:text-right">
                        <div className="flex items-center md:justify-end gap-1 text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          <Flame
                            className={`w-4 h-4 ${
                              streak > 0 ? 'text-orange-500' : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                          {streak}d streak
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {stats14.rate}% (14d) · Best {longest}d
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditHabit(habit)}
                          aria-label={`Edit ${habit.name}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingHabit(habit)}
                          aria-label={`Delete ${habit.name}`}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletingHabit)}
        title="Delete habit?"
        description={`This will permanently remove "${deletingHabit?.name ?? ''}" and its completion history from your tracker.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeletingHabit(null)}
        onConfirm={() => {
          if (deletingHabit) {
            onDeleteHabit(deletingHabit.id);
            setDeletingHabit(null);
          }
        }}
      />

      <ConfirmDialog
        open={confirmClearSamples}
        title="Remove all sample data?"
        description="This removes every sample habit and sample routine item while keeping all habits and records you created yourself."
        confirmLabel="Remove Samples"
        destructive
        onCancel={() => setConfirmClearSamples(false)}
        onConfirm={() => {
          onRemoveSampleData();
          setConfirmClearSamples(false);
        }}
      />
    </div>
  );
};
