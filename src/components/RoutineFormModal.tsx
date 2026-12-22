import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Habit, RoutineItem, RoutinePeriod } from '../types';

interface RoutineFormModalProps {
  open: boolean;
  initialItem?: RoutineItem | null;
  defaultPeriod?: RoutinePeriod;
  habits: Habit[];
  onSave: (data: Omit<RoutineItem, 'id'>, editingId?: string) => void;
  onClose: () => void;
}

export const RoutineFormModal: React.FC<RoutineFormModalProps> = ({
  open,
  initialItem,
  defaultPeriod = 'morning',
  habits,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState<RoutinePeriod>(defaultPeriod);
  const [time, setTime] = useState('07:30');
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [notes, setNotes] = useState('');
  const [linkedHabitId, setLinkedHabitId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (initialItem) {
      setTitle(initialItem.title);
      setPeriod(initialItem.period);
      setTime(initialItem.time);
      setDurationMinutes(initialItem.durationMinutes);
      setNotes(initialItem.notes ?? '');
      setLinkedHabitId(initialItem.linkedHabitId ?? '');
    } else {
      setTitle('');
      setPeriod(defaultPeriod);
      setTime(defaultPeriod === 'morning' ? '07:30' : defaultPeriod === 'afternoon' ? '13:30' : '21:00');
      setDurationMinutes(20);
      setNotes('');
      setLinkedHabitId('');
    }
    setErrors({});
  }, [open, initialItem, defaultPeriod]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!title.trim()) nextErrors.title = 'Please enter an activity title.';
    if (!/^\d{2}:\d{2}$/.test(time)) nextErrors.time = 'Choose a valid time.';
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 360) {
      nextErrors.duration = 'Duration must be between 1 and 360 minutes.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave(
      {
        title: title.trim(),
        period,
        time,
        durationMinutes: Math.round(durationMinutes),
        notes: notes.trim() || undefined,
        linkedHabitId: linkedHabitId || undefined,
        isSample: initialItem?.isSample ?? false,
      },
      initialItem?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="routine-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-700 shadow-2xl animate-view-enter">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 id="routine-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {initialItem ? 'Edit Routine Activity' : 'Add Routine Activity'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          <div>
            <label htmlFor="routine-title" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Activity title <span className="text-rose-500">*</span>
            </label>
            <input
              id="routine-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((p) => ({ ...p, title: '' }));
              }}
              placeholder="e.g., Morning walk & stretch"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 outline-none"
            />
            {errors.title && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.title}</p>}
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">Time of day</span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1120]">
              {(['morning', 'afternoon', 'evening'] as RoutinePeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`py-2 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    period === p
                      ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="routine-time" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Start time
              </label>
              <input
                id="routine-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              />
              {errors.time && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.time}</p>}
            </div>

            <div>
              <label htmlFor="routine-duration" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Duration (min)
              </label>
              <input
                id="routine-duration"
                type="number"
                min={1}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              />
              {errors.duration && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.duration}</p>}
            </div>
          </div>

          {habits.length > 0 && (
            <div>
              <label htmlFor="routine-linked" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Link to habit (optional)
              </label>
              <select
                id="routine-linked"
                value={linkedHabitId}
                onChange={(e) => setLinkedHabitId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 outline-none"
              >
                <option value="">None</option>
                {habits.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="routine-notes" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Notes (optional)
            </label>
            <textarea
              id="routine-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Helpful reminder or preparation tip"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 resize-none outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white cursor-pointer"
            >
              {initialItem ? 'Save Activity' : 'Add Activity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
