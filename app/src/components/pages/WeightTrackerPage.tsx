'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useAppStore } from '@/stores/app-store';
import {
  calculateBMI,
  getBMICategory,
  getBMIColor,
  getIdealWeightRange,
  calculateWeightProgress,
  calculateBodyFatMale,
  calculateBodyFatFemale,
} from '@/lib/health-calculations';
import type { WeightLog, BodyMeasurements } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Area,
  ComposedChart,
} from 'recharts';
import {
  ArrowLeft,
  Scale,
  TrendingDown,
  TrendingUp,
  Target,
  Ruler,
  Trash2,
  Plus,
  Download,
  ChevronDown,
  ChevronUp,
  Calendar,
  Edit3,
  Check,
  X,
  Bell,
  BellOff,
  Pencil,
  Clock,
  Award,
  BarChart3,
} from 'lucide-react';
import * as XLSX from 'xlsx';

type TimeRange = '7d' | '30d' | '90d' | 'all';

// Custom tooltip component — declared outside the render function
function WeightChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number; dataKey: string; payload: { fullDate: string; change: number } }>; label?: string }) {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0]?.payload;
  return (
    <div className="bg-popover border rounded-lg shadow-lg p-3 text-sm">
      <p className="font-semibold text-xs text-muted-foreground mb-1">{data?.fullDate ?? label}</p>
      {payload.map((entry, idx) => (
        <p key={idx} className="text-xs">
          <span
            className="inline-block w-2 h-2 rounded-full mr-1.5"
            style={{
              backgroundColor:
                entry.dataKey === 'weight'
                  ? '#6366f1'
                  : entry.dataKey === 'avg'
                    ? '#8b5cf6'
                    : '#f59e0b',
            }}
          />
          {entry.dataKey === 'weight' && `${entry.value} kg`}
          {entry.dataKey === 'avg' && `${entry.value} kg (7-day avg)`}
        </p>
      ))}
      {data?.change !== 0 && data?.change !== undefined && (
        <p
          className={`text-xs mt-1 font-medium ${data.change < 0 ? 'text-pink-600' : 'text-red-500'}`}
        >
          {data.change > 0 ? '+' : ''}
          {data.change} kg from previous
        </p>
      )}
    </div>
  );
}

export default function WeightTrackerPage() {
  const {
    weightLogs,
    bodyMeasurements,
    bodyStats,
    dailyGoals,
    currentUser,
    addWeightLog,
    removeWeightLog,
    addBodyMeasurements,
    removeBodyMeasurements,
    goBack,
  } = useAppStore();

  const [weightInput, setWeightInput] = useState('');
  const [bodyFatInput, setBodyFatInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [showMeasurements, setShowMeasurements] = useState(false);
  const [showMeasurementHistory, setShowMeasurementHistory] = useState(false);
  const [measurements, setMeasurements] = useState({
    waist: '',
    hip: '',
    chest: '',
    arms: '',
    thighs: '',
    neck: '',
  });
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteText, setEditNoteText] = useState('');
  const [weightReminderEnabled, setWeightReminderEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('healthtracker_weightReminder') === 'true';
  });

  // Helper to get weight value (prefer weightKg for consistency)
  const getW = useCallback((log: WeightLog) => log.weightKg ?? log.weight, []);

  // Current weight from latest log or body stats
  const currentWeight = useMemo(() => {
    if (weightLogs.length > 0) {
      const sorted = [...weightLogs].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      return getW(sorted[0]);
    }
    return bodyStats?.currentWeight ?? 0;
  }, [weightLogs, bodyStats, getW]);

  const targetWeight = bodyStats?.targetWeight ?? 0;
  const targetDateSetting = bodyStats?.targetDate ?? '';
  const startWeight = bodyStats?.currentWeight ?? currentWeight;
  const heightCm = bodyStats?.height ?? 170;
  const gender = currentUser?.gender ?? 'Male';

  // BMI calculations
  const bmi = useMemo(
    () => calculateBMI(currentWeight, heightCm),
    [currentWeight, heightCm]
  );
  const bmiCategory = getBMICategory(bmi);
  const bmiColor = getBMIColor(bmi);
  const idealRange = useMemo(() => getIdealWeightRange(heightCm), [heightCm]);

  // Weight progress toward target
  const weightProgress = useMemo(
    () => calculateWeightProgress(currentWeight, startWeight, targetWeight),
    [currentWeight, startWeight, targetWeight]
  );

  // Weight change this week
  const weeklyChange = useMemo(() => {
    if (weightLogs.length < 2) return null;
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const weekAgoStr = weekAgo.toISOString().split('T')[0];

    const sorted = [...weightLogs].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    const currentW = getW(sorted[0]);
    const pastLog = sorted.find((l) => l.date <= weekAgoStr);
    if (!pastLog) {
      // Use the oldest log if it's within the week
      const oldest = sorted[sorted.length - 1];
      return currentW - getW(oldest);
    }
    return currentW - getW(pastLog);
  }, [weightLogs, getW]);

  // Weight change this month
  const monthlyChange = useMemo(() => {
    if (weightLogs.length < 2) return null;
    const now = new Date();
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const monthAgoStr = monthAgo.toISOString().split('T')[0];

    const sorted = [...weightLogs].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    const currentW = getW(sorted[0]);
    const pastLog = sorted.find((l) => l.date <= monthAgoStr);
    if (!pastLog) {
      const oldest = sorted[sorted.length - 1];
      return currentW - getW(oldest);
    }
    return currentW - getW(pastLog);
  }, [weightLogs, getW]);

  // Estimated time to reach goal
  const goalEstimate = useMemo(() => {
    if (weightLogs.length < 2 || targetWeight === 0) return null;
    const sorted = [...weightLogs].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const firstDate = new Date(first.date);
    const lastDate = new Date(last.date);
    const daysDiff = Math.max(1, (lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24));
    const weightDiff = getW(last) - getW(first);
    const dailyRate = weightDiff / daysDiff;

    if (dailyRate === 0) return { days: Infinity, date: null, rate: 0 };

    const remainingKg = targetWeight - currentWeight;
    const daysToGoal = Math.abs(remainingKg / dailyRate);

    if (daysToGoal > 3650) return { days: daysToGoal, date: null, rate: dailyRate };

    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + Math.round(daysToGoal));

    return { days: Math.round(daysToGoal), date: targetDate, rate: dailyRate };
  }, [weightLogs, targetWeight, currentWeight, getW]);

  // Filter weight logs based on time range
  const filteredLogs = useMemo(() => {
    const sorted = [...weightLogs].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    if (timeRange === 'all') return sorted;

    const now = new Date();
    const daysMap: Record<TimeRange, number> = { '7d': 7, '30d': 30, '90d': 90, 'all': 0 };
    const cutoff = new Date(now.getTime() - daysMap[timeRange] * 24 * 60 * 60 * 1000);
    return sorted.filter((log) => new Date(log.date) >= cutoff);
  }, [weightLogs, timeRange]);

  // Chart data with moving average and BMI zones
  const chartData = useMemo(() => {
    const data = filteredLogs.map((log, idx) => {
      const logWeight = getW(log);
      const prevWeight = idx > 0 ? getW(filteredLogs[idx - 1]) : 0;
      const change = idx > 0 ? logWeight - prevWeight : 0;
      return {
        date: log.date,
        weight: logWeight,
        bodyFat: log.bodyFat ?? null,
        change: Math.round(change * 100) / 100,
        label: new Date(log.date).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        fullDate: new Date(log.date).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        }),
      };
    });

    // Calculate 7-day moving average
    if (data.length > 0) {
      return data.map((item, idx) => {
        const start = Math.max(0, idx - 6);
        const window = data.slice(start, idx + 1);
        const avg = window.reduce((s, d) => s + d.weight, 0) / window.length;
        return { ...item, avg: Math.round(avg * 10) / 10 };
      });
    }
    return data;
  }, [filteredLogs, getW]);

  // BMI zone references for chart background
  const bmiZones = useMemo(() => {
    const heightM = heightCm / 100;
    return {
      underweightMax: 18.5 * heightM * heightM,
      normalMax: 25 * heightM * heightM,
      overweightMax: 30 * heightM * heightM,
    };
  }, [heightCm]);

  // Weight trend direction
  const weightTrend = useMemo(() => {
    if (weightLogs.length < 2) return 'neutral';
    const sorted = [...weightLogs].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    if (getW(sorted[0]) < getW(sorted[1])) return 'down';
    if (getW(sorted[0]) > getW(sorted[1])) return 'up';
    return 'neutral';
  }, [weightLogs, getW]);

  // Sorted logs for display (newest first)
  const displayLogs = useMemo(() => {
    const sorted = [...weightLogs].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    return sorted.map((log, idx) => {
      // Calculate change from previous log
      const sortedAsc = [...weightLogs].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
      const logIdx = sortedAsc.findIndex((l) => l.id === log.id);
      const prevWeight = logIdx > 0 ? getW(sortedAsc[logIdx - 1]) : null;
      const change = prevWeight !== null ? Math.round((getW(log) - prevWeight) * 100) / 100 : null;
      return { ...log, change };
    });
  }, [weightLogs, getW]);

  // Sorted body measurements (newest first)
  const displayMeasurements = useMemo(
    () =>
      [...bodyMeasurements].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      ),
    [bodyMeasurements]
  );

  // Calculate body fat from latest measurements
  const calculatedBodyFat = useMemo(() => {
    if (displayMeasurements.length === 0) return null;
    const latest = displayMeasurements[0];
    if (!latest.waist || !latest.neck) return null;

    if (gender === 'Female') {
      if (!latest.hip) return null;
      const bf = calculateBodyFatFemale(latest.waist, latest.hip, latest.neck, heightCm);
      return Math.round(bf * 10) / 10;
    }
    const bf = calculateBodyFatMale(latest.waist, latest.neck, heightCm);
    return Math.round(bf * 10) / 10;
  }, [displayMeasurements, gender, heightCm]);

  // Handle weight log submission
  const handleLogWeight = useCallback(() => {
    const w = parseFloat(weightInput);
    if (!w || w <= 0) return;

    const log: WeightLog = {
      id: crypto.randomUUID(),
      date: new Date().toISOString().split('T')[0],
      weight: w,
      weightKg: w,
      bodyFat: bodyFatInput ? parseFloat(bodyFatInput) : undefined,
      notes: notesInput || undefined,
    };
    addWeightLog(log);
    setWeightInput('');
    setBodyFatInput('');
    setNotesInput('');
  }, [weightInput, bodyFatInput, notesInput, addWeightLog]);

  // Handle body measurements save
  const handleSaveMeasurements = useCallback(() => {
    const m: BodyMeasurements = {
      id: crypto.randomUUID(),
      date: new Date().toISOString().split('T')[0],
      waist: measurements.waist ? parseFloat(measurements.waist) : undefined,
      hip: measurements.hip ? parseFloat(measurements.hip) : undefined,
      chest: measurements.chest ? parseFloat(measurements.chest) : undefined,
      arms: measurements.arms ? parseFloat(measurements.arms) : undefined,
      thighs: measurements.thighs ? parseFloat(measurements.thighs) : undefined,
      neck: measurements.neck ? parseFloat(measurements.neck) : undefined,
    };
    addBodyMeasurements(m);
    setMeasurements({ waist: '', hip: '', chest: '', arms: '', thighs: '', neck: '' });
  }, [measurements, addBodyMeasurements]);

  // Handle note editing
  const handleSaveNote = useCallback(
    (logId: string) => {
      const log = weightLogs.find((l) => l.id === logId);
      if (!log) return;
      removeWeightLog(logId);
      addWeightLog({ ...log, notes: editNoteText || undefined });
      setEditingNoteId(null);
      setEditNoteText('');
    },
    [weightLogs, removeWeightLog, addWeightLog, editNoteText]
  );

  // Handle export to Excel
  const handleExportExcel = useCallback(() => {
    const sorted = [...weightLogs].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    // Summary row
    const summaryData = [
      ['Weight Log Summary'],
      [''],
      ['Current Weight (kg)', currentWeight],
      ['Target Weight (kg)', targetWeight],
      ['BMI', bmi.toFixed(1)],
      ['BMI Category', bmiCategory],
      ['Ideal Weight Range (kg)', `${idealRange.min} – ${idealRange.max}`],
      ['Weekly Change (kg)', weeklyChange !== null ? weeklyChange.toFixed(2) : 'N/A'],
      ['Monthly Change (kg)', monthlyChange !== null ? monthlyChange.toFixed(2) : 'N/A'],
      ['Total Entries', weightLogs.length],
      [''],
    ];

    // Weight log data
    const logHeaders = ['Date', 'Weight (kg)', 'BMI', 'Body Fat %', 'Notes', 'Change (kg)'];
    const logData = sorted.map((log, idx) => {
      const logWeight = getW(log);
      const logBmi = calculateBMI(logWeight, heightCm);
      const prevWeight = idx > 0 ? getW(sorted[idx - 1]) : null;
      const change = prevWeight !== null ? Math.round((logWeight - prevWeight) * 100) / 100 : null;
      return [
        log.date,
        logWeight,
        Math.round(logBmi * 10) / 10,
        log.bodyFat ?? '',
        log.notes ?? '',
        change ?? '',
      ];
    });

    // Body measurements data
    const mHeaders = ['', '', '', '', '', ''];
    const mTitle = ['Body Measurements'];
    const mSubHeaders = ['Date', 'Waist (cm)', 'Hip (cm)', 'Chest (cm)', 'Arms (cm)', 'Thighs (cm)', 'Neck (cm)', 'Body Fat %'];
    const mData = bodyMeasurements
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .map((m) => {
        let bf: string | number = '';
        if (m.waist && m.neck) {
          if (gender === 'Female' && m.hip) {
            bf = Math.round(calculateBodyFatFemale(m.waist, m.hip, m.neck, heightCm) * 10) / 10;
          } else if (gender !== 'Female') {
            bf = Math.round(calculateBodyFatMale(m.waist, m.neck, heightCm) * 10) / 10;
          }
        }
        return [m.date, m.waist ?? '', m.hip ?? '', m.chest ?? '', m.arms ?? '', m.thighs ?? '', m.neck ?? '', bf];
      });

    const wsData = [
      ...summaryData,
      logHeaders,
      ...logData,
      mHeaders,
      mTitle,
      mSubHeaders,
      ...mData,
    ];

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Set column widths
    ws['!cols'] = [
      { wch: 16 },
      { wch: 14 },
      { wch: 10 },
      { wch: 12 },
      { wch: 30 },
      { wch: 12 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Weight Log');

    const today = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `WeightLog_${today}.xlsx`);
  }, [weightLogs, bodyMeasurements, currentWeight, targetWeight, bmi, bmiCategory, idealRange, weeklyChange, monthlyChange, heightCm, gender, getW]);

  // Handle weight reminder toggle
  const handleToggleReminder = useCallback((enabled: boolean) => {
    setWeightReminderEnabled(enabled);
    localStorage.setItem('healthtracker_weightReminder', String(enabled));
  }, []);

  // BMI gauge arc calculation
  const bmiGaugeAngle = useMemo(() => {
    const clamped = Math.max(10, Math.min(45, bmi));
    return ((clamped - 10) / 35) * 180;
  }, [bmi]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center gap-3 p-4">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Weight Tracker</h1>
          <Scale className="h-5 w-5 ml-auto text-muted-foreground" />
        </div>
      </div>

      <div className="p-4 space-y-4 pb-24 max-w-lg mx-auto">
        {/* ─── Weight Statistics Card ─── */}
        <Card>
          <CardContent className="p-6">
            <div className="text-center">
              <p className="text-sm text-muted-foreground mb-1">Current Weight</p>
              <div className="flex items-baseline justify-center gap-2">
                <span className="text-5xl font-bold">{currentWeight}</span>
                <span className="text-lg text-muted-foreground">kg</span>
                {weightTrend === 'down' && (
                  <TrendingDown className="h-6 w-6 text-pink-500" />
                )}
                {weightTrend === 'up' && (
                  <TrendingUp className="h-6 w-6 text-red-500" />
                )}
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-3 gap-3 mt-4">
              {/* Weekly Change */}
              <div className="text-center p-2 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground mb-0.5">This Week</p>
                {weeklyChange !== null ? (
                  <div className="flex items-center justify-center gap-1">
                    {weeklyChange < 0 ? (
                      <TrendingDown className="h-3.5 w-3.5 text-pink-500" />
                    ) : weeklyChange > 0 ? (
                      <TrendingUp className="h-3.5 w-3.5 text-red-500" />
                    ) : null}
                    <span
                      className={`text-sm font-bold ${
                        weeklyChange < 0
                          ? 'text-pink-600'
                          : weeklyChange > 0
                            ? 'text-red-500'
                            : ''
                      }`}
                    >
                      {weeklyChange > 0 ? '+' : ''}
                      {weeklyChange.toFixed(1)}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>

              {/* Monthly Change */}
              <div className="text-center p-2 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground mb-0.5">This Month</p>
                {monthlyChange !== null ? (
                  <div className="flex items-center justify-center gap-1">
                    {monthlyChange < 0 ? (
                      <TrendingDown className="h-3.5 w-3.5 text-pink-500" />
                    ) : monthlyChange > 0 ? (
                      <TrendingUp className="h-3.5 w-3.5 text-red-500" />
                    ) : null}
                    <span
                      className={`text-sm font-bold ${
                        monthlyChange < 0
                          ? 'text-pink-600'
                          : monthlyChange > 0
                            ? 'text-red-500'
                            : ''
                      }`}
                    >
                      {monthlyChange > 0 ? '+' : ''}
                      {monthlyChange.toFixed(1)}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>

              {/* BMI with Badge */}
              <div className="text-center p-2 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground mb-0.5">BMI</p>
                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-sm font-bold" style={{ color: bmiColor }}>
                    {bmi.toFixed(1)}
                  </span>
                  <Badge
                    variant="outline"
                    className="text-[10px] px-1.5 py-0 h-4"
                    style={{ borderColor: bmiColor, color: bmiColor }}
                  >
                    {bmiCategory}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Target & Goal ETA */}
            <div className="mt-4 flex items-center justify-between text-sm">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Target className="h-4 w-4" />
                <span>
                  Target: {targetWeight} kg
                  {targetDateSetting && (
                    <span className="text-xs">
                      {' '}
                      by{' '}
                      {new Date(`${targetDateSetting}T00:00:00`).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                </span>
              </div>
              {goalEstimate && goalEstimate.days < 3650 && goalEstimate.date && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  <span className="text-xs">
                    ~{goalEstimate.days} days ({goalEstimate.date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })})
                  </span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ─── Weight Goal Progress ─── */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Award className="h-4 w-4" />
              Goal Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {/* Visual progress bar with labels */}
              <div>
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>Start: {startWeight} kg</span>
                  <span>Target: {targetWeight} kg</span>
                </div>
                <div className="relative h-6 bg-muted rounded-full overflow-hidden">
                  {/* Filled progress */}
                  <div
                    className="absolute left-0 top-0 h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${Math.min(100, Math.max(0, weightProgress))}%`,
                      background: 'linear-gradient(90deg, #6366f1, #7c3aed)',
                    }}
                  />
                  {/* Current weight marker */}
                  <div
                    className="absolute top-0 h-full w-0.5 bg-foreground transition-all duration-700"
                    style={{
                      left: `${Math.min(99, Math.max(1, weightProgress))}%`,
                    }}
                  />
                  {/* Current weight label */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-xs font-bold text-foreground drop-shadow-sm">
                      {currentWeight} kg
                    </span>
                  </div>
                </div>
              </div>

              {/* Stats row */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-lg font-bold" style={{ color: '#6366f1' }}>
                    {Math.round(weightProgress)}%
                  </p>
                  <p className="text-xs text-muted-foreground">Progress</p>
                </div>
                <div>
                  <p className="text-lg font-bold">
                    {targetWeight < startWeight
                      ? (startWeight - currentWeight).toFixed(1)
                      : (currentWeight - startWeight).toFixed(1)}
                  </p>
                  <p className="text-xs text-muted-foreground">kg changed</p>
                </div>
                <div>
                  <p className="text-lg font-bold">
                    {Math.abs(targetWeight - currentWeight).toFixed(1)}
                  </p>
                  <p className="text-xs text-muted-foreground">kg to go</p>
                </div>
              </div>

              {/* Ideal Weight Range */}
              <div className="p-3 bg-muted/50 rounded-lg text-center">
                <p className="text-xs text-muted-foreground mb-0.5">Ideal Weight Range</p>
                <p className="text-sm font-semibold">
                  {idealRange.min} – {idealRange.max} kg
                </p>
                <p className="text-xs text-muted-foreground">(BMI 18.5 – 24.9)</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ─── Better Weight Chart ─── */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Weight Trend
              </CardTitle>
              <div className="flex gap-1">
                {(['7d', '30d', '90d', 'all'] as TimeRange[]).map((range) => (
                  <Button
                    key={range}
                    variant={timeRange === range ? 'default' : 'ghost'}
                    size="sm"
                    className="h-7 text-xs px-2"
                    onClick={() => setTimeRange(range)}
                  >
                    {range === 'all' ? 'All' : range}
                  </Button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData}>
                    <defs>
                      <linearGradient id="bmiUnderweight" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#f59e0b" stopOpacity={0.08} />
                        <stop offset="1" stopColor="#f59e0b" stopOpacity={0.03} />
                      </linearGradient>
                      <linearGradient id="bmiNormal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#6366f1" stopOpacity={0.08} />
                        <stop offset="1" stopColor="#6366f1" stopOpacity={0.03} />
                      </linearGradient>
                      <linearGradient id="bmiOverweight" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#f97316" stopOpacity={0.08} />
                        <stop offset="1" stopColor="#f97316" stopOpacity={0.03} />
                      </linearGradient>
                      <linearGradient id="bmiObese" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#ef4444" stopOpacity={0.08} />
                        <stop offset="1" stopColor="#ef4444" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />

                    {/* BMI zone background areas */}
                    <Area
                      type="monotone"
                      dataKey={() => bmiZones.underweightMax}
                      fill="url(#bmiUnderweight)"
                      stroke="none"
                      dot={false}
                      isAnimationActive={false}
                    />

                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      domain={[
                        (dataMin: number) => Math.floor(dataMin - 3),
                        (dataMax: number) => Math.ceil(dataMax + 3),
                      ]}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip content={<WeightChartTooltip />} />

                    {/* BMI zone reference lines */}
                    <ReferenceLine
                      y={bmiZones.underweightMax}
                      stroke="#f59e0b"
                      strokeDasharray="2 4"
                      strokeOpacity={0.4}
                      strokeWidth={1}
                    />
                    <ReferenceLine
                      y={bmiZones.normalMax}
                      stroke="#6366f1"
                      strokeDasharray="2 4"
                      strokeOpacity={0.4}
                      strokeWidth={1}
                    />
                    <ReferenceLine
                      y={bmiZones.overweightMax}
                      stroke="#f97316"
                      strokeDasharray="2 4"
                      strokeOpacity={0.4}
                      strokeWidth={1}
                    />

                    {/* Target weight line */}
                    {targetWeight > 0 && (
                      <ReferenceLine
                        y={targetWeight}
                        stroke="#f59e0b"
                        strokeDasharray="6 4"
                        strokeWidth={2}
                        label={{
                          value: `Target ${targetWeight}kg`,
                          fontSize: 10,
                          fill: '#f59e0b',
                          position: 'right',
                        }}
                      />
                    )}

                    {/* Weight line */}
                    <Line
                      type="monotone"
                      dataKey="weight"
                      stroke="#6366f1"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#6366f1', strokeWidth: 2, stroke: '#fff' }}
                      activeDot={{ r: 6, strokeWidth: 2, stroke: '#fff' }}
                    />

                    {/* Trend line (moving average) */}
                    <Line
                      type="monotone"
                      dataKey="avg"
                      stroke="#8b5cf6"
                      strokeWidth={2}
                      strokeDasharray="6 3"
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">
                Log your weight to see the trend
              </div>
            )}
            {chartData.length > 1 && (
              <div className="flex gap-4 mt-2 text-xs text-muted-foreground justify-center flex-wrap">
                <span className="flex items-center gap-1">
                  <span className="w-4 h-0.5 bg-pink-500 inline-block" />
                  Weight
                </span>
                <span className="flex items-center gap-1">
                  <span
                    className="w-4 h-0 inline-block"
                    style={{ borderTop: '2px dashed #8b5cf6' }}
                  />
                  7-day Avg
                </span>
                <span className="flex items-center gap-1">
                  <span
                    className="w-4 h-0 inline-block"
                    style={{ borderTop: '2px dashed #f59e0b' }}
                  />
                  Target
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block opacity-40" />
                  BMI Zones
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ─── BMI Gauge ─── */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">BMI Gauge</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center pb-6">
            <div className="relative w-48 h-24 overflow-hidden">
              <svg viewBox="0 0 200 100" className="w-full h-full">
                {/* Colored segments */}
                <path
                  d="M 10 95 A 85 85 0 0 1 58.3 30.8"
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                <path
                  d="M 58.3 30.8 A 85 85 0 0 1 96.4 12.5"
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                <path
                  d="M 96.4 12.5 A 85 85 0 0 1 133.5 22.8"
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                <path
                  d="M 133.5 22.8 A 85 85 0 0 1 190 95"
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                {/* Needle */}
                {(() => {
                  const clampedBmi = Math.max(10, Math.min(45, bmi));
                  const angle = ((clampedBmi - 10) / 35) * Math.PI;
                  const needleLen = 65;
                  const x = 100 - needleLen * Math.cos(angle);
                  const y = 95 - needleLen * Math.sin(angle);
                  return (
                    <line
                      x1="100"
                      y1="95"
                      x2={x}
                      y2={y}
                      stroke={bmiColor}
                      strokeWidth="3"
                      strokeLinecap="round"
                      style={{ transition: 'all 0.8s ease-in-out' }}
                    />
                  );
                })()}
                <circle cx="100" cy="95" r="5" fill={bmiColor} />
              </svg>
            </div>
            <div className="text-center mt-2">
              <span className="text-3xl font-bold" style={{ color: bmiColor }}>
                {bmi.toFixed(1)}
              </span>
              <p className="text-sm font-medium" style={{ color: bmiColor }}>
                {bmiCategory}
              </p>
            </div>
            <div className="flex gap-3 mt-3 text-xs flex-wrap justify-center">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                Underweight
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block" />
                Normal
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
                Overweight
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                Obese
              </span>
            </div>
          </CardContent>
        </Card>

        {/* ─── Quick Add Weight Log ─── */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Log Weight
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="weight-input" className="text-sm">Weight (kg)</Label>
                <Input
                  id="weight-input"
                  type="number"
                  step="0.1"
                  placeholder="e.g. 72.5"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogWeight()}
                />
              </div>
              <div>
                <Label htmlFor="bodyfat-input" className="text-sm">Body Fat %</Label>
                <Input
                  id="bodyfat-input"
                  type="number"
                  step="0.1"
                  placeholder="e.g. 18.5"
                  value={bodyFatInput}
                  onChange={(e) => setBodyFatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogWeight()}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="notes-input" className="text-sm">Notes</Label>
              <Input
                id="notes-input"
                placeholder="Optional notes..."
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLogWeight()}
              />
            </div>
            <Button
              onClick={handleLogWeight}
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              disabled={!weightInput || parseFloat(weightInput) <= 0}
            >
              <Scale className="h-4 w-4 mr-2" />
              Log Weight
            </Button>
          </CardContent>
        </Card>

        {/* ─── Export to Excel Button ─── */}
        <Button
          onClick={handleExportExcel}
          disabled={weightLogs.length === 0}
          className="w-full h-14 text-base font-bold rounded-xl shadow-lg"
          style={{
            background: weightLogs.length > 0
              ? 'linear-gradient(135deg, #6366f1 0%, #7c3aed 50%, #4338ca 100%)'
              : undefined,
            color: 'white',
          }}
        >
          <Download className="h-5 w-5 mr-2" />
          Export Weight Data to Excel
        </Button>
        {weightLogs.length > 0 && (
          <p className="text-center text-xs text-muted-foreground -mt-2">
            Downloads as WeightLog_{new Date().toISOString().split('T')[0]}.xlsx
          </p>
        )}

        {/* ─── Daily Weight Log List ─── */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Weight History</CardTitle>
              {weightLogs.length > 0 && (
                <Badge variant="secondary" className="text-xs">
                  {weightLogs.length} entries
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {displayLogs.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-4">
                No weight logs yet. Start tracking above!
              </p>
            ) : (
              <ScrollArea className="max-h-96">
                <div className="space-y-2">
                  {displayLogs.map((log) => {
                    const logWeight = getW(log);
                    const logBmi = calculateBMI(logWeight, heightCm);
                    const isEditing = editingNoteId === log.id;
                    return (
                      <div
                        key={log.id}
                        className="flex items-start justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted/70 transition-colors group"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm">
                              {logWeight} kg
                            </span>
                            {log.change !== null && log.change !== 0 && (
                              <span
                                className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                  log.change < 0
                                    ? 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400'
                                    : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                }`}
                              >
                                {log.change > 0 ? '↑' : '↓'} {Math.abs(log.change)} kg
                              </span>
                            )}
                            {log.bodyFat && (
                              <span className="text-xs text-muted-foreground">
                                BF: {log.bodyFat}%
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {new Date(log.date).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                            <span
                              className="font-medium"
                              style={{ color: getBMIColor(logBmi) }}
                            >
                              BMI: {logBmi.toFixed(1)}
                            </span>
                          </div>

                          {/* Notes with edit functionality */}
                          {isEditing ? (
                            <div className="flex items-center gap-1 mt-1.5">
                              <Input
                                value={editNoteText}
                                onChange={(e) => setEditNoteText(e.target.value)}
                                className="h-7 text-xs"
                                placeholder="Add a note..."
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveNote(log.id);
                                  if (e.key === 'Escape') setEditingNoteId(null);
                                }}
                                autoFocus
                              />
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-pink-600"
                                onClick={() => handleSaveNote(log.id)}
                                aria-label="Save note"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-muted-foreground"
                                onClick={() => setEditingNoteId(null)}
                                aria-label="Cancel edit"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 mt-0.5">
                              {log.notes ? (
                                <>
                                  <p className="text-xs text-muted-foreground truncate flex-1">
                                    {log.notes}
                                  </p>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground"
                                    onClick={() => {
                                      setEditingNoteId(log.id);
                                      setEditNoteText(log.notes ?? '');
                                    }}
                                    aria-label="Edit note"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity px-1"
                                  onClick={() => {
                                    setEditingNoteId(log.id);
                                    setEditNoteText('');
                                  }}
                                >
                                  <Edit3 className="h-3 w-3 mr-1" />
                                  Add note
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive shrink-0"
                          onClick={() => removeWeightLog(log.id)}
                          aria-label="Delete weight log"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        {/* ─── Body Measurements Section ─── */}
        <Collapsible open={showMeasurements} onOpenChange={setShowMeasurements}>
          <Card>
            <CollapsibleTrigger asChild>
              <CardHeader className="pb-2 cursor-pointer hover:bg-muted/30 transition-colors rounded-t-lg">
                <CardTitle className="text-base flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Ruler className="h-4 w-4" />
                    Body Measurements
                  </span>
                  <div className="flex items-center gap-2">
                    {calculatedBodyFat !== null && (
                      <Badge variant="outline" className="text-xs">
                        BF: {calculatedBodyFat}%
                      </Badge>
                    )}
                    {showMeasurements ? (
                      <ChevronUp className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                </CardTitle>
              </CardHeader>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <CardContent className="space-y-4">
                {/* Input fields */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Waist (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="Waist"
                      value={measurements.waist}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, waist: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Hip (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="Hip"
                      value={measurements.hip}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, hip: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Chest (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="Chest"
                      value={measurements.chest}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, chest: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Arms (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="Arms"
                      value={measurements.arms}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, arms: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Thighs (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="Thighs"
                      value={measurements.thighs}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, thighs: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Neck (cm)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="Neck"
                      value={measurements.neck}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, neck: e.target.value })
                      }
                    />
                  </div>
                </div>

                <Button
                  onClick={handleSaveMeasurements}
                  variant="outline"
                  className="w-full"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Save Measurements
                </Button>

                {/* Body Fat Calculator Result */}
                {calculatedBodyFat !== null && (
                  <div className="p-3 rounded-lg bg-muted/50 border">
                    <p className="text-xs text-muted-foreground mb-1">
                      Estimated Body Fat (US Navy Method)
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold">{calculatedBodyFat}%</span>
                      <Badge
                        variant="outline"
                        className={
                          calculatedBodyFat < (gender === 'Female' ? 21 : 15)
                            ? 'border-amber-500 text-amber-600'
                            : calculatedBodyFat < (gender === 'Female' ? 25 : 20)
                              ? 'border-pink-500 text-pink-600'
                              : calculatedBodyFat < (gender === 'Female' ? 32 : 25)
                                ? 'border-orange-500 text-orange-600'
                                : 'border-red-500 text-red-600'
                        }
                      >
                        {calculatedBodyFat < (gender === 'Female' ? 21 : 15)
                          ? 'Essential Fat'
                          : calculatedBodyFat < (gender === 'Female' ? 25 : 20)
                            ? 'Athletic'
                            : calculatedBodyFat < (gender === 'Female' ? 32 : 25)
                              ? 'Fitness'
                              : 'Above Average'}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Based on waist, {gender === 'Female' ? 'hip, ' : ''}neck & height
                    </p>
                  </div>
                )}

                {/* Measurement History */}
                {displayMeasurements.length > 0 && (
                  <div>
                    <Collapsible
                      open={showMeasurementHistory}
                      onOpenChange={setShowMeasurementHistory}
                    >
                      <CollapsibleTrigger asChild>
                        <Button variant="ghost" size="sm" className="w-full text-xs">
                          {showMeasurementHistory ? (
                            <ChevronUp className="h-3.5 w-3.5 mr-1" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 mr-1" />
                          )}
                          Measurement History ({displayMeasurements.length})
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <ScrollArea className="max-h-64">
                          <div className="space-y-2 mt-2">
                            {displayMeasurements.map((m, idx) => {
                              const prev = displayMeasurements[idx + 1];
                              return (
                                <div
                                  key={m.id}
                                  className="p-2.5 rounded-lg bg-muted/50 text-xs group"
                                >
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="font-medium text-muted-foreground">
                                      {new Date(m.date).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        year: 'numeric',
                                      })}
                                    </span>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                                      onClick={() => removeBodyMeasurements(m.id)}
                                      aria-label="Delete measurement"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                  <div className="grid grid-cols-3 gap-x-3 gap-y-0.5">
                                    {m.waist && (
                                      <span>
                                        W: {m.waist}
                                        {prev?.waist && (
                                          <span
                                            className={
                                              m.waist < prev.waist
                                                ? ' text-pink-600'
                                                : m.waist > prev.waist
                                                  ? ' text-red-500'
                                                  : ''
                                            }
                                          >
                                            {' '}
                                            ({m.waist > prev.waist ? '+' : ''}
                                            {(m.waist - prev.waist).toFixed(1)})
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {m.hip && (
                                      <span>
                                        H: {m.hip}
                                        {prev?.hip && (
                                          <span
                                            className={
                                              m.hip < prev.hip
                                                ? ' text-pink-600'
                                                : m.hip > prev.hip
                                                  ? ' text-red-500'
                                                  : ''
                                            }
                                          >
                                            {' '}
                                            ({m.hip > prev.hip ? '+' : ''}
                                            {(m.hip - prev.hip).toFixed(1)})
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {m.chest && (
                                      <span>
                                        C: {m.chest}
                                        {prev?.chest && (
                                          <span
                                            className={
                                              m.chest < prev.chest
                                                ? ' text-pink-600'
                                                : m.chest > prev.chest
                                                  ? ' text-red-500'
                                                  : ''
                                            }
                                          >
                                            {' '}
                                            ({m.chest > prev.chest ? '+' : ''}
                                            {(m.chest - prev.chest).toFixed(1)})
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {m.arms && (
                                      <span>
                                        A: {m.arms}
                                        {prev?.arms && (
                                          <span
                                            className={
                                              m.arms < prev.arms
                                                ? ' text-pink-600'
                                                : m.arms > prev.arms
                                                  ? ' text-red-500'
                                                  : ''
                                            }
                                          >
                                            {' '}
                                            ({m.arms > prev.arms ? '+' : ''}
                                            {(m.arms - prev.arms).toFixed(1)})
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {m.thighs && (
                                      <span>
                                        T: {m.thighs}
                                        {prev?.thighs && (
                                          <span
                                            className={
                                              m.thighs < prev.thighs
                                                ? ' text-pink-600'
                                                : m.thighs > prev.thighs
                                                  ? ' text-red-500'
                                                  : ''
                                            }
                                          >
                                            {' '}
                                            ({m.thighs > prev.thighs ? '+' : ''}
                                            {(m.thighs - prev.thighs).toFixed(1)})
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {m.neck && (
                                      <span>
                                        N: {m.neck}
                                        {prev?.neck && (
                                          <span
                                            className={
                                              m.neck < prev.neck
                                                ? ' text-pink-600'
                                                : m.neck > prev.neck
                                                  ? ' text-red-500'
                                                  : ''
                                            }
                                          >
                                            {' '}
                                            ({m.neck > prev.neck ? '+' : ''}
                                            {(m.neck - prev.neck).toFixed(1)})
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </ScrollArea>
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                )}
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>

        {/* ─── Weight Reminder Toggle ─── */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {weightReminderEnabled ? (
                  <Bell className="h-5 w-5 text-pink-500" />
                ) : (
                  <BellOff className="h-5 w-5 text-muted-foreground" />
                )}
                <div>
                  <p className="text-sm font-medium">Daily Weight Reminder</p>
                  <p className="text-xs text-muted-foreground">
                    Get reminded to log your weight each morning
                  </p>
                </div>
              </div>
              <Switch
                checked={weightReminderEnabled}
                onCheckedChange={handleToggleReminder}
                aria-label="Toggle daily weight reminder"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
