import React, { useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, Moon, ShieldCheck, Sun, Watch } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { FitnessLevel, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (user: UserProfile) => void;
  onOpenAdmin: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  darkMode,
  onToggleDarkMode,
  onAuthenticated,
  onOpenAdmin,
}) => {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>('intermediate');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        mode === 'register'
          ? { name, email, password, fitnessLevel }
          : { email, password };
      const res = await apiRequest<{ user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/demo-session', {
        method: 'POST',
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start demo session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-4 sm:px-6">
        <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap shrink-0">
          StridePulse
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Admin Panel
          </button>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl items-stretch gap-8 px-4 pb-16 pt-4 sm:px-6 lg:grid-cols-12">
        <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 lg:col-span-7 dark:border-slate-800">
          <img
            src="./src/assets/images/hero_athlete_training_1795933474036.jpg"
            alt="Runner checking smartwatch on an outdoor track at dawn"
            referrerPolicy="no-referrer"
            className="h-72 w-full object-cover lg:h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 text-white">
            <p className="text-xs font-medium tracking-wide text-sky-300">
              30-day free trial · ₹20/month afterwards · iOS &amp; Android ready
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight sm:text-4xl">
              Daily fitness tracking built for consistency across every device.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-200">
              Sync Apple Watch, Fitbit, or Bluetooth heart rate sensors, receive adaptive workout plans, and follow weekly analytics even when offline.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-3 text-xs text-slate-200 sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <Watch className="h-4 w-4 text-sky-400 shrink-0" />
                <span>Apple Watch &amp; Fitbit Sync</span>
              </div>
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Adaptive Weekly Analytics</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-sky-400 shrink-0" />
                <span>Offline Queue &amp; Cloud Backup</span>
              </div>
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-center rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Start 30-Day Trial
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Sharma"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {mode === 'register' && (
              <div>
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Current fitness level
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(['beginner', 'intermediate', 'athletic'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setFitnessLevel(lvl)}
                      className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-medium capitalize transition-colors ${
                        fitnessLevel === lvl
                          ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
            >
              <span>{loading ? 'Please wait...' : mode === 'register' ? 'Create Account · 30-Day Free Trial' : 'Sign In to Cloud Sync'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-xs text-slate-400">or explore immediately</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <button
            type="button"
            onClick={() => void handleDemoLogin()}
            disabled={loading}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span>Continue with Sample Athlete (Alex Rivera)</span>
          </button>

          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
            Plans start at ₹20/month after your 30-day free trial. Cancel anytime.
          </p>
        </section>
      </main>
    </div>
  );
};
