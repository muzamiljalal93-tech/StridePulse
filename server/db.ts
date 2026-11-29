import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'stridepulse.db'));

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    handle TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    status TEXT NOT NULL DEFAULT 'active',
    fitness_level TEXT NOT NULL DEFAULT 'intermediate',
    ui_density TEXT NOT NULL DEFAULT 'standard',
    daily_step_goal INTEGER NOT NULL DEFAULT 8500,
    daily_calorie_goal INTEGER NOT NULL DEFAULT 550,
    daily_active_minutes_goal INTEGER NOT NULL DEFAULT 45,
    subscription_plan TEXT NOT NULL DEFAULT 'plus_trial',
    trial_ends_at TEXT NOT NULL,
    subscription_price_inr INTEGER NOT NULL DEFAULT 20,
    avatar_url TEXT NOT NULL DEFAULT '',
    apple_sync_token TEXT UNIQUE NOT NULL,
    fitbit_connected INTEGER NOT NULL DEFAULT 0,
    fitbit_access_token TEXT,
    fitbit_refresh_token TEXT,
    fitbit_user_id TEXT,
    last_sync_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS workouts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    client_mutation_id TEXT,
    date TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    duration_min INTEGER NOT NULL,
    calories INTEGER NOT NULL,
    avg_hr INTEGER NOT NULL,
    max_hr INTEGER NOT NULL,
    intensity TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'Manual',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_workouts_client_mutation
    ON workouts(user_id, client_mutation_id)
    WHERE client_mutation_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS daily_metrics (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    date TEXT NOT NULL,
    steps INTEGER NOT NULL DEFAULT 0,
    active_minutes INTEGER NOT NULL DEFAULT 0,
    calories_burned INTEGER NOT NULL DEFAULT 0,
    resting_hr INTEGER NOT NULL DEFAULT 62,
    hrv_ms INTEGER NOT NULL DEFAULT 58,
    recovery_score INTEGER NOT NULL DEFAULT 80,
    water_ml INTEGER NOT NULL DEFAULT 0,
    sleep_hours REAL NOT NULL DEFAULT 7.2,
    source TEXT NOT NULL DEFAULT 'Manual',
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, date),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS heart_rate_samples (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    bpm INTEGER NOT NULL,
    zone TEXT NOT NULL,
    source TEXT NOT NULL,
    recorded_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS social_posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    workout_id TEXT,
    caption TEXT NOT NULL,
    milestone_label TEXT NOT NULL,
    cheers_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS social_cheers (
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY (post_id, user_id),
    FOREIGN KEY (post_id) REFERENCES social_posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS friendships (
    user_id TEXT NOT NULL,
    friend_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, friend_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS recommendations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    duration_min INTEGER NOT NULL,
    intensity TEXT NOT NULL,
    target_hr_zone TEXT NOT NULL,
    rationale TEXT NOT NULL,
    exercises_json TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS upi_payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan TEXT NOT NULL,
    amount_inr INTEGER NOT NULL,
    merchant_vpa TEXT NOT NULL,
    merchant_name TEXT NOT NULL,
    transaction_ref TEXT UNIQUE NOT NULL,
    upi_app TEXT NOT NULL DEFAULT 'any_upi',
    payer_vpa TEXT NOT NULL DEFAULT '',
    utr_number TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    verified_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_upi_payments_utr
    ON upi_payments(utr_number)
    WHERE utr_number IS NOT NULL AND utr_number != '';
`);

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const derived = crypto.scryptSync(secret, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function isoDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(daysAhead: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString();
}

export function seedDatabaseIfEmpty(): void {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (row.cnt > 0) return;

  const nowIso = new Date().toISOString();
  const seedUsers = [
    {
      id: 'usr_alex',
      email: 'alex@stridepulse.fit',
      name: 'Alex Rivera',
      handle: 'alexrivera',
      fitness_level: 'intermediate',
      subscription_plan: 'plus_trial',
      trial_days_left: 24,
      price_inr: 20,
      avatar: '/src/assets/images/avatar_runner_two_1795933473738.jpg',
      step_goal: 9000,
      cal_goal: 560,
      min_goal: 45,
    },
    {
      id: 'usr_ananya',
      email: 'ananya@stridepulse.fit',
      name: 'Ananya Verma',
      handle: 'ananyav',
      fitness_level: 'athletic',
      subscription_plan: 'pro_monthly',
      trial_days_left: 0,
      price_inr: 99,
      avatar: '/src/assets/images/avatar_runner_one_1795933473042.jpg',
      step_goal: 11000,
      cal_goal: 650,
      min_goal: 60,
    },
    {
      id: 'usr_rohan',
      email: 'rohan@stridepulse.fit',
      name: 'Rohan Kulkarni',
      handle: 'rohank',
      fitness_level: 'intermediate',
      subscription_plan: 'plus_monthly',
      trial_days_left: 0,
      price_inr: 20,
      avatar: '',
      step_goal: 8500,
      cal_goal: 500,
      min_goal: 45,
    },
    {
      id: 'usr_meera',
      email: 'meera@stridepulse.fit',
      name: 'Meera Nair',
      handle: 'meeranair',
      fitness_level: 'beginner',
      subscription_plan: 'plus_trial',
      trial_days_left: 28,
      price_inr: 20,
      avatar: '',
      step_goal: 7500,
      cal_goal: 420,
      min_goal: 35,
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (
      id, email, name, handle, password_hash, role, status, fitness_level,
      ui_density, daily_step_goal, daily_calorie_goal, daily_active_minutes_goal,
      subscription_plan, trial_ends_at, subscription_price_inr, avatar_url,
      apple_sync_token, last_sync_at, created_at
    ) VALUES (?, ?, ?, ?, ?, 'member', 'active', ?, 'standard', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const u of seedUsers) {
    const randomSeedPassword = crypto.randomBytes(24).toString('hex');
    insertUser.run(
      u.id,
      u.email,
      u.name,
      u.handle,
      hashSecret(randomSeedPassword),
      u.fitness_level,
      u.step_goal,
      u.cal_goal,
      u.min_goal,
      u.subscription_plan,
      addDaysIso(u.trial_days_left),
      u.price_inr,
      u.avatar,
      `sp_watch_${crypto.randomBytes(12).toString('hex')}`,
      nowIso,
      addDaysIso(-14)
    );
  }

  // Friendships for Alex
  const insertFriend = db.prepare(
    'INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)'
  );
  insertFriend.run('usr_alex', 'usr_ananya', nowIso);
  insertFriend.run('usr_alex', 'usr_rohan', nowIso);
  insertFriend.run('usr_alex', 'usr_meera', nowIso);

  // 14 days of daily metrics for Alex & peers
  const insertDaily = db.prepare(`
    INSERT INTO daily_metrics (
      id, user_id, date, steps, active_minutes, calories_burned, resting_hr,
      hrv_ms, recovery_score, water_ml, sleep_hours, source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const alexPattern = [
    { steps: 7420, mins: 38, cal: 410, rhr: 59, hrv: 64, rec: 84, water: 1900, sleep: 7.4 },
    { steps: 9810, mins: 54, cal: 590, rhr: 58, hrv: 66, rec: 88, water: 2400, sleep: 7.8 },
    { steps: 8340, mins: 42, cal: 470, rhr: 60, hrv: 61, rec: 79, water: 2100, sleep: 7.1 },
    { steps: 10950, mins: 62, cal: 645, rhr: 57, hrv: 68, rec: 91, water: 2600, sleep: 8.0 },
    { steps: 6180, mins: 26, cal: 310, rhr: 61, hrv: 55, rec: 72, water: 1750, sleep: 6.7 },
    { steps: 9240, mins: 48, cal: 530, rhr: 58, hrv: 63, rec: 83, water: 2250, sleep: 7.5 },
    { steps: 11420, mins: 67, cal: 690, rhr: 56, hrv: 70, rec: 92, water: 2700, sleep: 8.1 },
    { steps: 8020, mins: 40, cal: 445, rhr: 59, hrv: 60, rec: 78, water: 2000, sleep: 7.2 },
    { steps: 9640, mins: 52, cal: 575, rhr: 58, hrv: 65, rec: 86, water: 2350, sleep: 7.6 },
    { steps: 10280, mins: 58, cal: 610, rhr: 57, hrv: 67, rec: 89, water: 2500, sleep: 7.9 },
    { steps: 7110, mins: 32, cal: 360, rhr: 60, hrv: 58, rec: 75, water: 1850, sleep: 6.9 },
    { steps: 9490, mins: 50, cal: 545, rhr: 58, hrv: 64, rec: 85, water: 2300, sleep: 7.4 },
    { steps: 10670, mins: 61, cal: 630, rhr: 57, hrv: 68, rec: 90, water: 2550, sleep: 7.8 },
    { steps: 8890, mins: 46, cal: 510, rhr: 57, hrv: 66, rec: 87, water: 2200, sleep: 7.6 },
  ];

  for (let i = 0; i < 14; i++) {
    const daysAgo = 13 - i;
    const date = isoDateOffset(daysAgo);
    const p = alexPattern[i];
    insertDaily.run(
      `usr_alex_${date}`,
      'usr_alex',
      date,
      p.steps,
      p.mins,
      p.cal,
      p.rhr,
      p.hrv,
      p.rec,
      p.water,
      p.sleep,
      'Apple Watch',
      nowIso
    );

    // Peers for leaderboard & admin stats
    insertDaily.run(
      `usr_ananya_${date}`,
      'usr_ananya',
      date,
      p.steps + 1900,
      p.mins + 14,
      p.cal + 130,
      54,
      74,
      91,
      2600,
      7.9,
      'Fitbit',
      nowIso
    );
    insertDaily.run(
      `usr_rohan_${date}`,
      'usr_rohan',
      date,
      Math.max(4500, p.steps - 600),
      Math.max(20, p.mins - 6),
      Math.max(240, p.cal - 55),
      61,
      57,
      79,
      2100,
      7.1,
      'Manual',
      nowIso
    );
    insertDaily.run(
      `usr_meera_${date}`,
      'usr_meera',
      date,
      Math.max(3800, p.steps - 1400),
      Math.max(18, p.mins - 12),
      Math.max(210, p.cal - 110),
      64,
      52,
      76,
      1950,
      7.3,
      'Apple Watch',
      nowIso
    );
  }

  // Workouts for Alex & community
  const insertWorkout = db.prepare(`
    INSERT INTO workouts (
      id, user_id, date, title, category, duration_min, calories,
      avg_hr, max_hr, intensity, source, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedWorkouts = [
    ['w_1', 'usr_alex', isoDateOffset(0), 'Morning Tempo Intervals', 'Running', 42, 460, 152, 174, 'High', 'Apple Watch', 'Negative split on final 2km'],
    ['w_2', 'usr_alex', isoDateOffset(1), 'Kettlebell Posterior Chain', 'Strength', 48, 390, 131, 156, 'Moderate', 'Manual', '3x12 swings, goblet squats, Turkish get-ups'],
    ['w_3', 'usr_alex', isoDateOffset(2), 'Zone 2 Coastal Spin', 'Cycling', 50, 485, 136, 152, 'Moderate', 'Fitbit', 'Steady aerobic cadence 88 rpm'],
    ['w_4', 'usr_alex', isoDateOffset(3), 'Thoracic & Hip Recovery Flow', 'Mobility', 28, 120, 96, 112, 'Low', 'Manual', 'Post-run hip flexor release'],
    ['w_5', 'usr_alex', isoDateOffset(4), 'Metabolic Conditioning Circuit', 'HIIT', 36, 430, 158, 179, 'High', 'BLE Sensor', '40s work / 20s rest x 6 rounds'],
    ['w_6', 'usr_alex', isoDateOffset(6), 'Progressive 10K Endurance Run', 'Running', 56, 610, 148, 169, 'Moderate', 'Apple Watch', 'Felt smooth through kilometer 8'],
    ['w_7', 'usr_ananya', isoDateOffset(0), 'Track 800m Repeats', 'Running', 55, 620, 161, 184, 'High', 'Fitbit', '6 x 800m at 3:15 pace'],
    ['w_8', 'usr_rohan', isoDateOffset(0), 'Upper Body Push/Pull', 'Strength', 45, 365, 128, 149, 'Moderate', 'Manual', 'Incline press + weighted rows'],
    ['w_9', 'usr_meera', isoDateOffset(1), 'Evening Brisk Walk & Mobility', 'Mobility', 35, 195, 108, 124, 'Low', 'Apple Watch', 'Consistent breathing cadence'],
  ] as const;

  for (const w of seedWorkouts) {
    insertWorkout.run(...w, nowIso);
  }

  // Initial saved recommendations for Alex
  const insertRec = db.prepare(`
    INSERT INTO recommendations (
      id, user_id, title, category, duration_min, intensity, target_hr_zone,
      rationale, exercises_json, completed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);

  insertRec.run(
    'rec_1',
    'usr_alex',
    'Upper-Body Strength & Core Stability',
    'Strength',
    40,
    'Moderate',
    'Zone 2–3 (122–145 bpm)',
    'Your weekly cardio minutes are up 16%, while upper-body strength volume has rested for 48 hours and HRV is 66 ms.',
    JSON.stringify([
      { name: 'Single-Arm Dumbbell Row', sets: '3 x 10/side', rest: '60s' },
      { name: 'Half-Kneeling Overhead Press', sets: '3 x 8/side', rest: '60s' },
      { name: 'Tempo Push-Ups', sets: '3 x 12', rest: '45s' },
      { name: 'Dead Bug Core Hold', sets: '3 x 40s', rest: '30s' },
    ]),
    nowIso
  );

  insertRec.run(
    'rec_2',
    'usr_alex',
    'Aerobic Base Cadence Ride',
    'Cycling',
    35,
    'Low',
    'Zone 2 (118–136 bpm)',
    'Builds mitochondrial endurance without overloading lower-leg tendons after yesterday’s tempo intervals.',
    JSON.stringify([
      { name: 'Progressive Warm-up Spin', sets: '6 min', rest: 'None' },
      { name: 'Steady Zone 2 Cadence (85–92 rpm)', sets: '24 min', rest: 'None' },
      { name: 'Cooldown & Calf Stretch', sets: '5 min', rest: 'None' },
    ]),
    nowIso
  );

  // Social posts
  const insertPost = db.prepare(`
    INSERT INTO social_posts (id, user_id, workout_id, caption, milestone_label, cheers_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertPost.run(
    'post_1',
    'usr_ananya',
    'w_7',
    'Closed out 6 x 800m repeats before sunrise. Recovery score stayed at 91% after adding 15 minutes of mobility.',
    '14-Day Streak',
    12,
    addDaysIso(-0.2)
  );
  insertPost.run(
    'post_2',
    'usr_alex',
    'w_1',
    'Hit a clean negative split on my morning tempo intervals and stayed under 174 bpm peak.',
    '5K Tempo PR',
    7,
    addDaysIso(-0.4)
  );
  insertPost.run(
    'post_3',
    'usr_meera',
    'w_9',
    'Completed week 2 of my beginner consistency block—4 sessions logged even on busy workdays.',
    'Week 2 Consistent',
    9,
    addDaysIso(-1)
  );
}

seedDatabaseIfEmpty();
