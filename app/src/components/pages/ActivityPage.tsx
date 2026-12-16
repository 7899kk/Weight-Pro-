'use client';

import React, { useState, useMemo } from 'react';
import { useAppStore } from '@/stores/app-store';
import { calculateCaloriesFromMET, stepsToCalories, stepsToDistance } from '@/lib/health-calculations';
import { metValues, exerciseTypes } from '@/lib/food-database';
import type { WorkoutLog } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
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
  Footprints,
  Flame,
  MapPin,
  Timer,
  Trash2,
  Plus,
  Trophy,
  Zap,
  ChevronLeft,
  ChevronRight,
  Building2,
  Dumbbell,
} from 'lucide-react';

export default function ActivityPage() {
  const {
    workoutLogs,
    todaySteps,
    dailyGoals,
    bodyStats,
    addWorkoutLog,
    removeWorkoutLog,
    setTodaySteps,
    goBack,
    navigateTo,
  } = useAppStore();

  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  const [duration, setDuration] = useState('');
  const [stepInput, setStepInput] = useState('');
  const [heatmapMonth, setHeatmapMonth] = useState(() => {
    const now = new Date();
    return { month: now.getMonth(), year: now.getFullYear() };
  });

  const stepGoal = dailyGoals?.stepGoal ?? 10000;
  const weightKg = bodyStats?.currentWeight ?? 70;
  const heightCm = bodyStats?.height ?? 170;

  // Today's workout calories
  const today = new Date().toISOString().split('T')[0];
  const todayWorkouts = useMemo(
    () => workoutLogs.filter((w) => w.date === today),
    [workoutLogs, today]
  );
  const todayActiveCalories = useMemo(
    () => todayWorkouts.reduce((s, w) => s + w.caloriesBurned, 0) + stepsToCalories(todaySteps, weightKg),
    [todayWorkouts, todaySteps, weightKg]
  );
  const todayActiveMinutes = useMemo(
    () => todayWorkouts.reduce((s, w) => s + w.durationMinutes, 0),
    [todayWorkouts]
  );
  const todayDistance = useMemo(
    () => stepsToDistance(todaySteps, heightCm),
    [todaySteps, heightCm]
  );
  const todayFloors = useMemo(
    () => todayWorkouts.reduce((s, w) => s + (w.distance ? Math.floor(w.distance / 305) : 0), 0),
    [todayWorkouts]
  );

  // Steps ring percentage
  const stepPercent = Math.min(100, (todaySteps / stepGoal) * 100);

  // Handle manual step input
  const handleSetSteps = () => {
    const steps = parseInt(stepInput, 10);
    if (!isNaN(steps) && steps >= 0) {
      setTodaySteps(steps);
      setStepInput('');
    }
  };

  // Handle workout log
  const handleLogWorkout = () => {
    if (!selectedExercise || !duration) return;
    const dur = parseInt(duration, 10);
    if (dur <= 0) return;

    const exType = exerciseTypes.find((e) => e.name === selectedExercise);
    const met = exType?.met ?? metValues[selectedExercise] ?? 3.5;
    const calories = Math.round(calculateCaloriesFromMET(met, weightKg, dur));

    const log: WorkoutLog = {
      id: crypto.randomUUID(),
      date: today,
      type: selectedExercise,
      durationMinutes: dur,
      caloriesBurned: calories,
    };
    addWorkoutLog(log);
    setSelectedExercise(null);
    setDuration('');
  };

  // Weekly workout summary data (last 7 days)
  const weeklyData = useMemo(() => {
    const days: { day: string; minutes: number; calories: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayWorkouts = workoutLogs.filter((w) => w.date === dateStr);
      const minutes = dayWorkouts.reduce((s, w) => s + w.durationMinutes, 0);
      days.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short' }),
        minutes,
        calories: dayWorkouts.reduce((s, w) => s + w.caloriesBurned, 0),
      });
    }
    return days;
  }, [workoutLogs]);

  // Monthly activity heatmap data
  const heatmapData = useMemo(() => {
    const { month, year } = heatmapMonth;
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDayOfWeek = firstDay.getDay();

    const days: { date: string; level: number; day: number; isCurrentMonth: boolean }[] = [];

    // Fill in blanks for days before the first
    for (let i = 0; i < startDayOfWeek; i++) {
      days.push({ date: '', level: 0, day: 0, isCurrentMonth: false });
    }

    for (let d = 1; d <= lastDay.getDate(); d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayWorkouts = workoutLogs.filter((w) => w.date === dateStr);
      const minutes = dayWorkouts.reduce((s, w) => s + w.durationMinutes, 0);

      let level = 0;
      if (minutes > 0) level = 1;
      if (minutes >= 15) level = 2;
      if (minutes >= 30) level = 3;
      if (minutes >= 60) level = 4;

      days.push({ date: dateStr, level, day: d, isCurrentMonth: true });
    }

    return days;
  }, [workoutLogs, heatmapMonth]);

  // Heatmap navigation
  const handlePrevMonth = () => {
    setHeatmapMonth((prev) => {
      const m = prev.month === 0 ? 11 : prev.month - 1;
      const y = prev.month === 0 ? prev.year - 1 : prev.year;
      return { month: m, year: y };
    });
  };
  const handleNextMonth = () => {
    setHeatmapMonth((prev) => {
      const m = prev.month === 11 ? 0 : prev.month + 1;
      const y = prev.month === 11 ? prev.year + 1 : prev.year;
      return { month: m, year: y };
    });
  };

  // Personal records
  const personalRecords = useMemo(() => {
    if (workoutLogs.length === 0) return { mostSteps: todaySteps, longestWorkout: 0, mostCalories: 0 };

    const mostCalories = Math.max(...workoutLogs.map((w) => w.caloriesBurned), 0);
    const longestWorkout = Math.max(...workoutLogs.map((w) => w.durationMinutes), 0);
    const mostSteps = todaySteps; // Since we only track today's steps

    return { mostSteps, longestWorkout, mostCalories };
  }, [workoutLogs, todaySteps]);

  // Consecutive active days streak
  const activeStreak = useMemo(() => {
    let streak = 0;
    const todayDate = new Date();

    for (let i = 0; i < 365; i++) {
      const d = new Date(todayDate);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayWorkouts = workoutLogs.filter((w) => w.date === dateStr);
      const hasSteps = i === 0 ? todaySteps > 0 : false;

      if (dayWorkouts.length > 0 || hasSteps) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }
    return streak;
  }, [workoutLogs, todaySteps]);

  // Sorted workout logs for display
  const displayLogs = useMemo(
    () =>
      [...workoutLogs].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      ),
    [workoutLogs]
  );

  // Heatmap colors
  const heatmapColors = ['bg-muted/30', 'bg-pink-200 dark:bg-pink-900', 'bg-pink-400 dark:bg-pink-700', 'bg-pink-500 dark:bg-pink-600', 'bg-pink-600 dark:bg-pink-500'];

  const monthName = new Date(heatmapMonth.year, heatmapMonth.month).toLocaleString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center gap-3 p-4">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Activity Tracker</h1>
          <Flame className="h-5 w-5 ml-auto text-orange-500" />
        </div>
      </div>

      <div className="p-4 space-y-4 pb-24 max-w-lg mx-auto">
        {/* Steps Ring */}
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-center">
              <div className="relative">
                <svg width="180" height="180" viewBox="0 0 180 180">
                  {/* Background circle */}
                  <circle
                    cx="90"
                    cy="90"
                    r="75"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="12"
                    className="text-muted/20"
                  />
                  {/* Progress circle */}
                  <circle
                    cx="90"
                    cy="90"
                    r="75"
                    fill="none"
                    stroke="#6366f1"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 75}`}
                    strokeDashoffset={`${2 * Math.PI * 75 * (1 - stepPercent / 100)}`}
                    transform="rotate(-90 90 90)"
                    style={{ transition: 'stroke-dashoffset 0.8s ease-in-out' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <Footprints className="h-6 w-6 text-pink-500 mb-1" />
                  <span className="text-3xl font-bold">{todaySteps.toLocaleString()}</span>
                  <span className="text-xs text-muted-foreground">
                    / {stepGoal.toLocaleString()} steps
                  </span>
                  <span className="text-sm font-semibold mt-1" style={{ color: '#6366f1' }}>
                    {Math.round(stepPercent)}%
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Strength training entry */}
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center bg-[#6366f1]/10">
              <Dumbbell className="h-5 w-5 text-[#6366f1]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">Strength Training</p>
              <p className="text-xs text-muted-foreground">Sets, PRs, rest timer</p>
            </div>
            <Button size="sm" onClick={() => navigateTo('gym')} className="rounded-xl text-white" style={{ backgroundColor: '#6366f1' }}>
              Open
            </Button>
          </CardContent>
        </Card>

        {/* Today's Stats */}
        <div className="grid grid-cols-4 gap-2">
          <Card className="py-2">
            <CardContent className="p-2 text-center">
              <Footprints className="h-4 w-4 mx-auto mb-1 text-pink-500" />
              <p className="text-lg font-bold">{todaySteps.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground">Steps</p>
            </CardContent>
          </Card>
          <Card className="py-2">
            <CardContent className="p-2 text-center">
              <MapPin className="h-4 w-4 mx-auto mb-1 text-blue-500" />
              <p className="text-lg font-bold">{(todayDistance / 1000).toFixed(1)}</p>
              <p className="text-xs text-muted-foreground">km</p>
            </CardContent>
          </Card>
          <Card className="py-2">
            <CardContent className="p-2 text-center">
              <Flame className="h-4 w-4 mx-auto mb-1 text-orange-500" />
              <p className="text-lg font-bold">{todayActiveCalories}</p>
              <p className="text-xs text-muted-foreground">Cal</p>
            </CardContent>
          </Card>
          <Card className="py-2">
            <CardContent className="p-2 text-center">
              <Building2 className="h-4 w-4 mx-auto mb-1 text-purple-500" />
              <p className="text-lg font-bold">{todayFloors}</p>
              <p className="text-xs text-muted-foreground">Floors</p>
            </CardContent>
          </Card>
        </div>

        {/* Manual Step Input */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Label htmlFor="step-input" className="text-sm">Set Step Count</Label>
                <Input
                  id="step-input"
                  type="number"
                  placeholder="Enter steps"
                  value={stepInput}
                  onChange={(e) => setStepInput(e.target.value)}
                />
              </div>
              <Button
                onClick={handleSetSteps}
                className="shrink-0"
                style={{ backgroundColor: '#6366f1' }}
                disabled={!stepInput || parseInt(stepInput, 10) < 0}
              >
                Set
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Quick Workout Logger */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Quick Workout Logger
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              {exerciseTypes.map((ex) => (
                <button
                  key={ex.name}
                  onClick={() => setSelectedExercise(ex.name)}
                  className={`flex flex-col items-center gap-1 p-2 rounded-lg border text-center transition-all hover:scale-105 ${
                    selectedExercise === ex.name
                      ? 'border-pink-500 bg-pink-50 dark:bg-pink-950/30 ring-2 ring-pink-500/30'
                      : 'border-border hover:border-pink-300'
                  }`}
                  aria-label={`Select ${ex.name}`}
                >
                  <span className="text-xl">{ex.icon}</span>
                  <span className="text-xs leading-tight">{ex.name}</span>
                </button>
              ))}
            </div>

            {selectedExercise && (
              <div className="flex items-end gap-2 pt-2">
                <div className="flex-1">
                  <Label className="text-sm">Duration (minutes)</Label>
                  <Input
                    type="number"
                    placeholder="e.g. 30"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    min="1"
                  />
                </div>
                <Button
                  onClick={handleLogWorkout}
                  className="shrink-0"
                  style={{ backgroundColor: '#6366f1' }}
                  disabled={!duration || parseInt(duration, 10) <= 0}
                >
                  <Timer className="h-4 w-4 mr-1" />
                  Log
                </Button>
              </div>
            )}

            {selectedExercise && duration && parseInt(duration, 10) > 0 && (
              <div className="text-center p-2 bg-muted/50 rounded-lg text-sm">
                <span className="text-muted-foreground">Estimated burn: </span>
                <span className="font-bold text-orange-500">
                  {Math.round(
                    calculateCaloriesFromMET(
                      exerciseTypes.find((e) => e.name === selectedExercise)?.met ?? 3.5,
                      weightKg,
                      parseInt(duration, 10)
                    )
                  )}{' '}
                  cal
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Weekly Workout Summary */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Weekly Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                    formatter={(value: number, name: string) => [
                      name === 'minutes' ? `${value} min` : `${value} cal`,
                      name === 'minutes' ? 'Active Minutes' : 'Calories',
                    ]}
                  />
                  <Bar dataKey="minutes" radius={[4, 4, 0, 0]}>
                    {weeklyData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={entry.minutes > 0 ? '#6366f1' : '#e5e7eb'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground mt-1 px-2">
              <span>Total: {weeklyData.reduce((s, d) => s + d.minutes, 0)} min</span>
              <span>Avg: {Math.round(weeklyData.reduce((s, d) => s + d.minutes, 0) / 7)} min/day</span>
            </div>
          </CardContent>
        </Card>

        {/* Monthly Activity Heatmap */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Activity Heatmap</CardTitle>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handlePrevMonth}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm font-medium min-w-[120px] text-center">{monthName}</span>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleNextMonth}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {/* Day headers */}
            <div className="grid grid-cols-7 gap-1 mb-1">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <div key={d} className="text-center text-xs text-muted-foreground font-medium">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {heatmapData.map((cell, idx) => (
                <div
                  key={idx}
                  className={`aspect-square rounded-sm flex items-center justify-center text-xs ${
                    cell.isCurrentMonth
                      ? heatmapColors[cell.level]
                      : ''
                  } ${cell.date === today ? 'ring-2 ring-pink-500' : ''}`}
                  title={
                    cell.isCurrentMonth
                      ? `${cell.date}: ${cell.level === 0 ? 'No activity' : cell.level === 1 ? 'Light' : cell.level === 2 ? 'Moderate' : cell.level === 3 ? 'Active' : 'Very active'}`
                      : ''
                  }
                >
                  {cell.isCurrentMonth && (
                    <span className={`${cell.level >= 3 ? 'text-white font-medium' : ''}`}>
                      {cell.day}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-1 mt-2 text-xs text-muted-foreground">
              <span>Less</span>
              {heatmapColors.map((colorClass, idx) => (
                <div key={idx} className={`w-3 h-3 rounded-sm ${colorClass}`} />
              ))}
              <span>More</span>
            </div>
          </CardContent>
        </Card>

        {/* Personal Records & Streak */}
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardContent className="p-4 text-center">
              <Trophy className="h-5 w-5 mx-auto mb-2 text-amber-500" />
              <p className="text-2xl font-bold">{personalRecords.mostSteps.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground">Most Steps</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <Timer className="h-5 w-5 mx-auto mb-2 text-blue-500" />
              <p className="text-2xl font-bold">{personalRecords.longestWorkout}</p>
              <p className="text-xs text-muted-foreground">Longest Workout (min)</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <Flame className="h-5 w-5 mx-auto mb-2 text-orange-500" />
              <p className="text-2xl font-bold">{personalRecords.mostCalories}</p>
              <p className="text-xs text-muted-foreground">Most Calories Burned</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <Zap className="h-5 w-5 mx-auto mb-2 text-yellow-500" />
              <p className="text-2xl font-bold">{activeStreak}</p>
              <p className="text-xs text-muted-foreground">Day Streak 🔥</p>
            </CardContent>
          </Card>
        </div>

        {/* Workout Log History */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Workout History</CardTitle>
          </CardHeader>
          <CardContent>
            {displayLogs.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-4">
                No workouts logged yet. Start logging above!
              </p>
            ) : (
              <ScrollArea className="max-h-96">
                <div className="space-y-2">
                  {displayLogs.map((log) => {
                    const exType = exerciseTypes.find((e) => e.name === log.type);
                    return (
                      <div
                        key={log.id}
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <span className="text-2xl shrink-0">
                            {exType?.icon ?? '🏋️'}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm">{log.type}</span>
                              <span className="text-xs text-muted-foreground">
                                {log.durationMinutes} min
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                              <span>
                                {new Date(log.date).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </span>
                              <span className="text-orange-500 font-medium">
                                {log.caloriesBurned} cal
                              </span>
                            </div>
                            {log.notes && (
                              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                {log.notes}
                              </p>
                            )}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive shrink-0"
                          onClick={() => removeWorkoutLog(log.id)}
                          aria-label="Delete workout log"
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
