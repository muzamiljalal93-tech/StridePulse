import React, { useState } from 'react';
import type { DailyMetric } from '../types';

export const CircularProgressRing: React.FC<{
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  accentClass?: string;
  label: string;
  sublabel?: string;
}> = ({
  value,
  max,
  size = 88,
  strokeWidth = 8,
  accentClass = 'stroke-sky-500',
  label,
  sublabel,
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const offset = circumference * (1 - pct);

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${label} ${Math.round(pct * 100)}%`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${accentClass} transition-all duration-300`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
          {label}
        </span>
        {sublabel && (
          <span className="text-[10px] text-slate-500 dark:text-slate-400">{sublabel}</span>
        )}
      </div>
    </div>
  );
};

export const WeeklyTrendChart: React.FC<{
  metrics: DailyMetric[];
  field: 'active_minutes' | 'calories_burned' | 'steps';
  goal: number;
  unit: string;
}> = ({ metrics, field, goal, unit }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (metrics.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Log a workout or sync a wearable to view your trend chart.
      </div>
    );
  }

  const values = metrics.map((m) => Number(m[field]) || 0);
  const maxVal = Math.max(goal * 1.15, ...values, 10);
  const chartW = 640;
  const chartH = 200;
  const padL = 38;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const barGap = plotW / metrics.length;
  const barW = Math.min(28, Math.max(10, barGap * 0.58));
  const goalY = padT + plotH - (goal / maxVal) * plotH;

  const activeMetric = hoverIdx !== null ? metrics[hoverIdx] : metrics[metrics.length - 1];
  const activeVal = activeMetric ? Number(activeMetric[field]) || 0 : 0;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>
          {activeMetric
            ? `${activeMetric.date} · ${activeVal.toLocaleString()} ${unit}`
            : `Target ${goal.toLocaleString()} ${unit}`}
        </span>
        <span className="font-mono tabular-nums">
          Goal {goal.toLocaleString()} {unit}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className="h-52 w-full overflow-visible"
        role="img"
        aria-label={`Progress chart for ${unit}`}
      >
        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH - t * plotH;
          const labelVal = Math.round(maxVal * t);
          return (
            <g key={t}>
              <line
                x1={padL}
                x2={chartW - padR}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px] dark:fill-slate-500"
              >
                {labelVal >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : labelVal}
              </text>
            </g>
          );
        })}

        <line
          x1={padL}
          x2={chartW - padR}
          y1={goalY}
          y2={goalY}
          strokeDasharray="4 4"
          className="stroke-emerald-500/70"
          strokeWidth="1.5"
        />

        {metrics.map((m, i) => {
          const val = Number(m[field]) || 0;
          const barH = Math.max(3, (val / maxVal) * plotH);
          const x = padL + i * barGap + (barGap - barW) / 2;
          const y = padT + plotH - barH;
          const metGoal = val >= goal;
          const isHovered = hoverIdx === i;
          const showLabel = metrics.length <= 14 || i % 3 === 0 || i === metrics.length - 1;
          const shortDay = m.date.slice(5);

          return (
            <g
              key={m.date}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx(i)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={4}
                className={
                  isHovered
                    ? 'fill-sky-400'
                    : metGoal
                      ? 'fill-emerald-500 dark:fill-emerald-400'
                      : 'fill-sky-600 dark:fill-sky-500'
                }
              />
              {showLabel && (
                <text
                  x={x + barW / 2}
                  y={chartH - 8}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
                >
                  {shortDay}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const HeartRateTrendChart: React.FC<{ metrics: DailyMetric[] }> = ({ metrics }) => {
  if (metrics.length < 2) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Need at least 2 days of heart rate telemetry to plot trends.
      </div>
    );
  }

  const w = 640;
  const h = 170;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const rhrs = metrics.map((m) => m.resting_hr || 60);
  const minHr = Math.min(...rhrs) - 4;
  const maxHr = Math.max(...rhrs) + 4;
  const hrRange = Math.max(10, maxHr - minHr);

  const hrPts = metrics
    .map((m, i) => {
      const x = padL + (i / (metrics.length - 1)) * plotW;
      const y = padT + plotH - ((m.resting_hr - minHr) / hrRange) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const recPts = metrics
    .map((m, i) => {
      const x = padL + (i / (metrics.length - 1)) * plotW;
      const y = padT + plotH - ((m.recovery_score || 80) / 100) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-44 w-full" role="img" aria-label="Resting heart rate and recovery trend">
      <line x1={padL} x2={w - padR} y1={padT} y2={padT} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth="1" />
      <line
        x1={padL}
        x2={w - padR}
        y1={padT + plotH / 2}
        y2={padT + plotH / 2}
        className="stroke-slate-200 dark:stroke-slate-800"
        strokeWidth="1"
      />
      <line
        x1={padL}
        x2={w - padR}
        y1={padT + plotH}
        y2={padT + plotH}
        className="stroke-slate-200 dark:stroke-slate-800"
        strokeWidth="1"
      />
      <polyline fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={recPts} className="stroke-emerald-500" />
      <polyline fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={hrPts} className="stroke-rose-500" />
      <text x={padL} y={h - 6} className="fill-slate-400 font-mono text-[10px]">
        {metrics[0].date.slice(5)}
      </text>
      <text x={w - padR} y={h - 6} textAnchor="end" className="fill-slate-400 font-mono text-[10px]">
        {metrics[metrics.length - 1].date.slice(5)}
      </text>
    </svg>
  );
};
