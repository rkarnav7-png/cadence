import type { CompletionMap, Habit, RoutineCompletionMap, RoutineItem } from '../types';
import { addDays, getTodayKey } from '../utils/dates';

export function createSampleDataset(todayKey: string = getTodayKey()): {
  habits: Habit[];
  completions: CompletionMap;
  routines: RoutineItem[];
  routineCompletions: RoutineCompletionMap;
} {
  const created14DaysAgo = addDays(todayKey, -14);

  const habits: Habit[] = [
    {
      id: 'sample_exercise',
      name: 'Morning Exercise',
      description: 'Light cardio, bodyweight training, or a brisk 30-minute walk outdoors.',
      goal: 'Stay energized and build cardiovascular endurance',
      category: 'Fitness',
      frequency: 'daily',
      targetDurationMinutes: 30,
      reminderEnabled: true,
      reminderTime: '07:15',
      color: '#EA580C',
      createdAt: created14DaysAgo,
      isSample: true,
    },
    {
      id: 'sample_reading',
      name: 'Reading',
      description: 'Read non-fiction or technical books without phone distractions.',
      goal: 'Finish 1 book per month',
      category: 'Learning',
      frequency: 'daily',
      targetDurationMinutes: 25,
      reminderEnabled: true,
      reminderTime: '21:15',
      color: '#2563EB',
      createdAt: created14DaysAgo,
      isSample: true,
    },
    {
      id: 'sample_water',
      name: 'Drinking Water',
      description: 'Drink at least 8 full glasses (2.5 liters) of water spread through the day.',
      goal: 'Maintain daily hydration and focus',
      category: 'Health',
      frequency: 'daily',
      targetDurationMinutes: 5,
      reminderEnabled: true,
      reminderTime: '11:00',
      color: '#16A34A',
      createdAt: created14DaysAgo,
      isSample: true,
    },
    {
      id: 'sample_coding',
      name: 'Coding Practice',
      description: 'Solve a problem or build a small project feature with deep focus.',
      goal: 'Strengthen software engineering fluency daily',
      category: 'Productivity',
      frequency: 'daily',
      targetDurationMinutes: 45,
      reminderEnabled: true,
      reminderTime: '16:30',
      color: '#4F46E5',
      createdAt: created14DaysAgo,
      isSample: true,
    },
    {
      id: 'sample_meditation',
      name: 'Meditation',
      description: 'Quiet breathing or guided mindfulness session to reset stress.',
      goal: 'Build calm concentration before busy work',
      category: 'Mindfulness',
      frequency: 'daily',
      targetDurationMinutes: 10,
      reminderEnabled: false,
      reminderTime: '08:00',
      color: '#0D9488',
      createdAt: created14DaysAgo,
      isSample: true,
    },
    {
      id: 'sample_sleep',
      name: 'Sleeping Early',
      description: 'Put screens away 30 minutes prior and get into bed by 10:45 PM.',
      goal: 'Average 7.5 to 8 hours of restful sleep',
      category: 'Sleep',
      frequency: 'daily',
      targetDurationMinutes: 15,
      reminderEnabled: true,
      reminderTime: '22:15',
      color: '#6366F1',
      createdAt: created14DaysAgo,
      isSample: true,
    },
  ];

  // Deterministic, realistic 14-day history so streaks and struggles feel genuine
  const completionPatterns: Record<string, number[]> = {
    sample_water: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 14-day streak + today
    sample_exercise: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0], // strong streak before today
    sample_coding: [1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1], // strong consistency
    sample_reading: [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0], // moderate
    sample_meditation: [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], // struggling habit for AI to spot
    sample_sleep: [1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0], // inconsistent
  };

  const completions: CompletionMap = {};
  for (let offset = 14; offset >= 0; offset--) {
    const key = addDays(todayKey, -offset);
    const idx = 14 - offset;
    const completedForDay: string[] = [];
    for (const h of habits) {
      if (completionPatterns[h.id]?.[idx] === 1) {
        completedForDay.push(h.id);
      }
    }
    if (completedForDay.length > 0) {
      completions[key] = completedForDay;
    }
  }

  const routines: RoutineItem[] = [
    {
      id: 'sample_r1',
      title: 'Hydrate & Open Windows',
      period: 'morning',
      time: '07:00',
      durationMinutes: 10,
      notes: 'Full glass of water right after waking up.',
      linkedHabitId: 'sample_water',
      isSample: true,
    },
    {
      id: 'sample_r2',
      title: 'Morning Exercise Session',
      period: 'morning',
      time: '07:15',
      durationMinutes: 30,
      notes: 'Brisk walk, run, or mobility circuit.',
      linkedHabitId: 'sample_exercise',
      isSample: true,
    },
    {
      id: 'sample_r3',
      title: '10-Minute Mindfulness Break',
      period: 'morning',
      time: '08:00',
      durationMinutes: 10,
      notes: 'Box breathing before checking messages.',
      linkedHabitId: 'sample_meditation',
      isSample: true,
    },
    {
      id: 'sample_r4',
      title: 'Review Top 3 Priorities',
      period: 'morning',
      time: '08:45',
      durationMinutes: 15,
      notes: 'Pick the most important work for the day.',
      isSample: true,
    },
    {
      id: 'sample_r5',
      title: 'Midday Water Check & Stretch',
      period: 'afternoon',
      time: '13:30',
      durationMinutes: 10,
      notes: 'Step away from your desk and refill bottle.',
      linkedHabitId: 'sample_water',
      isSample: true,
    },
    {
      id: 'sample_r6',
      title: 'Focused Coding Practice',
      period: 'afternoon',
      time: '16:30',
      durationMinutes: 45,
      notes: 'No social tabs; work on one focused task.',
      linkedHabitId: 'sample_coding',
      isSample: true,
    },
    {
      id: 'sample_r7',
      title: 'Evening Reading',
      period: 'evening',
      time: '21:15',
      durationMinutes: 25,
      notes: 'Read 15–20 pages before winding down.',
      linkedHabitId: 'sample_reading',
      isSample: true,
    },
    {
      id: 'sample_r8',
      title: 'Screens Off & Sleep Prep',
      period: 'evening',
      time: '22:15',
      durationMinutes: 20,
      notes: 'Set alarm, dim lights, and head to bed on time.',
      linkedHabitId: 'sample_sleep',
      isSample: true,
    },
  ];

  const routineCompletions: RoutineCompletionMap = {
    [todayKey]: ['sample_r1', 'sample_r4'],
    [addDays(todayKey, -1)]: ['sample_r1', 'sample_r2', 'sample_r3', 'sample_r5', 'sample_r6', 'sample_r7'],
    [addDays(todayKey, -2)]: ['sample_r1', 'sample_r2', 'sample_r4', 'sample_r5', 'sample_r6'],
  };

  return { habits, completions, routines, routineCompletions };
}
