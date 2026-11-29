import React, { useState } from 'react';
import {
  Bell,
  Cloud,
  Download,
  LogOut,
  Moon,
  Shield,
  Sun,
  Upload,
} from 'lucide-react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { apiRequest } from '../lib/api';
import type { FitnessLevel, UiDensity, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountAndAdminViewProps {
  user: UserProfile;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onOpenAdminPanel: () => void;
  onOpenSubscription: () => void;
  onRefreshDashboard: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const AccountAndAdminView: React.FC<AccountAndAdminViewProps> = ({
  user,
  darkMode,
  onToggleDarkMode,
  onUserUpdated,
  onOpenAdminPanel,
  onOpenSubscription,
  onRefreshDashboard,
  onLogout,
}) => {
  const [name, setName] = useState(user.name);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>(user.fitnessLevel);
  const [uiDensity, setUiDensity] = useState<UiDensity>(user.uiDensity);
  const [stepGoal, setStepGoal] = useState(user.dailyStepGoal);
  const [calGoal, setCalGoal] = useState(user.dailyCalorieGoal);
  const [minGoal, setMinGoal] = useState(user.dailyActiveMinutesGoal);
  const [profileMsg, setProfileMsg] = useState('');
  const [backupMsg, setBackupMsg] = useState('');

  const { supported, permission, prefs, setPrefs, requestPermission, sendNotification } =
    usePushNotifications();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        name,
        fitnessLevel,
        uiDensity,
        dailyStepGoal: stepGoal,
        dailyCalorieGoal: calGoal,
        dailyActiveMinutesGoal: minGoal,
      }),
    });
    onUserUpdated(res.user);
    setProfileMsg('Profile and accessibility preferences saved to cloud.');
  };

  const handleDownloadBackup = async () => {
    setBackupMsg('');
    const data = await apiRequest<Record<string, unknown>>('/api/backup/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stridepulse-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg('Cloud snapshot downloaded.');
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMsg('');
    try {
      const parsed = JSON.parse(await file.text());
      const res = await apiRequest<{ restoredWorkouts: number; restoredDays: number }>(
        '/api/backup/restore',
        {
          method: 'POST',
          body: JSON.stringify(parsed),
        }
      );
      await onRefreshDashboard();
      setBackupMsg(`Restored ${res.restoredWorkouts} workout(s) and ${res.restoredDays} day(s) across devices.`);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Profile & Accessibility */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Profile, Goals &amp; Accessibility
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.email} · @{user.handle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="p-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Display name
              </label>
              <input
                id="p-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="p-level" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Fitness level
              </label>
              <select
                id="p-level"
                value={fitnessLevel}
                onChange={(e) => setFitnessLevel(e.target.value as FitnessLevel)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="athletic">Athletic</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Interface density (Accessibility)
            </span>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {(['gentle', 'standard', 'detailed'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setUiDensity(d)}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-medium capitalize ${
                    uiDensity === d
                      ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="g-steps" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Step goal
              </label>
              <input
                id="g-steps"
                type="number"
                min={2000}
                max={40000}
                value={stepGoal}
                onChange={(e) => setStepGoal(Number(e.target.value) || 8500)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="g-mins" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Active min
              </label>
              <input
                id="g-mins"
                type="number"
                min={10}
                max={240}
                value={minGoal}
                onChange={(e) => setMinGoal(Number(e.target.value) || 45)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="g-cal" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Calorie goal
              </label>
              <input
                id="g-cal"
                type="number"
                min={150}
                max={3000}
                value={calGoal}
                onChange={(e) => setCalGoal(Number(e.target.value) || 550)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          {profileMsg && <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{profileMsg}</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-sky-600 px-5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              Save Preferences
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </form>
      </section>

      {/* Subscription, Push Notifications, Cloud Backup & Admin Shortcut */}
      <section className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Membership</p>
              <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {user.subscriptionPlan === 'pro_monthly'
                  ? 'Pro Coach · ₹99/mo'
                  : user.subscriptionPlan === 'plus_monthly'
                    ? 'Plus · ₹20/mo'
                    : user.subscriptionPlan === 'cancelled'
                      ? 'Cancelled Plan'
                      : `30-Day Free Trial (${user.trialDaysRemaining}d left)`}
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenSubscription}
              className="min-h-[44px] rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950"
            >
              Manage Plan
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Subscriptions start at ₹20/month after your 30-day free trial. Pay via any UPI app (GPay, PhonePe, Paytm, BHIM, or QR).
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-sky-500" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Push Notifications
              </h2>
            </div>
            {supported && permission !== 'granted' ? (
              <button
                type="button"
                onClick={() => void requestPermission()}
                className="min-h-[40px] rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Enable Alerts
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void sendNotification(
                    'StridePulse Reminder',
                    'Time to log your daily movement and check your heart rate recovery.'
                  )
                }
                className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Send Test Alert
              </button>
            )}
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <label className="flex min-h-[36px] items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Daily workout reminders</span>
              <input
                type="checkbox"
                checked={prefs.workoutReminders}
                onChange={(e) => setPrefs({ ...prefs, workoutReminders: e.target.checked })}
                className="h-4 w-4"
              />
            </label>
            <label className="flex min-h-[36px] items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Hydration &amp; recovery nudges</span>
              <input
                type="checkbox"
                checked={prefs.hydrationAlerts}
                onChange={(e) => setPrefs({ ...prefs, hydrationAlerts: e.target.checked })}
                className="h-4 w-4"
              />
            </label>
            <label className="flex min-h-[36px] items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Milestone celebrations</span>
              <input
                type="checkbox"
                checked={prefs.milestoneAlerts}
                onChange={(e) => setPrefs({ ...prefs, milestoneAlerts: e.target.checked })}
                className="h-4 w-4"
              />
            </label>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-emerald-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Cloud Backup &amp; Cross-Device Sync
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Last cloud sync: {user.lastSyncAt ? new Date(user.lastSyncAt).toLocaleString() : 'Active'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadBackup()}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Backup</span>
            </button>
            <label className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5" />
              <span>Restore JSON</span>
              <input type="file" accept=".json" onChange={handleRestoreBackup} className="sr-only" />
            </label>
          </div>
          {backupMsg && <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">{backupMsg}</p>}
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-sky-500" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Platform Admin Panel
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage users, trials, and engagement
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdminPanel}
            className="min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            Open Admin
          </button>
        </div>
      </section>
    </div>
  );
};
