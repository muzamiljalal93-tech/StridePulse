import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { WorkoutCategory, WorkoutIntensity } from '../types';

interface LogWorkoutModalProps {
  open: boolean;
  defaultDate: string;
  initialTitle?: string;
  initialCategory?: WorkoutCategory;
  initialDuration?: number;
  initialIntensity?: WorkoutIntensity;
  onClose: () => void;
  onSubmit: (payload: {
    date: string;
    title: string;
    category: WorkoutCategory;
    durationMin: number;
    calories: number;
    avgHr: number;
    maxHr: number;
    intensity: WorkoutIntensity;
    notes: string;
    shareToFeed: boolean;
  }) => Promise<void>;
}

const CATEGORIES: WorkoutCategory[] = ['Running', 'Strength', 'Cycling', 'HIIT', 'Mobility', 'Swimming'];
const INTENSITIES: WorkoutIntensity[] = ['Low', 'Moderate', 'High'];

export const LogWorkoutModal: React.FC<LogWorkoutModalProps> = ({
  open,
  defaultDate,
  initialTitle = '',
  initialCategory = 'Running',
  initialDuration = 35,
  initialIntensity = 'Moderate',
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState(initialTitle || 'Morning Endurance Session');
  const [category, setCategory] = useState<WorkoutCategory>(initialCategory);
  const [date, setDate] = useState(defaultDate);
  const [durationMin, setDurationMin] = useState(initialDuration);
  const [intensity, setIntensity] = useState<WorkoutIntensity>(initialIntensity);
  const [calories, setCalories] = useState(Math.round(initialDuration * 8.5));
  const [avgHr, setAvgHr] = useState(138);
  const [maxHr, setMaxHr] = useState(164);
  const [notes, setNotes] = useState('');
  const [shareToFeed, setShareToFeed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        date,
        title,
        category,
        durationMin,
        calories,
        avgHr,
        maxHr: Math.max(avgHr, maxHr),
        intensity,
        notes,
        shareToFeed,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Log Workout
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="w-title" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Session title
            </label>
            <input
              id="w-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="w-cat" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Activity
              </label>
              <select
                id="w-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as WorkoutCategory)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="w-date" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Date
              </label>
              <input
                id="w-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">Intensity</span>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {INTENSITIES.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setIntensity(lvl)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    intensity === lvl
                      ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="w-dur" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Minutes
              </label>
              <input
                id="w-dur"
                type="number"
                min={5}
                max={360}
                value={durationMin}
                onChange={(e) => {
                  const v = Number(e.target.value) || 0;
                  setDurationMin(v);
                  setCalories(Math.round(v * 8.5));
                }}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="w-cal" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Calories
              </label>
              <input
                id="w-cal"
                type="number"
                min={20}
                max={4000}
                value={calories}
                onChange={(e) => setCalories(Number(e.target.value) || 0)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="w-avghr" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Avg BPM
              </label>
              <input
                id="w-avghr"
                type="number"
                min={60}
                max={210}
                value={avgHr}
                onChange={(e) => setAvgHr(Number(e.target.value) || 0)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="w-maxhr" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Peak BPM
              </label>
              <input
                id="w-maxhr"
                type="number"
                min={60}
                max={225}
                value={maxHr}
                onChange={(e) => setMaxHr(Number(e.target.value) || 0)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="w-notes" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Notes (optional)
            </label>
            <textarea
              id="w-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Splits, energy level, or recovery notes"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={shareToFeed}
              onChange={(e) => setShareToFeed(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            <span>Share this milestone to the friends community feed</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-xl bg-sky-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
          >
            {submitting ? 'Saving Workout...' : 'Save Workout'}
          </button>
        </form>
      </div>
    </div>
  );
};
