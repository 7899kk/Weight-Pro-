'use client';

import React, { useState, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { useAppStore } from '@/stores/app-store';
import { calculateBMI, getBMICategory, calculateBMR, calculateTDEE, stepsToCalories, stepsToDistance } from '@/lib/health-calculations';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  ArrowLeft, Download, FileSpreadsheet, Calendar, CheckCircle2,
  Clock, Database, Filter,
} from 'lucide-react';
import { toast } from 'sonner';

// =============================================================================
// Sheet Definitions
// =============================================================================

const SHEET_NAMES = [
  'User Profile & Goals',
  'Weight & BMI Log',
  'Food Log',
  'Activity Log',
  'Sleep Log',
  'Vitals Log',
  'Hydration Log',
  'Daily Summary',
  'Weekly Averages',
  'AI Insights Log',
  'Progress Photos Log',
  'Body Measurements',
  'Custom Foods',
  'Achievements',
  'Streaks',
  'Health Connect',
  'Health Connect Data',
] as const;

type SheetName = (typeof SHEET_NAMES)[number];

// =============================================================================
// Export Page Component
// =============================================================================

export default function ExportPage() {
  const {
    currentUser, bodyStats, healthConditions, lifestyle, dailyGoals, preferences,
    foodLogs, weightLogs, bodyMeasurements, sleepLogs, workoutLogs,
    vitalsLogs, hydrationLogs, chatMessages, progressPhotos, todaySteps,
    customFoods, achievements, streaks, healthConnectStatus,
    goBack,
  } = useAppStore();

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedSheets, setSelectedSheets] = useState<Set<SheetName>>(new Set(SHEET_NAMES));
  const [exportProgress, setExportProgress] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMode, setExportMode] = useState<'full' | 'range' | 'custom'>('full');

  // ===========================================================================
  // Date Filtering
  // ===========================================================================

  const filterByDate = useCallback(
    <T extends { date: string }>(items: T[]): T[] => {
      if (exportMode === 'full' || (!dateFrom && !dateTo)) return items;
      return items.filter((item) => {
        const d = item.date;
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        return true;
      });
    },
    [exportMode, dateFrom, dateTo]
  );

  // ===========================================================================
  // Sheet Data Builders
  // ===========================================================================

  const sheetDataMap = useMemo(() => {
    const heightCm = bodyStats?.height ?? 170;
    const weightKg = bodyStats?.currentWeight ?? 70;
    const age = currentUser?.age ?? 25;
    const gender = currentUser?.gender ?? 'Male';

    // 1. User Profile & Goals
    const userProfile = currentUser ? [{
      Name: currentUser.name,
      Email: currentUser.email,
      Age: currentUser.age ?? '',
      Gender: currentUser.gender,
      'Height (cm)': bodyStats?.height ?? '',
      'Current Weight (kg)': bodyStats?.currentWeight ?? '',
      'Target Weight (kg)': bodyStats?.targetWeight ?? '',
      'Target Date': bodyStats?.targetDate ?? '',
      'Body Type': bodyStats?.bodyType ?? '',
      'Activity Level': lifestyle?.activityLevel ?? '',
      Goal: lifestyle?.goal ?? '',
      'Dietary Preference': lifestyle?.dietaryPreference ?? '',
      Allergies: lifestyle?.allergies?.join(', ') ?? '',
      'Calorie Goal': dailyGoals?.calorieGoal ?? '',
      'Step Goal': dailyGoals?.stepGoal ?? '',
      'Water Goal (ml)': dailyGoals?.waterGoalMl ?? '',
      'Sleep Goal (hrs)': dailyGoals?.sleepGoalHours ?? '',
      'Workout Days/Week': dailyGoals?.workoutDaysPerWeek ?? '',
      Theme: preferences?.theme ?? '',
      'Font Size': preferences?.fontSize ?? '',
      Language: preferences?.language ?? '',
      'Unit System': preferences?.unitSystem ?? '',
      'Health Conditions': healthConditions
        ? Object.entries(healthConditions)
            .filter(([, v]) => v)
            .map(([k]) => k)
            .join(', ')
        : 'None',
    }] : [];

    // 2. Weight & BMI Log
    const filteredWeightLogs = filterByDate(weightLogs);
    const weightBmiLog = filteredWeightLogs.map((log) => {
      const w = log.weightKg ?? log.weight;
      const bmi = calculateBMI(w, heightCm);
      return {
        Date: log.date,
        'Weight (kg)': w,
        BMI: Math.round(bmi * 10) / 10,
        'Body Fat %': log.bodyFat ?? '',
        Category: getBMICategory(bmi),
        Note: log.notes ?? '',
      };
    });

    // 3. Food Log
    const filteredFoodLogs = filterByDate(foodLogs);
    const foodLog = filteredFoodLogs.map((log) => ({
      Date: log.date,
      Meal: log.meal,
      Food: log.foodName,
      Category: log.meal ?? '',
      'Grams/Qty': log.quantity,
      Calories: Math.round(log.calories),
      Protein: Math.round(log.protein * 10) / 10,
      Carbs: Math.round(log.carbs * 10) / 10,
      Fat: Math.round(log.fat * 10) / 10,
    }));

    // 4. Activity Log
    const filteredWorkoutLogs = filterByDate(workoutLogs);
    const activityLog = filteredWorkoutLogs.map((log) => ({
      Date: log.date,
      Steps: log.steps ?? '',
      'Distance (m)': log.distance ? Math.round(log.distance) : '',
      'Active Calories': Math.round(log.caloriesBurned),
      Exercise: log.type,
      'Duration (min)': log.durationMinutes,
      'Avg HR': log.heartRateAvg ?? '',
    }));

    // 5. Sleep Log
    const filteredSleepLogs = filterByDate(sleepLogs);
    const sleepLog = filteredSleepLogs.map((log) => ({
      Date: log.date,
      'Total (hrs)': Math.round(log.totalHours * 100) / 100,
      'Deep (hrs)': Math.round(log.deepHours * 100) / 100,
      'REM (hrs)': Math.round(log.remHours * 100) / 100,
      'Light (hrs)': Math.round(log.lightHours * 100) / 100,
      'Awake (hrs)': Math.round(log.awakeHours * 100) / 100,
      Score: log.quality,
    }));

    // 6. Vitals Log
    const filteredVitalsLogs = filterByDate(vitalsLogs);
    const vitalsLog = filteredVitalsLogs.map((log) => ({
      Date: log.date,
      'HR Resting': log.heartRateResting ?? '',
      'HR Active': log.heartRateActive ?? '',
      SpO2: log.spo2 ?? '',
      'BP Systolic': log.bpSystolic ?? '',
      'BP Diastolic': log.bpDiastolic ?? '',
      Glucose: log.bloodGlucose ?? '',
    }));

    // 7. Hydration Log
    const filteredHydrationLogs = filterByDate(hydrationLogs);
    const hydrationLog = (() => {
      // Aggregate by date
      const byDate: Record<string, { date: string; totalMl: number }> = {};
      filteredHydrationLogs.forEach((log) => {
        const ml = log.waterMl ?? log.amountMl ?? 0;
        if (!byDate[log.date]) byDate[log.date] = { date: log.date, totalMl: 0 };
        byDate[log.date].totalMl += ml;
      });
      const waterGoal = dailyGoals?.waterGoalMl ?? 2500;
      return Object.values(byDate)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((d) => ({
          Date: d.date,
          'Water (ml)': d.totalMl,
          'Goal (ml)': waterGoal,
          'Met?': d.totalMl >= waterGoal ? 'Yes' : 'No',
        }));
    })();

    // 8. Daily Summary
    const dailySummary = (() => {
      const allDates = new Set<string>();
      filteredFoodLogs.forEach((f) => allDates.add(f.date));
      filteredWorkoutLogs.forEach((w) => allDates.add(w.date));
      filteredWeightLogs.forEach((w) => allDates.add(w.date));
      filteredSleepLogs.forEach((s) => allDates.add(s.date));
      filteredHydrationLogs.forEach((h) => allDates.add(h.date));
      filteredVitalsLogs.forEach((v) => allDates.add(v.date));

      const bmr = calculateBMR(weightKg, heightCm, age, gender);
      const waterGoal = dailyGoals?.waterGoalMl ?? 2500;
      const sleepGoal = dailyGoals?.sleepGoalHours ?? 7;
      const calorieGoal = dailyGoals?.calorieGoal ?? 2000;
      const stepGoalVal = dailyGoals?.stepGoal ?? 10000;

      return Array.from(allDates).sort().map((date) => {
        const dayFood = filteredFoodLogs.filter((f) => f.date === date);
        const dayWorkout = filteredWorkoutLogs.filter((w) => w.date === date);
        const dayWeight = filteredWeightLogs.filter((w) => w.date === date);
        const daySleep = filteredSleepLogs.filter((s) => s.date === date);
        const dayHydration = filteredHydrationLogs.filter((h) => h.date === date);

        const eaten = dayFood.reduce((s, f) => s + f.calories, 0);
        const burned = dayWorkout.reduce((s, w) => s + w.caloriesBurned, 0) + bmr;
        const steps = dayWorkout.reduce((s, w) => s + (w.steps ?? 0), 0);
        const waterMl = dayHydration.reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0);
        const sleepHrs = daySleep.reduce((s, sl) => s + sl.totalHours, 0);
        const lastWeight = dayWeight.length > 0 ? (dayWeight[dayWeight.length - 1].weightKg ?? dayWeight[dayWeight.length - 1].weight) : '';

        const metCalorieGoal = eaten >= calorieGoal * 0.9 && eaten <= calorieGoal * 1.1;
        const metStepGoal = steps >= stepGoalVal;
        const metWaterGoal = waterMl >= waterGoal;
        const metSleepGoal = sleepHrs >= sleepGoal;
        const allMet = metCalorieGoal && metStepGoal && metWaterGoal && metSleepGoal;

        return {
          Date: date,
          Eaten: Math.round(eaten),
          Burned: Math.round(burned),
          Net: Math.round(eaten - burned),
          'Weight (kg)': lastWeight !== '' ? Math.round((lastWeight as number) * 100) / 100 : '',
          'Water (ml)': waterMl,
          Steps: steps,
          Sleep: Math.round(sleepHrs * 100) / 100,
          'All Goals Met?': allMet ? 'Yes' : 'No',
        };
      });
    })();

    // 9. Weekly Averages
    const weeklyAverages = (() => {
      if (dailySummary.length === 0) return [];
      const weeks: Record<string, { dates: string[]; eaten: number; burned: number; net: number; steps: number; sleep: number }> = {};
      dailySummary.forEach((d) => {
        const dt = new Date(d.Date);
        const weekStart = new Date(dt);
        weekStart.setDate(dt.getDate() - dt.getDay());
        const key = weekStart.toISOString().split('T')[0];
        if (!weeks[key]) weeks[key] = { dates: [], eaten: 0, burned: 0, net: 0, steps: 0, sleep: 0 };
        weeks[key].dates.push(d.Date);
        weeks[key].eaten += d.Eaten;
        weeks[key].burned += d.Burned;
        weeks[key].net += d.Net;
        weeks[key].steps += d.Steps;
        weeks[key].sleep += d.Sleep;
      });

      return Object.entries(weeks)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([weekStart, data]) => {
          const n = data.dates.length || 1;
          return {
            'Week Starting': weekStart,
            Days: n,
            'Avg Eaten': Math.round(data.eaten / n),
            'Avg Burned': Math.round(data.burned / n),
            'Avg Net': Math.round(data.net / n),
            'Total Steps': data.steps,
            'Avg Sleep': Math.round((data.sleep / n) * 100) / 100,
          };
        });
    })();

    // 10. AI Insights Log
    const aiInsights = chatMessages
      .filter((m) => m.role === 'assistant')
      .map((m) => ({
        Date: m.timestamp ? m.timestamp.split('T')[0] : '',
        'Tip/Insight': m.content,
        Category: 'AI Insight',
      }));

    // 11. Progress Photos Log
    const filteredPhotos = progressPhotos
      ? filterByDate(progressPhotos)
      : [];
    const progressPhotosLog = filteredPhotos.map((p) => ({
      Date: p.date,
      Notes: p.notes ?? '',
    }));

    // 12. Body Measurements
    const filteredBodyMeasurements = filterByDate(bodyMeasurements);
    const bodyMeasurementsLog = filteredBodyMeasurements.map((m) => ({
      Date: m.date,
      Waist: m.waist ?? '',
      Hip: m.hip ?? '',
      Chest: m.chest ?? '',
      Arms: m.arms ?? '',
      Thighs: m.thighs ?? '',
      Neck: m.neck ?? '',
    }));

    // 13. Custom Foods
    const customFoodsLog = customFoods.map((f) => ({
      Name: f.name,
      Category: f.category || 'Custom',
      'Calories/100g': f.caloriesPer100g,
      'Protein/100g': f.proteinPer100g,
      'Carbs/100g': f.carbsPer100g,
      'Fat/100g': f.fatPer100g,
      'Added Date': f.addedAt ? new Date(f.addedAt).toLocaleDateString() : '',
    }));

    // 14. Achievements
    const achievementsLog = achievements.map((a) => ({
      Achievement: a.title,
      Description: a.description,
      Category: a.category,
      Progress: `${a.progress ?? 0}%`,
      'Earned At': a.earnedAt ? new Date(a.earnedAt).toLocaleDateString() : 'In Progress',
    }));

    // 15. Streaks
    const streaksLog = [{
      'Current Streak': streaks.currentStreak ?? streaks.currentLoggingStreak ?? 0,
      'Longest Streak': streaks.longestStreak ?? streaks.longestLoggingStreak ?? 0,
      'Total Active Days': streaks.totalActiveDays ?? 0,
      'Last Active': streaks.lastActiveDate ?? 'N/A',
      'Start Date': streaks.startDate ?? 'N/A',
    }];

    // 16. Health Connect
    const healthConnectLog = [{
      Connected: healthConnectStatus?.connected ? 'Yes' : 'No',
      Provider: healthConnectStatus?.provider ?? 'None',
      'Last Sync': healthConnectStatus?.lastSyncAt ?? healthConnectStatus?.lastSyncTime
        ? new Date(healthConnectStatus.lastSyncAt ?? healthConnectStatus.lastSyncTime ?? '').toLocaleString()
        : 'Never',
      Permissions: healthConnectStatus?.permissions?.join(', ') ?? healthConnectStatus?.permissionsGranted?.join(', ') ?? 'None',
    }];

    // 17. Health Connect Data — daily summary of synced metrics
    const healthConnectData = (() => {
      // Collect all unique dates across HC-relevant data sources
      const allDates = new Set<string>();
      filteredVitalsLogs.forEach((v) => allDates.add(v.date));
      filteredSleepLogs.forEach((s) => allDates.add(s.date));
      filteredHydrationLogs.forEach((h) => allDates.add(h.date));
      filteredWeightLogs.forEach((w) => allDates.add(w.date));
      filteredWorkoutLogs.forEach((w) => allDates.add(w.date));
      filteredBodyMeasurements.forEach((m) => allDates.add(m.date));

      // Include today if we have todaySteps
      const todayStr = new Date().toISOString().split('T')[0];
      if (todaySteps > 0) allDates.add(todayStr);

      const bmr = calculateBMR(weightKg, heightCm, age, gender);
      const syncProvider = healthConnectStatus?.provider ?? 'None';
      const lastSync = healthConnectStatus?.lastSyncAt ?? healthConnectStatus?.lastSyncTime
        ? new Date(healthConnectStatus.lastSyncAt ?? healthConnectStatus.lastSyncTime ?? '').toLocaleString()
        : 'Never';

      return Array.from(allDates).sort().map((date) => {
        const dayVitals = filteredVitalsLogs.filter((v) => v.date === date);
        const daySleep = filteredSleepLogs.filter((s) => s.date === date);
        const dayHydration = filteredHydrationLogs.filter((h) => h.date === date);
        const dayWeight = filteredWeightLogs.filter((w) => w.date === date);
        const dayWorkout = filteredWorkoutLogs.filter((w) => w.date === date);
        const dayBody = filteredBodyMeasurements.filter((m) => m.date === date);

        // Steps: todaySteps for today, otherwise from workout logs
        const steps = date === todayStr
          ? Math.max(todaySteps, dayWorkout.reduce((s, w) => s + (w.steps ?? 0), 0))
          : dayWorkout.reduce((s, w) => s + (w.steps ?? 0), 0);

        // Heart Rate (take latest vitals entry for the day)
        const latestVital = dayVitals.length > 0 ? dayVitals[dayVitals.length - 1] : null;
        const hrResting = latestVital?.heartRateResting ?? '';
        const hrActive = latestVital?.heartRateActive ?? '';
        const hrMin = latestVital?.heartRateMin ?? '';
        const hrMax = latestVital?.heartRateMax ?? '';

        // SpO2
        const spo2 = latestVital?.spo2 ?? '';

        // Blood Pressure
        const bpSystolic = latestVital?.bpSystolic ?? '';
        const bpDiastolic = latestVital?.bpDiastolic ?? '';

        // Blood Glucose
        const bloodGlucose = latestVital?.bloodGlucose ?? '';

        // VO2 Max
        const vo2Max = latestVital?.vo2Max ?? '';

        // Floors Climbed
        const floorsClimbed = latestVital?.floorsClimbed ?? '';

        // Sleep
        const sleepHours = daySleep.length > 0
          ? Math.round(daySleep.reduce((s, sl) => s + sl.totalHours, 0) * 100) / 100
          : '';

        // Water
        const waterMl = dayHydration.length > 0
          ? dayHydration.reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0)
          : '';

        // Weight (take latest for the day)
        const weightVal = dayWeight.length > 0
          ? (dayWeight[dayWeight.length - 1].weightKg ?? dayWeight[dayWeight.length - 1].weight)
          : '';

        // Distance (km) from workout logs
        const distanceKm = dayWorkout.length > 0
          ? Math.round(dayWorkout.reduce((s, w) => s + (w.distance ?? 0), 0) / 1000 * 100) / 100
          : '';

        // Active Calories from workout logs
        const activeCal = dayWorkout.length > 0
          ? Math.round(dayWorkout.reduce((s, w) => s + w.caloriesBurned, 0))
          : 0;

        // Total Calories = BMR + active
        const totalCal = Math.round(bmr + activeCal);

        // Exercise info (primary workout of the day)
        const primaryWorkout = dayWorkout.length > 0 ? dayWorkout[0] : null;
        const exerciseType = primaryWorkout?.type ?? '';
        const exerciseDuration = primaryWorkout?.durationMinutes ?? '';
        const exerciseCal = primaryWorkout ? Math.round(primaryWorkout.caloriesBurned) : '';

        // Body Measurements (take latest for the day)
        const latestBody = dayBody.length > 0 ? dayBody[dayBody.length - 1] : null;

        return {
          Date: date,
          Steps: steps || '',
          'HR Resting': hrResting,
          'HR Active': hrActive,
          'HR Min': hrMin,
          'HR Max': hrMax,
          SpO2: spo2,
          'BP Systolic': bpSystolic,
          'BP Diastolic': bpDiastolic,
          'Blood Glucose': bloodGlucose,
          'VO2 Max': vo2Max,
          Floors: floorsClimbed,
          'Sleep Hours': sleepHours,
          'Water (ml)': waterMl,
          'Weight (kg)': weightVal !== '' ? Math.round((weightVal as number) * 100) / 100 : '',
          'Distance (km)': distanceKm,
          'Active Cal': activeCal || '',
          'Total Cal': totalCal,
          'Exercise Type': exerciseType,
          'Exercise Duration (min)': exerciseDuration,
          'Exercise Cal': exerciseCal,
          Waist: latestBody?.waist ?? '',
          Hip: latestBody?.hip ?? '',
          Chest: latestBody?.chest ?? '',
          Arms: latestBody?.arms ?? '',
          Thighs: latestBody?.thighs ?? '',
          Neck: latestBody?.neck ?? '',
          'Sync Provider': syncProvider,
          'Last Sync': lastSync,
        };
      });
    })();

    return {
      'User Profile & Goals': userProfile,
      'Weight & BMI Log': weightBmiLog,
      'Food Log': foodLog,
      'Activity Log': activityLog,
      'Sleep Log': sleepLog,
      'Vitals Log': vitalsLog,
      'Hydration Log': hydrationLog,
      'Daily Summary': dailySummary,
      'Weekly Averages': weeklyAverages,
      'AI Insights Log': aiInsights,
      'Progress Photos Log': progressPhotosLog,
      'Body Measurements': bodyMeasurementsLog,
      'Custom Foods': customFoodsLog,
      'Achievements': achievementsLog,
      'Streaks': streaksLog,
      'Health Connect': healthConnectLog,
      'Health Connect Data': healthConnectData,
    } as Record<SheetName, unknown[]>;
  }, [
    currentUser, bodyStats, healthConditions, lifestyle, dailyGoals, preferences,
    foodLogs, weightLogs, bodyMeasurements, sleepLogs, workoutLogs,
    vitalsLogs, hydrationLogs, chatMessages, progressPhotos, todaySteps,
    customFoods, achievements, streaks, healthConnectStatus,
    filterByDate,
  ]);

  // ===========================================================================
  // Record Counts Per Sheet
  // ===========================================================================

  const sheetCounts = useMemo(() => {
    const counts: Record<SheetName, number> = {} as Record<SheetName, number>;
    SHEET_NAMES.forEach((name) => {
      counts[name] = sheetDataMap[name]?.length ?? 0;
    });
    return counts;
  }, [sheetDataMap]);

  const totalRecords = useMemo(
    () => SHEET_NAMES.reduce((sum, name) => sum + (sheetCounts[name] ?? 0), 0),
    [sheetCounts]
  );

  // ===========================================================================
  // Toggle Sheet Selection
  // ===========================================================================

  const toggleSheet = useCallback((name: SheetName) => {
    setSelectedSheets((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const toggleAllSheets = useCallback(() => {
    if (selectedSheets.size === SHEET_NAMES.length) {
      setSelectedSheets(new Set());
    } else {
      setSelectedSheets(new Set(SHEET_NAMES));
    }
  }, [selectedSheets]);

  // ===========================================================================
  // Export Handler
  // ===========================================================================

  const handleExport = useCallback(async () => {
    if (selectedSheets.size === 0) {
      toast.error('Please select at least one sheet to export');
      return;
    }

    setIsExporting(true);
    setExportProgress(0);

    try {
      const wb = XLSX.utils.book_new();
      const sheetsToExport = Array.from(selectedSheets);
      const totalSteps = sheetsToExport.length;

      for (let i = 0; i < totalSteps; i++) {
        const sheetName = sheetsToExport[i];
        // xlsx sheet names max 31 chars
        const safeName = sheetName.length > 31 ? sheetName.substring(0, 31) : sheetName;
        const data = sheetDataMap[sheetName];

        if (data && data.length > 0) {
          const ws = XLSX.utils.json_to_sheet(data);
          // Auto-size columns
          const colWidths = Object.keys(data[0] as Record<string, unknown>).map((key) => {
            const maxLen = Math.max(
              key.length,
              ...data.map((row) => String((row as Record<string, unknown>)[key] ?? '').length)
            );
            return { wch: Math.min(maxLen + 2, 50) };
          });
          ws['!cols'] = colWidths;
          XLSX.utils.book_append_sheet(wb, ws, safeName);
        } else {
          const ws = XLSX.utils.json_to_sheet([{ Info: 'No data available' }]);
          XLSX.utils.book_append_sheet(wb, ws, safeName);
        }

        setExportProgress(Math.round(((i + 1) / totalSteps) * 100));
        // Small delay for visual progress
        await new Promise((r) => setTimeout(r, 80));
      }

      const dateStr = new Date().toISOString().split('T')[0];
      XLSX.writeFile(wb, `healthtracker_export_${dateStr}.xlsx`);
      toast.success(`Exported ${sheetsToExport.length} sheets successfully!`);
    } catch (error) {
      console.error('Export error:', error);
      toast.error('Failed to export data. Please try again.');
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  }, [selectedSheets, sheetDataMap]);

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
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Export Data</h1>
            <p className="text-xs text-muted-foreground">Download your health data as Excel</p>
          </div>
          <FileSpreadsheet className="h-5 w-5 text-[#6366f1]" />
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
        {/* ================================================================== */}
        {/* FULL EXPORT                                                        */}
        {/* ================================================================== */}
        <Card className="border-0 shadow-lg shadow-pink-100/50 dark:shadow-pink-900/10">
          <CardContent className="p-6">
            <div className="text-center mb-4">
              <div className="w-16 h-16 rounded-full bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center mx-auto mb-3">
                <Download className="w-8 h-8 text-[#6366f1]" />
              </div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Full Export</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Export all your data ({totalRecords} records across {SHEET_NAMES.length} sheets)
              </p>
            </div>
            <Button
              className="w-full h-12 text-base font-semibold"
              style={{ backgroundColor: '#6366f1' }}
              onClick={() => {
                setExportMode('full');
                setSelectedSheets(new Set(SHEET_NAMES));
                setTimeout(() => handleExport(), 100);
              }}
              disabled={isExporting}
            >
              {isExporting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Exporting...
                </>
              ) : (
                <>
                  <Download className="w-5 h-5 mr-2" />
                  Export All Data (.xlsx)
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* DATE RANGE EXPORT                                                  */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#6366f1]" />
              Date Range Export
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="date-from" className="text-xs">From</Label>
                <Input
                  id="date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setExportMode('range');
                  }}
                />
              </div>
              <div>
                <Label htmlFor="date-to" className="text-xs">To</Label>
                <Input
                  id="date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setExportMode('range');
                  }}
                />
              </div>
            </div>
            <Button
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              disabled={isExporting || (!dateFrom && !dateTo)}
              onClick={() => {
                setExportMode('range');
                setSelectedSheets(new Set(SHEET_NAMES));
                setTimeout(() => handleExport(), 100);
              }}
            >
              <Filter className="w-4 h-4 mr-2" />
              Export Date Range
            </Button>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* CUSTOM SHEET SELECTION                                             */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Database className="h-4 w-4 text-[#6366f1]" />
                Select Sheets
              </CardTitle>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-[#6366f1]"
                onClick={toggleAllSheets}
              >
                {selectedSheets.size === SHEET_NAMES.length ? 'Deselect All' : 'Select All'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <ScrollArea className="max-h-72">
              <div className="space-y-1">
                {SHEET_NAMES.map((name) => {
                  const count = sheetCounts[name];
                  const isSelected = selectedSheets.has(name);
                  return (
                    <label
                      key={name}
                      className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-pink-50 dark:bg-pink-900/20 border border-pink-200 dark:border-pink-800'
                          : 'bg-gray-50 dark:bg-gray-800/50 border border-transparent hover:bg-gray-100 dark:hover:bg-gray-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSheet(name)}
                        />
                        <span className="text-sm font-medium">{name}</span>
                      </div>
                      <Badge
                        variant="secondary"
                        className={`text-xs ${
                          count > 0
                            ? 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400'
                            : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'
                        }`}
                      >
                        {count} {count === 1 ? 'record' : 'records'}
                      </Badge>
                    </label>
                  );
                })}
              </div>
            </ScrollArea>
            <Separator className="my-2" />
            <Button
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              disabled={isExporting || selectedSheets.size === 0}
              onClick={() => {
                setExportMode('custom');
                handleExport();
              }}
            >
              <Download className="w-4 h-4 mr-2" />
              Export {selectedSheets.size} Sheet{selectedSheets.size !== 1 ? 's' : ''}
            </Button>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* PREVIEW / DATA OVERVIEW                                            */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#6366f1]" />
              Export Preview
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {SHEET_NAMES.map((name) => {
                const count = sheetCounts[name];
                const pct = totalRecords > 0 ? (count / totalRecords) * 100 : 0;
                return (
                  <div key={name} className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-xs font-medium truncate">{name}</span>
                        <span className="text-xs text-muted-foreground flex-shrink-0 ml-2">{count}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(pct, count > 0 ? 4 : 0)}%`,
                            backgroundColor: count > 0 ? '#6366f1' : '#d1d5db',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <Separator className="my-3" />
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Total Records</span>
              <span className="font-bold text-[#6366f1]">{totalRecords}</span>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* PROGRESS INDICATOR                                                 */}
        {/* ================================================================== */}
        {isExporting && (
          <Card className="border-pink-200 dark:border-pink-800 bg-pink-50/50 dark:bg-pink-900/10">
            <CardContent className="p-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-full bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center">
                  <Clock className="w-4 h-4 text-[#6366f1] animate-spin" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Generating Excel file...</p>
                  <p className="text-xs text-muted-foreground">
                    Processing {selectedSheets.size} sheets
                  </p>
                </div>
                <span className="text-sm font-bold text-[#6366f1]">{exportProgress}%</span>
              </div>
              <Progress value={exportProgress} className="h-2" />
            </CardContent>
          </Card>
        )}

        {/* Info */}
        <div className="text-center text-xs text-muted-foreground pt-2 pb-4">
          <p>Your data is processed locally and never uploaded to any server.</p>
          <p className="mt-1">File format: Microsoft Excel (.xlsx) with {SHEET_NAMES.length} sheets</p>
        </div>
      </div>
    </div>
  );
}
