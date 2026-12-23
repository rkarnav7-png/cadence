import React, { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  ArrowRight,
  RefreshCw,
  Clock,
  Sparkles,
  Trophy,
  Database,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type {
  CompletionMap,
  Habit,
  HabitStreakRecord,
  NavPage,
  RoutineCompletionMap,
  RoutineItem,
} from '../types';
import { formatReadableDate, formatTime12h, getGreeting, getTodayKey } from '../utils/dates';
import {
  computeAchievements,
  getDaySummary,
  getHabitCurrentStreak,
  getHabitLongestStreak,
  getNextStreakMilestone,
  getOverallStreaks,
  getPeriodSeries,
} from '../utils/stats';
import { getDailyQuote } from '../data/quotes';
import { StreakBadge } from '../components/StreakBadge';

interface DashboardViewProps {
  userName: string;
  habits: Habit[];
  completions: CompletionMap;
  streakRecords?: Record<string, HabitStreakRecord>;
  routines: RoutineItem[];
  routineCompletions: RoutineCompletionMap;
  isDark: boolean;
  onToggleHabit: (habitId: string, dateKey: string) => void;
  onToggleRoutine: (routineId: string, dateKey: string) => void;
  onOpenNewHabit: () => void;
  onLoadSampleData: () => void;
  onNavigate: (page: NavPage) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  userName,
  habits,
  completions,
  streakRecords = {},
  routines,
  routineCompletions,
  isDark,
  onToggleHabit,
  onToggleRoutine,
  onOpenNewHabit,
  onLoadSampleData,
  onNavigate,
}) => {
  const todayKey = getTodayKey();
  const [quoteOffset, setQuoteOffset] = useState(0);

  const todaySummary = useMemo(
    () => getDaySummary(habits, completions, todayKey),
    [habits, completions, todayKey]
  );

  const streaks = useMemo(
    () => getOverallStreaks(habits, completions, todayKey),
    [habits, completions, todayKey]
  );

  const weeklySeries = useMemo(
    () => getPeriodSeries(habits, completions, 7, todayKey),
    [habits, completions, todayKey]
  );

  const badges = useMemo(
    () => computeAchievements(habits, completions, routines, routineCompletions, todayKey),
    [habits, completions, routines, routineCompletions, todayKey]
  );

  const quote = useMemo(() => getDailyQuote(todayKey, quoteOffset), [todayKey, quoteOffset]);

  const completedRoutineIds = new Set(routineCompletions[todayKey] ?? []);
  const pendingRoutineToday = useMemo(
    () =>
      routines
        .filter((r) => !completedRoutineIds.has(r.id))
        .sort((a, b) => a.time.localeCompare(b.time))
        .slice(0, 4),
    [routines, routineCompletions, todayKey]
  );

  const habitStreakItems = useMemo(() => {
    return habits
      .map((habit) => {
        const stored = streakRecords[habit.id];
        const current = getHabitCurrentStreak(habit, completions, todayKey);
        const computedBest = getHabitLongestStreak(habit, completions, todayKey);
        const best = Math.max(current, computedBest, stored?.bestStreak ?? 0);
        const nextMilestone = getNextStreakMilestone(current);
        return { habit, current, best, nextMilestone };
      })
      .sort((a, b) => b.current - a.current || b.best - a.best || a.habit.name.localeCompare(b.habit.name));
  }, [habits, streakRecords, completions, todayKey]);

  const totalActiveStreaks = habitStreakItems.filter((item) => item.current > 0).length;
  const longestCurrentHabitStreak = habitStreakItems.reduce((max, item) => Math.max(max, item.current), 0);
  const bestEverHabitStreak = habitStreakItems.reduce((max, item) => Math.max(max, item.best), 0);

  const nextMilestone = badges.find((b) => !b.unlocked && b.category === 'streak') ?? badges.find((b) => !b.unlocked);
  const sampleCount = habits.filter((h) => h.isSample).length;

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formatReadableDate(todayKey)}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {getGreeting()}, {userName || 'Friend'}
          </h1>
          {sampleCount > 0 && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Showing {sampleCount} sample habit{sampleCount === 1 ? '' : 's'} — edit or remove anytime in My Habits or Settings.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenNewHabit}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Habit
        </button>
      </div>

      {/* Empty first-launch onboarding state */}
      {habits.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-8 sm:p-12 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
            <Check className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Start building consistent routines
          </h2>
          <p className="mt-2 max-w-lg mx-auto text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            You don&apos;t have any habits yet. Create your first personal habit from scratch, or load 6 sample habits with realistic 14-day history to explore the dashboard, calendar, streaks, and analytics right away.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenNewHabit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Create First Habit
            </button>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              Load Sample Habits
            </button>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-100 dark:border-slate-800 max-w-xl mx-auto">
            <p className="text-sm italic text-slate-600 dark:text-slate-300">
              &ldquo;{quote.text}&rdquo;
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">— {quote.author}</p>
          </div>
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Habits</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {habits.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {todaySummary.total} scheduled today
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed Today</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                {todaySummary.completed}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {todaySummary.percent}% daily progress
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Today</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-orange-600 dark:text-orange-400 font-mono tabular-nums">
                {todaySummary.pending}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {todaySummary.pending === 0 ? 'All done for today' : 'Remaining check-ins'}
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Longest Current</p>
              <div className="mt-2 flex items-center gap-2">
                <StreakBadge currentStreak={longestCurrentHabitStreak} size="md" />
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {longestCurrentHabitStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Best ever: {bestEverHabitStreak}d · {streaks.current}d active overall
              </p>
            </div>
          </div>

          {/* Main 2-column grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left: Today's Checklist + Progress Bar */}
            <section className="xl:col-span-7 rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Today&apos;s Habits
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {todaySummary.completed} of {todaySummary.total} completed ({todaySummary.percent}%)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('habits')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Manage all
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="mt-4 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      todaySummary.percent === 100
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : 'bg-indigo-600 dark:bg-indigo-500'
                    }`}
                    style={{ width: `${todaySummary.percent}%` }}
                  />
                </div>
              </div>

              {todaySummary.scheduledHabits.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    No habits are scheduled for today.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {todaySummary.scheduledHabits.map((habit) => {
                    const completed = (completions[todayKey] ?? []).includes(habit.id);
                    const streak = getHabitCurrentStreak(habit, completions, todayKey);
                    return (
                      <li key={habit.id}>
                        <button
                          type="button"
                          onClick={() => onToggleHabit(habit.id, todayKey)}
                          className="w-full flex items-center gap-4 px-6 py-4 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                        >
                          <span
                            className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              completed
                                ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1120]'
                            }`}
                          >
                            {completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </span>

                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-medium truncate ${
                                completed
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {habit.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span>{habit.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{habit.targetDurationMinutes} min</span>
                              {habit.reminderEnabled && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{formatTime12h(habit.reminderTime)}</span>
                                </>
                              )}
                              {habit.isSample && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-indigo-600 dark:text-indigo-400">Sample</span>
                                </>
                              )}
                            </div>
                          </div>

                          <StreakBadge currentStreak={streak} size="sm" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Right: Weekly chart + Quote + Next up */}
            <div className="xl:col-span-5 space-y-6">
              {/* Weekly Progress Overview */}
              <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Weekly Progress
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Last 7 days completion rate
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('analytics')}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Analytics
                  </button>
                </div>

                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklySeries} margin={{ top: 6, right: 4, left: -24, bottom: 0 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? '#1E293B' : '#E2E8F0'}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(99,102,241,0.12)' : 'rgba(79,70,229,0.06)' }}
                        contentStyle={{
                          backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                          borderColor: isDark ? '#334155' : '#E2E8F0',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                          color: isDark ? '#F1F5F9' : '#0F172A',
                        }}
                        formatter={(value: unknown, _name: unknown, item: { payload?: { completed?: number; total?: number } }) => [
                          `${String(value)}% (${item.payload?.completed ?? 0}/${item.payload?.total ?? 0})`,
                          'Completed',
                        ]}
                      />
                      <Bar dataKey="percent" fill={isDark ? '#6366F1' : '#4F46E5'} radius={[5, 5, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Quote of the Day */}
              <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Quote of the Day
                  </h2>
                  <button
                    type="button"
                    onClick={() => setQuoteOffset((n) => n + 1)}
                    aria-label="Next motivational quote"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed italic">
                  &ldquo;{quote.text}&rdquo;
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">— {quote.author}</p>
              </section>

              {/* Next Milestone & Quick Actions */}
              <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                {nextMilestone ? (
                  <div>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-orange-500" />
                        Next milestone: {nextMilestone.title}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {nextMilestone.currentValue}/{nextMilestone.targetValue}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {nextMilestone.description}
                    </p>
                    <div className="mt-2.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-orange-500 transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((nextMilestone.currentValue / nextMilestone.targetValue) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 text-sm text-emerald-700 dark:text-emerald-400">
                    <Trophy className="w-4 h-4" />
                    <span className="font-medium">All achievement badges unlocked!</span>
                  </div>
                )}

                {pendingRoutineToday.length > 0 && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Upcoming routine
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('routine')}
                        className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Full timeline
                      </button>
                    </div>
                    <ul className="space-y-1.5">
                      {pendingRoutineToday.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => onToggleRoutine(item.id, todayKey)}
                            className="w-full flex items-center justify-between gap-3 py-1.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{item.title}</span>
                            </span>
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                              {formatTime12h(item.time)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onNavigate('assistant')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Ask AI Assistant to review my week
                  </button>
                </div>
              </section>
            </div>
          </div>

          {/* Dedicated Habit Streaks Section (Snapchat-inspired) */}
          <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 via-amber-400 to-yellow-300 flex items-center justify-center text-xl shadow-sm shadow-orange-500/25 shrink-0 ${
                    totalActiveStreaks > 0 ? 'animate-fire-glow' : 'opacity-70 grayscale'
                  }`}
                >
                  🔥
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Habit Streaks
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Complete habits each scheduled day to keep your flame glowing.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                View all habits
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Streak Summary Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0F172A]/40">
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Streaks</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-orange-600 dark:text-amber-400">
                  {totalActiveStreaks}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Longest Current</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {longestCurrentHabitStreak}
                  <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">days</span>
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Best-Ever Streak</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {bestEverHabitStreak}
                  <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">days</span>
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed Today</p>
                <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {todaySummary.completed}
                </p>
              </div>
            </div>

            {/* Individual Habit Streak List */}
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {habitStreakItems.map(({ habit, current, best, nextMilestone: target }) => {
                const progressPct = target
                  ? Math.min(100, Math.round((current / target.days) * 100))
                  : 100;
                const doneToday = (completions[todayKey] ?? []).includes(habit.id);
                return (
                  <li
                    key={habit.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {habit.name}
                        </p>
                        {doneToday && (
                          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            Done today
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <div className="flex-1 max-w-[200px] h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              current > 0
                                ? 'bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300'
                                : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {target ? `${current}/${target.days} to ${target.title}` : 'One Year Champion'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 self-start sm:self-center">
                      <StreakBadge currentStreak={current} bestStreak={best} showBest size="md" />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};
