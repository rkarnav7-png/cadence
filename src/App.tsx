import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Sun, Moon, Loader2, Upload } from 'lucide-react';
import type {
  AppState,
  CompletionMap,
  GeneratedRoutineItem,
  Habit,
  HabitStreakRecord,
  NavPage,
  RoutineCompletionMap,
  RoutineItem,
  RoutinePeriod,
  SuggestedHabit,
  ToastNotice,
  UserPreferences,
} from './types';
import { useAuth } from './hooks/useAuth';
import { DEFAULT_PREFERENCES, getInitialState } from './hooks/useAppState';
import { useReminders } from './hooks/useReminders';
import { createSampleDataset } from './data/sampleData';
import { getTodayKey, makeId } from './utils/dates';
import {
  CATEGORY_COLORS,
  computeHabitStreakRecord,
  getDaySummary,
  getStreakMilestone,
} from './utils/stats';
import {
  batchDeleteUserDocs,
  batchImportUserData,
  clearLegacyLocalData,
  clearUserLocalCache,
  createHabitDoc,
  createRoutineDoc,
  deleteHabitDoc,
  deleteHabitStreakDoc,
  deleteRoutineDoc,
  ensureUserProfile,
  loadUserLocalCache,
  profileToPreferences,
  readLegacyLocalData,
  saveCompletionLogDoc,
  saveUserLocalCache,
  subscribeUserData,
  updateHabitDoc,
  updateRoutineDoc,
  updateUserProfileDoc,
  upsertHabitStreakDoc,
} from './services/firestoreSync';
import { Sidebar } from './components/Sidebar';
import { HabitFormModal } from './components/HabitFormModal';
import { RoutineFormModal } from './components/RoutineFormModal';
import { ToastStack } from './components/ToastStack';
import {
  MilestoneCelebrationModal,
  type CelebrationPayload,
} from './components/MilestoneCelebrationModal';
import { AuthView } from './views/AuthView';
import { DashboardView } from './views/DashboardView';
import { HabitsView } from './views/HabitsView';
import { RoutineView } from './views/RoutineView';
import { CalendarView } from './views/CalendarView';
import { AnalyticsView } from './views/AnalyticsView';
import { AssistantView } from './views/AssistantView';
import { SettingsView } from './views/SettingsView';

export default function App() {
  const { user, authReady, logout, resendVerificationEmail } = useAuth();

  const [state, setState] = useState<AppState>(() => getInitialState());
  const [dataLoading, setDataLoading] = useState(false);
  const [legacyData, setLegacyData] = useState<AppState | null>(null);
  const [migrating, setMigrating] = useState(false);

  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Habit modal state
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

  // Routine modal state
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<RoutineItem | null>(null);
  const [defaultRoutinePeriod, setDefaultRoutinePeriod] = useState<RoutinePeriod>('morning');

  // Toast queue
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Milestone celebration popup
  const [celebration, setCelebration] = useState<CelebrationPayload | null>(null);

  // Track initial Firestore snapshot readiness so streak backfill never overwrites remote records
  const [snapshotsReady, setSnapshotsReady] = useState({
    habits: false,
    logs: false,
    streaks: false,
  });
  const lastStreakSyncSigRef = useRef<Record<string, string>>({});

  const stateRef = useRef(state);
  stateRef.current = state;

  const pushToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...notice, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.preferences.theme]);

  // Persist per-UID AI cache & reminder log locally (never passwords or cross-user state)
  useEffect(() => {
    if (!user?.uid) return;
    saveUserLocalCache(user.uid, {
      chatHistory: state.chatHistory,
      lastInsights: state.lastInsights,
      lastRoutinePlan: state.lastRoutinePlan,
      notifiedLog: state.preferences.notifiedLog,
    });
  }, [
    user?.uid,
    state.chatHistory,
    state.lastInsights,
    state.lastRoutinePlan,
    state.preferences.notifiedLog,
  ]);

  // Subscribe to authenticated user's isolated Firestore collections
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady) return;

    if (!uid || !user) {
      // Clear previous user's state completely on logout
      setState(getInitialState());
      setLegacyData(null);
      setDataLoading(false);
      setCelebration(null);
      setSnapshotsReady({ habits: false, logs: false, streaks: false });
      lastStreakSyncSigRef.current = {};
      setActivePage('dashboard');
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    setDataLoading(true);
    const localCache = loadUserLocalCache(uid);

    setState({
      ...getInitialState(),
      preferences: {
        ...DEFAULT_PREFERENCES,
        userName: user.displayName || user.email?.split('@')[0] || 'User',
        notifiedLog: localCache.notifiedLog,
      },
      chatHistory: localCache.chatHistory,
      lastInsights: localCache.lastInsights,
      lastRoutinePlan: localCache.lastRoutinePlan,
    });

    (async () => {
      try {
        const profile = await ensureUserProfile(user);
        if (cancelled) return;

        // Check for pre-login LocalStorage habit data once per account
        if (!profile.migratedFromLocal) {
          const found = readLegacyLocalData();
          if (found) setLegacyData(found);
        }

        setState((prev) => ({
          ...prev,
          preferences: profileToPreferences(profile, prev.preferences.notifiedLog),
        }));

        let firstSnapshotHandled = false;
        unsubscribe = subscribeUserData(uid, {
          onProfile: (nextProfile) => {
            setState((prev) => ({
              ...prev,
              preferences: profileToPreferences(nextProfile, prev.preferences.notifiedLog),
            }));
          },
          onHabits: (habits) => {
            setState((prev) => ({ ...prev, habits }));
            setSnapshotsReady((prev) => (prev.habits ? prev : { ...prev, habits: true }));
            if (!firstSnapshotHandled) {
              firstSnapshotHandled = true;
              setDataLoading(false);
            }
          },
          onRoutines: (routines) => {
            setState((prev) => ({ ...prev, routines }));
          },
          onLogs: (completions, routineCompletions) => {
            setState((prev) => ({ ...prev, completions, routineCompletions }));
            setSnapshotsReady((prev) => (prev.logs ? prev : { ...prev, logs: true }));
          },
          onStreaks: (streaks) => {
            setState((prev) => ({ ...prev, streaks }));
            setSnapshotsReady((prev) => (prev.streaks ? prev : { ...prev, streaks: true }));
          },
          onError: () => {
            setDataLoading(false);
            pushToast({
              title: 'Cloud sync error',
              message: 'Could not load your latest data from Firestore.',
              tone: 'error',
            });
          },
        });

        // Ensure loading ends cleanly even if snapshot callbacks are quick
        setTimeout(() => {
          if (!cancelled) setDataLoading(false);
        }, 1200);
      } catch (err) {
        if (cancelled) return;
        setDataLoading(false);
        let msg = 'Unable to connect to your cloud account.';
        try {
          const parsed = JSON.parse(err instanceof Error ? err.message : '');
          if (parsed?.error) msg = String(parsed.error);
        } catch {
          // keep fallback
        }
        pushToast({ title: 'Account setup error', message: msg, tone: 'error' });
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [authReady, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scheduled browser/in-app reminders
  const handleMarkNotified = useCallback((logKey: string) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        notifiedLog: {
          ...prev.preferences.notifiedLog,
          [logKey]: '1',
        },
      },
    }));
  }, []);

  useReminders({
    habits: state.habits,
    completions: state.completions,
    preferences: state.preferences,
    onMarkNotified: handleMarkNotified,
    onToast: pushToast,
  });

  const todayKey = getTodayKey();
  const todaySummary = useMemo(
    () => getDaySummary(state.habits, state.completions, todayKey),
    [state.habits, state.completions, todayKey]
  );

  // Backfill missing Firestore streak docs and roll over streaks cleanly when a new local day starts
  useEffect(() => {
    if (!uid || !snapshotsReady.habits || !snapshotsReady.logs || !snapshotsReady.streaks) return;
    if (state.habits.length === 0) return;

    const remoteStreaks = state.streaks ?? {};
    for (const habit of state.habits) {
      const existing = remoteStreaks[habit.id];
      const computed = computeHabitStreakRecord(uid, habit, state.completions, existing, todayKey, {
        preserveBestStreak: true,
      });
      const sig = `${computed.currentStreak}|${computed.bestStreak}|${computed.totalCompletions}|${computed.lastCompletedDate}|${computed.lastCelebratedMilestone}`;
      const existingSig = existing
        ? `${existing.currentStreak}|${existing.bestStreak}|${existing.totalCompletions}|${existing.lastCompletedDate}|${existing.lastCelebratedMilestone}`
        : '';

      if (sig !== existingSig && lastStreakSyncSigRef.current[habit.id] !== sig) {
        lastStreakSyncSigRef.current[habit.id] = sig;
        upsertHabitStreakDoc(uid, computed).catch(() => {
          delete lastStreakSyncSigRef.current[habit.id];
        });
      }
    }
  }, [uid, snapshotsReady, state.habits, state.completions, state.streaks, todayKey]);

  // Migrate pre-login LocalStorage habits into this authenticated user's Firestore
  const handleMigrateLegacyData = useCallback(async () => {
    if (!uid || !legacyData || migrating) return;
    setMigrating(true);
    try {
      const legacyStreaks = legacyData.habits.map((h) =>
        computeHabitStreakRecord(uid, h, legacyData.completions, undefined, getTodayKey())
      );
      await batchImportUserData(
        uid,
        legacyData.habits,
        legacyData.routines,
        legacyData.completions,
        legacyData.routineCompletions,
        legacyStreaks
      );
      await updateUserProfileDoc(uid, { migratedFromLocal: true });
      clearLegacyLocalData();
      setLegacyData(null);
      pushToast({
        title: 'Local data imported',
        message: 'Your previous habits and routines are now synced to your account.',
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Migration failed',
        message: 'Could not import your local data. Please try again.',
        tone: 'error',
      });
    } finally {
      setMigrating(false);
    }
  }, [uid, legacyData, migrating, pushToast]);

  const handleDismissLegacyMigration = useCallback(async () => {
    if (!uid) return;
    setLegacyData(null);
    try {
      await updateUserProfileDoc(uid, { migratedFromLocal: true });
    } catch {
      // ignore non-critical flag update
    }
  }, [uid]);

  // Toggle habit completion (optimistic UI + atomic Firestore sync for log & streak record)
  const handleToggleHabit = useCallback(
    (habitId: string, dateKey: string) => {
      if (!uid) return;
      const prev = stateRef.current;
      const currentHabitIds = prev.completions[dateKey] ?? [];
      const currentRoutineIds = prev.routineCompletions[dateKey] ?? [];
      const isAlreadyDone = currentHabitIds.includes(habitId);
      const nextHabitIds = Array.from(
        new Set(
          isAlreadyDone
            ? currentHabitIds.filter((id) => id !== habitId)
            : [...currentHabitIds, habitId]
        )
      );

      const nextCompletions: CompletionMap = { ...prev.completions };
      if (nextHabitIds.length > 0) nextCompletions[dateKey] = nextHabitIds;
      else delete nextCompletions[dateKey];

      const localToday = getTodayKey();
      const habit = prev.habits.find((h) => h.id === habitId);
      const existingStreak = prev.streaks?.[habitId] ?? null;

      let nextStreakRecord: HabitStreakRecord | null = null;
      if (habit) {
        const baseRecord = computeHabitStreakRecord(
          uid,
          habit,
          nextCompletions,
          existingStreak,
          localToday,
          { preserveBestStreak: !isAlreadyDone }
        );

        let nextCelebrated = baseRecord.lastCelebratedMilestone;
        if (!isAlreadyDone && dateKey === localToday) {
          const milestone = getStreakMilestone(baseRecord.currentStreak);
          if (milestone && baseRecord.currentStreak > (existingStreak?.lastCelebratedMilestone ?? 0)) {
            nextCelebrated = baseRecord.currentStreak;
            setCelebration({
              milestone,
              habitName: habit.name,
              streakCount: baseRecord.currentStreak,
            });
          }
        }

        nextStreakRecord = {
          ...baseRecord,
          lastCelebratedMilestone: nextCelebrated,
        };
      }

      if (nextStreakRecord) {
        lastStreakSyncSigRef.current[habitId] =
          `${nextStreakRecord.currentStreak}|${nextStreakRecord.bestStreak}|${nextStreakRecord.totalCompletions}|${nextStreakRecord.lastCompletedDate}|${nextStreakRecord.lastCelebratedMilestone}`;
      }

      setState((s) => ({
        ...s,
        completions: nextCompletions,
        streaks: nextStreakRecord
          ? { ...(s.streaks ?? {}), [habitId]: nextStreakRecord }
          : s.streaks,
      }));

      const writes: Array<Promise<unknown>> = [
        saveCompletionLogDoc(uid, dateKey, nextHabitIds, currentRoutineIds),
      ];
      if (nextStreakRecord) {
        writes.push(upsertHabitStreakDoc(uid, nextStreakRecord));
      }

      Promise.all(writes).catch(() => {
        pushToast({
          title: 'Sync failed',
          message: 'Could not save that habit check-in and streak to the cloud.',
          tone: 'error',
        });
      });
    },
    [uid, pushToast]
  );

  const handleSaveHabit = useCallback(
    (data: Omit<Habit, 'id' | 'createdAt'>, editingId?: string) => {
      if (!uid) return;
      if (editingId) {
        const existingHabit = stateRef.current.habits.find((h) => h.id === editingId);
        if (!existingHabit) return;
        const updated: Habit = { ...existingHabit, ...data };
        setState((prev) => ({
          ...prev,
          habits: prev.habits.map((h) => (h.id === editingId ? updated : h)),
        }));
        updateHabitDoc(uid, updated)
          .then(() => {
            pushToast({ title: 'Habit updated', message: `"${data.name}" has been saved.`, tone: 'success' });
          })
          .catch(() => {
            pushToast({ title: 'Save failed', message: 'Could not update habit in Firestore.', tone: 'error' });
          });
      } else {
        const newHabit: Habit = {
          ...data,
          id: makeId('habit'),
          createdAt: getTodayKey(),
        };
        const initialStreak = computeHabitStreakRecord(uid, newHabit, {}, undefined, getTodayKey());
        setState((prev) => ({
          ...prev,
          habits: [newHabit, ...prev.habits],
          streaks: { ...(prev.streaks ?? {}), [newHabit.id]: initialStreak },
        }));
        Promise.all([createHabitDoc(uid, newHabit), upsertHabitStreakDoc(uid, initialStreak)])
          .then(() => {
            pushToast({ title: 'Habit added', message: `"${data.name}" is now on your tracker.`, tone: 'success' });
          })
          .catch(() => {
            pushToast({ title: 'Save failed', message: 'Could not save new habit to Firestore.', tone: 'error' });
          });
      }
    },
    [uid, pushToast]
  );

  const handleDeleteHabit = useCallback(
    (habitId: string) => {
      if (!uid) return;
      const prev = stateRef.current;
      const affectedDates = Object.keys(prev.completions).filter((dateKey) =>
        (prev.completions[dateKey] ?? []).includes(habitId)
      );
      const linkedRoutines = prev.routines.filter((r) => r.linkedHabitId === habitId);

      setState((s) => {
        const nextCompletions = { ...s.completions };
        for (const dateKey of affectedDates) {
          const filtered = (nextCompletions[dateKey] ?? []).filter((id) => id !== habitId);
          if (filtered.length > 0) nextCompletions[dateKey] = filtered;
          else delete nextCompletions[dateKey];
        }
        const nextStreaks = { ...(s.streaks ?? {}) };
        delete nextStreaks[habitId];
        return {
          ...s,
          habits: s.habits.filter((h) => h.id !== habitId),
          completions: nextCompletions,
          streaks: nextStreaks,
          routines: s.routines.map((r) =>
            r.linkedHabitId === habitId ? { ...r, linkedHabitId: undefined } : r
          ),
        };
      });

      delete lastStreakSyncSigRef.current[habitId];

      Promise.all([
        deleteHabitDoc(uid, habitId),
        deleteHabitStreakDoc(uid, habitId),
        ...affectedDates.map((dateKey) =>
          saveCompletionLogDoc(
            uid,
            dateKey,
            (prev.completions[dateKey] ?? []).filter((id) => id !== habitId),
            prev.routineCompletions[dateKey] ?? []
          )
        ),
        ...linkedRoutines.map((r) =>
          updateRoutineDoc(uid, { ...r, linkedHabitId: undefined })
        ),
      ])
        .then(() => pushToast({ title: 'Habit deleted', tone: 'info' }))
        .catch(() =>
          pushToast({ title: 'Delete failed', message: 'Could not remove habit from Firestore.', tone: 'error' })
        );
    },
    [uid, pushToast]
  );

  const handleToggleRoutine = useCallback(
    (routineId: string, dateKey: string) => {
      if (!uid) return;
      const prev = stateRef.current;
      const currentHabitIds = prev.completions[dateKey] ?? [];
      const currentRoutineIds = prev.routineCompletions[dateKey] ?? [];
      const exists = currentRoutineIds.includes(routineId);
      const nextRoutineIds = exists
        ? currentRoutineIds.filter((id) => id !== routineId)
        : [...currentRoutineIds, routineId];

      setState((s) => {
        const nextMap: RoutineCompletionMap = { ...s.routineCompletions };
        if (nextRoutineIds.length > 0) nextMap[dateKey] = nextRoutineIds;
        else delete nextMap[dateKey];
        return { ...s, routineCompletions: nextMap };
      });

      saveCompletionLogDoc(uid, dateKey, currentHabitIds, nextRoutineIds).catch(() => {
        pushToast({ title: 'Sync failed', message: 'Could not update routine completion.', tone: 'error' });
      });
    },
    [uid, pushToast]
  );

  const handleSaveRoutine = useCallback(
    (data: Omit<RoutineItem, 'id'>, editingId?: string) => {
      if (!uid) return;
      if (editingId) {
        const updated: RoutineItem = { ...data, id: editingId };
        setState((prev) => ({
          ...prev,
          routines: prev.routines.map((r) => (r.id === editingId ? updated : r)),
        }));
        updateRoutineDoc(uid, updated)
          .then(() => pushToast({ title: 'Routine activity updated', tone: 'success' }))
          .catch(() => pushToast({ title: 'Save failed', tone: 'error' }));
      } else {
        const created: RoutineItem = { ...data, id: makeId('routine') };
        setState((prev) => ({ ...prev, routines: [...prev.routines, created] }));
        createRoutineDoc(uid, created)
          .then(() => pushToast({ title: 'Activity added to routine', tone: 'success' }))
          .catch(() => pushToast({ title: 'Save failed', tone: 'error' }));
      }
    },
    [uid, pushToast]
  );

  const handleDeleteRoutine = useCallback(
    (routineId: string) => {
      if (!uid) return;
      const prev = stateRef.current;
      const affectedDates = Object.keys(prev.routineCompletions).filter((dateKey) =>
        (prev.routineCompletions[dateKey] ?? []).includes(routineId)
      );

      setState((s) => {
        const nextMap = { ...s.routineCompletions };
        for (const k of affectedDates) {
          const filtered = (nextMap[k] ?? []).filter((id) => id !== routineId);
          if (filtered.length > 0) nextMap[k] = filtered;
          else delete nextMap[k];
        }
        return {
          ...s,
          routines: s.routines.filter((r) => r.id !== routineId),
          routineCompletions: nextMap,
        };
      });

      Promise.all([
        deleteRoutineDoc(uid, routineId),
        ...affectedDates.map((dateKey) =>
          saveCompletionLogDoc(
            uid,
            dateKey,
            prev.completions[dateKey] ?? [],
            (prev.routineCompletions[dateKey] ?? []).filter((id) => id !== routineId)
          )
        ),
      ])
        .then(() => pushToast({ title: 'Routine activity removed', tone: 'info' }))
        .catch(() => pushToast({ title: 'Delete failed', tone: 'error' }));
    },
    [uid, pushToast]
  );

  const handleLoadSampleData = useCallback(async () => {
    if (!uid) return;
    const sample = createSampleDataset(getTodayKey());
    try {
      const prev = stateRef.current;
      const mergedCompletions = { ...prev.completions };
      for (const [k, ids] of Object.entries(sample.completions)) {
        mergedCompletions[k] = Array.from(new Set([...(mergedCompletions[k] ?? []), ...ids]));
      }
      const mergedRoutineCompletions = { ...prev.routineCompletions };
      for (const [k, ids] of Object.entries(sample.routineCompletions)) {
        mergedRoutineCompletions[k] = Array.from(
          new Set([...(mergedRoutineCompletions[k] ?? []), ...ids])
        );
      }

      const localToday = getTodayKey();
      const sampleStreaks = sample.habits.map((h) =>
        computeHabitStreakRecord(uid, h, mergedCompletions, undefined, localToday)
      );

      await batchImportUserData(
        uid,
        sample.habits,
        sample.routines,
        mergedCompletions,
        mergedRoutineCompletions,
        sampleStreaks
      );
      pushToast({
        title: 'Sample habits loaded',
        message: '6 sample habits with 14-day history added to your account.',
        tone: 'success',
      });
    } catch {
      pushToast({ title: 'Could not load sample data', tone: 'error' });
    }
  }, [uid, pushToast]);

  const handleRemoveSampleData = useCallback(async () => {
    if (!uid) return;
    const prev = stateRef.current;
    const sampleHabitIds = prev.habits.filter((h) => h.isSample).map((h) => h.id);
    const sampleHabitSet = new Set(sampleHabitIds);
    const sampleRoutineIds = prev.routines.filter((r) => r.isSample).map((r) => r.id);
    const sampleRoutineSet = new Set(sampleRoutineIds);

    const allDates = Array.from(
      new Set([...Object.keys(prev.completions), ...Object.keys(prev.routineCompletions)])
    );

    try {
      await batchDeleteUserDocs(uid, sampleHabitIds, sampleRoutineIds, [], sampleHabitIds);
      for (const sid of sampleHabitIds) {
        delete lastStreakSyncSigRef.current[sid];
      }
      for (const dateKey of allDates) {
        const nextH = (prev.completions[dateKey] ?? []).filter((id) => !sampleHabitSet.has(id));
        const nextR = (prev.routineCompletions[dateKey] ?? []).filter((id) => !sampleRoutineSet.has(id));
        const changed =
          nextH.length !== (prev.completions[dateKey] ?? []).length ||
          nextR.length !== (prev.routineCompletions[dateKey] ?? []).length;
        if (changed) {
          await saveCompletionLogDoc(uid, dateKey, nextH, nextR);
        }
      }
      pushToast({
        title: 'Sample data removed',
        message: 'Your personal habits remain untouched.',
        tone: 'info',
      });
    } catch {
      pushToast({ title: 'Failed to remove sample data', tone: 'error' });
    }
  }, [uid, pushToast]);

  const handleUpdatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      if (!uid) return;
      setState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      }));
      updateUserProfileDoc(uid, {
        displayName: patch.userName,
        theme: patch.theme,
        notificationsEnabled: patch.notificationsEnabled,
        dailySummaryTime: patch.dailySummaryTime,
        primaryGoal: patch.primaryGoal,
        wakeTime: patch.wakeTime,
        sleepTime: patch.sleepTime,
      }).catch(() => {
        pushToast({ title: 'Could not sync preferences', tone: 'error' });
      });
    },
    [uid, pushToast]
  );

  const handleToggleTheme = useCallback(() => {
    const nextTheme = stateRef.current.preferences.theme === 'dark' ? 'light' : 'dark';
    handleUpdatePreferences({ theme: nextTheme });
  }, [handleUpdatePreferences]);

  const handleAddSuggestedHabit = useCallback(
    (suggested: SuggestedHabit) => {
      if (!uid) return;
      const alreadyExists = stateRef.current.habits.some(
        (h) => h.name.toLowerCase() === suggested.name.toLowerCase()
      );
      if (alreadyExists) {
        pushToast({
          title: 'Habit already exists',
          message: `"${suggested.name}" is already in your list.`,
          tone: 'warning',
        });
        return;
      }
      const newHabit: Habit = {
        id: makeId('habit'),
        name: suggested.name,
        description: suggested.description,
        goal: suggested.goal,
        category: suggested.category,
        frequency: suggested.frequency,
        targetDaysPerWeek: suggested.frequency === 'weekly' ? 4 : undefined,
        targetDurationMinutes: Math.max(1, suggested.targetDurationMinutes || 15),
        reminderEnabled: false,
        reminderTime: '08:00',
        color: CATEGORY_COLORS[suggested.category] ?? '#4F46E5',
        createdAt: getTodayKey(),
        isSample: false,
      };
      const initialStreak = computeHabitStreakRecord(uid, newHabit, {}, undefined, getTodayKey());
      Promise.all([createHabitDoc(uid, newHabit), upsertHabitStreakDoc(uid, initialStreak)])
        .then(() =>
          pushToast({
            title: 'Suggested habit added',
            message: `"${suggested.name}" is now in My Habits.`,
            tone: 'success',
          })
        )
        .catch(() => pushToast({ title: 'Could not add habit', tone: 'error' }));
    },
    [uid, pushToast]
  );

  const handleImportRoutineItems = useCallback(
    async (items: GeneratedRoutineItem[], replaceExisting: boolean) => {
      if (!uid) return;
      const converted: RoutineItem[] = items.map((item) => ({
        id: makeId('routine'),
        title: item.title,
        period: item.period,
        time: item.time,
        durationMinutes: Math.max(1, item.durationMinutes || 15),
        notes: item.reason,
        isSample: false,
      }));
      try {
        if (replaceExisting) {
          const oldIds = stateRef.current.routines.map((r) => r.id);
          await batchDeleteUserDocs(uid, [], oldIds, []);
        }
        await batchImportUserData(uid, [], converted, {}, {});
        pushToast({
          title: replaceExisting ? 'Daily routine replaced' : 'Added to daily routine',
          message: `${converted.length} activit${converted.length === 1 ? 'y' : 'ies'} saved.`,
          tone: 'success',
        });
      } catch {
        pushToast({ title: 'Could not save routine items', tone: 'error' });
      }
    },
    [uid, pushToast]
  );

  const handleImportState = useCallback(
    async (incoming: AppState) => {
      if (!uid) return;
      try {
        const localToday = getTodayKey();
        const importedStreaks = incoming.habits.map((h) =>
          computeHabitStreakRecord(
            uid,
            h,
            incoming.completions,
            incoming.streaks?.[h.id],
            localToday
          )
        );
        await batchImportUserData(
          uid,
          incoming.habits,
          incoming.routines,
          incoming.completions,
          incoming.routineCompletions,
          importedStreaks
        );
        await updateUserProfileDoc(uid, {
          displayName: incoming.preferences.userName,
          theme: incoming.preferences.theme,
          primaryGoal: incoming.preferences.primaryGoal,
          wakeTime: incoming.preferences.wakeTime,
          sleepTime: incoming.preferences.sleepTime,
          dailySummaryTime: incoming.preferences.dailySummaryTime,
        });
        setState((prev) => ({
          ...prev,
          chatHistory: incoming.chatHistory ?? [],
          lastInsights: incoming.lastInsights ?? null,
          lastRoutinePlan: incoming.lastRoutinePlan ?? null,
        }));
      } catch {
        pushToast({ title: 'Import failed', tone: 'error' });
      }
    },
    [uid, pushToast]
  );

  const handleResetAll = useCallback(async () => {
    if (!uid) return;
    const prev = stateRef.current;
    const allDates = Array.from(
      new Set([...Object.keys(prev.completions), ...Object.keys(prev.routineCompletions)])
    );
    const allHabitIds = prev.habits.map((h) => h.id);
    const allStreakIds = Array.from(new Set([...allHabitIds, ...Object.keys(prev.streaks ?? {})]));
    try {
      await batchDeleteUserDocs(
        uid,
        allHabitIds,
        prev.routines.map((r) => r.id),
        allDates,
        allStreakIds
      );
      lastStreakSyncSigRef.current = {};
      setCelebration(null);
      clearUserLocalCache(uid);
      setState((s) => ({
        ...s,
        habits: [],
        completions: {},
        routines: [],
        routineCompletions: {},
        streaks: {},
        chatHistory: [],
        lastInsights: null,
        lastRoutinePlan: null,
      }));
      pushToast({ title: 'All data cleared', message: 'Your account data has been reset.', tone: 'info' });
    } catch {
      pushToast({ title: 'Reset failed', tone: 'error' });
    }
  }, [uid, pushToast]);

  const handleLogout = useCallback(async () => {
    try {
      await logout();
      pushToast({ title: 'Logged out', message: 'See you next time!', tone: 'info' });
    } catch {
      pushToast({ title: 'Logout failed', tone: 'error' });
    }
  }, [logout, pushToast]);

  // 1. Auth readiness gate
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F5F8] dark:bg-[#0B1120]">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
          <span>Checking your session...</span>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated users are strictly shown the Login / Sign Up page
  if (!user) {
    return (
      <>
        <AuthView />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const isDark = state.preferences.theme === 'dark';

  return (
    <div className="min-h-screen flex bg-[#F4F5F8] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        userName={state.preferences.userName}
        userEmail={user.email ?? ''}
        theme={state.preferences.theme}
        onToggleTheme={handleToggleTheme}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        todayPercent={todaySummary.percent}
        hasHabits={state.habits.length > 0}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact mobile top bar */}
        <header className="lg:hidden h-14 px-4 flex items-center justify-between bg-white dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <span
            className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Cadence
          </span>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 -mr-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {isDark ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {/* Optional one-click migration banner for existing LocalStorage data */}
          {legacyData && (
            <div className="mb-6 rounded-xl border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Upload className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Existing local habit data found
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    We found {legacyData.habits.length} habit{legacyData.habits.length === 1 ? '' : 's'} and{' '}
                    {legacyData.routines.length} routine item{legacyData.routines.length === 1 ? '' : 's'} saved in this browser. Import them into your account ({user.email})?
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDismissLegacyMigration}
                  disabled={migrating}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  Skip
                </button>
                <button
                  type="button"
                  onClick={handleMigrateLegacyData}
                  disabled={migrating}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white cursor-pointer whitespace-nowrap"
                >
                  {migrating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Import to Account
                </button>
              </div>
            </div>
          )}

          {dataLoading ? (
            <div className="py-20 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
              <span>Syncing your habits...</span>
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && (
                <DashboardView
                  userName={state.preferences.userName}
                  habits={state.habits}
                  completions={state.completions}
                  streakRecords={state.streaks}
                  routines={state.routines}
                  routineCompletions={state.routineCompletions}
                  isDark={isDark}
                  onToggleHabit={handleToggleHabit}
                  onToggleRoutine={handleToggleRoutine}
                  onOpenNewHabit={() => {
                    setEditingHabit(null);
                    setHabitModalOpen(true);
                  }}
                  onLoadSampleData={handleLoadSampleData}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'habits' && (
                <HabitsView
                  habits={state.habits}
                  completions={state.completions}
                  streakRecords={state.streaks}
                  onToggleHabit={handleToggleHabit}
                  onOpenNewHabit={() => {
                    setEditingHabit(null);
                    setHabitModalOpen(true);
                  }}
                  onEditHabit={(habit) => {
                    setEditingHabit(habit);
                    setHabitModalOpen(true);
                  }}
                  onDeleteHabit={handleDeleteHabit}
                  onLoadSampleData={handleLoadSampleData}
                  onRemoveSampleData={handleRemoveSampleData}
                />
              )}

              {activePage === 'routine' && (
                <RoutineView
                  routines={state.routines}
                  routineCompletions={state.routineCompletions}
                  habits={state.habits}
                  onToggleRoutine={handleToggleRoutine}
                  onOpenNewRoutine={(period) => {
                    setEditingRoutine(null);
                    setDefaultRoutinePeriod(period);
                    setRoutineModalOpen(true);
                  }}
                  onEditRoutine={(item) => {
                    setEditingRoutine(item);
                    setDefaultRoutinePeriod(item.period);
                    setRoutineModalOpen(true);
                  }}
                  onDeleteRoutine={handleDeleteRoutine}
                  onNavigate={setActivePage}
                />
              )}

              {activePage === 'calendar' && (
                <CalendarView
                  habits={state.habits}
                  completions={state.completions}
                  routines={state.routines}
                  routineCompletions={state.routineCompletions}
                  onToggleHabit={handleToggleHabit}
                />
              )}

              {activePage === 'analytics' && (
                <AnalyticsView
                  habits={state.habits}
                  completions={state.completions}
                  routines={state.routines}
                  routineCompletions={state.routineCompletions}
                  isDark={isDark}
                  onOpenNewHabit={() => {
                    setEditingHabit(null);
                    setHabitModalOpen(true);
                  }}
                />
              )}

              {activePage === 'assistant' && (
                <AssistantView
                  habits={state.habits}
                  completions={state.completions}
                  routines={state.routines}
                  preferences={state.preferences}
                  chatHistory={state.chatHistory}
                  lastInsights={state.lastInsights}
                  lastRoutinePlan={state.lastRoutinePlan}
                  onUpdateChatHistory={(messages) =>
                    setState((prev) => ({ ...prev, chatHistory: messages }))
                  }
                  onSaveInsights={(insights) =>
                    setState((prev) => ({ ...prev, lastInsights: insights }))
                  }
                  onSaveRoutinePlan={(plan) =>
                    setState((prev) => ({ ...prev, lastRoutinePlan: plan }))
                  }
                  onAddSuggestedHabit={handleAddSuggestedHabit}
                  onImportRoutineItems={handleImportRoutineItems}
                />
              )}

              {activePage === 'settings' && (
                <SettingsView
                  state={state}
                  userEmail={user.email ?? ''}
                  emailVerified={Boolean(user.emailVerified)}
                  onResendVerification={resendVerificationEmail}
                  onLogout={handleLogout}
                  onUpdatePreferences={handleUpdatePreferences}
                  onLoadSampleData={handleLoadSampleData}
                  onRemoveSampleData={handleRemoveSampleData}
                  onImportState={handleImportState}
                  onResetAll={handleResetAll}
                  onToast={pushToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      <HabitFormModal
        open={habitModalOpen}
        initialHabit={editingHabit}
        onSave={handleSaveHabit}
        onClose={() => {
          setHabitModalOpen(false);
          setEditingHabit(null);
        }}
      />

      <RoutineFormModal
        open={routineModalOpen}
        initialItem={editingRoutine}
        defaultPeriod={defaultRoutinePeriod}
        habits={state.habits}
        onSave={handleSaveRoutine}
        onClose={() => {
          setRoutineModalOpen(false);
          setEditingRoutine(null);
        }}
      />

      <MilestoneCelebrationModal
        celebration={celebration}
        onClose={() => setCelebration(null)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
