import { apiRequest } from './api';
import type { DailyMetric, HeartRateSample, OfflineMutation, Recommendation, UserProfile, Workout } from '../types';

const SNAPSHOT_KEY = 'stridepulse_offline_snapshot_v1';
const QUEUE_KEY = 'stridepulse_offline_queue_v1';

export interface DashboardSnapshot {
  user: UserProfile;
  dailyMetrics: DailyMetric[];
  workouts: Workout[];
  heartRateSamples: HeartRateSample[];
  recommendations: Recommendation[];
  cachedAt: string;
}

export function saveDashboardSnapshot(snapshot: Omit<DashboardSnapshot, 'cachedAt'>): void {
  try {
    localStorage.setItem(
      SNAPSHOT_KEY,
      JSON.stringify({
        ...snapshot,
        cachedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Storage quota exceeded or unavailable
  }
}

export function loadDashboardSnapshot(): DashboardSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DashboardSnapshot;
  } catch {
    return null;
  }
}

export function getOfflineQueue(): OfflineMutation[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMutation(mutation: OfflineMutation): OfflineMutation[] {
  const queue = getOfflineQueue();
  const next = [...queue, mutation];
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function flushOfflineQueue(): Promise<{ synced: number; remaining: OfflineMutation[] }> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: [] };

  const remaining: OfflineMutation[] = [];
  let synced = 0;

  for (const item of queue) {
    try {
      if (item.type === 'workout') {
        await apiRequest('/api/workouts', {
          method: 'POST',
          body: JSON.stringify({
            ...item.payload,
            clientMutationId: item.id,
          }),
        });
      } else if (item.type === 'daily_metric') {
        await apiRequest('/api/daily-metrics', {
          method: 'POST',
          body: JSON.stringify(item.payload),
        });
      }
      synced++;
    } catch {
      remaining.push(item);
    }
  }

  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  } catch {
    // ignore
  }
  return { synced, remaining };
}
