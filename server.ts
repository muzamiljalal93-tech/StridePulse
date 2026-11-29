import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { addDaysIso, db, hashSecret, isoDateOffset, verifySecret } from './server/db.ts';

interface UserRow {
  id: string;
  email: string;
  name: string;
  handle: string;
  password_hash: string;
  role: string;
  status: string;
  fitness_level: string;
  ui_density: string;
  daily_step_goal: number;
  daily_calorie_goal: number;
  daily_active_minutes_goal: number;
  subscription_plan: string;
  trial_ends_at: string;
  subscription_price_inr: number;
  avatar_url: string;
  apple_sync_token: string;
  fitbit_connected: number;
  fitbit_access_token: string | null;
  fitbit_refresh_token: string | null;
  fitbit_user_id: string | null;
  last_sync_at: string | null;
  created_at: string;
}

interface AuthedRequest extends Request {
  user?: UserRow;
  sessionToken?: string;
  isAdminSession?: boolean;
}

const SESSION_COOKIE = 'stridepulse_sid';
const FITBIT_STATE_COOKIE = 'stridepulse_fitbit_state';
const PORT = Number(process.env.PORT || 3000);

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      result[k] = decodeURIComponent(v);
    } catch {
      result[k] = v;
    }
  }
  return result;
}

function setIframeSafeCookie(res: Response, name: string, value: string, maxAgeSeconds: number): void {
  const cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append('Set-Cookie', cookie);
}

function clearIframeSafeCookie(res: Response, name: string): void {
  const cookie = `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append('Set-Cookie', cookie);
}

function sanitizeUser(u: UserRow) {
  const trialMs = new Date(u.trial_ends_at).getTime() - Date.now();
  const trialDaysRemaining = Math.max(0, Math.ceil(trialMs / (1000 * 60 * 60 * 24)));
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    handle: u.handle,
    role: u.role,
    status: u.status,
    fitnessLevel: u.fitness_level,
    uiDensity: u.ui_density,
    dailyStepGoal: u.daily_step_goal,
    dailyCalorieGoal: u.daily_calorie_goal,
    dailyActiveMinutesGoal: u.daily_active_minutes_goal,
    subscriptionPlan: u.subscription_plan,
    trialEndsAt: u.trial_ends_at,
    trialDaysRemaining,
    subscriptionPriceInr: u.subscription_price_inr,
    avatarUrl: u.avatar_url,
    appleSyncToken: u.apple_sync_token,
    fitbitConnected: Boolean(u.fitbit_connected),
    lastSyncAt: u.last_sync_at,
    createdAt: u.created_at,
  };
}

function createSessionForUser(res: Response, userId: string, isAdmin = false): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date().toISOString();
  const expiresAt = addDaysIso(30);
  db.prepare('INSERT INTO sessions (token, user_id, is_admin, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
    token,
    userId,
    isAdmin ? 1 : 0,
    expiresAt,
    now
  );
  setIframeSafeCookie(res, SESSION_COOKIE, token, 60 * 60 * 24 * 30);
  return token;
}

function getAppBaseUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getZoneFromHr(bpm: number): string {
  if (bpm < 115) return 'Zone 1 · Warm-up';
  if (bpm < 135) return 'Zone 2 · Aerobic';
  if (bpm < 155) return 'Zone 3 · Tempo';
  if (bpm < 172) return 'Zone 4 · Threshold';
  return 'Zone 5 · Peak';
}

function isNonEmptyString(val: unknown, maxLen = 200): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function isValidIsoDate(d: unknown): d is string {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

const UPI_VPA_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/;
const UPI_UTR_RE = /^[A-Z0-9]{12,22}$/;
const VALID_UPI_APPS = ['any_upi', 'gpay', 'phonepe', 'paytm', 'bhim', 'vpa_collect'] as const;

interface UpiPaymentRow {
  id: string;
  user_id: string;
  plan: string;
  amount_inr: number;
  merchant_vpa: string;
  merchant_name: string;
  transaction_ref: string;
  upi_app: string;
  payer_vpa: string;
  utr_number: string | null;
  status: string;
  verified_at: string | null;
  created_at: string;
}

function getMerchantUpiConfig(): { vpa: string; name: string; envLocked: boolean } {
  const envVpa = process.env.UPI_MERCHANT_VPA?.trim();
  const envName = process.env.UPI_MERCHANT_NAME?.trim();
  if (envVpa && UPI_VPA_RE.test(envVpa)) {
    return {
      vpa: envVpa,
      name: envName || 'StridePulse',
      envLocked: true,
    };
  }
  const vpaRow = db
    .prepare("SELECT value FROM app_settings WHERE key = 'upi_merchant_vpa'")
    .get() as { value: string } | undefined;
  const nameRow = db
    .prepare("SELECT value FROM app_settings WHERE key = 'upi_merchant_name'")
    .get() as { value: string } | undefined;
  return {
    vpa: vpaRow?.value && UPI_VPA_RE.test(vpaRow.value) ? vpaRow.value : 'stridepulse@upi',
    name: nameRow?.value?.trim() || envName || 'StridePulse',
    envLocked: false,
  };
}

function buildUpiIntentUri(params: {
  merchantVpa: string;
  merchantName: string;
  amountInr: number;
  transactionRef: string;
  note: string;
}): string {
  const query = new URLSearchParams({
    pa: params.merchantVpa,
    pn: params.merchantName,
    tr: params.transactionRef,
    tn: params.note,
    am: params.amountInr.toFixed(2),
    cu: 'INR',
  })
    .toString()
    .replace(/\+/g, '%20');
  return `upi://pay?${query}`;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  if (req.path === '/api/wearables/apple-health/webhook') {
    next();
    return;
  }
  const requestedWith = req.get('x-requested-with');
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  let originMatchesHost = false;
  if (origin && host) {
    try {
      originMatchesHost = new URL(origin).host === host;
    } catch {
      originMatchesHost = false;
    }
  }
  if (requestedWith === 'StridePulse' || originMatchesHost) {
    next();
    return;
  }
  res.status(403).json({ error: 'Cross-site request blocked.' });
}

function attachSession(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const cookies = parseCookies(req);
  const sid = cookies[SESSION_COOKIE];
  if (!sid) {
    next();
    return;
  }
  const row = db
    .prepare(
      `SELECT s.token, s.is_admin, s.expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(sid) as (UserRow & { token: string; is_admin: number; expires_at: string }) | undefined;

  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    if (row) db.prepare('DELETE FROM sessions WHERE token = ?').run(sid);
    next();
    return;
  }
  if (row.status === 'suspended') {
    next();
    return;
  }
  req.user = row;
  req.sessionToken = row.token;
  req.isAdminSession = Boolean(row.is_admin) || row.role === 'admin';
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in first.' });
    return;
  }
  if (!req.isAdminSession) {
    res.status(403).json({ error: 'Admin verification required.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', csrfProtection);
  app.use(attachSession);

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Auth routes
  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const claimedSetting = db
      .prepare("SELECT value FROM app_settings WHERE key = 'admin_passcode_hash'")
      .get() as { value: string } | undefined;

    res.json({
      user: req.user ? sanitizeUser(req.user) : null,
      isAdminUnlocked: Boolean(req.isAdminSession),
      needsFirstRunAdminClaim: !envPasscode && !claimedSetting,
      envPasscodeActive: Boolean(envPasscode),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, fitnessLevel } = req.body ?? {};
    if (!isNonEmptyString(name, 80) || !isNonEmptyString(email, 120) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const baseHandle =
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 14) || 'athlete';
    const handle = `${baseHandle}${crypto.randomInt(100, 999)}`;
    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const trialEnds = addDaysIso(30);
    const level = ['beginner', 'intermediate', 'athletic'].includes(fitnessLevel)
      ? fitnessLevel
      : 'intermediate';

    db.prepare(
      `INSERT INTO users (
        id, email, name, handle, password_hash, role, status, fitness_level,
        ui_density, daily_step_goal, daily_calorie_goal, daily_active_minutes_goal,
        subscription_plan, trial_ends_at, subscription_price_inr, avatar_url,
        apple_sync_token, last_sync_at, created_at
      ) VALUES (?, ?, ?, ?, ?, 'member', 'active', ?, ?, 8500, 550, 45, 'plus_trial', ?, 20, '', ?, ?, ?)`
    ).run(
      userId,
      cleanEmail,
      name.trim(),
      handle,
      hashSecret(password),
      level,
      level === 'beginner' ? 'gentle' : 'standard',
      trialEnds,
      `sp_watch_${crypto.randomBytes(12).toString('hex')}`,
      nowIso,
      nowIso
    );

    const today = isoDateOffset(0);
    db.prepare(
      `INSERT INTO daily_metrics (
        id, user_id, date, steps, active_minutes, calories_burned, resting_hr,
        hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
      ) VALUES (?, ?, ?, 0, 0, 0, 62, 60, 85, 500, 7.5, 'Manual', ?)`
    ).run(`${userId}_${today}`, userId, today, nowIso);

    createSessionForUser(res, userId, false);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRow;
    res.status(201).json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (!isNonEmptyString(email, 120) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as UserRow | undefined;
    if (!user || !verifySecret(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }
    createSessionForUser(res, user.id, user.role === 'admin');
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/demo-session', (_req, res) => {
    const demo = db.prepare('SELECT * FROM users WHERE id = ?').get('usr_alex') as UserRow | undefined;
    if (!demo) {
      res.status(404).json({ error: 'Demo athlete profile not found.' });
      return;
    }
    createSessionForUser(res, demo.id, false);
    res.json({ user: sanitizeUser(demo) });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    if (req.sessionToken) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
    }
    clearIframeSafeCookie(res, SESSION_COOKIE);
    res.json({ ok: true });
  });

  // Dashboard snapshot (cloud synced)
  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const days = clampInt(req.query.days, 7, 30, 14);
    const startDate = isoDateOffset(days - 1);

    const dailyMetrics = db
      .prepare('SELECT * FROM daily_metrics WHERE user_id = ? AND date >= ? ORDER BY date ASC')
      .all(user.id, startDate);

    const workouts = db
      .prepare('SELECT * FROM workouts WHERE user_id = ? ORDER BY date DESC, created_at DESC LIMIT 60')
      .all(user.id);

    const heartRateSamples = db
      .prepare('SELECT * FROM heart_rate_samples WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 30')
      .all(user.id);

    const recommendations = db
      .prepare('SELECT * FROM recommendations WHERE user_id = ? ORDER BY created_at DESC LIMIT 8')
      .all(user.id)
      .map((r: Record<string, unknown>) => ({
        ...r,
        exercises: JSON.parse(String(r.exercises_json || '[]')),
      }));

    res.json({
      user: sanitizeUser(user),
      dailyMetrics,
      workouts,
      heartRateSamples,
      recommendations,
    });
  });

  // Log workout (supports idempotent clientMutationId for offline queue replay)
  app.post('/api/workouts', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const {
      clientMutationId,
      date,
      title,
      category,
      durationMin,
      calories,
      avgHr,
      maxHr,
      intensity,
      source,
      notes,
      shareToFeed,
    } = req.body ?? {};

    if (!isNonEmptyString(title, 100)) {
      res.status(400).json({ error: 'Workout title is required.' });
      return;
    }

    const cleanDate = isValidIsoDate(date) ? date : isoDateOffset(0);
    const cleanCat = ['Running', 'Strength', 'Cycling', 'HIIT', 'Mobility', 'Swimming'].includes(category)
      ? category
      : 'Strength';
    const cleanIntensity = ['Low', 'Moderate', 'High'].includes(intensity) ? intensity : 'Moderate';
    const cleanSource = ['Manual', 'Apple Watch', 'Fitbit', 'BLE Sensor'].includes(source)
      ? source
      : 'Manual';
    const dur = clampInt(durationMin, 5, 360, 30);
    const cal = clampInt(calories, 20, 4000, Math.round(dur * 8.5));
    const aHr = clampInt(avgHr, 60, 210, 134);
    const mHr = clampInt(maxHr, aHr, 225, Math.min(205, aHr + 22));
    const cleanNotes = typeof notes === 'string' ? notes.trim().slice(0, 300) : '';
    const mutationKey = isNonEmptyString(clientMutationId, 80) ? clientMutationId.trim() : null;

    if (mutationKey) {
      const dup = db
        .prepare('SELECT * FROM workouts WHERE user_id = ? AND client_mutation_id = ?')
        .get(user.id, mutationKey);
      if (dup) {
        res.json({ workout: dup, deduplicated: true });
        return;
      }
    }

    const workoutId = `w_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO workouts (
        id, user_id, client_mutation_id, date, title, category, duration_min,
        calories, avg_hr, max_hr, intensity, source, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      workoutId,
      user.id,
      mutationKey,
      cleanDate,
      title.trim(),
      cleanCat,
      dur,
      cal,
      aHr,
      mHr,
      cleanIntensity,
      cleanSource,
      cleanNotes,
      nowIso
    );

    // Upsert daily metrics
    const estimatedSteps = cleanCat === 'Running' ? dur * 145 : cleanCat === 'HIIT' ? dur * 70 : dur * 35;
    db.prepare(
      `INSERT INTO daily_metrics (
        id, user_id, date, steps, active_minutes, calories_burned,
        resting_hr, hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 59, 64, 84, 500, 7.5, ?, ?)
      ON CONFLICT(user_id, date) DO UPDATE SET
        steps = steps + excluded.steps,
        active_minutes = active_minutes + excluded.active_minutes,
        calories_burned = calories_burned + excluded.calories_burned,
        updated_at = excluded.updated_at`
    ).run(`${user.id}_${cleanDate}`, user.id, cleanDate, estimatedSteps, dur, cal, cleanSource, nowIso);

    db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(nowIso, user.id);

    if (shareToFeed) {
      const postId = `post_${crypto.randomBytes(8).toString('hex')}`;
      db.prepare(
        `INSERT INTO social_posts (id, user_id, workout_id, caption, milestone_label, cheers_count, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`
      ).run(
        postId,
        user.id,
        workoutId,
        `Logged ${title.trim()} (${dur} min · ${cal} kcal · Avg ${aHr} bpm).`,
        `${cleanCat} Session`,
        nowIso
      );
    }

    const created = db.prepare('SELECT * FROM workouts WHERE id = ?').get(workoutId);
    res.status(201).json({ workout: created });
  });

  app.delete('/api/workouts/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const workout = db
      .prepare('SELECT * FROM workouts WHERE id = ? AND user_id = ?')
      .get(req.params.id, user.id) as { id: string; date: string; duration_min: number; calories: number } | undefined;

    if (!workout) {
      res.status(404).json({ error: 'Workout not found.' });
      return;
    }

    db.prepare('DELETE FROM workouts WHERE id = ? AND user_id = ?').run(workout.id, user.id);
    db.prepare(
      `UPDATE daily_metrics
       SET active_minutes = MAX(0, active_minutes - ?),
           calories_burned = MAX(0, calories_burned - ?),
           updated_at = ?
       WHERE user_id = ? AND date = ?`
    ).run(workout.duration_min, workout.calories, new Date().toISOString(), user.id, workout.date);

    res.json({ ok: true });
  });

  // Update daily metrics (hydration, steps, sleep, resting HR)
  app.post('/api/daily-metrics', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { date, addWaterMl, steps, sleepHours, restingHr, recoveryScore } = req.body ?? {};
    const cleanDate = isValidIsoDate(date) ? date : isoDateOffset(0);
    const nowIso = new Date().toISOString();

    const existing = db
      .prepare('SELECT * FROM daily_metrics WHERE user_id = ? AND date = ?')
      .get(user.id, cleanDate) as Record<string, number> | undefined;

    const nextWater = clampInt(
      (existing?.water_ml ?? 0) + clampInt(addWaterMl, -2000, 3000, 0),
      0,
      8000,
      2000
    );
    const nextSteps = steps !== undefined ? clampInt(steps, 0, 80000, existing?.steps ?? 0) : (existing?.steps ?? 0);
    const nextSleep =
      sleepHours !== undefined
        ? Math.max(0, Math.min(16, Number(sleepHours) || 7.5))
        : (existing?.sleep_hours ?? 7.5);
    const nextRhr = restingHr !== undefined ? clampInt(restingHr, 35, 130, 60) : (existing?.resting_hr ?? 60);
    const nextRec =
      recoveryScore !== undefined ? clampInt(recoveryScore, 10, 100, 82) : (existing?.recovery_score ?? 82);

    db.prepare(
      `INSERT INTO daily_metrics (
        id, user_id, date, steps, active_minutes, calories_burned, resting_hr,
        hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
      ) VALUES (?, ?, ?, ?, 0, 0, ?, 64, ?, ?, ?, 'Manual', ?)
      ON CONFLICT(user_id, date) DO UPDATE SET
        steps = excluded.steps,
        resting_hr = excluded.resting_hr,
        recovery_score = excluded.recovery_score,
        water_ml = excluded.water_ml,
        sleep_hours = excluded.sleep_hours,
        updated_at = excluded.updated_at`
    ).run(`${user.id}_${cleanDate}`, user.id, cleanDate, nextSteps, nextRhr, nextRec, nextWater, nextSleep, nowIso);

    db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(nowIso, user.id);
    const updated = db.prepare('SELECT * FROM daily_metrics WHERE user_id = ? AND date = ?').get(user.id, cleanDate);
    res.json({ metric: updated });
  });

  // Cloud Backup Export & Restore
  app.get('/api/backup/export', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const dailyMetrics = db.prepare('SELECT * FROM daily_metrics WHERE user_id = ? ORDER BY date ASC').all(user.id);
    const workouts = db.prepare('SELECT * FROM workouts WHERE user_id = ? ORDER BY date DESC').all(user.id);
    const recommendations = db.prepare('SELECT * FROM recommendations WHERE user_id = ?').all(user.id);
    res.json({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profile: sanitizeUser(user),
      dailyMetrics,
      workouts,
      recommendations,
    });
  });

  app.post('/api/backup/restore', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { workouts, dailyMetrics } = req.body ?? {};
    if (!Array.isArray(workouts) && !Array.isArray(dailyMetrics)) {
      res.status(400).json({ error: 'Invalid backup payload.' });
      return;
    }

    let restoredWorkouts = 0;
    let restoredDays = 0;
    const nowIso = new Date().toISOString();

    if (Array.isArray(workouts)) {
      const insertW = db.prepare(
        `INSERT OR IGNORE INTO workouts (
          id, user_id, date, title, category, duration_min, calories,
          avg_hr, max_hr, intensity, source, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of workouts.slice(0, 200)) {
        if (!item || !isNonEmptyString(item.title, 100) || !isValidIsoDate(item.date)) continue;
        const wid = isNonEmptyString(item.id, 60) ? `${user.id}_${item.id}` : `w_${crypto.randomBytes(6).toString('hex')}`;
        insertW.run(
          wid,
          user.id,
          item.date,
          item.title.trim(),
          ['Running', 'Strength', 'Cycling', 'HIIT', 'Mobility', 'Swimming'].includes(item.category)
            ? item.category
            : 'Strength',
          clampInt(item.duration_min ?? item.durationMin, 5, 360, 30),
          clampInt(item.calories, 20, 4000, 250),
          clampInt(item.avg_hr ?? item.avgHr, 60, 210, 130),
          clampInt(item.max_hr ?? item.maxHr, 80, 225, 160),
          ['Low', 'Moderate', 'High'].includes(item.intensity) ? item.intensity : 'Moderate',
          'Manual',
          typeof item.notes === 'string' ? item.notes.slice(0, 300) : '',
          nowIso
        );
        restoredWorkouts++;
      }
    }

    if (Array.isArray(dailyMetrics)) {
      const upsertM = db.prepare(
        `INSERT INTO daily_metrics (
          id, user_id, date, steps, active_minutes, calories_burned, resting_hr,
          hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Manual', ?)
        ON CONFLICT(user_id, date) DO UPDATE SET
          steps = MAX(steps, excluded.steps),
          active_minutes = MAX(active_minutes, excluded.active_minutes),
          calories_burned = MAX(calories_burned, excluded.calories_burned),
          updated_at = excluded.updated_at`
      );
      for (const m of dailyMetrics.slice(0, 90)) {
        if (!m || !isValidIsoDate(m.date)) continue;
        upsertM.run(
          `${user.id}_${m.date}`,
          user.id,
          m.date,
          clampInt(m.steps, 0, 80000, 0),
          clampInt(m.active_minutes ?? m.activeMinutes, 0, 600, 0),
          clampInt(m.calories_burned ?? m.caloriesBurned, 0, 6000, 0),
          clampInt(m.resting_hr ?? m.restingHr, 35, 130, 60),
          clampInt(m.hrv_ms ?? m.hrvMs, 15, 200, 60),
          clampInt(m.recovery_score ?? m.recoveryScore, 10, 100, 80),
          clampInt(m.water_ml ?? m.waterMl, 0, 8000, 1800),
          Math.max(0, Math.min(16, Number(m.sleep_hours ?? m.sleepHours) || 7.2)),
          nowIso
        );
        restoredDays++;
      }
    }

    db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(nowIso, user.id);
    res.json({ ok: true, restoredWorkouts, restoredDays });
  });

  // Personalized AI Workout Recommendations (Server-side Gemini API)
  app.post('/api/recommendations/generate', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.user!;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to generate AI recommendations.',
      });
      return;
    }

    const focusArea = isNonEmptyString(req.body?.focus, 60) ? req.body.focus.trim() : 'Balanced Performance';
    const availableMinutes = clampInt(req.body?.availableMinutes, 15, 90, 40);

    const recentWorkouts = db
      .prepare('SELECT date, title, category, duration_min, calories, avg_hr, intensity FROM workouts WHERE user_id = ? ORDER BY date DESC LIMIT 7')
      .all(user.id);
    const recentMetrics = db
      .prepare('SELECT date, steps, active_minutes, resting_hr, hrv_ms, recovery_score, sleep_hours FROM daily_metrics WHERE user_id = ? ORDER BY date DESC LIMIT 7')
      .all(user.id);

    try {
      const prompt = `Create 2 personalized workout recommendations for an athlete with these real metrics:
- Fitness Level: ${user.fitness_level}
- Focus Preference: ${focusArea}
- Available Time: ~${availableMinutes} minutes
- Recent 7-day Workouts: ${JSON.stringify(recentWorkouts)}
- Recent 7-day Recovery/Activity Metrics: ${JSON.stringify(recentMetrics)}

Tailor intensity, target heart rate zone, and exercise volume directly to their recent recovery score, resting heart rate, and category balance.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an evidence-based sports physiologist and strength & conditioning coach. Keep workout names crisp, practical, and accessible for the athlete level.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING, description: 'One of Running, Strength, Cycling, HIIT, Mobility, Swimming' },
                durationMin: { type: Type.INTEGER },
                intensity: { type: Type.STRING, description: 'One of Low, Moderate, High' },
                targetHrZone: { type: Type.STRING },
                rationale: { type: Type.STRING },
                exercises: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      sets: { type: Type.STRING },
                      rest: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '[]').trim());
      if (!Array.isArray(parsed) || parsed.length === 0) {
        res.status(502).json({ error: 'Recommendation engine returned an empty plan. Please try again.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const insertRec = db.prepare(
        `INSERT INTO recommendations (
          id, user_id, title, category, duration_min, intensity, target_hr_zone,
          rationale, exercises_json, completed, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      );

      const createdList = [];
      for (const rec of parsed.slice(0, 3)) {
        const rid = `rec_${crypto.randomBytes(8).toString('hex')}`;
        const cat = ['Running', 'Strength', 'Cycling', 'HIIT', 'Mobility', 'Swimming'].includes(rec.category)
          ? rec.category
          : 'Strength';
        const inten = ['Low', 'Moderate', 'High'].includes(rec.intensity) ? rec.intensity : 'Moderate';
        const dur = clampInt(rec.durationMin, 10, 120, availableMinutes);
        const exercises = Array.isArray(rec.exercises) ? rec.exercises.slice(0, 8) : [];

        insertRec.run(
          rid,
          user.id,
          String(rec.title || 'Personalized Training Session').slice(0, 100),
          cat,
          dur,
          inten,
          String(rec.targetHrZone || 'Zone 2–3 (125–148 bpm)').slice(0, 60),
          String(rec.rationale || 'Adapted to your recent activity and recovery metrics.').slice(0, 320),
          JSON.stringify(exercises),
          nowIso
        );
        createdList.push({
          id: rid,
          title: String(rec.title || 'Personalized Training Session').slice(0, 100),
          category: cat,
          duration_min: dur,
          intensity: inten,
          target_hr_zone: String(rec.targetHrZone || 'Zone 2–3 (125–148 bpm)').slice(0, 60),
          rationale: String(rec.rationale || 'Adapted to your recent activity and recovery metrics.').slice(0, 320),
          exercises,
          completed: 0,
          created_at: nowIso,
        });
      }

      res.status(201).json({ recommendations: createdList });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate recommendations.';
      res.status(502).json({ error: msg });
    }
  });

  app.patch('/api/recommendations/:id/complete', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const rec = db
      .prepare('SELECT * FROM recommendations WHERE id = ? AND user_id = ?')
      .get(req.params.id, user.id) as
      | {
          id: string;
          title: string;
          category: string;
          duration_min: number;
          intensity: string;
        }
      | undefined;

    if (!rec) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }

    db.prepare('UPDATE recommendations SET completed = 1 WHERE id = ?').run(rec.id);
    const today = isoDateOffset(0);
    const nowIso = new Date().toISOString();
    const wid = `w_${crypto.randomBytes(8).toString('hex')}`;
    const estCalories = Math.round(rec.duration_min * (rec.intensity === 'High' ? 10 : rec.intensity === 'Moderate' ? 7.5 : 4.5));
    const estHr = rec.intensity === 'High' ? 156 : rec.intensity === 'Moderate' ? 136 : 110;

    db.prepare(
      `INSERT INTO workouts (
        id, user_id, date, title, category, duration_min, calories,
        avg_hr, max_hr, intensity, source, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Manual', 'Completed from personalized plan', ?)`
    ).run(wid, user.id, today, rec.title, rec.category, rec.duration_min, estCalories, estHr, estHr + 18, rec.intensity, nowIso);

    db.prepare(
      `INSERT INTO daily_metrics (
        id, user_id, date, steps, active_minutes, calories_burned,
        resting_hr, hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 58, 65, 85, 500, 7.5, 'Manual', ?)
      ON CONFLICT(user_id, date) DO UPDATE SET
        active_minutes = active_minutes + excluded.active_minutes,
        calories_burned = calories_burned + excluded.calories_burned,
        updated_at = excluded.updated_at`
    ).run(`${user.id}_${today}`, user.id, today, rec.duration_min * 75, rec.duration_min, estCalories, nowIso);

    res.json({ ok: true, workoutId: wid });
  });

  // Wearables: Status, Fitbit OAuth, Web Bluetooth HR stream, Apple Watch / HealthKit import & webhook
  app.get('/api/wearables/status', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const baseUrl = getAppBaseUrl(req);
    const fitbitConfigured = Boolean(process.env.FITBIT_CLIENT_ID && process.env.FITBIT_CLIENT_SECRET);
    res.json({
      fitbitConfigured,
      fitbitConnected: Boolean(user.fitbit_connected),
      fitbitUserId: user.fitbit_user_id,
      fitbitCallbackUrl: `${baseUrl}/auth/fitbit/callback`,
      appleWebhookUrl: `${baseUrl}/api/wearables/apple-health/webhook`,
      appleSyncToken: user.apple_sync_token,
      lastSyncAt: user.last_sync_at,
    });
  });

  app.get('/api/wearables/fitbit/auth-url', requireAuth, (req: AuthedRequest, res) => {
    const clientId = process.env.FITBIT_CLIENT_ID;
    const clientSecret = process.env.FITBIT_CLIENT_SECRET;
    const baseUrl = getAppBaseUrl(req);
    const redirectUri = `${baseUrl}/auth/fitbit/callback`;

    if (!clientId || !clientSecret) {
      res.json({
        configured: false,
        callbackUrl: redirectUri,
        message: 'Fitbit OAuth credentials (FITBIT_CLIENT_ID, FITBIT_CLIENT_SECRET) are not configured in server secrets yet.',
      });
      return;
    }

    const state = `${req.user!.id}.${crypto.randomBytes(16).toString('hex')}`;
    setIframeSafeCookie(res, FITBIT_STATE_COOKIE, state, 600);

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'activity heartrate profile sleep',
      state,
      expires_in: '2592000',
    });

    res.json({
      configured: true,
      url: `https://www.fitbit.com/oauth2/authorize?${params.toString()}`,
    });
  });

  app.get(['/auth/fitbit/callback', '/auth/fitbit/callback/'], async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const cookies = parseCookies(req);
    const savedState = cookies[FITBIT_STATE_COOKIE];

    if (!code || !state || !savedState || state !== savedState) {
      res.status(400).send('<html><body><p>Invalid Fitbit OAuth state or missing authorization code.</p></body></html>');
      return;
    }

    const userId = state.split('.')[0];
    const clientId = process.env.FITBIT_CLIENT_ID || '';
    const clientSecret = process.env.FITBIT_CLIENT_SECRET || '';
    const redirectUri = `${getAppBaseUrl(req)}/auth/fitbit/callback`;

    try {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const tokenRes = await fetch('https://api.fitbit.com/oauth2/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: clientId,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code,
        }).toString(),
      });

      if (!tokenRes.ok) {
        const errBody = await tokenRes.text();
        res.status(502).send(`<html><body><p>Fitbit token exchange failed: ${errBody.replace(/</g, '&lt;')}</p></body></html>`);
        return;
      }

      const tokenData = (await tokenRes.json()) as {
        access_token: string;
        refresh_token?: string;
        user_id?: string;
      };

      db.prepare(
        `UPDATE users
         SET fitbit_connected = 1,
             fitbit_access_token = ?,
             fitbit_refresh_token = ?,
             fitbit_user_id = ?,
             last_sync_at = ?
         WHERE id = ?`
      ).run(
        tokenData.access_token,
        tokenData.refresh_token || null,
        tokenData.user_id || null,
        new Date().toISOString(),
        userId
      );

      clearIframeSafeCookie(res, FITBIT_STATE_COOKIE);
      res.send(`<!doctype html><html><body style="font-family:sans-serif;padding:24px;">
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'FITBIT_OAUTH_SUCCESS' }, '*');
            window.close();
          } else {
            window.location.href = '/';
          }
        </script>
        <p>Fitbit connected successfully. You can close this window.</p>
      </body></html>`);
    } catch {
      res.status(500).send('<html><body><p>Unexpected error completing Fitbit connection.</p></body></html>');
    }
  });

  app.post('/api/wearables/fitbit/sync', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!user.fitbit_connected || !user.fitbit_access_token) {
      res.status(400).json({ error: 'Fitbit is not connected yet.' });
      return;
    }

    const today = isoDateOffset(0);
    try {
      const [actRes, hrRes] = await Promise.all([
        fetch(`https://api.fitbit.com/1/user/-/activities/date/${today}.json`, {
          headers: { Authorization: `Bearer ${user.fitbit_access_token}` },
        }),
        fetch(`https://api.fitbit.com/1/user/-/activities/heart/date/${today}/1d.json`, {
          headers: { Authorization: `Bearer ${user.fitbit_access_token}` },
        }),
      ]);

      if (!actRes.ok) {
        res.status(502).json({ error: 'Fitbit API rejected the sync request. Try reconnecting your Fitbit account.' });
        return;
      }

      const actJson = (await actRes.json()) as {
        summary?: { steps?: number; caloriesOut?: number; fairlyActiveMinutes?: number; veryActiveMinutes?: number };
      };
      const hrJson = hrRes.ok
        ? ((await hrRes.json()) as {
            'activities-heart'?: Array<{ value?: { restingHeartRate?: number } }>;
          })
        : null;

      const steps = clampInt(actJson.summary?.steps, 0, 100000, 0);
      const activeMinutes = clampInt(
        (actJson.summary?.fairlyActiveMinutes ?? 0) + (actJson.summary?.veryActiveMinutes ?? 0),
        0,
        600,
        0
      );
      const calories = clampInt(actJson.summary?.caloriesOut, 0, 8000, 0);
      const restingHr = clampInt(hrJson?.['activities-heart']?.[0]?.value?.restingHeartRate, 35, 130, 60);
      const nowIso = new Date().toISOString();

      db.prepare(
        `INSERT INTO daily_metrics (
          id, user_id, date, steps, active_minutes, calories_burned, resting_hr,
          hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 64, 85, 1800, 7.5, 'Fitbit', ?)
        ON CONFLICT(user_id, date) DO UPDATE SET
          steps = excluded.steps,
          active_minutes = excluded.active_minutes,
          calories_burned = excluded.calories_burned,
          resting_hr = excluded.resting_hr,
          source = 'Fitbit',
          updated_at = excluded.updated_at`
      ).run(`${user.id}_${today}`, user.id, today, steps, activeMinutes, calories, restingHr, nowIso);

      db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(nowIso, user.id);
      res.json({ ok: true, synced: { date: today, steps, activeMinutes, calories, restingHr } });
    } catch {
      res.status(502).json({ error: 'Could not reach Fitbit servers.' });
    }
  });

  app.post('/api/wearables/fitbit/disconnect', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(
      'UPDATE users SET fitbit_connected = 0, fitbit_access_token = NULL, fitbit_refresh_token = NULL, fitbit_user_id = NULL WHERE id = ?'
    ).run(req.user!.id);
    res.json({ ok: true });
  });

  app.post('/api/wearables/ble-sample', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const bpm = clampInt(req.body?.bpm, 35, 230, 0);
    if (bpm === 0) {
      res.status(400).json({ error: 'Valid heart rate BPM required.' });
      return;
    }
    const zone = getZoneFromHr(bpm);
    const nowIso = new Date().toISOString();
    const id = `hr_${crypto.randomBytes(8).toString('hex')}`;
    db.prepare('INSERT INTO heart_rate_samples (id, user_id, bpm, zone, source, recorded_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      user.id,
      bpm,
      zone,
      'BLE Sensor',
      nowIso
    );
    db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(nowIso, user.id);
    res.status(201).json({ sample: { id, bpm, zone, source: 'BLE Sensor', recorded_at: nowIso } });
  });

  // Apple Watch / Apple Health import (CSV / XML parsed client-side)
  app.post('/api/wearables/apple-health/import', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { records } = req.body ?? {};
    if (!Array.isArray(records) || records.length === 0) {
      res.status(400).json({ error: 'No Apple Health workout or activity records provided.' });
      return;
    }
    const nowIso = new Date().toISOString();
    let importedCount = 0;

    const insertW = db.prepare(
      `INSERT INTO workouts (
        id, user_id, date, title, category, duration_min, calories,
        avg_hr, max_hr, intensity, source, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Apple Watch', ?, ?)`
    );

    for (const rec of records.slice(0, 100)) {
      if (!rec || !isValidIsoDate(rec.date)) continue;
      const dur = clampInt(rec.durationMin, 5, 360, 30);
      const cal = clampInt(rec.calories, 15, 3500, dur * 7);
      const avgHr = clampInt(rec.avgHr, 60, 210, 132);
      const cat = ['Running', 'Strength', 'Cycling', 'HIIT', 'Mobility', 'Swimming'].includes(rec.category)
        ? rec.category
        : 'Running';
      insertW.run(
        `w_${crypto.randomBytes(8).toString('hex')}`,
        user.id,
        rec.date,
        isNonEmptyString(rec.title, 90) ? rec.title.trim() : `Apple Watch ${cat}`,
        cat,
        dur,
        cal,
        avgHr,
        Math.min(215, avgHr + 18),
        avgHr >= 145 ? 'High' : avgHr >= 120 ? 'Moderate' : 'Low',
        'Imported from Apple Health',
        nowIso
      );

      db.prepare(
        `INSERT INTO daily_metrics (
          id, user_id, date, steps, active_minutes, calories_burned, resting_hr,
          hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 65, 84, 2000, 7.5, 'Apple Watch', ?)
        ON CONFLICT(user_id, date) DO UPDATE SET
          steps = MAX(steps, excluded.steps),
          active_minutes = active_minutes + excluded.active_minutes,
          calories_burned = calories_burned + excluded.calories_burned,
          source = 'Apple Watch',
          updated_at = excluded.updated_at`
      ).run(
        `${user.id}_${rec.date}`,
        user.id,
        rec.date,
        clampInt(rec.steps, 0, 80000, dur * 95),
        dur,
        cal,
        clampInt(rec.restingHr, 38, 120, 58),
        nowIso
      );

      importedCount++;
    }

    db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(nowIso, user.id);
    res.json({ ok: true, importedCount });
  });

  // Apple Watch iOS Shortcuts Webhook (Bearer apple_sync_token)
  app.post('/api/wearables/apple-health/webhook', (req, res) => {
    const authHeader = req.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Missing Apple sync Bearer token.' });
      return;
    }
    const user = db.prepare('SELECT * FROM users WHERE apple_sync_token = ?').get(token) as UserRow | undefined;
    if (!user) {
      res.status(401).json({ error: 'Invalid sync token.' });
      return;
    }

    const today = isValidIsoDate(req.body?.date) ? req.body.date : isoDateOffset(0);
    const steps = clampInt(req.body?.steps, 0, 100000, 0);
    const activeMinutes = clampInt(req.body?.activeMinutes, 0, 600, 0);
    const calories = clampInt(req.body?.calories, 0, 8000, 0);
    const restingHr = clampInt(req.body?.restingHr, 35, 130, 59);
    const latestHr = clampInt(req.body?.heartRateBpm, 0, 230, 0);
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO daily_metrics (
        id, user_id, date, steps, active_minutes, calories_burned, resting_hr,
        hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 65, 86, 2000, 7.6, 'Apple Watch', ?)
      ON CONFLICT(user_id, date) DO UPDATE SET
        steps = MAX(steps, excluded.steps),
        active_minutes = MAX(active_minutes, excluded.active_minutes),
        calories_burned = MAX(calories_burned, excluded.calories_burned),
        resting_hr = excluded.resting_hr,
        source = 'Apple Watch',
        updated_at = excluded.updated_at`
    ).run(`${user.id}_${today}`, user.id, today, steps, activeMinutes, calories, restingHr, nowIso);

    if (latestHr >= 35) {
      db.prepare('INSERT INTO heart_rate_samples (id, user_id, bpm, zone, source, recorded_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        `hr_${crypto.randomBytes(8).toString('hex')}`,
        user.id,
        latestHr,
        getZoneFromHr(latestHr),
        'Apple Watch',
        nowIso
      );
    }

    db.prepare('UPDATE users SET last_sync_at = ? WHERE id = ?').run(nowIso, user.id);
    res.json({ ok: true, date: today });
  });

  // Social Feed & Friends Leaderboard
  app.get('/api/social/feed', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const posts = db
      .prepare(
        `SELECT p.*, u.name AS author_name, u.handle AS author_handle, u.avatar_url AS author_avatar,
                EXISTS(SELECT 1 FROM social_cheers c WHERE c.post_id = p.id AND c.user_id = ?) AS cheered_by_me
         FROM social_posts p
         JOIN users u ON u.id = p.user_id
         WHERE u.status = 'active'
         ORDER BY p.created_at DESC
         LIMIT 25`
      )
      .all(user.id);
    res.json({ posts });
  });

  app.post('/api/social/posts', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { caption, milestoneLabel } = req.body ?? {};
    if (!isNonEmptyString(caption, 280)) {
      res.status(400).json({ error: 'Share caption is required (max 280 chars).' });
      return;
    }
    const id = `post_${crypto.randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const milestone = isNonEmptyString(milestoneLabel, 40) ? milestoneLabel.trim() : 'Daily Milestone';
    db.prepare(
      'INSERT INTO social_posts (id, user_id, caption, milestone_label, cheers_count, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    ).run(id, user.id, caption.trim(), milestone, nowIso);
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/social/posts/:id/cheer', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const postId = req.params.id;
    const existing = db
      .prepare('SELECT 1 FROM social_cheers WHERE post_id = ? AND user_id = ?')
      .get(postId, user.id);

    if (existing) {
      db.prepare('DELETE FROM social_cheers WHERE post_id = ? AND user_id = ?').run(postId, user.id);
      db.prepare('UPDATE social_posts SET cheers_count = MAX(0, cheers_count - 1) WHERE id = ?').run(postId);
      res.json({ cheered: false });
    } else {
      db.prepare('INSERT INTO social_cheers (post_id, user_id) VALUES (?, ?)').run(postId, user.id);
      db.prepare('UPDATE social_posts SET cheers_count = cheers_count + 1 WHERE id = ?').run(postId);
      res.json({ cheered: true });
    }
  });

  app.get('/api/social/leaderboard', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const period = req.query.period === 'alltime' ? 'alltime' : 'weekly';
    const sinceDate = period === 'weekly' ? isoDateOffset(6) : '2000-01-01';

    const rows = db
      .prepare(
        `SELECT
           u.id, u.name, u.handle, u.avatar_url, u.fitness_level,
           COALESCE(SUM(dm.active_minutes), 0) AS total_minutes,
           COALESCE(SUM(dm.calories_burned), 0) AS total_calories,
           COALESCE(SUM(dm.steps), 0) AS total_steps,
           COUNT(DISTINCT CASE WHEN dm.active_minutes >= 20 THEN dm.date END) AS active_days,
           EXISTS(SELECT 1 FROM friendships f WHERE f.user_id = ? AND f.friend_id = u.id) AS is_friend
         FROM users u
         LEFT JOIN daily_metrics dm ON dm.user_id = u.id AND dm.date >= ?
         WHERE u.status = 'active'
         GROUP BY u.id
         ORDER BY total_minutes DESC, total_calories DESC`
      )
      .all(user.id, sinceDate);

    res.json({ leaderboard: rows });
  });

  app.post('/api/social/friends', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const rawHandle = typeof req.body?.handle === 'string' ? req.body.handle.trim().replace(/^@/, '').toLowerCase() : '';
    if (!rawHandle) {
      res.status(400).json({ error: 'Friend handle is required.' });
      return;
    }
    const target = db.prepare('SELECT id, name, handle FROM users WHERE handle = ?').get(rawHandle) as
      | { id: string; name: string; handle: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: `No athlete found with handle @${rawHandle}.` });
      return;
    }
    if (target.id === user.id) {
      res.status(400).json({ error: 'You cannot add yourself as a friend.' });
      return;
    }
    db.prepare('INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)').run(
      user.id,
      target.id,
      new Date().toISOString()
    );
    res.json({ ok: true, friend: target });
  });

  // Profile, Accessibility & Subscription
  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const {
      name,
      fitnessLevel,
      uiDensity,
      dailyStepGoal,
      dailyCalorieGoal,
      dailyActiveMinutesGoal,
    } = req.body ?? {};

    const nextName = isNonEmptyString(name, 80) ? name.trim() : user.name;
    const nextLevel = ['beginner', 'intermediate', 'athletic'].includes(fitnessLevel)
      ? fitnessLevel
      : user.fitness_level;
    const nextDensity = ['gentle', 'standard', 'detailed'].includes(uiDensity) ? uiDensity : user.ui_density;
    const nextSteps = clampInt(dailyStepGoal, 2000, 40000, user.daily_step_goal);
    const nextCal = clampInt(dailyCalorieGoal, 150, 3000, user.daily_calorie_goal);
    const nextMins = clampInt(dailyActiveMinutesGoal, 10, 240, user.daily_active_minutes_goal);

    db.prepare(
      `UPDATE users
       SET name = ?, fitness_level = ?, ui_density = ?,
           daily_step_goal = ?, daily_calorie_goal = ?, daily_active_minutes_goal = ?
       WHERE id = ?`
    ).run(nextName, nextLevel, nextDensity, nextSteps, nextCal, nextMins, user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/subscription/update', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const plan = req.body?.plan;
    if (!['plus_trial', 'plus_monthly', 'pro_monthly', 'cancelled'].includes(plan)) {
      res.status(400).json({ error: 'Invalid subscription plan.' });
      return;
    }
    const price = plan === 'pro_monthly' ? 99 : plan === 'cancelled' ? 0 : 20;
    db.prepare('UPDATE users SET subscription_plan = ?, subscription_price_inr = ? WHERE id = ?').run(
      plan,
      price,
      user.id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
    res.json({ user: sanitizeUser(updated) });
  });

  app.get('/api/payments/upi/config', requireAuth, (req: AuthedRequest, res) => {
    const merchant = getMerchantUpiConfig();
    const recentPayments = db
      .prepare('SELECT * FROM upi_payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 8')
      .all(req.user!.id) as unknown as UpiPaymentRow[];

    res.json({
      merchantVpa: merchant.vpa,
      merchantName: merchant.name,
      recentPayments: recentPayments.map((p) => ({
        ...p,
        upi_uri: buildUpiIntentUri({
          merchantVpa: p.merchant_vpa,
          merchantName: p.merchant_name,
          amountInr: p.amount_inr,
          transactionRef: p.transaction_ref,
          note: `StridePulse ${p.plan === 'pro_monthly' ? 'Pro' : 'Plus'}`,
        }),
      })),
    });
  });

  app.post('/api/payments/upi/create', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { plan, upiApp, payerVpa } = req.body ?? {};
    if (plan !== 'plus_monthly' && plan !== 'pro_monthly') {
      res.status(400).json({ error: 'Select Plus (₹20/mo) or Pro Coach (₹99/mo) for UPI checkout.' });
      return;
    }

    const normalizedApp = VALID_UPI_APPS.includes(upiApp) ? upiApp : 'any_upi';
    const trimmedPayerVpa = typeof payerVpa === 'string' ? payerVpa.trim().toLowerCase() : '';
    if (trimmedPayerVpa && !UPI_VPA_RE.test(trimmedPayerVpa)) {
      res.status(400).json({ error: 'Enter a valid UPI ID (e.g., name@okaxis or 9876543210@ybl).' });
      return;
    }

    const amountInr = plan === 'pro_monthly' ? 99 : 20;
    const merchant = getMerchantUpiConfig();
    const id = `upi_${crypto.randomUUID().slice(0, 12)}`;
    const transactionRef = `SP${Date.now().toString(36).toUpperCase()}${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO upi_payments (
         id, user_id, plan, amount_inr, merchant_vpa, merchant_name,
         transaction_ref, upi_app, payer_vpa, status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(
      id,
      user.id,
      plan,
      amountInr,
      merchant.vpa,
      merchant.name,
      transactionRef,
      normalizedApp,
      trimmedPayerVpa,
      nowIso
    );

    const created = db
      .prepare('SELECT * FROM upi_payments WHERE id = ?')
      .get(id) as unknown as UpiPaymentRow;
    const upiUri = buildUpiIntentUri({
      merchantVpa: merchant.vpa,
      merchantName: merchant.name,
      amountInr,
      transactionRef,
      note: `StridePulse ${plan === 'pro_monthly' ? 'Pro Coach' : 'Plus'} Monthly`,
    });

    res.status(201).json({
      payment: { ...created, upi_uri: upiUri },
      upiUri,
    });
  });

  app.post('/api/payments/upi/verify', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { paymentId, utrNumber, payerVpa } = req.body ?? {};
    if (!isNonEmptyString(paymentId, 64)) {
      res.status(400).json({ error: 'Payment session ID is required.' });
      return;
    }

    const payment = db
      .prepare('SELECT * FROM upi_payments WHERE id = ? AND user_id = ?')
      .get(paymentId.trim(), user.id) as UpiPaymentRow | undefined;
    if (!payment) {
      res.status(404).json({ error: 'UPI payment session not found.' });
      return;
    }
    if (payment.status === 'flagged') {
      res.status(403).json({ error: 'This payment was flagged by billing review. Contact support or retry.' });
      return;
    }

    const normalizedUtr = typeof utrNumber === 'string' ? utrNumber.trim().toUpperCase() : '';
    if (!UPI_UTR_RE.test(normalizedUtr)) {
      res.status(400).json({ error: 'Enter the 12-to-22 character UPI Reference / UTR number from your UPI app.' });
      return;
    }

    const duplicate = db
      .prepare('SELECT id FROM upi_payments WHERE utr_number = ? AND id != ?')
      .get(normalizedUtr, payment.id);
    if (duplicate) {
      res.status(409).json({ error: 'This UTR / UPI reference number has already been used.' });
      return;
    }

    const trimmedPayerVpa = typeof payerVpa === 'string' ? payerVpa.trim().toLowerCase() : payment.payer_vpa;
    if (trimmedPayerVpa && !UPI_VPA_RE.test(trimmedPayerVpa)) {
      res.status(400).json({ error: 'Enter a valid UPI ID (e.g., name@okaxis).' });
      return;
    }

    const nowIso = new Date().toISOString();
    try {
      db.prepare(
        `UPDATE upi_payments
         SET utr_number = ?, payer_vpa = ?, status = 'submitted', verified_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(normalizedUtr, trimmedPayerVpa, nowIso, payment.id, user.id);
    } catch {
      res.status(409).json({ error: 'This UTR / UPI reference number has already been submitted.' });
      return;
    }

    db.prepare('UPDATE users SET subscription_plan = ?, subscription_price_inr = ? WHERE id = ?').run(
      payment.plan,
      payment.amount_inr,
      user.id
    );

    const updatedPayment = db
      .prepare('SELECT * FROM upi_payments WHERE id = ?')
      .get(payment.id) as unknown as UpiPaymentRow;
    const updatedUser = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(user.id) as unknown as UserRow;

    res.json({
      payment: updatedPayment,
      user: sanitizeUser(updatedUser),
    });
  });

  function ensureAdminSession(req: AuthedRequest, res: Response): UserRow {
    if (req.user && req.sessionToken) {
      db.prepare('UPDATE sessions SET is_admin = 1 WHERE token = ?').run(req.sessionToken);
      db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(req.user.id);
      return db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id) as unknown as UserRow;
    }

    let adminUser = db.prepare("SELECT * FROM users WHERE id = 'usr_admin'").get() as UserRow | undefined;
    if (!adminUser) {
      const nowIso = new Date().toISOString();
      db.prepare(
        `INSERT INTO users (
          id, email, name, handle, password_hash, role, status, fitness_level,
          ui_density, daily_step_goal, daily_calorie_goal, daily_active_minutes_goal,
          subscription_plan, trial_ends_at, subscription_price_inr, avatar_url,
          apple_sync_token, last_sync_at, created_at
        ) VALUES ('usr_admin', 'admin@stridepulse.fit', 'Platform Admin', 'platformadmin', ?, 'admin', 'active', 'intermediate', 'standard', 9000, 550, 45, 'pro_monthly', ?, 99, '', ?, ?, ?)`
      ).run(
        hashSecret(crypto.randomBytes(24).toString('hex')),
        addDaysIso(30),
        `sp_watch_${crypto.randomBytes(12).toString('hex')}`,
        nowIso,
        nowIso
      );
      adminUser = db.prepare("SELECT * FROM users WHERE id = 'usr_admin'").get() as unknown as UserRow;
    }
    createSessionForUser(res, adminUser.id, true);
    return adminUser;
  }

  // Admin First-Run Claim / Unlock & Management Dashboard
  app.post('/api/admin/claim', (req: AuthedRequest, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(409).json({ error: 'Admin passcode is managed via server environment settings.' });
      return;
    }
    const existing = db.prepare("SELECT value FROM app_settings WHERE key = 'admin_passcode_hash'").get();
    if (existing) {
      res.status(409).json({ error: 'Admin passcode has already been claimed. Enter it to unlock.' });
      return;
    }
    const passcode = req.body?.passcode;
    if (!isNonEmptyString(passcode, 100) || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Choose an admin passcode of at least 6 characters.' });
      return;
    }
    db.prepare("INSERT INTO app_settings (key, value) VALUES ('admin_passcode_hash', ?)").run(
      hashSecret(passcode.trim())
    );
    const adminUser = ensureAdminSession(req, res);
    res.json({ ok: true, isAdminUnlocked: true, user: sanitizeUser(adminUser) });
  });

  app.post('/api/admin/unlock', (req: AuthedRequest, res) => {
    const passcode = req.body?.passcode;
    if (!isNonEmptyString(passcode, 100)) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let valid = false;
    if (envPasscode) {
      const a = Buffer.from(passcode.trim());
      const b = Buffer.from(envPasscode);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else {
      const claimed = db
        .prepare("SELECT value FROM app_settings WHERE key = 'admin_passcode_hash'")
        .get() as { value: string } | undefined;
      if (!claimed) {
        res.status(400).json({ error: 'No admin passcode configured yet. Complete first-run setup.' });
        return;
      }
      valid = verifySecret(passcode.trim(), claimed.value);
    }

    if (!valid) {
      res.status(403).json({ error: 'Incorrect admin passcode.' });
      return;
    }

    const adminUser = ensureAdminSession(req, res);
    res.json({ ok: true, isAdminUnlocked: true, user: sanitizeUser(adminUser) });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const sevenDaysAgo = isoDateOffset(6);
    const summary = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM users) AS total_users,
           (SELECT COUNT(*) FROM users WHERE status = 'active') AS active_users,
           (SELECT COUNT(*) FROM users WHERE subscription_plan = 'plus_trial') AS trial_users,
           (SELECT COUNT(*) FROM users WHERE subscription_plan IN ('plus_monthly', 'pro_monthly')) AS paid_users,
           (SELECT COUNT(*) FROM workouts) AS total_workouts,
           (SELECT COUNT(*) FROM social_posts) AS total_posts,
           (SELECT COUNT(*) FROM users WHERE fitbit_connected = 1) AS fitbit_users,
           (SELECT COALESCE(SUM(subscription_price_inr), 0) FROM users WHERE subscription_plan IN ('plus_monthly', 'pro_monthly')) AS mrr_inr`
      )
      .get();

    const dailyEngagement = db
      .prepare(
        `SELECT date, COUNT(DISTINCT user_id) AS active_accounts, COALESCE(SUM(active_minutes), 0) AS total_minutes, COALESCE(SUM(calories_burned), 0) AS total_calories
         FROM daily_metrics
         WHERE date >= ?
         GROUP BY date
         ORDER BY date ASC`
      )
      .all(sevenDaysAgo);

    const categoryBreakdown = db
      .prepare('SELECT category, COUNT(*) AS sessions, COALESCE(SUM(duration_min), 0) AS minutes FROM workouts GROUP BY category ORDER BY sessions DESC')
      .all();

    const planBreakdown = db
      .prepare('SELECT subscription_plan AS plan, COUNT(*) AS count FROM users GROUP BY subscription_plan ORDER BY count DESC')
      .all();

    const users = db
      .prepare(
        `SELECT
           u.id, u.name, u.email, u.handle, u.role, u.status, u.fitness_level,
           u.subscription_plan, u.subscription_price_inr, u.trial_ends_at,
           u.fitbit_connected, u.last_sync_at, u.created_at,
           (SELECT COUNT(*) FROM workouts w WHERE w.user_id = u.id) AS workout_count,
           (SELECT COALESCE(SUM(dm.active_minutes), 0) FROM daily_metrics dm WHERE dm.user_id = u.id AND dm.date >= ?) AS weekly_minutes
         FROM users u
         ORDER BY u.created_at DESC`
      )
      .all(sevenDaysAgo);

    const recentPosts = db
      .prepare(
        `SELECT p.id, p.user_id, p.caption, p.milestone_label, p.cheers_count, p.created_at,
                u.name AS author_name, u.handle AS author_handle
         FROM social_posts p
         JOIN users u ON u.id = p.user_id
         ORDER BY p.created_at DESC
         LIMIT 20`
      )
      .all();

    const upiPayments = db
      .prepare(
        `SELECT up.*, u.name AS user_name, u.email AS user_email, u.handle AS user_handle
         FROM upi_payments up
         JOIN users u ON u.id = up.user_id
         ORDER BY up.created_at DESC
         LIMIT 30`
      )
      .all();

    res.json({
      summary,
      dailyEngagement,
      categoryBreakdown,
      planBreakdown,
      users,
      recentPosts,
      upiMerchant: getMerchantUpiConfig(),
      upiPayments,
      systemStatus: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        fitbitConfigured: Boolean(process.env.FITBIT_CLIENT_ID && process.env.FITBIT_CLIENT_SECRET),
        envPasscodeActive: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      },
    });
  });

  app.patch('/api/admin/upi/config', requireAdmin, (req, res) => {
    const current = getMerchantUpiConfig();
    if (current.envLocked) {
      res.status(409).json({ error: 'Merchant UPI ID is locked via server UPI_MERCHANT_VPA environment variable.' });
      return;
    }
    const vpa = typeof req.body?.vpa === 'string' ? req.body.vpa.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : 'StridePulse';
    if (!UPI_VPA_RE.test(vpa)) {
      res.status(400).json({ error: 'Enter a valid merchant UPI ID (e.g., business@okaxis or merchant@upi).' });
      return;
    }
    if (!isNonEmptyString(name, 60)) {
      res.status(400).json({ error: 'Merchant display name must be 1–60 characters.' });
      return;
    }
    db.prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    ).run('upi_merchant_vpa', vpa);
    db.prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    ).run('upi_merchant_name', name);

    res.json({ ok: true, upiMerchant: getMerchantUpiConfig() });
  });

  app.patch('/api/admin/upi/payments/:id', requireAdmin, (req, res) => {
    const paymentId = req.params.id;
    const status = req.body?.status;
    if (!['confirmed', 'flagged'].includes(status)) {
      res.status(400).json({ error: 'Status must be confirmed or flagged.' });
      return;
    }
    const payment = db
      .prepare('SELECT * FROM upi_payments WHERE id = ?')
      .get(paymentId) as UpiPaymentRow | undefined;
    if (!payment) {
      res.status(404).json({ error: 'UPI payment not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    db.prepare('UPDATE upi_payments SET status = ?, verified_at = COALESCE(verified_at, ?) WHERE id = ?').run(
      status,
      nowIso,
      paymentId
    );

    if (status === 'flagged') {
      db.prepare("UPDATE users SET subscription_plan = 'cancelled', subscription_price_inr = 0 WHERE id = ?").run(
        payment.user_id
      );
    } else if (status === 'confirmed') {
      db.prepare('UPDATE users SET subscription_plan = ?, subscription_price_inr = ? WHERE id = ?').run(
        payment.plan,
        payment.amount_inr,
        payment.user_id
      );
    }

    res.json({ ok: true });
  });

  app.get('/api/admin/users/:id', requireAdmin, (req, res) => {
    const targetId = req.params.id;
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const recentWorkouts = db
      .prepare('SELECT * FROM workouts WHERE user_id = ? ORDER BY date DESC, created_at DESC LIMIT 10')
      .all(targetId);
    const recentMetrics = db
      .prepare('SELECT * FROM daily_metrics WHERE user_id = ? ORDER BY date DESC LIMIT 7')
      .all(targetId);

    res.json({
      user: sanitizeUser(target),
      recentWorkouts,
      recentMetrics,
    });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const targetId = req.params.id;
    const { status, subscriptionPlan, extendTrialDays, role } = req.body ?? {};

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (status && ['active', 'suspended'].includes(status)) {
      db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, targetId);
    }
    if (role && ['member', 'admin'].includes(role)) {
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
    }
    if (subscriptionPlan && ['plus_trial', 'plus_monthly', 'pro_monthly', 'cancelled'].includes(subscriptionPlan)) {
      const price = subscriptionPlan === 'pro_monthly' ? 99 : subscriptionPlan === 'cancelled' ? 0 : 20;
      db.prepare('UPDATE users SET subscription_plan = ?, subscription_price_inr = ? WHERE id = ?').run(
        subscriptionPlan,
        price,
        targetId
      );
    }
    if (extendTrialDays) {
      db.prepare('UPDATE users SET trial_ends_at = ?, subscription_plan = ? WHERE id = ?').run(
        addDaysIso(clampInt(extendTrialDays, 1, 90, 30)),
        'plus_trial',
        targetId
      );
    }

    res.json({ ok: true });
  });

  app.delete('/api/admin/posts/:id', requireAdmin, (req, res) => {
    const result = db.prepare('DELETE FROM social_posts WHERE id = ?').run(req.params.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Vite Dev Middleware or Production Static Assets
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR !== 'false';
    if (process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: !hmrDisabled, ws: hmrDisabled ? false : undefined },
      appType: 'spa',
    });

    if (hmrDisabled) {
      // Vite 8 still injects /@vite/client and attempts a WebSocket connection on port 24678
      // in middlewareMode even when hmr/ws are false. Provide the required client helpers without WS.
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
import "/@vite/env";

const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}

let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document
      .querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]')
      .forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}

const BaseElement = typeof HTMLElement !== "undefined" ? HTMLElement : class {};
export class ErrorOverlay extends BaseElement {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StridePulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
