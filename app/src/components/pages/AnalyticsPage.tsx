'use client';

import React, { useState, useMemo } from 'react';
import { useAppStore, getTodayDate } from '@/stores/app-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  ArrowLeft, Calendar, TrendingUp, TrendingDown, Activity,
  Flame, Droplets, Moon, Heart, Target, Utensils, BarChart3,
  PieChart as PieChartIcon, Brain, Footprints, Scale,
} from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  ComposedChart, ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ReferenceLine, ResponsiveContainer, Area,
} from 'recharts';
import { calculateBMR, calculateTDEE, calculateBMI } from '@/lib/health-calculations';

// =============================================================================
// Constants
// =============================================================================

const GREEN = '#6366f1';
const RED = '#ef4444';
const AMBER = '#f59e0b';
const BLUE = '#3b82f6';
const PURPLE = '#8b5cf6';
const CYAN = '#06b6d4';
const ORANGE = '#f97316';
const PINK = '#6366f1';

const MEAL_COLORS: Record<string, string> = {
  Breakfast: AMBER,
  Lunch: ORANGE,
  Dinner: PURPLE,
  Snacks: CYAN,
};

// =============================================================================
// Progress Ring Component
// =============================================================================

function ProgressRing({
  progress,
  size,
  strokeWidth,
  color,
  children,
}: {
  progress: number;
  size: number;
  strokeWidth: number;
  color: string;
  children?: React.ReactNode;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (Math.min(progress, 100) / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          fill="none"
          className="text-gray-200 dark:text-gray-700"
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
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {children}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Linear Regression Helper
// =============================================================================

function linearRegression(points: { x: number; y: number }[]): { slope: number; intercept: number } {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: points[0]?.y ?? 0 };
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumXX += p.x * p.x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n };
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

// =============================================================================
// Date Helpers
// =============================================================================

function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

function formatDateDay(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en', { weekday: 'short' });
}

function getDaysArray(days: number): string[] {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    result.push(d.toISOString().split('T')[0]);
  }
  return result;
}

// =============================================================================
// No Data Placeholder
// =============================================================================

function NoDataPlaceholder({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
      <Icon className="w-10 h-10 mb-2 opacity-40" />
      <p className="text-sm font-medium">{label}</p>
      <p className="text-xs mt-1">No data available for this period</p>
    </div>
  );
}

// =============================================================================
// Chart Card Wrapper
// =============================================================================

function ChartCard({
  title,
  icon: Icon,
  iconColor = GREEN,
  children,
}: {
  title: string;
  icon: React.ElementType;
  iconColor?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-0 shadow-md shadow-pink-100/30 dark:shadow-pink-900/10">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="w-4 h-4" style={{ color: iconColor }} />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pb-4">
        {children}
      </CardContent>
    </Card>
  );
}

// =============================================================================
// Custom Tooltip
// =============================================================================

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 shadow-lg text-xs">
      <p className="font-semibold text-gray-700 dark:text-gray-200 mb-1">{label}</p>
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium text-gray-900 dark:text-white">
            {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

// =============================================================================
// AnalyticsPage Component
// =============================================================================

export default function AnalyticsPage() {
  const {
    foodLogs, weightLogs, workoutLogs, hydrationLogs, sleepLogs,
    vitalsLogs, bodyStats, dailyGoals, currentUser, lifestyle,
    healthConditions, todaySteps, goBack,
  } = useAppStore();

  const [timeRange, setTimeRange] = useState<7 | 30 | 90>(7);

  // ===========================================================================
  // Computed Daily Data
  // ===========================================================================

  const today = useMemo(() => getTodayDate(), []);

  const daysArray = useMemo(() => getDaysArray(timeRange), [timeRange]);

  const dailyData = useMemo(() => {
    return daysArray.map((dateStr) => {
      const dayFood = foodLogs.filter((f) => f.date === dateStr);
      const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
      const dayHydration = hydrationLogs.filter((h) => h.date === dateStr);
      const daySleep = sleepLogs.filter((s) => s.date === dateStr);
      const dayWeight = weightLogs.filter((w) => w.date === dateStr);
      const dayVitals = vitalsLogs.filter((v) => v.date === dateStr);

      const caloriesEaten = dayFood.reduce((s, f) => s + f.calories, 0);
      const caloriesBurned = dayWorkout.reduce((s, w) => s + w.caloriesBurned, 0);
      const protein = dayFood.reduce((s, f) => s + f.protein, 0);
      const carbs = dayFood.reduce((s, f) => s + f.carbs, 0);
      const fat = dayFood.reduce((s, f) => s + f.fat, 0);

      const bmr = bodyStats && currentUser
        ? calculateBMR(bodyStats.currentWeight, bodyStats.height, currentUser.age || 25, currentUser.gender || 'Male')
        : 0;
      const totalBurned = caloriesBurned + bmr;
      const netCalories = caloriesEaten - totalBurned;

      const waterMl = dayHydration.reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0);

      const steps = dateStr === today ? todaySteps : dayWorkout.reduce((s, w) => s + (w.steps || 0), 0);

      const sleepHours = daySleep.length > 0 ? daySleep[daySleep.length - 1].totalHours : 0;
      const sleepQuality = daySleep.length > 0 ? daySleep[daySleep.length - 1].quality : 0;

      const weight = dayWeight.length > 0
        ? dayWeight[dayWeight.length - 1].weightKg ?? dayWeight[dayWeight.length - 1].weight ?? 0
        : 0;

      const heartRate = dayVitals.length > 0
        ? dayVitals[dayVitals.length - 1].heartRateResting
        : undefined;

      // Meal breakdown
      const mealBreakdown: Record<string, number> = { Breakfast: 0, Lunch: 0, Dinner: 0, Snacks: 0 };
      dayFood.forEach((f) => {
        const meal = f.meal || 'Snacks';
        mealBreakdown[meal] = (mealBreakdown[meal] || 0) + f.calories;
      });

      return {
        date: dateStr,
        label: formatDateShort(dateStr),
        dayLabel: formatDateDay(dateStr),
        caloriesEaten,
        caloriesBurned: totalBurned,
        activeCaloriesBurned: caloriesBurned,
        netCalories,
        protein,
        carbs,
        fat,
        waterMl,
        steps,
        sleepHours,
        sleepQuality,
        weight,
        heartRate,
        mealBreakdown,
      };
    });
  }, [daysArray, foodLogs, workoutLogs, hydrationLogs, sleepLogs, weightLogs, vitalsLogs, bodyStats, currentUser, todaySteps, today]);

  // ===========================================================================
  // Chart 1: Calorie Balance Data
  // ===========================================================================

  const calorieBalanceData = useMemo(() => {
    return dailyData.map((d) => ({
      name: timeRange <= 7 ? `${d.dayLabel}\n${d.label.split(' ')[1]}` : d.label,
      Eaten: d.caloriesEaten,
      Burned: d.caloriesBurned,
      Net: d.netCalories,
    }));
  }, [dailyData, timeRange]);

  const hasCalorieData = useMemo(() => calorieBalanceData.some((d) => d.Eaten > 0 || d.Burned > 0), [calorieBalanceData]);

  // ===========================================================================
  // Chart 2: Weight Data with Trend + Projection
  // ===========================================================================

  const weightChartData = useMemo(() => {
    const weightPoints = dailyData
      .map((d, i) => ({ x: i, y: d.weight, date: d.date, label: d.label }))
      .filter((p) => p.y > 0);

    if (weightPoints.length < 2) {
      return { data: dailyData.map((d) => ({ name: d.label, weight: d.weight || null, trend: null as number | null, projected: null as number | null })), hasData: weightPoints.length >= 1 };
    }

    const { slope, intercept } = linearRegression(weightPoints);

    const result = dailyData.map((d, i) => {
      const trendVal = slope * i + intercept;
      return {
        name: d.label,
        weight: d.weight || null,
        trend: weightPoints.length >= 2 ? Math.round(trendVal * 10) / 10 : null,
        projected: null as number | null,
      };
    });

    // Add future projection (7 days)
    const lastWeight = weightPoints[weightPoints.length - 1].y;
    for (let i = 1; i <= 7; i++) {
      const projIdx = dailyData.length - 1 + i;
      const projWeight = slope * projIdx + intercept;
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + i);
      result.push({
        name: formatDateShort(futureDate.toISOString().split('T')[0]),
        weight: null,
        trend: null,
        projected: Math.round(projWeight * 10) / 10,
      });
    }

    return { data: result, hasData: true, lastWeight, slope };
  }, [dailyData]);

  // ===========================================================================
  // Chart 3: Steps Data
  // ===========================================================================

  const stepsData = useMemo(() => {
    const stepGoal = dailyGoals?.stepGoal || 10000;
    return dailyData.map((d) => ({
      name: timeRange <= 7 ? d.dayLabel : d.label,
      steps: d.steps,
      goal: stepGoal,
    }));
  }, [dailyData, dailyGoals, timeRange]);

  const hasStepsData = useMemo(() => stepsData.some((d) => d.steps > 0), [stepsData]);

  // ===========================================================================
  // Chart 4: Macro Split Donut
  // ===========================================================================

  const macroData = useMemo(() => {
    const totals = dailyData.reduce(
      (acc, d) => ({
        protein: acc.protein + d.protein,
        carbs: acc.carbs + d.carbs,
        fat: acc.fat + d.fat,
      }),
      { protein: 0, carbs: 0, fat: 0 }
    );

    const total = totals.protein + totals.carbs + totals.fat || 1;
    return [
      { name: 'Protein', value: Math.round(totals.protein), percent: Math.round((totals.protein / total) * 100), color: BLUE },
      { name: 'Carbs', value: Math.round(totals.carbs), percent: Math.round((totals.carbs / total) * 100), color: AMBER },
      { name: 'Fat', value: Math.round(totals.fat), percent: Math.round((totals.fat / total) * 100), color: PINK },
    ];
  }, [dailyData]);

  const hasMacroData = useMemo(() => macroData.some((d) => d.value > 0), [macroData]);

  // ===========================================================================
  // Chart 5: Sleep Quality (Weekly aggregation)
  // ===========================================================================

  const sleepQualityData = useMemo(() => {
    const weeks: { label: string; quality: number; hours: number }[] = [];
    const weekSize = 7;
    for (let i = 0; i < dailyData.length; i += weekSize) {
      const chunk = dailyData.slice(i, i + weekSize);
      const sleepDays = chunk.filter((d) => d.sleepQuality > 0);
      const avgQuality = sleepDays.length > 0
        ? Math.round(sleepDays.reduce((s, d) => s + d.sleepQuality, 0) / sleepDays.length)
        : 0;
      const avgHours = sleepDays.length > 0
        ? Math.round((sleepDays.reduce((s, d) => s + d.sleepHours, 0) / sleepDays.length) * 10) / 10
        : 0;
      const startDate = chunk[0]?.label || '';
      const endDate = chunk[chunk.length - 1]?.label || '';
      weeks.push({
        label: timeRange <= 7 ? `Week ${Math.floor(i / weekSize) + 1}` : `${startDate} - ${endDate}`,
        quality: avgQuality,
        hours: avgHours,
      });
    }
    return weeks;
  }, [dailyData, timeRange]);

  const hasSleepData = useMemo(() => sleepQualityData.some((d) => d.quality > 0), [sleepQualityData]);

  // ===========================================================================
  // Chart 6: Hydration Data
  // ===========================================================================

  const hydrationData = useMemo(() => {
    const waterGoal = dailyGoals?.waterGoalMl || 2500;
    return dailyData.map((d) => ({
      name: timeRange <= 7 ? d.dayLabel : d.label,
      water: d.waterMl,
      goal: waterGoal,
    }));
  }, [dailyData, dailyGoals, timeRange]);

  const hasHydrationData = useMemo(() => hydrationData.some((d) => d.water > 0), [hydrationData]);

  // ===========================================================================
  // Chart 7: Heart Rate Data
  // ===========================================================================

  const heartRateData = useMemo(() => {
    return dailyData
      .filter((d) => d.heartRate !== undefined && d.heartRate !== null)
      .map((d) => ({
        name: d.label,
        hr: d.heartRate!,
      }));
  }, [dailyData]);

  const hasHeartRateData = heartRateData.length >= 2;

  // ===========================================================================
  // Chart 8: Calorie Source Breakdown
  // ===========================================================================

  const calorieSourceData = useMemo(() => {
    return dailyData.map((d) => ({
      name: timeRange <= 7 ? d.dayLabel : d.label,
      Breakfast: d.mealBreakdown.Breakfast,
      Lunch: d.mealBreakdown.Lunch,
      Dinner: d.mealBreakdown.Dinner,
      Snacks: d.mealBreakdown.Snacks,
    }));
  }, [dailyData, timeRange]);

  const hasCalorieSourceData = useMemo(() => calorieSourceData.some((d) => d.Breakfast + d.Lunch + d.Dinner + d.Snacks > 0), [calorieSourceData]);

  // ===========================================================================
  // Correlation: Sleep vs Next-Day Calories (Scatter)
  // ===========================================================================

  const sleepVsCaloriesData = useMemo(() => {
    const points: { sleep: number; calories: number; date: string }[] = [];
    for (let i = 0; i < dailyData.length - 1; i++) {
      if (dailyData[i].sleepHours > 0 && dailyData[i + 1].caloriesEaten > 0) {
        points.push({
          sleep: Math.round(dailyData[i].sleepHours * 10) / 10,
          calories: dailyData[i + 1].caloriesEaten,
          date: dailyData[i + 1].date,
        });
      }
    }
    return points;
  }, [dailyData]);

  // ===========================================================================
  // Correlation: Steps vs Weight Change (Weekly)
  // ===========================================================================

  const stepsVsWeightData = useMemo(() => {
    const points: { steps: number; weightChange: number; week: string }[] = [];
    const weekSize = 7;
    for (let i = 0; i < dailyData.length; i += weekSize) {
      const chunk = dailyData.slice(i, i + weekSize);
      const totalSteps = chunk.reduce((s, d) => s + d.steps, 0);
      const weightVals = chunk.filter((d) => d.weight > 0).map((d) => d.weight);
      if (weightVals.length >= 2 && totalSteps > 0) {
        points.push({
          steps: totalSteps,
          weightChange: Math.round((weightVals[weightVals.length - 1] - weightVals[0]) * 100) / 100,
          week: `Week ${Math.floor(i / weekSize) + 1}`,
        });
      }
    }
    return points;
  }, [dailyData]);

  // ===========================================================================
  // Goal Tracking (Last 30 days)
  // ===========================================================================

  const goalTracking = useMemo(() => {
    const last30 = getDaysArray(30);
    let calorieHit = 0;
    let stepHit = 0;
    let sleepHit = 0;
    let waterHit = 0;

    const calorieGoal = dailyGoals?.calorieGoal || 2000;
    const stepGoal = dailyGoals?.stepGoal || 10000;
    const sleepGoal = dailyGoals?.sleepGoalHours || 7;
    const waterGoal = dailyGoals?.waterGoalMl || 2500;

    last30.forEach((dateStr) => {
      const dayFood = foodLogs.filter((f) => f.date === dateStr);
      const eaten = dayFood.reduce((s, f) => s + f.calories, 0);
      if (eaten >= calorieGoal * 0.9 && eaten <= calorieGoal * 1.1) calorieHit++;

      const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
      const steps = dateStr === today ? todaySteps : dayWorkout.reduce((s, w) => s + (w.steps || 0), 0);
      if (steps >= stepGoal) stepHit++;

      const daySleep = sleepLogs.filter((s) => s.date === dateStr);
      const sleepHours = daySleep.length > 0 ? daySleep[daySleep.length - 1].totalHours : 0;
      if (sleepHours >= sleepGoal) sleepHit++;

      const dayWater = hydrationLogs.filter((h) => h.date === dateStr);
      const waterMl = dayWater.reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0);
      if (waterMl >= waterGoal) waterHit++;
    });

    return {
      calorie: { hit: calorieHit, total: 30, percent: Math.round((calorieHit / 30) * 100) },
      steps: { hit: stepHit, total: 30, percent: Math.round((stepHit / 30) * 100) },
      sleep: { hit: sleepHit, total: 30, percent: Math.round((sleepHit / 30) * 100) },
      water: { hit: waterHit, total: 30, percent: Math.round((waterHit / 30) * 100) },
    };
  }, [foodLogs, workoutLogs, sleepLogs, hydrationLogs, dailyGoals, todaySteps, today]);

  // ===========================================================================
  // Heatmap Calendar
  // ===========================================================================

  const heatmapData = useMemo(() => {
    const calorieGoal = dailyGoals?.calorieGoal || 2000;
    const stepGoal = dailyGoals?.stepGoal || 10000;
    const sleepGoal = dailyGoals?.sleepGoalHours || 7;
    const waterGoal = dailyGoals?.waterGoalMl || 2500;

    return daysArray.map((dateStr) => {
      const dayFood = foodLogs.filter((f) => f.date === dateStr);
      const eaten = dayFood.reduce((s, f) => s + f.calories, 0);
      const calHit = eaten >= calorieGoal * 0.9 && eaten <= calorieGoal * 1.1;

      const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
      const steps = dateStr === today ? todaySteps : dayWorkout.reduce((s, w) => s + (w.steps || 0), 0);
      const stepHit = steps >= stepGoal;

      const daySleep = sleepLogs.filter((s) => s.date === dateStr);
      const sleepHours = daySleep.length > 0 ? daySleep[daySleep.length - 1].totalHours : 0;
      const sleepHit = sleepHours >= sleepGoal;

      const dayWater = hydrationLogs.filter((h) => h.date === dateStr);
      const waterMl = dayWater.reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0);
      const waterHit = waterMl >= waterGoal;

      const hits = [calHit, stepHit, sleepHit, waterHit].filter(Boolean).length;

      return {
        date: dateStr,
        day: new Date(dateStr + 'T00:00:00').getDate(),
        weekday: new Date(dateStr + 'T00:00:00').getDay(),
        label: formatDateShort(dateStr),
        hits,
        level: hits === 4 ? 'green' : hits >= 2 ? 'yellow' : hits >= 1 ? 'orange' : 'red',
        hasAnyData: eaten > 0 || steps > 0 || sleepHours > 0 || waterMl > 0,
      };
    });
  }, [daysArray, foodLogs, workoutLogs, sleepLogs, hydrationLogs, dailyGoals, todaySteps, today]);

  // ===========================================================================
  // Render
  // ===========================================================================

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/50 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 pb-24">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800">
        <div className="max-w-lg mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" onClick={goBack} className="h-9 w-9">
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900 dark:text-white">Analytics</h1>
                <p className="text-xs text-muted-foreground">Track your health trends</p>
              </div>
            </div>
            <Badge variant="secondary" className="bg-pink-50 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400 border-pink-200 dark:border-pink-800">
              <Calendar className="w-3 h-3 mr-1" />
              Last {timeRange} days
            </Badge>
          </div>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {/* Time Range Selector */}
        <div className="flex items-center gap-2">
          {([7, 30, 90] as const).map((range) => (
            <Button
              key={range}
              variant={timeRange === range ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTimeRange(range)}
              className={
                timeRange === range
                  ? 'bg-[#6366f1] hover:bg-pink-600 text-white'
                  : 'border-pink-200 dark:border-pink-800 text-pink-700 dark:text-pink-400'
              }
            >
              {range}D
            </Button>
          ))}
        </div>

        {/* ================================================================== */}
        {/* 1. CALORIE BALANCE BAR CHART                                       */}
        {/* ================================================================== */}
        <ChartCard title="Calorie Balance" icon={Flame} iconColor={ORANGE}>
          {hasCalorieData ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={calorieBalanceData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={timeRange > 7 ? Math.floor(timeRange / 7) : 0} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="Eaten" fill={GREEN} radius={[2, 2, 0, 0]} barSize={timeRange <= 7 ? 20 : 8} />
                  <Bar dataKey="Burned" fill={RED} radius={[2, 2, 0, 0]} barSize={timeRange <= 7 ? 20 : 8} />
                  <Line type="monotone" dataKey="Net" stroke={AMBER} strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder icon={Flame} label="Calorie Balance" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* 2. WEIGHT LINE CHART                                               */}
        {/* ================================================================== */}
        <ChartCard title="Weight Trend" icon={Scale} iconColor={BLUE}>
          {weightChartData.hasData ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightChartData.data} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={timeRange > 7 ? Math.floor(timeRange / 7) : 0} />
                  <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Line type="monotone" dataKey="weight" stroke={GREEN} strokeWidth={2} dot={{ r: 4, fill: GREEN }} name="Weight" connectNulls={false} />
                  <Line type="monotone" dataKey="trend" stroke={BLUE} strokeWidth={1.5} strokeDasharray="5 5" dot={false} name="Trend" connectNulls={false} />
                  <Line type="monotone" dataKey="projected" stroke={AMBER} strokeWidth={1.5} strokeDasharray="3 3" dot={{ r: 2, fill: AMBER }} name="Projected" connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder icon={Scale} label="Weight Trend" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* 3. STEPS BAR CHART                                                 */}
        {/* ================================================================== */}
        <ChartCard title="Daily Steps" icon={Footprints} iconColor={GREEN}>
          {hasStepsData ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stepsData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={timeRange > 7 ? Math.floor(timeRange / 7) : 0} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={dailyGoals?.stepGoal || 10000} stroke={RED} strokeDasharray="5 5" label={{ value: 'Goal', position: 'right', fontSize: 10, fill: RED }} />
                  <Bar dataKey="steps" fill={GREEN} radius={[4, 4, 0, 0]} barSize={timeRange <= 7 ? 24 : 8} name="Steps" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder icon={Footprints} label="Daily Steps" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* 4. MACRO SPLIT DONUT CHART                                         */}
        {/* ================================================================== */}
        <ChartCard title="Macro Split (Avg)" icon={PieChartIcon} iconColor={AMBER}>
          {hasMacroData ? (
            <div className="w-full h-64 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={macroData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={3}
                    dataKey="value"
                    nameKey="name"
                    label={({ name, percent }) => `${name} ${percent}%`}
                  >
                    {macroData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => [`${value}g`, '']} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder icon={PieChartIcon} label="Macro Split" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* 5. SLEEP QUALITY CHART                                             */}
        {/* ================================================================== */}
        <ChartCard title="Sleep Quality" icon={Moon} iconColor={PURPLE}>
          {hasSleepData ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sleepQualityData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="label" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 10 }} domain={[0, 100]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="quality" fill={PURPLE} radius={[4, 4, 0, 0]} name="Quality Score" barSize={24} />
                  <Bar dataKey="hours" fill={CYAN} radius={[4, 4, 0, 0]} name="Avg Hours" barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder icon={Moon} label="Sleep Quality" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* 6. HYDRATION BAR CHART                                             */}
        {/* ================================================================== */}
        <ChartCard title="Hydration" icon={Droplets} iconColor={BLUE}>
          {hasHydrationData ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hydrationData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={timeRange > 7 ? Math.floor(timeRange / 7) : 0} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={dailyGoals?.waterGoalMl || 2500} stroke={BLUE} strokeDasharray="5 5" label={{ value: 'Goal', position: 'right', fontSize: 10, fill: BLUE }} />
                  <Bar dataKey="water" fill={CYAN} radius={[4, 4, 0, 0]} barSize={timeRange <= 7 ? 24 : 8} name="Water (ml)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder icon={Droplets} label="Hydration" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* 7. HEART RATE TREND                                                */}
        {/* ================================================================== */}
        {hasHeartRateData && (
          <ChartCard title="Heart Rate Trend" icon={Heart} iconColor={RED}>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={heartRateData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} domain={[40, 120]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="hr" stroke={RED} strokeWidth={2} dot={{ r: 4, fill: RED }} name="Resting HR (bpm)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        )}

        {/* ================================================================== */}
        {/* 8. CALORIE SOURCE BREAKDOWN                                        */}
        {/* ================================================================== */}
        <ChartCard title="Calorie Source Breakdown" icon={Utensils} iconColor={ORANGE}>
          {hasCalorieSourceData ? (
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={calorieSourceData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={timeRange > 7 ? Math.floor(timeRange / 7) : 0} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="Breakfast" stackId="a" fill={MEAL_COLORS.Breakfast} name="Breakfast" barSize={timeRange <= 7 ? 24 : 10} />
                  <Bar dataKey="Lunch" stackId="a" fill={MEAL_COLORS.Lunch} name="Lunch" />
                  <Bar dataKey="Dinner" stackId="a" fill={MEAL_COLORS.Dinner} name="Dinner" />
                  <Bar dataKey="Snacks" stackId="a" fill={MEAL_COLORS.Snacks} name="Snacks" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder icon={Utensils} label="Calorie Source" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* CORRELATION INSIGHTS                                               */}
        {/* ================================================================== */}
        <ChartCard title="Correlation Insights" icon={Brain} iconColor={PURPLE}>
          {/* Sleep vs Next-Day Calories */}
          {sleepVsCaloriesData.length >= 3 ? (
            <div className="mb-4">
              <h4 className="text-xs font-medium text-muted-foreground mb-2">Sleep Hours vs Next-Day Calories</h4>
              <div className="w-full h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="sleep" name="Sleep (hrs)" tick={{ fontSize: 10 }} label={{ value: 'Hours', position: 'bottom', fontSize: 9 }} />
                    <YAxis dataKey="calories" name="Calories" tick={{ fontSize: 10 }} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ active, payload }) => {
                      if (active && payload?.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 shadow-lg text-xs">
                            <p>Sleep: {d.sleep}h</p>
                            <p>Calories: {d.calories}</p>
                          </div>
                        );
                      }
                      return null;
                    }} />
                    <Scatter data={sleepVsCaloriesData} fill={GREEN} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}

          {/* Steps vs Weight Change */}
          {stepsVsWeightData.length >= 2 ? (
            <div className="mb-2">
              <h4 className="text-xs font-medium text-muted-foreground mb-2">Weekly Steps vs Weight Change</h4>
              <div className="w-full h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="steps" name="Steps" tick={{ fontSize: 10 }} />
                    <YAxis dataKey="weightChange" name="Weight Change (kg)" tick={{ fontSize: 10 }} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ active, payload }) => {
                      if (active && payload?.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 shadow-lg text-xs">
                            <p>{d.week}</p>
                            <p>Steps: {d.steps.toLocaleString()}</p>
                            <p>Weight: {d.weightChange > 0 ? '+' : ''}{d.weightChange} kg</p>
                          </div>
                        );
                      }
                      return null;
                    }} />
                    <Scatter data={stepsVsWeightData} fill={BLUE} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}

          {sleepVsCaloriesData.length < 3 && stepsVsWeightData.length < 2 && (
            <NoDataPlaceholder icon={Brain} label="Correlation Insights" />
          )}
        </ChartCard>

        {/* ================================================================== */}
        {/* GOAL TRACKING SECTION                                              */}
        {/* ================================================================== */}
        <ChartCard title="Goal Tracking (Last 30 Days)" icon={Target} iconColor={GREEN}>
          <div className="grid grid-cols-2 gap-4">
            {/* Calorie Goal */}
            <div className="flex flex-col items-center gap-1">
              <ProgressRing progress={goalTracking.calorie.percent} size={80} strokeWidth={6} color={GREEN}>
                <span className="text-sm font-bold text-gray-900 dark:text-white">{goalTracking.calorie.percent}%</span>
              </ProgressRing>
              <span className="text-xs font-medium text-muted-foreground">Calories</span>
              <span className="text-[10px] text-muted-foreground">{goalTracking.calorie.hit}/{goalTracking.calorie.total} days</span>
            </div>

            {/* Step Goal */}
            <div className="flex flex-col items-center gap-1">
              <ProgressRing progress={goalTracking.steps.percent} size={80} strokeWidth={6} color={BLUE}>
                <span className="text-sm font-bold text-gray-900 dark:text-white">{goalTracking.steps.percent}%</span>
              </ProgressRing>
              <span className="text-xs font-medium text-muted-foreground">Steps</span>
              <span className="text-[10px] text-muted-foreground">{goalTracking.steps.hit}/{goalTracking.steps.total} days</span>
            </div>

            {/* Sleep Goal */}
            <div className="flex flex-col items-center gap-1">
              <ProgressRing progress={goalTracking.sleep.percent} size={80} strokeWidth={6} color={PURPLE}>
                <span className="text-sm font-bold text-gray-900 dark:text-white">{goalTracking.sleep.percent}%</span>
              </ProgressRing>
              <span className="text-xs font-medium text-muted-foreground">Sleep</span>
              <span className="text-[10px] text-muted-foreground">{goalTracking.sleep.hit}/{goalTracking.sleep.total} days</span>
            </div>

            {/* Water Goal */}
            <div className="flex flex-col items-center gap-1">
              <ProgressRing progress={goalTracking.water.percent} size={80} strokeWidth={6} color={CYAN}>
                <span className="text-sm font-bold text-gray-900 dark:text-white">{goalTracking.water.percent}%</span>
              </ProgressRing>
              <span className="text-xs font-medium text-muted-foreground">Water</span>
              <span className="text-[10px] text-muted-foreground">{goalTracking.water.hit}/{goalTracking.water.total} days</span>
            </div>
          </div>
        </ChartCard>

        {/* ================================================================== */}
        {/* HEATMAP CALENDAR                                                   */}
        {/* ================================================================== */}
        <ChartCard title="Goal Achievement Heatmap" icon={BarChart3} iconColor={GREEN}>
          <div className="space-y-2">
            {/* Legend */}
            <div className="flex items-center gap-3 mb-3">
              {[
                { color: 'bg-pink-500', label: 'All goals' },
                { color: 'bg-yellow-400', label: '2-3 goals' },
                { color: 'bg-orange-400', label: '1 goal' },
                { color: 'bg-red-400', label: '0 goals' },
                { color: 'bg-gray-200 dark:bg-gray-700', label: 'No data' },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-1">
                  <div className={`w-3 h-3 rounded-sm ${item.color}`} />
                  <span className="text-[10px] text-muted-foreground">{item.label}</span>
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            {timeRange <= 30 ? (
              <div className="space-y-1">
                {/* Day labels */}
                <div className="grid grid-cols-7 gap-1 mb-1">
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                    <div key={i} className="text-center text-[10px] text-muted-foreground font-medium">{d}</div>
                  ))}
                </div>

                {/* Offset first row if needed */}
                {(() => {
                  const firstDayOfWeek = heatmapData.length > 0
                    ? new Date(heatmapData[0].date + 'T00:00:00').getDay()
                    : 0;
                  const offsetCells: React.ReactNode[] = [];
                  for (let i = 0; i < firstDayOfWeek; i++) {
                    offsetCells.push(<div key={`empty-${i}`} className="aspect-square" />);
                  }

                  return (
                    <div className="grid grid-cols-7 gap-1">
                      {offsetCells}
                      {heatmapData.map((d) => {
                        const bgColor = !d.hasAnyData
                          ? 'bg-gray-100 dark:bg-gray-800'
                          : d.level === 'green'
                            ? 'bg-pink-500'
                            : d.level === 'yellow'
                              ? 'bg-yellow-400'
                              : d.level === 'orange'
                                ? 'bg-orange-400'
                                : 'bg-red-400';

                        return (
                          <div
                            key={d.date}
                            className={`aspect-square rounded-sm ${bgColor} flex items-center justify-center cursor-default transition-transform hover:scale-110`}
                            title={`${d.label}: ${d.hits}/4 goals met`}
                          >
                            <span className="text-[9px] text-white/90 font-medium">{d.day}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            ) : (
              /* Simplified grid for 90 days */
              <div className="grid grid-cols-10 gap-1">
                {heatmapData.map((d) => {
                  const bgColor = !d.hasAnyData
                    ? 'bg-gray-100 dark:bg-gray-800'
                    : d.level === 'green'
                      ? 'bg-pink-500'
                      : d.level === 'yellow'
                        ? 'bg-yellow-400'
                        : d.level === 'orange'
                          ? 'bg-orange-400'
                          : 'bg-red-400';

                  return (
                    <div
                      key={d.date}
                      className={`aspect-square rounded-sm ${bgColor} cursor-default transition-transform hover:scale-110`}
                      title={`${d.label}: ${d.hits}/4 goals met`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
