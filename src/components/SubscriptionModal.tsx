import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { SubscriptionPlan, UserProfile } from '../types';

interface SubscriptionModalProps {
  open: boolean;
  user: UserProfile;
  onUpdated: (user: UserProfile) => void;
  onClose: () => void;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  open,
  user,
  onUpdated,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const selectPlan = async (plan: SubscriptionPlan) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/subscription/update', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      onUpdated(res.user);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              StridePulse Membership
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Every new athlete starts with a full 30-day free trial. Plans start from ₹20/month.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription modal"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium text-sky-600 dark:text-sky-400">For everyday athletes</p>
              <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                StridePulse Plus
              </h3>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                ₹20 <span className="text-xs font-normal text-slate-500">/ month</span>
              </p>
              <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                Includes 30-day free trial ({user.trialDaysRemaining} days remaining on account)
              </p>
              <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Daily workouts, steps, hydration &amp; recovery logs</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Apple Watch, Fitbit &amp; BLE heart rate sync</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Offline sync queue &amp; cross-device cloud backup</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Friends leaderboard &amp; weekly trend analytics</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              disabled={busy || user.subscriptionPlan === 'plus_monthly'}
              onClick={() => void selectPlan('plus_monthly')}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {user.subscriptionPlan === 'plus_monthly' ? 'Active Plan' : 'Choose Plus (₹20/mo)'}
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-950/60">
            <div>
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">For endurance &amp; coaching</p>
              <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                StridePulse Pro Coach
              </h3>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                ₹99 <span className="text-xs font-normal text-slate-500">/ month</span>
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                30-day free trial included · Switch anytime
              </p>
              <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Everything in StridePulse Plus</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Unlimited Gemini-powered periodized workout plans</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>30-day deep heart-rate &amp; HRV trend diagnostics</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Full JSON cloud archive exports across devices</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              disabled={busy || user.subscriptionPlan === 'pro_monthly'}
              onClick={() => void selectPlan('pro_monthly')}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              {user.subscriptionPlan === 'pro_monthly' ? 'Active Plan' : 'Upgrade to Pro (₹99/mo)'}
            </button>
          </div>
        </div>

        {user.subscriptionPlan !== 'cancelled' && (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void selectPlan('cancelled')}
              className="min-h-[40px] px-3 text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400"
            >
              Cancel subscription
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
