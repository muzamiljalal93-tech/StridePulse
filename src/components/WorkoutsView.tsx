import React, { useState } from 'react';
import { CheckCircle2, Dumbbell, Play, RefreshCw, Zap } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Recommendation, UserProfile, WorkoutCategory, WorkoutIntensity } from '../types';

interface WorkoutsViewProps {
  user: UserProfile;
  recommendations: Recommendation[];
  onRefreshDashboard: () => Promise<void>;
  onStartTemplate: (tpl: {
    title: string;
    category: WorkoutCategory;
    durationMin: number;
    intensity: WorkoutIntensity;
  }) => void;
}

const TRAINING_TRACKS: Array<{
  title: string;
  category: WorkoutCategory;
  durationMin: number;
  intensity: WorkoutIntensity;
  levelLabel: string;
  description: string;
  image: string;
}> = [
  {
    title: 'Posterior Chain & Kettlebell Power',
    category: 'Strength',
    durationMin: 40,
    intensity: 'Moderate',
    levelLabel: 'All Levels · Strength',
    description: 'Goblet squats, kettlebell swings, and core anti-rotation holds to support running economy.',
    image: './src/assets/images/workout_strength_card_1795933473097.jpg',
  },
  {
    title: 'Zone 2 Aerobic Endurance Ride',
    category: 'Cycling',
    durationMin: 45,
    intensity: 'Moderate',
    levelLabel: 'Beginner–Athletic · Cardio',
    description: 'Sustained 85–92 rpm cadence targeting steady mitochondrial conditioning without joint impact.',
    image: './src/assets/images/workout_cardio_card_1795933473214.jpg',
  },
  {
    title: 'Thoracic & Hip Mobility Reset',
    category: 'Mobility',
    durationMin: 25,
    intensity: 'Low',
    levelLabel: 'Recovery · Accessible',
    description: 'Gentle joint range-of-motion flow and parasympathetic breathing to lift tomorrow’s HRV.',
    image: './src/assets/images/workout_mobility_card_1795933473114.jpg',
  },
];

export const WorkoutsView: React.FC<WorkoutsViewProps> = ({
  user,
  recommendations,
  onRefreshDashboard,
  onStartTemplate,
}) => {
  const [focus, setFocus] = useState('Balanced Performance');
  const [availableMinutes, setAvailableMinutes] = useState(40);
  const [generating, setGenerating] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleGenerate = async () => {
    setError('');
    setGenerating(true);
    try {
      await apiRequest('/api/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({ focus, availableMinutes }),
      });
      await onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate recommendations.');
    } finally {
      setGenerating(false);
    }
  };

  const handleComplete = async (recId: string) => {
    setCompletingId(recId);
    try {
      await apiRequest(`/api/recommendations/${recId}/complete`, { method: 'PATCH' });
      await onRefreshDashboard();
    } finally {
      setCompletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Personalized Generator Header */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
              Adapted to your {user.fitnessLevel} fitness level and last 7 days of training load
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              Personalized Workout Recommendations
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              Generate tailored sessions calibrated to your recent heart rate recovery, sleep duration, and weekly category balance.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="rec-focus" className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Training focus
              </label>
              <select
                id="rec-focus"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                className="mt-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="Balanced Performance">Balanced Performance</option>
                <option value="Cardio Endurance">Cardio Endurance</option>
                <option value="Strength & Core">Strength &amp; Core</option>
                <option value="Active Recovery & Mobility">Active Recovery &amp; Mobility</option>
              </select>
            </div>
            <div>
              <label htmlFor="rec-mins" className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Time budget
              </label>
              <select
                id="rec-mins"
                value={availableMinutes}
                onChange={(e) => setAvailableMinutes(Number(e.target.value))}
                className="mt-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value={20}>20 min</option>
                <option value={30}>30 min</option>
                <option value={40}>40 min</option>
                <option value={60}>60 min</option>
              </select>
            </div>
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
              <span>{generating ? 'Analyzing Metrics...' : 'Generate Plan'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {recommendations.map((rec) => (
            <article
              key={rec.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {rec.category} · {rec.duration_min} min · {rec.intensity} · {rec.target_hr_zone}
                </p>
                <h2 className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {rec.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {rec.rationale}
                </p>

                {rec.exercises.length > 0 && (
                  <ul className="mt-4 divide-y divide-slate-200/80 border-t border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
                    {rec.exercises.map((ex, idx) => (
                      <li key={idx} className="flex items-center justify-between py-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{ex.name}</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {ex.sets} · Rest {ex.rest}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-5 flex items-center gap-3">
                {rec.completed ? (
                  <span className="inline-flex min-h-[44px] items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Completed &amp; Logged</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={completingId === rec.id}
                    onClick={() => void handleComplete(rec.id)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                  >
                    <Zap className="h-4 w-4" />
                    <span>{completingId === rec.id ? 'Logging...' : 'Complete & Log Session'}</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Guided Training Library */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Guided Sessions by Discipline
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Accessible templates across strength, endurance, and recovery.
            </p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {TRAINING_TRACKS.map((track) => (
            <article
              key={track.title}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="relative h-44 bg-slate-200 dark:bg-slate-800">
                <img
                  src={track.image}
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {track.levelLabel} · {track.durationMin} min
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {track.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {track.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onStartTemplate({
                      title: track.title,
                      category: track.category,
                      durationMin: track.durationMin,
                      intensity: track.intensity,
                    })
                  }
                  className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Log This Session</span>
                </button>
              </div>
            </article>
          ))}
        </div>

        {recommendations.length === 0 && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <Dumbbell className="h-4 w-4 text-sky-500 shrink-0" />
            <span>Tap Generate Plan above to build new recommendations tailored to your logs.</span>
          </div>
        )}
      </section>
    </div>
  );
};
