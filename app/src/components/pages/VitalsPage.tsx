'use client';

import React, { useState, useMemo } from 'react';
import { useAppStore } from '@/stores/app-store';
import {
  getBPCategory,
  getSpO2Status,
  getGlucoseStatus,
  getRespiratoryRateStatus,
  getVO2MaxLevel,
  getHeartRateZone,
  estimateMaxHR,
} from '@/lib/health-calculations';
import type { VitalsLog } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ComposedChart,
  ReferenceArea,
} from 'recharts';
import {
  ArrowLeft,
  Heart,
  Activity,
  Droplets,
  Wind,
  Gauge,
  Plus,
  Trash2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Stethoscope,
  ThermometerSun,
  TrendingUp,
  Layers,
  Building2,
} from 'lucide-react';

export default function VitalsPage() {
  const {
    vitalsLogs,
    healthConditions,
    addVitalsLog,
    removeVitalsLog,
    currentUser,
    bodyStats,
    goBack,
  } = useAppStore();

  const [showLogForm, setShowLogForm] = useState(false);
  const [hrResting, setHrResting] = useState('');
  const [hrActive, setHrActive] = useState('');
  const [spo2Val, setSpo2Val] = useState('');
  const [bpSystolic, setBpSystolic] = useState('');
  const [bpDiastolic, setBpDiastolic] = useState('');
  const [bloodGlucose, setBloodGlucose] = useState('');
  const [bloodGlucoseType, setBloodGlucoseType] = useState<'Fasting' | 'Post-meal'>('Fasting');
  const [respiratoryRate, setRespiratoryRate] = useState('');
  const [vo2Max, setVo2Max] = useState('');
  const [floorsClimbed, setFloorsClimbed] = useState('');
  const [timestamp, setTimestamp] = useState(() => {
    const now = new Date();
    return now.toISOString().slice(0, 16);
  });

  const today = new Date().toISOString().split('T')[0];
  const age = currentUser?.age ?? 30;
  const gender = currentUser?.gender ?? 'Male';
  const maxHR = estimateMaxHR(age);

  const hasDiabetes =
    healthConditions?.diabetesType1 || healthConditions?.diabetesType2;
  const hasBPCondition =
    healthConditions?.highBloodPressure || healthConditions?.heartCondition;

  // Sorted logs (newest first)
  const sortedLogs = useMemo(
    () =>
      [...vitalsLogs].sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    [vitalsLogs]
  );

  // Latest vitals
  const latestHR = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.heartRateResting != null) return log.heartRateResting;
    }
    return null;
  }, [sortedLogs]);

  const latestActiveHR = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.heartRateActive != null) return log.heartRateActive;
    }
    return null;
  }, [sortedLogs]);

  const latestSpO2 = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.spo2 != null) return log.spo2;
    }
    return null;
  }, [sortedLogs]);

  const latestBPSystolic = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.bpSystolic != null && log.bpDiastolic != null) return log.bpSystolic;
    }
    return null;
  }, [sortedLogs]);
  const latestBPDiastolic = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.bpSystolic != null && log.bpDiastolic != null) return log.bpDiastolic;
    }
    return null;
  }, [sortedLogs]);

  const latestGlucoseValue = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.bloodGlucose != null) return log.bloodGlucose;
    }
    return null;
  }, [sortedLogs]);
  const latestGlucoseType = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.bloodGlucose != null) return log.bloodGlucoseType ?? 'Fasting';
    }
    return 'Fasting' as const;
  }, [sortedLogs]);

  const latestRespRate = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.respiratoryRate != null) return log.respiratoryRate;
    }
    return null;
  }, [sortedLogs]);

  const latestVO2 = useMemo(() => {
    for (const log of sortedLogs) {
      if (log.vo2Max != null) return log.vo2Max;
    }
    return null;
  }, [sortedLogs]);

  // 7-day resting HR trend
  const hrTrend7d = useMemo(() => {
    const days: { day: string; hr: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLogs = vitalsLogs.filter((v) => v.date === dateStr && v.heartRateResting != null);
      const avg =
        dayLogs.length > 0
          ? Math.round(dayLogs.reduce((s, l) => s + (l.heartRateResting ?? 0), 0) / dayLogs.length)
          : 0;
      days.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short' }),
        hr: avg,
      });
    }
    return days;
  }, [vitalsLogs]);

  // 7-day SpO2 trend
  const spo2Trend7d = useMemo(() => {
    const days: { day: string; spo2: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLogs = vitalsLogs.filter((v) => v.date === dateStr && v.spo2 != null);
      const avg =
        dayLogs.length > 0
          ? Math.round(dayLogs.reduce((s, l) => s + (l.spo2 ?? 0), 0) / dayLogs.length)
          : 0;
      days.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short' }),
        spo2: avg,
      });
    }
    return days;
  }, [vitalsLogs]);

  // 30-day BP trend
  const bpTrend30d = useMemo(() => {
    const days: { day: string; systolic: number; diastolic: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLogs = vitalsLogs.filter(
        (v) => v.date === dateStr && v.bpSystolic != null && v.bpDiastolic != null
      );
      if (dayLogs.length > 0) {
        const latest = dayLogs[dayLogs.length - 1];
        days.push({
          day: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          systolic: latest.bpSystolic ?? 0,
          diastolic: latest.bpDiastolic ?? 0,
        });
      }
    }
    return days;
  }, [vitalsLogs]);

  // 30-day glucose trend
  const glucoseTrend30d = useMemo(() => {
    const days: { day: string; glucose: number; type: string }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLogs = vitalsLogs.filter((v) => v.date === dateStr && v.bloodGlucose != null);
      if (dayLogs.length > 0) {
        const latest = dayLogs[dayLogs.length - 1];
        days.push({
          day: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          glucose: latest.bloodGlucose ?? 0,
          type: latest.bloodGlucoseType ?? 'Fasting',
        });
      }
    }
    return days;
  }, [vitalsLogs]);

  // HR color
  const getHRColor = (hr: number): string => {
    if (hr < 70) return '#6366f1';
    if (hr <= 100) return '#f59e0b';
    return '#ef4444';
  };

  // HR zone indicator data
  const hrZones = useMemo(() => {
    const restingHR = latestHR ?? 0;
    const activeHRVal = latestActiveHR ?? 0;
    return [
      {
        name: 'Rest',
        range: `< ${Math.round(maxHR * 0.5)}`,
        color: '#94a3b8',
        active: restingHR > 0 && restingHR < maxHR * 0.5,
      },
      {
        name: 'Fat Burn',
        range: `${Math.round(maxHR * 0.5)}-${Math.round(maxHR * 0.6)}`,
        color: '#6366f1',
        active: restingHR >= maxHR * 0.5 && restingHR < maxHR * 0.6,
      },
      {
        name: 'Cardio',
        range: `${Math.round(maxHR * 0.6)}-${Math.round(maxHR * 0.8)}`,
        color: '#f59e0b',
        active: activeHRVal >= maxHR * 0.6 && activeHRVal < maxHR * 0.8,
      },
      {
        name: 'Peak',
        range: `≥ ${Math.round(maxHR * 0.8)}`,
        color: '#ef4444',
        active: activeHRVal >= maxHR * 0.8,
      },
    ];
  }, [latestHR, latestActiveHR, maxHR]);

  // Reset form
  const resetForm = () => {
    setHrResting('');
    setHrActive('');
    setSpo2Val('');
    setBpSystolic('');
    setBpDiastolic('');
    setBloodGlucose('');
    setBloodGlucoseType('Fasting');
    setRespiratoryRate('');
    setVo2Max('');
    setFloorsClimbed('');
    const now = new Date();
    setTimestamp(now.toISOString().slice(0, 16));
  };

  // Handle log vitals
  const handleLogVitals = () => {
    const log: VitalsLog = {
      id: crypto.randomUUID(),
      date: new Date(timestamp).toISOString().split('T')[0],
      timestamp: new Date(timestamp).toISOString(),
      heartRateResting: hrResting ? parseInt(hrResting, 10) : undefined,
      heartRateActive: hrActive ? parseInt(hrActive, 10) : undefined,
      spo2: spo2Val ? parseFloat(spo2Val) : undefined,
      bpSystolic: bpSystolic ? parseInt(bpSystolic, 10) : undefined,
      bpDiastolic: bpDiastolic ? parseInt(bpDiastolic, 10) : undefined,
      bloodGlucose: bloodGlucose ? parseFloat(bloodGlucose) : undefined,
      bloodGlucoseType: bloodGlucose ? bloodGlucoseType : undefined,
      respiratoryRate: respiratoryRate ? parseInt(respiratoryRate, 10) : undefined,
      vo2Max: vo2Max ? parseFloat(vo2Max) : undefined,
      floorsClimbed: floorsClimbed ? parseInt(floorsClimbed, 10) : undefined,
    };

    addVitalsLog(log);
    resetForm();
    setShowLogForm(false);
  };

  const hasAnyInput =
    hrResting || hrActive || spo2Val || bpSystolic || bloodGlucose || respiratoryRate || vo2Max || floorsClimbed;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center gap-3 p-4">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Vitals</h1>
          <Heart className="h-5 w-5 ml-auto text-red-500" />
        </div>
      </div>

      <div className="p-4 space-y-4 pb-24 max-w-lg mx-auto">
        {/* Log Vitals Button */}
        <Button
          onClick={() => {
            if (showLogForm) {
              setShowLogForm(false);
            } else {
              resetForm();
              setShowLogForm(true);
            }
          }}
          className="w-full"
          style={{ backgroundColor: '#6366f1' }}
        >
          {showLogForm ? (
            <>
              <ChevronUp className="h-4 w-4 mr-2" />
              Cancel
            </>
          ) : (
            <>
              <Plus className="h-4 w-4 mr-2" />
              Log Vitals
            </>
          )}
        </Button>

        {/* Log Vitals Form */}
        {showLogForm && (
          <Card className="border-pink-200 dark:border-pink-900">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Stethoscope className="h-4 w-4" />
                Manual Vitals Entry
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Heart className="h-3 w-3 text-red-500" />
                    Resting HR (bpm)
                  </Label>
                  <Input
                    type="number"
                    placeholder="e.g. 68"
                    value={hrResting}
                    onChange={(e) => setHrResting(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Activity className="h-3 w-3 text-orange-500" />
                    Active HR (bpm)
                  </Label>
                  <Input
                    type="number"
                    placeholder="e.g. 130"
                    value={hrActive}
                    onChange={(e) => setHrActive(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs flex items-center gap-1">
                  <Droplets className="h-3 w-3 text-blue-500" />
                  SpO2 (%)
                </Label>
                <Input
                  type="number"
                  placeholder="e.g. 98"
                  value={spo2Val}
                  onChange={(e) => setSpo2Val(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Activity className="h-3 w-3 text-purple-500" />
                    Systolic (mmHg)
                  </Label>
                  <Input
                    type="number"
                    placeholder="e.g. 120"
                    value={bpSystolic}
                    onChange={(e) => setBpSystolic(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Activity className="h-3 w-3 text-purple-400" />
                    Diastolic (mmHg)
                  </Label>
                  <Input
                    type="number"
                    placeholder="e.g. 80"
                    value={bpDiastolic}
                    onChange={(e) => setBpDiastolic(e.target.value)}
                  />
                </div>
              </div>

              {hasDiabetes && (
                <div className="space-y-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900">
                  <Label className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    Blood Glucose (Diabetes Monitoring)
                  </Label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Value (mg/dL)</Label>
                      <Input
                        type="number"
                        placeholder="e.g. 95"
                        value={bloodGlucose}
                        onChange={(e) => setBloodGlucose(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Type</Label>
                      <Select
                        value={bloodGlucoseType}
                        onValueChange={(v) => setBloodGlucoseType(v as 'Fasting' | 'Post-meal')}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Fasting">Fasting</SelectItem>
                          <SelectItem value="Post-meal">Post-meal</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Wind className="h-3 w-3 text-teal-500" />
                    Resp. Rate (/min)
                  </Label>
                  <Input
                    type="number"
                    placeholder="e.g. 16"
                    value={respiratoryRate}
                    onChange={(e) => setRespiratoryRate(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Gauge className="h-3 w-3 text-cyan-500" />
                    VO2 Max
                  </Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 38.5"
                    value={vo2Max}
                    onChange={(e) => setVo2Max(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Building2 className="h-3 w-3 text-slate-500" />
                    Floors Climbed
                  </Label>
                  <Input
                    type="number"
                    placeholder="e.g. 5"
                    value={floorsClimbed}
                    onChange={(e) => setFloorsClimbed(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Timestamp</Label>
                  <Input
                    type="datetime-local"
                    value={timestamp}
                    onChange={(e) => setTimestamp(e.target.value)}
                  />
                </div>
              </div>

              <Button
                onClick={handleLogVitals}
                className="w-full"
                style={{ backgroundColor: '#6366f1' }}
                disabled={!hasAnyInput}
              >
                <Plus className="h-4 w-4 mr-2" />
                Save Vitals
              </Button>
            </CardContent>
          </Card>
        )}

        {/* ==================== HEART RATE CARD ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Heart className="h-4 w-4 text-red-500" />
              Heart Rate
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {latestHR != null ? (
              <>
                {/* Latest resting HR */}
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Resting HR</p>
                    <div className="flex items-baseline gap-1">
                      <span
                        className="text-3xl font-bold"
                        style={{ color: getHRColor(latestHR) }}
                      >
                        {latestHR}
                      </span>
                      <span className="text-sm text-muted-foreground">bpm</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Active HR</p>
                    <div className="flex items-baseline gap-1 justify-end">
                      <span className="text-xl font-semibold text-orange-500">
                        {latestActiveHR ?? '—'}
                      </span>
                      <span className="text-xs text-muted-foreground">bpm</span>
                    </div>
                  </div>
                </div>

                {/* HR Zone Indicator */}
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">Heart Rate Zones (Max HR: {maxHR})</p>
                  <div className="grid grid-cols-4 gap-1">
                    {hrZones.map((zone) => (
                      <div
                        key={zone.name}
                        className={`text-center p-2 rounded-lg text-xs transition-all ${
                          zone.active
                            ? 'ring-2 ring-offset-1 scale-105'
                            : 'opacity-60'
                        }`}
                        style={{
                          backgroundColor: zone.active ? `${zone.color}20` : 'transparent',
                          borderColor: zone.active ? zone.color : 'transparent',
                          color: zone.active ? zone.color : 'currentColor',
                        }}
                      >
                        <p className="font-semibold">{zone.name}</p>
                        <p className="text-[10px] opacity-80">{zone.range}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 7-Day HR Trend */}
                {hrTrend7d.some((d) => d.hr > 0) && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">7-Day Resting HR Trend</p>
                    <div className="h-32">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={hrTrend7d.filter((d) => d.hr > 0)}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                          <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                          <YAxis domain={[40, 120]} tick={{ fontSize: 10 }} />
                          <Tooltip
                            contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                            formatter={(v: number) => [`${v} bpm`, 'Resting HR']}
                          />
                          <ReferenceLine y={100} stroke="#ef4444" strokeDasharray="3 3" strokeOpacity={0.5} />
                          <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="3 3" strokeOpacity={0.5} />
                          <Line
                            type="monotone"
                            dataKey="hr"
                            stroke="#ef4444"
                            strokeWidth={2}
                            dot={{ r: 3, fill: '#ef4444' }}
                            activeDot={{ r: 5 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Alerts */}
                {(latestHR > 100 || latestHR < 50) && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg">
                    <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
                    <p className="text-xs text-red-700 dark:text-red-400">
                      {latestHR > 100
                        ? 'High resting heart rate detected (over 100 bpm). Consider consulting a healthcare provider.'
                        : 'Low resting heart rate detected (under 50 bpm). This may indicate bradycardia — consult your doctor.'}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-center text-muted-foreground text-sm py-4">
                No heart rate data logged yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* ==================== BLOOD OXYGEN CARD ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Droplets className="h-4 w-4 text-blue-500" />
              Blood Oxygen (SpO2)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {latestSpO2 != null ? (
              <>
                <div className="flex items-baseline gap-1">
                  <span
                    className="text-3xl font-bold"
                    style={{ color: getSpO2Status(latestSpO2).color }}
                  >
                    {latestSpO2}
                  </span>
                  <span className="text-sm text-muted-foreground">%</span>
                  <Badge
                    className="ml-2 text-xs"
                    style={{
                      backgroundColor: `${getSpO2Status(latestSpO2).color}20`,
                      color: getSpO2Status(latestSpO2).color,
                      borderColor: `${getSpO2Status(latestSpO2).color}40`,
                    }}
                    variant="outline"
                  >
                    {getSpO2Status(latestSpO2).status}
                  </Badge>
                </div>

                {/* SpO2 status indicator bar */}
                <div className="relative h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="absolute left-0 top-0 h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, latestSpO2)}%`,
                      backgroundColor: getSpO2Status(latestSpO2).color,
                    }}
                  />
                  <div
                    className="absolute top-0 h-full w-0.5 bg-background"
                    style={{ left: '95%' }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>90%</span>
                  <span className="text-red-500">95% threshold</span>
                  <span>100%</span>
                </div>

                {/* 7-day SpO2 trend */}
                {spo2Trend7d.some((d) => d.spo2 > 0) && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">7-Day SpO2 Trend</p>
                    <div className="h-28">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={spo2Trend7d.filter((d) => d.spo2 > 0)}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                          <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                          <YAxis domain={[88, 100]} tick={{ fontSize: 10 }} />
                          <Tooltip
                            contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                            formatter={(v: number) => [`${v}%`, 'SpO2']}
                          />
                          <ReferenceLine y={95} stroke="#ef4444" strokeDasharray="3 3" strokeOpacity={0.5} />
                          <Line
                            type="monotone"
                            dataKey="spo2"
                            stroke="#3b82f6"
                            strokeWidth={2}
                            dot={{ r: 3, fill: '#3b82f6' }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Alert */}
                {latestSpO2 < 95 && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg">
                    <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
                    <p className="text-xs text-red-700 dark:text-red-400">
                      SpO2 is below 95%. This may indicate low blood oxygen — seek medical attention if persistent.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-center text-muted-foreground text-sm py-4">
                No SpO2 data logged yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* ==================== BLOOD PRESSURE CARD ==================== */}
        {hasBPCondition && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-purple-500" />
                Blood Pressure
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {latestBPSystolic != null && latestBPDiastolic != null ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-purple-600 dark:text-purple-400">
                      {latestBPSystolic}/{latestBPDiastolic}
                    </span>
                    <span className="text-sm text-muted-foreground">mmHg</span>
                    <Badge
                      className="ml-2 text-xs"
                      style={{
                        backgroundColor:
                          getBPCategory(latestBPSystolic, latestBPDiastolic) === 'Normal'
                            ? '#6366f120'
                            : getBPCategory(latestBPSystolic, latestBPDiastolic) === 'Elevated'
                              ? '#f59e0b20'
                              : '#ef444420',
                        color:
                          getBPCategory(latestBPSystolic, latestBPDiastolic) === 'Normal'
                            ? '#6366f1'
                            : getBPCategory(latestBPSystolic, latestBPDiastolic) === 'Elevated'
                              ? '#f59e0b'
                              : '#ef4444',
                        borderColor:
                          getBPCategory(latestBPSystolic, latestBPDiastolic) === 'Normal'
                            ? '#6366f140'
                            : getBPCategory(latestBPSystolic, latestBPDiastolic) === 'Elevated'
                              ? '#f59e0b40'
                              : '#ef444440',
                      }}
                      variant="outline"
                    >
                      {getBPCategory(latestBPSystolic, latestBPDiastolic)}
                    </Badge>
                  </div>

                  {/* BP scale indicator */}
                  <div className="space-y-1">
                    <div className="flex gap-1 h-2 rounded-full overflow-hidden">
                      <div className="flex-1 bg-pink-400" />
                      <div className="flex-1 bg-yellow-400" />
                      <div className="flex-1 bg-orange-400" />
                      <div className="flex-1 bg-red-500" />
                    </div>
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>Normal</span>
                      <span>Elevated</span>
                      <span>High S1</span>
                      <span>High S2</span>
                    </div>
                  </div>

                  {/* 30-day BP trend */}
                  {bpTrend30d.length > 1 && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">30-Day BP Trend</p>
                      <div className="h-36">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={bpTrend30d}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                            <XAxis dataKey="day" tick={{ fontSize: 9 }} interval="preserveStartEnd" />
                            <YAxis domain={[60, 180]} tick={{ fontSize: 10 }} />
                            <Tooltip
                              contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                              formatter={(v: number, name: string) => [
                                `${v} mmHg`,
                                name === 'systolic' ? 'Systolic' : 'Diastolic',
                              ]}
                            />
                            <ReferenceLine y={120} stroke="#f59e0b" strokeDasharray="3 3" strokeOpacity={0.4} label={{ value: '120', fontSize: 9, fill: '#f59e0b' }} />
                            <ReferenceLine y={80} stroke="#f59e0b" strokeDasharray="3 3" strokeOpacity={0.4} label={{ value: '80', fontSize: 9, fill: '#f59e0b' }} />
                            <Line type="monotone" dataKey="systolic" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 2 }} />
                            <Line type="monotone" dataKey="diastolic" stroke="#a78bfa" strokeWidth={2} dot={{ r: 2 }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-center text-muted-foreground text-sm py-4">
                  No blood pressure data logged yet.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* ==================== BLOOD GLUCOSE CARD ==================== */}
        {hasDiabetes && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <ThermometerSun className="h-4 w-4 text-amber-500" />
                Blood Glucose
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {latestGlucoseValue != null ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <span
                      className="text-3xl font-bold"
                      style={{ color: getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color }}
                    >
                      {latestGlucoseValue}
                    </span>
                    <span className="text-sm text-muted-foreground">mg/dL</span>
                    <Badge
                      className="ml-1 text-xs"
                      variant="outline"
                      style={{
                        backgroundColor: `${getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color}20`,
                        color: getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color,
                        borderColor: `${getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color}40`,
                      }}
                    >
                      {latestGlucoseType}
                    </Badge>
                    <Badge
                      className="text-xs"
                      variant="outline"
                      style={{
                        backgroundColor: `${getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color}20`,
                        color: getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color,
                        borderColor: `${getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color}40`,
                      }}
                    >
                      {getGlucoseStatus(latestGlucoseValue, latestGlucoseType).status}
                    </Badge>
                  </div>

                  {/* Safe range indicator */}
                  <div className="relative h-8 rounded-lg overflow-hidden bg-muted">
                    {/* Safe zone highlight */}
                    <div
                      className="absolute top-0 h-full bg-pink-200/50 dark:bg-pink-900/30"
                      style={{
                        left: latestGlucoseType === 'Fasting' ? '38.9%' : '16.7%',
                        width: latestGlucoseType === 'Fasting' ? '16.7%' : '16.7%',
                      }}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-full transition-all duration-500"
                      style={{
                        left: `${Math.min(95, Math.max(2, (latestGlucoseValue / 300) * 100))}%`,
                        backgroundColor: getGlucoseStatus(latestGlucoseValue, latestGlucoseType).color,
                      }}
                    />
                    <div className="absolute bottom-0 left-0 right-0 flex justify-between text-[9px] text-muted-foreground px-1">
                      <span>0</span>
                      {latestGlucoseType === 'Fasting' ? (
                        <>
                          <span className="text-pink-600 font-medium">70-100</span>
                          <span>125</span>
                        </>
                      ) : (
                        <>
                          <span className="text-pink-600 font-medium">70-140</span>
                          <span>199</span>
                        </>
                      )}
                      <span>300</span>
                    </div>
                  </div>

                  {/* 30-day glucose trend */}
                  {glucoseTrend30d.length > 1 && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">30-Day Glucose Trend</p>
                      <div className="h-36">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={glucoseTrend30d}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                            <XAxis dataKey="day" tick={{ fontSize: 9 }} interval="preserveStartEnd" />
                            <YAxis domain={[40, 250]} tick={{ fontSize: 10 }} />
                            <Tooltip
                              contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                              formatter={(v: number) => [`${v} mg/dL`, 'Glucose']}
                            />
                            {/* Safe range area */}
                            <ReferenceArea
                              y1={70}
                              y2={140}
                              fill="#6366f1"
                              fillOpacity={0.08}
                              stroke="none"
                            />
                            <ReferenceLine y={100} stroke="#6366f1" strokeDasharray="3 3" strokeOpacity={0.4} />
                            <ReferenceLine y={140} stroke="#f59e0b" strokeDasharray="3 3" strokeOpacity={0.4} />
                            <Line
                              type="monotone"
                              dataKey="glucose"
                              stroke="#f59e0b"
                              strokeWidth={2}
                              dot={{ r: 2, fill: '#f59e0b' }}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-center text-muted-foreground text-sm py-4">
                  No blood glucose data logged yet.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* ==================== RESPIRATORY RATE CARD ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Wind className="h-4 w-4 text-teal-500" />
              Respiratory Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            {latestRespRate != null ? (
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-baseline gap-1">
                    <span
                      className="text-3xl font-bold"
                      style={{ color: getRespiratoryRateStatus(latestRespRate).color }}
                    >
                      {latestRespRate}
                    </span>
                    <span className="text-sm text-muted-foreground">breaths/min</span>
                  </div>
                  <Badge
                    className="mt-1 text-xs"
                    variant="outline"
                    style={{
                      backgroundColor: `${getRespiratoryRateStatus(latestRespRate).color}20`,
                      color: getRespiratoryRateStatus(latestRespRate).color,
                      borderColor: `${getRespiratoryRateStatus(latestRespRate).color}40`,
                    }}
                  >
                    {getRespiratoryRateStatus(latestRespRate).status}
                  </Badge>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>Normal range</p>
                  <p className="text-base font-semibold text-pink-600">12 – 20</p>
                </div>
              </div>
            ) : (
              <p className="text-center text-muted-foreground text-sm py-4">
                No respiratory rate data logged yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* ==================== VO2 MAX CARD ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Gauge className="h-4 w-4 text-cyan-500" />
              VO2 Max
            </CardTitle>
          </CardHeader>
          <CardContent>
            {latestVO2 != null ? (
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-cyan-600 dark:text-cyan-400">
                      {latestVO2}
                    </span>
                    <span className="text-sm text-muted-foreground">mL/kg/min</span>
                  </div>
                  <Badge
                    className="mt-1 text-xs"
                    variant="outline"
                    style={{
                      backgroundColor:
                        getVO2MaxLevel(latestVO2, gender) === 'Superior' || getVO2MaxLevel(latestVO2, gender) === 'Excellent'
                          ? '#6366f120'
                          : getVO2MaxLevel(latestVO2, gender) === 'Good'
                            ? '#3b82f620'
                            : getVO2MaxLevel(latestVO2, gender) === 'Fair'
                              ? '#f59e0b20'
                              : '#ef444420',
                      color:
                        getVO2MaxLevel(latestVO2, gender) === 'Superior' || getVO2MaxLevel(latestVO2, gender) === 'Excellent'
                          ? '#6366f1'
                          : getVO2MaxLevel(latestVO2, gender) === 'Good'
                            ? '#3b82f6'
                            : getVO2MaxLevel(latestVO2, gender) === 'Fair'
                              ? '#f59e0b'
                              : '#ef4444',
                      borderColor:
                        getVO2MaxLevel(latestVO2, gender) === 'Superior' || getVO2MaxLevel(latestVO2, gender) === 'Excellent'
                          ? '#6366f140'
                          : getVO2MaxLevel(latestVO2, gender) === 'Good'
                            ? '#3b82f640'
                            : getVO2MaxLevel(latestVO2, gender) === 'Fair'
                              ? '#f59e0b40'
                              : '#ef444440',
                    }}
                  >
                    {getVO2MaxLevel(latestVO2, gender)}
                  </Badge>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>Fitness Level</p>
                  <div className="flex flex-col gap-0.5 mt-1">
                    {['Poor', 'Fair', 'Good', 'Excellent', 'Superior'].map((level) => (
                      <div
                        key={level}
                        className="flex items-center gap-1"
                      >
                        <div
                          className="w-2 h-2 rounded-full"
                          style={{
                            backgroundColor:
                              getVO2MaxLevel(latestVO2, gender) === level
                                ? level === 'Superior' || level === 'Excellent'
                                  ? '#6366f1'
                                  : level === 'Good'
                                    ? '#3b82f6'
                                    : level === 'Fair'
                                      ? '#f59e0b'
                                      : '#ef4444'
                                : '#d1d5db',
                          }}
                        />
                        <span
                          className={
                            getVO2MaxLevel(latestVO2, gender) === level
                              ? 'font-medium text-foreground'
                              : ''
                          }
                        >
                          {level}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-center text-muted-foreground text-sm py-4">
                No VO2 Max data logged yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* ==================== VITALS LOG HISTORY ==================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="h-4 w-4" />
              Vitals History
            </CardTitle>
          </CardHeader>
          <CardContent>
            {sortedLogs.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-4">
                No vitals logged yet. Tap &quot;Log Vitals&quot; to start tracking.
              </p>
            ) : (
              <ScrollArea className="max-h-96">
                <div className="space-y-2">
                  {sortedLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-lg bg-muted/50 hover:bg-muted/70 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                            <Clock className="h-3 w-3" />
                            <span>
                              {new Date(log.timestamp).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}{' '}
                              {new Date(log.timestamp).toLocaleTimeString('en-US', {
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                            {log.heartRateResting != null && (
                              <span className="flex items-center gap-1">
                                <Heart className="h-3 w-3 text-red-500" />
                                <span style={{ color: getHRColor(log.heartRateResting) }}>
                                  {log.heartRateResting} bpm
                                </span>
                                {log.heartRateActive != null && (
                                  <span className="text-muted-foreground">
                                    / {log.heartRateActive} active
                                  </span>
                                )}
                              </span>
                            )}
                            {log.spo2 != null && (
                              <span className="flex items-center gap-1">
                                <Droplets className="h-3 w-3 text-blue-500" />
                                <span style={{ color: getSpO2Status(log.spo2).color }}>
                                  {log.spo2}%
                                </span>
                              </span>
                            )}
                            {log.bpSystolic != null && log.bpDiastolic != null && (
                              <span className="flex items-center gap-1">
                                <Activity className="h-3 w-3 text-purple-500" />
                                {log.bpSystolic}/{log.bpDiastolic} mmHg
                              </span>
                            )}
                            {log.bloodGlucose != null && (
                              <span className="flex items-center gap-1">
                                <ThermometerSun className="h-3 w-3 text-amber-500" />
                                <span style={{ color: getGlucoseStatus(log.bloodGlucose, log.bloodGlucoseType ?? 'Fasting').color }}>
                                  {log.bloodGlucose} mg/dL
                                </span>
                                <span className="text-muted-foreground text-xs">
                                  ({log.bloodGlucoseType ?? 'Fasting'})
                                </span>
                              </span>
                            )}
                            {log.respiratoryRate != null && (
                              <span className="flex items-center gap-1">
                                <Wind className="h-3 w-3 text-teal-500" />
                                <span style={{ color: getRespiratoryRateStatus(log.respiratoryRate).color }}>
                                  {log.respiratoryRate}/min
                                </span>
                              </span>
                            )}
                            {log.vo2Max != null && (
                              <span className="flex items-center gap-1">
                                <Gauge className="h-3 w-3 text-cyan-500" />
                                {log.vo2Max} VO2
                              </span>
                            )}
                            {log.floorsClimbed != null && (
                              <span className="flex items-center gap-1">
                                <Building2 className="h-3 w-3 text-slate-500" />
                                {log.floorsClimbed} floors
                              </span>
                            )}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive shrink-0 ml-2"
                          onClick={() => removeVitalsLog(log.id)}
                          aria-label="Delete vitals log"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// Clock icon component used in the history list
function Clock({ className }: { className?: string }) {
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
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}
