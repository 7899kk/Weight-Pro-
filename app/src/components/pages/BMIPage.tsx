'use client';

import React, { useState, useMemo } from 'react';
import { useAppStore } from '@/stores/app-store';
import {
  calculateBMI,
  getBMICategory,
  getBMIColor,
  getIdealWeightRange,
  calculateBodyFatMale,
  calculateBodyFatFemale,
  calculateWeightProjection,
  calculateBMR,
  calculateTDEE,
  adjustCalorieGoalForGoal,
  kgToLbs,
} from '@/lib/health-calculations';
import type { BodyMeasurements } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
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
  Ruler,
  Weight,
  Target,
  Calculator,
  TrendingUp,
  TrendingDown,
  Activity,
  Flame,
  Zap,
  PieChart,
  Save,
  Trash2,
  ChevronDown,
  ChevronUp,
  User,
  Gauge,
} from 'lucide-react';

export default function BMIPage() {
  const {
    bodyStats,
    weightLogs,
    bodyMeasurements,
    currentUser,
    dailyGoals,
    lifestyle,
    addBodyMeasurements,
    removeBodyMeasurements,
    goBack,
  } = useAppStore();

  // Body fat calculator state
  const [bfWaist, setBfWaist] = useState('');
  const [bfNeck, setBfNeck] = useState('');
  const [bfHip, setBfHip] = useState('');
  const [bfHeight, setBfHeight] = useState('');
  const [bodyFatResult, setBodyFatResult] = useState<number | null>(null);

  // Body measurements form state
  const [showMeasurementForm, setShowMeasurementForm] = useState(false);
  const [mWaist, setMWaist] = useState('');
  const [mHip, setMHip] = useState('');
  const [mChest, setMChest] = useState('');
  const [mArms, setMArms] = useState('');
  const [mThighs, setMThighs] = useState('');
  const [mNeck, setMNeck] = useState('');

  const gender = currentUser?.gender ?? 'Male';
  const age = currentUser?.age ?? 30;
  const heightCm = bodyStats?.height ?? 170;
  const currentWeight = bodyStats?.currentWeight ?? 70;
  const targetWeight = bodyStats?.targetWeight ?? 65;
  const activityLevel = lifestyle?.activityLevel ?? 'Moderate';
  const goal = lifestyle?.goal ?? 'Maintain';

  // BMI calculation
  const bmi = useMemo(() => calculateBMI(currentWeight, heightCm), [currentWeight, heightCm]);
  const bmiCategory = useMemo(() => getBMICategory(bmi), [bmi]);
  const bmiColor = useMemo(() => getBMIColor(bmi), [bmi]);
  const idealRange = useMemo(() => getIdealWeightRange(heightCm), [heightCm]);

  // BMR & TDEE
  const bmr = useMemo(
    () => calculateBMR(currentWeight, heightCm, age, gender),
    [currentWeight, heightCm, age, gender]
  );
  const tdee = useMemo(
    () => calculateTDEE(bmr, activityLevel),
    [bmr, activityLevel]
  );
  const dailyCalorieGoal = useMemo(
    () => dailyGoals?.calorieGoal ?? adjustCalorieGoalForGoal(tdee, goal),
    [dailyGoals, tdee, goal]
  );

  // Net calorie trend (from weight logs and food logs)
  const avgDailyNetCalories = useMemo(() => {
    // Use a simple heuristic based on recent weight change
    const sortedWeights = [...weightLogs].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    if (sortedWeights.length < 2) return 0;

    const recent = sortedWeights[0];
    const older = sortedWeights[sortedWeights.length - 1];
    const daysDiff =
      (new Date(recent.date).getTime() - new Date(older.date).getTime()) /
      (1000 * 60 * 60 * 24);
    if (daysDiff <= 0) return 0;

    const weightDiff = recent.weight - older.weight;
    const dailyChange = weightDiff / daysDiff;
    // dailyChange kg * 7700 kcal/kg = net calories per day
    return Math.round(dailyChange * 7700);
  }, [weightLogs]);

  // Weight projection
  const weightProjections = useMemo(() => {
    const projections = [
      { days: 30, weight: calculateWeightProjection(currentWeight, avgDailyNetCalories, 30) },
      { days: 60, weight: calculateWeightProjection(currentWeight, avgDailyNetCalories, 60) },
      { days: 90, weight: calculateWeightProjection(currentWeight, avgDailyNetCalories, 90) },
    ];
    return projections;
  }, [currentWeight, avgDailyNetCalories]);

  // Weight projection chart data
  const projectionChartData = useMemo(() => {
    const data: { label: string; weight: number; isProjected: boolean }[] = [];

    // Current weight point
    data.push({ label: 'Now', weight: Math.round(currentWeight * 10) / 10, isProjected: false });

    // Target line reference
    data.push({ label: '30d', weight: Math.round(weightProjections[0].weight * 10) / 10, isProjected: true });
    data.push({ label: '60d', weight: Math.round(weightProjections[1].weight * 10) / 10, isProjected: true });
    data.push({ label: '90d', weight: Math.round(weightProjections[2].weight * 10) / 10, isProjected: true });

    return data;
  }, [currentWeight, weightProjections]);

  // Measurements sorted by date (newest first)
  const sortedMeasurements = useMemo(
    () =>
      [...bodyMeasurements].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      ),
    [bodyMeasurements]
  );

  // Latest measurements
  const latestMeasurements = useMemo(
    () => (sortedMeasurements.length > 0 ? sortedMeasurements[0] : null),
    [sortedMeasurements]
  );

  // Measurements trend chart data (last 10 entries)
  const measurementsChartData = useMemo(() => {
    const last10 = [...sortedMeasurements].reverse().slice(-10);
    return last10.map((m) => ({
      date: new Date(m.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      waist: m.waist ?? 0,
      hip: m.hip ?? 0,
      chest: m.chest ?? 0,
      arms: m.arms ?? 0,
      thighs: m.thighs ?? 0,
      neck: m.neck ?? 0,
    }));
  }, [sortedMeasurements]);

  // Calculate body fat
  const handleCalculateBodyFat = () => {
    const waist = parseFloat(bfWaist);
    const neck = parseFloat(bfNeck);
    const hip = parseFloat(bfHip);
    const height = bfHeight ? parseFloat(bfHeight) : heightCm;

    if (isNaN(waist) || isNaN(neck) || isNaN(height)) return;

    let result: number;
    if (gender === 'Female') {
      if (isNaN(hip)) return;
      result = calculateBodyFatFemale(waist, hip, neck, height);
    } else {
      result = calculateBodyFatMale(waist, neck, height);
    }

    setBodyFatResult(Math.round(result * 10) / 10);
  };

  // Save body measurements
  const handleSaveMeasurements = () => {
    const today = new Date().toISOString().split('T')[0];
    const m: BodyMeasurements = {
      id: crypto.randomUUID(),
      date: today,
      waist: mWaist ? parseFloat(mWaist) : undefined,
      hip: mHip ? parseFloat(mHip) : undefined,
      chest: mChest ? parseFloat(mChest) : undefined,
      arms: mArms ? parseFloat(mArms) : undefined,
      thighs: mThighs ? parseFloat(mThighs) : undefined,
      neck: mNeck ? parseFloat(mNeck) : undefined,
    };

    addBodyMeasurements(m);
    setMWaist('');
    setMHip('');
    setMChest('');
    setMArms('');
    setMThighs('');
    setMNeck('');
    setShowMeasurementForm(false);
  };

  // BMI Gauge SVG arc
  const bmiGaugeMin = 15;
  const bmiGaugeMax = 40;
  const gaugeWidth = 280;
  const gaugeHeight = 160;
  const gaugeRadius = 120;
  const gaugeCx = gaugeWidth / 2;
  const gaugeCy = gaugeHeight - 10;

  // Arc calculation for gauge
  const polarToCartesian = (cx: number, cy: number, r: number, angleDeg: number) => {
    const angleRad = ((angleDeg - 180) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(angleRad),
      y: cy + r * Math.sin(angleRad),
    };
  };

  const describeArc = (cx: number, cy: number, r: number, startAngle: number, endAngle: number) => {
    const start = polarToCartesian(cx, cy, r, endAngle);
    const end = polarToCartesian(cx, cy, r, startAngle);
    const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
    return `M ${end.x} ${end.y} A ${r} ${r} 0 ${largeArcFlag} 1 ${start.x} ${start.y}`;
  };

  // Map BMI value to angle (0° = left, 180° = right on semicircle)
  const bmiToAngle = (value: number) => {
    const clamped = Math.max(bmiGaugeMin, Math.min(bmiGaugeMax, value));
    return ((clamped - bmiGaugeMin) / (bmiGaugeMax - bmiGaugeMin)) * 180;
  };

  // BMI zones for the gauge background
  const bmiZones = [
    { min: 15, max: 18.5, color: '#f59e0b', label: 'Underweight' },
    { min: 18.5, max: 25, color: '#6366f1', label: 'Normal' },
    { min: 25, max: 30, color: '#f97316', label: 'Overweight' },
    { min: 30, max: 40, color: '#ef4444', label: 'Obese' },
  ];

  // Needle position
  const needleAngle = bmiToAngle(bmi);
  const needleEnd = polarToCartesian(gaugeCx, gaugeCy, gaugeRadius - 15, needleAngle);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center gap-3 p-4">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">BMI & Body Stats</h1>
          <Gauge className="h-5 w-5 ml-auto text-pink-500" />
        </div>
      </div>

      <div className="p-4 space-y-4 pb-24 max-w-lg mx-auto">
        {/* ==================== BMI GAUGE ==================== */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col items-center">
              {/* SVG Gauge */}
              <svg
                width={gaugeWidth}
                height={gaugeHeight}
                viewBox={`0 0 ${gaugeWidth} ${gaugeHeight}`}
                className="w-full max-w-[300px]"
              >
                {/* Background arc segments (color zones) */}
                {bmiZones.map((zone, idx) => {
                  const startAngle = bmiToAngle(zone.min);
                  const endAngle = bmiToAngle(zone.max);
                  return (
                    <path
                      key={idx}
                      d={describeArc(gaugeCx, gaugeCy, gaugeRadius, startAngle, endAngle)}
                      fill="none"
                      stroke={zone.color}
                      strokeWidth={18}
                      strokeOpacity={0.3}
                      strokeLinecap="butt"
                    />
                  );
                })}

                {/* Active arc up to current BMI */}
                {bmiZones.map((zone, idx) => {
                  const zoneStart = zone.min;
                  const zoneEnd = zone.max;
                  // Determine the portion of this zone that is "filled"
                  const fillStart = zoneStart;
                  const fillEnd = Math.min(zoneEnd, Math.max(zoneStart, bmi));
                  if (fillEnd <= fillStart) return null;
                  const startAngle = bmiToAngle(fillStart);
                  const endAngle = bmiToAngle(fillEnd);
                  return (
                    <path
                      key={`fill-${idx}`}
                      d={describeArc(gaugeCx, gaugeCy, gaugeRadius, startAngle, endAngle)}
                      fill="none"
                      stroke={zone.color}
                      strokeWidth={18}
                      strokeLinecap="butt"
                    />
                  );
                })}

                {/* Needle */}
                <line
                  x1={gaugeCx}
                  y1={gaugeCy}
                  x2={needleEnd.x}
                  y2={needleEnd.y}
                  stroke={bmiColor}
                  strokeWidth={3}
                  strokeLinecap="round"
                  style={{ transition: 'all 0.8s ease-in-out' }}
                />
                {/* Needle center dot */}
                <circle cx={gaugeCx} cy={gaugeCy} r={6} fill={bmiColor} />
                <circle cx={gaugeCx} cy={gaugeCy} r={3} fill="white" />

                {/* Scale labels */}
                <text x={gaugeCx - gaugeRadius + 5} y={gaugeCy + 18} fontSize="10" fill="currentColor" textAnchor="middle" className="text-muted-foreground">
                  {bmiGaugeMin}
                </text>
                <text x={gaugeCx - gaugeRadius * 0.42} y={gaugeCy - gaugeRadius * 0.62} fontSize="10" fill="#f59e0b" textAnchor="middle">
                  18.5
                </text>
                <text x={gaugeCx} y={gaugeCy - gaugeRadius - 2} fontSize="10" fill="#6366f1" textAnchor="middle">
                  25
                </text>
                <text x={gaugeCx + gaugeRadius * 0.42} y={gaugeCy - gaugeRadius * 0.62} fontSize="10" fill="#f97316" textAnchor="middle">
                  30
                </text>
                <text x={gaugeCx + gaugeRadius - 5} y={gaugeCy + 18} fontSize="10" fill="currentColor" textAnchor="middle" className="text-muted-foreground">
                  {bmiGaugeMax}
                </text>

                {/* Zone labels at bottom */}
                <text x={gaugeCx - gaugeRadius * 0.7} y={gaugeCy + 4} fontSize="8" fill="#f59e0b" textAnchor="middle" opacity={0.7}>
                  UW
                </text>
                <text x={gaugeCx - gaugeRadius * 0.22} y={gaugeCy - gaugeRadius * 0.32} fontSize="8" fill="#6366f1" textAnchor="middle" opacity={0.7}>
                  Normal
                </text>
                <text x={gaugeCx + gaugeRadius * 0.22} y={gaugeCy - gaugeRadius * 0.32} fontSize="8" fill="#f97316" textAnchor="middle" opacity={0.7}>
                  OW
                </text>
                <text x={gaugeCx + gaugeRadius * 0.7} y={gaugeCy + 4} fontSize="8" fill="#ef4444" textAnchor="middle" opacity={0.7}>
                  Obese
                </text>
              </svg>

              {/* BMI Value */}
              <div className="text-center -mt-4">
                <div className="flex items-baseline justify-center gap-1">
                  <span className="text-5xl font-bold" style={{ color: bmiColor }}>
                    {bmi.toFixed(1)}
                  </span>
                </div>
                <p className="text-sm font-medium mt-1" style={{ color: bmiColor }}>
                  {bmiCategory}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Ideal weight range:{' '}
                  <span className="font-medium">
                    {idealRange.min} – {idealRange.max} kg
                  </span>{' '}
                  ({kgToLbs(idealRange.min).toFixed(1)} – {kgToLbs(idealRange.max).toFixed(1)} lbs)
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ==================== BODY STATS SUMMARY ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4" />
              Body Stats
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Ruler className="h-3 w-3" />
                  Height
                </div>
                <p className="text-lg font-semibold mt-0.5">{heightCm} cm</p>
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Weight className="h-3 w-3" />
                  Current Weight
                </div>
                <p className="text-lg font-semibold mt-0.5">{currentWeight} kg</p>
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Target className="h-3 w-3" />
                  Target Weight
                </div>
                <p className="text-lg font-semibold mt-0.5">{targetWeight} kg</p>
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Activity className="h-3 w-3" />
                  Body Type
                </div>
                <p className="text-lg font-semibold mt-0.5">{bodyStats?.bodyType ?? '—'}</p>
              </div>
            </div>

            {/* Weight progress indicator */}
            <div className="mt-3 p-3 rounded-lg bg-pink-50 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-900">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Weight to {currentWeight > targetWeight ? 'lose' : 'gain'}</span>
                <span className="font-semibold text-pink-600 dark:text-pink-400">
                  {Math.abs(currentWeight - targetWeight).toFixed(1)} kg
                </span>
              </div>
              <div className="relative h-2 mt-1.5 bg-pink-100 dark:bg-pink-900/40 rounded-full overflow-hidden">
                <div
                  className="absolute left-0 top-0 h-full bg-pink-500 rounded-full transition-all duration-700"
                  style={{
                    width: `${Math.min(100, Math.max(0, 100 - (Math.abs(currentWeight - targetWeight) / Math.abs(currentWeight - targetWeight + 0.01)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ==================== BODY FAT CALCULATOR ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Calculator className="h-4 w-4" />
              Body Fat Calculator
              <Badge variant="outline" className="text-xs ml-auto">
                US Navy Formula
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Enter measurements in centimeters to estimate body fat percentage.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Waist (cm)</Label>
                <Input
                  type="number"
                  placeholder="e.g. 85"
                  value={bfWaist}
                  onChange={(e) => setBfWaist(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">Neck (cm)</Label>
                <Input
                  type="number"
                  placeholder="e.g. 38"
                  value={bfNeck}
                  onChange={(e) => setBfNeck(e.target.value)}
                />
              </div>
              {gender === 'Female' && (
                <div>
                  <Label className="text-xs">Hip (cm)</Label>
                  <Input
                    type="number"
                    placeholder="e.g. 95"
                    value={bfHip}
                    onChange={(e) => setBfHip(e.target.value)}
                  />
                </div>
              )}
              <div>
                <Label className="text-xs">Height (cm)</Label>
                <Input
                  type="number"
                  placeholder={heightCm.toString()}
                  value={bfHeight}
                  onChange={(e) => setBfHeight(e.target.value)}
                />
              </div>
            </div>

            <Button
              onClick={handleCalculateBodyFat}
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              disabled={!bfWaist || !bfNeck || (gender === 'Female' && !bfHip)}
            >
              <Calculator className="h-4 w-4 mr-2" />
              Calculate Body Fat %
            </Button>

            {bodyFatResult != null && (
              <div className="p-4 rounded-lg bg-pink-50 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-900 text-center">
                <p className="text-xs text-muted-foreground mb-1">Estimated Body Fat</p>
                <div className="flex items-baseline justify-center gap-1">
                  <span className="text-4xl font-bold text-pink-600 dark:text-pink-400">
                    {bodyFatResult}
                  </span>
                  <span className="text-lg text-pink-500">%</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {gender === 'Male'
                    ? bodyFatResult < 6
                      ? 'Essential fat (below healthy minimum)'
                      : bodyFatResult < 14
                        ? 'Athletic range'
                        : bodyFatResult < 18
                          ? 'Fitness range'
                          : bodyFatResult < 25
                            ? 'Average range'
                            : 'Above average'
                    : bodyFatResult < 14
                      ? 'Essential fat (below healthy minimum)'
                      : bodyFatResult < 21
                        ? 'Athletic range'
                        : bodyFatResult < 25
                          ? 'Fitness range'
                          : bodyFatResult < 32
                            ? 'Average range'
                            : 'Above average'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ==================== BODY MEASUREMENTS TRACKER ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Ruler className="h-4 w-4" />
              Body Measurements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Current measurements display */}
            {latestMeasurements ? (
              <div className="grid grid-cols-3 gap-2">
                {latestMeasurements.waist != null && (
                  <div className="p-2 rounded-lg bg-muted/50 text-center">
                    <p className="text-[10px] text-muted-foreground">Waist</p>
                    <p className="text-sm font-semibold">{latestMeasurements.waist} cm</p>
                  </div>
                )}
                {latestMeasurements.hip != null && (
                  <div className="p-2 rounded-lg bg-muted/50 text-center">
                    <p className="text-[10px] text-muted-foreground">Hip</p>
                    <p className="text-sm font-semibold">{latestMeasurements.hip} cm</p>
                  </div>
                )}
                {latestMeasurements.chest != null && (
                  <div className="p-2 rounded-lg bg-muted/50 text-center">
                    <p className="text-[10px] text-muted-foreground">Chest</p>
                    <p className="text-sm font-semibold">{latestMeasurements.chest} cm</p>
                  </div>
                )}
                {latestMeasurements.arms != null && (
                  <div className="p-2 rounded-lg bg-muted/50 text-center">
                    <p className="text-[10px] text-muted-foreground">Arms</p>
                    <p className="text-sm font-semibold">{latestMeasurements.arms} cm</p>
                  </div>
                )}
                {latestMeasurements.thighs != null && (
                  <div className="p-2 rounded-lg bg-muted/50 text-center">
                    <p className="text-[10px] text-muted-foreground">Thighs</p>
                    <p className="text-sm font-semibold">{latestMeasurements.thighs} cm</p>
                  </div>
                )}
                {latestMeasurements.neck != null && (
                  <div className="p-2 rounded-lg bg-muted/50 text-center">
                    <p className="text-[10px] text-muted-foreground">Neck</p>
                    <p className="text-sm font-semibold">{latestMeasurements.neck} cm</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-center text-muted-foreground text-sm py-2">
                No measurements recorded yet.
              </p>
            )}

            {/* Add/Edit measurements toggle */}
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setShowMeasurementForm(!showMeasurementForm)}
            >
              {showMeasurementForm ? (
                <>
                  <ChevronUp className="h-4 w-4 mr-2" />
                  Cancel
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Measurements
                </>
              )}
            </Button>

            {showMeasurementForm && (
              <div className="space-y-3 p-3 rounded-lg bg-muted/30 border">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs">Waist (cm)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 85"
                      value={mWaist}
                      onChange={(e) => setMWaist(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Hip (cm)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 95"
                      value={mHip}
                      onChange={(e) => setMHip(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Chest (cm)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 100"
                      value={mChest}
                      onChange={(e) => setMChest(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Arms (cm)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 32"
                      value={mArms}
                      onChange={(e) => setMArms(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Thighs (cm)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 55"
                      value={mThighs}
                      onChange={(e) => setMThighs(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Neck (cm)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 38"
                      value={mNeck}
                      onChange={(e) => setMNeck(e.target.value)}
                    />
                  </div>
                </div>

                <Button
                  onClick={handleSaveMeasurements}
                  className="w-full"
                  style={{ backgroundColor: '#6366f1' }}
                  disabled={!mWaist && !mHip && !mChest && !mArms && !mThighs && !mNeck}
                >
                  <Save className="h-4 w-4 mr-2" />
                  Save Measurements
                </Button>
              </div>
            )}

            {/* Measurements trend chart */}
            {measurementsChartData.length > 1 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Measurements Trend</p>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={measurementsChartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                        formatter={(v: number, name: string) => [`${v} cm`, name.charAt(0).toUpperCase() + name.slice(1)]}
                      />
                      {measurementsChartData.some((d) => d.waist > 0) && (
                        <Line type="monotone" dataKey="waist" stroke="#ef4444" strokeWidth={2} dot={{ r: 2 }} />
                      )}
                      {measurementsChartData.some((d) => d.hip > 0) && (
                        <Line type="monotone" dataKey="hip" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2 }} />
                      )}
                      {measurementsChartData.some((d) => d.chest > 0) && (
                        <Line type="monotone" dataKey="chest" stroke="#6366f1" strokeWidth={2} dot={{ r: 2 }} />
                      )}
                      {measurementsChartData.some((d) => d.arms > 0) && (
                        <Line type="monotone" dataKey="arms" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap justify-center gap-3 mt-1 text-xs text-muted-foreground">
                  {measurementsChartData.some((d) => d.waist > 0) && (
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
                      Waist
                    </span>
                  )}
                  {measurementsChartData.some((d) => d.hip > 0) && (
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                      Hip
                    </span>
                  )}
                  {measurementsChartData.some((d) => d.chest > 0) && (
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-pink-500 inline-block" />
                      Chest
                    </span>
                  )}
                  {measurementsChartData.some((d) => d.arms > 0) && (
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                      Arms
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Measurements history */}
            {sortedMeasurements.length > 0 && (
              <ScrollArea className="max-h-48">
                <div className="space-y-1.5">
                  {sortedMeasurements.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between p-2 rounded-lg bg-muted/50 text-xs"
                    >
                      <div className="flex-1 min-w-0">
                        <span className="font-medium">
                          {new Date(m.date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        <span className="text-muted-foreground ml-2">
                          {[m.waist && `W:${m.waist}`, m.hip && `H:${m.hip}`, m.chest && `C:${m.chest}`, m.arms && `A:${m.arms}`, m.thighs && `T:${m.thighs}`, m.neck && `N:${m.neck}`]
                            .filter(Boolean)
                            .join(' ')}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive hover:text-destructive shrink-0"
                        onClick={() => removeBodyMeasurements(m.id)}
                        aria-label="Delete measurement"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        {/* ==================== WEIGHT PROJECTION ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Weight Projection
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Based on your current calorie trend (
              {avgDailyNetCalories > 0 ? '+' : ''}
              {avgDailyNetCalories} kcal/day net), here&apos;s your projected weight trajectory.
            </p>

            {/* Projection cards */}
            <div className="grid grid-cols-3 gap-2">
              {weightProjections.map((proj) => {
                const change = proj.weight - currentWeight;
                const isGain = change > 0;
                return (
                  <div
                    key={proj.days}
                    className="p-3 rounded-lg text-center"
                    style={{
                      backgroundColor:
                        Math.abs(change) < 1
                          ? '#6366f110'
                          : isGain
                            ? '#ef444410'
                            : '#6366f110',
                    }}
                  >
                    <p className="text-xs text-muted-foreground">{proj.days} days</p>
                    <p className="text-lg font-bold">
                      {proj.weight.toFixed(1)}
                      <span className="text-xs font-normal text-muted-foreground"> kg</span>
                    </p>
                    <p
                      className="text-xs font-medium flex items-center justify-center gap-0.5"
                      style={{
                        color: Math.abs(change) < 1 ? '#6366f1' : isGain ? '#ef4444' : '#6366f1',
                      }}
                    >
                      {Math.abs(change) < 0.1 ? (
                        '—'
                      ) : isGain ? (
                        <>
                          <TrendingUp className="h-3 w-3" />+{change.toFixed(1)}
                        </>
                      ) : (
                        <>
                          <TrendingDown className="h-3 w-3" />
                          {change.toFixed(1)}
                        </>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Projection chart */}
            {Math.abs(avgDailyNetCalories) > 10 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Weight Trajectory</p>
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={projectionChartData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis
                        domain={[
                          Math.min(currentWeight, targetWeight, weightProjections[2].weight) - 2,
                          Math.max(currentWeight, targetWeight, weightProjections[2].weight) + 2,
                        ]}
                        tick={{ fontSize: 10 }}
                      />
                      <Tooltip
                        contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                        formatter={(v: number) => [`${v.toFixed(1)} kg`, 'Weight']}
                      />
                      <ReferenceLine
                        y={targetWeight}
                        stroke="#6366f1"
                        strokeDasharray="5 5"
                        strokeOpacity={0.6}
                        label={{ value: 'Target', fontSize: 10, fill: '#6366f1' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="weight"
                        stroke="#f97316"
                        strokeWidth={2}
                        dot={{ r: 4, fill: '#f97316' }}
                        activeDot={{ r: 6 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {Math.abs(avgDailyNetCalories) <= 10 && (
              <div className="p-3 rounded-lg bg-pink-50 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-900 text-center">
                <p className="text-xs text-pink-700 dark:text-pink-400">
                  You&apos;re at maintenance — your weight is projected to remain stable. Log more meals and workouts for better projections.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ==================== CALCULATED VALUES ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <PieChart className="h-4 w-4" />
              Calculated Values
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              {/* BMR */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900">
                <div className="flex items-center gap-2">
                  <Flame className="h-5 w-5 text-orange-500" />
                  <div>
                    <p className="text-sm font-medium">BMR</p>
                    <p className="text-xs text-muted-foreground">Basal Metabolic Rate</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-orange-600 dark:text-orange-400">
                    {Math.round(bmr)}
                  </p>
                  <p className="text-xs text-muted-foreground">kcal/day</p>
                </div>
              </div>

              {/* TDEE */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900">
                <div className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-amber-500" />
                  <div>
                    <p className="text-sm font-medium">TDEE</p>
                    <p className="text-xs text-muted-foreground">Total Daily Energy Expenditure</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                    {Math.round(tdee)}
                  </p>
                  <p className="text-xs text-muted-foreground">kcal/day</p>
                </div>
              </div>

              {/* Daily Calorie Goal */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-pink-50 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-900">
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-pink-500" />
                  <div>
                    <p className="text-sm font-medium">Daily Calorie Goal</p>
                    <p className="text-xs text-muted-foreground">Adjusted for your goal</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-pink-600 dark:text-pink-400">
                    {Math.round(dailyCalorieGoal)}
                  </p>
                  <p className="text-xs text-muted-foreground">kcal/day</p>
                </div>
              </div>
            </div>

            <Separator />

            {/* Calculation breakdown */}
            <div className="text-xs text-muted-foreground space-y-1">
              <p>
                <span className="font-medium">Weight:</span> {currentWeight} kg •{' '}
                <span className="font-medium">Height:</span> {heightCm} cm •{' '}
                <span className="font-medium">Age:</span> {age} •{' '}
                <span className="font-medium">Gender:</span> {gender}
              </p>
              <p>
                <span className="font-medium">Activity:</span> {activityLevel} •{' '}
                <span className="font-medium">Goal:</span> {goal}
              </p>
              <p>
                <span className="font-medium">Multiplier:</span>{' '}
                {activityLevel === 'Sedentary'
                  ? '1.2x'
                  : activityLevel === 'Lightly Active'
                    ? '1.375x'
                    : activityLevel === 'Moderate'
                      ? '1.55x'
                      : activityLevel === 'Very Active'
                        ? '1.725x'
                        : '1.9x'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// Plus icon inline (used in add measurements button)
function Plus({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}
