import React, { useEffect, useState } from 'react';
import { Activity, Bluetooth, Check, Copy, RefreshCw, Upload, Watch, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { WearableStatus } from '../types';

interface WearablesModalProps {
  open: boolean;
  liveBpm: number | null;
  bleConnected: boolean;
  bleDeviceName: string | null;
  onConnectBle: () => Promise<void>;
  onDisconnectBle: () => void;
  onSynced: () => Promise<void>;
  onClose: () => void;
}

export const WearablesModal: React.FC<WearablesModalProps> = ({
  open,
  liveBpm,
  bleConnected,
  bleDeviceName,
  onConnectBle,
  onDisconnectBle,
  onSynced,
  onClose,
}) => {
  const [status, setStatus] = useState<WearableStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const loadStatus = async () => {
    try {
      const s = await apiRequest<WearableStatus>('/api/wearables/status');
      setStatus(s);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to check wearable status.');
    }
  };

  useEffect(() => {
    if (open) {
      void loadStatus();
    }
  }, [open]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.origin.endsWith('.run.app') && !event.origin.includes('localhost')) return;
      if (event.data?.type === 'FITBIT_OAUTH_SUCCESS') {
        setFeedback('Fitbit connected. Syncing your latest activity...');
        void loadStatus();
        void apiRequest('/api/wearables/fitbit/sync', { method: 'POST' })
          .then(() => onSynced())
          .catch(() => {});
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSynced]);

  if (!open) return null;

  const handleFitbitConnect = async () => {
    setBusy(true);
    setFeedback('');
    try {
      const res = await apiRequest<{ configured: boolean; url?: string; callbackUrl?: string; message?: string }>(
        '/api/wearables/fitbit/auth-url'
      );
      if (!res.configured || !res.url) {
        setFeedback(
          res.message ||
            `Configure FITBIT_CLIENT_ID and FITBIT_CLIENT_SECRET with callback ${res.callbackUrl}`
        );
        return;
      }
      const popup = window.open(res.url, 'fitbit_oauth', 'width=600,height=720');
      if (!popup) {
        setFeedback('Popup was blocked by your browser. Allow popups for this site to connect Fitbit.');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not initiate Fitbit connection.');
    } finally {
      setBusy(false);
    }
  };

  const handleFitbitSync = async () => {
    setBusy(true);
    setFeedback('');
    try {
      await apiRequest('/api/wearables/fitbit/sync', { method: 'POST' });
      await loadStatus();
      await onSynced();
      setFeedback('Synced latest steps, calories, and resting heart rate from Fitbit.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Fitbit sync failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFitbitDisconnect = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/wearables/fitbit/disconnect', { method: 'POST' });
      await loadStatus();
      setFeedback('Fitbit disconnected.');
    } finally {
      setBusy(false);
    }
  };

  const handleAppleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFeedback('');
    try {
      const text = await file.text();
      const records: Array<{
        date: string;
        title: string;
        category: string;
        durationMin: number;
        calories: number;
        avgHr: number;
      }> = [];

      if (file.name.endsWith('.xml') || text.includes('<HealthData')) {
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        const workoutNodes = Array.from(doc.querySelectorAll('Workout')).slice(0, 50);
        for (const node of workoutNodes) {
          const rawType = node.getAttribute('workoutActivityType') || 'Running';
          const startDate = (node.getAttribute('startDate') || new Date().toISOString()).slice(0, 10);
          const duration = Math.round(Number(node.getAttribute('duration') || 30));
          const energy = Math.round(Number(node.getAttribute('totalEnergyBurned') || duration * 7.5));
          const category = rawType.includes('Cycling')
            ? 'Cycling'
            : rawType.includes('Strength')
              ? 'Strength'
              : rawType.includes('Swim')
                ? 'Swimming'
                : rawType.includes('Yoga') || rawType.includes('Mind')
                  ? 'Mobility'
                  : 'Running';
          records.push({
            date: startDate,
            title: `Apple Watch ${category}`,
            category,
            durationMin: Math.max(5, duration),
            calories: Math.max(20, energy),
            avgHr: 136,
          });
        }
      } else {
        const lines = text.split(/\r?\n/).filter(Boolean);
        for (const line of lines.slice(1, 60)) {
          const cols = line.split(',').map((c) => c.trim());
          if (cols.length < 3) continue;
          const dateVal = /^\d{4}-\d{2}-\d{2}/.test(cols[0]) ? cols[0].slice(0, 10) : new Date().toISOString().slice(0, 10);
          records.push({
            date: dateVal,
            title: cols[1] || 'Apple Watch Workout',
            category: ['Running', 'Strength', 'Cycling', 'HIIT', 'Mobility', 'Swimming'].includes(cols[2])
              ? cols[2]
              : 'Running',
            durationMin: Math.max(5, Number(cols[3]) || 30),
            calories: Math.max(20, Number(cols[4]) || 240),
            avgHr: Math.max(60, Number(cols[5]) || 134),
          });
        }
      }

      if (records.length === 0) {
        setFeedback('No workout records were detected in that export file. Expected Apple Health export.xml or CSV (date,title,category,minutes,calories,avgHr).');
        return;
      }

      const res = await apiRequest<{ importedCount: number }>('/api/wearables/apple-health/import', {
        method: 'POST',
        body: JSON.stringify({ records }),
      });
      await onSynced();
      setFeedback(`Imported ${res.importedCount} Apple Watch / HealthKit workout(s) to cloud sync.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to parse Apple Health file.');
    } finally {
      setBusy(false);
    }
  };

  const copyText = (key: string, val: string) => {
    void navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              Wearable Devices &amp; Live Telemetry
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Connect live Bluetooth heart rate monitors, Fitbit OAuth, or Apple Watch HealthKit.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wearables drawer"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {feedback && (
          <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
            {feedback}
          </div>
        )}

        <div className="mt-5 space-y-4">
          {/* 1. Real-Time Web Bluetooth Heart Rate Sensor */}
          <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                  <Bluetooth className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Real-Time Bluetooth Heart Rate Monitor
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {bleConnected
                      ? `Streaming from ${bleDeviceName || 'Heart Rate Sensor'} · ${liveBpm ?? '--'} bpm`
                      : 'Pairs directly with chest straps & watches supporting BLE Heart Rate (0x180D)'}
                  </p>
                </div>
              </div>
              {bleConnected ? (
                <button
                  type="button"
                  onClick={onDisconnectBle}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Disconnect Sensor
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void onConnectBle()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  <Activity className="h-4 w-4" />
                  <span>Pair BLE Sensor</span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Fitbit OAuth 2.0 */}
          <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400">
                  <Watch className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Fitbit Web API Sync
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {status?.fitbitConnected
                      ? `Connected (${status.fitbitUserId || 'Fitbit Account'})`
                      : status?.fitbitConfigured
                        ? 'Ready to authorize via Fitbit OAuth 2.0'
                        : 'Add FITBIT_CLIENT_ID & FITBIT_CLIENT_SECRET in server secrets to enable OAuth'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {status?.fitbitConnected ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFitbitSync()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                      <span>Sync Now</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFitbitDisconnect()}
                      className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      Disconnect
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleFitbitConnect()}
                    className="min-h-[44px] rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    Connect Fitbit
                  </button>
                )}
              </div>
            </div>
            {status && !status.fitbitConfigured && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                <span className="truncate font-mono">Callback: {status.fitbitCallbackUrl}</span>
                <button
                  type="button"
                  onClick={() => copyText('fitbitCb', status.fitbitCallbackUrl)}
                  className="inline-flex min-h-[36px] items-center gap-1 text-sky-600 hover:underline shrink-0"
                >
                  {copiedKey === 'fitbitCb' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedKey === 'fitbitCb' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>

          {/* 3. Apple Watch / Apple HealthKit */}
          <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                  <Watch className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Apple Watch &amp; Apple HealthKit
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Import Apple Health export.xml / CSV or automate live sync via iOS Shortcuts.
                  </p>
                </div>
              </div>
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800">
                <Upload className="h-4 w-4" />
                <span>Import Health XML / CSV</span>
                <input
                  type="file"
                  accept=".xml,.csv"
                  onChange={handleAppleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {status && (
              <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono">iOS Shortcut POST: {status.appleWebhookUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyText('appleUrl', status.appleWebhookUrl)}
                    className="inline-flex items-center gap-1 text-sky-600 hover:underline shrink-0"
                  >
                    {copiedKey === 'appleUrl' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'appleUrl' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono">Bearer Token: {status.appleSyncToken}</span>
                  <button
                    type="button"
                    onClick={() => copyText('appleTok', status.appleSyncToken)}
                    className="inline-flex items-center gap-1 text-sky-600 hover:underline shrink-0"
                  >
                    {copiedKey === 'appleTok' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'appleTok' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
