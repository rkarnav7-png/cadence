import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Award, Flame, CheckCircle2, Lock, Plus } from 'lucide-react';
import type { CompletionMap, Habit, RoutineCompletionMap, RoutineItem } from '../types';
import { getTodayKey } from '../utils/dates';
import {
  computeAchievements,
  getHabitCompletionRate,
  getHabitCurrentStreak,
  getHabitLongestStreak,
  getOverallRate,
  getOverallStreaks,
  getPeriodSeries,
  getTotalCompletions,
  getWeeklyComparisonSeries,
} from '../utils/stats';

interface AnalyticsViewProps {
  habits: Habit[];
  completions: CompletionMap;
  routines: RoutineItem[];
  routineCompletions: RoutineCompletionMap;
  isDark: boolean;
  onOpenNewHabit: () => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  habits,
  completions,
  routines,
  routineCompletions,
  isDark,
  onOpenNewHabit,
}) => {
  const todayKey = getTodayKey();
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);

  const periodSeries = useMemo(
    () => getPeriodSeries(habits, completions, rangeDays, todayKey),
    [habits, completions, rangeDays, todayKey]
  );

  const weeklyComparison = useMemo(
    () => getWeeklyComparisonSeries(habits, completions, todayKey),
    [habits, completions, todayKey]
  );

  const streaks = useMemo(
    () => getOverallStreaks(habits, completions, todayKey),
    [habits, completions, todayKey]
  );

  const totalCompletions = useMemo(
    () => getTotalCompletions(habits, completions),
    [habits, completions]
  );

  const rangeRate = useMemo(
    () => getOverallRate(habits, completions, rangeDays, todayKey),
    [habits, completions, rangeDays, todayKey]
  );

  const monthlyRate = useMemo(
    () => getOverallRate(habits, completions, 30, todayKey),
    [habits, completions, todayKey]
  );

  const habitBreakdown = useMemo(
    () =>
      habits
        .map((h) => {
          const stats = getHabitCompletionRate(h, completions, rangeDays, todayKey);
          return {
            id: h.id,
            name: h.name.length > 18 ? `${h.name.slice(0, 17)}…` : h.name,
            fullName: h.name,
            category: h.category,
            rate: stats.rate,
            completed: stats.completed,
            scheduled: stats.scheduled,
            currentStreak: getHabitCurrentStreak(h, completions, todayKey),
            longestStreak: getHabitLongestStreak(h, completions, todayKey),
          };
        })
        .sort((a, b) => b.rate - a.rate),
    [habits, completions, rangeDays, todayKey]
  );

  const achievements = useMemo(
    () => computeAchievements(habits, completions, routines, routineCompletions, todayKey),
    [habits, completions, routines, routineCompletions, todayKey]
  );

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    borderRadius: '0.5rem',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Analytics &amp; Milestones
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Real performance trends, habit breakdown, streaks, and earned rewards.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#131C31] border border-transparent dark:border-slate-800 self-start">
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                rangeDays === days
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {days} Days
            </button>
          ))}
        </div>
      </div>

      {habits.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            No analytics data yet
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Add habits and complete check-ins to visualize your progress trends, streaks, and achievement milestones.
          </p>
          <button
            type="button"
            onClick={onOpenNewHabit}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create First Habit
          </button>
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {rangeDays}-Day Rate
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">
                {rangeRate}%
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                30-day avg: {monthlyRate}%
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Current Streak</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-orange-600 dark:text-orange-400 font-mono tabular-nums">
                {streaks.current}d
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Consecutive active days</p>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Longest Streak</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                {streaks.longest}d
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {streaks.perfectDays} perfect day{streaks.perfectDays === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Check-ins</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {totalCompletions}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {unlockedCount}/{achievements.length} badges earned
              </p>
            </div>
          </div>

          {/* Daily Trend Area Chart */}
          <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Daily Completion Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Percentage of scheduled habits completed each day over the last {rangeDays} days
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={periodSeries} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cadenceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={isDark ? '#6366F1' : '#4F46E5'} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={isDark ? '#6366F1' : '#4F46E5'} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: axisColor }}
                    axisLine={false}
                    tickLine={false}
                    interval={rangeDays === 30 ? 3 : rangeDays === 14 ? 1 : 0}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: axisColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, _n: unknown, item: { payload?: { completed?: number; total?: number } }) => [
                      `${String(value)}% (${item.payload?.completed ?? 0}/${item.payload?.total ?? 0})`,
                      'Completion',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="percent"
                    stroke={isDark ? '#818CF8' : '#4F46E5'}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#cadenceFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 2-col: Weekly comparison + Habit-wise horizontal bars */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Weekly Performance
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Completed vs. missed habit check-ins across the last 4 weeks
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyComparison} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="completed" name="Completed" stackId="a" fill="#16A34A" radius={[0, 0, 0, 0]} maxBarSize={44} />
                    <Bar dataKey="missed" name="Missed" stackId="a" fill={isDark ? '#334155' : '#CBD5E1'} radius={[5, 5, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Habit-Wise Completion ({rangeDays}d)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Compare consistency across each individual habit
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={habitBreakdown}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: axisColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      tick={{ fontSize: 11, fill: axisColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: unknown) => [`${String(v)}%`, 'Completion rate']}
                    />
                    <Bar dataKey="rate" fill={isDark ? '#3B82F6' : '#2563EB'} radius={[0, 5, 5, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Habit Table */}
          <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Streak &amp; Rate Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="text-left font-medium px-6 py-3">Habit</th>
                    <th className="text-left font-medium px-4 py-3">Category</th>
                    <th className="text-right font-medium px-4 py-3">Done ({rangeDays}d)</th>
                    <th className="text-right font-medium px-4 py-3">Rate</th>
                    <th className="text-right font-medium px-4 py-3">Current</th>
                    <th className="text-right font-medium px-6 py-3">Best</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {habitBreakdown.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.fullName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.completed}/{row.scheduled}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {row.rate}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-orange-600 dark:text-orange-400">
                        {row.currentStreak}d
                      </td>
                      <td className="px-6 py-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {row.longestStreak}d
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Achievement Badges & Milestones */}
          <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-baseline justify-between gap-4 mb-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Streak Milestones &amp; Achievement Badges
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Calculated directly from your real check-in history and calendar dates
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-medium text-slate-600 dark:text-slate-300 shrink-0">
                {unlockedCount} of {achievements.length} unlocked
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {achievements.map((badge) => {
                const pct = Math.min(100, Math.round((badge.currentValue / badge.targetValue) * 100));
                const Icon = badge.unlocked ? (badge.category === 'streak' ? Flame : Award) : Lock;

                return (
                  <div
                    key={badge.id}
                    className={`rounded-lg border p-4 transition-colors ${
                      badge.unlocked
                        ? 'border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-500/5'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0F172A]/60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          badge.unlocked
                            ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        <Icon className="w-4.5 h-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {badge.title}
                          </h3>
                          {badge.unlocked && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {badge.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mb-1">
                        <span>{badge.unlocked ? 'Unlocked' : badge.milestoneLabel}</span>
                        <span>
                          {badge.currentValue}/{badge.targetValue}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            badge.unlocked ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-indigo-600 dark:bg-indigo-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {badge.unlocked && (
                        <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-300">
                          {badge.encouragement}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
