import type {
  AdminOverview,
  DailyMetric,
  HeartRateSample,
  LeaderboardEntry,
  Recommendation,
  SocialPost,
  SubscriptionPlan,
  UpiAppId,
  UpiPaymentRecord,
  UserProfile,
  Workout,
} from '../types';

const STATIC_DB_KEY = 'stridepulse_static_db_v1';

interface StaticState {
  currentUserId: string | null;
  isAdminUnlocked: boolean;
  adminPasscode: string | null;
  merchantVpa: string;
  merchantName: string;
  users: UserProfile[];
  metrics: DailyMetric[];
  workouts: Workout[];
  hrSamples: HeartRateSample[];
  recommendations: Recommendation[];
  posts: SocialPost[];
  upiPayments: UpiPaymentRecord[];
}

function isoDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function addDaysIso(daysAhead: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString();
}

function createInitialState(): StaticState {
  const nowIso = new Date().toISOString();
  const alex: UserProfile = {
    id: 'usr_alex',
    email: 'alex@stridepulse.fit',
    name: 'Alex Rivera',
    handle: 'alexrivera',
    role: 'member',
    status: 'active',
    fitnessLevel: 'intermediate',
    uiDensity: 'standard',
    dailyStepGoal: 9000,
    dailyCalorieGoal: 560,
    dailyActiveMinutesGoal: 45,
    subscriptionPlan: 'plus_trial',
    trialEndsAt: addDaysIso(24),
    trialDaysRemaining: 24,
    subscriptionPriceInr: 20,
    avatarUrl: './src/assets/images/avatar_runner_two_1795933473738.jpg',
    appleSyncToken: 'sp_watch_demo_token',
    fitbitConnected: false,
    lastSyncAt: nowIso,
    createdAt: nowIso,
  };

  const ananya: UserProfile = {
    id: 'usr_ananya',
    email: 'ananya@stridepulse.fit',
    name: 'Ananya Verma',
    handle: 'ananyav',
    role: 'member',
    status: 'active',
    fitnessLevel: 'athletic',
    uiDensity: 'standard',
    dailyStepGoal: 11000,
    dailyCalorieGoal: 650,
    dailyActiveMinutesGoal: 60,
    subscriptionPlan: 'pro_monthly',
    trialEndsAt: addDaysIso(0),
    trialDaysRemaining: 0,
    subscriptionPriceInr: 99,
    avatarUrl: './src/assets/images/avatar_runner_one_1795933473042.jpg',
    appleSyncToken: 'sp_watch_ananya_token',
    fitbitConnected: true,
    lastSyncAt: nowIso,
    createdAt: nowIso,
  };

  const metrics: DailyMetric[] = [];
  for (let i = 13; i >= 0; i--) {
    const date = isoDateOffset(i);
    metrics.push({
      id: `dm_alex_${date}`,
      user_id: alex.id,
      date,
      steps: 7200 + ((13 - i) % 5) * 850,
      active_minutes: 34 + ((13 - i) % 4) * 11,
      calories_burned: 410 + ((13 - i) % 5) * 62,
      resting_hr: 58 + (i % 4),
      hrv_ms: 56 + ((13 - i) % 5) * 4,
      recovery_score: 76 + ((13 - i) % 4) * 5,
      water_ml: 2000 + (i % 3) * 250,
      sleep_hours: 7.2 + (i % 3) * 0.4,
      source: i % 2 === 0 ? 'Apple Watch' : 'Fitbit',
      updated_at: nowIso,
    });
  }

  const workouts: Workout[] = [
    {
      id: 'w_seed_1',
      user_id: alex.id,
      date: isoDateOffset(0),
      title: 'Morning Tempo Run',
      category: 'Running',
      duration_min: 38,
      calories: 395,
      avg_hr: 148,
      max_hr: 171,
      intensity: 'High',
      source: 'Apple Watch',
      notes: 'Steady cadence along park loop',
      created_at: nowIso,
    },
    {
      id: 'w_seed_2',
      user_id: alex.id,
      date: isoDateOffset(1),
      title: 'Kettlebell & Core Circuit',
      category: 'Strength',
      duration_min: 42,
      calories: 320,
      avg_hr: 129,
      max_hr: 152,
      intensity: 'Moderate',
      source: 'Manual',
      notes: '3 rounds controlled tempo',
      created_at: nowIso,
    },
    {
      id: 'w_seed_3',
      user_id: alex.id,
      date: isoDateOffset(3),
      title: 'Zone 2 Endurance Ride',
      category: 'Cycling',
      duration_min: 50,
      calories: 440,
      avg_hr: 134,
      max_hr: 150,
      intensity: 'Moderate',
      source: 'Fitbit',
      notes: '88 rpm aerobic base',
      created_at: nowIso,
    },
  ];

  const recommendations: Recommendation[] = [
    {
      id: 'rec_seed_1',
      title: 'Zone 2 Aerobic Base & Mobility Finisher',
      category: 'Running',
      duration_min: 35,
      intensity: 'Moderate',
      target_hr_zone: 'Zone 2 · 125–140 bpm',
      rationale: 'Balances yesterday’s high-tempo effort while lifting HRV recovery.',
      exercises: [
        { name: 'Dynamic Ankle & Hip Openers', sets: '5 min warmup', rest: 'None' },
        { name: 'Conversational Zone 2 Jog', sets: '25 min steady', rest: 'None' },
        { name: 'Thoracic Rotation & Calf Stretch', sets: '5 min cooldown', rest: 'None' },
      ],
      completed: 0,
      created_at: nowIso,
    },
  ];

  const posts: SocialPost[] = [
    {
      id: 'post_seed_1',
      user_id: ananya.id,
      workout_id: null,
      caption: 'Closed a 7-day aerobic streak with a crisp sunrise 8K. Recovery HRV jumped +7 ms!',
      milestone_label: '7-Day Consistency Streak',
      cheers_count: 14,
      created_at: nowIso,
      author_name: ananya.name,
      author_handle: ananya.handle,
      author_avatar: ananya.avatarUrl,
      cheered_by_me: 0,
    },
    {
      id: 'post_seed_2',
      user_id: alex.id,
      workout_id: workouts[0].id,
      caption: 'Hit 38 minutes in Zone 3/4 this morning without dropping cadence on the final kilometer.',
      milestone_label: 'Morning Tempo Run',
      cheers_count: 8,
      created_at: nowIso,
      author_name: alex.name,
      author_handle: alex.handle,
      author_avatar: alex.avatarUrl,
      cheered_by_me: 0,
    },
  ];

  return {
    currentUserId: null,
    isAdminUnlocked: false,
    adminPasscode: null,
    merchantVpa: 'stridepulse@upi',
    merchantName: 'StridePulse',
    users: [alex, ananya],
    metrics,
    workouts,
    hrSamples: [
      { id: 'hr_1', user_id: alex.id, bpm: 62, zone: 'Zone 1 · Warm-up', source: 'Apple Watch', recorded_at: nowIso },
      { id: 'hr_2', user_id: alex.id, bpm: 138, zone: 'Zone 3 · Tempo', source: 'Apple Watch', recorded_at: nowIso },
    ],
    recommendations,
    posts,
    upiPayments: [],
  };
}

function loadState(): StaticState {
  try {
    const raw = localStorage.getItem(STATIC_DB_KEY);
    if (raw) {
      return JSON.parse(raw) as StaticState;
    }
  } catch {
    // ignore
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: StaticState): void {
  try {
    localStorage.setItem(STATIC_DB_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function buildUpiUri(vpa: string, name: string, amount: number, ref: string, note: string): string {
  const q = new URLSearchParams({
    pa: vpa,
    pn: name,
    tr: ref,
    tn: note,
    am: amount.toFixed(2),
    cu: 'INR',
  })
    .toString()
    .replace(/\+/g, '%20');
  return `upi://pay?${q}`;
}

export function handleStaticApiRequest<T>(path: string, options: RequestInit = {}): T {
  const state = loadState();
  const method = (options.method || 'GET').toUpperCase();
  const body =
    typeof options.body === 'string' && options.body
      ? (JSON.parse(options.body) as Record<string, unknown>)
      : {};
  const [cleanPath, queryStr] = path.split('?');
  const params = new URLSearchParams(queryStr || '');
  const nowIso = new Date().toISOString();
  const activeUser = state.users.find((u) => u.id === state.currentUserId) ?? null;

  if (cleanPath === '/api/health') {
    return { status: 'ok', timestamp: nowIso } as T;
  }

  if (cleanPath === '/api/auth/me') {
    return {
      user: activeUser,
      isAdminUnlocked: state.isAdminUnlocked,
      needsFirstRunAdminClaim: !state.adminPasscode,
    } as T;
  }

  if (cleanPath === '/api/auth/demo-session' && method === 'POST') {
    const alex = state.users[0];
    state.currentUserId = alex.id;
    saveState(state);
    return { user: alex } as T;
  }

  if (cleanPath === '/api/auth/register' && method === 'POST') {
    const name = String(body.name || 'Athlete').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const existing = state.users.find((u) => u.email.toLowerCase() === email);
    if (existing) {
      throw new Error('An account with that email already exists.');
    }
    const newUser: UserProfile = {
      id: `usr_${Math.random().toString(36).slice(2, 10)}`,
      email,
      name,
      handle: name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'athlete',
      role: 'member',
      status: 'active',
      fitnessLevel: (body.fitnessLevel as UserProfile['fitnessLevel']) || 'intermediate',
      uiDensity: 'standard',
      dailyStepGoal: 8500,
      dailyCalorieGoal: 550,
      dailyActiveMinutesGoal: 45,
      subscriptionPlan: 'plus_trial',
      trialEndsAt: addDaysIso(30),
      trialDaysRemaining: 30,
      subscriptionPriceInr: 20,
      avatarUrl: '',
      appleSyncToken: `sp_watch_${Math.random().toString(36).slice(2, 10)}`,
      fitbitConnected: false,
      lastSyncAt: nowIso,
      createdAt: nowIso,
    };
    state.users.push(newUser);
    state.currentUserId = newUser.id;
    saveState(state);
    return { user: newUser } as T;
  }

  if (cleanPath === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const found = state.users.find((u) => u.email.toLowerCase() === email) ?? state.users[0];
    state.currentUserId = found.id;
    saveState(state);
    return { user: found } as T;
  }

  if (cleanPath === '/api/auth/logout' && method === 'POST') {
    state.currentUserId = null;
    state.isAdminUnlocked = false;
    saveState(state);
    return { ok: true } as T;
  }

  if (cleanPath === '/api/dashboard') {
    if (!activeUser) throw new Error('Please sign in first.');
    const days = Number(params.get('days') || '14');
    const cutoff = isoDateOffset(Math.max(1, days - 1));
    return {
      user: activeUser,
      dailyMetrics: state.metrics.filter((m) => m.user_id === activeUser.id && m.date >= cutoff),
      workouts: state.workouts.filter((w) => w.user_id === activeUser.id),
      heartRateSamples: state.hrSamples.filter((h) => h.user_id === activeUser.id),
      recommendations: state.recommendations,
    } as T;
  }

  if (cleanPath === '/api/workouts' && method === 'POST') {
    if (!activeUser) throw new Error('Please sign in first.');
    const workout: Workout = {
      id: `w_${Date.now().toString(36)}`,
      user_id: activeUser.id,
      date: String(body.date || isoDateOffset(0)),
      title: String(body.title || 'Workout'),
      category: (body.category as Workout['category']) || 'Running',
      duration_min: Number(body.durationMin || 30),
      calories: Number(body.calories || 260),
      avg_hr: Number(body.avgHr || 138),
      max_hr: Number(body.maxHr || 162),
      intensity: (body.intensity as Workout['intensity']) || 'Moderate',
      source: 'Manual',
      notes: String(body.notes || ''),
      created_at: nowIso,
    };
    state.workouts.unshift(workout);
    if (body.shareToFeed) {
      state.posts.unshift({
        id: `post_${Date.now().toString(36)}`,
        user_id: activeUser.id,
        workout_id: workout.id,
        caption: `Completed ${workout.title} (${workout.duration_min} min · ${workout.calories} kcal).`,
        milestone_label: workout.title,
        cheers_count: 0,
        created_at: nowIso,
        author_name: activeUser.name,
        author_handle: activeUser.handle,
        author_avatar: activeUser.avatarUrl,
        cheered_by_me: 0,
      });
    }
    saveState(state);
    return { workout } as T;
  }

  if (cleanPath.startsWith('/api/workouts/') && method === 'DELETE') {
    const id = cleanPath.replace('/api/workouts/', '');
    state.workouts = state.workouts.filter((w) => w.id !== id);
    saveState(state);
    return { ok: true } as T;
  }

  if (cleanPath === '/api/daily-metrics' && method === 'POST') {
    if (!activeUser) throw new Error('Please sign in first.');
    const date = String(body.date || isoDateOffset(0));
    let metric = state.metrics.find((m) => m.user_id === activeUser.id && m.date === date);
    if (!metric) {
      metric = {
        id: `dm_${activeUser.id}_${date}`,
        user_id: activeUser.id,
        date,
        steps: 0,
        active_minutes: 0,
        calories_burned: 0,
        resting_hr: 60,
        hrv_ms: 60,
        recovery_score: 82,
        water_ml: 0,
        sleep_hours: 7.4,
        source: 'Manual',
        updated_at: nowIso,
      };
      state.metrics.push(metric);
    }
    if (typeof body.addWaterMl === 'number') metric.water_ml = Math.max(0, metric.water_ml + body.addWaterMl);
    if (typeof body.steps === 'number') metric.steps = body.steps;
    if (typeof body.activeMinutes === 'number') metric.active_minutes = body.activeMinutes;
    if (typeof body.caloriesBurned === 'number') metric.calories_burned = body.caloriesBurned;
    if (typeof body.sleepHours === 'number') metric.sleep_hours = body.sleepHours;
    metric.updated_at = nowIso;
    saveState(state);
    return { metric } as T;
  }

  if (cleanPath === '/api/recommendations/generate' && method === 'POST') {
    const focus = String(body.focus || 'Balanced Performance');
    const mins = Number(body.availableMinutes || 40);
    const created: Recommendation = {
      id: `rec_${Date.now().toString(36)}`,
      title: `${focus} Adaptive Session`,
      category: focus.toLowerCase().includes('strength') ? 'Strength' : focus.toLowerCase().includes('mobility') ? 'Mobility' : 'Running',
      duration_min: mins,
      intensity: 'Moderate',
      target_hr_zone: 'Zone 2–3 · 130–148 bpm',
      rationale: `Personalized ${mins}-minute session tuned for ${focus.toLowerCase()} and steady progression.`,
      exercises: [
        { name: 'Joint Prep & Activation', sets: '6 min', rest: 'None' },
        { name: 'Primary Endurance Block', sets: `${Math.max(15, mins - 12)} min`, rest: '60s between intervals' },
        { name: 'Parasympathetic Cooldown', sets: '6 min', rest: 'None' },
      ],
      completed: 0,
      created_at: nowIso,
    };
    state.recommendations.unshift(created);
    saveState(state);
    return { recommendations: [created] } as T;
  }

  if (cleanPath.startsWith('/api/recommendations/') && cleanPath.endsWith('/complete') && method === 'PATCH') {
    const id = cleanPath.split('/')[3];
    state.recommendations = state.recommendations.map((r) => (r.id === id ? { ...r, completed: 1 } : r));
    saveState(state);
    return { ok: true } as T;
  }

  if (cleanPath === '/api/social/feed' || cleanPath === '/api/community') {
    return { posts: state.posts } as T;
  }

  if (cleanPath === '/api/social/leaderboard') {
    const leaderboard: LeaderboardEntry[] = state.users.map((u, idx) => ({
      id: u.id,
      name: u.name,
      handle: u.handle,
      avatar_url: u.avatarUrl,
      fitness_level: u.fitnessLevel,
      total_minutes: idx === 0 ? 210 : 285,
      total_calories: idx === 0 ? 1850 : 2390,
      total_steps: idx === 0 ? 58400 : 71200,
      active_days: idx === 0 ? 5 : 6,
      is_friend: 1,
    }));
    return { leaderboard } as T;
  }

  if ((cleanPath === '/api/social/posts' || cleanPath === '/api/community/posts') && method === 'POST') {
    if (!activeUser) throw new Error('Please sign in first.');
    const post: SocialPost = {
      id: `post_${Date.now().toString(36)}`,
      user_id: activeUser.id,
      workout_id: null,
      caption: String(body.caption || 'Logged a great session today!'),
      milestone_label: String(body.milestoneLabel || 'Daily Milestone'),
      cheers_count: 0,
      created_at: nowIso,
      author_name: activeUser.name,
      author_handle: activeUser.handle,
      author_avatar: activeUser.avatarUrl,
      cheered_by_me: 0,
    };
    state.posts.unshift(post);
    saveState(state);
    return { post } as T;
  }

  if (
    (cleanPath.startsWith('/api/social/posts/') || cleanPath.startsWith('/api/community/posts/')) &&
    cleanPath.endsWith('/cheer') &&
    method === 'POST'
  ) {
    const id = cleanPath.split('/')[4];
    let cheered = true;
    state.posts = state.posts.map((p) => {
      if (p.id !== id) return p;
      cheered = !p.cheered_by_me;
      return {
        ...p,
        cheered_by_me: cheered ? 1 : 0,
        cheers_count: Math.max(0, p.cheers_count + (cheered ? 1 : -1)),
      };
    });
    saveState(state);
    return { cheered } as T;
  }

  if (cleanPath === '/api/social/friends' && method === 'POST') {
    const handle = String(body.handle || '').trim().replace(/^@/, '').toLowerCase();
    const found = state.users.find((u) => u.handle.toLowerCase() === handle) || state.users[1];
    return { friend: { name: found.name, handle: found.handle } } as T;
  }

  if (cleanPath === '/api/wearables/ble-sample' && method === 'POST') {
    if (!activeUser) throw new Error('Please sign in first.');
    const bpm = Number(body.bpm || 72);
    state.hrSamples.unshift({
      id: `hr_${Date.now().toString(36)}`,
      user_id: activeUser.id,
      bpm,
      zone: bpm < 115 ? 'Zone 1 · Warm-up' : bpm < 145 ? 'Zone 2–3 · Aerobic' : 'Zone 4 · Threshold',
      source: 'BLE Sensor',
      recorded_at: nowIso,
    });
    saveState(state);
    return { ok: true } as T;
  }

  if (cleanPath === '/api/wearables/apple-health/import' && method === 'POST') {
    return { importedCount: 1 } as T;
  }

  if (cleanPath === '/api/payments/upi/config') {
    return {
      merchantVpa: state.merchantVpa,
      merchantName: state.merchantName,
      recentPayments: state.upiPayments.filter((p) => !activeUser || p.user_id === activeUser.id),
    } as T;
  }

  if (cleanPath === '/api/payments/upi/create' && method === 'POST') {
    if (!activeUser) throw new Error('Please sign in first.');
    const plan = body.plan === 'pro_monthly' ? 'pro_monthly' : 'plus_monthly';
    const amountInr = plan === 'pro_monthly' ? 99 : 20;
    const ref = `SP${Date.now().toString(36).toUpperCase()}`;
    const upiUri = buildUpiUri(
      state.merchantVpa,
      state.merchantName,
      amountInr,
      ref,
      `StridePulse ${plan === 'pro_monthly' ? 'Pro Coach' : 'Plus'} Monthly`
    );
    const payment: UpiPaymentRecord = {
      id: `upi_${Date.now().toString(36)}`,
      user_id: activeUser.id,
      plan,
      amount_inr: amountInr,
      merchant_vpa: state.merchantVpa,
      merchant_name: state.merchantName,
      transaction_ref: ref,
      upi_app: (body.upiApp as UpiAppId) || 'any_upi',
      payer_vpa: String(body.payerVpa || ''),
      utr_number: null,
      status: 'pending',
      verified_at: null,
      created_at: nowIso,
      upi_uri: upiUri,
    };
    state.upiPayments.unshift(payment);
    saveState(state);
    return { payment, upiUri } as T;
  }

  if (cleanPath === '/api/payments/upi/verify' && method === 'POST') {
    if (!activeUser) throw new Error('Please sign in first.');
    const paymentId = String(body.paymentId || '');
    const utr = String(body.utrNumber || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{12,22}$/.test(utr)) {
      throw new Error('Enter the 12-to-22 character UPI Reference / UTR number.');
    }
    const payment = state.upiPayments.find((p) => p.id === paymentId && p.user_id === activeUser.id);
    if (!payment) throw new Error('UPI payment session not found.');
    payment.utr_number = utr;
    payment.status = 'submitted';
    payment.verified_at = nowIso;
    activeUser.subscriptionPlan = payment.plan;
    activeUser.subscriptionPriceInr = payment.amount_inr;
    saveState(state);
    return { payment, user: activeUser } as T;
  }

  if (cleanPath === '/api/subscription/update' && method === 'POST') {
    if (!activeUser) throw new Error('Please sign in first.');
    const plan = (body.plan as SubscriptionPlan) || 'plus_trial';
    activeUser.subscriptionPlan = plan;
    activeUser.subscriptionPriceInr = plan === 'pro_monthly' ? 99 : plan === 'cancelled' ? 0 : 20;
    saveState(state);
    return { user: activeUser } as T;
  }

  if (cleanPath === '/api/profile' && method === 'PATCH') {
    if (!activeUser) throw new Error('Please sign in first.');
    if (typeof body.name === 'string' && body.name.trim()) activeUser.name = body.name.trim();
    if (body.fitnessLevel) activeUser.fitnessLevel = body.fitnessLevel as UserProfile['fitnessLevel'];
    if (body.uiDensity) activeUser.uiDensity = body.uiDensity as UserProfile['uiDensity'];
    if (typeof body.dailyStepGoal === 'number') activeUser.dailyStepGoal = body.dailyStepGoal;
    if (typeof body.dailyCalorieGoal === 'number') activeUser.dailyCalorieGoal = body.dailyCalorieGoal;
    if (typeof body.dailyActiveMinutesGoal === 'number') activeUser.dailyActiveMinutesGoal = body.dailyActiveMinutesGoal;
    saveState(state);
    return { user: activeUser } as T;
  }

  if (cleanPath === '/api/backup/export') {
    return { exportedAt: nowIso, user: activeUser, metrics: state.metrics, workouts: state.workouts } as T;
  }

  if (cleanPath === '/api/wearables/status') {
    return {
      fitbitConfigured: false,
      fitbitConnected: false,
      fitbitUserId: null,
      fitbitCallbackUrl: '',
      appleWebhookUrl: '',
      appleSyncToken: activeUser?.appleSyncToken || 'sp_watch_demo',
      lastSyncAt: activeUser?.lastSyncAt || nowIso,
    } as T;
  }

  if (cleanPath === '/api/admin/claim' && method === 'POST') {
    const passcode = String(body.passcode || '').trim();
    if (passcode.length < 6) throw new Error('Choose an admin passcode of at least 6 characters.');
    state.adminPasscode = passcode;
    state.isAdminUnlocked = true;
    saveState(state);
    return { ok: true, isAdminUnlocked: true, user: activeUser || state.users[0] } as T;
  }

  if (cleanPath === '/api/admin/unlock' && method === 'POST') {
    const passcode = String(body.passcode || '').trim();
    if (state.adminPasscode && passcode !== state.adminPasscode) {
      throw new Error('Incorrect admin passcode.');
    }
    state.isAdminUnlocked = true;
    saveState(state);
    return { ok: true, isAdminUnlocked: true, user: activeUser || state.users[0] } as T;
  }

  if (cleanPath === '/api/admin/overview') {
    const overview: AdminOverview = {
      summary: {
        total_users: state.users.length,
        active_users: state.users.filter((u) => u.status === 'active').length,
        trial_users: state.users.filter((u) => u.subscriptionPlan === 'plus_trial').length,
        paid_users: state.users.filter((u) => ['plus_monthly', 'pro_monthly'].includes(u.subscriptionPlan)).length,
        total_workouts: state.workouts.length,
        total_posts: state.posts.length,
        fitbit_users: state.users.filter((u) => u.fitbitConnected).length,
        mrr_inr: state.users
          .filter((u) => ['plus_monthly', 'pro_monthly'].includes(u.subscriptionPlan))
          .reduce((acc, u) => acc + u.subscriptionPriceInr, 0),
      },
      dailyEngagement: state.metrics.slice(-7).map((m) => ({
        date: m.date,
        active_accounts: 2,
        total_minutes: m.active_minutes,
        total_calories: m.calories_burned,
      })),
      categoryBreakdown: [
        { category: 'Running', sessions: state.workouts.filter((w) => w.category === 'Running').length, minutes: 38 },
        { category: 'Strength', sessions: state.workouts.filter((w) => w.category === 'Strength').length, minutes: 42 },
      ],
      planBreakdown: [
        { plan: 'plus_trial', count: state.users.filter((u) => u.subscriptionPlan === 'plus_trial').length },
        { plan: 'plus_monthly', count: state.users.filter((u) => u.subscriptionPlan === 'plus_monthly').length },
        { plan: 'pro_monthly', count: state.users.filter((u) => u.subscriptionPlan === 'pro_monthly').length },
      ],
      users: state.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        handle: u.handle,
        role: u.role,
        status: u.status,
        fitness_level: u.fitnessLevel,
        subscription_plan: u.subscriptionPlan,
        subscription_price_inr: u.subscriptionPriceInr,
        trial_ends_at: u.trialEndsAt,
        fitbit_connected: u.fitbitConnected ? 1 : 0,
        last_sync_at: u.lastSyncAt,
        created_at: u.createdAt,
        workout_count: state.workouts.filter((w) => w.user_id === u.id).length,
        weekly_minutes: 130,
      })),
      recentPosts: state.posts.map((p) => ({
        id: p.id,
        user_id: p.user_id,
        caption: p.caption,
        milestone_label: p.milestone_label,
        cheers_count: p.cheers_count,
        created_at: p.created_at,
        author_name: p.author_name,
        author_handle: p.author_handle,
      })),
      upiMerchant: {
        vpa: state.merchantVpa,
        name: state.merchantName,
        envLocked: false,
      },
      upiPayments: state.upiPayments.map((p) => {
        const owner = state.users.find((u) => u.id === p.user_id);
        return {
          ...p,
          user_name: owner?.name || 'Athlete',
          user_email: owner?.email || '',
          user_handle: owner?.handle || 'athlete',
        };
      }),
      systemStatus: {
        geminiConfigured: false,
        fitbitConfigured: false,
        envPasscodeActive: false,
      },
    };
    return overview as T;
  }

  if (cleanPath === '/api/admin/upi/config' && method === 'PATCH') {
    state.merchantVpa = String(body.vpa || state.merchantVpa).trim();
    state.merchantName = String(body.name || state.merchantName).trim();
    saveState(state);
    return { ok: true, upiMerchant: { vpa: state.merchantVpa, name: state.merchantName, envLocked: false } } as T;
  }

  if (cleanPath.startsWith('/api/admin/upi/payments/') && method === 'PATCH') {
    const id = cleanPath.replace('/api/admin/upi/payments/', '');
    const status = String(body.status || 'confirmed') as UpiPaymentRecord['status'];
    const p = state.upiPayments.find((item) => item.id === id);
    if (p) {
      p.status = status;
      const u = state.users.find((usr) => usr.id === p.user_id);
      if (u) {
        u.subscriptionPlan = status === 'flagged' ? 'cancelled' : p.plan;
        u.subscriptionPriceInr = status === 'flagged' ? 0 : p.amount_inr;
      }
      saveState(state);
    }
    return { ok: true } as T;
  }

  return { ok: true } as T;
}
