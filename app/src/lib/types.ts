// User & Auth
export interface User {
  id: string;
  email: string;
  password?: string; // legacy plain text field — removed on next login
  passwordHash?: string; // salted SHA-256, never the password itself
  passwordSalt?: string;
  name: string;
  age?: number;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  profilePhoto?: string; // base64
  securityQuestion?: string;
  securityAnswer?: string;
  createdAt: string;
  updatedAt?: string;
  isOnboarded?: boolean;
}

// Body Stats
export interface BodyStats {
  height: number; // cm
  heightUnit: 'cm' | 'ft';
  heightFeet?: number;
  heightInches?: number;
  currentWeight: number; // kg
  weightUnit: 'kg' | 'lbs';
  targetWeight: number; // kg
  targetDate: string;
  bodyType: 'Ectomorph' | 'Mesomorph' | 'Endomorph';
}

// Health Conditions
export interface HealthConditions {
  diabetesType1: boolean;
  diabetesType2: boolean;
  highBloodPressure: boolean;
  pcos: boolean;
  thyroidHypo: boolean;
  thyroidHyper: boolean;
  highCholesterol: boolean;
  heartCondition: boolean;
  none: boolean;
}

// Lifestyle
export interface Lifestyle {
  activityLevel: 'Sedentary' | 'Lightly Active' | 'Moderate' | 'Very Active' | 'Athlete';
  goal: 'Lose Weight' | 'Maintain' | 'Gain Muscle' | 'Improve Fitness' | 'Manage Health';
  dietaryPreference: 'Vegetarian' | 'Vegan' | 'Non-Veg' | 'Eggetarian' | 'Keto' | 'Diabetic-friendly' | 'Low Sodium' | 'Gluten Free';
  allergies: string[];
}

// Daily Goals
export interface DailyGoals {
  calorieGoal: number;
  stepGoal: number;
  waterGoalMl: number;
  sleepGoalHours: number;
  workoutDaysPerWeek: number;
  waterGoal?: number; // alias used by some components
}

// Preferences
export interface Preferences {
  unitSystem: 'Metric' | 'Imperial';
  wakeUpTime: string;
  sleepTime: string;
  notifications: boolean;
  theme: 'Light' | 'Dark' | 'Auto';
  fontSize: 'S' | 'M' | 'L' | 'XL';
  language: 'English' | 'Hindi';
  dailyWeightPrompt: boolean;  // default true
  weightReminderTime: string;  // default '08:00'
}

// Food Item (from database)
export interface FoodItem {
  id: string;
  name: string;
  category: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  isPer100ml?: boolean;
  healthWarnings?: string[];
}

// Food Log Entry
export interface FoodLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  meal: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  foodId: string;
  foodName: string;
  quantity: number;
  unit: 'g' | 'ml' | 'pieces' | 'cups' | 'tbsp';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  sugar?: number;
  sodium?: number;
  timestamp: string;
}

// Weight Log
export interface WeightLog {
  id: string;
  date: string;
  weight: number; // kg
  weightKg?: number; // alias used by store
  bodyFat?: number;
  notes?: string;
}

// Body Measurements
export interface BodyMeasurements {
  id: string;
  date: string;
  waist?: number;
  hip?: number;
  chest?: number;
  arms?: number;
  thighs?: number;
  neck?: number;
}

// Sleep Log
export interface SleepLog {
  id: string;
  date: string;
  totalHours: number;
  deepHours: number;
  remHours: number;
  lightHours: number;
  awakeHours: number;
  quality: number; // 0-100
  bedtime: string;
  wakeTime: string;
}

// Hydration Log
export interface HydrationLog {
  id: string;
  date: string;
  amountMl: number;
  waterMl?: number; // alias used by store
  timestamp: string;
}

// Activity/Workout Log
export interface WorkoutLog {
  id: string;
  date: string;
  type: string;
  durationMinutes: number;
  caloriesBurned: number;
  steps?: number;
  distance?: number; // meters
  heartRateAvg?: number;
  notes?: string;
}

// Vitals
export interface VitalsLog {
  id: string;
  date: string;
  timestamp: string;
  heartRateResting?: number;
  heartRateActive?: number;
  heartRateMin?: number;
  heartRateMax?: number;
  spo2?: number;
  bpSystolic?: number;
  bpDiastolic?: number;
  bloodGlucose?: number;
  bloodGlucoseType?: 'Fasting' | 'Post-meal';
  respiratoryRate?: number;
  vo2Max?: number;
  floorsClimbed?: number;
}

// Daily Summary
export interface DailySummary {
  date: string;
  caloriesEaten: number;
  caloriesBurned: number;
  bmrCalories: number;
  netCalories: number;
  proteinTotal: number;
  carbsTotal: number;
  fatTotal: number;
  steps: number;
  distanceMeters: number;
  waterMl: number;
  sleepHours: number;
  weight?: number;
}

// Achievement
export interface Achievement {
  id: string;
  type?: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt?: string;
  earnedAt?: string;
  progress?: number;
  target?: number;
  category: 'logging' | 'steps' | 'water' | 'sleep' | 'weight' | 'streak' | 'food' | 'exercise' | 'hydration' | 'vitals' | 'general';
}

// Streak
export interface StreakData {
  currentLoggingStreak?: number;
  longestLoggingStreak?: number;
  currentStepStreak?: number;
  longestStepStreak?: number;
  currentWaterStreak?: number;
  longestWaterStreak?: number;
  currentSleepStreak?: number;
  longestSleepStreak?: number;
  lastUpdated?: string;
  // Store uses these fields
  currentStreak?: number;
  longestStreak?: number;
  lastActiveDate?: string | null;
  startDate?: string | null;
  totalActiveDays?: number;
}

// AI Chat Message
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

// Progress Photo
export interface ProgressPhoto {
  id: string;
  date: string;
  photo: string; // base64
  weight?: number;
  notes?: string;
}

// Custom Food
export interface CustomFood {
  id: string;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  category: string;
  addedAt: string;
}

// Health Connect Status
export interface HealthConnectStatus {
  connected: boolean;
  lastSyncTime?: string;
  lastSyncAt?: string | null;
  permissionsGranted?: string[];
  permissions?: string[];
  provider?: string;
  syncEnabled?: boolean;
}

// Weekly AI Report
export interface WeeklyReport {
  id: string;
  weekStart: string;
  weekEnd: string;
  avgCaloriesEaten: number;
  avgCaloriesBurned: number;
  totalSteps: number;
  weightChange: number;
  calorieConsistencyScore: number;
  nutrientGaps: string[];
  sleepQualityImpact: string;
  activityBalance: string;
  actionItems: string[];
  motivationalMessage: string;
  aiSummary: string;
}

// Notification Settings
export interface NotificationSettings {
  breakfastReminder: boolean;
  lunchReminder: boolean;
  dinnerReminder: boolean;
  waterReminders: boolean;
  stepReminder: boolean;
  bedtimeReminder: boolean;
  healthTips: boolean;
  weeklyReport: boolean;
  achievementAlerts: boolean;
}

// Day Nutrition Summary (for helper functions)
export interface DayNutritionSummary {
  eaten: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
}

// Week Aggregation (for helper functions)
export interface WeekAggregation {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
  steps: number;
  sleepHours: number;
  weightKg: number | null;
}

// Export Data (for import/export)
export interface ExportData {
  version: string;
  exportedAt: string;
  user: User | null;
  bodyStats: BodyStats | null;
  healthConditions: HealthConditions | null;
  lifestyle: Lifestyle | null;
  dailyGoals: DailyGoals | null;
  preferences: Preferences | null;
  foodLogs: FoodLogEntry[];
  weightLogs: WeightLog[];
  bodyMeasurements: BodyMeasurements[];
  sleepLogs: SleepLog[];
  hydrationLogs: HydrationLog[];
  workoutLogs: WorkoutLog[];
  vitalsLogs: VitalsLog[];
  chatMessages: ChatMessage[];
  customFoods: CustomFood[];
  progressPhotos: ProgressPhoto[];
  favoriteFoods: string[];
  achievements: Achievement[];
  streaks: StreakData;
  healthConnectStatus: HealthConnectStatus;
  todaySteps: number;
}

// API Keys (stored locally, never sent to our server)
export interface ApiKeys {
  geminiApiKey: string;
  groqApiKey: string;
  glmApiKey: string; // GLM uses z-ai-web-dev-sdk, no key needed — 'built-in'
  openRouterApiKey: string; // OpenRouter — 3rd AI provider
}

// Page type for navigation
export type AppPage =
  | 'splash'
  | 'auth'
  | 'onboarding'
  | 'dashboard'
  | 'food-log'
  | 'food-database'
  | 'weight-tracker'
  | 'activity'
  | 'workout-logger'
  | 'gym'
  | 'sleep'
  | 'hydration'
  | 'vitals'
  | 'bmi'
  | 'analytics'
  | 'ai-chat'
  | 'progress-photos'
  | 'export'
  | 'reports'
  | 'achievements'
  | 'health-connect'
  | 'settings';
