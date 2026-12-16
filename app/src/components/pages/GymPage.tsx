'use client';

// Strength training page.
// Feature ideas from the open-source openGym project (github.com/DuarteSantos8/openGym):
// exercise library, prefill from the last session, estimated 1RM / PR board,
// rest timer and weekly volume per muscle group.
// All data stays on the phone, in localStorage (key wp_gym_v1).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@/stores/app-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Dumbbell, Timer, Trophy, Play, Pause, RotateCcw, Plus, Trash2, Search, Flame } from 'lucide-react';
import { calculateCaloriesFromMET } from '@/lib/health-calculations';

const STORE_KEY = 'wp_gym_v1';
const WORKOUT_TYPE = 'Strength Training';
// MET 5.0 = moderate-to-vigorous strength training (Compendium of Physical Activities).
const STRENGTH_MET = 5.0;
const DEFAULT_SET_MINUTES = 3;

export interface StrengthSet {
  id: string;
  date: string; // YYYY-MM-DD
  exercise: string;
  muscle: string;
  weight: number; // kg
  reps: number;
  minutes?: number; // time for this set incl. rest
  calories?: number; // estimated burn for this set
  timestamp: string;
}

interface GymStore {
  sets: StrengthSet[];
  restSeconds: number;
}

const EXERCISES = [
  { name: 'Bench Press', muscle: 'Chest', equipment: 'Barbell' },
  { name: 'Incline Dumbbell Press', muscle: 'Chest', equipment: 'Dumbbell' },
  { name: 'Push-up', muscle: 'Chest', equipment: 'Bodyweight' },
  { name: 'Overhead Press', muscle: 'Shoulders', equipment: 'Barbell' },
  { name: 'Lateral Raise', muscle: 'Shoulders', equipment: 'Dumbbell' },
  { name: 'Face Pull', muscle: 'Shoulders', equipment: 'Cable' },
  { name: 'Pull-up', muscle: 'Back', equipment: 'Bodyweight' },
  { name: 'Barbell Row', muscle: 'Back', equipment: 'Barbell' },
  { name: 'Lat Pulldown', muscle: 'Back', equipment: 'Machine' },
  { name: 'Deadlift', muscle: 'Back', equipment: 'Barbell' },
  { name: 'Back Squat', muscle: 'Legs', equipment: 'Barbell' },
  { name: 'Leg Press', muscle: 'Legs', equipment: 'Machine' },
  { name: 'Romanian Deadlift', muscle: 'Legs', equipment: 'Barbell' },
  { name: 'Leg Curl', muscle: 'Legs', equipment: 'Machine' },
  { name: 'Lunge', muscle: 'Legs', equipment: 'Dumbbell' },
  { name: 'Hip Thrust', muscle: 'Glutes', equipment: 'Barbell' },
  { name: 'Calf Raise', muscle: 'Calves', equipment: 'Machine' },
  { name: 'Bicep Curl', muscle: 'Arms', equipment: 'Dumbbell' },
  { name: 'Hammer Curl', muscle: 'Arms', equipment: 'Dumbbell' },
  { name: 'Tricep Pushdown', muscle: 'Arms', equipment: 'Cable' },
  { name: 'Plank', muscle: 'Core', equipment: 'Bodyweight' },
  { name: 'Hanging Leg Raise', muscle: 'Core', equipment: 'Bodyweight' },
];

const MUSCLES = ['All', 'Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Calves', 'Core'];

// Epley formula for the estimated one rep max
export function estimatedOneRepMax(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30));
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadStore(): GymStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GymStore;
      if (Array.isArray(parsed.sets)) {
        return { sets: parsed.sets, restSeconds: parsed.restSeconds || 90 };
      }
    }
  } catch {
    /* ignore */
  }
  return { sets: [], restSeconds: 90 };
}

function saveStore(store: GymStore) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

export default function GymPage() {
  const {
    goBack,
    workoutLogs,
    addWorkoutLog,
    removeWorkoutLog,
    bodyStats,
  } = useAppStore();
  const [store, setStore] = useState<GymStore>({ sets: [], restSeconds: 90 });
  const [muscle, setMuscle] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>('Bench Press');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [minutes, setMinutes] = useState(String(DEFAULT_SET_MINUTES));
  const [saved, setSaved] = useState('');

  // rest timer
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setStore(loadStore());
  }, []);

  const persist = useCallback((next: GymStore) => {
    setStore(next);
    saveStore(next);
  }, []);

  useEffect(() => {
    if (!running || secondsLeft <= 0) return;
    const t = setTimeout(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(200);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [running, secondsLeft]);

  const today = todayStr();
  const bodyWeightKg = bodyStats?.currentWeight || 70;

  const todaySets = useMemo(
    () => store.sets.filter((s) => s.date === today).slice().reverse(),
    [store.sets, today],
  );

  // One "Strength Training" workout per day. The Gym page updates it after
  // every set change, so the Dashboard burn total stays in sync.
  const todayGymLog = useMemo(
    () => workoutLogs
      .filter((w) => w.date === today && w.type === WORKOUT_TYPE)
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .pop() || null,
    [workoutLogs, today],
  );

  const todayGymCalories = useMemo(
    () => todaySets.reduce((sum, s) => {
      const mins = s.minutes && s.minutes > 0 ? s.minutes : DEFAULT_SET_MINUTES;
      return sum + (s.calories && s.calories > 0
        ? s.calories
        : Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, mins)));
    }, 0),
    [todaySets, bodyWeightKg],
  );

  const syncDailyWorkout = useCallback((allSets: StrengthSet[], weightKg: number) => {
    const sets = allSets
      .filter((s) => s.date === today)
      .slice()
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const existing = workoutLogs
      .filter((w) => w.date === today && w.type === WORKOUT_TYPE)
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .pop();

    if (existing) removeWorkoutLog(existing.id);
    if (sets.length === 0) return;

    const totalMinutes = sets.reduce(
      (sum, s) => sum + (s.minutes && s.minutes > 0 ? s.minutes : DEFAULT_SET_MINUTES),
      0,
    );
    const totalCalories = Math.round(calculateCaloriesFromMET(STRENGTH_MET, weightKg, totalMinutes));
    const names = Array.from(new Set(sets.map((s) => s.exercise))).join(', ');
    addWorkoutLog({
      id: `gym-${today}`,
      date: today,
      type: WORKOUT_TYPE,
      durationMinutes: totalMinutes,
      caloriesBurned: totalCalories,
      notes: `Gym: ${sets.length} set${sets.length === 1 ? '' : 's'} - ${names}`,
    });
  }, [workoutLogs, today, removeWorkoutLog, addWorkoutLog]);

  const lastSession = useMemo(() => {
    const forExercise = store.sets
      .filter((s) => s.exercise === selected)
      .slice()
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return forExercise[0] || null;
  }, [store.sets, selected]);

  const personalRecords = useMemo(() => {
    const map = new Map<string, { weight: number; reps: number; e1rm: number; date: string }>();
    for (const s of store.sets) {
      const e1rm = estimatedOneRepMax(s.weight, s.reps);
      const current = map.get(s.exercise);
      if (!current || e1rm > current.e1rm) {
        map.set(s.exercise, { weight: s.weight, reps: s.reps, e1rm, date: s.date });
      }
    }
    return Array.from(map.entries())
      .map(([exercise, pr]) => ({ exercise, ...pr }))
      .sort((a, b) => b.e1rm - a.e1rm)
      .slice(0, 5);
  }, [store.sets]);

  const weeklyVolume = useMemo(() => {
    const byMuscle = new Map<string, number>();
    const since = new Date();
    since.setDate(since.getDate() - 6);
    const sinceStr = since.toISOString().split('T')[0];
    for (const s of store.sets) {
      if (s.date < sinceStr) continue;
      byMuscle.set(s.muscle, (byMuscle.get(s.muscle) || 0) + s.weight * s.reps);
    }
    return Array.from(byMuscle.entries()).sort((a, b) => b[1] - a[1]);
  }, [store.sets]);
  const maxVolume = weeklyVolume.length ? weeklyVolume[0][1] : 1;

  const filteredExercises = useMemo(
    () =>
      EXERCISES.filter(
        (e) =>
          (muscle === 'All' || e.muscle === muscle) &&
          (!query.trim() || e.name.toLowerCase().includes(query.trim().toLowerCase())),
      ),
    [muscle, query],
  );

  const addSet = () => {
    const w = parseFloat(weight);
    const r = parseInt(reps, 10);
    const m = parseInt(minutes, 10);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(r) || r <= 0) return;
    const durationMin = Number.isFinite(m) && m > 0 ? Math.min(m, 180) : DEFAULT_SET_MINUTES;
    const info = EXERCISES.find((e) => e.name === selected);
    const newSet: StrengthSet = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: today,
      exercise: selected,
      muscle: info?.muscle || 'Other',
      weight: w,
      reps: r,
      minutes: durationMin,
      calories: Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, durationMin)),
      timestamp: new Date().toISOString(),
    };
    const currentPr = store.sets
      .filter((s) => s.exercise === selected)
      .reduce((best, s) => Math.max(best, estimatedOneRepMax(s.weight, s.reps)), 0);
    const nextSets = [...store.sets, newSet];
    persist({ ...store, sets: nextSets });
    syncDailyWorkout(nextSets, bodyWeightKg);
    const e1rm = estimatedOneRepMax(w, r);
    setSaved(
      e1rm > currentPr && currentPr > 0
        ? `New PR! ${selected} ${w}kg × ${r} (e1RM ${e1rm}kg) · ${newSet.calories} cal added to Dashboard`
        : `${newSet.calories} cal added to Dashboard`,
    );
    setReps('');
    setMinutes(String(DEFAULT_SET_MINUTES));
    setSecondsLeft(store.restSeconds);
    setRunning(true);
  };

  const removeSet = (id: string) => {
    const nextSets = store.sets.filter((s) => s.id !== id);
    persist({ ...store, sets: nextSets });
    syncDailyWorkout(nextSets, bodyWeightKg);
  };

  const setRest = (sec: number) => {
    persist({ ...store, restSeconds: sec });
    setSecondsLeft(sec);
    setRunning(false);
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center gap-3 p-4">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Strength Training</h1>
          <Dumbbell className="h-5 w-5 ml-auto text-[#6366f1]" />
        </div>
      </header>

      <div className="p-4 space-y-4 pb-24 max-w-lg mx-auto">
        {/* Rest timer */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Timer className="h-4 w-4 text-[#6366f1]" /> Rest timer
              </div>
              <div className="flex gap-1">
                {[60, 90, 120].map((s) => (
                  <button
                    key={s}
                    onClick={() => setRest(s)}
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      store.restSeconds === s
                        ? 'bg-[#6366f1] text-white'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-3xl font-bold tabular-nums">
                {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </span>
              <div className="flex gap-2 ml-auto">
                <Button size="sm" onClick={() => setRunning((r) => !r)} disabled={secondsLeft === 0 && !running}>
                  {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setRunning(false); setSecondsLeft(store.restSeconds); }}>
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="h-1.5 mt-3 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-[#6366f1] transition-all"
                style={{ width: `${store.restSeconds ? (secondsLeft / store.restSeconds) * 100 : 0}%` }}
              />
            </div>
          </CardContent>
        </Card>

        {/* Auto calorie burn from today's gym sets */}
        <Card className="border-orange-200/70 dark:border-orange-900/40 bg-orange-50/50 dark:bg-orange-950/10">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0">
                <Flame className="h-5 w-5 text-orange-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Calories burned today</p>
                <p className="text-[11px] text-muted-foreground">
                  Auto estimate: {bodyWeightKg} kg × {STRENGTH_MET} MET × set minutes. Added to Dashboard.
                </p>
              </div>
              <p className="text-2xl font-bold text-orange-500 tabular-nums">{todayGymCalories} <span className="text-xs font-medium">cal</span></p>
            </div>
            {todayGymLog && (
              <p className="text-[11px] text-muted-foreground mt-2">
                Saved workout: {todayGymLog.durationMinutes} min · {todayGymLog.caloriesBurned} cal
              </p>
            )}
          </CardContent>
        </Card>

        {/* Exercise picker */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Dumbbell className="h-4 w-4" /> Exercise library
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search exercise"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9 h-9 rounded-xl"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-1">
              {MUSCLES.map((m) => (
                <button
                  key={m}
                  onClick={() => setMuscle(m)}
                  className={`px-2.5 py-1 rounded-full text-xs whitespace-nowrap ${
                    muscle === m ? 'bg-[#6366f1] text-white' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {filteredExercises.map((e) => (
                <button
                  key={e.name}
                  onClick={() => setSelected(e.name)}
                  className={`text-left p-2.5 rounded-xl border transition-colors ${
                    selected === e.name
                      ? 'border-[#6366f1] bg-[#6366f1]/5'
                      : 'border-border hover:border-[#6366f1]/40'
                  }`}
                >
                  <p className="text-xs font-semibold leading-tight">{e.name}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {e.muscle} · {e.equipment}
                  </p>
                </button>
              ))}
              {filteredExercises.length === 0 && (
                <p className="col-span-2 text-center text-xs text-muted-foreground py-3">
                  No exercise found
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Log a set */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{selected}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {lastSession
                ? `Last time: ${lastSession.weight} kg × ${lastSession.reps} reps (e1RM ${estimatedOneRepMax(lastSession.weight, lastSession.reps)} kg)`
                : 'First time on this exercise. Set your weight and reps.'}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="gym-weight">Weight (kg)</label>
                <Input
                  id="gym-weight"
                  type="number"
                  inputMode="decimal"
                  value={weight}
                  placeholder={lastSession ? String(lastSession.weight) : '40'}
                  onChange={(e) => setWeight(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="gym-reps">Reps</label>
                <Input
                  id="gym-reps"
                  type="number"
                  inputMode="numeric"
                  value={reps}
                  placeholder={lastSession ? String(lastSession.reps) : '8'}
                  onChange={(e) => setReps(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="gym-minutes">Minutes</label>
                <Input
                  id="gym-minutes"
                  type="number"
                  inputMode="numeric"
                  value={minutes}
                  placeholder="3"
                  onChange={(e) => setMinutes(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>
            </div>
            <Button onClick={addSet} className="w-full h-10 rounded-xl text-white" style={{ backgroundColor: '#6366f1' }}>
              <Plus className="h-4 w-4 mr-1" /> Add set
            </Button>
            <p className="text-[11px] text-muted-foreground">
              Minutes = time for this set and its rest. Default is {DEFAULT_SET_MINUTES} min.
              {' '}Estimated burn for this set:{' '}
              <span className="font-semibold text-orange-500">
                {Math.round(
                  calculateCaloriesFromMET(
                    STRENGTH_MET,
                    bodyWeightKg,
                    parseInt(minutes, 10) > 0 ? Math.min(parseInt(minutes, 10), 180) : DEFAULT_SET_MINUTES,
                  ),
                )} cal
              </span>
            </p>
            {lastSession && (
              <Button
                variant="outline"
                size="sm"
                className="w-full rounded-xl"
                onClick={() => {
                  setWeight(String(lastSession.weight));
                  setReps(String(lastSession.reps));
                }}
              >
                Use last session ({lastSession.weight} kg × {lastSession.reps})
              </Button>
            )}
            {saved && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Trophy className="h-3.5 w-3.5" /> {saved}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Today's sets */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Today&apos;s sets</CardTitle>
          </CardHeader>
          <CardContent>
            {todaySets.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-3">No sets yet today.</p>
            ) : (
              <div className="space-y-2">
                {todaySets.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/50">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{s.exercise}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {s.weight} kg × {s.reps} · e1RM {estimatedOneRepMax(s.weight, s.reps)} kg
                        {' '}· {s.minutes ?? DEFAULT_SET_MINUTES} min · {s.calories ?? Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, s.minutes ?? DEFAULT_SET_MINUTES))} cal
                      </p>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">{s.muscle}</Badge>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => removeSet(s.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* PR board */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" /> Personal records
            </CardTitle>
          </CardHeader>
          <CardContent>
            {personalRecords.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-3">
                Log a set to see your best lifts.
              </p>
            ) : (
              <div className="space-y-2">
                {personalRecords.map((pr) => (
                  <div key={pr.exercise} className="flex items-center justify-between text-sm">
                    <span className="truncate">{pr.exercise}</span>
                    <span className="font-semibold text-[#6366f1]">
                      {pr.weight} kg × {pr.reps} <span className="text-muted-foreground font-normal">(e1RM {pr.e1rm})</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Weekly volume per muscle */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Weekly volume by muscle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {weeklyVolume.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-2">No volume in the last 7 days.</p>
            ) : (
              weeklyVolume.map(([m, v]) => (
                <div key={m} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{m}</span>
                    <span className="text-muted-foreground">{Math.round(v)} kg</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                      style={{ width: `${Math.max(4, (v / maxVolume) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
