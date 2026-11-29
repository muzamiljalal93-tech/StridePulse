import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Dumbbell,
  Moon,
  Plus,
  Shield,
  Sun,
  Trophy,
  User,
  Watch,
} from 'lucide-react';
import { AccountAndAdminView } from './components/AccountAndAdminView';
import { AdminPanelView } from './components/AdminPanelView';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthScreen } from './components/AuthScreen';
import { CommunityView } from './components/CommunityView';
import { LogWorkoutModal } from './components/LogWorkoutModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SubscriptionModal } from './components/SubscriptionModal';
import { TodayView } from './components/TodayView';
import { WearablesModal } from './components/WearablesModal';
import { WorkoutsView } from './components/WorkoutsView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePushNotifications } from './hooks/usePushNotifications';
import { apiRequest } from './lib/api';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  loadDashboardSnapshot,
  saveDashboardSnapshot,
} from './lib/offlineSync';
import type {
  DailyMetric,
  HeartRateSample,
  Recommendation,
  UserProfile,
  Workout,
  WorkoutCategory,
  WorkoutIntensity,
} from './types';

type TabKey = 'today' | 'workouts' | 'analytics' | 'community' | 'admin' | 'account';

interface BluetoothRemoteGATTCharacteristicLike {
  startNotifications: () => Promise<unknown>;
  addEventListener: (event: string, listener: (e: Event) => void) => void;
}

interface BluetoothDeviceLike {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (svc: string) => Promise<{
        getCharacteristic: (char: string) => Promise<BluetoothRemoteGATTCharacteristicLike>;
      }>;
    }>;
    disconnect: () => void;
  };
}

export default function App() {
  const isOnline = useOnlineStatus();
  const { prefs: notifPrefs, sendNotification } = usePushNotifications();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('stridepulse_theme');
      if (saved) return saved === 'dark';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('stridepulse_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [needsFirstRunAdminClaim, setNeedsFirstRunAdminClaim] = useState(false);
  const [showAdminFromAuth, setShowAdminFromAuth] = useState(false);

  const [dailyMetrics, setDailyMetrics] = useState<DailyMetric[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [hrSamples, setHrSamples] = useState<HeartRateSample[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);

  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [daysWindow, setDaysWindow] = useState(14);

  const [pendingQueueCount, setPendingQueueCount] = useState(() => getOfflineQueue().length);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [toast, setToast] = useState<string>('');

  // Modals
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logTemplate, setLogTemplate] = useState<{
    title?: string;
    category?: WorkoutCategory;
    durationMin?: number;
    intensity?: WorkoutIntensity;
  }>({});
  const [wearablesOpen, setWearablesOpen] = useState(false);
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);

  // Web Bluetooth Heart Rate Sensor
  const [bleConnected, setBleConnected] = useState(false);
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(null);
  const [liveBpm, setLiveBpm] = useState<number | null>(null);
  const bleDeviceRef = useRef<BluetoothDeviceLike | null>(null);
  const lastBleUploadRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3600);
  }, []);

  const loadDashboard = useCallback(
    async (windowDays = daysWindow) => {
      try {
        const data = await apiRequest<{
          user: UserProfile;
          dailyMetrics: DailyMetric[];
          workouts: Workout[];
          heartRateSamples: HeartRateSample[];
          recommendations: Recommendation[];
        }>(`/api/dashboard?days=${windowDays}`);
        setUser(data.user);
        setDailyMetrics(data.dailyMetrics);
        setWorkouts(data.workouts);
        setHrSamples(data.heartRateSamples);
        setRecommendations(data.recommendations);
        saveDashboardSnapshot(data);
      } catch {
        const cached = loadDashboardSnapshot();
        if (cached) {
          setUser(cached.user);
          setDailyMetrics(cached.dailyMetrics);
          setWorkouts(cached.workouts);
          setHrSamples(cached.heartRateSamples);
          setRecommendations(cached.recommendations);
        }
      }
    },
    [daysWindow]
  );

  const checkSession = useCallback(async () => {
    try {
      const me = await apiRequest<{
        user: UserProfile | null;
        isAdminUnlocked: boolean;
        needsFirstRunAdminClaim: boolean;
      }>('/api/auth/me');
      setUser(me.user);
      setIsAdminUnlocked(me.isAdminUnlocked);
      setNeedsFirstRunAdminClaim(me.needsFirstRunAdminClaim);
      if (me.user) {
        await loadDashboard(daysWindow);
      }
    } catch {
      const cached = loadDashboardSnapshot();
      if (cached) {
        setUser(cached.user);
        setDailyMetrics(cached.dailyMetrics);
        setWorkouts(cached.workouts);
        setHrSamples(cached.heartRateSamples);
        setRecommendations(cached.recommendations);
      }
    } finally {
      setBooting(false);
    }
  }, [daysWindow, loadDashboard]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const syncOfflineQueue = useCallback(async () => {
    if (!isOnline || getOfflineQueue().length === 0) return;
    setIsSyncingQueue(true);
    try {
      const result = await flushOfflineQueue();
      setPendingQueueCount(result.remaining.length);
      if (result.synced > 0) {
        await loadDashboard(daysWindow);
        showToast(`Synced ${result.synced} offline change(s) to cloud.`);
      }
    } finally {
      setIsSyncingQueue(false);
    }
  }, [daysWindow, isOnline, loadDashboard, showToast]);

  useEffect(() => {
    if (isOnline && user && pendingQueueCount > 0) {
      void syncOfflineQueue();
    }
  }, [isOnline, pendingQueueCount, syncOfflineQueue, user]);

  const handleAuthenticated = async (authedUser: UserProfile) => {
    setUser(authedUser);
    setShowAdminFromAuth(false);
    await checkSession();
  };

  const handleLogWorkout = async (payload: {
    date: string;
    title: string;
    category: WorkoutCategory;
    durationMin: number;
    calories: number;
    avgHr: number;
    maxHr: number;
    intensity: WorkoutIntensity;
    notes: string;
    shareToFeed: boolean;
  }) => {
    const mutationId = `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (!isOnline) {
      const nextQueue = enqueueOfflineMutation({
        id: mutationId,
        type: 'workout',
        payload,
        createdAt: new Date().toISOString(),
      });
      setPendingQueueCount(nextQueue.length);

      const localWorkout: Workout = {
        id: mutationId,
        user_id: user!.id,
        date: payload.date,
        title: payload.title,
        category: payload.category,
        duration_min: payload.durationMin,
        calories: payload.calories,
        avg_hr: payload.avgHr,
        max_hr: payload.maxHr,
        intensity: payload.intensity,
        source: 'Manual',
        notes: payload.notes,
        created_at: new Date().toISOString(),
      };
      setWorkouts((prev) => [localWorkout, ...prev]);
      setDailyMetrics((prev) => {
        const idx = prev.findIndex((m) => m.date === payload.date);
        if (idx === -1) return prev;
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          active_minutes: copy[idx].active_minutes + payload.durationMin,
          calories_burned: copy[idx].calories_burned + payload.calories,
        };
        return copy;
      });
      showToast('Saved offline. Will sync automatically when reconnected.');
      return;
    }

    await apiRequest('/api/workouts', {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientMutationId: mutationId }),
    });
    await loadDashboard(daysWindow);
    showToast(`Logged "${payload.title}" to cloud sync.`);
    if (notifPrefs.milestoneAlerts) {
      void sendNotification('Workout Saved', `${payload.title} (${payload.durationMin} min · ${payload.calories} kcal)`);
    }
  };

  const handleDeleteWorkout = async (id: string) => {
    await apiRequest(`/api/workouts/${id}`, { method: 'DELETE' });
    await loadDashboard(daysWindow);
    showToast('Workout removed.');
  };

  const handleAddWater = async (date: string, ml: number) => {
    if (!isOnline) {
      const next = enqueueOfflineMutation({
        id: `mut_${Date.now()}`,
        type: 'daily_metric',
        payload: { date, addWaterMl: ml },
        createdAt: new Date().toISOString(),
      });
      setPendingQueueCount(next.length);
      setDailyMetrics((prev) =>
        prev.map((m) => (m.date === date ? { ...m, water_ml: m.water_ml + ml } : m))
      );
      showToast(`Added +${ml} ml offline.`);
      return;
    }
    await apiRequest('/api/daily-metrics', {
      method: 'POST',
      body: JSON.stringify({ date, addWaterMl: ml }),
    });
    await loadDashboard(daysWindow);
  };

  const handleConnectBle = async () => {
    const nav = navigator as unknown as {
      bluetooth?: {
        requestDevice: (opts: { filters: Array<{ services: string[] }> }) => Promise<BluetoothDeviceLike>;
      };
    };
    if (!nav.bluetooth) {
      showToast('Web Bluetooth is not supported in this browser. Use Chrome on Android/Desktop or sync via Apple Watch / Fitbit.');
      return;
    }
    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: ['heart_rate'] }],
      });
      const server = await device.gatt?.connect();
      if (!server) return;
      const service = await server.getPrimaryService('heart_rate');
      const char = await service.getCharacteristic('heart_rate_measurement');

      await char.startNotifications();
      char.addEventListener('characteristicvaluechanged', (event: Event) => {
        const target = event.target as unknown as { value?: DataView };
        const value = target.value;
        if (!value) return;
        const flags = value.getUint8(0);
        const rate16Bits = (flags & 0x01) !== 0;
        const bpm = rate16Bits ? value.getUint16(1, true) : value.getUint8(1);
        setLiveBpm(bpm);

        const now = Date.now();
        if (now - lastBleUploadRef.current > 8000) {
          lastBleUploadRef.current = now;
          void apiRequest('/api/wearables/ble-sample', {
            method: 'POST',
            body: JSON.stringify({ bpm }),
          })
            .then(() => loadDashboard(daysWindow))
            .catch(() => {});
        }
      });

      bleDeviceRef.current = device;
      setBleConnected(true);
      setBleDeviceName(device.name || 'Heart Rate Monitor');
      showToast(`Connected to ${device.name || 'Heart Rate Sensor'}.`);
    } catch {
      showToast('Bluetooth sensor pairing cancelled or unavailable.');
    }
  };

  const handleDisconnectBle = () => {
    bleDeviceRef.current?.gatt?.disconnect();
    bleDeviceRef.current = null;
    setBleConnected(false);
    setLiveBpm(null);
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setIsAdminUnlocked(false);
    setShowAdminFromAuth(false);
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600 dark:bg-[#090D16] dark:text-slate-300">
        Loading StridePulse...
      </div>
    );
  }

  if (!user && showAdminFromAuth) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
        <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#090D16]/90">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setShowAdminFromAuth(false)}
              className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
            >
              StridePulse
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <AdminPanelView
            isAdminUnlocked={isAdminUnlocked}
            needsFirstRunAdminClaim={needsFirstRunAdminClaim}
            onAdminUnlocked={(adminUser) => {
              setIsAdminUnlocked(true);
              setNeedsFirstRunAdminClaim(false);
              if (adminUser) {
                setUser(adminUser);
                setShowAdminFromAuth(false);
                setActiveTab('admin');
                void loadDashboard(daysWindow);
              }
            }}
            onBackToApp={() => setShowAdminFromAuth(false)}
          />
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onAuthenticated={(u) => void handleAuthenticated(u)}
        onOpenAdmin={() => setShowAdminFromAuth(true)}
      />
    );
  }

  const desktopNavItems: Array<{ key: TabKey; label: string }> = [
    { key: 'today', label: 'Today' },
    { key: 'workouts', label: 'Workouts' },
    { key: 'analytics', label: 'Analytics' },
    { key: 'community', label: 'Community' },
    { key: 'admin', label: 'Admin' },
  ];

  const mobileNavItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'today', label: 'Today', icon: <Activity className="h-5 w-5" /> },
    { key: 'workouts', label: 'Train', icon: <Dumbbell className="h-5 w-5" /> },
    { key: 'analytics', label: 'Trends', icon: <BarChart3 className="h-5 w-5" /> },
    { key: 'community', label: 'Social', icon: <Trophy className="h-5 w-5" /> },
    { key: 'admin', label: 'Admin', icon: <Shield className="h-5 w-5" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 md:pb-10 dark:bg-[#090D16] dark:text-slate-100">
      {/* Desktop & Tablet 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#090D16]/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            StridePulse
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {desktopNavItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`min-h-[40px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.key
                    ? 'text-sky-600 underline decoration-2 underline-offset-8 dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setLogTemplate({});
                setLogModalOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Log Workout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        {/* Workspace Utility Toolbar (below top bar) */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4 dark:border-slate-800/80">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span>{user.name}</span>
            <span aria-hidden="true"> · </span>
            <button
              type="button"
              onClick={() => setSubscriptionOpen(true)}
              className="font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              {user.subscriptionPlan === 'plus_trial'
                ? `30-Day Free Trial (${user.trialDaysRemaining}d left) · From ₹20/mo`
                : user.subscriptionPlan === 'pro_monthly'
                  ? 'Pro Coach · ₹99/mo'
                  : user.subscriptionPlan === 'plus_monthly'
                    ? 'Plus · ₹20/mo'
                    : 'Manage Plan'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setWearablesOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Watch className="h-3.5 w-3.5 text-sky-500" />
              <span>Wearables</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'account'
                  ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Account</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <OfflineIndicator
          pendingCount={pendingQueueCount}
          onSyncNow={() => void syncOfflineQueue()}
          isSyncing={isSyncingQueue}
        />

        {toast && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            {toast}
          </div>
        )}

        {activeTab === 'today' && (
          <TodayView
            user={user}
            metrics={dailyMetrics}
            workouts={workouts}
            hrSamples={hrSamples}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            liveBpm={liveBpm}
            bleConnected={bleConnected}
            onOpenLogModal={() => {
              setLogTemplate({});
              setLogModalOpen(true);
            }}
            onOpenWearables={() => setWearablesOpen(true)}
            onAddWater={handleAddWater}
            onDeleteWorkout={handleDeleteWorkout}
          />
        )}

        {activeTab === 'workouts' && (
          <WorkoutsView
            user={user}
            recommendations={recommendations}
            onRefreshDashboard={() => loadDashboard(daysWindow)}
            onStartTemplate={(tpl) => {
              setLogTemplate(tpl);
              setLogModalOpen(true);
            }}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            user={user}
            metrics={dailyMetrics}
            workouts={workouts}
            daysWindow={daysWindow}
            onChangeDaysWindow={(d) => {
              setDaysWindow(d);
              void loadDashboard(d);
            }}
          />
        )}

        {activeTab === 'community' && <CommunityView user={user} />}

        {activeTab === 'admin' && (
          <AdminPanelView
            isAdminUnlocked={isAdminUnlocked}
            needsFirstRunAdminClaim={needsFirstRunAdminClaim}
            onAdminUnlocked={() => {
              setIsAdminUnlocked(true);
              setNeedsFirstRunAdminClaim(false);
            }}
          />
        )}

        {activeTab === 'account' && (
          <AccountAndAdminView
            user={user}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onUserUpdated={(u) => setUser(u)}
            onOpenAdminPanel={() => setActiveTab('admin')}
            onOpenSubscription={() => setSubscriptionOpen(true)}
            onRefreshDashboard={() => loadDashboard(daysWindow)}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 items-center border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        {mobileNavItems.map((item) => {
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`flex min-h-[44px] flex-col items-center justify-center text-[11px] font-medium transition-colors ${
                active
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="mt-0.5 tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <LogWorkoutModal
        open={logModalOpen}
        defaultDate={selectedDate}
        initialTitle={logTemplate.title}
        initialCategory={logTemplate.category}
        initialDuration={logTemplate.durationMin}
        initialIntensity={logTemplate.intensity}
        onClose={() => setLogModalOpen(false)}
        onSubmit={handleLogWorkout}
      />

      <WearablesModal
        open={wearablesOpen}
        liveBpm={liveBpm}
        bleConnected={bleConnected}
        bleDeviceName={bleDeviceName}
        onConnectBle={handleConnectBle}
        onDisconnectBle={handleDisconnectBle}
        onSynced={() => loadDashboard(daysWindow)}
        onClose={() => setWearablesOpen(false)}
      />

      <SubscriptionModal
        open={subscriptionOpen}
        user={user}
        onUpdated={(u) => {
          setUser(u);
          showToast('Membership plan updated.');
        }}
        onClose={() => setSubscriptionOpen(false)}
      />
    </div>
  );
}
