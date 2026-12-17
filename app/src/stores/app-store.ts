// =============================================================================
// Health & Calorie Tracker — Global Zustand Store
// =============================================================================
// Comprehensive app state with localStorage persistence.
// Zustand v5 syntax — no deprecated APIs.
//
// v1.6 audit fixes:
// - getTodayDate() now uses the device's local timezone (was UTC, so logs
//   between 00:00 and 05:30 in IST landed on "yesterday").
// - Food logging recomputes nutrition with food-specific portion weights
//   (food-portions.ts) instead of flat 150 g/piece / 240 g/cup.
// - updateFoodLog action added.
// - syncHealthConnectData() no longer fabricates steps/heart-rate/sleep with
//   Math.random() — it only stamps the sync time.
// - export/import/clear now include the gym store (wp_gym_v1); import
//   validates the file shape before touching any data.
// - saveToStorage logs storage quota failures instead of swallowing them.
// - "Quality Sleeper" achievement fixed (quality is a 0-100 scale).
// =============================================================================

import { create } from 'zustand';
import { hashPassword, randomSalt } from '@/lib/auth-crypto';
import type {
  User, BodyStats, HealthConditions, Lifestyle, DailyGoals, Preferences,
  FoodLogEntry, WeightLog, BodyMeasurements, SleepLog, HydrationLog,
  WorkoutLog, VitalsLog, ChatMessage, ProgressPhoto, CustomFood,
  HealthConnectStatus, Achievement, StreakData, AppPage,
  DayNutritionSummary, WeekAggregation, ExportData, ApiKeys,
} from '@/lib/types';
import { smartGrams, needsPortionLookup } from '@/lib/food-portions';
import { foodDatabase } from '@/lib/food-database';

// =============================================================================
// localStorage Helpers
// =============================================================================

const STORAGE_KEYS = {
  currentPage: 'healthtracker_currentPage',
  user: 'healthtracker_user',
  account: 'healthtracker_account',
  bodyStats: 'healthtracker_bodyStats',
  healthConditions: 'healthtracker_healthConditions',
  lifestyle: 'healthtracker_lifestyle',
  dailyGoals: 'healthtracker_dailyGoals',
  preferences: 'healthtracker_preferences',
  foodLogs: 'healthtracker_foodLogs',
  weightLogs: 'healthtracker_weightLogs',
  bodyMeasurements: 'healthtracker_bodyMeasurements',
  sleepLogs: 'healthtracker_sleepLogs',
  hydrationLogs: 'healthtracker_hydrationLogs',
  workoutLogs: 'healthtracker_workoutLogs',
  vitalsLogs: 'healthtracker_vitalsLogs',
  chatMessages: 'healthtracker_chatMessages',
  customFoods: 'healthtracker_customFoods',
  progressPhotos: 'healthtracker_progressPhotos',
  favoriteFoods: 'healthtracker_favoriteFoods',
  achievements: 'healthtracker_achievements',
  streaks: 'healthtracker_streaks',
  healthConnect: 'healthtracker_healthConnect',
  todaySteps: 'healthtracker_todaySteps',
  navigationHistory: 'healthtracker_navigationHistory',
  theme: 'healthtracker_theme',
  onboardingComplete: 'healthtracker_onboardingComplete',
  apiKeys: 'healthtracker_apiKeys',
  // v1.6: keys that were previously orphaned (survived "Clear All Data")
  gymStore: 'wp_gym_v1',
  weightReminder: 'healthtracker_weightReminder',
  photoUsage: 'wp_photo_usage_v1',
  aiExhausted: 'wp_ai_exhausted_v1',
} as const;

function loadFromStorage<T>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // localStorage may be full (quota) or unavailable. Log loudly so silent
    // data loss is diagnosable — this used to be swallowed completely.
    console.warn('[WeightPro] localStorage write failed for', key, err);
  }
}

function removeFromStorage(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    // silently ignore
  }
}

/** YYYY-MM-DD in the device's LOCAL timezone (not UTC). */
export function localDateStr(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// =============================================================================
// Default Values
// =============================================================================

const DEFAULT_HEALTH_CONNECT: HealthConnectStatus = {
  connected: false,
  provider: 'none',
  lastSyncAt: null,
  syncEnabled: false,
  permissions: [],
};

const DEFAULT_STREAKS: StreakData = {
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDate: null,
  startDate: null,
  totalActiveDays: 0,
};

const DEFAULT_ACHIEVEMENTS: Achievement[] = [];

// No keys are baked in. The user adds their own key in Settings → AI Keys.
const DEFAULT_API_KEYS: ApiKeys = {
  geminiApiKey: '',
  groqApiKey: '',
  glmApiKey: 'built-in', // server-side GLM (z-ai-web-dev-sdk) needs no key
  openRouterApiKey: '',
};

/** Load API keys from localStorage, falling back to defaults for any empty/missing keys */
function loadApiKeysWithDefaults(): ApiKeys {
  const stored = loadFromStorage<ApiKeys | null>(STORAGE_KEYS.apiKeys, null);
  if (!stored) return DEFAULT_API_KEYS;
  return {
    geminiApiKey: stored.geminiApiKey || DEFAULT_API_KEYS.geminiApiKey,
    groqApiKey: stored.groqApiKey || DEFAULT_API_KEYS.groqApiKey,
    glmApiKey: stored.glmApiKey || DEFAULT_API_KEYS.glmApiKey,
    openRouterApiKey: stored.openRouterApiKey || DEFAULT_API_KEYS.openRouterApiKey,
  };
}

// =============================================================================
// Store Type
// =============================================================================

interface AppState {
  // ---- Navigation ----
  currentPage: AppPage;
  navigationHistory: AppPage[];

  // ---- Auth ----
  currentUser: User | null;
  isAuthenticated: boolean;

  // ---- Onboarding ----
  onboardingComplete: boolean;
  bodyStats: BodyStats | null;
  healthConditions: HealthConditions | null;
  lifestyle: Lifestyle | null;
  dailyGoals: DailyGoals | null;
  preferences: Preferences | null;

  // ---- Food Logging ----
  foodLogs: FoodLogEntry[];
  customFoods: CustomFood[];
  favoriteFoods: string[];

  // ---- Body Tracking ----
  weightLogs: WeightLog[];
  bodyMeasurements: BodyMeasurements[];
  progressPhotos: ProgressPhoto[];

  // ---- Sleep ----
  sleepLogs: SleepLog[];

  // ---- Hydration ----
  hydrationLogs: HydrationLog[];

  // ---- Activity ----
  workoutLogs: WorkoutLog[];
  todaySteps: number;

  // ---- Vitals ----
  vitalsLogs: VitalsLog[];

  // ---- AI ----
  chatMessages: ChatMessage[];
  apiKeys: ApiKeys;

  // ---- Health Connect ----
  healthConnectStatus: HealthConnectStatus;

  // ---- Achievements ----
  achievements: Achievement[];
  streaks: StreakData;

  // ---- UI ----
  showAiChat: boolean;
  isLoading: boolean;
  theme: 'light' | 'dark' | 'system';

  // ===========================================================================
  // Actions — Auth
  // ===========================================================================
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signup: (user: User) => void;
  logout: () => void;
  updateUser: (updates: Partial<User>) => void;

  // ===========================================================================
  // Actions — Onboarding
  // ===========================================================================
  setBodyStats: (stats: BodyStats) => void;
  setHealthConditions: (conditions: HealthConditions) => void;
  setLifestyle: (lifestyle: Lifestyle) => void;
  setDailyGoals: (goals: DailyGoals) => void;
  setPreferences: (prefs: Preferences) => void;
  completeOnboarding: () => void;

  // ===========================================================================
  // Actions — Food Logging
  // ===========================================================================
  addFoodLog: (entry: FoodLogEntry) => void;
  updateFoodLog: (id: string, updates: Partial<FoodLogEntry>) => void;
  removeFoodLog: (id: string) => void;

  // ===========================================================================
  // Actions — Body Tracking
  // ===========================================================================
  addWeightLog: (log: WeightLog) => void;
  removeWeightLog: (id: string) => void;
  addBodyMeasurements: (m: BodyMeasurements) => void;
  removeBodyMeasurements: (id: string) => void;
  addProgressPhoto: (photo: ProgressPhoto) => void;
  removeProgressPhoto: (id: string) => void;

  // ===========================================================================
  // Actions — Sleep
  // ===========================================================================
  addSleepLog: (log: SleepLog) => void;
  removeSleepLog: (id: string) => void;

  // ===========================================================================
  // Actions — Hydration
  // ===========================================================================
  addHydrationLog: (log: HydrationLog) => void;
  removeHydrationLog: (id: string) => void;

  // ===========================================================================
  // Actions — Activity
  // ===========================================================================
  addWorkoutLog: (log: WorkoutLog) => void;
  removeWorkoutLog: (id: string) => void;
  setTodaySteps: (steps: number) => void;

  // ===========================================================================
  // Actions — Vitals
  // ===========================================================================
  addVitalsLog: (log: VitalsLog) => void;
  removeVitalsLog: (id: string) => void;

  // ===========================================================================
  // Actions — AI Chat
  // ===========================================================================
  addChatMessage: (msg: ChatMessage) => void;
  clearChatMessages: () => void;
  setApiKeys: (keys: ApiKeys) => void;

  // ===========================================================================
  // Actions — Custom Foods
  // ===========================================================================
  addCustomFood: (food: CustomFood) => void;
  removeCustomFood: (id: string) => void;

  // ===========================================================================
  // Actions — Favorites
  // ===========================================================================
  toggleFavoriteFood: (foodId: string) => void;

  // ===========================================================================
  // Actions — Health Connect
  // ===========================================================================
  setHealthConnectStatus: (status: HealthConnectStatus) => void;
  syncHealthConnectData: () => void;

  // ===========================================================================
  // Actions — Achievements & Streaks
  // ===========================================================================
  updateAchievements: () => void;
  updateStreaks: () => void;

  // ===========================================================================
  // Actions — Navigation
  // ===========================================================================
  navigateTo: (page: AppPage) => void;
  goBack: () => void;

  // ===========================================================================
  // Actions — UI
  // ===========================================================================
  setShowAiChat: (show: boolean) => void;
  setIsLoading: (loading: boolean) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;

  // ===========================================================================
  // Data Management
  // ===========================================================================
  exportAllData: () => ExportData;
  importAllData: (json: ExportData) => void;
  clearAllData: () => void;
}

// =============================================================================
// Store
// =============================================================================

export const useAppStore = create<AppState>()((set, get) => ({
  // ========================================================================
  // Initial State — loaded from localStorage
  // ========================================================================

  currentPage: loadFromStorage<AppPage>(STORAGE_KEYS.currentPage, 'auth'),
  navigationHistory: loadFromStorage<AppPage[]>(STORAGE_KEYS.navigationHistory, []),

  currentUser: loadFromStorage<User | null>(STORAGE_KEYS.user, null),
  isAuthenticated: loadFromStorage<User | null>(STORAGE_KEYS.user, null) !== null,

  onboardingComplete: loadFromStorage<boolean>(STORAGE_KEYS.onboardingComplete, false),
  bodyStats: loadFromStorage<BodyStats | null>(STORAGE_KEYS.bodyStats, null),
  healthConditions: loadFromStorage<HealthConditions | null>(STORAGE_KEYS.healthConditions, null),
  lifestyle: loadFromStorage<Lifestyle | null>(STORAGE_KEYS.lifestyle, null),
  dailyGoals: loadFromStorage<DailyGoals | null>(STORAGE_KEYS.dailyGoals, null),
  preferences: loadFromStorage<Preferences | null>(STORAGE_KEYS.preferences, null),

  foodLogs: loadFromStorage<FoodLogEntry[]>(STORAGE_KEYS.foodLogs, []),
  customFoods: loadFromStorage<CustomFood[]>(STORAGE_KEYS.customFoods, []),
  favoriteFoods: loadFromStorage<string[]>(STORAGE_KEYS.favoriteFoods, []),

  weightLogs: loadFromStorage<WeightLog[]>(STORAGE_KEYS.weightLogs, []),
  bodyMeasurements: loadFromStorage<BodyMeasurements[]>(STORAGE_KEYS.bodyMeasurements, []),
  progressPhotos: loadFromStorage<ProgressPhoto[]>(STORAGE_KEYS.progressPhotos, []),

  sleepLogs: loadFromStorage<SleepLog[]>(STORAGE_KEYS.sleepLogs, []),

  hydrationLogs: loadFromStorage<HydrationLog[]>(STORAGE_KEYS.hydrationLogs, []),

  workoutLogs: loadFromStorage<WorkoutLog[]>(STORAGE_KEYS.workoutLogs, []),
  todaySteps: loadFromStorage<number>(STORAGE_KEYS.todaySteps, 0),

  vitalsLogs: loadFromStorage<VitalsLog[]>(STORAGE_KEYS.vitalsLogs, []),

  chatMessages: loadFromStorage<ChatMessage[]>(STORAGE_KEYS.chatMessages, []),

  apiKeys: loadApiKeysWithDefaults(),

  healthConnectStatus: loadFromStorage<HealthConnectStatus>(STORAGE_KEYS.healthConnect, DEFAULT_HEALTH_CONNECT),

  achievements: loadFromStorage<Achievement[]>(STORAGE_KEYS.achievements, DEFAULT_ACHIEVEMENTS),
  streaks: loadFromStorage<StreakData>(STORAGE_KEYS.streaks, DEFAULT_STREAKS),

  showAiChat: false,
  isLoading: false,
  theme: loadFromStorage<'light' | 'dark' | 'system'>(STORAGE_KEYS.theme, 'system'),

  // ========================================================================
  // Auth Actions
  // ========================================================================

  login: async (email: string, password: string) => {
    // The account record is kept after logout, so you can sign back in.
    const stored =
      loadFromStorage<User | null>(STORAGE_KEYS.user, null) ||
      loadFromStorage<User | null>(STORAGE_KEYS.account, null);
    const cleanEmail = email.trim().toLowerCase();

    if (!stored) {
      return { ok: false, error: 'No account on this phone yet. Please sign up first.' };
    }
    if ((stored.email || '').trim().toLowerCase() !== cleanEmail) {
      return { ok: false, error: 'No account with this email on this phone.' };
    }

    let ok = false;
    let account: User = stored;

    if (stored.passwordHash) {
      ok = (await hashPassword(password, stored.passwordSalt || '')) === stored.passwordHash;
    } else if (stored.password) {
      // Old account from before hashing: check, then upgrade to a hash.
      ok = password === stored.password;
      if (ok) {
        const salt = randomSalt();
        const { password: _plain, ...rest } = stored;
        account = {
          ...rest,
          passwordHash: await hashPassword(password, salt),
          passwordSalt: salt,
          updatedAt: new Date().toISOString(),
        };
        saveToStorage(STORAGE_KEYS.user, account);
      }
    } else {
      // Account without a password (very old data): let the user in once.
      ok = true;
    }

    if (!ok) return { ok: false, error: 'Wrong password. Please try again.' };

    saveToStorage(STORAGE_KEYS.user, account);
    saveToStorage(STORAGE_KEYS.account, account);
    set({ currentUser: account, isAuthenticated: true });
    return { ok: true };
  },

  signup: (user: User) => {
    saveToStorage(STORAGE_KEYS.user, user);
    saveToStorage(STORAGE_KEYS.account, user);
    set({ currentUser: user, isAuthenticated: true });
  },

  logout: () => {
    const current = get().currentUser;
    if (current) saveToStorage(STORAGE_KEYS.account, current);
    removeFromStorage(STORAGE_KEYS.user);
    set({ currentUser: null, isAuthenticated: false });
  },

  updateUser: (updates: Partial<User>) => {
    const current = get().currentUser;
    if (!current) return;
    const updated: User = { ...current, ...updates, updatedAt: new Date().toISOString() };
    saveToStorage(STORAGE_KEYS.user, updated);
    saveToStorage(STORAGE_KEYS.account, updated);
    set({ currentUser: updated });
  },

  // ========================================================================
  // Onboarding Actions
  // ========================================================================

  setBodyStats: (stats: BodyStats) => {
    saveToStorage(STORAGE_KEYS.bodyStats, stats);
    set({ bodyStats: stats });
  },

  setHealthConditions: (conditions: HealthConditions) => {
    saveToStorage(STORAGE_KEYS.healthConditions, conditions);
    set({ healthConditions: conditions });
  },

  setLifestyle: (lifestyle: Lifestyle) => {
    saveToStorage(STORAGE_KEYS.lifestyle, lifestyle);
    set({ lifestyle });
  },

  setDailyGoals: (goals: DailyGoals) => {
    saveToStorage(STORAGE_KEYS.dailyGoals, goals);
    set({ dailyGoals: goals });
  },

  setPreferences: (prefs: Preferences) => {
    saveToStorage(STORAGE_KEYS.preferences, prefs);
    set({ preferences: prefs });
  },

  completeOnboarding: () => {
    saveToStorage(STORAGE_KEYS.onboardingComplete, true);
    saveToStorage(STORAGE_KEYS.currentPage, 'dashboard');
    set({ onboardingComplete: true, currentPage: 'dashboard' });
  },

  // ========================================================================
  // Food Logging Actions
  // ========================================================================

  addFoodLog: (entry: FoodLogEntry) => {
    // v1.6 fix: recompute nutrition with food-specific portion weights for
    // pieces / cups / tbsp. The page-level estimate used flat constants
    // (150 g per piece, 240 g per cup), which overstated Indian foods like
    // idli (40 g) or chapati (45 g) by 2-4x. Only recomputes when the food
    // is known (database or custom); unknown foods keep their entry values.
    let final = entry;
    if (needsPortionLookup(entry.unit)) {
      const name = (entry.foodName || '').trim().toLowerCase();
      const food =
        foodDatabase.find((f) => f.id === entry.foodId) ||
        get().customFoods.find((f) => f.id === entry.foodId) ||
        (name
          ? foodDatabase.find((f) => f.name.toLowerCase() === name) ||
            get().customFoods.find((f) => f.name.toLowerCase() === name)
          : undefined);
      if (food) {
        const { grams } = smartGrams(food, entry.quantity, entry.unit);
        if (grams > 0) {
          const factor = grams / 100;
          final = {
            ...entry,
            calories: Math.round(food.caloriesPer100g * factor),
            protein: Math.round(food.proteinPer100g * factor * 10) / 10,
            carbs: Math.round(food.carbsPer100g * factor * 10) / 10,
            fat: Math.round(food.fatPer100g * factor * 10) / 10,
          };
        }
      }
    }
    const updated = [...get().foodLogs, final];
    saveToStorage(STORAGE_KEYS.foodLogs, updated);
    set({ foodLogs: updated });
    // Auto-update achievements after food log
    get().updateAchievements();
  },

  updateFoodLog: (id: string, updates: Partial<FoodLogEntry>) => {
    const updated = get().foodLogs.map((e) => (e.id === id ? { ...e, ...updates } : e));
    saveToStorage(STORAGE_KEYS.foodLogs, updated);
    set({ foodLogs: updated });
  },

  removeFoodLog: (id: string) => {
    const updated = get().foodLogs.filter((e) => e.id !== id);
    saveToStorage(STORAGE_KEYS.foodLogs, updated);
    set({ foodLogs: updated });
  },

  // ========================================================================
  // Body Tracking Actions
  // ========================================================================

  addWeightLog: (log: WeightLog) => {
    const updated = [...get().weightLogs, log];
    saveToStorage(STORAGE_KEYS.weightLogs, updated);
    set({ weightLogs: updated });
    get().updateAchievements();
  },

  removeWeightLog: (id: string) => {
    const updated = get().weightLogs.filter((l) => l.id !== id);
    saveToStorage(STORAGE_KEYS.weightLogs, updated);
    set({ weightLogs: updated });
  },

  addBodyMeasurements: (m: BodyMeasurements) => {
    const updated = [...get().bodyMeasurements, m];
    saveToStorage(STORAGE_KEYS.bodyMeasurements, updated);
    set({ bodyMeasurements: updated });
  },

  removeBodyMeasurements: (id: string) => {
    const updated = get().bodyMeasurements.filter((m) => m.id !== id);
    saveToStorage(STORAGE_KEYS.bodyMeasurements, updated);
    set({ bodyMeasurements: updated });
  },

  addProgressPhoto: (photo: ProgressPhoto) => {
    const updated = [...get().progressPhotos, photo];
    saveToStorage(STORAGE_KEYS.progressPhotos, updated);
    set({ progressPhotos: updated });
  },

  removeProgressPhoto: (id: string) => {
    const updated = get().progressPhotos.filter((p) => p.id !== id);
    saveToStorage(STORAGE_KEYS.progressPhotos, updated);
    set({ progressPhotos: updated });
  },

  // ========================================================================
  // Sleep Actions
  // ========================================================================

  addSleepLog: (log: SleepLog) => {
    const updated = [...get().sleepLogs, log];
    saveToStorage(STORAGE_KEYS.sleepLogs, updated);
    set({ sleepLogs: updated });
    get().updateAchievements();
  },

  removeSleepLog: (id: string) => {
    const updated = get().sleepLogs.filter((l) => l.id !== id);
    saveToStorage(STORAGE_KEYS.sleepLogs, updated);
    set({ sleepLogs: updated });
  },

  // ========================================================================
  // Hydration Actions
  // ========================================================================

  addHydrationLog: (log: HydrationLog) => {
    const updated = [...get().hydrationLogs, log];
    saveToStorage(STORAGE_KEYS.hydrationLogs, updated);
    set({ hydrationLogs: updated });
  },

  removeHydrationLog: (id: string) => {
    const updated = get().hydrationLogs.filter((l) => l.id !== id);
    saveToStorage(STORAGE_KEYS.hydrationLogs, updated);
    set({ hydrationLogs: updated });
  },

  // ========================================================================
  // Activity Actions
  // ========================================================================

  addWorkoutLog: (log: WorkoutLog) => {
    const updated = [...get().workoutLogs, log];
    saveToStorage(STORAGE_KEYS.workoutLogs, updated);
    set({ workoutLogs: updated });
    get().updateAchievements();
  },

  removeWorkoutLog: (id: string) => {
    const updated = get().workoutLogs.filter((l) => l.id !== id);
    saveToStorage(STORAGE_KEYS.workoutLogs, updated);
    set({ workoutLogs: updated });
  },

  setTodaySteps: (steps: number) => {
    saveToStorage(STORAGE_KEYS.todaySteps, steps);
    set({ todaySteps: steps });
  },

  // ========================================================================
  // Vitals Actions
  // ========================================================================

  addVitalsLog: (log: VitalsLog) => {
    const updated = [...get().vitalsLogs, log];
    saveToStorage(STORAGE_KEYS.vitalsLogs, updated);
    set({ vitalsLogs: updated });
    get().updateAchievements();
  },

  removeVitalsLog: (id: string) => {
    const updated = get().vitalsLogs.filter((l) => l.id !== id);
    saveToStorage(STORAGE_KEYS.vitalsLogs, updated);
    set({ vitalsLogs: updated });
  },

  // ========================================================================
  // AI Chat Actions
  // ========================================================================

  addChatMessage: (msg: ChatMessage) => {
    const updated = [...get().chatMessages, msg];
    saveToStorage(STORAGE_KEYS.chatMessages, updated);
    set({ chatMessages: updated });
  },

  clearChatMessages: () => {
    saveToStorage(STORAGE_KEYS.chatMessages, []);
    set({ chatMessages: [] });
  },

  setApiKeys: (keys: ApiKeys) => {
    saveToStorage(STORAGE_KEYS.apiKeys, keys);
    set({ apiKeys: keys });
  },

  // ========================================================================
  // Custom Food Actions
  // ========================================================================

  addCustomFood: (food: CustomFood) => {
    const updated = [...get().customFoods, food];
    saveToStorage(STORAGE_KEYS.customFoods, updated);
    set({ customFoods: updated });
  },

  removeCustomFood: (id: string) => {
    const updated = get().customFoods.filter((f) => f.id !== id);
    saveToStorage(STORAGE_KEYS.customFoods, updated);
    set({ customFoods: updated });
  },

  // ========================================================================
  // Favorites Actions
  // ========================================================================

  toggleFavoriteFood: (foodId: string) => {
    const current = get().favoriteFoods;
    const updated = current.includes(foodId)
      ? current.filter((id) => id !== foodId)
      : [...current, foodId];
    saveToStorage(STORAGE_KEYS.favoriteFoods, updated);
    set({ favoriteFoods: updated });
  },

  // ========================================================================
  // Health Connect Actions
  // ========================================================================

  setHealthConnectStatus: (status: HealthConnectStatus) => {
    saveToStorage(STORAGE_KEYS.healthConnect, status);
    set({ healthConnectStatus: status });
  },

  syncHealthConnectData: () => {
    const status = get().healthConnectStatus;
    if (!status.connected) return;

    // v1.6 audit fix: this function used to fabricate steps, heart rate and
    // sleep with Math.random() and write them into the real user logs while
    // claiming "Health Connect connected & syncing!". Health Connect data can
    // only come from a native bridge, which this WebView build does not have
    // (see android/src/.../MainActivity.java). Until a real bridge exists,
    // this sync only stamps the sync time. It NEVER invents measurements.
    const updated: HealthConnectStatus = {
      ...status,
      lastSyncAt: new Date().toISOString(),
    };
    saveToStorage(STORAGE_KEYS.healthConnect, updated);
    set({ healthConnectStatus: updated, isLoading: false });
  },

  // ========================================================================
  // Achievements & Streaks Actions
  // ========================================================================

  updateAchievements: () => {
    const state = get();
    const today = getTodayDate();

    // Build achievement definitions and compute progress
    const currentAchievements = [...state.achievements];

    // Helper: find or create an achievement
    const findOrCreate = (
      id: string,
      type: string,
      title: string,
      description: string,
      icon: string,
      category: Achievement['category'],
      target: number,
      currentProgress: number,
    ): Achievement => {
      const existing = currentAchievements.find((a) => a.id === id);
      const progress = Math.min(100, Math.round((currentProgress / target) * 100));
      const earnedAt =
        existing?.earnedAt ?? (progress >= 100 ? new Date().toISOString() : null);
      return {
        id,
        type,
        title,
        description,
        icon,
        earnedAt: progress >= 100 && !existing?.earnedAt ? new Date().toISOString() : existing?.earnedAt,
        progress,
        target,
        category,
      };
    };

    const todayFoodLogs = state.foodLogs.filter((f) => f.date === today);
    const todayCalories = todayFoodLogs.reduce((s, f) => s + f.calories, 0);
    const totalFoodLogs = state.foodLogs.length;
    const totalWorkouts = state.workoutLogs.length;
    const todayWater = getHydrationForDate(today);
    const todaySleep = state.sleepLogs.find((s) => s.date === today);

    const newAchievements: Achievement[] = [
      findOrCreate('first_meal', 'food', 'First Meal Logged', 'Log your first meal', '🍽️', 'food', 1, totalFoodLogs),
      findOrCreate('meals_10', 'food', 'Consistent Tracker', 'Log 10 meals', '📊', 'food', 10, totalFoodLogs),
      findOrCreate('meals_50', 'food', 'Dedicated Logger', 'Log 50 meals', '🏆', 'food', 50, totalFoodLogs),
      findOrCreate('meals_100', 'food', 'Century Club', 'Log 100 meals', '💎', 'food', 100, totalFoodLogs),
      findOrCreate('calorie_goal', 'food', 'Goal Hitter', 'Hit your daily calorie goal', '🎯', 'food', 1, state.dailyGoals ? (todayCalories >= state.dailyGoals.calorieGoal * 0.9 && todayCalories <= state.dailyGoals.calorieGoal * 1.1 ? 1 : 0) : 0),
      findOrCreate('first_workout', 'exercise', 'First Workout', 'Log your first workout', '💪', 'exercise', 1, totalWorkouts),
      findOrCreate('workouts_10', 'exercise', 'Fitness Enthusiast', 'Log 10 workouts', '🏋️', 'exercise', 10, totalWorkouts),
      findOrCreate('workouts_30', 'exercise', 'Workout Warrior', 'Log 30 workouts', '⚡', 'exercise', 30, totalWorkouts),
      findOrCreate('water_goal', 'hydration', 'Hydration Hero', 'Hit your daily water goal', '💧', 'hydration', 1, state.dailyGoals ? (todayWater >= state.dailyGoals.waterGoalMl ? 1 : 0) : 0),
      findOrCreate('sleep_logged', 'sleep', 'Restful Night', 'Log your sleep', '😴', 'sleep', 1, state.sleepLogs.length),
      // v1.6 fix: sleep quality is stored on a 0-100 scale, so the old
      // check for quality === 5 could never trigger.
      findOrCreate('quality_sleep', 'sleep', 'Quality Sleeper', 'Log a sleep with quality 50 or more', '🌟', 'sleep', 1, state.sleepLogs.filter((s) => s.quality >= 50).length),
      findOrCreate('first_weight', 'weight', 'First Weigh-In', 'Log your weight', '⚖️', 'weight', 1, state.weightLogs.length),
      findOrCreate('weight_10', 'weight', 'Scale Regular', 'Log weight 10 times', '📈', 'weight', 10, state.weightLogs.length),
      findOrCreate('first_vitals', 'vitals', 'Health Monitor', 'Log your first vitals', '❤️', 'vitals', 1, state.vitalsLogs.length),
      findOrCreate('streak_3', 'streak', '3-Day Streak', 'Maintain a 3-day streak', '🔥', 'streak', 3, state.streaks.currentStreak ?? 0),
      findOrCreate('streak_7', 'streak', 'Week Warrior', 'Maintain a 7-day streak', '🗓️', 'streak', 7, state.streaks.currentStreak ?? 0),
      findOrCreate('streak_30', 'streak', 'Monthly Master', 'Maintain a 30-day streak', '👑', 'streak', 30, state.streaks.currentStreak ?? 0),
      findOrCreate('photo_progress', 'general', 'Progress Snapped', 'Take your first progress photo', '📸', 'general', 1, state.progressPhotos.length),
    ];

    saveToStorage(STORAGE_KEYS.achievements, newAchievements);
    set({ achievements: newAchievements });
  },

  updateStreaks: () => {
    const state = get();
    const today = getTodayDate();
    const { streaks } = state;

    // Check if there's any activity today
    const hasActivityToday =
      state.foodLogs.some((f) => f.date === today) ||
      state.workoutLogs.some((w) => w.date === today) ||
      state.hydrationLogs.some((h) => h.date === today) ||
      state.sleepLogs.some((s) => s.date === today);

    if (!hasActivityToday) {
      // No need to update — nothing happened today
      return;
    }

    // v1.6 fix: local timezone (was UTC — broke streaks for late-night IST)
    const yesterday = (() => {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return localDateStr(d);
    })();

    let currentStreak = streaks.currentStreak ?? 0;
    let longestStreak = streaks.longestStreak ?? 0;
    let totalActiveDays = streaks.totalActiveDays ?? 0;
    const lastActiveDate = streaks.lastActiveDate;

    if (lastActiveDate === today) {
      // Already counted today — no change needed
      return;
    }

    if (lastActiveDate === yesterday) {
      // Continuing the streak
      currentStreak += 1;
    } else if (lastActiveDate !== today) {
      // Streak broken — start fresh
      currentStreak = 1;
    }

    totalActiveDays += 1;
    longestStreak = Math.max(longestStreak, currentStreak);

    const updatedStreaks: StreakData = {
      currentStreak,
      longestStreak,
      lastActiveDate: today,
      startDate: streaks.startDate ?? today,
      totalActiveDays,
    };

    saveToStorage(STORAGE_KEYS.streaks, updatedStreaks);
    set({ streaks: updatedStreaks });
  },

  // ========================================================================
  // Navigation Actions
  // ========================================================================

  navigateTo: (page: AppPage) => {
    const history = [...get().navigationHistory, get().currentPage];
    // Cap history at 50 entries
    if (history.length > 50) history.splice(0, history.length - 50);
    saveToStorage(STORAGE_KEYS.currentPage, page);
    saveToStorage(STORAGE_KEYS.navigationHistory, history);
    set({ currentPage: page, navigationHistory: history });
  },

  goBack: () => {
    const history = [...get().navigationHistory];
    if (history.length === 0) return;
    const previousPage = history.pop()!;
    saveToStorage(STORAGE_KEYS.currentPage, previousPage);
    saveToStorage(STORAGE_KEYS.navigationHistory, history);
    set({ currentPage: previousPage, navigationHistory: history });
  },

  // ========================================================================
  // UI Actions
  // ========================================================================

  setShowAiChat: (show: boolean) => {
    set({ showAiChat: show });
  },

  setIsLoading: (loading: boolean) => {
    set({ isLoading: loading });
  },

  setTheme: (theme: 'light' | 'dark' | 'system') => {
    saveToStorage(STORAGE_KEYS.theme, theme);
    set({ theme });
  },

  // ========================================================================
  // Data Management
  // ========================================================================

  exportAllData: (): ExportData => {
    const s = get();
    // v1.6: the gym store (wp_gym_v1) is part of the backup. API keys are
    // deliberately NOT exported — they must never leave the phone.
    const gymData = loadFromStorage<{ sets?: unknown[]; restSeconds?: number } | null>(
      STORAGE_KEYS.gymStore,
      null,
    );
    return {
      version: '1.1.0',
      exportedAt: new Date().toISOString(),
      user: s.currentUser,
      bodyStats: s.bodyStats,
      healthConditions: s.healthConditions,
      lifestyle: s.lifestyle,
      dailyGoals: s.dailyGoals,
      preferences: s.preferences,
      foodLogs: s.foodLogs,
      weightLogs: s.weightLogs,
      bodyMeasurements: s.bodyMeasurements,
      sleepLogs: s.sleepLogs,
      hydrationLogs: s.hydrationLogs,
      workoutLogs: s.workoutLogs,
      vitalsLogs: s.vitalsLogs,
      chatMessages: s.chatMessages,
      customFoods: s.customFoods,
      progressPhotos: s.progressPhotos,
      favoriteFoods: s.favoriteFoods,
      achievements: s.achievements,
      streaks: s.streaks,
      healthConnectStatus: s.healthConnectStatus,
      todaySteps: s.todaySteps,
      gym: gymData,
    } as ExportData;
  },

  importAllData: (json: ExportData) => {
    // v1.6: validate the backup before touching ANY stored data. The old
    // import accepted anything (including raw Excel row objects) and could
    // corrupt every slice. A valid backup is a JSON object with a version
    // string and array-shaped log lists.
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      throw new Error('Invalid backup file: expected a JSON object.');
    }
    if (typeof json.version !== 'string' || json.version.length === 0) {
      throw new Error(
        'Invalid backup file: missing version. Use a backup exported from Weight Pro (JSON), not a spreadsheet.',
      );
    }
    const arrayKeys: Array<keyof ExportData> = [
      'foodLogs', 'weightLogs', 'bodyMeasurements', 'sleepLogs', 'hydrationLogs',
      'workoutLogs', 'vitalsLogs', 'chatMessages', 'customFoods', 'progressPhotos',
      'favoriteFoods', 'achievements',
    ];
    for (const key of arrayKeys) {
      const value = json[key];
      if (value !== undefined && value !== null && !Array.isArray(value)) {
        throw new Error(`Invalid backup file: "${String(key)}" must be a list.`);
      }
    }
    if (json.user !== undefined && json.user !== null && typeof json.user !== 'object') {
      throw new Error('Invalid backup file: "user" must be an object.');
    }
    if (json.gym !== undefined && json.gym !== null && (typeof json.gym !== 'object' || Array.isArray(json.gym))) {
      throw new Error('Invalid backup file: "gym" must be an object.');
    }

    // Persist every section
    if (json.user) saveToStorage(STORAGE_KEYS.user, json.user);
    if (json.bodyStats) saveToStorage(STORAGE_KEYS.bodyStats, json.bodyStats);
    if (json.healthConditions) saveToStorage(STORAGE_KEYS.healthConditions, json.healthConditions);
    if (json.lifestyle) saveToStorage(STORAGE_KEYS.lifestyle, json.lifestyle);
    if (json.dailyGoals) saveToStorage(STORAGE_KEYS.dailyGoals, json.dailyGoals);
    if (json.preferences) saveToStorage(STORAGE_KEYS.preferences, json.preferences);
    saveToStorage(STORAGE_KEYS.foodLogs, json.foodLogs ?? []);
    saveToStorage(STORAGE_KEYS.weightLogs, json.weightLogs ?? []);
    saveToStorage(STORAGE_KEYS.bodyMeasurements, json.bodyMeasurements ?? []);
    saveToStorage(STORAGE_KEYS.sleepLogs, json.sleepLogs ?? []);
    saveToStorage(STORAGE_KEYS.hydrationLogs, json.hydrationLogs ?? []);
    saveToStorage(STORAGE_KEYS.workoutLogs, json.workoutLogs ?? []);
    saveToStorage(STORAGE_KEYS.vitalsLogs, json.vitalsLogs ?? []);
    saveToStorage(STORAGE_KEYS.chatMessages, json.chatMessages ?? []);
    saveToStorage(STORAGE_KEYS.customFoods, json.customFoods ?? []);
    saveToStorage(STORAGE_KEYS.progressPhotos, json.progressPhotos ?? []);
    saveToStorage(STORAGE_KEYS.favoriteFoods, json.favoriteFoods ?? []);
    saveToStorage(STORAGE_KEYS.achievements, json.achievements ?? []);
    saveToStorage(STORAGE_KEYS.streaks, json.streaks ?? DEFAULT_STREAKS);
    saveToStorage(STORAGE_KEYS.healthConnect, json.healthConnectStatus ?? DEFAULT_HEALTH_CONNECT);
    saveToStorage(STORAGE_KEYS.todaySteps, json.todaySteps ?? 0);
    // Gym data: restore when present. Old backups without gym data leave the
    // local gym store untouched rather than wiping it.
    if (json.gym && Array.isArray((json.gym as { sets?: unknown[] }).sets)) {
      saveToStorage(STORAGE_KEYS.gymStore, json.gym);
    }

    set({
      currentUser: json.user ?? null,
      isAuthenticated: json.user != null,
      bodyStats: json.bodyStats ?? null,
      healthConditions: json.healthConditions ?? null,
      lifestyle: json.lifestyle ?? null,
      dailyGoals: json.dailyGoals ?? null,
      preferences: json.preferences ?? null,
      foodLogs: json.foodLogs ?? [],
      weightLogs: json.weightLogs ?? [],
      bodyMeasurements: json.bodyMeasurements ?? [],
      sleepLogs: json.sleepLogs ?? [],
      hydrationLogs: json.hydrationLogs ?? [],
      workoutLogs: json.workoutLogs ?? [],
      vitalsLogs: json.vitalsLogs ?? [],
      chatMessages: json.chatMessages ?? [],
      customFoods: json.customFoods ?? [],
      progressPhotos: json.progressPhotos ?? [],
      favoriteFoods: json.favoriteFoods ?? [],
      achievements: json.achievements ?? [],
      streaks: json.streaks ?? DEFAULT_STREAKS,
      healthConnectStatus: json.healthConnectStatus ?? DEFAULT_HEALTH_CONNECT,
      todaySteps: json.todaySteps ?? 0,
    });
  },

  clearAllData: () => {
    // Remove every tracked key — v1.6 also covers the gym store and the
    // previously orphaned keys (weight reminder flag, AI usage counters),
    // so "Clear All Data" really clears everything.
    Object.values(STORAGE_KEYS).forEach((key) => removeFromStorage(key));

    set({
      currentPage: 'auth',
      navigationHistory: [],
      currentUser: null,
      isAuthenticated: false,
      onboardingComplete: false,
      bodyStats: null,
      healthConditions: null,
      lifestyle: null,
      dailyGoals: null,
      preferences: null,
      foodLogs: [],
      customFoods: [],
      favoriteFoods: [],
      weightLogs: [],
      bodyMeasurements: [],
      progressPhotos: [],
      sleepLogs: [],
      hydrationLogs: [],
      workoutLogs: [],
      todaySteps: 0,
      vitalsLogs: [],
      chatMessages: [],
      healthConnectStatus: DEFAULT_HEALTH_CONNECT,
      achievements: DEFAULT_ACHIEVEMENTS,
      streaks: DEFAULT_STREAKS,
      showAiChat: false,
      isLoading: false,
      theme: 'system',
      apiKeys: DEFAULT_API_KEYS,
    });
  },
}));

// =============================================================================
// Standalone Helper Functions
// =============================================================================
// These read from the store via `useAppStore.getState()` so they can be used
// outside React components.
// =============================================================================

/** Returns today's date as YYYY-MM-DD in the device's LOCAL timezone.
 *  v1.6 fix: the old version used toISOString() (UTC), so food logged
 *  between 00:00 and 05:30 in India landed on yesterday's diary. */
export function getTodayDate(): string {
  return localDateStr(new Date());
}

/** Get all food logs for a specific date */
export function getFoodLogsForDate(date: string): FoodLogEntry[] {
  return useAppStore.getState().foodLogs.filter((f) => f.date === date);
}

/** Get all weight logs for a specific date */
export function getWeightLogsForDate(date: string): WeightLog[] {
  return useAppStore.getState().weightLogs.filter((w) => w.date === date);
}

/** Get all sleep logs for a specific date */
export function getSleepLogsForDate(date: string): SleepLog[] {
  return useAppStore.getState().sleepLogs.filter((s) => s.date === date);
}

/** Get all workout logs for a specific date */
export function getWorkoutLogsForDate(date: string): WorkoutLog[] {
  return useAppStore.getState().workoutLogs.filter((w) => w.date === date);
}

/** Get all vitals logs for a specific date */
export function getVitalsLogsForDate(date: string): VitalsLog[] {
  return useAppStore.getState().vitalsLogs.filter((v) => v.date === date);
}

/** Get total water intake in ml for a specific date */
export function getHydrationForDate(date: string): number {
  return useAppStore
    .getState()
    .hydrationLogs.filter((h) => h.date === date)
    .reduce((sum, h) => sum + (h.waterMl ?? h.amountMl ?? 0), 0);
}

/** Get today's calorie & macro summary */
export function getTodayCalories(): DayNutritionSummary {
  const today = getTodayDate();
  const logs = getFoodLogsForDate(today);
  return {
    eaten: logs.reduce((s, f) => s + f.calories, 0),
    protein: logs.reduce((s, f) => s + f.protein, 0),
    carbs: logs.reduce((s, f) => s + f.carbs, 0),
    fat: logs.reduce((s, f) => s + f.fat, 0),
    fiber: logs.reduce((s, f) => s + (f.fiber ?? 0), 0),
    sugar: logs.reduce((s, f) => s + (f.sugar ?? 0), 0),
    sodium: logs.reduce((s, f) => s + (f.sodium ?? 0), 0),
  };
}

/** Get today's steps count */
export function getTodaySteps(): number {
  return useAppStore.getState().todaySteps;
}

/** Get today's total water in ml */
export function getTodayWater(): number {
  return getHydrationForDate(getTodayDate());
}

/** Get today's sleep log (latest entry) */
export function getTodaySleep(): SleepLog | null {
  const logs = getSleepLogsForDate(getTodayDate());
  return logs.length > 0 ? logs[logs.length - 1] : null;
}

/** Get today's weight (latest entry) */
export function getTodayWeight(): number | null {
  const logs = getWeightLogsForDate(getTodayDate());
  return logs.length > 0 ? (logs[logs.length - 1].weightKg ?? null) : null;
}

/** Get the most recent vitals log */
export function getLatestVitals(): VitalsLog | null {
  const logs = useAppStore.getState().vitalsLogs;
  return logs.length > 0 ? logs[logs.length - 1] : null;
}

/**
 * Get aggregated data for the last `days` days.
 * Returns one entry per day with totals/averages.
 * v1.6: day boundaries are local-timezone (was UTC).
 */
export function getWeekData(days: number = 7): WeekAggregation[] {
  const state = useAppStore.getState();
  const result: WeekAggregation[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = localDateStr(d);

    const dayFood = state.foodLogs.filter((f) => f.date === dateStr);
    const dayHydration = state.hydrationLogs.filter((h) => h.date === dateStr);
    const daySleep = state.sleepLogs.filter((s) => s.date === dateStr);
    const dayWeight = state.weightLogs.filter((w) => w.date === dateStr);

    result.push({
      date: dateStr,
      calories: dayFood.reduce((s, f) => s + f.calories, 0),
      protein: dayFood.reduce((s, f) => s + f.protein, 0),
      carbs: dayFood.reduce((s, f) => s + f.carbs, 0),
      fat: dayFood.reduce((s, f) => s + f.fat, 0),
      waterMl: dayHydration.reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0),
      steps: i === 0 ? state.todaySteps : 0, // Only today's steps are tracked
      sleepHours: daySleep.reduce((s, sl) => s + sl.totalHours, 0),
      weightKg: dayWeight.length > 0 ? (dayWeight[dayWeight.length - 1].weightKg ?? null) : null,
    });
  }

  return result;
}
