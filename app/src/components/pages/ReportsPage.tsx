'use client';

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { useAppStore, getTodayDate } from '@/stores/app-store';
import {
  calculateBMI, calculateBMR, calculateTDEE,
  getBMICategory, stepsToCalories, stepsToDistance,
} from '@/lib/health-calculations';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  ArrowLeft, Upload, FileSpreadsheet, BarChart3, Calendar,
  TrendingUp, TrendingDown, Share2, Printer, Brain, CheckCircle2,
  AlertCircle, FileDown, Sparkles, Target, Flame, Droplets,
  Moon, Activity, Scale,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, Legend,
} from 'recharts';
import { toast } from 'sonner';

// =============================================================================
// Metric Checkboxes Definition
// =============================================================================

const METRIC_OPTIONS = [
  { id: 'calories', label: 'Calories (Eaten/Burned)', icon: Flame },
  { id: 'steps', label: 'Steps & Distance', icon: Activity },
  { id: 'weight', label: 'Weight', icon: Scale },
  { id: 'water', label: 'Water Intake', icon: Droplets },
  { id: 'sleep', label: 'Sleep', icon: Moon },
  { id: 'workouts', label: 'Workouts', icon: Target },
] as const;

// =============================================================================
// Reports Page Component
// =============================================================================

export default function ReportsPage() {
  const {
    currentUser, bodyStats, lifestyle, dailyGoals, healthConditions,
    foodLogs, weightLogs, sleepLogs, workoutLogs, vitalsLogs,
    hydrationLogs, chatMessages, todaySteps, apiKeys,
    importAllData, goBack,
  } = useAppStore();

  const [uploadPreview, setUploadPreview] = useState<Record<string, unknown[]> | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [customDateFrom, setCustomDateFrom] = useState('');
  const [customDateTo, setCustomDateTo] = useState('');
  const [selectedMetrics, setSelectedMetrics] = useState<Set<string>>(new Set(METRIC_OPTIONS.map((m) => m.id)));
  const [aiSummary, setAiSummary] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('weekly');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const today = useMemo(() => getTodayDate(), []);

  // ===========================================================================
  // Weekly Data Computation
  // ===========================================================================

  const weeklyData = useMemo(() => {
    const result: {
      date: string;
      dayLabel: string;
      eaten: number;
      burned: number;
      steps: number;
      waterMl: number;
      sleepHrs: number;
      weight: number | null;
    }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en', { weekday: 'short' });

      const dayFood = foodLogs.filter((f) => f.date === dateStr);
      const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
      const dayHydration = hydrationLogs.filter((h) => h.date === dateStr);
      const daySleep = sleepLogs.filter((s) => s.date === dateStr);
      const dayWeight = weightLogs.filter((w) => w.date === dateStr);

      const eaten = dayFood.reduce((s, f) => s + f.calories, 0);
      const bmr = bodyStats && currentUser
        ? calculateBMR(bodyStats.currentWeight, bodyStats.height, currentUser.age ?? 25, currentUser.gender ?? 'Male')
        : 0;
      const activeBurned = dayWorkout.reduce((s, w) => s + w.caloriesBurned, 0);
      const burned = bmr + activeBurned;
      const steps = i === 0 ? todaySteps : dayWorkout.reduce((s, w) => s + (w.steps ?? 0), 0);
      const waterMl = dayHydration.reduce((s, h) => s + ((h as unknown as Record<string, unknown>).waterMl as number || (h as unknown as Record<string, unknown>).amountMl as number || 0), 0);
      const sleepHrs = daySleep.length > 0 ? daySleep[daySleep.length - 1].totalHours : 0;
      const weight = dayWeight.length > 0 ? (dayWeight[dayWeight.length - 1] as unknown as Record<string, unknown>).weightKg as number || (dayWeight[dayWeight.length - 1] as unknown as Record<string, unknown>).weight as number || dayWeight[dayWeight.length - 1].weight : null;

      result.push({ date: dateStr, dayLabel, eaten, burned, steps, waterMl, sleepHrs, weight });
    }
    return result;
  }, [foodLogs, workoutLogs, hydrationLogs, sleepLogs, weightLogs, bodyStats, currentUser, todaySteps]);

  const weeklySummary = useMemo(() => {
    const daysWithData = weeklyData.filter((d) => d.eaten > 0 || d.steps > 0);
    const n = daysWithData.length || 1;
    const avgEaten = Math.round(daysWithData.reduce((s, d) => s + d.eaten, 0) / n);
    const avgBurned = Math.round(daysWithData.reduce((s, d) => s + d.burned, 0) / n);
    const totalSteps = weeklyData.reduce((s, d) => s + d.steps, 0);
    const avgSleep = Math.round((daysWithData.reduce((s, d) => s + d.sleepHrs, 0) / n) * 100) / 100;

    const weights = weeklyData.filter((d) => d.weight !== null).map((d) => d.weight as number);
    const weightChange = weights.length >= 2 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 : 0;

    const calorieGoal = dailyGoals?.calorieGoal ?? 2000;
    const daysMetGoal = daysWithData.filter((d) => d.eaten >= calorieGoal * 0.9 && d.eaten <= calorieGoal * 1.1).length;
    const goalAchievementPct = daysWithData.length > 0 ? Math.round((daysMetGoal / daysWithData.length) * 100) : 0;

    // Best / worst day
    let bestDay = daysWithData[0]?.dayLabel ?? '-';
    let worstDay = daysWithData[0]?.dayLabel ?? '-';
    let bestCompliance = -1;
    let worstCompliance = Infinity;
    daysWithData.forEach((d) => {
      const compliance = 1 - Math.abs(d.eaten - calorieGoal) / calorieGoal;
      if (compliance > bestCompliance) { bestCompliance = compliance; bestDay = d.dayLabel; }
      if (compliance < worstCompliance) { worstCompliance = compliance; worstDay = d.dayLabel; }
    });

    return { avgEaten, avgBurned, totalSteps, avgSleep, weightChange, goalAchievementPct, bestDay, worstDay, daysWithData: n };
  }, [weeklyData, dailyGoals]);

  // ===========================================================================
  // Monthly Data Computation
  // ===========================================================================

  const monthlyData = useMemo(() => {
    const result: {
      date: string;
      weekNum: string;
      eaten: number;
      burned: number;
      steps: number;
      waterMl: number;
      sleepHrs: number;
      weight: number | null;
    }[] = [];

    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const weekNum = `W${Math.ceil((d.getDate()) / 7)}`;

      const dayFood = foodLogs.filter((f) => f.date === dateStr);
      const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
      const dayHydration = hydrationLogs.filter((h) => h.date === dateStr);
      const daySleep = sleepLogs.filter((s) => s.date === dateStr);
      const dayWeight = weightLogs.filter((w) => w.date === dateStr);

      const eaten = dayFood.reduce((s, f) => s + f.calories, 0);
      const bmr = bodyStats && currentUser
        ? calculateBMR(bodyStats.currentWeight, bodyStats.height, currentUser.age ?? 25, currentUser.gender ?? 'Male')
        : 0;
      const activeBurned = dayWorkout.reduce((s, w) => s + w.caloriesBurned, 0);
      const burned = bmr + activeBurned;
      const steps = i === 0 ? todaySteps : dayWorkout.reduce((s, w) => s + (w.steps ?? 0), 0);
      const waterMl = dayHydration.reduce((s, h) => s + ((h as unknown as Record<string, unknown>).waterMl as number || (h as unknown as Record<string, unknown>).amountMl as number || 0), 0);
      const sleepHrs = daySleep.length > 0 ? daySleep[daySleep.length - 1].totalHours : 0;
      const weight = dayWeight.length > 0 ? (dayWeight[dayWeight.length - 1] as unknown as Record<string, unknown>).weightKg as number || (dayWeight[dayWeight.length - 1] as unknown as Record<string, unknown>).weight as number || dayWeight[dayWeight.length - 1].weight : null;

      result.push({ date: dateStr, weekNum, eaten, burned, steps, waterMl, sleepHrs, weight });
    }
    return result;
  }, [foodLogs, workoutLogs, hydrationLogs, sleepLogs, weightLogs, bodyStats, currentUser, todaySteps]);

  const monthlySummary = useMemo(() => {
    const daysWithData = monthlyData.filter((d) => d.eaten > 0);
    const n = daysWithData.length || 1;
    const avgEaten = Math.round(daysWithData.reduce((s, d) => s + d.eaten, 0) / n);
    const avgBurned = Math.round(daysWithData.reduce((s, d) => s + d.burned, 0) / n);
    const totalSteps = monthlyData.reduce((s, d) => s + d.steps, 0);

    const weights = monthlyData.filter((d) => d.weight !== null).map((d) => d.weight as number);
    const weightChange = weights.length >= 2 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 : 0;

    const targetWeight = bodyStats?.targetWeight ?? 0;
    const currentWeight = weights.length > 0 ? weights[weights.length - 1] : bodyStats?.currentWeight ?? 0;
    const startWeight = bodyStats?.currentWeight ?? currentWeight;
    const progressToTarget = startWeight !== targetWeight
      ? Math.min(100, Math.max(0, Math.round((Math.abs(startWeight - currentWeight) / Math.abs(startWeight - targetWeight)) * 100)))
      : 100;

    // Nutrition consistency: % of days within 10% of calorie goal
    const calorieGoal = dailyGoals?.calorieGoal ?? 2000;
    const consistentDays = daysWithData.filter((d) => d.eaten >= calorieGoal * 0.9 && d.eaten <= calorieGoal * 1.1).length;
    const consistencyScore = daysWithData.length > 0 ? Math.round((consistentDays / daysWithData.length) * 100) : 0;

    // Previous month comparison (simplified - use first half vs second half)
    const firstHalf = daysWithData.slice(0, Math.floor(n / 2));
    const secondHalf = daysWithData.slice(Math.floor(n / 2));
    const firstHalfAvg = firstHalf.length > 0 ? Math.round(firstHalf.reduce((s, d) => s + d.eaten, 0) / firstHalf.length) : 0;
    const secondHalfAvg = secondHalf.length > 0 ? Math.round(secondHalf.reduce((s, d) => s + d.eaten, 0) / secondHalf.length) : 0;
    const calorieDiff = secondHalfAvg - firstHalfAvg;

    return { avgEaten, avgBurned, totalSteps, weightChange, progressToTarget, consistencyScore, calorieDiff, daysWithData: n };
  }, [monthlyData, bodyStats, dailyGoals]);

  // ===========================================================================
  // Custom Report Data
  // ===========================================================================

  const customReportData = useMemo(() => {
    if (!customDateFrom || !customDateTo) return [];
    const result: Record<string, unknown>[] = [];
    const start = new Date(customDateFrom);
    const end = new Date(customDateTo);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      const row: Record<string, unknown> = { Date: dateStr };

      if (selectedMetrics.has('calories')) {
        const dayFood = foodLogs.filter((f) => f.date === dateStr);
        row['Calories Eaten'] = dayFood.reduce((s, f) => s + f.calories, 0);
        const bmr = bodyStats && currentUser
          ? calculateBMR(bodyStats.currentWeight, bodyStats.height, currentUser.age ?? 25, currentUser.gender ?? 'Male')
          : 0;
        const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
        row['Calories Burned'] = bmr + dayWorkout.reduce((s, w) => s + w.caloriesBurned, 0);
      }

      if (selectedMetrics.has('steps')) {
        const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
        const steps = dateStr === today ? todaySteps : dayWorkout.reduce((s, w) => s + (w.steps ?? 0), 0);
        row['Steps'] = steps;
        row['Distance (km)'] = bodyStats ? Math.round(stepsToDistance(steps, bodyStats.height) / 100) / 10 : 0;
      }

      if (selectedMetrics.has('weight')) {
        const dayWeight = weightLogs.filter((w) => w.date === dateStr);
        row['Weight (kg)'] = dayWeight.length > 0 ? (dayWeight[dayWeight.length - 1] as unknown as Record<string, unknown>).weightKg as number || (dayWeight[dayWeight.length - 1] as unknown as Record<string, unknown>).weight as number || dayWeight[dayWeight.length - 1].weight : '';
      }

      if (selectedMetrics.has('water')) {
        const dayHydration = hydrationLogs.filter((h) => h.date === dateStr);
        row['Water (ml)'] = dayHydration.reduce((s, h) => s + ((h as unknown as Record<string, unknown>).waterMl as number || (h as unknown as Record<string, unknown>).amountMl as number || 0), 0);
      }

      if (selectedMetrics.has('sleep')) {
        const daySleep = sleepLogs.filter((s) => s.date === dateStr);
        row['Sleep (hrs)'] = daySleep.length > 0 ? daySleep[daySleep.length - 1].totalHours : '';
        row['Sleep Quality'] = daySleep.length > 0 ? daySleep[daySleep.length - 1].quality : '';
      }

      if (selectedMetrics.has('workouts')) {
        const dayWorkout = workoutLogs.filter((w) => w.date === dateStr);
        row['Workout Type'] = dayWorkout.map((w) => w.type).join(', ') || '';
        row['Duration (min)'] = dayWorkout.reduce((s, w) => s + w.durationMinutes, 0) || '';
      }

      result.push(row);
    }
    return result;
  }, [customDateFrom, customDateTo, selectedMetrics, foodLogs, workoutLogs, weightLogs, hydrationLogs, sleepLogs, bodyStats, currentUser, todaySteps, today]);

  // ===========================================================================
  // File Upload Handler
  // ===========================================================================

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.xlsx')) {
      toast.error('Please upload an .xlsx file');
      return;
    }

    setUploadFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const sheets: Record<string, unknown[]> = {};
        wb.SheetNames.forEach((name) => {
          sheets[name] = XLSX.utils.sheet_to_json(wb.Sheets[name]);
        });
        setUploadPreview(sheets);
        toast.success(`Loaded ${wb.SheetNames.length} sheets from ${file.name}`);
      } catch {
        toast.error('Failed to read the file. Make sure it is a valid .xlsx file.');
      }
    };
    reader.readAsArrayBuffer(file);
  }, []);

  const handleImport = useCallback(() => {
    if (!uploadPreview) return;
    setIsImporting(true);
    try {
      // Map sheet data to the expected ExportData format
      const importData: Record<string, unknown> = {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
      };

      // Try to map sheets to store data
      Object.entries(uploadPreview).forEach(([sheetName, rows]) => {
        if (sheetName.includes('User') || sheetName.includes('Profile')) {
          if (rows.length > 0) importData.user = rows[0];
        } else if (sheetName.includes('Weight') || sheetName.includes('BMI')) {
          importData.weightLogs = rows;
        } else if (sheetName.includes('Food')) {
          importData.foodLogs = rows;
        } else if (sheetName.includes('Activity') || sheetName.includes('Workout')) {
          importData.workoutLogs = rows;
        } else if (sheetName.includes('Sleep')) {
          importData.sleepLogs = rows;
        } else if (sheetName.includes('Vitals')) {
          importData.vitalsLogs = rows;
        } else if (sheetName.includes('Hydration') || sheetName.includes('Water')) {
          importData.hydrationLogs = rows;
        } else if (sheetName.includes('Body Meas')) {
          importData.bodyMeasurements = rows;
        } else if (sheetName.includes('AI') || sheetName.includes('Insight')) {
          importData.chatMessages = rows;
        }
      });

      importAllData(importData as unknown as Parameters<typeof importAllData>[0]);
      toast.success('Data imported successfully!');
      setUploadPreview(null);
      setUploadFileName('');
    } catch (error) {
      console.error('Import error:', error);
      toast.error('Failed to import data. Please check the file format.');
    } finally {
      setIsImporting(false);
    }
  }, [uploadPreview, importAllData]);

  // ===========================================================================
  // AI Summary Fetch
  // ===========================================================================

  const fetchAISummary = useCallback(async () => {
    setAiLoading(true);
    try {
      const context = {
        weekData: weeklyData.map((d) => ({
          date: d.dayLabel,
          eaten: d.eaten,
          burned: d.burned,
          steps: d.steps,
          sleep: d.sleepHrs,
          water: d.waterMl,
        })),
        avgEaten: weeklySummary.avgEaten,
        avgBurned: weeklySummary.avgBurned,
        totalSteps: weeklySummary.totalSteps,
        weightChange: weeklySummary.weightChange,
        goalPct: weeklySummary.goalAchievementPct,
        bestDay: weeklySummary.bestDay,
        worstDay: weeklySummary.worstDay,
        name: currentUser?.name || 'User',
        goal: lifestyle?.goal,
        targetWeight: bodyStats?.targetWeight,
      };

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{
            role: 'user',
            content: `Based on my weekly health data, please provide a 3-paragraph health summary. 
            Week stats: Average ${context.avgEaten} cal eaten, ${context.avgBurned} cal burned, ${context.totalSteps} total steps, weight change ${context.weightChange}kg, goal achievement ${context.goalPct}%. 
            Best day: ${context.bestDay}, Worst day: ${context.worstDay}. 
            My goal is: ${context.goal || 'general health'}. Target weight: ${context.targetWeight || 'not set'}kg.
            
            Paragraph 1: Overall assessment of the week.
            Paragraph 2: Specific observations about nutrition and activity.
            Paragraph 3: Recommendations for next week.`,
          }],
          type: 'report',
          userContext: context,
          groqApiKey: apiKeys?.groqApiKey || '',
          geminiApiKey: apiKeys?.geminiApiKey || '',
        }),
      });

      const data = await res.json();
      if (data.success && data.response) {
        setAiSummary(data.response.replace(/^["']|["']$/g, '').trim());
      } else {
        throw new Error('AI failed');
      }
    } catch {
      setAiSummary(
        `This week showed ${weeklySummary.avgEaten > 0 ? 'active' : 'minimal'} tracking with an average of ${weeklySummary.avgEaten} calories consumed daily against ${weeklySummary.avgBurned} burned. Your goal achievement rate was ${weeklySummary.goalAchievementPct}%, ${weeklySummary.goalAchievementPct >= 70 ? 'which is good' : 'with room for improvement'}. Weight change was ${weeklySummary.weightChange}kg.\n\n` +
        `Your nutrition patterns show ${weeklySummary.bestDay !== '-' ? `your best day was ${weeklySummary.bestDay}` : 'consistent tracking needed'}, while ${weeklySummary.worstDay !== '-' ? `${weeklySummary.worstDay} had the most room for improvement` : 'every day offers opportunities'}. Total steps of ${weeklySummary.totalSteps.toLocaleString()} ${weeklySummary.totalSteps >= 50000 ? 'demonstrates great activity' : 'could be increased for better health outcomes'}.\n\n` +
        `For next week, focus on ${weeklySummary.goalAchievementPct < 70 ? 'hitting your calorie targets more consistently' : 'maintaining your current momentum'}. ${weeklySummary.weightChange > 0 ? 'Watch your calorie intake as weight is trending up.' : weeklySummary.weightChange < 0 ? 'Good progress on weight management!' : 'Keep tracking consistently to see trends.'} Aim for at least ${dailyGoals?.stepGoal ?? 10000} steps daily and ${dailyGoals?.waterGoalMl ?? 2500}ml of water.`
      );
    } finally {
      setAiLoading(false);
    }
  }, [weeklyData, weeklySummary, currentUser, lifestyle, bodyStats, dailyGoals]);

  useEffect(() => {
    if (activeTab === 'weekly' && !aiSummary) {
      fetchAISummary();
    }
  }, [activeTab, aiSummary, fetchAISummary]);

  // ===========================================================================
  // Share Handler
  // ===========================================================================

  const handleShare = useCallback(async (summaryText: string) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Health Report',
          text: summaryText,
        });
      } catch {
        // User cancelled or share failed
      }
    } else {
      try {
        await navigator.clipboard.writeText(summaryText);
        toast.success('Report copied to clipboard!');
      } catch {
        toast.error('Unable to share or copy report');
      }
    }
  }, []);

  // ===========================================================================
  // Print / PDF Handler
  // ===========================================================================

  const handlePrintPDF = useCallback(() => {
    window.print();
  }, []);

  // ===========================================================================
  // Toggle Metrics
  // ===========================================================================

  const toggleMetric = useCallback((id: string) => {
    setSelectedMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // ===========================================================================
  // Bar Chart Data
  // ===========================================================================

  const barChartData = useMemo(() => {
    return weeklyData.map((d) => ({
      day: d.dayLabel,
      Eaten: d.eaten,
      Burned: d.burned,
    }));
  }, [weeklyData]);

  const monthlyChartData = useMemo(() => {
    // Aggregate by week
    const weeks: Record<string, { eaten: number; burned: number; label: string }> = {};
    monthlyData.forEach((d, i) => {
      const weekIdx = Math.floor(i / 7);
      const key = `Week ${weekIdx + 1}`;
      if (!weeks[key]) weeks[key] = { eaten: 0, burned: 0, label: key };
      weeks[key].eaten += d.eaten;
      weeks[key].burned += d.burned;
    });
    return Object.values(weeks).map((w) => ({
      week: w.label,
      'Avg Eaten': Math.round(w.eaten / 7),
      'Avg Burned': Math.round(w.burned / 7),
    }));
  }, [monthlyData]);

  const monthlyWeightChart = useMemo(() => {
    return monthlyData
      .filter((d) => d.weight !== null)
      .map((d) => ({
        date: new Date(d.date).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
        weight: d.weight,
      }));
  }, [monthlyData]);

  // ===========================================================================
  // Render
  // ===========================================================================

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/50 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800 print:hidden">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Reports</h1>
            <p className="text-xs text-muted-foreground">Upload data & view health reports</p>
          </div>
          <BarChart3 className="h-5 w-5 text-[#6366f1]" />
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
        {/* ================================================================== */}
        {/* UPLOAD SECTION                                                     */}
        {/* ================================================================== */}
        <Card className="border-0 shadow-lg shadow-pink-100/50 dark:shadow-pink-900/10 print:hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#6366f1]" />
              Import Data
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleFileUpload}
            />
            <Button
              variant="outline"
              className="w-full h-20 border-dashed border-2 border-pink-300 dark:border-pink-800 hover:bg-pink-50 dark:hover:bg-pink-900/20"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="flex flex-col items-center gap-1">
                <FileSpreadsheet className="w-6 h-6 text-[#6366f1]" />
                <span className="text-sm font-medium">
                  {uploadFileName || 'Click to upload .xlsx file'}
                </span>
              </div>
            </Button>

            {/* Upload Preview */}
            {uploadPreview && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Preview:</p>
                <ScrollArea className="max-h-32">
                  <div className="space-y-1">
                    {Object.entries(uploadPreview).map(([name, rows]) => (
                      <div key={name} className="flex items-center justify-between p-2 rounded bg-gray-50 dark:bg-gray-800/50 text-xs">
                        <span className="font-medium">{name}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {rows.length} rows
                        </Badge>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
                <Button
                  className="w-full"
                  style={{ backgroundColor: '#6366f1' }}
                  disabled={isImporting}
                  onClick={handleImport}
                >
                  {isImporting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                      Importing...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 mr-2" />
                      Import Data
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* REPORTS TABS                                                       */}
        {/* ================================================================== */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="print:hidden">
          <TabsList className="w-full grid grid-cols-3">
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
            <TabsTrigger value="custom">Custom</TabsTrigger>
          </TabsList>

          {/* ================================================================ */}
          {/* WEEKLY REPORT                                                    */}
          {/* ================================================================ */}
          <TabsContent value="weekly" className="space-y-4 mt-4">
            <div id="weekly-report-print">
              {/* Bar Chart: Eaten vs Burned */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Calories: Eaten vs Burned</CardTitle>
                </CardHeader>
                <CardContent>
                  {barChartData.some((d) => d.Eaten > 0 || d.Burned > 0) ? (
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={barChartData}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                          <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Bar dataKey="Eaten" fill="#6366f1" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Burned" fill="#f97316" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
                      No data for this week
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Quick Stats */}
              <div className="grid grid-cols-2 gap-2">
                <Card>
                  <CardContent className="p-4 text-center">
                    <Activity className="w-5 h-5 text-[#6366f1] mx-auto mb-1" />
                    <p className="text-2xl font-bold">{weeklySummary.totalSteps.toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">Total Steps</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 text-center">
                    {weeklySummary.weightChange <= 0 ? (
                      <TrendingDown className="w-5 h-5 text-[#6366f1] mx-auto mb-1" />
                    ) : (
                      <TrendingUp className="w-5 h-5 text-orange-500 mx-auto mb-1" />
                    )}
                    <p className="text-2xl font-bold">
                      {weeklySummary.weightChange > 0 ? '+' : ''}{weeklySummary.weightChange} kg
                    </p>
                    <p className="text-xs text-muted-foreground">Weight Change</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 text-center">
                    <Target className="w-5 h-5 text-[#6366f1] mx-auto mb-1" />
                    <p className="text-2xl font-bold">{weeklySummary.goalAchievementPct}%</p>
                    <p className="text-xs text-muted-foreground">Goal Achievement</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 text-center">
                    <Moon className="w-5 h-5 text-indigo-500 mx-auto mb-1" />
                    <p className="text-2xl font-bold">{weeklySummary.avgSleep}h</p>
                    <p className="text-xs text-muted-foreground">Avg Sleep</p>
                  </CardContent>
                </Card>
              </div>

              {/* Best / Worst Day */}
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#6366f1]" />
                      <div>
                        <p className="text-sm font-medium">Best Day</p>
                        <p className="text-xs text-muted-foreground">{weeklySummary.bestDay}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-orange-500" />
                      <div className="text-right">
                        <p className="text-sm font-medium">Worst Day</p>
                        <p className="text-xs text-muted-foreground">{weeklySummary.worstDay}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* AI Summary */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Brain className="h-4 w-4 text-[#6366f1]" />
                    AI Health Summary
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {aiLoading ? (
                    <div className="flex items-center gap-2 py-4">
                      <div className="w-4 h-4 border-2 border-[#6366f1] border-t-transparent rounded-full animate-spin" />
                      <span className="text-sm text-muted-foreground">Generating summary...</span>
                    </div>
                  ) : aiSummary ? (
                    <div className="space-y-3 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                      {aiSummary.split('\n').filter((p) => p.trim()).map((paragraph, i) => (
                        <p key={i}>{paragraph}</p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No summary available</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 print:hidden">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => handleShare(
                  `Weekly Health Report\nAvg Eaten: ${weeklySummary.avgEaten} cal | Avg Burned: ${weeklySummary.avgBurned} cal\nSteps: ${weeklySummary.totalSteps.toLocaleString()} | Weight Change: ${weeklySummary.weightChange}kg\nGoal Achievement: ${weeklySummary.goalAchievementPct}%`
                )}
              >
                <Share2 className="w-4 h-4 mr-2" />
                Share
              </Button>
              <Button variant="outline" className="flex-1" onClick={handlePrintPDF}>
                <Printer className="w-4 h-4 mr-2" />
                Save PDF
              </Button>
            </div>
          </TabsContent>

          {/* ================================================================ */}
          {/* MONTHLY REPORT                                                   */}
          {/* ================================================================ */}
          <TabsContent value="monthly" className="space-y-4 mt-4">
            {/* Monthly Calories Chart */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Monthly Calorie Trends</CardTitle>
              </CardHeader>
              <CardContent>
                {monthlyChartData.length > 0 ? (
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyChartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="Avg Eaten" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Avg Burned" fill="#f97316" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
                    No data for this month
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Weight Trend */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Weight Trend</CardTitle>
              </CardHeader>
              <CardContent>
                {monthlyWeightChart.length > 1 ? (
                  <div className="h-40">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={monthlyWeightChart}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                        <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                        <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px' }} />
                        <Line type="monotone" dataKey="weight" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-40 flex items-center justify-center text-muted-foreground text-sm">
                    Not enough weight data
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Monthly Stats */}
            <div className="grid grid-cols-2 gap-2">
              <Card>
                <CardContent className="p-4 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Avg Calories</p>
                  <p className="text-xl font-bold">{monthlySummary.avgEaten}</p>
                  <p className="text-[10px] text-muted-foreground">eaten / day</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Total Steps</p>
                  <p className="text-xl font-bold">{monthlySummary.totalSteps.toLocaleString()}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Weight Change</p>
                  <p className="text-xl font-bold">{monthlySummary.weightChange > 0 ? '+' : ''}{monthlySummary.weightChange} kg</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Calorie Trend</p>
                  <p className="text-xl font-bold">
                    {monthlySummary.calorieDiff > 0 ? '+' : ''}{monthlySummary.calorieDiff}
                  </p>
                  <p className="text-[10px] text-muted-foreground">vs 1st half</p>
                </CardContent>
              </Card>
            </div>

            {/* Progress to Target */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Target className="h-4 w-4 text-[#6366f1]" />
                  Progress to Target Weight
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>{bodyStats?.currentWeight ?? '--'} kg</span>
                  <span className="font-medium text-[#6366f1]">{monthlySummary.progressToTarget}%</span>
                  <span>{bodyStats?.targetWeight ?? '--'} kg</span>
                </div>
                <Progress value={monthlySummary.progressToTarget} className="h-3" />
              </CardContent>
            </Card>

            {/* Nutrition Consistency */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#6366f1]" />
                  Nutrition Consistency Score
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4">
                  <div className="relative w-20 h-20">
                    <svg width="80" height="80" className="transform -rotate-90">
                      <circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="6" fill="none" className="text-muted/20" />
                      <circle
                        cx="40" cy="40" r="34" stroke="#6366f1" strokeWidth="6" fill="none"
                        strokeDasharray={`${2 * Math.PI * 34}`}
                        strokeDashoffset={2 * Math.PI * 34 * (1 - monthlySummary.consistencyScore / 100)}
                        strokeLinecap="round"
                        style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-lg font-bold">{monthlySummary.consistencyScore}</span>
                    </div>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium">
                      {monthlySummary.consistencyScore >= 80 ? 'Excellent' :
                       monthlySummary.consistencyScore >= 60 ? 'Good' :
                       monthlySummary.consistencyScore >= 40 ? 'Fair' : 'Needs Work'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {monthlySummary.consistencyScore}% of days you met your calorie goal within ±10%
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Share/Print */}
            <div className="flex gap-2 print:hidden">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => handleShare(
                  `Monthly Health Report\nAvg Eaten: ${monthlySummary.avgEaten} cal | Weight Change: ${monthlySummary.weightChange}kg\nConsistency: ${monthlySummary.consistencyScore}% | Progress to Target: ${monthlySummary.progressToTarget}%`
                )}
              >
                <Share2 className="w-4 h-4 mr-2" />
                Share
              </Button>
              <Button variant="outline" className="flex-1" onClick={handlePrintPDF}>
                <Printer className="w-4 h-4 mr-2" />
                Save PDF
              </Button>
            </div>
          </TabsContent>

          {/* ================================================================ */}
          {/* CUSTOM REPORT                                                    */}
          {/* ================================================================ */}
          <TabsContent value="custom" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#6366f1]" />
                  Custom Date Range
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">From</Label>
                    <Input type="date" value={customDateFrom} onChange={(e) => setCustomDateFrom(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">To</Label>
                    <Input type="date" value={customDateTo} onChange={(e) => setCustomDateTo(e.target.value)} />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Metric Selection */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Select Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-2">
                  {METRIC_OPTIONS.map((metric) => {
                    const Icon = metric.icon;
                    const isSelected = selectedMetrics.has(metric.id);
                    return (
                      <label
                        key={metric.id}
                        className={`flex items-center gap-2 p-2.5 rounded-lg cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-pink-50 dark:bg-pink-900/20 border border-pink-200 dark:border-pink-800'
                            : 'bg-gray-50 dark:bg-gray-800/50 border border-transparent'
                        }`}
                      >
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleMetric(metric.id)}
                        />
                        <Icon className={`w-4 h-4 ${isSelected ? 'text-[#6366f1]' : 'text-muted-foreground'}`} />
                        <span className="text-xs font-medium">{metric.label}</span>
                      </label>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Generate Button */}
            <Button
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              disabled={!customDateFrom || !customDateTo || selectedMetrics.size === 0}
              onClick={() => {
                if (customReportData.length > 0) {
                  toast.success(`Generated report with ${customReportData.length} days of data`);
                } else {
                  toast.error('No data found for the selected range');
                }
              }}
            >
              <FileDown className="w-4 h-4 mr-2" />
              Generate Report
            </Button>

            {/* Custom Report Preview */}
            {customReportData.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">Report Preview</CardTitle>
                    <Badge variant="secondary" className="text-xs">
                      {customReportData.length} days
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="max-h-64">
                    <div className="space-y-1">
                      {customReportData.map((row, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between p-2 rounded bg-gray-50 dark:bg-gray-800/50 text-xs"
                        >
                          <span className="font-medium">{String(row.Date)}</span>
                          <div className="flex gap-3 text-muted-foreground">
                            {selectedMetrics.has('calories') && (
                              <span>🔥 {String(row['Calories Eaten'] ?? 0)}</span>
                            )}
                            {selectedMetrics.has('steps') && (
                              <span>👟 {String(row['Steps'] ?? 0)}</span>
                            )}
                            {selectedMetrics.has('weight') && !!row['Weight (kg)'] && (
                              <span>⚖️ {String(row['Weight (kg)'])}</span>
                            )}
                            {selectedMetrics.has('water') && (
                              <span>💧 {String(row['Water (ml)'] ?? 0)}ml</span>
                            )}
                            {selectedMetrics.has('sleep') && !!row['Sleep (hrs)'] && (
                              <span>😴 {String(row['Sleep (hrs)'])}h</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>

                  {/* Export Custom Report */}
                  <Separator className="my-3" />
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        const wb = XLSX.utils.book_new();
                        const ws = XLSX.utils.json_to_sheet(customReportData);
                        XLSX.utils.book_append_sheet(wb, ws, 'Custom Report');
                        XLSX.writeFile(wb, `healthtracker_custom_${customDateFrom}_${customDateTo}.xlsx`);
                        toast.success('Custom report exported!');
                      }}
                    >
                      <FileSpreadsheet className="w-4 h-4 mr-2" />
                      Export XLSX
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        const text = customReportData.map((r) => Object.entries(r).map(([k, v]) => `${k}: ${v}`).join(' | ')).join('\n');
                        handleShare(text);
                      }}
                    >
                      <Share2 className="w-4 h-4 mr-2" />
                      Share
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
