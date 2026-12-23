export type NavPage =
  | 'dashboard'
  | 'habits'
  | 'routine'
  | 'calendar'
  | 'analytics'
  | 'assistant'
  | 'settings';

export type HabitCategory =
  | 'Health'
  | 'Fitness'
  | 'Learning'
  | 'Productivity'
  | 'Mindfulness'
  | 'Sleep'
  | 'Personal';

export type HabitFrequency = 'daily' | 'weekly' | 'custom';

export type RoutinePeriod = 'morning' | 'afternoon' | 'evening';

export interface Habit {
  id: string;
  name: string;
  description: string;
  goal: string;
  category: HabitCategory;
  frequency: HabitFrequency;
  targetDaysPerWeek?: number;
  customDays?: number[]; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  targetDurationMinutes: number;
  reminderEnabled: boolean;
  reminderTime: string; // HH:mm
  color: string;
  createdAt: string; // YYYY-MM-DD local date key
  isSample?: boolean;
}

export type CompletionMap = Record<string, string[]>; // dateKey -> habitId[]
export type RoutineCompletionMap = Record<string, string[]>; // dateKey -> routineItemId[]

export interface RoutineItem {
  id: string;
  title: string;
  period: RoutinePeriod;
  time: string; // HH:mm 24h
  durationMinutes: number;
  notes?: string;
  linkedHabitId?: string;
  isSample?: boolean;
}

export interface UserPreferences {
  userName: string;
  theme: 'light' | 'dark';
  notificationsEnabled: boolean;
  dailySummaryTime: string; // HH:mm
  primaryGoal: string;
  wakeTime: string; // HH:mm
  sleepTime: string; // HH:mm
  notifiedLog: Record<string, string>; // `${dateKey}:${key}` -> '1'
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface SuggestedHabit {
  name: string;
  category: HabitCategory;
  frequency: 'daily' | 'weekly';
  targetDurationMinutes: number;
  description: string;
  goal: string;
  reason: string;
}

export interface HabitStruggle {
  habitName: string;
  observation: string;
  suggestion: string;
}

export interface AIInsights {
  summary: string;
  strengths: string[];
  struggles: HabitStruggle[];
  suggestedHabits: SuggestedHabit[];
  routineImprovements: string[];
  productivityTips: string[];
  motivationalMessage: string;
  generatedAt?: string;
}

export interface GeneratedRoutineItem {
  title: string;
  period: RoutinePeriod;
  time: string;
  durationMinutes: number;
  reason: string;
}

export interface GeneratedRoutinePlan {
  title: string;
  overview: string;
  items: GeneratedRoutineItem[];
  generatedAt?: string;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  milestoneLabel: string;
  unlocked: boolean;
  currentValue: number;
  targetValue: number;
  category: 'streak' | 'consistency' | 'routine';
  encouragement: string;
}

export interface StreakMilestone {
  days: number;
  title: string;
  encouragement: string;
}

export interface HabitStreakRecord {
  habitId: string;
  ownerId: string;
  currentStreak: number;
  bestStreak: number;
  totalCompletions: number;
  lastCompletedDate: string; // YYYY-MM-DD local date key or '' if never completed
  completionHistory: string[]; // Deduplicated, sorted ascending YYYY-MM-DD keys (<= 366)
  lastCelebratedMilestone: number; // Highest milestone celebrated in the active streak run
}

export interface AppState {
  habits: Habit[];
  completions: CompletionMap;
  routines: RoutineItem[];
  routineCompletions: RoutineCompletionMap;
  streaks?: Record<string, HabitStreakRecord>;
  preferences: UserPreferences;
  chatHistory: ChatMessage[];
  lastInsights: AIInsights | null;
  lastRoutinePlan: GeneratedRoutinePlan | null;
}

export interface ToastNotice {
  id: string;
  title: string;
  message?: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}
