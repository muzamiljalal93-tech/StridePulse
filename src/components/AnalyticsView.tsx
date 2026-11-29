import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Target, TrendingUp } from 'lucide-react';
import type { DailyMetric, UserProfile, Workout } from '../types';
import { HeartRateTrendChart, WeeklyTrendChart } from './Charts';

interface AnalyticsViewProps {
  user: UserProfile;
  metrics: DailyMetric[];
  workouts: Workout[];
  daysWindow: number;
  onChangeDaysWindow: (days: number) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  user,
  metrics,
  workouts,
  daysWindow,
  onChangeDaysWindow,
}) => {
  const [selectedMetric, setSelectedMetric] = useState<'active_minutes' | 'calories_burned' | 'steps'>(
    'active_minutes'
  );

  const insights = useMemo(() => {
    const recent7 = metrics.slice(-7);
    const prev7 = metrics.slice(-14, -7);

    const sumField = (arr: DailyMetric[], key: 'active_minutes' | 'calories_burned' | 'steps') =>
      arr.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);

    const recentMins = sumField(recent7, 'active_minutes');
    const prevMins = sumField(prev7, 'active_minutes');
    const minsDeltaPct =
      prevMins > 0 ? Math.round(((recentMins - prevMins) / prevMins) * 100) : 0;

    const avgSleep =
      recent7.length > 0
        ? recent7.reduce((a, b) => a + (b.sleep_hours || 0), 0) / recent7.length
        : 0;
    const avgWater =
      recent7.length > 0
        ? Math.round(recent7.reduce((a, b) => a + (b.water_ml || 0), 0) / recent7.length)
        : 0;
    const avgRecovery =
      recent7.length > 0
        ? Math.round(recent7.reduce((a, b) => a + (b.recovery_score || 0), 0) / recent7.length)
        : 0;
    const goalDaysMet = recent7.filter((m) => m.active_minutes >= user.dailyActiveMinutesGoal).length;

    const catMap = new Map<string, number>();
    for (const w of workouts) {
      catMap.set(w.category, (catMap.get(w.category) || 0) + w.duration_min);
    }
    const categories = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);
    const totalCatMins = categories.reduce((a, b) => a + b[1], 0) || 1;

    const improvements: string[] = [];
    if (avgWater < 2200) {
      improvements.push(
        `Hydration averaged ${avgWater.toLocaleString()} ml/day over 7 days — aim for +350 ml post-workout to support recovery.`
      );
    }
    if (avgSleep < 7.3) {
      improvements.push(
        `Sleep averaged ${avgSleep.toFixed(1)} hrs/night — adding 30 minutes improves resting heart rate recovery.`
      );
    }
    if (!catMap.has('Strength') && !catMap.has('Mobility')) {
      improvements.push(
        'No Strength or Mobility sessions recorded recently — adding 1–2 resistance sessions lowers injury risk.'
      );
    }
    if (goalDaysMet < 5) {
      improvements.push(
        `Active minute target hit on ${goalDaysMet}/7 days — try two short 20-minute brisk sessions on lighter days.`
      );
    }
    if (improvements.length === 0) {
      improvements.push(
        'Well-balanced training load, hydration, and sleep consistency across the past 7 days. Maintain progressive overload by +5% next week.'
      );
    }

    return {
      recentMins,
      minsDeltaPct,
      avgSleep,
      avgWater,
      avgRecovery,
      goalDaysMet,
      categories,
      totalCatMins,
      improvements,
    };
  }, [metrics, workouts, user.dailyActiveMinutesGoal]);

  const metricGoal =
    selectedMetric === 'active_minutes'
      ? user.dailyActiveMinutesGoal
      : selectedMetric === 'calories_burned'
        ? user.dailyCalorieGoal
        : user.dailyStepGoal;
  const metricUnit =
    selectedMetric === 'active_minutes' ? 'min' : selectedMetric === 'calories_burned' ? 'kcal' : 'steps';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Weekly Progress Trends &amp; Analytics
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspect workload progression, heart rate recovery, and specific areas for improvement.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onChangeDaysWindow(d)}
              className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                daysWindow === d
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {d}D
            </button>
          ))}
        </div>
      </div>

      {/* 4 Summary KPIs */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">7-Day Active Volume</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {insights.recentMins}m
            </span>
            {insights.minsDeltaPct !== 0 && (
              <span
                className={`inline-flex items-center font-mono text-xs font-medium ${
                  insights.minsDeltaPct > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {insights.minsDeltaPct > 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                )}
                {Math.abs(insights.minsDeltaPct)}% vs prev 7d
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Goal Consistency</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {insights.goalDaysMet} / 7 <span className="text-xs font-normal text-slate-500">days</span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">7-Day Avg Recovery</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {insights.avgRecovery}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">7-Day Avg Sleep</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {insights.avgSleep.toFixed(1)} <span className="text-xs font-normal text-slate-500">hrs</span>
          </p>
        </div>
      </section>

      {/* Main Volume Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-sky-500" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Daily Progression
            </h2>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                ['active_minutes', 'Minutes'],
                ['calories_burned', 'Calories'],
                ['steps', 'Steps'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedMetric(key)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors ${
                  selectedMetric === key
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <WeeklyTrendChart
          metrics={metrics.slice(-daysWindow)}
          field={selectedMetric}
          goal={metricGoal}
          unit={metricUnit}
        />
      </section>

      {/* Heart Rate Trend + Improvement Areas */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Resting Heart Rate &amp; Recovery Trend
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Green: Recovery % · Rose: Resting BPM
            </span>
          </div>
          <HeartRateTrendChart metrics={metrics.slice(-daysWindow)} />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5 text-emerald-500" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Areas for Improvement
            </h2>
          </div>

          <ul className="mt-3 space-y-2.5">
            {insights.improvements.map((tip, i) => (
              <li
                key={i}
                className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300"
              >
                {tip}
              </li>
            ))}
          </ul>

          {insights.categories.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Training Discipline Mix
              </p>
              <div className="mt-2.5 space-y-2">
                {insights.categories.slice(0, 4).map(([cat, mins]) => {
                  const pct = Math.round((mins / insights.totalCatMins) * 100);
                  return (
                    <div key={cat}>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-200">{cat}</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {mins} min ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
