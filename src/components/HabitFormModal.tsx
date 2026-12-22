import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Habit, HabitCategory, HabitFrequency } from '../types';
import { DAY_LABELS, getTodayKey } from '../utils/dates';
import { CATEGORY_COLORS } from '../utils/stats';

const CATEGORIES: HabitCategory[] = [
  'Health',
  'Fitness',
  'Learning',
  'Productivity',
  'Mindfulness',
  'Sleep',
  'Personal',
];

interface HabitFormModalProps {
  open: boolean;
  initialHabit?: Habit | null;
  onSave: (habitData: Omit<Habit, 'id' | 'createdAt'>, editingId?: string) => void;
  onClose: () => void;
}

export const HabitFormModal: React.FC<HabitFormModalProps> = ({
  open,
  initialHabit,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('');
  const [category, setCategory] = useState<HabitCategory>('Health');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(4);
  const [customDays, setCustomDays] = useState<number[]>([1, 3, 5]);
  const [targetDurationMinutes, setTargetDurationMinutes] = useState(20);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('08:00');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (initialHabit) {
      setName(initialHabit.name);
      setDescription(initialHabit.description);
      setGoal(initialHabit.goal);
      setCategory(initialHabit.category);
      setFrequency(initialHabit.frequency);
      setTargetDaysPerWeek(initialHabit.targetDaysPerWeek ?? 4);
      setCustomDays(initialHabit.customDays ?? [1, 3, 5]);
      setTargetDurationMinutes(initialHabit.targetDurationMinutes);
      setReminderEnabled(initialHabit.reminderEnabled);
      setReminderTime(initialHabit.reminderTime || '08:00');
    } else {
      setName('');
      setDescription('');
      setGoal('');
      setCategory('Health');
      setFrequency('daily');
      setTargetDaysPerWeek(4);
      setCustomDays([1, 3, 5]);
      setTargetDurationMinutes(20);
      setReminderEnabled(false);
      setReminderTime('08:00');
    }
    setErrors({});
  }, [open, initialHabit]);

  if (!open) return null;

  const toggleCustomDay = (day: number) => {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!name.trim()) {
      nextErrors.name = 'Please enter a habit name.';
    } else if (name.trim().length > 60) {
      nextErrors.name = 'Habit name must be 60 characters or fewer.';
    }

    if (!Number.isFinite(targetDurationMinutes) || targetDurationMinutes < 1 || targetDurationMinutes > 480) {
      nextErrors.duration = 'Enter a target duration between 1 and 480 minutes.';
    }

    if (frequency === 'weekly' && (targetDaysPerWeek < 1 || targetDaysPerWeek > 7)) {
      nextErrors.targetDaysPerWeek = 'Choose between 1 and 7 days per week.';
    }

    if (frequency === 'custom' && customDays.length === 0) {
      nextErrors.customDays = 'Select at least one day of the week.';
    }

    if (reminderEnabled && !/^\d{2}:\d{2}$/.test(reminderTime)) {
      nextErrors.reminderTime = 'Select a valid reminder time.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave(
      {
        name: name.trim(),
        description: description.trim(),
        goal: goal.trim(),
        category,
        frequency,
        targetDaysPerWeek: frequency === 'weekly' ? targetDaysPerWeek : undefined,
        customDays: frequency === 'custom' ? customDays : undefined,
        targetDurationMinutes: Math.round(targetDurationMinutes),
        reminderEnabled,
        reminderTime,
        color: CATEGORY_COLORS[category],
        isSample: initialHabit?.isSample ?? false,
      },
      initialHabit?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-700 shadow-2xl animate-view-enter">
        <div className="sticky top-0 flex items-center justify-between px-6 py-4 bg-white dark:bg-[#131C31] border-b border-slate-100 dark:border-slate-800 z-10">
          <div>
            <h2 id="habit-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {initialHabit ? 'Edit Habit' : 'Create New Habit'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Started on {initialHabit ? initialHabit.createdAt : getTodayKey()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5" noValidate>
          <div>
            <label htmlFor="habit-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Habit name <span className="text-rose-500">*</span>
            </label>
            <input
              id="habit-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((p) => ({ ...p, name: '' }));
              }}
              placeholder="e.g., Morning Exercise, Read Books, Study Programming"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 outline-none"
            />
            {errors.name && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="habit-category" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Category
              </label>
              <select
                id="habit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as HabitCategory)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="habit-duration" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Target duration (minutes) <span className="text-rose-500">*</span>
              </label>
              <input
                id="habit-duration"
                type="number"
                min={1}
                max={480}
                value={targetDurationMinutes}
                onChange={(e) => {
                  setTargetDurationMinutes(Number(e.target.value));
                  if (errors.duration) setErrors((p) => ({ ...p, duration: '' }));
                }}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums outline-none"
              />
              {errors.duration && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.duration}</p>}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Frequency</span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1120]">
              {(['daily', 'weekly', 'custom'] as HabitFrequency[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFrequency(f)}
                  className={`py-2 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    frequency === f
                      ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {frequency === 'weekly' && (
              <div className="mt-3">
                <label htmlFor="weekly-target" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Target days per week (1–7)
                </label>
                <input
                  id="weekly-target"
                  type="number"
                  min={1}
                  max={7}
                  value={targetDaysPerWeek}
                  onChange={(e) => setTargetDaysPerWeek(Number(e.target.value))}
                  className="w-28 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                />
                {errors.targetDaysPerWeek && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.targetDaysPerWeek}</p>
                )}
              </div>
            )}

            {frequency === 'custom' && (
              <div className="mt-3">
                <span className="block text-xs text-slate-600 dark:text-slate-400 mb-2">Choose active days</span>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_LABELS.map((label, idx) => {
                    const selected = customDays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          toggleCustomDay(idx);
                          if (errors.customDays) setErrors((p) => ({ ...p, customDays: '' }));
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-indigo-600 border-indigo-600 text-white dark:bg-indigo-500 dark:border-indigo-500'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                {errors.customDays && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.customDays}</p>
                )}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="habit-description" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Description
            </label>
            <textarea
              id="habit-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does completing this habit look like?"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none outline-none"
            />
          </div>

          <div>
            <label htmlFor="habit-goal" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Personal goal
            </label>
            <input
              id="habit-goal"
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Run a 5K comfortably, Finish 12 books this year"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
              />
              <span className="text-sm text-slate-700 dark:text-slate-200">Daily reminder</span>
            </label>

            {reminderEnabled && (
              <div className="flex items-center gap-2">
                <label htmlFor="habit-reminder-time" className="text-xs text-slate-500 dark:text-slate-400">
                  Time
                </label>
                <input
                  id="habit-reminder-time"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                />
              </div>
            )}
          </div>
          {errors.reminderTime && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{errors.reminderTime}</p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {initialHabit ? 'Save Changes' : 'Add Habit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
