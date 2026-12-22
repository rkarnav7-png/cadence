import { useCallback, useEffect, useState } from 'react';
import type { AppState, UserPreferences } from '../types';

const STORAGE_KEY = 'cadence_habit_tracker_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  userName: 'Alex',
  theme: 'light',
  notificationsEnabled: false,
  dailySummaryTime: '20:00',
  primaryGoal: 'Build consistent daily habits for health, focus, and steady learning.',
  wakeTime: '07:00',
  sleepTime: '23:00',
  notifiedLog: {},
};

export function getInitialState(): AppState {
  return {
    habits: [],
    completions: {},
    routines: [],
    routineCompletions: {},
    preferences: { ...DEFAULT_PREFERENCES },
    chatHistory: [],
    lastInsights: null,
    lastRoutinePlan: null,
  };
}

function loadFromStorage(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      completions: parsed.completions && typeof parsed.completions === 'object' ? parsed.completions : {},
      routines: Array.isArray(parsed.routines) ? parsed.routines : [],
      routineCompletions:
        parsed.routineCompletions && typeof parsed.routineCompletions === 'object'
          ? parsed.routineCompletions
          : {},
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...(parsed.preferences ?? {}),
        notifiedLog: parsed.preferences?.notifiedLog ?? {},
      },
      chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory : [],
      lastInsights: parsed.lastInsights ?? null,
      lastRoutinePlan: parsed.lastRoutinePlan ?? null,
    };
  } catch {
    return getInitialState();
  }
}

export function useAppState() {
  const [state, setState] = useState<AppState>(() => loadFromStorage());

  // Persist to LocalStorage whenever state changes
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [state]);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.preferences.theme]);

  const updateState = useCallback((updater: (prev: AppState) => AppState) => {
    setState(updater);
  }, []);

  const resetAllData = useCallback(() => {
    const fresh = getInitialState();
    setState(fresh);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // noop
    }
  }, []);

  return { state, setState: updateState, resetAllData };
}
