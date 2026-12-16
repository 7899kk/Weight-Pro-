'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useAppStore, getTodayDate } from '@/stores/app-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  ArrowLeft, Trophy, Flame, Footprints, Droplets, Moon,
  Dumbbell, Scale, Apple, Heart, Target, Star, Brain,
  TrendingUp, Lock, Unlock, Award, Zap,
} from 'lucide-react';
import { toast } from 'sonner';

// =============================================================================
// Achievement Definitions
// =============================================================================

interface AchievementDef {
  id: string;
  icon: string;
  title: string;
  description: string;
  category: 'logging' | 'steps' | 'water' | 'sleep' | 'weight' | 'streak' | 'workout' | 'vitals' | 'nutrition' | 'general';
  checkUnlocked: (state: {
    foodLogs: number;
    workoutLogs: number;
    hydrationLogs: number;
    sleepLogs: number;
    weightLogs: number;
    vitalsLogs: number;
    dailyGoals: number;
    stepStreak: number;
    waterStreak: number;
    sleepStreak: number;
    loggingStreak: number;
    has10KSteps: boolean;
    hasWeightMilestone: boolean;
    hasYogaSessions: boolean;
  }) => boolean;
}

const ACHIEVEMENT_DEFS: AchievementDef[] = [
  {
    id: 'first_step',
    icon: '🏆',
    title: 'First Step',
    description: 'Log your first food entry',
    category: 'logging',
    checkUnlocked: (s) => s.foodLogs > 0,
  },
  {
    id: '10k_steps',
    icon: '🏃',
    title: '10K Steps',
    description: 'Reach 10,000 steps in a day',
    category: 'steps',
    checkUnlocked: (s) => s.has10KSteps,
  },
  {
    id: '7_day_streak',
    icon: '🔥',
    title: '7-Day Streak',
    description: 'Log food 7 days in a row',
    category: 'streak',
    checkUnlocked: (s) => s.loggingStreak >= 7,
  },
  {
    id: 'hydration_hero',
    icon: '💧',
    title: 'Hydration Hero',
    description: 'Meet water goal 7 days in a row',
    category: 'water',
    checkUnlocked: (s) => s.waterStreak >= 7,
  },
  {
    id: 'sleep_champion',
    icon: '😴',
    title: 'Sleep Champion',
    description: 'Meet sleep goal 7 days in a row',
    category: 'sleep',
    checkUnlocked: (s) => s.sleepStreak >= 7,
  },
  {
    id: 'weight_milestone',
    icon: '⚖️',
    title: 'Weight Milestone',
    description: 'Lose/Gain first kg toward target',
    category: 'weight',
    checkUnlocked: (s) => s.hasWeightMilestone,
  },
  {
    id: 'workout_warrior',
    icon: '🏋️',
    title: 'Workout Warrior',
    description: 'Log 10 workouts',
    category: 'workout',
    checkUnlocked: (s) => s.workoutLogs >= 10,
  },
  {
    id: 'data_analyst',
    icon: '📊',
    title: 'Data Analyst',
    description: 'Export data for the first time',
    category: 'general',
    checkUnlocked: () => false, // Set externally when user exports
  },
  {
    id: 'goal_getter',
    icon: '🎯',
    title: 'Goal Getter',
    description: 'Meet all daily goals 3 days in a row',
    category: 'general',
    checkUnlocked: (s) => s.dailyGoals >= 3,
  },
  {
    id: '30_day_streak',
    icon: '🌟',
    title: '30-Day Streak',
    description: 'Log food 30 days in a row',
    category: 'streak',
    checkUnlocked: (s) => s.loggingStreak >= 30,
  },
  {
    id: 'fitness_fan',
    icon: '💪',
    title: 'Fitness Fan',
    description: 'Log 30 workouts',
    category: 'workout',
    checkUnlocked: (s) => s.workoutLogs >= 30,
  },
  {
    id: 'zen_master',
    icon: '🧘',
    title: 'Zen Master',
    description: 'Log 20 yoga sessions',
    category: 'workout',
    checkUnlocked: (s) => s.hasYogaSessions,
  },
  {
    id: 'nutrition_pro',
    icon: '🍎',
    title: 'Nutrition Pro',
    description: 'Log 100 food entries',
    category: 'nutrition',
    checkUnlocked: (s) => s.foodLogs >= 100,
  },
  {
    id: 'vitals_vigilant',
    icon: '❤️',
    title: 'Vitals Vigilant',
    description: 'Log vitals 7 days in a row',
    category: 'vitals',
    checkUnlocked: (s) => s.vitalsLogs >= 7,
  },
];

// =============================================================================
// Streak Helper Functions
// =============================================================================

function calculateConsecutiveDays(dates: string[]): number {
  if (dates.length === 0) return 0;
  const sorted = [...dates].sort().reverse();
  const today = getTodayDate();
  const yesterday = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  })();

  if (sorted[0] !== today && sorted[0] !== yesterday) return 0;

  let streak = 1;
  for (let i = 0; i < sorted.length - 1; i++) {
    const curr = new Date(sorted[i]);
    const prev = new Date(sorted[i + 1]);
    const diff = (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24);
    if (Math.round(diff) === 1) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function calculateLongestStreak(dates: string[]): number {
  if (dates.length === 0) return 0;
  const sorted = [...dates].sort();
  let longest = 1;
  let current = 1;

  for (let i = 1; i < sorted.length; i++) {
    const curr = new Date(sorted[i]);
    const prev = new Date(sorted[i - 1]);
    const diff = (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24);
    if (Math.round(diff) === 1) {
      current++;
      longest = Math.max(longest, current);
    } else if (Math.round(diff) > 1) {
      current = 1;
    }
  }
  return longest;
}

// =============================================================================
// Achievements Page Component
// =============================================================================

export default function AchievementsPage() {
  const {
    achievements, streaks, foodLogs, workoutLogs, hydrationLogs,
    sleepLogs, weightLogs, vitalsLogs, dailyGoals, bodyStats, currentUser,
    updateAchievements, updateStreaks, goBack,
  } = useAppStore();

  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Update achievements & streaks on mount
  useEffect(() => {
    updateAchievements();
    updateStreaks();
  }, [updateAchievements, updateStreaks]);

  // ===========================================================================
  // Streak Calculations
  // ===========================================================================

  const streakData = useMemo(() => {
    const today = getTodayDate();

    // Food logging streak
    const foodDates = [...new Set(foodLogs.map((f) => f.date))];
    const loggingStreak = calculateConsecutiveDays(foodDates);
    const longestLoggingStreak = calculateLongestStreak(foodDates);

    // Step streak (days with step data from workouts)
    const stepDates = [...new Set(workoutLogs.filter((w) => (w.steps ?? 0) > 0).map((w) => w.date))];
    const stepStreak = calculateConsecutiveDays(stepDates);
    const longestStepStreak = calculateLongestStreak(stepDates);

    // Water streak
    const waterGoal = dailyGoals?.waterGoalMl ?? 2500;
    const waterByDate: Record<string, number> = {};
    hydrationLogs.forEach((h) => {
      const ml = h.waterMl ?? h.amountMl ?? 0;
      waterByDate[h.date] = (waterByDate[h.date] ?? 0) + ml;
    });
    const waterDates = Object.entries(waterByDate).filter(([, v]) => v >= waterGoal).map(([k]) => k);
    const waterStreak = calculateConsecutiveDays(waterDates);
    const longestWaterStreak = calculateLongestStreak(waterDates);

    // Sleep streak
    const sleepGoal = dailyGoals?.sleepGoalHours ?? 7;
    const sleepDates = sleepLogs.filter((s) => s.totalHours >= sleepGoal).map((s) => s.date);
    const sleepStreak = calculateConsecutiveDays(sleepDates);
    const longestSleepStreak = calculateLongestStreak(sleepDates);

    return {
      logging: { current: loggingStreak, longest: longestLoggingStreak },
      steps: { current: stepStreak, longest: longestStepStreak },
      water: { current: waterStreak, longest: longestWaterStreak },
      sleep: { current: sleepStreak, longest: longestSleepStreak },
    };
  }, [foodLogs, workoutLogs, hydrationLogs, sleepLogs, dailyGoals]);

  // Also use the store streak data
  const storeStreak = useMemo(() => {
    return {
      current: streaks.currentStreak ?? streaks.currentLoggingStreak ?? 0,
      longest: streaks.longestStreak ?? streaks.longestLoggingStreak ?? 0,
    };
  }, [streaks]);

  // ===========================================================================
  // Achievement Unlock Status
  // ===========================================================================

  const achievementStatuses = useMemo(() => {
    const today = getTodayDate();

    // Check if user has 10K steps on any day
    const has10KSteps = workoutLogs.some((w) => (w.steps ?? 0) >= 10000) || (useAppStore.getState().todaySteps >= 10000);

    // Check weight milestone (first kg toward target)
    let hasWeightMilestone = false;
    if (bodyStats && weightLogs.length > 0) {
      const sorted = [...weightLogs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const firstWeight = sorted[0].weight;
      const latestWeight = sorted[sorted.length - 1].weight;
      const targetWeight = bodyStats.targetWeight;
      if (targetWeight < firstWeight && latestWeight <= firstWeight - 1) hasWeightMilestone = true;
      if (targetWeight > firstWeight && latestWeight >= firstWeight + 1) hasWeightMilestone = true;
    }

    // Check for yoga sessions
    const yogaCount = workoutLogs.filter((w) =>
      w.type.toLowerCase().includes('yoga') || w.type.toLowerCase().includes('meditation')
    ).length;
    const hasYogaSessions = yogaCount >= 20;

    // Check for consecutive days all goals met
    const goalMetDates: string[] = [];
    const calorieGoal = dailyGoals?.calorieGoal ?? 2000;
    const stepGoal = dailyGoals?.stepGoal ?? 10000;
    const waterGoal = dailyGoals?.waterGoalMl ?? 2500;
    const sleepGoal = dailyGoals?.sleepGoalHours ?? 7;

    const allDates = [...new Set([
      ...foodLogs.map((f) => f.date),
      ...workoutLogs.map((w) => w.date),
      ...hydrationLogs.map((h) => h.date),
      ...sleepLogs.map((s) => s.date),
    ])];

    allDates.forEach((date) => {
      const dayCal = foodLogs.filter((f) => f.date === date).reduce((s, f) => s + f.calories, 0);
      const daySteps = workoutLogs.filter((w) => w.date === date).reduce((s, w) => s + (w.steps ?? 0), 0);
      const dayWater = hydrationLogs.filter((h) => h.date === date).reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0);
      const daySleep = sleepLogs.filter((s) => s.date === date);
      const sleepHrs = daySleep.length > 0 ? daySleep[daySleep.length - 1].totalHours : 0;

      const metCal = dayCal >= calorieGoal * 0.9 && dayCal <= calorieGoal * 1.1;
      const metSteps = daySteps >= stepGoal;
      const metWater = dayWater >= waterGoal;
      const metSleep = sleepHrs >= sleepGoal;

      if (metCal && metSteps && metWater && metSleep) {
        goalMetDates.push(date);
      }
    });

    const goalGetterStreak = calculateConsecutiveDays(goalMetDates);

    // Vitals consecutive days
    const vitalsDates = [...new Set(vitalsLogs.map((v) => v.date))];
    const vitalsStreak = calculateConsecutiveDays(vitalsDates);

    const checkState = {
      foodLogs: foodLogs.length,
      workoutLogs: workoutLogs.length,
      hydrationLogs: hydrationLogs.length,
      sleepLogs: sleepLogs.length,
      weightLogs: weightLogs.length,
      vitalsLogs: vitalsStreak,
      dailyGoals: goalGetterStreak,
      stepStreak: streakData.steps.current,
      waterStreak: streakData.water.current,
      sleepStreak: streakData.sleep.current,
      loggingStreak: streakData.logging.current,
      has10KSteps,
      hasWeightMilestone,
      hasYogaSessions,
    };

    return ACHIEVEMENT_DEFS.map((def) => {
      const unlocked = def.checkUnlocked(checkState);
      const existingAchievement = achievements.find((a) => a.id === def.id);
      const existingEarnedAt = existingAchievement?.earnedAt ?? null;

      return {
        ...def,
        unlocked,
        unlockedAt: unlocked ? (existingEarnedAt ?? today) : null,
        progress: existingAchievement ? (existingAchievement.progress ?? (unlocked ? 100 : 0)) : (unlocked ? 100 : 0),
      };
    });
  }, [achievements, foodLogs, workoutLogs, hydrationLogs, sleepLogs, weightLogs, vitalsLogs, dailyGoals, bodyStats, streakData]);

  // ===========================================================================
  // Stats
  // ===========================================================================

  const unlockedCount = achievementStatuses.filter((a) => a.unlocked).length;
  const totalAchievements = achievementStatuses.length;
  const unlockPercentage = Math.round((unlockedCount / totalAchievements) * 100);

  // Filter
  const filteredAchievements = useMemo(() => {
    if (filterCategory === 'all') return achievementStatuses;
    if (filterCategory === 'unlocked') return achievementStatuses.filter((a) => a.unlocked);
    if (filterCategory === 'locked') return achievementStatuses.filter((a) => !a.unlocked);
    return achievementStatuses.filter((a) => a.category === filterCategory);
  }, [achievementStatuses, filterCategory]);

  // ===========================================================================
  // Render
  // ===========================================================================

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/50 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Achievements</h1>
            <p className="text-xs text-muted-foreground">
              {unlockedCount}/{totalAchievements} unlocked ({unlockPercentage}%)
            </p>
          </div>
          <Trophy className="h-5 w-5 text-[#6366f1]" />
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
        {/* ================================================================== */}
        {/* STREAKS SECTION                                                    */}
        {/* ================================================================== */}
        <Card className="border-0 shadow-lg shadow-pink-100/50 dark:shadow-pink-900/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Flame className="h-4 w-4 text-orange-500" />
              Current Streaks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              {/* Logging Streak */}
              <div className="p-3 rounded-xl bg-gradient-to-br from-orange-50 to-orange-100/50 dark:from-orange-900/20 dark:to-orange-800/10 border border-orange-200 dark:border-orange-800">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">🔥</span>
                  <span className="text-xs font-semibold text-orange-700 dark:text-orange-400">Logging</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-orange-600 dark:text-orange-300" key={streakData.logging.current}>
                    {streakData.logging.current}
                  </span>
                  <span className="text-xs text-orange-500 dark:text-orange-400">days</span>
                </div>
                <div className="flex items-center gap-1 mt-1 text-[10px] text-orange-500/70 dark:text-orange-400/70">
                  <TrendingUp className="w-3 h-3" />
                  <span>Best: {streakData.logging.longest} days</span>
                </div>
                {streakData.logging.current > 0 && (
                  <div className="mt-2 flex gap-0.5">
                    {Array.from({ length: Math.min(streakData.logging.current, 7) }).map((_, i) => (
                      <div
                        key={i}
                        className="flex-1 h-1.5 rounded-full bg-orange-400"
                        style={{ animationDelay: `${i * 100}ms` }}
                      />
                    ))}
                    {streakData.logging.current > 7 && (
                      <span className="text-[8px] text-orange-500 ml-1">+{streakData.logging.current - 7}</span>
                    )}
                  </div>
                )}
              </div>

              {/* Step Streak */}
              <div className="p-3 rounded-xl bg-gradient-to-br from-pink-50 to-green-100/50 dark:from-pink-900/20 dark:to-green-800/10 border border-pink-200 dark:border-pink-800">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">👟</span>
                  <span className="text-xs font-semibold text-pink-700 dark:text-pink-400">Steps</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-pink-600 dark:text-pink-300" key={streakData.steps.current}>
                    {streakData.steps.current}
                  </span>
                  <span className="text-xs text-pink-500 dark:text-pink-400">days</span>
                </div>
                <div className="flex items-center gap-1 mt-1 text-[10px] text-pink-500/70 dark:text-pink-400/70">
                  <TrendingUp className="w-3 h-3" />
                  <span>Best: {streakData.steps.longest} days</span>
                </div>
                {streakData.steps.current > 0 && (
                  <div className="mt-2 flex gap-0.5">
                    {Array.from({ length: Math.min(streakData.steps.current, 7) }).map((_, i) => (
                      <div key={i} className="flex-1 h-1.5 rounded-full bg-pink-400" />
                    ))}
                  </div>
                )}
              </div>

              {/* Water Streak */}
              <div className="p-3 rounded-xl bg-gradient-to-br from-blue-50 to-blue-100/50 dark:from-blue-900/20 dark:to-blue-800/10 border border-blue-200 dark:border-blue-800">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">💧</span>
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">Water</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-blue-600 dark:text-blue-300" key={streakData.water.current}>
                    {streakData.water.current}
                  </span>
                  <span className="text-xs text-blue-500 dark:text-blue-400">days</span>
                </div>
                <div className="flex items-center gap-1 mt-1 text-[10px] text-blue-500/70 dark:text-blue-400/70">
                  <TrendingUp className="w-3 h-3" />
                  <span>Best: {streakData.water.longest} days</span>
                </div>
                {streakData.water.current > 0 && (
                  <div className="mt-2 flex gap-0.5">
                    {Array.from({ length: Math.min(streakData.water.current, 7) }).map((_, i) => (
                      <div key={i} className="flex-1 h-1.5 rounded-full bg-blue-400" />
                    ))}
                  </div>
                )}
              </div>

              {/* Sleep Streak */}
              <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-50 to-indigo-100/50 dark:from-indigo-900/20 dark:to-indigo-800/10 border border-indigo-200 dark:border-indigo-800">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">😴</span>
                  <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">Sleep</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-indigo-600 dark:text-indigo-300" key={streakData.sleep.current}>
                    {streakData.sleep.current}
                  </span>
                  <span className="text-xs text-indigo-500 dark:text-indigo-400">days</span>
                </div>
                <div className="flex items-center gap-1 mt-1 text-[10px] text-indigo-500/70 dark:text-indigo-400/70">
                  <TrendingUp className="w-3 h-3" />
                  <span>Best: {streakData.sleep.longest} days</span>
                </div>
                {streakData.sleep.current > 0 && (
                  <div className="mt-2 flex gap-0.5">
                    {Array.from({ length: Math.min(streakData.sleep.current, 7) }).map((_, i) => (
                      <div key={i} className="flex-1 h-1.5 rounded-full bg-indigo-400" />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Global Streak from Store */}
            {storeStreak.current > 0 && (
              <div className="mt-3 p-3 rounded-lg bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800 text-center">
                <div className="flex items-center justify-center gap-2">
                  <Flame className="w-5 h-5 text-orange-500" />
                  <span className="text-sm font-semibold text-orange-700 dark:text-orange-300">
                    {storeStreak.current}-Day Overall Streak!
                  </span>
                </div>
                <p className="text-xs text-orange-500 mt-0.5">
                  Longest: {storeStreak.longest} days
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* OVERALL PROGRESS                                                   */}
        {/* ================================================================== */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Achievement Progress</span>
              <span className="text-sm font-bold text-[#6366f1]">{unlockPercentage}%</span>
            </div>
            <Progress value={unlockPercentage} className="h-3" />
            <p className="text-xs text-muted-foreground mt-2">
              {unlockedCount} of {totalAchievements} achievements unlocked
            </p>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* FILTER BUTTONS                                                     */}
        {/* ================================================================== */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'unlocked', label: 'Unlocked' },
            { id: 'locked', label: 'Locked' },
            { id: 'logging', label: '📝 Logging' },
            { id: 'streak', label: '🔥 Streak' },
            { id: 'workout', label: '💪 Workout' },
            { id: 'nutrition', label: '🍎 Nutrition' },
          ].map((cat) => (
            <Button
              key={cat.id}
              variant={filterCategory === cat.id ? 'default' : 'outline'}
              size="sm"
              className={`text-xs whitespace-nowrap px-3 h-8 ${
                filterCategory === cat.id ? 'bg-[#6366f1] hover:bg-pink-600' : ''
              }`}
              onClick={() => setFilterCategory(cat.id)}
            >
              {cat.label}
            </Button>
          ))}
        </div>

        {/* ================================================================== */}
        {/* ACHIEVEMENTS GRID                                                  */}
        {/* ================================================================== */}
        <div className="space-y-3">
          {filteredAchievements.map((achievement) => (
            <Card
              key={achievement.id}
              className={`transition-all ${
                achievement.unlocked
                  ? 'border-pink-200 dark:border-pink-800 shadow-md shadow-pink-100/30 dark:shadow-pink-900/10 bg-white dark:bg-gray-900'
                  : 'border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 opacity-75'
              }`}
            >
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  {/* Icon */}
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl flex-shrink-0 ${
                      achievement.unlocked
                        ? 'bg-pink-100 dark:bg-pink-900/30'
                        : 'bg-gray-100 dark:bg-gray-800 grayscale'
                    }`}
                  >
                    {achievement.icon}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className={`text-sm font-bold ${achievement.unlocked ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>
                        {achievement.title}
                      </h3>
                      {achievement.unlocked ? (
                        <Badge className="text-[10px] bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400 border-pink-200 dark:border-pink-800 px-1.5 py-0">
                          <Unlock className="w-3 h-3 mr-0.5" />
                          Unlocked
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          <Lock className="w-3 h-3 mr-0.5" />
                          Locked
                        </Badge>
                      )}
                    </div>
                    <p className={`text-xs mt-0.5 ${achievement.unlocked ? 'text-muted-foreground' : 'text-gray-400 dark:text-gray-500'}`}>
                      {achievement.description}
                    </p>

                    {/* Progress bar */}
                    {achievement.progress > 0 && achievement.progress < 100 && (
                      <div className="mt-2">
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-0.5">
                          <span>Progress</span>
                          <span>{achievement.progress}%</span>
                        </div>
                        <Progress value={achievement.progress} className="h-1.5" />
                      </div>
                    )}

                    {/* Unlocked date */}
                    {achievement.unlocked && achievement.unlockedAt && (
                      <p className="text-[10px] text-pink-600 dark:text-pink-400 mt-1.5">
                        Unlocked on {new Date(achievement.unlockedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Empty state */}
        {filteredAchievements.length === 0 && (
          <div className="text-center py-12">
            <Award className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No achievements found for this filter</p>
          </div>
        )}

        {/* Encouragement */}
        <Card className="bg-gradient-to-r from-pink-50 to-rose-50 dark:from-pink-900/10 dark:to-rose-900/10 border-pink-200 dark:border-pink-800">
          <CardContent className="p-4 text-center">
            <Zap className="w-6 h-6 text-[#6366f1] mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {unlockedCount === 0
                ? 'Start logging to unlock your first achievement!'
                : unlockPercentage < 50
                ? 'Keep going! More achievements await!'
                : unlockPercentage < 100
                ? 'You\'re doing amazing! Almost there!'
                : 'Incredible! You\'ve unlocked all achievements!'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Log food, water, sleep, and workouts consistently to earn more badges
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
