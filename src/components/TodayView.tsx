import React from 'react';
import {
  Activity,
  Bluetooth,
  Droplets,
  Flame,
  Footprints,
  HeartPulse,
  Plus,
  Trash2,
  Watch,
} from 'lucide-react';
import type { DailyMetric, HeartRateSample, UserProfile, Workout } from '../types';
import { CircularProgressRing } from './Charts';

interface TodayViewProps {
  user: UserProfile;
  metrics: DailyMetric[];
  workouts: Workout[];
  hrSamples: HeartRateSample[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  liveBpm: number | null;
  bleConnected: boolean;
  onOpenLogModal: () => void;
  onOpenWearables: () => void;
  onAddWater: (date: string, ml: number) => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
}

function getLast7Days(): Array<{ date: string; dayShort: string; dayNum: string }> {
  const days: Array<{ date: string; dayShort: string; dayNum: string }> = [];
  const weekdayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'narrow' });
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    days.push({
      date: iso,
      dayShort: weekdayFmt.format(d),
      dayNum: String(d.getUTCDate()),
    });
  }
  return days;
}

export const TodayView: React.FC<TodayViewProps> = ({
  user,
  metrics,
  workouts,
  hrSamples,
  selectedDate,
  onSelectDate,
  liveBpm,
  bleConnected,
  onOpenLogModal,
  onOpenWearables,
  onAddWater,
  onDeleteWorkout,
}) => {
  const days = getLast7Days();
  const metricForDay = metrics.find((m) => m.date === selectedDate) ?? {
    id: `${user.id}_${selectedDate}`,
    user_id: user.id,
    date: selectedDate,
    steps: 0,
    active_minutes: 0,
    calories_burned: 0,
    resting_hr: 60,
    hrv_ms: 62,
    recovery_score: 84,
    water_ml: 0,
    sleep_hours: 7.5,
    source: 'Manual' as const,
    updated_at: '',
  };

  const dayWorkouts = workouts.filter((w) => w.date === selectedDate);
  const recentWorkouts = dayWorkouts.length > 0 ? dayWorkouts : workouts.slice(0, 5);
  const latestHr = liveBpm ?? hrSamples[0]?.bpm ?? metricForDay.resting_hr;
  const isGentle = user.uiDensity === 'gentle';

  return (
    <div className="space-y-6">
      {/* Focal Anchor Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 dark:border-slate-800">
        <img
          src="./src/assets/images/hero_athlete_training_1795933474036.jpg"
          alt="Athlete reviewing smartwatch training metrics"
          referrerPolicy="no-referrer"
          className="h-56 w-full object-cover sm:h-64"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-slate-950/20" />
        <div className="absolute inset-0 flex flex-col justify-between p-5 sm:p-7 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-sky-300">
              {selectedDate} · Readiness {metricForDay.recovery_score}% · {user.fitnessLevel} track
            </p>
            <button
              type="button"
              onClick={onOpenWearables}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white/15 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-white/25 whitespace-nowrap shrink-0"
            >
              <Watch className="h-3.5 w-3.5" />
              <span>{bleConnected ? `Live ${liveBpm ?? '--'} bpm` : user.fitbitConnected ? 'Fitbit Connected' : 'Sync Wearables'}</span>
            </button>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className={`font-display font-bold tracking-tight ${isGentle ? 'text-2xl sm:text-3xl' : 'text-2xl sm:text-3xl'}`}>
                {metricForDay.active_minutes >= user.dailyActiveMinutesGoal
                  ? 'Daily active goal reached'
                  : `${Math.max(0, user.dailyActiveMinutesGoal - metricForDay.active_minutes)} active min left today`}
              </h1>
              <p className="mt-1 text-sm text-slate-200">
                {metricForDay.steps.toLocaleString()} steps · {metricForDay.calories_burned.toLocaleString()} kcal · Sleep {metricForDay.sleep_hours.toFixed(1)} hrs
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLogModal}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Log Workout</span>
            </button>
          </div>
        </div>
      </section>

      {/* Horizontal 7-Day Date Scroller */}
      <section aria-label="Select date" className="flex items-center gap-2 overflow-x-auto pb-1">
        {days.map((d) => {
          const active = d.date === selectedDate;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => onSelectDate(d.date)}
              className={`flex min-h-[56px] min-w-[52px] flex-1 flex-col items-center justify-center rounded-2xl border px-2 py-2 transition-colors ${
                active
                  ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <span className="text-[11px] font-medium opacity-80">{d.dayShort}</span>
              <span className="mt-0.5 font-mono text-sm font-semibold tabular-nums">{d.dayNum}</span>
            </button>
          );
        })}
      </section>

      {/* Daily Progress Rings Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Footprints className="h-4 w-4 text-sky-500" />
              <span>Daily Steps</span>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metricForDay.steps.toLocaleString()}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
              Goal {user.dailyStepGoal.toLocaleString()}
            </p>
          </div>
          <CircularProgressRing
            value={metricForDay.steps}
            max={user.dailyStepGoal}
            accentClass="stroke-sky-500"
            label={`${Math.min(100, Math.round((metricForDay.steps / user.dailyStepGoal) * 100))}%`}
          />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Activity className="h-4 w-4 text-emerald-500" />
              <span>Active Minutes</span>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metricForDay.active_minutes} <span className="text-sm font-normal">min</span>
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
              Goal {user.dailyActiveMinutesGoal} min
            </p>
          </div>
          <CircularProgressRing
            value={metricForDay.active_minutes}
            max={user.dailyActiveMinutesGoal}
            accentClass="stroke-emerald-500"
            label={`${Math.min(100, Math.round((metricForDay.active_minutes / user.dailyActiveMinutesGoal) * 100))}%`}
          />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Flame className="h-4 w-4 text-amber-500" />
              <span>Calories Burned</span>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metricForDay.calories_burned.toLocaleString()}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
              Goal {user.dailyCalorieGoal.toLocaleString()} kcal
            </p>
          </div>
          <CircularProgressRing
            value={metricForDay.calories_burned}
            max={user.dailyCalorieGoal}
            accentClass="stroke-amber-500"
            label={`${Math.min(100, Math.round((metricForDay.calories_burned / user.dailyCalorieGoal) * 100))}%`}
          />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Droplets className="h-4 w-4 text-sky-500" />
                <span>Hydration</span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metricForDay.water_ml.toLocaleString()} <span className="text-sm font-normal">ml</span>
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">/ 2,500 ml</span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onAddWater(selectedDate, 250)}
              className="flex-1 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              +250 ml
            </button>
            <button
              type="button"
              onClick={() => void onAddWater(selectedDate, 500)}
              className="flex-1 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              +500 ml
            </button>
          </div>
        </div>
      </section>

      {/* Heart Rate & Activity Log Split */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Live Wearable Heart Rate Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-rose-500" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Heart Rate &amp; Recovery
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenWearables}
              className="min-h-[40px] rounded-xl px-3 text-xs font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/40"
            >
              Manage Devices
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {bleConnected ? 'Live Sensor' : 'Latest HR'}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {latestHr} <span className="text-xs font-normal text-slate-500">bpm</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Resting HR</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metricForDay.resting_hr} <span className="text-xs font-normal text-slate-500">bpm</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">HRV</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {metricForDay.hrv_ms} <span className="text-xs font-normal text-slate-500">ms</span>
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Recent Telemetry Stream</span>
              <span className="font-mono">{bleConnected ? 'BLE Connected' : `Source: ${metricForDay.source}`}</span>
            </div>
            {hrSamples.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {hrSamples.slice(0, 4).map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2 text-xs">
                    <span className="text-slate-700 dark:text-slate-200">{s.zone}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {s.bpm} bpm · {s.source}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-3 text-xs text-slate-500 dark:text-slate-400">
                Pair a Bluetooth heart rate strap or sync Fitbit / Apple Watch to stream live BPM zones.
              </p>
            )}
            <button
              type="button"
              onClick={onOpenWearables}
              className="mt-2 flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Bluetooth className="h-4 w-4 text-sky-500" />
              <span>{bleConnected ? 'Sensor Streaming Active' : 'Pair Real-Time Heart Rate Monitor'}</span>
            </button>
          </div>
        </div>

        {/* Workout History List */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {dayWorkouts.length > 0 ? `Sessions on ${selectedDate}` : 'Recent Workouts'}
            </h2>
            <button
              type="button"
              onClick={onOpenLogModal}
              className="min-h-[40px] rounded-xl px-3 text-xs font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/40"
            >
              + Add Session
            </button>
          </div>

          {recentWorkouts.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-200 p-8 text-center dark:border-slate-800">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No workouts logged yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Record your first session manually or import from Apple Watch or Fitbit.
              </p>
              <button
                type="button"
                onClick={onOpenLogModal}
                className="mt-4 min-h-[44px] rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Log First Workout
              </button>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {recentWorkouts.map((w) => (
                <div key={w.id} className="flex min-h-[64px] items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {w.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {w.date} · {w.category} · {w.intensity} · {w.source}
                    </p>
                    {w.notes && (
                      <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{w.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {w.duration_min} min
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {w.calories} kcal · {w.avg_hr} bpm
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteWorkout(w.id)}
                      aria-label={`Delete ${w.title}`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
