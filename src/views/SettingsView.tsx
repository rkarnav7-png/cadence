import React, { useEffect, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  Bell,
  Download,
  Upload,
  Trash2,
  Database,
  RotateCcw,
  LogOut,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import type { AppState, ToastNotice, UserPreferences } from '../types';
import {
  getNotificationPermissionStatus,
  sendBrowserOrToastNotification,
  type NotificationStatus,
} from '../hooks/useReminders';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SettingsViewProps {
  state: AppState;
  userEmail: string;
  emailVerified: boolean;
  onResendVerification: () => Promise<void>;
  onLogout: () => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onLoadSampleData: () => void;
  onRemoveSampleData: () => void;
  onImportState: (incoming: AppState) => void;
  onResetAll: () => void;
  onToast: (notice: Omit<ToastNotice, 'id'>) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  userEmail,
  emailVerified,
  onResendVerification,
  onLogout,
  onUpdatePreferences,
  onLoadSampleData,
  onRemoveSampleData,
  onImportState,
  onResetAll,
  onToast,
}) => {
  const { preferences } = state;
  const [nameInput, setNameInput] = useState(preferences.userName);
  const [goalInput, setGoalInput] = useState(preferences.primaryGoal);
  const [nameError, setNameError] = useState('');

  useEffect(() => {
    setNameInput(preferences.userName);
    setGoalInput(preferences.primaryGoal);
  }, [preferences.userName, preferences.primaryGoal]);
  const [permStatus, setPermStatus] = useState<NotificationStatus>(() => getNotificationPermissionStatus());
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRemoveSamples, setConfirmRemoveSamples] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasSamples = state.habits.some((h) => h.isSample) || state.routines.some((r) => r.isSample);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setNameError('Please enter your display name.');
      return;
    }
    setNameError('');
    onUpdatePreferences({
      userName: nameInput.trim(),
      primaryGoal: goalInput.trim(),
    });
    onToast({ title: 'Profile updated', message: 'Your name and preferences have been saved.', tone: 'success' });
  };

  const handleEnableNotifications = async () => {
    const status = getNotificationPermissionStatus();
    if (status === 'unsupported') {
      onUpdatePreferences({ notificationsEnabled: true });
      onToast({
        title: 'In-app reminders enabled',
        message: 'Browser notifications are not supported here, so reminders will appear inside the app.',
        tone: 'info',
      });
      return;
    }

    if (status === 'granted') {
      onUpdatePreferences({ notificationsEnabled: true });
      setPermStatus('granted');
      onToast({ title: 'Reminders enabled', tone: 'success' });
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setPermStatus(result as NotificationStatus);
      if (result === 'granted') {
        onUpdatePreferences({ notificationsEnabled: true });
        onToast({ title: 'Browser notifications enabled', tone: 'success' });
      } else {
        onUpdatePreferences({ notificationsEnabled: false });
        onToast({
          title: 'Notification permission not granted',
          message: 'You can allow notifications in your browser site settings.',
          tone: 'warning',
        });
      }
    } catch {
      onUpdatePreferences({ notificationsEnabled: true });
      onToast({
        title: 'Using in-app reminders',
        message: 'Browser prompt unavailable in this preview frame.',
        tone: 'info',
      });
    }
  };

  const handleTestNotification = () => {
    sendBrowserOrToastNotification(
      'Habit Reminder Test',
      'Your Cadence reminders are working properly.',
      onToast
    );
  };

  const handleExportJson = () => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      app: 'Cadence — Personal Habit Tracking and Routine Improvement Assistant',
      version: 1,
      data: state,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast({ title: 'Backup exported', message: 'Your habit data downloaded as JSON.', tone: 'success' });
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const candidate = parsed?.data ?? parsed;
        if (!Array.isArray(candidate?.habits) || typeof candidate?.completions !== 'object') {
          throw new Error('Invalid backup structure');
        }
        onImportState({
          habits: candidate.habits,
          completions: candidate.completions,
          routines: Array.isArray(candidate.routines) ? candidate.routines : [],
          routineCompletions:
            candidate.routineCompletions && typeof candidate.routineCompletions === 'object'
              ? candidate.routineCompletions
              : {},
          streaks:
            candidate.streaks && typeof candidate.streaks === 'object'
              ? candidate.streaks
              : undefined,
          preferences: {
            ...preferences,
            ...(candidate.preferences ?? {}),
          },
          chatHistory: Array.isArray(candidate.chatHistory) ? candidate.chatHistory : [],
          lastInsights: candidate.lastInsights ?? null,
          lastRoutinePlan: candidate.lastRoutinePlan ?? null,
        });
        onToast({ title: 'Backup imported', message: 'Your saved data has been restored.', tone: 'success' });
      } catch {
        onToast({
          title: 'Import failed',
          message: 'Please select a valid Cadence JSON backup file.',
          tone: 'error',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const permissionLabel =
    permStatus === 'granted'
      ? 'Allowed'
      : permStatus === 'denied'
      ? 'Blocked in browser'
      : permStatus === 'unsupported'
      ? 'In-app fallback only'
      : 'Not requested yet';

  return (
    <div className="space-y-6 animate-view-enter max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage your account, theme, reminders, and synced cloud data.
        </p>
      </div>

      {/* Signed-in Account Profile Card */}
      <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <span className="w-12 h-12 rounded-full bg-indigo-600 dark:bg-indigo-500 text-white flex items-center justify-center text-lg font-bold shrink-0">
            {(preferences.userName.trim()[0] || userEmail.trim()[0] || 'U').toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {preferences.userName || 'User'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 truncate">{userEmail}</p>
            <p className="mt-1 text-xs inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              {emailVerified ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">Verified account</span>
                </>
              ) : (
                <>
                  <MailCheck className="w-3.5 h-3.5 text-orange-500" />
                  <span>Email not verified yet</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!emailVerified && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await onResendVerification();
                  onToast({
                    title: 'Verification email sent',
                    message: 'Check your inbox for a confirmation link.',
                    tone: 'success',
                  });
                } catch {
                  onToast({
                    title: 'Could not send email',
                    message: 'Please wait a minute and try again.',
                    tone: 'warning',
                  });
                }
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Verify Email
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log Out
          </button>
        </div>
      </section>

      {/* Profile & Preferences */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        noValidate
      >
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Profile &amp; Goals</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pref-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Display name
            </label>
            <input
              id="pref-name"
              type="text"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (nameError) setNameError('');
              }}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
            />
            {nameError && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{nameError}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pref-wake" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Wake time
              </label>
              <input
                id="pref-wake"
                type="time"
                value={preferences.wakeTime}
                onChange={(e) => onUpdatePreferences({ wakeTime: e.target.value })}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="pref-sleep" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Sleep time
              </label>
              <input
                id="pref-sleep"
                type="time"
                value={preferences.sleepTime}
                onChange={(e) => onUpdatePreferences({ sleepTime: e.target.value })}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="pref-goal" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
            Primary personal goal
          </label>
          <input
            id="pref-goal"
            type="text"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            placeholder="What are you working toward?"
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
          />
        </div>

        <div className="pt-1 flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white cursor-pointer"
          >
            Save Profile
          </button>
        </div>
      </form>

      {/* Appearance */}
      <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Appearance</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Choose between soft light gray and deep navy dark mode.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1120] self-start sm:self-center">
          <button
            type="button"
            onClick={() => onUpdatePreferences({ theme: 'light' })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              preferences.theme === 'light'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => onUpdatePreferences({ theme: 'dark' })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              preferences.theme === 'dark'
                ? 'bg-[#1E293B] text-slate-100 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </section>

      {/* Reminders & Browser Notifications */}
      <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Reminders &amp; Notifications
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Browser permission status: <strong className="text-slate-700 dark:text-slate-200">{permissionLabel}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2">
            {preferences.notificationsEnabled ? (
              <button
                type="button"
                onClick={() => onUpdatePreferences({ notificationsEnabled: false })}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Disable Reminders
              </button>
            ) : (
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 text-white cursor-pointer whitespace-nowrap"
              >
                Enable Notifications
              </button>
            )}
            <button
              type="button"
              onClick={handleTestNotification}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Send Test
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Daily summary for incomplete habits
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reminds you once per day if any scheduled habits are still pending.
            </p>
          </div>
          <input
            type="time"
            aria-label="Daily summary reminder time"
            value={preferences.dailySummaryTime}
            onChange={(e) => onUpdatePreferences({ dailySummaryTime: e.target.value })}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums self-start sm:self-auto"
          />
        </div>
      </section>

      {/* Data Management */}
      <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Data Management (Cloud Sync)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Your habits, completion records, routines, and preferences are stored privately in Firestore under your account.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Data (JSON)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Import Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={onLoadSampleData}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            Load Sample Data
          </button>

          {hasSamples && (
            <button
              type="button"
              onClick={() => setConfirmRemoveSamples(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-orange-200 dark:border-orange-500/40 text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-500/10 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Remove Sample Data
            </button>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-rose-700 dark:text-rose-400">Reset all application data</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Permanently deletes all habits, history, routines, and AI chat messages from LocalStorage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Trash2 className="w-4 h-4" />
            Reset Data
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmRemoveSamples}
        title="Remove sample data?"
        description="Every habit and routine item tagged as Sample will be deleted. All data you created yourself will stay safe."
        confirmLabel="Remove Samples"
        destructive
        onCancel={() => setConfirmRemoveSamples(false)}
        onConfirm={() => {
          onRemoveSampleData();
          setConfirmRemoveSamples(false);
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset all data?"
        description="This action permanently clears all habits, completion logs, routines, streaks, and saved preferences in LocalStorage. Consider exporting a JSON backup first."
        confirmLabel="Reset Everything"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          onResetAll();
          setConfirmReset(false);
        }}
      />
    </div>
  );
};
