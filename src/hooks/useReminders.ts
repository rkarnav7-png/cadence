import { useEffect, useRef } from 'react';
import type { CompletionMap, Habit, ToastNotice, UserPreferences } from '../types';
import { getCurrentTimeHHMM, getTodayKey } from '../utils/dates';
import { getDaySummary, isHabitCompletedOnDate, isHabitScheduledOnDate } from '../utils/stats';

export type NotificationStatus = 'unsupported' | 'default' | 'granted' | 'denied';

export function getNotificationPermissionStatus(): NotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as NotificationStatus;
}

export function sendBrowserOrToastNotification(
  title: string,
  body: string,
  onToast: (notice: Omit<ToastNotice, 'id'>) => void
) {
  const status = getNotificationPermissionStatus();
  if (status === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // Fallback to in-app notice if blocked in sandboxed iframe
    }
  }
  onToast({ title, message: body, tone: 'info' });
}

interface UseRemindersArgs {
  habits: Habit[];
  completions: CompletionMap;
  preferences: UserPreferences;
  onMarkNotified: (logKey: string) => void;
  onToast: (notice: Omit<ToastNotice, 'id'>) => void;
}

export function useReminders({
  habits,
  completions,
  preferences,
  onMarkNotified,
  onToast,
}: UseRemindersArgs) {
  const latestRef = useRef({ habits, completions, preferences, onMarkNotified, onToast });
  latestRef.current = { habits, completions, preferences, onMarkNotified, onToast };

  useEffect(() => {
    const checkReminders = () => {
      const { habits: currentHabits, completions: currentCompletions, preferences: prefs, onMarkNotified: mark, onToast: toast } =
        latestRef.current;

      if (!prefs.notificationsEnabled) return;

      const todayKey = getTodayKey();
      const nowHHMM = getCurrentTimeHHMM();

      // Per-habit scheduled reminders
      for (const habit of currentHabits) {
        if (!habit.reminderEnabled || !habit.reminderTime) continue;
        if (!isHabitScheduledOnDate(habit, todayKey)) continue;
        if (isHabitCompletedOnDate(currentCompletions, habit.id, todayKey)) continue;

        const logKey = `${todayKey}:habit:${habit.id}:${habit.reminderTime}`;
        if (prefs.notifiedLog[logKey]) continue;

        if (nowHHMM === habit.reminderTime) {
          sendBrowserOrToastNotification(
            `Time for ${habit.name}`,
            `Target: ${habit.targetDurationMinutes} min · ${habit.category}`,
            toast
          );
          mark(logKey);
        }
      }

      // Daily incomplete-habit summary reminder
      if (prefs.dailySummaryTime && nowHHMM === prefs.dailySummaryTime) {
        const summaryLogKey = `${todayKey}:summary:${prefs.dailySummaryTime}`;
        if (!prefs.notifiedLog[summaryLogKey]) {
          const summary = getDaySummary(currentHabits, currentCompletions, todayKey);
          if (summary.pending > 0) {
            sendBrowserOrToastNotification(
              'Daily habit check-in',
              `You still have ${summary.pending} pending habit${summary.pending === 1 ? '' : 's'} left today.`,
              toast
            );
            mark(summaryLogKey);
          }
        }
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, []);
}
