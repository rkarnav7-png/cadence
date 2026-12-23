import type {
  AchievementBadge,
  CompletionMap,
  Habit,
  HabitCategory,
  HabitStreakRecord,
  RoutineCompletionMap,
  RoutineItem,
  StreakMilestone,
  UserPreferences,
} from '../types';
import { addDays, formatShortDate, formatWeekdayShort, getDayOfWeek, getRecentDateKeys, getTodayKey } from './dates';

export const CATEGORY_COLORS: Record<HabitCategory, string> = {
  Health: '#16A34A',
  Fitness: '#EA580C',
  Learning: '#2563EB',
  Productivity: '#4F46E5',
  Mindfulness: '#0D9488',
  Sleep: '#6366F1',
  Personal: '#9333EA',
};

export function isHabitScheduledOnDate(habit: Habit, dateKey: string): boolean {
  if (dateKey < habit.createdAt) return false;
  if (habit.frequency === 'daily') return true;
  if (habit.frequency === 'weekly') return true;
  if (habit.frequency === 'custom') {
    const dow = getDayOfWeek(dateKey);
    return (habit.customDays ?? []).includes(dow);
  }
  return true;
}

export function isHabitCompletedOnDate(completions: CompletionMap, habitId: string, dateKey: string): boolean {
  return (completions[dateKey] ?? []).includes(habitId);
}

export const STREAK_MILESTONES: StreakMilestone[] = [
  {
    days: 3,
    title: 'Getting Started',
    encouragement: 'Three days in a row builds real momentum. Keep showing up!',
  },
  {
    days: 7,
    title: 'One Week Streak',
    encouragement: 'One full week of consistency proves this habit can stick.',
  },
  {
    days: 14,
    title: 'Two Week Streak',
    encouragement: 'Two straight weeks of follow-through puts you ahead of the curve.',
  },
  {
    days: 30,
    title: 'One Month Streak',
    encouragement: 'Thirty consecutive days turns effort into identity. Outstanding work!',
  },
  {
    days: 50,
    title: 'Consistency Master',
    encouragement: 'Fifty straight days shows remarkable discipline and daily focus.',
  },
  {
    days: 100,
    title: 'Legendary Streak',
    encouragement: 'One hundred days! This habit is officially part of who you are.',
  },
  {
    days: 365,
    title: 'One Year Champion',
    encouragement: 'An entire year of unwavering consistency. Truly extraordinary!',
  },
];

export function getStreakMilestone(days: number): StreakMilestone | null {
  return STREAK_MILESTONES.find((m) => m.days === days) ?? null;
}

export function getNextStreakMilestone(days: number): StreakMilestone | null {
  return STREAK_MILESTONES.find((m) => m.days > days) ?? null;
}

const VALID_DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getHabitCompletionDates(habitId: string, completions: CompletionMap): string[] {
  const unique = new Set<string>();
  for (const [dateKey, ids] of Object.entries(completions)) {
    if (VALID_DATE_KEY_RE.test(dateKey) && Array.isArray(ids) && ids.includes(habitId)) {
      unique.add(dateKey);
    }
  }
  return Array.from(unique).sort();
}

export function getHabitCurrentStreak(habit: Habit, completions: CompletionMap, todayKey: string = getTodayKey()): number {
  const dates = getHabitCompletionDates(habit.id, completions);
  const completedSet = new Set(dates);
  const earliestBound =
    dates.length > 0 && dates[0] < habit.createdAt ? dates[0] : habit.createdAt;

  let streak = 0;
  let cursor = todayKey;

  const doneToday = completedSet.has(todayKey);
  if (!doneToday) {
    cursor = addDays(todayKey, -1);
  }

  for (let i = 0; i < 4000; i++) {
    if (cursor < earliestBound) break;

    if (habit.frequency === 'custom' && !isHabitScheduledOnDate(habit, cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }

    if (completedSet.has(cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

export function getHabitLongestStreak(habit: Habit, completions: CompletionMap, todayKey: string = getTodayKey()): number {
  const dates = getHabitCompletionDates(habit.id, completions);
  const completedSet = new Set(dates);
  const startBase = dates.length > 0 && dates[0] < habit.createdAt ? dates[0] : habit.createdAt;
  const startKey = startBase <= todayKey ? startBase : todayKey;
  let best = 0;
  let running = 0;
  let cursor = startKey;

  for (let i = 0; i < 4000; i++) {
    if (cursor > todayKey) break;

    if (habit.frequency === 'custom' && !isHabitScheduledOnDate(habit, cursor)) {
      cursor = addDays(cursor, 1);
      continue;
    }

    if (completedSet.has(cursor)) {
      running += 1;
      if (running > best) best = running;
    } else {
      running = 0;
    }
    cursor = addDays(cursor, 1);
  }

  return best;
}

export function computeHabitStreakRecord(
  ownerId: string,
  habit: Habit,
  completions: CompletionMap,
  existingRecord?: HabitStreakRecord | null,
  todayKey: string = getTodayKey(),
  options?: { preserveBestStreak?: boolean; nextCelebratedMilestone?: number }
): HabitStreakRecord {
  const allDates = getHabitCompletionDates(habit.id, completions);
  const recentHistory = allDates.length > 366 ? allDates.slice(allDates.length - 366) : allDates;
  const lastCompletedDate = allDates.length > 0 ? allDates[allDates.length - 1] : '';

  const currentStreak = getHabitCurrentStreak(habit, completions, todayKey);
  const computedBest = getHabitLongestStreak(habit, completions, todayKey);
  const preserveBest = options?.preserveBestStreak ?? true;
  const priorBest = existingRecord ? existingRecord.bestStreak : 0;
  const bestStreak = preserveBest
    ? Math.max(computedBest, currentStreak, priorBest)
    : Math.max(computedBest, currentStreak);

  let lastCelebratedMilestone = existingRecord ? existingRecord.lastCelebratedMilestone : 0;
  if (options?.nextCelebratedMilestone !== undefined) {
    lastCelebratedMilestone = options.nextCelebratedMilestone;
  } else if (currentStreak === 0) {
    // Allow milestones to be celebrated again when rebuilding after a full reset
    lastCelebratedMilestone = 0;
  }

  return {
    habitId: habit.id,
    ownerId,
    currentStreak,
    bestStreak,
    totalCompletions: allDates.length,
    lastCompletedDate,
    completionHistory: recentHistory,
    lastCelebratedMilestone: Math.max(0, Math.min(10000, Math.round(lastCelebratedMilestone))),
  };
}

export function getHabitCompletionRate(
  habit: Habit,
  completions: CompletionMap,
  days: number,
  todayKey: string = getTodayKey()
): { completed: number; scheduled: number; rate: number } {
  const keys = getRecentDateKeys(days, todayKey);
  let completed = 0;
  let scheduled = 0;

  for (const key of keys) {
    if (key < habit.createdAt) continue;
    if (!isHabitScheduledOnDate(habit, key)) continue;
    if (habit.frequency === 'weekly') {
      scheduled += 1;
      if (isHabitCompletedOnDate(completions, habit.id, key)) completed += 1;
    } else {
      scheduled += 1;
      if (isHabitCompletedOnDate(completions, habit.id, key)) completed += 1;
    }
  }

  if (habit.frequency === 'weekly' && habit.targetDaysPerWeek) {
    const weeks = Math.max(1, days / 7);
    const expected = Math.min(scheduled, Math.round(habit.targetDaysPerWeek * weeks));
    const cappedRate = expected > 0 ? Math.min(100, Math.round((completed / expected) * 100)) : 0;
    return { completed, scheduled: expected, rate: cappedRate };
  }

  return {
    completed,
    scheduled,
    rate: scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0,
  };
}

export function getDaySummary(habits: Habit[], completions: CompletionMap, dateKey: string) {
  const activeIds = new Set(habits.map((h) => h.id));
  const scheduledHabits = habits.filter((h) => isHabitScheduledOnDate(h, dateKey));
  const rawCompleted = (completions[dateKey] ?? []).filter((id) => activeIds.has(id));
  const completedSet = new Set(rawCompleted);

  const completedHabits = scheduledHabits.filter((h) => completedSet.has(h.id));
  const pendingHabits = scheduledHabits.filter((h) => !completedSet.has(h.id));

  const total = scheduledHabits.length;
  const completed = completedHabits.length;
  const pending = pendingHabits.length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    scheduledHabits,
    completedHabits,
    pendingHabits,
    total,
    completed,
    pending,
    percent,
  };
}

export function getOverallStreaks(
  habits: Habit[],
  completions: CompletionMap,
  todayKey: string = getTodayKey()
): { current: number; longest: number; perfectDays: number } {
  if (habits.length === 0) return { current: 0, longest: 0, perfectDays: 0 };

  const activeIds = new Set(habits.map((h) => h.id));
  const earliestCreated = habits.reduce(
    (min, h) => (h.createdAt < min ? h.createdAt : min),
    habits[0].createdAt
  );

  const hasAnyCompletionOnDate = (key: string) =>
    (completions[key] ?? []).some((id) => activeIds.has(id));

  // Current streak (consecutive days with at least 1 active habit completed)
  let current = 0;
  let cursor = hasAnyCompletionOnDate(todayKey) ? todayKey : addDays(todayKey, -1);
  for (let i = 0; i < 400; i++) {
    if (cursor < earliestCreated) break;
    if (hasAnyCompletionOnDate(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  // Longest overall streak + total perfect days
  let longest = 0;
  let running = 0;
  let perfectDays = 0;
  let scan = earliestCreated <= todayKey ? earliestCreated : todayKey;

  for (let i = 0; i < 730; i++) {
    if (scan > todayKey) break;
    if (hasAnyCompletionOnDate(scan)) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 0;
    }

    const summary = getDaySummary(habits, completions, scan);
    if (summary.total > 0 && summary.completed === summary.total) {
      perfectDays += 1;
    }
    scan = addDays(scan, 1);
  }

  return { current, longest, perfectDays };
}

export function getTotalCompletions(habits: Habit[], completions: CompletionMap): number {
  const activeIds = new Set(habits.map((h) => h.id));
  let count = 0;
  for (const ids of Object.values(completions)) {
    const seen = new Set<string>();
    for (const id of ids) {
      if (activeIds.has(id) && !seen.has(id)) {
        seen.add(id);
        count += 1;
      }
    }
  }
  return count;
}

export function getPeriodSeries(
  habits: Habit[],
  completions: CompletionMap,
  days: number,
  todayKey: string = getTodayKey()
) {
  const keys = getRecentDateKeys(days, todayKey);
  return keys.map((key) => {
    const summary = getDaySummary(habits, completions, key);
    return {
      dateKey: key,
      label: days <= 7 ? formatWeekdayShort(key) : formatShortDate(key),
      shortLabel: formatShortDate(key),
      completed: summary.completed,
      missed: summary.pending,
      total: summary.total,
      percent: summary.percent,
    };
  });
}

export function getWeeklyComparisonSeries(
  habits: Habit[],
  completions: CompletionMap,
  todayKey: string = getTodayKey()
) {
  const weeks: Array<{ label: string; completed: number; missed: number; percent: number }> = [];
  for (let w = 3; w >= 0; w--) {
    const endKey = addDays(todayKey, -w * 7);
    const keys = getRecentDateKeys(7, endKey);
    let completed = 0;
    let total = 0;
    for (const k of keys) {
      const s = getDaySummary(habits, completions, k);
      completed += s.completed;
      total += s.total;
    }
    const label = w === 0 ? 'This week' : w === 1 ? 'Last week' : `${w} wks ago`;
    weeks.push({
      label,
      completed,
      missed: Math.max(0, total - completed),
      percent: total > 0 ? Math.round((completed / total) * 100) : 0,
    });
  }
  return weeks;
}

export function getOverallRate(
  habits: Habit[],
  completions: CompletionMap,
  days: number,
  todayKey: string = getTodayKey()
): number {
  const series = getPeriodSeries(habits, completions, days, todayKey);
  const completed = series.reduce((sum, d) => sum + d.completed, 0);
  const total = series.reduce((sum, d) => sum + d.total, 0);
  return total > 0 ? Math.round((completed / total) * 100) : 0;
}

export function getTrendDirection(
  habits: Habit[],
  completions: CompletionMap,
  todayKey: string = getTodayKey()
): 'improving' | 'steady' | 'declining' | 'insufficient_data' {
  if (habits.length === 0) return 'insufficient_data';
  const total = getTotalCompletions(habits, completions);
  if (total < 3) return 'insufficient_data';

  const recent7 = getOverallRate(habits, completions, 7, todayKey);
  const prior7End = addDays(todayKey, -7);
  const prior7 = getOverallRate(habits, completions, 7, prior7End);

  if (prior7 === 0 && recent7 > 0) return 'improving';
  if (recent7 - prior7 >= 8) return 'improving';
  if (prior7 - recent7 >= 8) return 'declining';
  return 'steady';
}

export function computeAchievements(
  habits: Habit[],
  completions: CompletionMap,
  routines: RoutineItem[],
  routineCompletions: RoutineCompletionMap,
  todayKey: string = getTodayKey()
): AchievementBadge[] {
  const overall = getOverallStreaks(habits, completions, todayKey);
  const bestStreak = Math.max(
    overall.longest,
    ...habits.map((h) => getHabitLongestStreak(h, completions, todayKey)),
    0
  );
  const totalCompleted = getTotalCompletions(habits, completions);

  const activeRoutineIds = new Set(routines.map((r) => r.id));
  const fullRoutineDays = Object.values(routineCompletions).filter((ids) => {
    const validCount = ids.filter((id) => activeRoutineIds.has(id)).length;
    return routines.length > 0 && validCount >= routines.length;
  }).length;

  return [
    {
      id: 'first_step',
      title: 'First Step',
      description: 'Complete your very first habit check-in.',
      milestoneLabel: '1 check-in',
      unlocked: totalCompleted >= 1,
      currentValue: Math.min(totalCompleted, 1),
      targetValue: 1,
      category: 'consistency',
      encouragement: 'Every lasting routine starts with one small checked box.',
    },
    {
      id: 'streak_3',
      title: 'Getting Started',
      description: 'Maintain a 3-day consecutive streak.',
      milestoneLabel: '3-day streak',
      unlocked: bestStreak >= 3,
      currentValue: Math.min(bestStreak, 3),
      targetValue: 3,
      category: 'streak',
      encouragement: 'Three days in a row builds real momentum. Keep showing up.',
    },
    {
      id: 'streak_7',
      title: 'One Week Streak',
      description: 'Reach a 7-day consecutive habit streak.',
      milestoneLabel: '7-day streak',
      unlocked: bestStreak >= 7,
      currentValue: Math.min(bestStreak, 7),
      targetValue: 7,
      category: 'streak',
      encouragement: 'One full week of consistency proves this habit can stick.',
    },
    {
      id: 'streak_14',
      title: 'Two Week Streak',
      description: 'Keep a habit streak going for 14 consecutive days.',
      milestoneLabel: '14-day streak',
      unlocked: bestStreak >= 14,
      currentValue: Math.min(bestStreak, 14),
      targetValue: 14,
      category: 'streak',
      encouragement: 'Two straight weeks of follow-through puts you ahead of the curve.',
    },
    {
      id: 'streak_30',
      title: 'One Month Streak',
      description: 'Hold a 30-day consecutive streak.',
      milestoneLabel: '30-day streak',
      unlocked: bestStreak >= 30,
      currentValue: Math.min(bestStreak, 30),
      targetValue: 30,
      category: 'streak',
      encouragement: 'Thirty days turns effort into identity. Outstanding work.',
    },
    {
      id: 'streak_50',
      title: 'Consistency Master',
      description: 'Maintain a 50-day consecutive habit streak.',
      milestoneLabel: '50-day streak',
      unlocked: bestStreak >= 50,
      currentValue: Math.min(bestStreak, 50),
      targetValue: 50,
      category: 'streak',
      encouragement: 'Fifty straight days shows remarkable discipline and daily focus.',
    },
    {
      id: 'streak_100',
      title: 'Legendary Streak',
      description: 'Reach an extraordinary 100-day habit streak.',
      milestoneLabel: '100-day streak',
      unlocked: bestStreak >= 100,
      currentValue: Math.min(bestStreak, 100),
      targetValue: 100,
      category: 'streak',
      encouragement: 'One hundred days! This habit is officially part of who you are.',
    },
    {
      id: 'streak_365',
      title: 'One Year Champion',
      description: 'Keep a habit streak alive for 365 consecutive days.',
      milestoneLabel: '365-day streak',
      unlocked: bestStreak >= 365,
      currentValue: Math.min(bestStreak, 365),
      targetValue: 365,
      category: 'streak',
      encouragement: 'An entire year of unwavering consistency. Truly extraordinary!',
    },
    {
      id: 'perfect_day',
      title: 'Clean Sweep',
      description: 'Complete 100% of scheduled habits in a single day.',
      milestoneLabel: '1 perfect day',
      unlocked: overall.perfectDays >= 1,
      currentValue: Math.min(overall.perfectDays, 1),
      targetValue: 1,
      category: 'consistency',
      encouragement: 'Finishing every planned habit in a day shows strong focus.',
    },
    {
      id: 'completions_25',
      title: 'Steady Builder',
      description: 'Log 25 total habit completions.',
      milestoneLabel: '25 check-ins',
      unlocked: totalCompleted >= 25,
      currentValue: Math.min(totalCompleted, 25),
      targetValue: 25,
      category: 'consistency',
      encouragement: 'Twenty-five repetitions build lasting confidence.',
    },
    {
      id: 'completions_50',
      title: 'Momentum Maker',
      description: 'Log 50 total habit completions.',
      milestoneLabel: '50 check-ins',
      unlocked: totalCompleted >= 50,
      currentValue: Math.min(totalCompleted, 50),
      targetValue: 50,
      category: 'consistency',
      encouragement: 'Fifty completions is serious, measurable personal growth.',
    },
    {
      id: 'routine_master',
      title: 'Routine Complete',
      description: 'Complete every scheduled activity in your daily routine.',
      milestoneLabel: '1 full routine',
      unlocked: fullRoutineDays >= 1,
      currentValue: Math.min(fullRoutineDays, 1),
      targetValue: 1,
      category: 'routine',
      encouragement: 'Structured days free your mind for what matters most.',
    },
  ];
}

export function buildAIContextPayload(
  habits: Habit[],
  completions: CompletionMap,
  routines: RoutineItem[],
  preferences: UserPreferences,
  todayKey: string = getTodayKey()
) {
  const today = getDaySummary(habits, completions, todayKey);
  const overall = getOverallStreaks(habits, completions, todayKey);

  return {
    userName: preferences.userName || 'Friend',
    todayDate: todayKey,
    primaryGoal: preferences.primaryGoal,
    wakeTime: preferences.wakeTime,
    sleepTime: preferences.sleepTime,
    totalHabits: habits.length,
    completedToday: today.completed,
    pendingToday: today.pending,
    overallStreak: overall.current,
    longestOverallStreak: overall.longest,
    completionRate7d: getOverallRate(habits, completions, 7, todayKey),
    completionRate14d: getOverallRate(habits, completions, 14, todayKey),
    completionRate30d: getOverallRate(habits, completions, 30, todayKey),
    trendDirection: getTrendDirection(habits, completions, todayKey),
    habits: habits.map((h) => {
      const rate14 = getHabitCompletionRate(h, completions, 14, todayKey);
      const last7 = getHabitCompletionRate(h, completions, 7, todayKey);
      return {
        name: h.name,
        category: h.category,
        frequency: h.frequency,
        targetDurationMinutes: h.targetDurationMinutes,
        completionRate14d: rate14.rate,
        currentStreak: getHabitCurrentStreak(h, completions, todayKey),
        longestStreak: getHabitLongestStreak(h, completions, todayKey),
        completedLast7d: last7.completed,
        scheduledLast7d: last7.scheduled,
        isSample: Boolean(h.isSample),
        goal: h.goal,
      };
    }),
    routine: routines
      .slice()
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((r) => ({
        title: r.title,
        period: r.period,
        time: r.time,
        durationMinutes: r.durationMinutes,
      })),
  };
}
