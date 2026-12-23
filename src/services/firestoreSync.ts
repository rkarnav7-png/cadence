import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AIInsights,
  AppState,
  ChatMessage,
  CompletionMap,
  GeneratedRoutinePlan,
  Habit,
  HabitStreakRecord,
  RoutineCompletionMap,
  RoutineItem,
  UserPreferences,
} from '../types';
import { DEFAULT_PREFERENCES } from '../hooks/useAppState';

const LEGACY_STORAGE_KEY = 'cadence_habit_tracker_v1';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

function safeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned && SAFE_ID_REGEX.test(cleaned)
    ? cleaned
    : `${fallbackPrefix}_${Date.now().toString(36)}`;
}

function safeTime(val: string | undefined, fallback: string): string {
  return val && TIME_REGEX.test(val) ? val : fallback;
}

function safeColor(val: string | undefined): string {
  return val && HEX_COLOR_REGEX.test(val) ? val : '#4F46E5';
}

function safeDateKey(val: string | undefined): string {
  if (val && DATE_KEY_REGEX.test(val)) return val;
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

export interface RemoteUserProfile {
  uid: string;
  email: string;
  displayName: string;
  theme: 'light' | 'dark';
  notificationsEnabled: boolean;
  dailySummaryTime: string;
  primaryGoal: string;
  wakeTime: string;
  sleepTime: string;
  migratedFromLocal: boolean;
}

function sanitizeHabitForWrite(uid: string, habit: Habit) {
  const id = safeId(habit.id, 'habit');
  const base: Record<string, unknown> = {
    id,
    ownerId: uid,
    name: habit.name.trim().slice(0, 60) || 'Untitled Habit',
    description: (habit.description ?? '').trim().slice(0, 500),
    goal: (habit.goal ?? '').trim().slice(0, 200),
    category: habit.category,
    frequency: habit.frequency,
    targetDurationMinutes: Math.max(1, Math.min(480, Math.round(Number(habit.targetDurationMinutes) || 15))),
    reminderEnabled: Boolean(habit.reminderEnabled),
    reminderTime: safeTime(habit.reminderTime, '08:00'),
    color: safeColor(habit.color),
    createdAt: safeDateKey(habit.createdAt),
    isSample: Boolean(habit.isSample),
    updatedAt: serverTimestamp(),
  };

  if (habit.frequency === 'weekly' && habit.targetDaysPerWeek !== undefined) {
    base.targetDaysPerWeek = Math.max(1, Math.min(7, Math.round(Number(habit.targetDaysPerWeek) || 4)));
  }
  if (habit.frequency === 'custom' && Array.isArray(habit.customDays)) {
    base.customDays = habit.customDays
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      .slice(0, 7);
  }
  return { id, payload: base };
}

function sanitizeRoutineForWrite(uid: string, item: RoutineItem) {
  const id = safeId(item.id, 'routine');
  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    title: item.title.trim().slice(0, 100) || 'Activity',
    period: item.period,
    time: safeTime(item.time, '08:00'),
    durationMinutes: Math.max(1, Math.min(360, Math.round(Number(item.durationMinutes) || 15))),
    isSample: Boolean(item.isSample),
    updatedAt: serverTimestamp(),
  };

  if (item.notes && item.notes.trim()) {
    payload.notes = item.notes.trim().slice(0, 500);
  }
  if (item.linkedHabitId && item.linkedHabitId.trim()) {
    payload.linkedHabitId = item.linkedHabitId.trim().slice(0, 128);
  }
  return { id, payload };
}

function sanitizeStreakForWrite(uid: string, record: HabitStreakRecord) {
  const habitId = safeId(record.habitId, 'habit');
  const currentStreak = Math.max(0, Math.min(10000, Math.round(Number(record.currentStreak) || 0)));
  const bestStreak = Math.max(
    currentStreak,
    Math.min(10000, Math.round(Number(record.bestStreak) || 0))
  );
  const rawHistory = Array.isArray(record.completionHistory) ? record.completionHistory : [];
  const cleanHistory = Array.from(
    new Set(rawHistory.filter((d): d is string => typeof d === 'string' && DATE_KEY_REGEX.test(d)))
  )
    .sort()
    .slice(-366);
  const lastCompletedDate =
    record.lastCompletedDate && DATE_KEY_REGEX.test(record.lastCompletedDate)
      ? record.lastCompletedDate
      : cleanHistory.length > 0
      ? cleanHistory[cleanHistory.length - 1]
      : '';
  const totalCompletions = Math.max(
    cleanHistory.length,
    Math.min(100000, Math.round(Number(record.totalCompletions) || 0))
  );
  const lastCelebratedMilestone = Math.max(
    0,
    Math.min(10000, Math.round(Number(record.lastCelebratedMilestone) || 0))
  );

  return {
    habitId,
    payload: {
      habitId,
      ownerId: uid,
      currentStreak,
      bestStreak,
      totalCompletions,
      lastCompletedDate,
      completionHistory: cleanHistory,
      lastCelebratedMilestone,
      updatedAt: serverTimestamp(),
    },
  };
}

export async function ensureUserProfile(user: User): Promise<RemoteUserProfile> {
  const path = `users/${user.uid}/private/profile`;
  const ref = doc(db, 'users', user.uid, 'private', 'profile');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as RemoteUserProfile;
      return data;
    }

    const fallbackName = (user.displayName || user.email?.split('@')[0] || 'User').trim().slice(0, 100);
    const initial: RemoteUserProfile = {
      uid: user.uid,
      email: (user.email || '').slice(0, 254),
      displayName: fallbackName || 'User',
      theme: DEFAULT_PREFERENCES.theme,
      notificationsEnabled: false,
      dailySummaryTime: DEFAULT_PREFERENCES.dailySummaryTime,
      primaryGoal: DEFAULT_PREFERENCES.primaryGoal.slice(0, 300),
      wakeTime: DEFAULT_PREFERENCES.wakeTime,
      sleepTime: DEFAULT_PREFERENCES.sleepTime,
      migratedFromLocal: false,
    };

    await setDoc(ref, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileDoc(
  uid: string,
  patch: Partial<Omit<RemoteUserProfile, 'uid'>>
): Promise<void> {
  const path = `users/${uid}/private/profile`;
  const ref = doc(db, 'users', uid, 'private', 'profile');
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (patch.email !== undefined) clean.email = patch.email.slice(0, 254);
  if (patch.displayName !== undefined) clean.displayName = (patch.displayName.trim() || 'User').slice(0, 100);
  if (patch.theme !== undefined) clean.theme = patch.theme;
  if (patch.notificationsEnabled !== undefined) clean.notificationsEnabled = Boolean(patch.notificationsEnabled);
  if (patch.dailySummaryTime !== undefined) clean.dailySummaryTime = safeTime(patch.dailySummaryTime, '20:00');
  if (patch.primaryGoal !== undefined) clean.primaryGoal = patch.primaryGoal.trim().slice(0, 300);
  if (patch.wakeTime !== undefined) clean.wakeTime = safeTime(patch.wakeTime, '07:00');
  if (patch.sleepTime !== undefined) clean.sleepTime = safeTime(patch.sleepTime, '23:00');
  if (patch.migratedFromLocal !== undefined) clean.migratedFromLocal = Boolean(patch.migratedFromLocal);

  try {
    await updateDoc(ref, clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createHabitDoc(uid: string, habit: Habit): Promise<void> {
  const { id, payload } = sanitizeHabitForWrite(uid, habit);
  const path = `users/${uid}/habits/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'habits', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHabitDoc(uid: string, habit: Habit): Promise<void> {
  const { id, payload } = sanitizeHabitForWrite(uid, habit);
  const path = `users/${uid}/habits/${id}`;
  // Exclude immutable fields on update
  const { id: _id, ownerId: _ownerId, createdAt: _createdAt, ...updatePayload } = payload;
  try {
    await updateDoc(doc(db, 'users', uid, 'habits', id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHabitDoc(uid: string, habitId: string): Promise<void> {
  const path = `users/${uid}/habits/${habitId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'habits', habitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createRoutineDoc(uid: string, item: RoutineItem): Promise<void> {
  const { id, payload } = sanitizeRoutineForWrite(uid, item);
  const path = `users/${uid}/routines/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'routines', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRoutineDoc(uid: string, item: RoutineItem): Promise<void> {
  const { id, payload } = sanitizeRoutineForWrite(uid, item);
  const path = `users/${uid}/routines/${id}`;
  const { id: _id, ownerId: _ownerId, ...updatePayload } = payload;
  try {
    await updateDoc(doc(db, 'users', uid, 'routines', id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoutineDoc(uid: string, routineId: string): Promise<void> {
  const path = `users/${uid}/routines/${routineId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'routines', routineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCompletionLogDoc(
  uid: string,
  dateKey: string,
  habitIds: string[],
  routineIds: string[]
): Promise<void> {
  if (!DATE_KEY_REGEX.test(dateKey)) return;
  const path = `users/${uid}/completionLogs/${dateKey}`;
  const ref = doc(db, 'users', uid, 'completionLogs', dateKey);
  const cleanHabitIds = Array.from(new Set(habitIds)).slice(0, 100);
  const cleanRoutineIds = Array.from(new Set(routineIds)).slice(0, 100);

  try {
    if (cleanHabitIds.length === 0 && cleanRoutineIds.length === 0) {
      await deleteDoc(ref);
      return;
    }
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        habitIds: cleanHabitIds,
        routineIds: cleanRoutineIds,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dateKey,
        habitIds: cleanHabitIds,
        routineIds: cleanRoutineIds,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertHabitStreakDoc(uid: string, record: HabitStreakRecord): Promise<void> {
  const { habitId, payload } = sanitizeStreakForWrite(uid, record);
  const path = `users/${uid}/streaks/${habitId}`;
  const ref = doc(db, 'users', uid, 'streaks', habitId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const { habitId: _h, ownerId: _o, ...updatePayload } = payload;
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteHabitStreakDoc(uid: string, habitId: string): Promise<void> {
  const safeHabitId = safeId(habitId, 'habit');
  const path = `users/${uid}/streaks/${safeHabitId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'streaks', safeHabitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchImportUserData(
  uid: string,
  habits: Habit[],
  routines: RoutineItem[],
  completions: CompletionMap,
  routineCompletions: RoutineCompletionMap,
  streaks: HabitStreakRecord[] = []
): Promise<void> {
  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  for (const h of habits) {
    const { id, payload } = sanitizeHabitForWrite(uid, h);
    ops.push({ ref: doc(db, 'users', uid, 'habits', id), data: payload });
  }

  for (const r of routines) {
    const { id, payload } = sanitizeRoutineForWrite(uid, r);
    ops.push({ ref: doc(db, 'users', uid, 'routines', id), data: payload });
  }

  const allDates = new Set([
    ...Object.keys(completions),
    ...Object.keys(routineCompletions),
  ]);

  for (const dateKey of allDates) {
    if (!DATE_KEY_REGEX.test(dateKey)) continue;
    const hIds = Array.from(new Set(completions[dateKey] ?? [])).slice(0, 100);
    const rIds = Array.from(new Set(routineCompletions[dateKey] ?? [])).slice(0, 100);
    if (hIds.length === 0 && rIds.length === 0) continue;

    ops.push({
      ref: doc(db, 'users', uid, 'completionLogs', dateKey),
      data: {
        ownerId: uid,
        dateKey,
        habitIds: hIds,
        routineIds: rIds,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const s of streaks) {
    const { habitId, payload } = sanitizeStreakForWrite(uid, s);
    ops.push({ ref: doc(db, 'users', uid, 'streaks', habitId), data: payload });
  }

  // Commit in safe chunks of 400 operations
  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function batchDeleteUserDocs(
  uid: string,
  habitIds: string[],
  routineIds: string[],
  dateKeys: string[],
  streakHabitIds: string[] = []
): Promise<void> {
  const refs = [
    ...habitIds.map((id) => doc(db, 'users', uid, 'habits', id)),
    ...routineIds.map((id) => doc(db, 'users', uid, 'routines', id)),
    ...dateKeys.filter((k) => DATE_KEY_REGEX.test(k)).map((k) => doc(db, 'users', uid, 'completionLogs', k)),
    ...streakHabitIds.map((id) => doc(db, 'users', uid, 'streaks', id)),
  ];

  try {
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export interface SubscriptionCallbacks {
  onProfile: (profile: RemoteUserProfile) => void;
  onHabits: (habits: Habit[]) => void;
  onRoutines: (routines: RoutineItem[]) => void;
  onLogs: (completions: CompletionMap, routineCompletions: RoutineCompletionMap) => void;
  onStreaks?: (streaks: Record<string, HabitStreakRecord>) => void;
  onError: (err: unknown) => void;
}

export function subscribeUserData(uid: string, cb: SubscriptionCallbacks): () => void {
  const unsubs: Unsubscribe[] = [];

  const profilePath = `users/${uid}/private/profile`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'private', 'profile'),
      (snap) => {
        if (snap.exists()) {
          cb.onProfile(snap.data() as RemoteUserProfile);
        }
      },
      (error) => {
        cb.onError(error);
        try {
          handleFirestoreError(error, OperationType.GET, profilePath);
        } catch {
          // logged above
        }
      }
    )
  );

  const habitsPath = `users/${uid}/habits`;
  const habitsQuery = query(
    collection(db, 'users', uid, 'habits'),
    where('ownerId', '==', uid),
    limit(150)
  );
  unsubs.push(
    onSnapshot(
      habitsQuery,
      (snap) => {
        const items: Habit[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            description: String(data.description ?? ''),
            goal: String(data.goal ?? ''),
            category: data.category,
            frequency: data.frequency,
            targetDaysPerWeek: data.targetDaysPerWeek,
            customDays: Array.isArray(data.customDays) ? data.customDays : undefined,
            targetDurationMinutes: Number(data.targetDurationMinutes) || 15,
            reminderEnabled: Boolean(data.reminderEnabled),
            reminderTime: String(data.reminderTime ?? '08:00'),
            color: String(data.color ?? '#4F46E5'),
            createdAt: String(data.createdAt ?? safeDateKey(undefined)),
            isSample: Boolean(data.isSample),
          };
        });
        cb.onHabits(items);
      },
      (error) => {
        cb.onError(error);
        try {
          handleFirestoreError(error, OperationType.LIST, habitsPath);
        } catch {
          // logged above
        }
      }
    )
  );

  const routinesPath = `users/${uid}/routines`;
  const routinesQuery = query(
    collection(db, 'users', uid, 'routines'),
    where('ownerId', '==', uid),
    limit(150)
  );
  unsubs.push(
    onSnapshot(
      routinesQuery,
      (snap) => {
        const items: RoutineItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            period: data.period,
            time: String(data.time ?? '08:00'),
            durationMinutes: Number(data.durationMinutes) || 15,
            notes: data.notes ? String(data.notes) : undefined,
            linkedHabitId: data.linkedHabitId ? String(data.linkedHabitId) : undefined,
            isSample: Boolean(data.isSample),
          };
        });
        cb.onRoutines(items);
      },
      (error) => {
        cb.onError(error);
        try {
          handleFirestoreError(error, OperationType.LIST, routinesPath);
        } catch {
          // logged above
        }
      }
    )
  );

  const logsPath = `users/${uid}/completionLogs`;
  const logsQuery = query(
    collection(db, 'users', uid, 'completionLogs'),
    where('ownerId', '==', uid),
    limit(400)
  );
  unsubs.push(
    onSnapshot(
      logsQuery,
      (snap) => {
        const completions: CompletionMap = {};
        const routineCompletions: RoutineCompletionMap = {};
        for (const d of snap.docs) {
          const data = d.data();
          const key = d.id;
          if (Array.isArray(data.habitIds) && data.habitIds.length > 0) {
            completions[key] = data.habitIds.map(String);
          }
          if (Array.isArray(data.routineIds) && data.routineIds.length > 0) {
            routineCompletions[key] = data.routineIds.map(String);
          }
        }
        cb.onLogs(completions, routineCompletions);
      },
      (error) => {
        cb.onError(error);
        try {
          handleFirestoreError(error, OperationType.LIST, logsPath);
        } catch {
          // logged above
        }
      }
    )
  );

  if (cb.onStreaks) {
    const streaksCallback = cb.onStreaks;
    const streaksPath = `users/${uid}/streaks`;
    const streaksQuery = query(
      collection(db, 'users', uid, 'streaks'),
      where('ownerId', '==', uid),
      limit(150)
    );
    unsubs.push(
      onSnapshot(
        streaksQuery,
        (snap) => {
          const map: Record<string, HabitStreakRecord> = {};
          for (const d of snap.docs) {
            const data = d.data();
            const history = Array.isArray(data.completionHistory)
              ? data.completionHistory.filter(
                  (x): x is string => typeof x === 'string' && DATE_KEY_REGEX.test(x)
                )
              : [];
            map[d.id] = {
              habitId: String(data.habitId ?? d.id),
              ownerId: String(data.ownerId ?? uid),
              currentStreak: Math.max(0, Number(data.currentStreak) || 0),
              bestStreak: Math.max(0, Number(data.bestStreak) || 0),
              totalCompletions: Math.max(0, Number(data.totalCompletions) || 0),
              lastCompletedDate:
                typeof data.lastCompletedDate === 'string' ? data.lastCompletedDate : '',
              completionHistory: history,
              lastCelebratedMilestone: Math.max(0, Number(data.lastCelebratedMilestone) || 0),
            };
          }
          streaksCallback(map);
        },
        (error) => {
          cb.onError(error);
          try {
            handleFirestoreError(error, OperationType.LIST, streaksPath);
          } catch {
            // logged above
          }
        }
      )
    );
  }

  return () => {
    for (const u of unsubs) u();
  };
}

// ------------------------------------------------------------------
// Per-UID Local AI / Reminder Cache + Legacy Migration Helpers
// ------------------------------------------------------------------

interface UserLocalCache {
  chatHistory: ChatMessage[];
  lastInsights: AIInsights | null;
  lastRoutinePlan: GeneratedRoutinePlan | null;
  notifiedLog: Record<string, string>;
}

export function loadUserLocalCache(uid: string): UserLocalCache {
  try {
    const raw = window.localStorage.getItem(`cadence_cache_${uid}`);
    if (!raw) return { chatHistory: [], lastInsights: null, lastRoutinePlan: null, notifiedLog: {} };
    const parsed = JSON.parse(raw) as Partial<UserLocalCache>;
    return {
      chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory : [],
      lastInsights: parsed.lastInsights ?? null,
      lastRoutinePlan: parsed.lastRoutinePlan ?? null,
      notifiedLog: parsed.notifiedLog && typeof parsed.notifiedLog === 'object' ? parsed.notifiedLog : {},
    };
  } catch {
    return { chatHistory: [], lastInsights: null, lastRoutinePlan: null, notifiedLog: {} };
  }
}

export function saveUserLocalCache(uid: string, cache: UserLocalCache): void {
  try {
    window.localStorage.setItem(`cadence_cache_${uid}`, JSON.stringify(cache));
  } catch {
    // ignore quota issues
  }
}

export function clearUserLocalCache(uid: string): void {
  try {
    window.localStorage.removeItem(`cadence_cache_${uid}`);
  } catch {
    // ignore
  }
}

export function readLegacyLocalData(): AppState | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const habits = Array.isArray(parsed.habits) ? parsed.habits : [];
    const routines = Array.isArray(parsed.routines) ? parsed.routines : [];
    if (habits.length === 0 && routines.length === 0) return null;
    return {
      habits,
      completions: parsed.completions && typeof parsed.completions === 'object' ? parsed.completions : {},
      routines,
      routineCompletions:
        parsed.routineCompletions && typeof parsed.routineCompletions === 'object'
          ? parsed.routineCompletions
          : {},
      preferences: { ...DEFAULT_PREFERENCES, ...(parsed.preferences ?? {}) },
      chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory : [],
      lastInsights: parsed.lastInsights ?? null,
      lastRoutinePlan: parsed.lastRoutinePlan ?? null,
    };
  } catch {
    return null;
  }
}

export function clearLegacyLocalData(): void {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function profileToPreferences(profile: RemoteUserProfile, notifiedLog: Record<string, string>): UserPreferences {
  return {
    userName: profile.displayName,
    theme: profile.theme,
    notificationsEnabled: profile.notificationsEnabled,
    dailySummaryTime: profile.dailySummaryTime,
    primaryGoal: profile.primaryGoal,
    wakeTime: profile.wakeTime,
    sleepTime: profile.sleepTime,
    notifiedLog,
  };
}
