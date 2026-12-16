'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAppStore, getTodayDate } from '@/stores/app-store';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import {
  Utensils, Droplets, Scale, Activity, Moon, Heart, Zap,
  Flame, Footprints, TrendingDown, TrendingUp, Brain,
  ChevronRight, Plus, RefreshCw, CheckCircle2, AlertTriangle,
  Apple, Sun, Coffee, UtensilsCrossed, Dumbbell, Target,
  Droplet, BedDouble, ActivitySquare, Waves, Sparkles,
  Share2, Trophy, Star, Clock, Stethoscope, Bed, PartyPopper
} from 'lucide-react';
import {
  calculateBMR, calculateTDEE, calculateNetCalories,
  getNetCalorieStatus, calculateBMI, stepsToCalories, stepsToDistance
} from '@/lib/health-calculations';
import { LineChart, Line, ResponsiveContainer, YAxis, XAxis, CartesianGrid, Tooltip } from 'recharts';

// =============================================================================
// Progress Ring Component
// =============================================================================

function ProgressRing({
  progress,
  size,
  strokeWidth,
  color,
  className = '',
}: {
  progress: number;
  size: number;
  strokeWidth: number;
  color: string;
  className?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (Math.min(progress, 100) / 100) * circumference;

  return (
    <svg width={size} height={size} className={`transform -rotate-90 ${className}`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        fill="none"
        className="text-muted/20"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={color}
        strokeWidth={strokeWidth}
        fill="none"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 0.6s ease' }}
      />
    </svg>
  );
}

// =============================================================================
// Health Score Ring with Gradient
// =============================================================================

function HealthScoreRing({ score, size = 130, strokeWidth = 10 }: { score: number; size?: number; strokeWidth?: number }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (Math.min(score, 100) / 100) * circumference;

  const gradientId = 'healthScoreGradient';
  const label = score >= 80 ? 'Great day!' : score >= 60 ? 'Good progress!' : score >= 40 ? 'Keep pushing!' : 'Let\'s do better!';

  return (
    <div className="flex flex-col items-center perspective-1000">
      <div className="relative preserve-3d animate-float-3d">
        <svg width={size} height={size} className="transform -rotate-90">
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={score < 40 ? '#ef4444' : score < 70 ? '#f59e0b' : '#6366f1'} />
              <stop offset="100%" stopColor={score < 40 ? '#f97316' : score < 70 ? '#eab308' : '#7c3aed'} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="currentColor"
            strokeWidth={strokeWidth}
            fill="none"
            className="text-muted/20"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={`url(#${gradientId})`}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 0.8s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold text-gray-900 dark:text-white">{Math.round(score)}</span>
          <span className="text-[10px] text-muted-foreground">/ 100</span>
        </div>
      </div>
      <p className="text-xs font-medium mt-1" style={{ color: score < 40 ? '#ef4444' : score < 70 ? '#f59e0b' : '#6366f1' }}>
        {label}
      </p>
    </div>
  );
}

// =============================================================================
// Health Tips (fallback when AI is unavailable)
// =============================================================================

const HEALTH_TIPS = [
  "Drinking water before meals can reduce calorie intake by up to 13%. Try a glass 30 minutes before eating!",
  "Aim for at least 7 hours of sleep — poor sleep increases hunger hormones by 15-20%.",
  "Adding protein to every meal helps you feel full longer and preserves muscle mass.",
  "Taking a 10-minute walk after meals can significantly reduce blood sugar spikes.",
  "Replacing sugary drinks with water or herbal tea can save 200+ calories per day.",
  "Eating slowly and chewing thoroughly can reduce calorie intake by 10-15%.",
  "Consistent meal timing helps regulate your metabolism and prevents overeating.",
  "Even light stretching for 10 minutes improves circulation and reduces stress hormones.",
  "Half your plate should be vegetables — they're low in calories and high in nutrients.",
  "Stress management is key: high cortisol levels can increase fat storage around the belly.",
  "A handful of nuts (30g) makes a great snack — healthy fats that keep you satisfied.",
  "Standing or walking for 5 minutes every hour boosts energy and burns extra calories.",
];

// =============================================================================
// Motivational Quotes (rotating daily)
// =============================================================================

const MOTIVATIONAL_QUOTES = [
  { text: "The only bad workout is the one that didn't happen.", author: "Unknown" },
  { text: "Take care of your body. It's the only place you have to live.", author: "Jim Rohn" },
  { text: "Health is not valued till sickness comes.", author: "Thomas Fuller" },
  { text: "A healthy outside starts from the inside.", author: "Robert Urich" },
  { text: "Your body hears everything your mind says. Stay positive.", author: "Unknown" },
  { text: "Every journey begins with a single step. Keep moving forward.", author: "Lao Tzu" },
  { text: "Strength does not come from physical capacity. It comes from an indomitable will.", author: "Mahatma Gandhi" },
  { text: "The greatest wealth is health.", author: "Virgil" },
  { text: "It is health that is real wealth, not pieces of gold and silver.", author: "Mahatma Gandhi" },
  { text: "Physical fitness is the first requisite of happiness.", author: "Joseph Pilates" },
  { text: "You don't have to be extreme, just consistent.", author: "Unknown" },
  { text: "Small daily improvements over time lead to stunning results.", author: "Robin Sharma" },
  { text: "The body achieves what the mind believes.", author: "Napoleon Hill" },
  { text: "Don't limit your challenges. Challenge your limits.", author: "Jerry Dunn" },
  { text: "What seems impossible today will one day become your warm-up.", author: "Unknown" },
  { text: "Success is the sum of small efforts repeated day in and day out.", author: "Robert Collier" },
  { text: "Your health is an investment, not an expense.", author: "Unknown" },
  { text: "Motivation is what gets you started. Habit is what keeps you going.", author: "Jim Ryun" },
  { text: "The pain you feel today will be the strength you feel tomorrow.", author: "Arnold Schwarzenegger" },
  { text: "When you feel like quitting, think about why you started.", author: "Unknown" },
  { text: "Wellness is the complete integration of body, mind, and spirit.", author: "Greg Anderson" },
  { text: "An ounce of prevention is worth a pound of cure.", author: "Benjamin Franklin" },
  { text: "You are never too old to set another goal or dream a new dream.", author: "C.S. Lewis" },
  { text: "The best project you will ever work on is you.", author: "Sonny Franco" },
];

// =============================================================================
// Quick Action Button with Animation
// =============================================================================

function QuickActionButton({
  icon,
  label,
  color,
  bgColor,
  borderColor,
  hoverBg,
  onClick,
  badgeCount,
}: {
  icon: React.ReactNode;
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
  hoverBg: string;
  onClick: () => void;
  badgeCount?: number;
}) {
  const [pressed, setPressed] = useState(false);

  return (
    <div className="relative perspective-1000">
      <Button
        variant="outline"
        className={`flex flex-col items-center gap-1 h-auto py-3 ${borderColor} ${hoverBg} transition-all duration-150 preserve-3d ${pressed ? 'scale-95' : 'scale-100'}`}
        onClick={() => {
          setPressed(true);
          setTimeout(() => setPressed(false), 150);
          onClick();
        }}
      >
        {icon}
        <span className="text-[10px] font-medium">{label}</span>
      </Button>
      {badgeCount !== undefined && badgeCount > 0 && (
        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center shadow-sm">
          {badgeCount > 9 ? '9+' : badgeCount}
        </span>
      )}
    </div>
  );
}

// =============================================================================
// Dashboard Page Component
// =============================================================================

export default function DashboardPage() {
  const {
    currentUser, bodyStats, healthConditions, lifestyle, dailyGoals, preferences,
    foodLogs, weightLogs, hydrationLogs, workoutLogs, vitalsLogs, sleepLogs,
    todaySteps, healthConnectStatus, streaks, apiKeys, achievements,
    navigateTo, addHydrationLog, addWeightLog, setTodaySteps, syncHealthConnectData,
    setHealthConnectStatus,
  } = useAppStore();

  const [weightInput, setWeightInput] = useState('');
  const [showWeightInput, setShowWeightInput] = useState(false);
  const [aiTip, setAiTip] = useState<string>('');
  const [tipLoading, setTipLoading] = useState(false);
  const [tipProvider, setTipProvider] = useState<string>('');
  const [showWeightPrompt, setShowWeightPrompt] = useState(false);
  const [promptWeight, setPromptWeight] = useState('');
  const [motivationIndex, setMotivationIndex] = useState(0);
  const [showCelebration, setShowCelebration] = useState(false);
  const [weightLogSuccess, setWeightLogSuccess] = useState(false);

  // ===========================================================================
  // Computed Data
  // ===========================================================================

  const today = useMemo(() => getTodayDate(), []);

  const todayFoodLogs = useMemo(
    () => foodLogs.filter((f) => f.date === today),
    [foodLogs, today]
  );

  const todayWorkoutLogs = useMemo(
    () => workoutLogs.filter((w) => w.date === today),
    [workoutLogs, today]
  );

  const todayHydrationLogs = useMemo(
    () => hydrationLogs.filter((h) => h.date === today),
    [hydrationLogs, today]
  );

  const todaySleepLog = useMemo(
    () => {
      const logs = sleepLogs.filter((s) => s.date === today);
      return logs.length > 0 ? logs[logs.length - 1] : null;
    },
    [sleepLogs, today]
  );

  const latestVitals = useMemo(
    () => vitalsLogs.length > 0 ? vitalsLogs[vitalsLogs.length - 1] : null,
    [vitalsLogs]
  );

  // Calorie & macro totals for today
  const todayCaloriesEaten = useMemo(
    () => todayFoodLogs.reduce((s, f) => s + f.calories, 0),
    [todayFoodLogs]
  );
  const todayProtein = useMemo(
    () => todayFoodLogs.reduce((s, f) => s + f.protein, 0),
    [todayFoodLogs]
  );
  const todayCarbs = useMemo(
    () => todayFoodLogs.reduce((s, f) => s + f.carbs, 0),
    [todayFoodLogs]
  );
  const todayFat = useMemo(
    () => todayFoodLogs.reduce((s, f) => s + f.fat, 0),
    [todayFoodLogs]
  );

  // Calories burned from workouts
  const todayCaloriesBurned = useMemo(
    () => todayWorkoutLogs.reduce((s, w) => s + w.caloriesBurned, 0),
    [todayWorkoutLogs]
  );

  // BMR & TDEE
  const bmr = useMemo(() => {
    if (!bodyStats || !currentUser) return 0;
    return calculateBMR(bodyStats.currentWeight, bodyStats.height, currentUser.age || 25, currentUser.gender || 'Male');
  }, [bodyStats, currentUser]);

  const tdee = useMemo(() => {
    if (!lifestyle || bmr === 0) return 0;
    return calculateTDEE(bmr, lifestyle.activityLevel);
  }, [lifestyle, bmr]);

  // Net calories
  const netCalories = useMemo(
    () => calculateNetCalories(todayCaloriesEaten, todayCaloriesBurned, bmr),
    [todayCaloriesEaten, todayCaloriesBurned, bmr]
  );

  const netCalorieStatus = useMemo(
    () => getNetCalorieStatus(netCalories),
    [netCalories]
  );

  // Calorie goal
  const calorieGoal = dailyGoals?.calorieGoal || 2000;
  const calorieProgress = Math.min((todayCaloriesEaten / calorieGoal) * 100, 100);

  // Meal breakdown
  const mealCalories = useMemo(() => {
    const meals = { Breakfast: 0, Lunch: 0, Dinner: 0, Snacks: 0 } as Record<string, number>;
    todayFoodLogs.forEach((f) => {
      const meal = f.meal || 'Snacks';
      meals[meal] = (meals[meal] || 0) + f.calories;
    });
    return meals;
  }, [todayFoodLogs]);

  const mealGoals = useMemo(() => {
    const goal = calorieGoal;
    return {
      Breakfast: Math.round(goal * 0.25),
      Lunch: Math.round(goal * 0.35),
      Dinner: Math.round(goal * 0.30),
      Snacks: Math.round(goal * 0.10),
    };
  }, [calorieGoal]);

  // Hydration
  const todayWaterMl = useMemo(
    () => todayHydrationLogs.reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0),
    [todayHydrationLogs]
  );
  const waterGoal = dailyGoals?.waterGoalMl || 2500;
  const waterProgress = Math.min((todayWaterMl / waterGoal) * 100, 100);

  // Steps & activity
  const stepGoal = dailyGoals?.stepGoal || 10000;
  const stepProgress = Math.min((todaySteps / stepGoal) * 100, 100);
  const activeCaloriesFromSteps = bodyStats ? stepsToCalories(todaySteps, bodyStats.currentWeight) : 0;
  const totalActiveCalories = todayCaloriesBurned + activeCaloriesFromSteps;
  const distanceKm = bodyStats ? stepsToDistance(todaySteps, bodyStats.height) / 1000 : 0;

  // Weight progress
  const currentWeight = useMemo(() => {
    if (weightLogs.length === 0) return bodyStats?.currentWeight || 0;
    const sorted = [...weightLogs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return (sorted[0].weightKg ?? sorted[0].weight) ?? 0;
  }, [weightLogs, bodyStats]);

  const targetWeight = bodyStats?.targetWeight || 0;
  const startWeight = useMemo(() => {
    if (weightLogs.length === 0) return bodyStats?.currentWeight || 0;
    const sorted = [...weightLogs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    return (sorted[0].weightKg ?? sorted[0].weight) ?? (bodyStats?.currentWeight ?? 0);
  }, [weightLogs, bodyStats]);

  const weightProgressPercent = useMemo(() => {
    if (!currentWeight || !targetWeight || !startWeight) return 0;
    if (startWeight === targetWeight) return 100;
    const totalChange = Math.abs(startWeight - targetWeight);
    const currentChange = Math.abs(startWeight - currentWeight);
    const progress = (currentChange / totalChange) * 100;
    if (targetWeight < startWeight && currentWeight <= startWeight) return Math.min(100, Math.max(0, progress));
    if (targetWeight > startWeight && currentWeight >= startWeight) return Math.min(100, Math.max(0, progress));
    return 0;
  }, [currentWeight, targetWeight, startWeight]);

  // Yesterday's weight for reference
  const yesterdayWeight = useMemo(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = yesterday.toISOString().split('T')[0];
    const yLogs = weightLogs.filter((w) => w.date === yStr);
    if (yLogs.length > 0) return yLogs[yLogs.length - 1].weightKg ?? yLogs[yLogs.length - 1].weight ?? null;
    // Try the most recent weight before today
    const beforeToday = weightLogs
      .filter((w) => w.date < today)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    if (beforeToday.length > 0) return beforeToday[0].weightKg ?? beforeToday[0].weight ?? null;
    return null;
  }, [weightLogs, today]);

  // Last logged weight (for auto-suggest)
  const lastLoggedWeight = useMemo(() => {
    if (weightLogs.length === 0) return null;
    const sorted = [...weightLogs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return sorted[0].weightKg ?? sorted[0].weight ?? null;
  }, [weightLogs]);

  // Weight change from last entry
  const weightChange = useMemo(() => {
    if (currentWeight && yesterdayWeight) {
      return currentWeight - yesterdayWeight;
    }
    return null;
  }, [currentWeight, yesterdayWeight]);

  // Weight trend data (last 14 days) for the prominent chart
  const weightTrendData = useMemo(() => {
    const data: { day: string; date: string; weight: number; hasData: boolean }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en', { weekday: 'short' });
      const dayLogs = weightLogs.filter((w) => w.date === dateStr);
      const hasData = dayLogs.length > 0;
      const w = hasData
        ? (dayLogs[dayLogs.length - 1].weightKg ?? dayLogs[dayLogs.length - 1].weight ?? 0)
        : data.length > 0 ? data[data.length - 1].weight : (bodyStats?.currentWeight || 0);
      data.push({ day: dayLabel, date: dateStr, weight: Math.round(w * 10) / 10, hasData });
    }
    return data;
  }, [weightLogs, bodyStats]);

  // Weight sparkline data (last 7 days) — kept for the mini weight card
  const weightSparklineData = useMemo(() => {
    const data: { day: string; weight: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en', { weekday: 'short' });
      const dayLogs = weightLogs.filter((w) => w.date === dateStr);
      const w = dayLogs.length > 0
        ? (dayLogs[dayLogs.length - 1].weightKg ?? dayLogs[dayLogs.length - 1].weight ?? 0)
        : data.length > 0 ? data[data.length - 1].weight : (bodyStats?.currentWeight || 0);
      data.push({ day: dayLabel, weight: w });
    }
    return data;
  }, [weightLogs, bodyStats]);

  // ===========================================================================
  // Sleep data (MUST be before healthScore since it depends on this)
  // ===========================================================================

  const lastNightSleep = useMemo(() => {
    if (todaySleepLog) return todaySleepLog;
    // Try yesterday
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = yesterday.toISOString().split('T')[0];
    const yLogs = sleepLogs.filter((s) => s.date === yStr);
    return yLogs.length > 0 ? yLogs[yLogs.length - 1] : null;
  }, [todaySleepLog, sleepLogs]);

  // ===========================================================================
  // Health Score Calculation
  // ===========================================================================

  const healthScore = useMemo(() => {
    let score = 0;

    // Calorie goal adherence (25%) - within 10% of goal is best
    const calorieDiff = Math.abs(todayCaloriesEaten - calorieGoal);
    const calorieAdherence = calorieGoal > 0 ? Math.max(0, 1 - (calorieDiff / calorieGoal)) : 0;
    score += calorieAdherence * 25;

    // Water intake (20%)
    score += Math.min(waterProgress / 100, 1) * 20;

    // Steps (20%)
    score += Math.min(stepProgress / 100, 1) * 20;

    // Sleep quality (15%)
    if (lastNightSleep) {
      score += (lastNightSleep.quality / 100) * 15;
    } else {
      score += 0; // No sleep data = 0 points for this category
    }

    // Weight progress (10%)
    score += (weightProgressPercent / 100) * 10;

    // Activity level (10%) - based on workouts and steps
    const activityScore = Math.min(1, (todayCaloriesBurned / 300) + (todaySteps / stepGoal) * 0.5);
    score += Math.min(activityScore, 1) * 10;

    return Math.round(Math.min(100, Math.max(0, score)));
  }, [todayCaloriesEaten, calorieGoal, waterProgress, stepProgress, lastNightSleep, weightProgressPercent, todayCaloriesBurned, todaySteps, stepGoal]);

  // ===========================================================================
  // Weekly Summary Data
  // ===========================================================================

  const weeklySummary = useMemo(() => {
    const data: { day: string; date: string; calories: number }[] = [];
    let totalCalories = 0;
    let totalWorkouts = 0;
    let firstWeight: number | null = null;
    let lastWeight: number | null = null;
    let daysWithData = 0;

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en', { weekday: 'short' });

      const dayFood = foodLogs.filter((f) => f.date === dateStr);
      const dayCalories = dayFood.reduce((s, f) => s + f.calories, 0);
      const dayWorkouts = workoutLogs.filter((w) => w.date === dateStr).length;
      const dayWeightLogs = weightLogs.filter((w) => w.date === dateStr);

      if (dayCalories > 0) {
        totalCalories += dayCalories;
        daysWithData++;
      }
      totalWorkouts += dayWorkouts;

      if (dayWeightLogs.length > 0) {
        const w = dayWeightLogs[dayWeightLogs.length - 1].weightKg ?? dayWeightLogs[dayWeightLogs.length - 1].weight ?? 0;
        if (firstWeight === null) firstWeight = w;
        lastWeight = w;
      }

      data.push({ day: dayLabel, date: dateStr, calories: dayCalories });
    }

    const avgCalories = daysWithData > 0 ? Math.round(totalCalories / daysWithData) : 0;
    const weightChange = (firstWeight !== null && lastWeight !== null) ? lastWeight - firstWeight : null;

    return { avgCalories, totalWorkouts, weightChange, sparklineData: data };
  }, [foodLogs, workoutLogs, weightLogs]);

  // Streaks (handle both type shapes)
  const streakData = useMemo(() => {
    const s = streaks;
    return {
      logging: s.currentLoggingStreak ?? s.currentStreak ?? 0,
      steps: s.currentStepStreak ?? s.currentStreak ?? 0,
      water: s.currentWaterStreak ?? s.currentStreak ?? 0,
    };
  }, [streaks]);

  // Recent achievements
  const recentAchievement = useMemo(() => {
    const earned = achievements
      .filter((a) => a.earnedAt)
      .sort((a, b) => new Date(b.earnedAt!).getTime() - new Date(a.earnedAt!).getTime());
    if (earned.length === 0) return null;
    // Only show if earned in the last 24 hours
    const latest = earned[0];
    const earnedTime = new Date(latest.earnedAt!).getTime();
    const hoursAgo = (Date.now() - earnedTime) / (1000 * 60 * 60);
    if (hoursAgo > 24) return null;
    return latest;
  }, [achievements]);

  // Streak message
  const streakMessage = useMemo(() => {
    const streak = streakData.logging;
    if (streak === 0) return 'Start your streak today!';
    if (streak < 3) return 'Great start! Keep going!';
    if (streak < 7) return 'You\'re on fire! Almost a week!';
    if (streak < 14) return 'A full week! Incredible!';
    if (streak < 30) return 'Two weeks strong! Unstoppable!';
    if (streak < 100) return 'Monthly master! Legendary!';
    return 'Century club! You\'re a legend!';
  }, [streakData.logging]);

  // Health Connect last sync
  const hcLastSync = useMemo(() => {
    const hc = healthConnectStatus;
    const lastSync = hc.lastSyncAt ?? hc.lastSyncTime ?? null;
    if (!lastSync) return null;
    const diff = Date.now() - new Date(lastSync).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }, [healthConnectStatus]);

  // Greeting based on time of day
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const formattedDate = useMemo(() => {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  }, []);

  // Dehydration warning
  const isDehydrated = useMemo(() => {
    const hour = new Date().getHours();
    return hour >= 15 && waterProgress < 50;
  }, [waterProgress]);

  // ===========================================================================
  // Daily Weight Prompt Check
  // ===========================================================================

  // Calculate days since last weight log
  const daysSinceLastWeight = useMemo(() => {
    if (weightLogs.length === 0) return 999; // never logged
    const sorted = [...weightLogs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const lastDate = new Date(sorted[0].date);
    const todayDate = new Date(getTodayDate());
    const diffMs = todayDate.getTime() - lastDate.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  }, [weightLogs]);

  useEffect(() => {
    // Only show the weight prompt if the user has it enabled in settings
    if (preferences?.dailyWeightPrompt === false) {
      setShowWeightPrompt(false);
      return;
    }
    const todayStr = getTodayDate();
    const hasWeightToday = weightLogs.some((w) => w.date === todayStr);
    if (!hasWeightToday) {
      setShowWeightPrompt(true);
      // Auto-suggest last logged weight
      if (lastLoggedWeight) {
        setPromptWeight(lastLoggedWeight.toString());
      }
    } else {
      setShowWeightPrompt(false);
    }
  }, [weightLogs, lastLoggedWeight, preferences?.dailyWeightPrompt]);

  // Weight log success animation
  useEffect(() => {
    if (weightLogSuccess) {
      const timer = setTimeout(() => setWeightLogSuccess(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [weightLogSuccess]);

  const handlePromptLogWeight = useCallback(() => {
    const w = parseFloat(promptWeight);
    if (!w || w <= 0 || w > 500) {
      toast.error('Please enter a valid weight (1-500 kg)');
      return;
    }
    addWeightLog({
      id: crypto.randomUUID?.() ?? Date.now().toString(36),
      date: getTodayDate(),
      weight: w,
      weightKg: w,
    } as Parameters<typeof addWeightLog>[0]);
    toast.success(`Weight logged: ${w} kg`);
    setWeightLogSuccess(true);
    setPromptWeight('');
    setShowWeightPrompt(false);
  }, [promptWeight, addWeightLog]);

  const handleSkipWeight = useCallback(() => {
    // No longer persists skip — prompt is always shown until weight is logged
    setShowWeightPrompt(false);
  }, []);

  const handleRemindTomorrow = useCallback(() => {
    // No longer persists skip — prompt is always shown until weight is logged
    setShowWeightPrompt(false);
    toast.info('Remember to log your weight!');
  }, []);

  // ===========================================================================
  // Motivational Quote - Daily rotation
  // ===========================================================================

  useEffect(() => {
    // Use day of year as seed for consistent daily quote
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const diff = now.getTime() - start.getTime();
    const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
    setMotivationIndex(dayOfYear % MOTIVATIONAL_QUOTES.length);
  }, []);

  const handleNewInsight = useCallback(() => {
    const nextIndex = (motivationIndex + 1) % MOTIVATIONAL_QUOTES.length;
    setMotivationIndex(nextIndex);
  }, [motivationIndex]);

  // ===========================================================================
  // Achievement celebration
  // ===========================================================================

  useEffect(() => {
    if (recentAchievement) {
      setShowCelebration(true);
      const timer = setTimeout(() => setShowCelebration(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [recentAchievement]);

  // ===========================================================================
  // AI Tip Fetch
  // ===========================================================================

  const fetchTip = useCallback(async () => {
    setTipLoading(true);
    try {
      const userContext = {
        name: currentUser?.name || 'User',
        age: currentUser?.age,
        gender: currentUser?.gender,
        height: bodyStats?.height,
        weight: bodyStats?.currentWeight,
        targetWeight: bodyStats?.targetWeight,
        activityLevel: lifestyle?.activityLevel,
        goal: lifestyle?.goal,
        dietaryPreference: lifestyle?.dietaryPreference,
        healthConditions: healthConditions
          ? Object.entries(healthConditions)
              .filter(([, v]) => v)
              .map(([k]) => k)
              .join(', ')
          : 'None',
        calorieGoal,
        caloriesEaten: todayCaloriesEaten,
        steps: todaySteps,
        waterMl: todayWaterMl,
      };

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            {
              role: 'user',
              content: 'Give me one short, personalized health tip for today based on my data. Keep it under 2 sentences.',
            },
          ],
          type: 'tip',
          userContext,
          groqApiKey: apiKeys?.groqApiKey || '',
          geminiApiKey: apiKeys?.geminiApiKey || '',
        }),
      });

      const data = await res.json();
      if (data.success && data.response) {
        setAiTip(data.response.replace(/^["']|["']$/g, '').trim());
        if (data.provider) {
          setTipProvider(data.provider);
        }
      } else {
        throw new Error('AI tip failed');
      }
    } catch {
      // Fallback to random tip
      const idx = Math.floor(Math.random() * HEALTH_TIPS.length);
      setAiTip(HEALTH_TIPS[idx]);
      setTipProvider('');
    } finally {
      setTipLoading(false);
    }
  }, [currentUser, bodyStats, lifestyle, healthConditions, calorieGoal, todayCaloriesEaten, todaySteps, todayWaterMl, apiKeys]);

  useEffect(() => {
    fetchTip();
  }, [fetchTip]);

  // ===========================================================================
  // Handlers
  // ===========================================================================

  const handleAddWater = useCallback(
    (ml: number) => {
      const now = new Date().toISOString();
      addHydrationLog({
        id: crypto.randomUUID?.() ?? Date.now().toString(36),
        date: today,
        amountMl: ml,
        timestamp: now,
      } as Parameters<typeof addHydrationLog>[0]);
      toast.success(`Added ${ml}ml water`);
    },
    [addHydrationLog, today]
  );

  const handleLogWeight = useCallback(() => {
    const w = parseFloat(weightInput);
    if (isNaN(w) || w <= 0 || w > 500) {
      toast.error('Please enter a valid weight');
      return;
    }
    addWeightLog({
      id: crypto.randomUUID?.() ?? Date.now().toString(36),
      date: today,
      weight: w,
      weightKg: w,
    } as Parameters<typeof addWeightLog>[0]);
    toast.success(`Weight logged: ${w} kg`);
    setWeightInput('');
    setShowWeightInput(false);
  }, [weightInput, addWeightLog, today]);

  // Health Connect auto-sync
  const handleSimulateConnection = useCallback(() => {
    setHealthConnectStatus({
      connected: true,
      provider: 'Google Health Connect',
      lastSyncAt: new Date().toISOString(),
      syncEnabled: true,
      permissions: ['steps', 'heart_rate', 'sleep', 'exercise', 'blood_glucose', 'blood_pressure', 'oxygen_saturation'],
    });
    // Initial sync
    syncHealthConnectData();
    toast.success('Health Connect connected & syncing!');
  }, [setHealthConnectStatus, syncHealthConnectData]);

  const handleSyncHealthConnect = useCallback(() => {
    syncHealthConnectData();
    toast.success('Synced with Health Connect!');
  }, [syncHealthConnectData]);

  const handleDisconnectHealthConnect = useCallback(() => {
    setHealthConnectStatus({
      connected: false,
      provider: 'none',
      lastSyncAt: null,
      syncEnabled: false,
      permissions: [],
    });
    toast.info('Health Connect disconnected');
  }, [setHealthConnectStatus]);

  // Auto-sync every 15 minutes when connected
  useEffect(() => {
    if (!healthConnectStatus?.connected || !healthConnectStatus?.syncEnabled) return;
    const interval = setInterval(() => {
      syncHealthConnectData();
    }, 15 * 60 * 1000); // 15 minutes
    return () => clearInterval(interval);
  }, [healthConnectStatus?.connected, healthConnectStatus?.syncEnabled, syncHealthConnectData]);

  // Page Visibility API — sync when app becomes visible
  useEffect(() => {
    if (!healthConnectStatus?.connected) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncHealthConnectData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [healthConnectStatus?.connected, syncHealthConnectData]);

  const handleShareTip = useCallback(() => {
    if (aiTip) {
      navigator.clipboard.writeText(aiTip).then(() => {
        toast.success('Tip copied to clipboard!');
      }).catch(() => {
        toast.error('Failed to copy');
      });
    }
  }, [aiTip]);

  // ===========================================================================
  // Macro bar colors
  // ===========================================================================

  const macroTotal = todayProtein + todayCarbs + todayFat || 1;
  const proteinPercent = (todayProtein / macroTotal) * 100;
  const carbsPercent = (todayCarbs / macroTotal) * 100;
  const fatPercent = (todayFat / macroTotal) * 100;

  // ===========================================================================
  // Quick action badge counts
  // ===========================================================================

  const todayFoodCount = useMemo(() => todayFoodLogs.length, [todayFoodLogs]);
  const todayHydrationCount = useMemo(() => todayHydrationLogs.length, [todayHydrationLogs]);
  const todayWeightCount = useMemo(() => weightLogs.filter((w) => w.date === today).length, [weightLogs, today]);
  const todayWorkoutCount = useMemo(() => todayWorkoutLogs.length, [todayWorkoutLogs]);
  const todaySleepCount = useMemo(() => sleepLogs.filter((s) => s.date === today).length, [sleepLogs, today]);
  const todayVitalsCount = useMemo(() => vitalsLogs.filter((v) => v.date === today).length, [vitalsLogs, today]);

  // Provider name for display
  const providerDisplay = useMemo(() => {
    if (!tipProvider) return '';
    if (tipProvider.includes('groq')) return 'Groq';
    if (tipProvider.includes('gemini')) return 'Gemini';
    if (tipProvider.includes('glm') || tipProvider.includes('GLM')) return 'GLM';
    return tipProvider;
  }, [tipProvider]);

  // ===========================================================================
  // Daily Message — personalized from the user's own data
  // ===========================================================================

  const dailyMessage = useMemo(() => {
    const quote = MOTIVATIONAL_QUOTES[motivationIndex];
    const firstName = (currentUser?.name || 'friend').trim().split(/\s+/)[0];

    let headline = 'One small log today';
    let context =
      'Track one thing — a meal, your weight, a glass of water — and the insights start building, ' + firstName + '.';
    if (weightChange !== null && weightChange < 0) {
      headline = 'Down ' + Math.abs(weightChange).toFixed(1) + ' kg';
      context = "That's your last weigh-in talking. Keep the rhythm and the trend does the rest.";
    } else if (weightChange !== null && weightChange > 0) {
      headline = 'Fresh start today';
      context = 'Weight moves day to day — what you do today is what sticks.';
    } else if ((streakData?.logging ?? 0) > 1) {
      headline = streakData.logging + '-day streak';
      context = 'Log something now to keep the chain unbroken.';
    } else if (targetWeight > 0) {
      headline = Math.abs(currentWeight - targetWeight).toFixed(1) + ' kg to go';
      context = 'Every entry sharpens your ETA to ' + targetWeight + ' kg.';
    }

    return { headline, context, quote: quote.text, author: quote.author };
  }, [currentUser, motivationIndex, weightChange, streakData, currentWeight, targetWeight]);

  // ===========================================================================

  // ===========================================================================
  // Render
  // ===========================================================================

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/50 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 pb-24">
      {/* ================================================================== */}
      {/* HEADER                                                             */}
      {/* ================================================================== */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800">
        <div className="max-w-lg mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                {greeting}, {currentUser?.name || 'Friend'}! 👋
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">{formattedDate}</p>
            </div>
            <div className="flex items-center gap-2">
              {healthConnectStatus?.connected ? (
                <div className="flex items-center gap-1.5">
                  <Badge variant="secondary" className="text-xs gap-1 bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800 cursor-pointer" onClick={() => navigateTo('health-connect')}>
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                    </span>
                    {hcLastSync ? `Synced ${hcLastSync}` : 'Live'}
                  </Badge>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigateTo('health-connect')}
                  className="text-xs gap-1 border-[#6366f1]/40 text-[#6366f1] hover:bg-[#6366f1]/10"
                >
                  <Heart className="w-3 h-3" />
                  Connect
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {/* ================================================================== */}
        {/* WEIGHT LOG SUCCESS ANIMATION                                       */}
        {/* ================================================================== */}
        {weightLogSuccess && (
          <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
            <div className="flex flex-col items-center gap-3 animate-bounce">
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-pink-400 to-rose-500 flex items-center justify-center shadow-2xl shadow-pink-300/50">
                <CheckCircle2 className="w-10 h-10 text-white" />
              </div>
              <span className="text-lg font-bold text-pink-600 dark:text-pink-400 bg-white/90 dark:bg-gray-900/90 px-4 py-1.5 rounded-full shadow-lg">
                Weight Logged! 🎉
              </span>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* DAILY WEIGH-IN — Vital redesign (Aurora v3, calm, one-tap save)               */}
        {/* ================================================================== */}
        {showWeightPrompt && (
          <Card className="rounded-2xl border border-indigo-100 dark:border-indigo-900/40 shadow-sm py-0 gap-0">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-600/10 dark:bg-indigo-400/10 flex items-center justify-center flex-shrink-0">
                  <Scale className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-900 dark:text-white">Daily weigh-in</p>
                  <p className="text-xs text-muted-foreground">
                    {daysSinceLastWeight > 900
                      ? 'Your first entry starts the trend line'
                      : daysSinceLastWeight >= 2
                        ? `${daysSinceLastWeight} days since your last weigh-in`
                        : yesterdayWeight !== null
                          ? `Last logged: ${yesterdayWeight} kg`
                          : 'One number a day keeps the plan on track'}
                  </p>
                </div>
                {weightChange !== null && weightChange !== 0 && (
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full flex-shrink-0 ${
                    weightChange < 0
                      ? 'bg-indigo-600/10 text-indigo-700 dark:text-indigo-400'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}>
                    {weightChange < 0 ? '−' : '+'}{Math.abs(weightChange).toFixed(1)} kg
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 mt-3">
                <div className="relative flex-1">
                  <Input
                    type="number"
                    placeholder={lastLoggedWeight ? String(lastLoggedWeight) : 'Weight in kg'}
                    value={promptWeight}
                    onChange={(e) => setPromptWeight(e.target.value)}
                    className="h-11 text-base font-semibold rounded-xl pr-10"
                    step="0.1"
                    min="1"
                    max="500"
                    inputMode="decimal"
                    onKeyDown={(e) => e.key === 'Enter' && handlePromptLogWeight()}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">kg</span>
                </div>
                <Button
                  onClick={handlePromptLogWeight}
                  className="h-11 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm flex-shrink-0"
                >
                  <Scale className="w-4 h-4 mr-1.5" />
                  Save
                </Button>
              </div>

              <div className="flex items-center justify-between mt-2">
                <button onClick={handleSkipWeight} className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">
                  Not now
                </button>
                <span className="text-[10px] text-muted-foreground">Takes 5 seconds — big picture payoff</span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ================================================================== */}
        {/* DAILY MESSAGE — Vital redesign (personalized from your data)        */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-sm overflow-hidden py-0 gap-0">
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-indigo-500 dark:to-violet-500 text-white p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-indigo-50/90">Daily message</p>
              <span className="text-[10px] text-indigo-50/80">
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              </span>
            </div>
            <p className="text-base font-bold mt-1.5">{dailyMessage.headline}</p>
            <p className="text-[13px] text-indigo-50/90 mt-0.5 leading-snug">{dailyMessage.context}</p>
          </div>
          <CardContent className="p-4">
            <div className="flex items-start gap-2.5">
              <span className="text-2xl leading-none text-indigo-600/40 dark:text-indigo-400/40 font-serif select-none">&ldquo;</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed italic">
                  {dailyMessage.quote}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1.5">— {dailyMessage.author}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleNewInsight}
                className="text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 flex-shrink-0 h-8 gap-1 text-[11px] px-2.5"
              >
                <RefreshCw className="w-3 h-3" />
                New
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* AI KEY PROMPT — only when no key is saved                          */}
        {/* ================================================================== */}
        {!(apiKeys?.groqApiKey || '').trim() && !(apiKeys?.geminiApiKey || '').trim() && (
          <Card className="rounded-2xl border-[#6366f1]/20 bg-[#6366f1]/5">
            <CardContent className="p-4 flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#6366f1]/10 flex items-center justify-center shrink-0">
                <Sparkles className="h-4 w-4 text-[#6366f1]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Add your free AI key</p>
                <p className="text-xs text-muted-foreground">
                  Photograph your food and get the calories. Groq gives a free key (1,000 requests a day).
                </p>
              </div>
              <Button
                size="sm"
                className="rounded-xl text-white shrink-0"
                style={{ backgroundColor: '#6366f1' }}
                onClick={() => navigateTo('settings')}
              >
                Open
              </Button>
            </CardContent>
          </Card>
        )}

        {/* ================================================================== */}
        {/* HEALTH SCORE WIDGET                                                */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-lg shadow-rose-100/50 dark:shadow-rose-900/10 perspective-1000">
          <CardContent className="p-5 preserve-3d">
            <div className="flex items-center gap-5">
              <HealthScoreRing score={healthScore} size={110} strokeWidth={9} />
              <div className="flex-1 space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Health Score</h3>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-[#6366f1]" />
                    <span className="text-xs text-muted-foreground flex-1">Calories</span>
                    <span className="text-xs font-medium">{calorieGoal > 0 ? Math.round(Math.max(0, 1 - (Math.abs(todayCaloriesEaten - calorieGoal) / calorieGoal)) * 100) : 0}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                    <span className="text-xs text-muted-foreground flex-1">Water</span>
                    <span className="text-xs font-medium">{Math.round(waterProgress)}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-amber-500" />
                    <span className="text-xs text-muted-foreground flex-1">Steps</span>
                    <span className="text-xs font-medium">{Math.round(stepProgress)}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-indigo-500" />
                    <span className="text-xs text-muted-foreground flex-1">Sleep</span>
                    <span className="text-xs font-medium">{lastNightSleep ? `${lastNightSleep.quality}%` : '—'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-orange-500" />
                    <span className="text-xs text-muted-foreground flex-1">Weight</span>
                    <span className="text-xs font-medium">{Math.round(weightProgressPercent)}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-rose-500" />
                    <span className="text-xs text-muted-foreground flex-1">Activity</span>
                    <span className="text-xs font-medium">{todayCaloriesBurned > 0 ? `${todayCaloriesBurned} cal` : '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* WEIGHT TREND CHART (Prominent)                                     */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-lg shadow-rose-100/50 dark:shadow-rose-900/10 overflow-hidden">
          <CardHeader className="pb-2 pt-5 px-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-400 to-rose-500 flex items-center justify-center shadow-md shadow-pink-200/50 dark:shadow-pink-900/30">
                  <Scale className="w-4 h-4 text-white" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold">Weight Trend</CardTitle>
                  <CardDescription className="text-[11px]">Last 14 days</CardDescription>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-gray-900 dark:text-white">{currentWeight} <span className="text-xs font-normal text-muted-foreground">kg</span></p>
                {weightChange !== null && weightChange !== 0 && (
                  <div className={`flex items-center gap-1 justify-end text-xs font-semibold ${weightChange < 0 ? 'text-pink-500' : 'text-amber-500'}`}>
                    {weightChange < 0 ? <TrendingDown className="w-3 h-3" /> : <TrendingUp className="w-3 h-3" />}
                    {Math.abs(weightChange).toFixed(1)} kg
                  </div>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-2 pb-3 pt-0">
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightTrendData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ede9fe" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 10, fill: '#9ca3af' }}
                    tickLine={false}
                    axisLine={{ stroke: '#ede9fe' }}
                    interval={1}
                  />
                  <YAxis
                    domain={['dataMin - 0.5', 'dataMax + 0.5']}
                    tick={{ fontSize: 10, fill: '#9ca3af' }}
                    tickLine={false}
                    axisLine={false}
                    width={40}
                    tickFormatter={(val: number) => val.toFixed(1)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(255,255,255,0.95)',
                      border: '1px solid #ede9fe',
                      borderRadius: '12px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    }}
                    formatter={(value: number) => [`${value} kg`, 'Weight']}
                    labelFormatter={(label: string) => label}
                  />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    stroke="#6366f1"
                    strokeWidth={2.5}
                    dot={(props: { cx?: number; cy?: number; payload?: { hasData: boolean } }) => {
                      const { cx, cy, payload } = props;
                      if (!payload?.hasData || cx === undefined || cy === undefined) return null;
                      return (
                        <circle
                          key={`dot-${cx}-${cy}`}
                          cx={cx}
                          cy={cy}
                          r={3.5}
                          fill="#6366f1"
                          stroke="#fff"
                          strokeWidth={2}
                        />
                      );
                    }}
                    activeDot={{ r: 5, fill: '#6366f1', stroke: '#fff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* WEIGHT SUMMARY CARD (Below Trend Chart)                            */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-md bg-gradient-to-br from-white to-pink-50/30 dark:from-gray-900 dark:to-pink-950/20 shadow-pink-100/30 dark:shadow-pink-900/10">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-3">
              {/* Current Weight */}
              <div className="flex-1 text-center">
                <p className="text-xs text-muted-foreground mb-0.5">Current</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white">{currentWeight} <span className="text-[10px] font-normal text-muted-foreground">kg</span></p>
              </div>
              {/* Divider */}
              <div className="w-px h-10 bg-pink-200 dark:bg-pink-800" />
              {/* Target Weight */}
              <div className="flex-1 text-center">
                <p className="text-xs text-muted-foreground mb-0.5">Target</p>
                <p className="text-lg font-bold text-[#6366f1]">{targetWeight > 0 ? targetWeight : '—'} <span className="text-[10px] font-normal text-muted-foreground">{targetWeight > 0 ? 'kg' : ''}</span></p>
              </div>
              {/* Divider */}
              <div className="w-px h-10 bg-pink-200 dark:bg-pink-800" />
              {/* Progress */}
              <div className="flex-1 text-center">
                <p className="text-xs text-muted-foreground mb-0.5">Progress</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white">{Math.round(weightProgressPercent)}<span className="text-[10px] font-normal text-muted-foreground">%</span></p>
              </div>
              {/* Divider */}
              <div className="w-px h-10 bg-pink-200 dark:bg-pink-800" />
              {/* Change */}
              <div className="flex-1 text-center">
                <p className="text-xs text-muted-foreground mb-0.5">Change</p>
                <div className="flex items-center justify-center gap-0.5">
                  {weightChange !== null ? (
                    <>
                      {weightChange < 0 ? (
                        <TrendingDown className="w-4 h-4 text-pink-500" />
                      ) : weightChange > 0 ? (
                        <TrendingUp className="w-4 h-4 text-amber-500" />
                      ) : null}
                      <span className={`text-lg font-bold ${weightChange < 0 ? 'text-pink-500' : weightChange > 0 ? 'text-amber-500' : 'text-gray-500'}`}>
                        {Math.abs(weightChange).toFixed(1)}
                      </span>
                    </>
                  ) : (
                    <span className="text-lg font-bold text-gray-400">—</span>
                  )}
                </div>
              </div>
            </div>
            {/* Progress bar to goal */}
            {targetWeight > 0 && (
              <div className="mt-3">
                <Progress value={weightProgressPercent} className="h-2" />
                <div className="flex justify-between mt-1">
                  <span className="text-[10px] text-muted-foreground">{Math.round(weightProgressPercent)}% to goal</span>
                  <span className="text-[10px] text-muted-foreground">{Math.abs(currentWeight - targetWeight).toFixed(1)} kg to go</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* 1. CALORIE SUMMARY CARD (Hero Card)                                */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-lg shadow-pink-100/50 dark:shadow-pink-900/10 overflow-hidden bg-gradient-to-br from-white to-pink-50/30 dark:from-gray-900 dark:to-pink-950/20">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Today&apos;s Calories</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateTo('analytics')}
                className="text-[#6366f1] text-xs"
              >
                Details <ChevronRight className="w-3 h-3" />
              </Button>
            </div>

            <div className="flex items-center gap-5">
              {/* Calorie Ring - Larger & with gradient */}
              <div className="relative flex-shrink-0">
                <svg width={150} height={150} className="transform -rotate-90">
                  <defs>
                    <linearGradient id="calorieGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#6366f1" />
                      <stop offset="100%" stopColor="#7c3aed" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx={75}
                    cy={75}
                    r={62}
                    stroke="currentColor"
                    strokeWidth={12}
                    fill="none"
                    className="text-pink-100 dark:text-pink-900/30"
                  />
                  <circle
                    cx={75}
                    cy={75}
                    r={62}
                    stroke="url(#calorieGradient)"
                    strokeWidth={12}
                    fill="none"
                    strokeDasharray={2 * Math.PI * 62}
                    strokeDashoffset={2 * Math.PI * 62 - (Math.min(calorieProgress, 100) / 100) * 2 * Math.PI * 62}
                    strokeLinecap="round"
                    style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold text-gray-900 dark:text-white">
                    {todayCaloriesEaten.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-muted-foreground font-medium">
                    of {calorieGoal.toLocaleString()} kcal
                  </span>
                  <span className="text-[10px] font-semibold mt-0.5" style={{ color: calorieProgress >= 100 ? '#ef4444' : '#6366f1' }}>
                    {Math.round(calorieProgress)}%
                  </span>
                </div>
              </div>

              {/* Stats */}
              <div className="flex-1 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Eaten</span>
                  <span className="font-semibold">{todayCaloriesEaten.toLocaleString()} kcal</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Burned</span>
                  <span className="font-semibold text-orange-500">{(todayCaloriesBurned + bmr).toLocaleString()} kcal</span>
                </div>
                <div className="flex justify-between text-sm border-t border-dashed pt-2">
                  <span className="text-muted-foreground">Net</span>
                  <span className="font-bold text-base" style={{ color: netCalorieStatus.color }}>
                    {netCalories.toLocaleString()} kcal
                  </span>
                </div>

                {/* Net calorie status */}
                <div className="flex items-center gap-1.5 text-xs font-medium pt-0.5" style={{ color: netCalorieStatus.color }}>
                  <span>{netCalorieStatus.emoji}</span>
                  <span>{netCalorieStatus.label}</span>
                </div>
              </div>
            </div>

            {/* Macro split bar */}
            <div className="mt-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-medium text-muted-foreground">Macros</span>
              </div>
              <div className="w-full h-3 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden flex">
                <div
                  className="h-full bg-blue-500 transition-all duration-500"
                  style={{ width: `${proteinPercent}%` }}
                />
                <div
                  className="h-full bg-amber-400 transition-all duration-500"
                  style={{ width: `${carbsPercent}%` }}
                />
                <div
                  className="h-full bg-rose-400 transition-all duration-500"
                  style={{ width: `${fatPercent}%` }}
                />
              </div>
              <div className="flex justify-between mt-1.5">
                <span className="text-xs text-blue-500 font-medium">Protein {Math.round(todayProtein)}g</span>
                <span className="text-xs text-amber-500 font-medium">Carbs {Math.round(todayCarbs)}g</span>
                <span className="text-xs text-rose-400 font-medium">Fat {Math.round(todayFat)}g</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* WORKOUT / GYM CALORIES BURNED (auto from Gym + Activity logs)       */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-orange-200/70 dark:border-orange-900/40 bg-orange-50/50 dark:bg-orange-950/10">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0">
              <Flame className="h-5 w-5 text-orange-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">Calories burned today</p>
              <p className="text-[11px] text-muted-foreground">
                Gym and workouts · added to Burned and Net
              </p>
            </div>
            <p className="text-2xl font-bold text-orange-500 tabular-nums">
              {todayCaloriesBurned.toLocaleString()} <span className="text-xs font-medium">kcal</span>
            </p>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* 2. QUICK ACTION BUTTONS (4-column with badges + animation)          */}
        {/* ================================================================== */}
        <div className="grid grid-cols-4 gap-2">
          <QuickActionButton
            icon={<Utensils className="w-5 h-5 text-[#6366f1]" />}
            label="Log Food"
            color="text-[#6366f1]"
            bgColor="bg-pink-50 dark:bg-pink-900/20"
            borderColor="border-pink-200 dark:border-pink-900"
            hoverBg="hover:bg-pink-50 dark:hover:bg-pink-900/20 hover:border-[#6366f1]"
            onClick={() => navigateTo('food-log')}
            badgeCount={todayFoodCount}
          />
          <QuickActionButton
            icon={<Dumbbell className="w-5 h-5 text-orange-500" />}
            label="Workout"
            color="text-orange-500"
            bgColor="bg-orange-50 dark:bg-orange-900/20"
            borderColor="border-orange-200 dark:border-orange-900"
            hoverBg="hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:border-orange-500"
            onClick={() => navigateTo('workout-logger')}
            badgeCount={todayWorkoutCount}
          />
          <QuickActionButton
            icon={<Scale className="w-5 h-5 text-amber-500" />}
            label="Weight"
            color="text-amber-500"
            bgColor="bg-amber-50 dark:bg-amber-900/20"
            borderColor="border-amber-200 dark:border-amber-900"
            hoverBg="hover:bg-amber-50 dark:hover:bg-amber-900/20 hover:border-amber-500"
            onClick={() => setShowWeightInput(!showWeightInput)}
            badgeCount={todayWeightCount}
          />
          <QuickActionButton
            icon={<UtensilsCrossed className="w-5 h-5 text-purple-500" />}
            label="Barcode"
            color="text-purple-500"
            bgColor="bg-purple-50 dark:bg-purple-900/20"
            borderColor="border-purple-200 dark:border-purple-900"
            hoverBg="hover:bg-purple-50 dark:hover:bg-purple-900/20 hover:border-purple-500"
            onClick={() => navigateTo('food-log')}
          />
        </div>

        {/* Inline weight input */}
        {showWeightInput && (
          <Card className="rounded-2xl border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-900/10">
            <CardContent className="p-4">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-amber-500 flex-shrink-0" />
                <Input
                  type="number"
                  placeholder="Weight in kg"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="h-9"
                  step="0.1"
                  min="0"
                  max="500"
                  onKeyDown={(e) => e.key === 'Enter' && handleLogWeight()}
                />
                <Button
                  size="sm"
                  onClick={handleLogWeight}
                  className="bg-amber-500 hover:bg-amber-600 text-white flex-shrink-0"
                >
                  Save
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ================================================================== */}
        {/* TODAY'S SUMMARY GRID (Calories, Protein, Carbs, Fat)               */}
        {/* ================================================================== */}
        <div>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">Today&apos;s Summary</h3>
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded-2xl bg-white dark:bg-gray-900 p-3 shadow-sm border border-pink-100 dark:border-pink-900/50 text-center">
              <div className="w-8 h-8 rounded-full bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center mx-auto mb-1.5">
                <Flame className="w-4 h-4 text-[#6366f1]" />
              </div>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{todayCaloriesEaten}</p>
              <p className="text-[10px] text-muted-foreground">kcal</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-gray-900 p-3 shadow-sm border border-blue-100 dark:border-blue-900/50 text-center">
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center mx-auto mb-1.5">
                <Target className="w-4 h-4 text-blue-500" />
              </div>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{Math.round(todayProtein)}</p>
              <p className="text-[10px] text-muted-foreground">protein g</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-gray-900 p-3 shadow-sm border border-amber-100 dark:border-amber-900/50 text-center">
              <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-1.5">
                <Zap className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{Math.round(todayCarbs)}</p>
              <p className="text-[10px] text-muted-foreground">carbs g</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-gray-900 p-3 shadow-sm border border-rose-100 dark:border-rose-900/50 text-center">
              <div className="w-8 h-8 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center mx-auto mb-1.5">
                <Droplet className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{Math.round(todayFat)}</p>
              <p className="text-[10px] text-muted-foreground">fat g</p>
            </div>
          </div>
        </div>

        {/* ================================================================== */}
        {/* 3. MEAL PROGRESS (2x2 Grid)                                       */}
        {/* ================================================================== */}
        <div>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">Meal Progress</h3>
          <div className="grid grid-cols-2 gap-2">
            {([
              { name: 'Breakfast', icon: Sun, color: 'text-amber-500', bgColor: 'bg-amber-50 dark:bg-amber-900/20', borderColor: 'border-amber-200 dark:border-amber-800' },
              { name: 'Lunch', icon: Coffee, color: 'text-orange-500', bgColor: 'bg-orange-50 dark:bg-orange-900/20', borderColor: 'border-orange-200 dark:border-orange-800' },
              { name: 'Dinner', icon: Moon, color: 'text-indigo-500', bgColor: 'bg-indigo-50 dark:bg-indigo-900/20', borderColor: 'border-indigo-200 dark:border-indigo-800' },
              { name: 'Snacks', icon: Apple, color: 'text-pink-500', bgColor: 'bg-pink-50 dark:bg-pink-900/20', borderColor: 'border-pink-200 dark:border-pink-800' },
            ] as const).map((meal) => {
              const Icon = meal.icon;
              const eaten = mealCalories[meal.name] || 0;
              const goal = mealGoals[meal.name as keyof typeof mealGoals];
              const mealProgress = goal > 0 ? Math.min((eaten / goal) * 100, 100) : 0;

              return (
                <Card
                  key={meal.name}
                  className={`rounded-2xl cursor-pointer hover:shadow-md transition-all border ${meal.borderColor} ${meal.bgColor}`}
                  onClick={() => navigateTo('food-log')}
                >
                  <CardContent className="p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className={`w-4 h-4 ${meal.color}`} />
                      <span className="text-xs font-semibold">{meal.name}</span>
                    </div>
                    <p className="text-lg font-bold text-gray-900 dark:text-white">
                      {eaten} <span className="text-xs font-normal text-muted-foreground">/ {goal} kcal</span>
                    </p>
                    <Progress value={mealProgress} className="h-1.5 mt-2" />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* ================================================================== */}
        {/* 4. STEPS & ACTIVITY CARD                                           */}
        {/* ================================================================== */}
        <Card
          className="rounded-2xl cursor-pointer hover:shadow-md transition-shadow border-0 shadow-md shadow-pink-100/30 dark:shadow-pink-900/10"
          onClick={() => navigateTo('activity')}
        >
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <ProgressRing
                    progress={stepProgress}
                    size={80}
                    strokeWidth={7}
                    color="#6366f1"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <Footprints className="w-4 h-4 text-[#6366f1]" />
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-muted-foreground">Steps & Activity</h3>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">
                    {todaySteps.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">/ {stepGoal.toLocaleString()}</span>
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Activity className="w-3 h-3" />
                      {distanceKm.toFixed(1)} km
                    </span>
                    <span className="flex items-center gap-1">
                      <Flame className="w-3 h-3 text-orange-500" />
                      {totalActiveCalories} kcal
                    </span>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* 5. WATER INTAKE CARD                                               */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-md shadow-blue-100/30 dark:shadow-blue-900/10">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                  <Droplets className="w-4 h-4 text-blue-500" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Water Intake</h3>
                  <p className="text-xs text-muted-foreground">
                    {todayWaterMl} / {waterGoal} ml
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateTo('hydration')}
                className="text-blue-500 text-xs"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            {/* Water fill visual */}
            <div className="w-full h-8 rounded-full bg-blue-50 dark:bg-blue-900/20 overflow-hidden relative mb-3">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${waterProgress}%`,
                  background: 'linear-gradient(90deg, #3b82f6, #60a5fa)',
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-300 drop-shadow-sm">
                  {Math.round(waterProgress)}%
                </span>
              </div>
            </div>

            {/* Quick add buttons */}
            <div className="flex gap-2">
              {[
                { ml: 200, label: '+200ml' },
                { ml: 300, label: '+300ml' },
                { ml: 500, label: '+500ml' },
              ].map((btn) => (
                <Button
                  key={btn.ml}
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddWater(btn.ml)}
                  className="flex-1 text-xs border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                >
                  <Plus className="w-3 h-3 mr-1" />
                  {btn.label}
                </Button>
              ))}
            </div>

            {/* Dehydration warning */}
            {isDehydrated && (
              <div className="flex items-center gap-2 mt-3 p-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
                <span className="text-xs text-amber-700 dark:text-amber-400">
                  You&apos;ve only had {Math.round(waterProgress)}% of your water goal and it&apos;s past 3 PM. Stay hydrated!
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* WEEKLY SUMMARY MINI-CARD                                           */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-md shadow-teal-100/30 dark:shadow-teal-900/10">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
                  <Waves className="w-4 h-4 text-teal-500" />
                </div>
                <h3 className="text-sm font-semibold">This Week</h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateTo('analytics')}
                className="text-teal-500 text-xs"
              >
                View All <ChevronRight className="w-3 h-3" />
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-900/10 text-center">
                <p className="text-lg font-bold text-gray-900 dark:text-white">{weeklySummary.avgCalories.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground">Avg Cal/day</p>
              </div>
              <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-900/10 text-center">
                <p className="text-lg font-bold text-gray-900 dark:text-white">{weeklySummary.totalWorkouts}</p>
                <p className="text-[10px] text-muted-foreground">Workouts</p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/10 text-center">
                <p className="text-lg font-bold text-gray-900 dark:text-white">
                  {weeklySummary.weightChange !== null
                    ? `${weeklySummary.weightChange > 0 ? '+' : ''}${weeklySummary.weightChange.toFixed(1)}`
                    : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground">Weight (kg)</p>
              </div>
            </div>

            {/* Weekly calorie sparkline */}
            {weeklySummary.sparklineData.some((d) => d.calories > 0) && (
              <div className="h-16 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weeklySummary.sparklineData}>
                    <YAxis domain={[0, 'dataMax + 200']} hide />
                    <Line
                      type="monotone"
                      dataKey="calories"
                      stroke="#14b8a6"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 3, fill: '#14b8a6' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="flex justify-between text-[10px] text-muted-foreground -mt-1">
              {weeklySummary.sparklineData.map((d, i) => (
                <span key={i}>{d.day}</span>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* STREAK & ACHIEVEMENT BANNER                                        */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-md shadow-orange-100/30 dark:shadow-orange-900/10 overflow-hidden">
          <CardContent className="p-5">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center shadow-md shadow-orange-200/50 dark:shadow-orange-900/30">
                  <Flame className="w-6 h-6 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold text-gray-900 dark:text-white">{streakData.logging}</span>
                    <span className="text-sm text-muted-foreground">day streak</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{streakMessage}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <div className="text-center p-2 rounded-xl bg-pink-50 dark:bg-pink-900/10 min-w-[50px]">
                  <span className="text-sm block">👟</span>
                  <p className="text-sm font-bold text-gray-900 dark:text-white">{streakData.steps}</p>
                </div>
                <div className="text-center p-2 rounded-xl bg-blue-50 dark:bg-blue-900/10 min-w-[50px]">
                  <span className="text-sm block">💧</span>
                  <p className="text-sm font-bold text-gray-900 dark:text-white">{streakData.water}</p>
                </div>
              </div>
            </div>

            {/* Recent Achievement */}
            {recentAchievement && (
              <div className={`mt-3 p-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-900/20 dark:to-yellow-900/10 border border-amber-200 dark:border-amber-800 transition-all duration-500 ${showCelebration ? 'opacity-100 scale-100' : 'opacity-90 scale-100'}`}>
                <div className="flex items-center gap-2">
                  <PartyPopper className="w-4 h-4 text-amber-500" />
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">New Achievement Unlocked!</span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-lg">{recentAchievement.icon}</span>
                  <div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{recentAchievement.title}</p>
                    <p className="text-[10px] text-muted-foreground">{recentAchievement.description}</p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* 6. SLEEP CARD                                                      */}
        {/* ================================================================== */}
        {lastNightSleep && (
          <Card
            className="rounded-2xl cursor-pointer hover:shadow-md transition-shadow border-0 shadow-md shadow-indigo-100/30 dark:shadow-indigo-900/10"
            onClick={() => navigateTo('sleep')}
          >
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                    <BedDouble className="w-5 h-5 text-indigo-500" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">Last Night&apos;s Sleep</h3>
                    <p className="text-xl font-bold text-gray-900 dark:text-white">
                      {Math.floor(lastNightSleep.totalHours)}h {Math.round((lastNightSleep.totalHours % 1) * 60)}m
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Quality</div>
                  <div className="text-lg font-bold text-indigo-500">{lastNightSleep.quality}/100</div>
                </div>
              </div>

              {/* Sleep breakdown */}
              <div className="flex gap-3 mt-3">
                {[
                  { label: 'Deep', value: lastNightSleep.deepHours, color: 'bg-indigo-600' },
                  { label: 'REM', value: lastNightSleep.remHours, color: 'bg-purple-500' },
                  { label: 'Light', value: lastNightSleep.lightHours, color: 'bg-blue-300' },
                ].map((stage) => {
                  const total = lastNightSleep.totalHours || 1;
                  const percent = Math.round((stage.value / total) * 100);
                  return (
                    <div key={stage.label} className="flex-1">
                      <div className="flex items-center gap-1 mb-1">
                        <div className={`w-2 h-2 rounded-full ${stage.color}`} />
                        <span className="text-[10px] text-muted-foreground">{stage.label}</span>
                      </div>
                      <p className="text-xs font-semibold">{stage.value.toFixed(1)}h ({percent}%)</p>
                    </div>
                  );
                })}
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground mt-2 float-right" />
              <div className="clear-both" />
            </CardContent>
          </Card>
        )}

        {/* ================================================================== */}
        {/* 7. VITALS SUMMARY CARD                                             */}
        {/* ================================================================== */}
        {latestVitals && (
          <Card
            className="rounded-2xl cursor-pointer hover:shadow-md transition-shadow border-0 shadow-md shadow-rose-100/30 dark:shadow-rose-900/10"
            onClick={() => navigateTo('vitals')}
          >
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center">
                    <Heart className="w-4 h-4 text-rose-500" />
                  </div>
                  <h3 className="text-sm font-semibold">Vitals</h3>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {latestVitals.heartRateResting && (
                  <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-900/10">
                    <p className="text-[10px] text-muted-foreground">❤️ Heart Rate</p>
                    <p className="text-sm font-bold">{latestVitals.heartRateResting} <span className="text-xs font-normal text-muted-foreground">bpm</span></p>
                  </div>
                )}

                {latestVitals.spo2 && (
                  <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/10">
                    <p className="text-[10px] text-muted-foreground">🫁 SpO2</p>
                    <p className="text-sm font-bold">{latestVitals.spo2}<span className="text-xs font-normal text-muted-foreground">%</span></p>
                  </div>
                )}

                {latestVitals.bpSystolic && latestVitals.bpDiastolic && healthConditions?.highBloodPressure && (
                  <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-900/10">
                    <p className="text-[10px] text-muted-foreground">🩺 Blood Pressure</p>
                    <p className="text-sm font-bold">{latestVitals.bpSystolic}/{latestVitals.bpDiastolic} <span className="text-xs font-normal text-muted-foreground">mmHg</span></p>
                  </div>
                )}

                {latestVitals.bloodGlucose && (healthConditions?.diabetesType1 || healthConditions?.diabetesType2) && (
                  <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-900/10">
                    <p className="text-[10px] text-muted-foreground">🩸 Blood Glucose</p>
                    <p className="text-sm font-bold">{latestVitals.bloodGlucose} <span className="text-xs font-normal text-muted-foreground">mg/dL</span></p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ================================================================== */}
        {/* 8. WEIGHT PROGRESS CARD (Mini Card with Trend)                     */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-md shadow-amber-100/30 dark:shadow-amber-900/10">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                  <Scale className="w-4 h-4 text-amber-500" />
                </div>
                <h3 className="text-sm font-semibold">Weight Progress</h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigateTo('weight-tracker')}
                className="text-amber-500 text-xs"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            {/* Weight Mini Display */}
            <div className="flex items-end gap-4 mb-3">
              <div>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">{currentWeight}</p>
                <p className="text-xs text-muted-foreground">kg current</p>
              </div>
              {targetWeight > 0 && (
                <div className="flex items-center gap-1.5 mb-1">
                  <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                    weightChange !== null && weightChange < 0
                      ? 'bg-pink-100 text-pink-600 dark:bg-pink-900/30 dark:text-pink-400'
                      : weightChange !== null && weightChange > 0
                        ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
                        : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'
                  }`}>
                    {weightChange !== null && weightChange < 0 ? (
                      <TrendingDown className="w-3 h-3" />
                    ) : weightChange !== null && weightChange > 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : null}
                    {weightChange !== null ? `${Math.abs(weightChange).toFixed(1)} kg` : '—'}
                  </div>
                </div>
              )}
              {targetWeight > 0 && (
                <div className="mb-1 text-right flex-1">
                  <p className="text-sm font-semibold text-[#6366f1]">{targetWeight} kg</p>
                  <p className="text-[10px] text-muted-foreground">target</p>
                </div>
              )}
            </div>

            {/* Progress bar */}
            {targetWeight > 0 && (
              <div className="mb-3">
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>{Math.round(weightProgressPercent)}% to goal</span>
                  <span>{(currentWeight - targetWeight > 0 ? '-' : '+')}{Math.abs(currentWeight - targetWeight).toFixed(1)} kg</span>
                </div>
                <Progress value={weightProgressPercent} className="h-2" />
              </div>
            )}

            {/* Sparkline */}
            {weightSparklineData.length > 0 && (
              <div className="h-16 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weightSparklineData}>
                    <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} hide />
                    <Line
                      type="monotone"
                      dataKey="weight"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 3, fill: '#f59e0b' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="flex justify-between text-[10px] text-muted-foreground -mt-1">
              {weightSparklineData.map((d, i) => (
                <span key={i}>{d.day}</span>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* 9. AI HEALTH TIP CARD (Enhanced)                                   */}
        {/* ================================================================== */}
        <Card className="rounded-2xl border-0 shadow-md bg-gradient-to-br from-pink-50 to-rose-50 dark:from-pink-900/20 dark:to-rose-900/10 shadow-pink-100/30 dark:shadow-pink-900/10">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-full bg-[#6366f1] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <h3 className="text-sm font-semibold">Daily Health Tip</h3>
            </div>

            {tipLoading ? (
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-pink-300 border-t-[#6366f1] rounded-full animate-spin" />
                <span className="text-sm text-muted-foreground">Getting your personalized tip...</span>
              </div>
            ) : (
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                {aiTip || 'Start logging your meals to get personalized health tips!'}
              </p>
            )}

            <div className="flex items-center justify-between mt-3">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchTip()}
                  className="text-xs border-[#6366f1] text-[#6366f1] hover:bg-pink-50 dark:hover:bg-pink-900/20"
                  disabled={tipLoading}
                >
                  <RefreshCw className={`w-3 h-3 mr-1 ${tipLoading ? 'animate-spin' : ''}`} />
                  Get new tip
                </Button>
                {aiTip && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleShareTip}
                    className="text-xs text-muted-foreground hover:text-[#6366f1]"
                  >
                    <Share2 className="w-3 h-3 mr-1" />
                    Share
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {providerDisplay && (
                  <span className="text-[10px] text-muted-foreground">
                    Powered by {providerDisplay}
                  </span>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigateTo('ai-chat')}
                  className="text-xs text-[#6366f1]"
                >
                  <Brain className="w-3 h-3 mr-1" />
                  Chat
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Bottom spacer for scrolling comfort */}
        <div className="h-4" />
      </div>

      {/* ====== HEALTH CONNECT NAVIGATE ====== */}
      {/* Health Connect dialog replaced with navigation to dedicated Health Connect page */}
    </div>
  );
}
