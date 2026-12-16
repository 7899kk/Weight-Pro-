'use client';

import React, { useState, useMemo } from 'react';
import { useAppStore } from '@/stores/app-store';
import { calculateWaterGoal } from '@/lib/health-calculations';
import type { HydrationLog } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  Droplets,
  Plus,
  Trash2,
  GlassWater,
  AlertTriangle,
  Flame,
  Clock,
} from 'lucide-react';

export default function HydrationPage() {
  const {
    hydrationLogs,
    dailyGoals,
    bodyStats,
    addHydrationLog,
    removeHydrationLog,
    goBack,
  } = useAppStore();

  const [customAmount, setCustomAmount] = useState('');

  const today = new Date().toISOString().split('T')[0];
  const weightKg = bodyStats?.currentWeight ?? 70;

  // Calculate today's total exercise minutes for water goal adjustment
  const todayExerciseMinutes = useMemo(() => {
    const workoutLogs = useAppStore.getState().workoutLogs;
    return workoutLogs
      .filter((w) => w.date === today)
      .reduce((s, w) => s + w.durationMinutes, 0);
  }, [today]);

  // Dynamic water goal based on weight and exercise
  const waterGoal = useMemo(
    () => dailyGoals?.waterGoalMl ?? calculateWaterGoal(weightKg, todayExerciseMinutes),
    [dailyGoals, weightKg, todayExerciseMinutes]
  );

  // Today's hydration total
  const todayHydration = useMemo(() => {
    return hydrationLogs
      .filter((h) => h.date === today)
      .reduce((sum, h) => sum + h.amountMl, 0);
  }, [hydrationLogs, today]);

  // Today's hydration entries
  const todayEntries = useMemo(
    () =>
      hydrationLogs
        .filter((h) => h.date === today)
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        ),
    [hydrationLogs, today]
  );

  // Fill percentage
  const fillPercentage = Math.min(100, Math.round((todayHydration / waterGoal) * 100));

  // Add water
  const handleAddWater = (amountMl: number) => {
    const log: HydrationLog = {
      id: crypto.randomUUID(),
      date: today,
      amountMl,
      timestamp: new Date().toISOString(),
    };
    addHydrationLog(log);
  };

  // Custom amount
  const handleCustomAdd = () => {
    const amount = parseInt(customAmount, 10);
    if (!isNaN(amount) && amount > 0) {
      handleAddWater(amount);
      setCustomAmount('');
    }
  };

  // 7-day hydration chart data
  const weeklyData = useMemo(() => {
    const days: { day: string; amount: number; goal: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayTotal = hydrationLogs
        .filter((h) => h.date === dateStr)
        .reduce((sum, h) => sum + h.amountMl, 0);
      days.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short' }),
        amount: Math.round(dayTotal),
        goal: waterGoal,
      });
    }
    return days;
  }, [hydrationLogs, waterGoal]);

  // Streak counter: consecutive days meeting water goal
  const waterStreak = useMemo(() => {
    let streak = 0;
    const todayDate = new Date();

    for (let i = 0; i < 365; i++) {
      const d = new Date(todayDate);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayTotal = hydrationLogs
        .filter((h) => h.date === dateStr)
        .reduce((sum, h) => sum + h.amountMl, 0);

      if (dayTotal >= waterGoal) {
        streak++;
      } else if (i > 0) {
        break;
      } else {
        // Today might not be over yet, don't break the streak
        break;
      }
    }

    // Check if yesterday met the goal to continue today's potential streak
    if (streak === 0) {
      for (let i = 1; i < 365; i++) {
        const d = new Date(todayDate);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        const dayTotal = hydrationLogs
          .filter((h) => h.date === dateStr)
          .reduce((sum, h) => sum + h.amountMl, 0);
        if (dayTotal >= waterGoal) {
          streak++;
        } else {
          break;
        }
      }
    }

    return streak;
  }, [hydrationLogs, waterGoal]);

  // Dehydration warning: < 50% goal by 3pm
  const showDehydrationWarning = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    if (hour >= 15 && todayHydration < waterGoal * 0.5) {
      return true;
    }
    return false;
  }, [todayHydration, waterGoal]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center gap-3 p-4">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Hydration Tracker</h1>
          <Droplets className="h-5 w-5 ml-auto text-blue-500" />
        </div>
      </div>

      <div className="p-4 space-y-4 pb-24 max-w-lg mx-auto">
        {/* Dehydration Warning */}
        {showDehydrationWarning && (
          <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl">
            <AlertTriangle className="h-6 w-6 text-red-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-red-700 dark:text-red-400">
                Dehydration Warning
              </p>
              <p className="text-xs text-red-600 dark:text-red-400/80">
                You&apos;ve only had {Math.round(todayHydration)}ml ({fillPercentage}%
                of goal) and it&apos;s past 3 PM. Drink more water!
              </p>
            </div>
          </div>
        )}

        {/* Water Bottle Visual */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col items-center">
              {/* Water Bottle */}
              <div className="relative w-32 h-48 mx-auto border-4 border-blue-300 rounded-b-3xl rounded-t-lg overflow-hidden bg-blue-50 dark:bg-blue-950/30">
                {/* Bottle cap */}
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-12 h-4 bg-blue-400 dark:bg-blue-600 rounded-t-md" />
                <div
                  className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-blue-500 to-blue-400 transition-all duration-1000 ease-in-out"
                  style={{ height: `${fillPercentage}%` }}
                >
                  <div className="absolute top-0 left-0 right-0 h-3 bg-blue-300/50 animate-pulse" />
                </div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold text-blue-900 dark:text-blue-100">
                    {fillPercentage}%
                  </span>
                </div>
              </div>

              {/* Current intake / goal text */}
              <div className="text-center mt-4">
                <div className="flex items-baseline justify-center gap-1">
                  <span className="text-4xl font-bold text-blue-600 dark:text-blue-400">
                    {todayHydration.toLocaleString()}
                  </span>
                  <span className="text-lg text-muted-foreground">ml</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  of {waterGoal.toLocaleString()} ml goal
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Add Buttons */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Quick Add
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              <Button
                variant="outline"
                className="h-auto py-3 flex flex-col items-center gap-1 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                onClick={() => handleAddWater(200)}
              >
                <GlassWater className="h-4 w-4 text-blue-500" />
                <span className="text-xs">+200</span>
                <span className="text-[10px] text-muted-foreground">ml</span>
              </Button>
              <Button
                variant="outline"
                className="h-auto py-3 flex flex-col items-center gap-1 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                onClick={() => handleAddWater(300)}
              >
                <GlassWater className="h-4 w-4 text-blue-500" />
                <span className="text-xs">+300</span>
                <span className="text-[10px] text-muted-foreground">ml</span>
              </Button>
              <Button
                variant="outline"
                className="h-auto py-3 flex flex-col items-center gap-1 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                onClick={() => handleAddWater(500)}
              >
                <GlassWater className="h-4 w-4 text-blue-500" />
                <span className="text-xs">+500</span>
                <span className="text-[10px] text-muted-foreground">ml</span>
              </Button>
              <Button
                variant="outline"
                className="h-auto py-3 flex flex-col items-center gap-1 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                onClick={() => handleAddWater(1000)}
              >
                <GlassWater className="h-4 w-4 text-blue-500" />
                <span className="text-xs">+1L</span>
                <span className="text-[10px] text-muted-foreground">1000ml</span>
              </Button>
            </div>

            {/* Custom amount */}
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Label htmlFor="custom-water" className="text-sm">Custom Amount (ml)</Label>
                <Input
                  id="custom-water"
                  type="number"
                  placeholder="e.g. 250"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCustomAdd()}
                />
              </div>
              <Button
                onClick={handleCustomAdd}
                className="shrink-0"
                style={{ backgroundColor: '#3b82f6' }}
                disabled={!customAmount || parseInt(customAmount, 10) <= 0}
              >
                <Droplets className="h-4 w-4 mr-1" />
                Add
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Water Intake Timeline */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Today&apos;s Intake</CardTitle>
          </CardHeader>
          <CardContent>
            {todayEntries.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-4">
                No water logged today. Start adding above!
              </p>
            ) : (
              <ScrollArea className="max-h-64">
                <div className="space-y-2">
                  {todayEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-100/50 dark:hover:bg-blue-950/30 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                          <Droplets className="h-4 w-4 text-blue-500" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold">{entry.amountMl} ml</p>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            <span>
                              {new Date(entry.timestamp).toLocaleTimeString('en-US', {
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive shrink-0"
                        onClick={() => removeHydrationLog(entry.id)}
                        aria-label="Delete water entry"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        {/* 7-Day Hydration Chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">7-Day Hydration</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v: number) => `${v / 1000}L`}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', fontSize: '12px' }}
                    formatter={(value: number) => [`${value} ml`, 'Water']}
                  />
                  <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                    {weeklyData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.amount >= entry.goal
                            ? '#3b82f6'
                            : entry.amount >= entry.goal * 0.7
                              ? '#60a5fa'
                              : entry.amount > 0
                                ? '#93c5fd'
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
                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                Goal met
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-blue-300 inline-block" />
                Below goal
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Streak Counter */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-orange-500" />
                <span className="text-sm font-medium">Hydration Streak</span>
              </div>
              <span className="text-lg font-bold text-orange-500">
                {waterStreak} day{waterStreak !== 1 ? 's' : ''} 🔥
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {waterStreak > 0
                ? `Amazing! You've met your water goal for ${waterStreak} consecutive day${waterStreak !== 1 ? 's' : ''}!`
                : 'Meet your daily water goal to start a streak!'}
            </p>
          </CardContent>
        </Card>

        {/* Daily Goal Info */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Droplets className="h-4 w-4 text-blue-500" />
              <span className="text-sm font-medium">Daily Goal Calculation</span>
            </div>
            <div className="text-xs text-muted-foreground space-y-1">
              <p>
                <span className="font-medium">Base:</span> {weightKg} kg × 33 ml ={' '}
                {Math.round(weightKg * 33).toLocaleString()} ml
              </p>
              {todayExerciseMinutes > 0 && (
                <p>
                  <span className="font-medium">Exercise adjustment:</span>{' '}
                  +{Math.ceil(todayExerciseMinutes / 30) * 500} ml ({todayExerciseMinutes} min
                  exercise)
                </p>
              )}
              <Separator className="my-1" />
              <p className="font-medium text-foreground">
                Total goal: {waterGoal.toLocaleString()} ml
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
