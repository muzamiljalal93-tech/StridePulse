import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  Eye,
  Lock,
  RefreshCw,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AdminOverview, AdminUserDetail, SubscriptionPlan, UserProfile } from '../types';

interface AdminPanelViewProps {
  isAdminUnlocked: boolean;
  needsFirstRunAdminClaim: boolean;
  onAdminUnlocked: (user?: UserProfile) => void;
  onBackToApp?: () => void;
}

type AdminSection = 'overview' | 'users' | 'upi' | 'moderation';

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  isAdminUnlocked,
  needsFirstRunAdminClaim,
  onAdminUnlocked,
  onBackToApp,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [passcode, setPasscode] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [authError, setAuthError] = useState('');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  // User Directory Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [planFilter, setPlanFilter] = useState<'all' | 'trial' | 'paid'>('all');

  // User Detail Drawer
  const [inspectedUser, setInspectedUser] = useState<AdminUserDetail | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Merchant UPI Config Form
  const [merchantVpa, setMerchantVpa] = useState('');
  const [merchantName, setMerchantName] = useState('StridePulse');

  const loadOverview = useCallback(async () => {
    if (!isAdminUnlocked) return;
    setLoading(true);
    try {
      const data = await apiRequest<AdminOverview>('/api/admin/overview');
      setOverview(data);
      setMerchantVpa(data.upiMerchant.vpa);
      setMerchantName(data.upiMerchant.name);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Unable to load admin metrics.');
    } finally {
      setLoading(false);
    }
  }, [isAdminUnlocked]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      const endpoint = needsFirstRunAdminClaim ? '/api/admin/claim' : '/api/admin/unlock';
      const res = await apiRequest<{ ok: boolean; user?: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setPasscode('');
      onAdminUnlocked(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin verification failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleUpdateUser = async (
    targetId: string,
    payload: { status?: string; subscriptionPlan?: SubscriptionPlan; extendTrialDays?: number; role?: string }
  ) => {
    setActionMsg('');
    await apiRequest(`/api/admin/users/${targetId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await loadOverview();
    if (inspectedUser?.user.id === targetId) {
      const detail = await apiRequest<AdminUserDetail>(`/api/admin/users/${targetId}`);
      setInspectedUser(detail);
    }
    setActionMsg('User account updated.');
  };

  const handleInspectUser = async (targetId: string) => {
    setInspectLoading(true);
    try {
      const detail = await apiRequest<AdminUserDetail>(`/api/admin/users/${targetId}`);
      setInspectedUser(detail);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    await apiRequest(`/api/admin/posts/${postId}`, { method: 'DELETE' });
    await loadOverview();
    setActionMsg('Community post removed.');
  };

  const handleSaveMerchantUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg('');
    try {
      await apiRequest('/api/admin/upi/config', {
        method: 'PATCH',
        body: JSON.stringify({ vpa: merchantVpa, name: merchantName }),
      });
      await loadOverview();
      setActionMsg('Merchant UPI receiving details updated.');
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Could not save UPI settings.');
    }
  };

  const handleUpdateUpiPayment = async (paymentId: string, status: 'confirmed' | 'flagged') => {
    setActionMsg('');
    await apiRequest(`/api/admin/upi/payments/${paymentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadOverview();
    setActionMsg(`UPI transaction marked as ${status}.`);
  };

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    return overview.users.filter((u) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || u.status === statusFilter;
      const matchesPlan =
        planFilter === 'all' ||
        (planFilter === 'trial' && u.subscription_plan === 'plus_trial') ||
        (planFilter === 'paid' && ['plus_monthly', 'pro_monthly'].includes(u.subscription_plan));
      return matchesSearch && matchesStatus && matchesPlan;
    });
  }, [overview, searchQuery, statusFilter, planFilter]);

  const handleExportCsv = () => {
    if (!overview) return;
    const headers = ['ID', 'Name', 'Email', 'Handle', 'Role', 'Status', 'Plan', 'Price_INR', 'Workouts', 'Weekly_Min'];
    const rows = filteredUsers.map((u) => [
      u.id,
      `"${u.name.replace(/"/g, '""')}"`,
      u.email,
      u.handle,
      u.role,
      u.status,
      u.subscription_plan,
      u.subscription_price_inr,
      u.workout_count,
      u.weekly_minutes,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stridepulse-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isAdminUnlocked) {
    return (
      <div className="mx-auto max-w-lg py-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Admin Panel
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {needsFirstRunAdminClaim ? 'First-run administrator setup' : 'Administrator verification required'}
                </p>
              </div>
            </div>
            {onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Back
              </button>
            )}
          </div>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {needsFirstRunAdminClaim
                ? 'Create an admin passcode (at least 6 characters) to claim ownership of the StridePulse Admin Panel.'
                : 'Enter your server admin passcode to manage user accounts, subscriptions, moderation, and engagement analytics.'}
            </p>

            <div>
              <label htmlFor="admin-passcode" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Admin passcode
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="admin-passcode"
                  type="password"
                  required
                  minLength={6}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={needsFirstRunAdminClaim ? 'Choose a 6+ character passcode' : 'Enter admin passcode'}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            {authError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full min-h-[46px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {submittingAuth
                ? 'Verifying...'
                : needsFirstRunAdminClaim
                  ? 'Claim & Open Admin Panel'
                  : 'Unlock Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const maxDailyMinutes = Math.max(
    60,
    ...(overview?.dailyEngagement.map((d) => d.total_minutes) ?? [60])
  );

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
            Platform Governance · Operations Console
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            StridePulse Admin Panel
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            {(
              [
                ['overview', 'Overview'],
                ['users', `Users (${overview?.users.length ?? 0})`],
                ['upi', `UPI Billing (${overview?.upiPayments.length ?? 0})`],
                ['moderation', `Moderation (${overview?.recentPosts.length ?? 0})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  section === key
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            aria-label="Refresh admin data"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              Exit to Sign In
            </button>
          )}
        </div>
      </div>

      {actionMsg && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200">
          {actionMsg}
        </div>
      )}

      {!overview ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading platform telemetry...
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Users</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {overview.summary.total_users}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Accounts</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {overview.summary.active_users}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">30-Day Trials</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
                {overview.summary.trial_users}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Paid Subscribers</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {overview.summary.paid_users}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Monthly Revenue</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                ₹{overview.summary.mrr_inr}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Workouts</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {overview.summary.total_workouts}
              </p>
            </div>
          </section>

          {section === 'overview' && (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* 7-Day Engagement SVG Chart */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-sky-500" />
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      7-Day Platform Active Minutes
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    All users combined
                  </span>
                </div>

                <div className="mt-5">
                  <svg viewBox="0 0 560 190" className="h-48 w-full" role="img" aria-label="7-Day Platform Active Minutes">
                    {overview.dailyEngagement.map((d, i) => {
                      const colW = 520 / Math.max(1, overview.dailyEngagement.length);
                      const barW = Math.min(36, colW * 0.56);
                      const plotH = 135;
                      const barH = Math.max(4, (d.total_minutes / maxDailyMinutes) * plotH);
                      const x = 24 + i * colW + (colW - barW) / 2;
                      const y = 16 + plotH - barH;
                      return (
                        <g key={d.date}>
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={5}
                            className="fill-sky-600 dark:fill-sky-400"
                          />
                          <text
                            x={x + barW / 2}
                            y={y - 5}
                            textAnchor="middle"
                            className="fill-slate-600 font-mono text-[10px] dark:fill-slate-300"
                          >
                            {d.total_minutes}m
                          </text>
                          <text
                            x={x + barW / 2}
                            y={174}
                            textAnchor="middle"
                            className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
                          >
                            {d.date.slice(5)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </section>

              {/* Category & Plan Mix */}
              <section className="space-y-5 lg:col-span-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Subscription Tier Breakdown
                  </h2>
                  <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    {overview.planBreakdown.map((p) => (
                      <div key={p.plan} className="flex items-center justify-between py-2.5 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">{p.plan}</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                          {p.count} accounts
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Workout Categories &amp; Integrations
                  </h2>
                  <div className="mt-3 space-y-2">
                    {overview.categoryBreakdown.map((c) => (
                      <div key={c.category} className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-200">{c.category}</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {c.sessions} sessions · {c.minutes} min
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Gemini Coach: {overview.systemStatus.geminiConfigured ? 'Configured' : 'Key missing'} · Fitbit OAuth:{' '}
                    {overview.systemStatus.fitbitConfigured ? 'Configured' : 'Not set'} · Social Posts:{' '}
                    {overview.summary.total_posts}
                  </div>
                </div>
              </section>
            </div>
          )}

          {section === 'users' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-sky-500" />
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    User Accounts ({filteredUsers.length})
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, email, handle..."
                    className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs sm:w-56 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                  <select
                    aria-label="Filter by plan"
                    value={planFilter}
                    onChange={(e) => setPlanFilter(e.target.value as 'all' | 'trial' | 'paid')}
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="all">All Plans</option>
                    <option value="trial">30-Day Trial</option>
                    <option value="paid">Paid Subscribers</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Athlete</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Subscription</th>
                      <th className="px-4 py-3 text-right font-medium">Workouts</th>
                      <th className="px-4 py-3 text-right font-medium">7d Min</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{u.name}</p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {u.email} · @{u.handle}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Role for ${u.name}`}
                            value={u.role}
                            onChange={(e) => void handleUpdateUser(u.id, { role: e.target.value })}
                            className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="member">member</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Plan for ${u.name}`}
                            value={u.subscription_plan}
                            onChange={(e) =>
                              void handleUpdateUser(u.id, {
                                subscriptionPlan: e.target.value as SubscriptionPlan,
                              })
                            }
                            className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="plus_trial">plus_trial (₹20)</option>
                            <option value="plus_monthly">plus_monthly (₹20)</option>
                            <option value="pro_monthly">pro_monthly (₹99)</option>
                            <option value="cancelled">cancelled (₹0)</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{u.workout_count}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{u.weekly_minutes}</td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              u.status === 'active'
                                ? 'font-medium text-emerald-600 dark:text-emerald-400'
                                : 'font-medium text-rose-600 dark:text-rose-400'
                            }
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleInspectUser(u.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Inspect</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleUpdateUser(u.id, { extendTrialDays: 30 })}
                              className="min-h-[34px] rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              +30d Trial
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateUser(u.id, {
                                  status: u.status === 'active' ? 'suspended' : 'active',
                                })
                              }
                              className="min-h-[34px] rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {section === 'upi' && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Receiving Merchant UPI Configuration
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      All user QR codes and GPay/PhonePe/Paytm/BHIM deep links route payments to this UPI ID.
                    </p>
                  </div>
                  {overview.upiMerchant.envLocked && (
                    <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                      Locked via UPI_MERCHANT_VPA env
                    </span>
                  )}
                </div>

                <form onSubmit={handleSaveMerchantUpi} className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="admin-upi-vpa" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Merchant UPI ID (VPA)
                    </label>
                    <input
                      id="admin-upi-vpa"
                      type="text"
                      required
                      disabled={overview.upiMerchant.envLocked}
                      value={merchantVpa}
                      onChange={(e) => setMerchantVpa(e.target.value)}
                      placeholder="merchant@okaxis"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-upi-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Payee Display Name
                    </label>
                    <input
                      id="admin-upi-name"
                      type="text"
                      required
                      disabled={overview.upiMerchant.envLocked}
                      value={merchantName}
                      onChange={(e) => setMerchantName(e.target.value)}
                      placeholder="StridePulse"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={overview.upiMerchant.envLocked}
                      className="min-h-[42px] w-full rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                    >
                      Save Merchant UPI
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  UPI Payment Ledger ({overview.upiPayments.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Verify 12-digit UTR numbers submitted by subscribers or flag invalid entries.
                </p>

                {overview.upiPayments.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">No UPI payments recorded yet.</p>
                ) : (
                  <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Ref &amp; UTR</th>
                          <th className="px-4 py-3 font-medium">Athlete</th>
                          <th className="px-4 py-3 font-medium">Plan &amp; App</th>
                          <th className="px-4 py-3 text-right font-medium">Amount</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 text-right font-medium">Review</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {overview.upiPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-3">
                              <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {p.transaction_ref}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                UTR: {p.utr_number || 'Awaiting UTR'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-900 dark:text-slate-100">{p.user_name}</p>
                              <p className="text-slate-500 dark:text-slate-400">
                                {p.payer_vpa || p.user_email}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-mono text-slate-800 dark:text-slate-200">{p.plan}</p>
                              <p className="text-[11px] uppercase text-slate-500">{p.upi_app}</p>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                              ₹{p.amount_inr}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`font-mono font-semibold capitalize ${
                                  p.status === 'confirmed'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : p.status === 'submitted'
                                      ? 'text-sky-600 dark:text-sky-400'
                                      : p.status === 'flagged'
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateUpiPayment(p.id, 'confirmed')}
                                  className="min-h-[34px] rounded-lg border border-emerald-200 px-2.5 font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateUpiPayment(p.id, 'flagged')}
                                  className="min-h-[34px] rounded-lg border border-rose-200 px-2.5 font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                >
                                  Flag
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {section === 'moderation' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Community Feed Moderation
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Review and remove user-shared milestone posts if needed.
              </p>

              {overview.recentPosts.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">No community posts to review.</p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.recentPosts.map((post) => (
                    <div key={post.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {post.author_name} (@{post.author_handle}) · {post.milestone_label} · {post.cheers_count} cheers
                        </p>
                        <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{post.caption}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(post.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 shrink-0 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove Post</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* User Inspector Modal */}
      {(inspectedUser || inspectLoading) && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {inspectLoading ? 'Loading account...' : inspectedUser?.user.name}
              </h3>
              <button
                type="button"
                onClick={() => setInspectedUser(null)}
                aria-label="Close user inspector"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {inspectedUser && (
              <div className="mt-4 space-y-5 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500">Email</span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{inspectedUser.user.email}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Plan &amp; Trial</span>
                    <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      {inspectedUser.user.subscriptionPlan} ({inspectedUser.user.trialDaysRemaining}d left)
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Fitbit Sync</span>
                    <p className="mt-0.5 text-slate-900 dark:text-slate-100">
                      {inspectedUser.user.fitbitConnected ? 'Connected' : 'Not connected'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Last Cloud Sync</span>
                    <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      {inspectedUser.user.lastSyncAt
                        ? new Date(inspectedUser.user.lastSyncAt).toLocaleDateString()
                        : 'Never'}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                    Recent Workouts ({inspectedUser.recentWorkouts.length})
                  </h4>
                  <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 px-3 dark:divide-slate-800 dark:border-slate-800">
                    {inspectedUser.recentWorkouts.length === 0 ? (
                      <p className="py-3 text-slate-500">No workouts logged.</p>
                    ) : (
                      inspectedUser.recentWorkouts.map((w) => (
                        <div key={w.id} className="flex items-center justify-between py-2.5">
                          <span>
                            {w.title} ({w.category})
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {w.date} · {w.duration_min}m · {w.calories} kcal
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
