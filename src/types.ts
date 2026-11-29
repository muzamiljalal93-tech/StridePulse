export type FitnessLevel = 'beginner' | 'intermediate' | 'athletic';
export type UiDensity = 'gentle' | 'standard' | 'detailed';
export type WorkoutCategory = 'Running' | 'Strength' | 'Cycling' | 'HIIT' | 'Mobility' | 'Swimming';
export type WorkoutIntensity = 'Low' | 'Moderate' | 'High';
export type DataSource = 'Manual' | 'Apple Watch' | 'Fitbit' | 'BLE Sensor';
export type SubscriptionPlan = 'plus_trial' | 'plus_monthly' | 'pro_monthly' | 'cancelled';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  handle: string;
  role: string;
  status: string;
  fitnessLevel: FitnessLevel;
  uiDensity: UiDensity;
  dailyStepGoal: number;
  dailyCalorieGoal: number;
  dailyActiveMinutesGoal: number;
  subscriptionPlan: SubscriptionPlan;
  trialEndsAt: string;
  trialDaysRemaining: number;
  subscriptionPriceInr: number;
  avatarUrl: string;
  appleSyncToken: string;
  fitbitConnected: boolean;
  lastSyncAt: string | null;
  createdAt: string;
}

export interface DailyMetric {
  id: string;
  user_id: string;
  date: string;
  steps: number;
  active_minutes: number;
  calories_burned: number;
  resting_hr: number;
  hrv_ms: number;
  recovery_score: number;
  water_ml: number;
  sleep_hours: number;
  source: DataSource;
  updated_at: string;
}

export interface Workout {
  id: string;
  user_id: string;
  date: string;
  title: string;
  category: WorkoutCategory;
  duration_min: number;
  calories: number;
  avg_hr: number;
  max_hr: number;
  intensity: WorkoutIntensity;
  source: DataSource;
  notes: string;
  created_at: string;
}

export interface HeartRateSample {
  id: string;
  user_id: string;
  bpm: number;
  zone: string;
  source: DataSource;
  recorded_at: string;
}

export interface ExerciseItem {
  name: string;
  sets: string;
  rest: string;
}

export interface Recommendation {
  id: string;
  title: string;
  category: WorkoutCategory;
  duration_min: number;
  intensity: WorkoutIntensity;
  target_hr_zone: string;
  rationale: string;
  exercises: ExerciseItem[];
  completed: number;
  created_at: string;
}

export interface SocialPost {
  id: string;
  user_id: string;
  workout_id: string | null;
  caption: string;
  milestone_label: string;
  cheers_count: number;
  created_at: string;
  author_name: string;
  author_handle: string;
  author_avatar: string;
  cheered_by_me: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  handle: string;
  avatar_url: string;
  fitness_level: FitnessLevel;
  total_minutes: number;
  total_calories: number;
  total_steps: number;
  active_days: number;
  is_friend: number;
}

export interface WearableStatus {
  fitbitConfigured: boolean;
  fitbitConnected: boolean;
  fitbitUserId: string | null;
  fitbitCallbackUrl: string;
  appleWebhookUrl: string;
  appleSyncToken: string;
  lastSyncAt: string | null;
}

export interface AdminPostItem {
  id: string;
  user_id: string;
  caption: string;
  milestone_label: string;
  cheers_count: number;
  created_at: string;
  author_name: string;
  author_handle: string;
}

export interface AdminUserDetail {
  user: UserProfile;
  recentWorkouts: Workout[];
  recentMetrics: DailyMetric[];
}

export type UpiAppId = 'any_upi' | 'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'vpa_collect';
export type UpiPaymentStatus = 'pending' | 'submitted' | 'confirmed' | 'flagged';

export interface UpiPaymentRecord {
  id: string;
  user_id: string;
  plan: SubscriptionPlan;
  amount_inr: number;
  merchant_vpa: string;
  merchant_name: string;
  transaction_ref: string;
  upi_app: UpiAppId;
  payer_vpa: string;
  utr_number: string | null;
  status: UpiPaymentStatus;
  verified_at: string | null;
  created_at: string;
  upi_uri?: string;
}

export interface UpiConfigResponse {
  merchantVpa: string;
  merchantName: string;
  recentPayments: UpiPaymentRecord[];
}

export interface AdminOverview {
  summary: {
    total_users: number;
    active_users: number;
    trial_users: number;
    paid_users: number;
    total_workouts: number;
    total_posts: number;
    fitbit_users: number;
    mrr_inr: number;
  };
  dailyEngagement: Array<{
    date: string;
    active_accounts: number;
    total_minutes: number;
    total_calories: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    sessions: number;
    minutes: number;
  }>;
  planBreakdown: Array<{
    plan: string;
    count: number;
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    handle: string;
    role: string;
    status: string;
    fitness_level: string;
    subscription_plan: string;
    subscription_price_inr: number;
    trial_ends_at: string;
    fitbit_connected: number;
    last_sync_at: string | null;
    created_at: string;
    workout_count: number;
    weekly_minutes: number;
  }>;
  recentPosts: AdminPostItem[];
  upiMerchant: {
    vpa: string;
    name: string;
    envLocked: boolean;
  };
  upiPayments: Array<
    UpiPaymentRecord & {
      user_name: string;
      user_email: string;
      user_handle: string;
    }
  >;
  systemStatus: {
    geminiConfigured: boolean;
    fitbitConfigured: boolean;
    envPasscodeActive: boolean;
  };
}

export interface OfflineMutation {
  id: string;
  type: 'workout' | 'daily_metric';
  payload: Record<string, unknown>;
  createdAt: string;
}
