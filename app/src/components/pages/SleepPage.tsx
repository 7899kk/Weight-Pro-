'use client';

import React, { useState, useMemo } from 'react';
import { useAppStore } from '@/stores/app-store';
import { calculateSleepQuality } from '@/lib/health-calculations';
import type { SleepLog } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  ArrowLeft,
  Moon,
  Sun,
  Trash2,
  Plus,
  Clock,
  BedDouble,
  AlarmClock,
  Brain,
  Eye,
  Wind,
  Lightbulb,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export default function SleepPage() {
  const {
    sleepLogs,
    dailyGoals,
    addSleepLog,
    removeSleepLog,
    goBack,
  } = useAppStore();

  const [bedtime, setBedtime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [deepHours, setDeepHours] = useState('');
  const [remHours, setRemHours] = useState('');
  const [lightHours, setLightHours] = useState('');
  const [awakeHours, setAwakeHours] = useState('0');
  const [showTips, setShowTips] = useState(false);
  const [showLogForm, setShowLogForm] = useState(false);

  const sleepGoal = dailyGoals?.sleepGoalHours ?? 8;
  const today = new Date().toISOString().split('T')[0];

  // Last night's sleep
  const lastNightSleep = useMemo(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    const recentLogs = sleepLogs.filter(
      (s) => s.date === today || s.date === yesterdayStr
    );
    if (recentLogs.length === 0) return null;
    return recentLogs.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    )[0];
  }, [sleepLogs, today]);

  const lastNightHours = lastNightSleep?.totalHours ?? 0;
  const lastNightMinutes = Math.round((lastNightHours % 1) * 60);
  const lastNightWholeHours = Math.floor(lastNightHours);

  // Sleep quality with color
  const lastNightQuality = lastNightSleep?.quality ?? 0;
  const qualityColor = useMemo(() => {
    if (lastNightQuality > 70) return '#6366f1';
    if (lastNightQuality >= 50) return '#f59e0b';
    return '#ef4444';
  }, [lastNightQuality]);

  const qualityLabel = useMemo(() => {
    if (lastNightQuality > 70) return 'Good';
    if (lastNightQuality >= 50) return 'Fair';
    return 'Poor';
  }, [lastNightQuality]);

  // Sleep breakdown percentages
  const sleepBreakdown = useMemo(() => {
    if (!lastNightSleep || lastNightSleep.totalHours <= 0) {
      return { deep: 0, rem: 0, light: 0, awake: 0 };
    }
    const total = lastNightSleep.totalHours;
    return {
      deep: Math.round((lastNightSleep.deepHours / total) * 100),
      rem: Math.round((lastNightSleep.remHours / total) * 100),
      light: Math.round((lastNightSleep.lightHours / total) * 100),
      awake: Math.round(lastNightSleep.awakeHours * 60), // in minutes
    };
  }, [lastNightSleep]);

  // Sleep goal progress ring
  const sleepGoalPercent = Math.min(100, (lastNightHours / sleepGoal) * 100);

  // Sleep debt tracker
  const sleepDebt = useMemo(() => {
    let debt = 0;
    for (let i = 1; i <= 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const log = sleepLogs.find((s) => s.date === dateStr);
      const hours = log?.totalHours ?? 0;
      if (hours > 0 && hours < sleepGoal) {
        debt += sleepGoal - hours;
      }
    }
    return Math.round(debt * 10) / 10;
  }, [sleepLogs, sleepGoal]);

  // Weekly sleep consistency chart data
  const weeklyData = useMemo(() => {
    const days: { day: string; hours: number; quality: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const log = sleepLogs.find((s) => s.date === dateStr);
      days.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short' }),
        hours: log?.totalHours ?? 0,
        quality: log?.quality ?? 0,
      });
    }
    return days;
  }, [sleepLogs]);

  // Bedtime consistency score
  const bedtimeConsistency = useMemo(() => {
    const recentLogs = sleepLogs.slice(-7);
    if (recentLogs.length < 2) return null;

    const bedtimes = recentLogs.map((log) => {
      const [h, m] = log.bedtime.split(':').map(Number);
      return h + m / 60;
    });

    const avg = bedtimes.reduce((s, b) => s + b, 0) / bedtimes.length;
    const variance =
      bedtimes.reduce((s, b) => s + Math.pow(b - avg, 2), 0) / bedtimes.length;
    const stdDev = Math.sqrt(variance);

    // Lower std dev = more consistent. Map: 0 stdDev = 100, 2+ stdDev = 0
    const score = Math.max(0, Math.min(100, Math.round(100 - stdDev * 50)));
    return score;
  }, [sleepLogs]);

  // Calculate total hours from bedtime/wake time
  const calculateTotalHours = (bed: string, wake: string): number => {
    const [bedH, bedM] = bed.split(':').map(Number);
    const [wakeH, wakeM] = wake.split(':').map(Number);
    let bedMinutes = bedH * 60 + bedM;
    let wakeMinutes = wakeH * 60 + wakeM;
    if (wakeMinutes <= bedMinutes) wakeMinutes += 24 * 60;
    return (wakeMinutes - bedMinutes) / 60;
  };

  // Handle sleep log
  const handleLogSleep = () => {
    const total = calculateTotalHours(bedtime, wakeTime);
    const deep = deepHours ? parseFloat(deepHours) : 0;
    const rem = remHours ? parseFloat(remHours) : 0;
    const light = lightHours ? parseFloat(lightHours) : 0;
    const awake = awakeHours ? parseFloat(awakeHours) : 0;

    const quality = calculateSleepQuality(total, deep, rem, awake);

    const log: SleepLog = {
      id: crypto.randomUUID(),
      date: today,
      totalHours: Math.round(total * 100) / 100,
      deepHours: deep,
      remHours: rem,
      lightHours: light,
      awakeHours: awake,
      quality: Math.round(quality),
      bedtime,
      wakeTime,
    };

    addSleepLog(log);
    setShowLogForm(false);
    setDeepHours('');
    setRemHours('');
    setLightHours('');
    setAwakeHours('0');
  };

  // AI Sleep Tips
  const sleepTips = [
    '🌙 Maintain a consistent sleep schedule — go to bed and wake up at the same time daily.',
    '📱 Avoid screens (blue light) at least 1 hour before bedtime.',
    '🌡️ Keep your bedroom cool (18-22°C / 65-72°F) and dark.',
    '☕ Avoid caffeine at least 6 hours before bed.',
    '🍽️ Don\'t eat heavy meals 2-3 hours before sleeping.',
    '🧘 Try relaxation techniques: deep breathing, meditation, or gentle stretching.',
    '🏃 Exercise regularly but finish at least 3 hours before bedtime.',
    '🛏️ Use your bed only for sleep — avoid working or watching TV in bed.',
    '💧 Stay hydrated but limit fluids right before bed.',
    '📖 Create a wind-down routine: reading, soft music, or a warm bath.',
  ];

  // Sorted logs for display
  const displayLogs = useMemo(
    () =>
      [...sleepLogs].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      ),
    [sleepLogs]
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center gap-3 p-4">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Sleep Tracker</h1>
          <Moon className="h-5 w-5 ml-auto text-indigo-400" />
        </div>
      </div>

      <div className="p-4 space-y-4 pb-24 max-w-lg mx-auto">
        {/* Last Night's Sleep Summary */}
        <Card>
          <CardContent className="p-6">
            <div className="text-center">
              <p className="text-sm text-muted-foreground mb-2">Last Night&apos;s Sleep</p>
              <div className="flex items-baseline justify-center gap-1">
                <span className="text-5xl font-bold">{lastNightWholeHours}</span>
                <span className="text-xl text-muted-foreground">h</span>
                <span className="text-5xl font-bold">{lastNightMinutes}</span>
                <span className="text-xl text-muted-foreground">m</span>
              </div>

              {/* Sleep Quality Score */}
              <div className="mt-4">
                <div className="flex items-center justify-center gap-2">
                  <span className="text-sm text-muted-foreground">Sleep Quality</span>
                  <span
                    className="text-2xl font-bold"
                    style={{ color: qualityColor }}
                  >
                    {lastNightQuality}/100
                  </span>
                </div>
                <span
                  className="text-sm font-medium"
                  style={{ color: qualityColor }}
                >
                  {qualityLabel}
                </span>
              </div>
            </div>

            {/* Sleep Breakdown */}
            {lastNightSleep && lastNightSleep.totalHours > 0 && (
              <div className="mt-4">
                <div className="flex rounded-full overflow-hidden h-3">
                  {sleepBreakdown.deep > 0 && (
                    <div
                      className="bg-indigo-600 transition-all duration-500"
                      style={{ width: `${sleepBreakdown.deep}%` }}
                      title={`Deep: ${sleepBreakdown.deep}%`}
                    />
                  )}
                  {sleepBreakdown.rem > 0 && (
                    <div
                      className="bg-purple-500 transition-all duration-500"
                      style={{ width: `${sleepBreakdown.rem}%` }}
                      title={`REM: ${sleepBreakdown.rem}%`}
                    />
                  )}
                  {sleepBreakdown.light > 0 && (
                    <div
                      className="bg-sky-400 transition-all duration-500"
                      style={{ width: `${sleepBreakdown.light}%` }}
                      title={`Light: ${sleepBreakdown.light}%`}
                    />
                  )}
                </div>
                <div className="flex justify-between mt-2 text-xs">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-indigo-600 inline-block" />
                    Deep {sleepBreakdown.deep}%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-purple-500 inline-block" />
                    REM {sleepBreakdown.rem}%
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                    Light {sleepBreakdown.light}%
                  </span>
                  <span className="flex items-center gap-1">
                    <Eye className="h-3 w-3 text-amber-500" />
                    {sleepBreakdown.awake}m
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Sleep Goal Progress Ring */}
        <Card>
          <CardContent className="p-6 flex items-center justify-center gap-8">
            <div className="relative">
              <svg width="120" height="120" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-muted/20"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 50}`}
                  strokeDashoffset={`${2 * Math.PI * 50 * (1 - sleepGoalPercent / 100)}`}
                  transform="rotate(-90 60 60)"
                  style={{ transition: 'stroke-dashoffset 0.8s ease-in-out' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Moon className="h-4 w-4 text-indigo-400 mb-1" />
                <span className="text-lg font-bold">{lastNightHours.toFixed(1)}h</span>
                <span className="text-xs text-muted-foreground">/ {sleepGoal}h</span>
              </div>
            </div>
            <div className="space-y-2">
              <div>
                <p className="text-sm text-muted-foreground">Goal</p>
                <p className="text-lg font-semibold">{sleepGoal} hours</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Progress</p>
                <p className="text-lg font-semibold" style={{ color: '#6366f1' }}>
                  {Math.round(sleepGoalPercent)}%
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Sleep Debt Tracker */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-500" />
                <span className="text-sm font-medium">Sleep Debt (7 days)</span>
              </div>
              <span
                className={`text-lg font-bold ${
                  sleepDebt > 0 ? 'text-red-500' : 'text-pink-500'
                }`}
              >
                {sleepDebt > 0 ? `-${sleepDebt}h` : '0h'}
              </span>
            </div>
            {sleepDebt > 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                You&apos;re {sleepDebt} hours behind your sleep goal this week. Try getting
                to bed earlier to recover.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Bedtime Consistency Score */}
        {bedtimeConsistency !== null && (
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BedDouble className="h-4 w-4 text-indigo-400" />
                  <span className="text-sm font-medium">Bedtime Consistency</span>
                </div>
                <span
                  className="text-lg font-bold"
                  style={{
                    color:
                      bedtimeConsistency > 70
                        ? '#6366f1'
                        : bedtimeConsistency >= 50
                          ? '#f59e0b'
                          : '#ef4444',
                  }}
                >
                  {bedtimeConsistency}/100
                </span>
              </div>
              <Progress
                value={bedtimeConsistency}
                className="h-2 mt-2"
              />
              <p className="text-xs text-muted-foreground mt-1">
                {bedtimeConsistency > 70
                  ? 'Great! Your bedtime is very consistent.'
                  : bedtimeConsistency >= 50
                    ? 'Fair consistency. Try to keep a more regular schedule.'
                    : 'Irregular bedtime. Consistent sleep times improve sleep quality.'}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Weekly Sleep Consistency Chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Weekly Sleep</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis
                    domain={[0, 12]}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v: number) => `${v}h`}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                    formatter={(value: number, name: string) => [
                      name === 'hours' ? `${value.toFixed(1)}h` : `${value}/100`,
                      name === 'hours' ? 'Sleep' : 'Quality',
                    ]}
                  />
                  <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                    {weeklyData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.hours >= sleepGoal
                            ? '#6366f1'
                            : entry.hours >= sleepGoal * 0.8
                              ? '#f59e0b'
                              : entry.hours > 0
                                ? '#ef4444'
                                : '#e5e7eb'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-center gap-4 mt-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-pink-500 inline-block" />
                Goal met
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                Close
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
                Below goal
              </span>
            </div>
          </CardContent>
        </Card>

        {/* AI Sleep Tips */}
        {lastNightQuality < 70 && lastNightQuality > 0 && (
          <Card className="border-amber-200 dark:border-amber-900">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <Lightbulb className="h-4 w-4" />
                AI Sleep Tips
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                className="w-full mb-2"
                onClick={() => setShowTips(!showTips)}
              >
                {showTips ? (
                  <ChevronUp className="h-4 w-4 mr-2" />
                ) : (
                  <ChevronDown className="h-4 w-4 mr-2" />
                )}
                {showTips ? 'Hide Tips' : 'Show Sleep Improvement Tips'}
              </Button>
              {showTips && (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {sleepTips.map((tip, idx) => (
                    <p
                      key={idx}
                      className="text-sm text-muted-foreground p-2 bg-muted/50 rounded-lg"
                    >
                      {tip}
                    </p>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Manual Sleep Log */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle
              className="text-base flex items-center gap-2 cursor-pointer"
              onClick={() => setShowLogForm(!showLogForm)}
            >
              <Plus className="h-4 w-4" />
              Log Sleep
              <span className="ml-auto text-sm text-muted-foreground">
                {showLogForm ? '▲' : '▼'}
              </span>
            </CardTitle>
          </CardHeader>
          {showLogForm && (
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm flex items-center gap-1">
                    <BedDouble className="h-3 w-3" />
                    Bedtime
                  </Label>
                  <Input
                    type="time"
                    value={bedtime}
                    onChange={(e) => setBedtime(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-sm flex items-center gap-1">
                    <AlarmClock className="h-3 w-3" />
                    Wake Time
                  </Label>
                  <Input
                    type="time"
                    value={wakeTime}
                    onChange={(e) => setWakeTime(e.target.value)}
                  />
                </div>
              </div>

              <div className="text-center text-sm text-muted-foreground bg-muted/50 p-2 rounded-lg">
                Total: {calculateTotalHours(bedtime, wakeTime).toFixed(1)} hours
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Brain className="h-3 w-3 text-indigo-500" />
                    Deep (hours)
                  </Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 1.5"
                    value={deepHours}
                    onChange={(e) => setDeepHours(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Eye className="h-3 w-3 text-purple-500" />
                    REM (hours)
                  </Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 1.5"
                    value={remHours}
                    onChange={(e) => setRemHours(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Wind className="h-3 w-3 text-sky-400" />
                    Light (hours)
                  </Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 4.0"
                    value={lightHours}
                    onChange={(e) => setLightHours(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs flex items-center gap-1">
                    <Sun className="h-3 w-3 text-amber-500" />
                    Awake (hours)
                  </Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="0"
                    value={awakeHours}
                    onChange={(e) => setAwakeHours(e.target.value)}
                  />
                </div>
              </div>

              <Button
                onClick={handleLogSleep}
                className="w-full"
                style={{ backgroundColor: '#6366f1' }}
              >
                <Moon className="h-4 w-4 mr-2" />
                Log Sleep
              </Button>
            </CardContent>
          )}
        </Card>

        {/* Sleep Log History */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Sleep History</CardTitle>
          </CardHeader>
          <CardContent>
            {displayLogs.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-4">
                No sleep logs yet. Start tracking above!
              </p>
            ) : (
              <ScrollArea className="max-h-96">
                <div className="space-y-2">
                  {displayLogs.map((log) => {
                    const qColor =
                      log.quality > 70
                        ? '#6366f1'
                        : log.quality >= 50
                          ? '#f59e0b'
                          : '#ef4444';
                    return (
                      <div
                        key={log.id}
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted/70 transition-colors"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">
                              {Math.floor(log.totalHours)}h{' '}
                              {Math.round((log.totalHours % 1) * 60)}m
                            </span>
                            <span
                              className="text-xs font-medium"
                              style={{ color: qColor }}
                            >
                              Quality: {log.quality}/100
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                            <span>
                              {new Date(log.date).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                            <span className="flex items-center gap-1">
                              <BedDouble className="h-3 w-3" />
                              {log.bedtime}
                            </span>
                            <span className="flex items-center gap-1">
                              <AlarmClock className="h-3 w-3" />
                              {log.wakeTime}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                            <span className="text-indigo-500">Deep: {log.deepHours}h</span>
                            <span className="text-purple-500">REM: {log.remHours}h</span>
                            <span className="text-sky-500">Light: {log.lightHours}h</span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive shrink-0"
                          onClick={() => removeSleepLog(log.id)}
                          aria-label="Delete sleep log"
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
      </div>
    </div>
  );
}
