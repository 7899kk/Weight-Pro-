// WEIGHT PRO — Gym Tracker (v1.6.0)
// Strength logging with routines, set types, RPE/RIR, PRs, history, volume,
// heatmap, 8-week calendar, plate calculator and a clock-based rest timer.
// All data stays on the phone in localStorage (key wp_gym_v1).
// Calories shown here are MET-based ESTIMATES, not measured values.
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/stores/app-store';
import { localDateStr, parseLocalDate } from '@/lib/date';
import { calculateCaloriesFromMET } from '@/lib/health-calculations';

const STORE_KEY = 'wp_gym_v1';
const WORKOUT_TYPE = 'Strength Training';
// MET 5.0 = moderate-to-vigorous strength training (Compendium of Physical Activities).
const STRENGTH_MET = 5.0;
const DEFAULT_SET_MINUTES = 3;

export interface StrengthSet {
  id: string;
  date: string; // YYYY-MM-DD (local)
  exercise: string;
  muscle: string;
  setType: 'warmup' | 'working' | 'drop' | 'superset';
  weight: number; // kg (0 for bodyweight)
  reps: number;
  rpe?: number; // 1-10
  rir?: number; // reps in reserve
  bodyweight?: boolean;
  minutes?: number;
  calories?: number; // estimated
  timestamp: string;
}

interface ExerciseDef { name: string; muscle: string; bodyweight?: boolean }
interface RoutineExercise { name: string; muscle: string; sets: number; reps: string }
interface Routine { id: string; name: string; exercises: RoutineExercise[] }
interface GymStore {
  sets: StrengthSet[];
  restSeconds: number;
  customExercises: ExerciseDef[];
  routines: Routine[];
}

const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Glutes', 'Core', 'Full Body', 'Cardio'];

const EXERCISES: ExerciseDef[] = [
  { name: 'Bench Press', muscle: 'Chest' },
  { name: 'Incline Bench Press', muscle: 'Chest' },
  { name: 'Dumbbell Press', muscle: 'Chest' },
  { name: 'Push-ups', muscle: 'Chest', bodyweight: true },
  { name: 'Cable Fly', muscle: 'Chest' },
  { name: 'Deadlift', muscle: 'Back' },
  { name: 'Barbell Row', muscle: 'Back' },
  { name: 'Lat Pulldown', muscle: 'Back' },
  { name: 'Pull-ups', muscle: 'Back', bodyweight: true },
  { name: 'Seated Cable Row', muscle: 'Back' },
  { name: 'Overhead Press', muscle: 'Shoulders' },
  { name: 'Lateral Raise', muscle: 'Shoulders' },
  { name: 'Face Pull', muscle: 'Shoulders' },
  { name: 'Barbell Curl', muscle: 'Biceps' },
  { name: 'Dumbbell Curl', muscle: 'Biceps' },
  { name: 'Hammer Curl', muscle: 'Biceps' },
  { name: 'Triceps Pushdown', muscle: 'Triceps' },
  { name: 'Skull Crushers', muscle: 'Triceps' },
  { name: 'Dips', muscle: 'Triceps', bodyweight: true },
  { name: 'Squat', muscle: 'Legs' },
  { name: 'Front Squat', muscle: 'Legs' },
  { name: 'Leg Press', muscle: 'Legs' },
  { name: 'Romanian Deadlift', muscle: 'Legs' },
  { name: 'Leg Extension', muscle: 'Legs' },
  { name: 'Leg Curl', muscle: 'Legs' },
  { name: 'Calf Raise', muscle: 'Legs' },
  { name: 'Hip Thrust', muscle: 'Glutes' },
  { name: 'Glute Bridge', muscle: 'Glutes', bodyweight: true },
  { name: 'Plank', muscle: 'Core', bodyweight: true },
  { name: 'Crunch', muscle: 'Core', bodyweight: true },
  { name: 'Hanging Leg Raise', muscle: 'Core', bodyweight: true },
];

const DEFAULT_ROUTINES: Routine[] = [
  {
    id: 'ppl-push', name: 'PPL - Push', exercises: [
      { name: 'Bench Press', muscle: 'Chest', sets: 4, reps: '6-8' },
      { name: 'Overhead Press', muscle: 'Shoulders', sets: 3, reps: '8-10' },
      { name: 'Incline Bench Press', muscle: 'Chest', sets: 3, reps: '8-12' },
      { name: 'Lateral Raise', muscle: 'Shoulders', sets: 3, reps: '12-15' },
      { name: 'Triceps Pushdown', muscle: 'Triceps', sets: 3, reps: '10-15' },
    ],
  },
  {
    id: 'ppl-pull', name: 'PPL - Pull', exercises: [
      { name: 'Deadlift', muscle: 'Back', sets: 3, reps: '4-6' },
      { name: 'Pull-ups', muscle: 'Back', sets: 3, reps: '6-10' },
      { name: 'Barbell Row', muscle: 'Back', sets: 3, reps: '8-10' },
      { name: 'Face Pull', muscle: 'Shoulders', sets: 3, reps: '15' },
      { name: 'Barbell Curl', muscle: 'Biceps', sets: 3, reps: '8-12' },
    ],
  },
  {
    id: 'ppl-legs', name: 'PPL - Legs', exercises: [
      { name: 'Squat', muscle: 'Legs', sets: 4, reps: '5-8' },
      { name: 'Romanian Deadlift', muscle: 'Legs', sets: 3, reps: '8-10' },
      { name: 'Leg Press', muscle: 'Legs', sets: 3, reps: '10-12' },
      { name: 'Leg Curl', muscle: 'Legs', sets: 3, reps: '10-15' },
      { name: 'Calf Raise', muscle: 'Legs', sets: 4, reps: '12-15' },
    ],
  },
  {
    id: 'ul-upper', name: 'Upper / Lower - Upper', exercises: [
      { name: 'Bench Press', muscle: 'Chest', sets: 4, reps: '6-8' },
      { name: 'Barbell Row', muscle: 'Back', sets: 4, reps: '6-8' },
      { name: 'Overhead Press', muscle: 'Shoulders', sets: 3, reps: '8-10' },
      { name: 'Lat Pulldown', muscle: 'Back', sets: 3, reps: '10-12' },
      { name: 'Dumbbell Curl', muscle: 'Biceps', sets: 3, reps: '10-12' },
      { name: 'Triceps Pushdown', muscle: 'Triceps', sets: 3, reps: '10-12' },
    ],
  },
  {
    id: 'ul-lower', name: 'Upper / Lower - Lower', exercises: [
      { name: 'Squat', muscle: 'Legs', sets: 4, reps: '5-8' },
      { name: 'Romanian Deadlift', muscle: 'Legs', sets: 3, reps: '8-10' },
      { name: 'Leg Press', muscle: 'Legs', sets: 3, reps: '10-12' },
      { name: 'Leg Curl', muscle: 'Legs', sets: 3, reps: '10-12' },
      { name: 'Hip Thrust', muscle: 'Glutes', sets: 3, reps: '8-12' },
      { name: 'Calf Raise', muscle: 'Legs', sets: 4, reps: '12-15' },
    ],
  },
  {
    id: 'full-body', name: 'Full Body', exercises: [
      { name: 'Squat', muscle: 'Legs', sets: 3, reps: '6-8' },
      { name: 'Bench Press', muscle: 'Chest', sets: 3, reps: '6-8' },
      { name: 'Barbell Row', muscle: 'Back', sets: 3, reps: '8-10' },
      { name: 'Overhead Press', muscle: 'Shoulders', sets: 3, reps: '8-10' },
      { name: 'Plank', muscle: 'Core', sets: 3, reps: '45-60s' },
    ],
  },
];

function todayStr(): string { return localDateStr(); }
function uid(): string { return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`; }
function e1rm(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) return 0;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

function loadStore(): GymStore {
  const empty: GymStore = { sets: [], restSeconds: 90, customExercises: [], routines: DEFAULT_ROUTINES };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return {
      sets: Array.isArray(parsed.sets) ? parsed.sets.map((s: StrengthSet) => ({ ...s, setType: s.setType || 'working' })) : [],
      restSeconds: Number(parsed.restSeconds) > 0 ? Number(parsed.restSeconds) : 90,
      customExercises: Array.isArray(parsed.customExercises) ? parsed.customExercises : [],
      routines: Array.isArray(parsed.routines) && parsed.routines.length ? parsed.routines : DEFAULT_ROUTINES,
    };
  } catch { return empty; }
}

function persistStore(store: GymStore) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch {
    try { window.dispatchEvent(new CustomEvent('wp:storage-error', { detail: 'Gym data could not be saved. Phone storage may be full.' })); } catch { /* ignore */ }
  }
}

const card = 'bg-white/5 border border-white/10 rounded-2xl p-4';
const inputCls = 'w-full bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-white text-sm';
const btn = 'px-3 py-2 rounded-xl text-sm font-semibold bg-indigo-500 text-white disabled:opacity-40';
const btnGhost = 'px-3 py-2 rounded-xl text-sm font-semibold bg-white/10 text-white';

export default function GymPage() {
  const { goBack, workoutLogs, addWorkoutLog, removeWorkoutLog, bodyStats } = useAppStore();
  const [store, setStore] = useState<GymStore>(() => loadStore());
  const [tab, setTab] = useState<'log' | 'routines' | 'history' | 'tools'>('log');
  const bodyWeightKg = bodyStats?.currentWeight || 70;
  const today = todayStr();

  // Rest timer (clock-based, survives backgrounding).
  const [restEnd, setRestEnd] = useState<number>(0);
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem('wp_gym_rest_end') || 0);
      if (saved > Date.now()) setRestEnd(saved);
      const savedRest = Number(localStorage.getItem('wp_gym_rest_seconds') || 0);
      if (savedRest > 0) setStore((s) => ({ ...s, restSeconds: savedRest }));
    } catch { /* ignore */ }
  }, []);
  const vibratedRef = useRef(false);
  useEffect(() => {
    if (!restEnd) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= restEnd) {
        if (!vibratedRef.current) {
          vibratedRef.current = true;
          try { navigator.vibrate?.([300, 150, 300]); } catch { /* ignore */ }
        }
        try { localStorage.removeItem('wp_gym_rest_end'); } catch { /* ignore */ }
        setRestEnd(0);
      }
    }, 500);
    return () => clearInterval(id);
  }, [restEnd]);
  const restLeft = restEnd > 0 ? Math.max(0, Math.ceil((restEnd - now) / 1000)) : 0;
  const startRest = useCallback((seconds?: number) => {
    const secs = seconds || store.restSeconds || 90;
    const end = Date.now() + secs * 1000;
    vibratedRef.current = false;
    setNow(Date.now());
    setRestEnd(end);
    try { localStorage.setItem('wp_gym_rest_end', String(end)); } catch { /* ignore */ }
  }, [store.restSeconds]);
  const stopRest = () => {
    setRestEnd(0);
    try { localStorage.removeItem('wp_gym_rest_end'); } catch { /* ignore */ }
  };

  const todaySets = useMemo(
    () => store.sets.filter((s) => s.date === today).slice().sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
    [store.sets, today],
  );
  const todayGymCalories = useMemo(() => {
    const totalMinutes = todaySets.reduce((sum, s) => sum + (s.minutes && s.minutes > 0 ? s.minutes : DEFAULT_SET_MINUTES), 0);
    return totalMinutes > 0 ? calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, totalMinutes) : 0;
  }, [todaySets, bodyWeightKg]);

  // One "Strength Training" workout per day. Gym page updates it after every set change,
  // so the Dashboard burn total stays in sync.
  const syncDailyWorkout = useCallback((allSets: StrengthSet[], weightKg: number) => {
    const sets = allSets
      .filter((s) => s.date === today && s.setType !== 'warmup')
      .slice()
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const existing = workoutLogs
      .filter((w) => w.date === today && w.type === WORKOUT_TYPE)
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id))
      .pop();
    if (existing) removeWorkoutLog(existing.id);
    if (sets.length === 0) return;
    const totalMinutes = sets.reduce((sum, s) => sum + (s.minutes && s.minutes > 0 ? s.minutes : DEFAULT_SET_MINUTES), 0);
    const totalCalories = calculateCaloriesFromMET(STRENGTH_MET, weightKg, totalMinutes);
    const names = Array.from(new Set(sets.map((s) => s.exercise))).join(', ');
    addWorkoutLog({
      id: `gym-${today}`,
      date: today,
      type: WORKOUT_TYPE,
      durationMinutes: totalMinutes,
      caloriesBurned: totalCalories,
      notes: `Gym: ${sets.length} set${sets.length === 1 ? '' : 's'} - ${names} (estimated burn)`,
    });
  }, [workoutLogs, today, removeWorkoutLog, addWorkoutLog]);

  const saveSets = (nextSets: StrengthSet[]) => {
    const next = { ...store, sets: nextSets };
    setStore(next);
    persistStore(next);
    syncDailyWorkout(nextSets, bodyWeightKg);
  };

  const allExercises = useMemo(() => [...EXERCISES, ...store.customExercises], [store.customExercises]);

  // ---- Log form state ----
  const [exercise, setExercise] = useState('Bench Press');
  const [search, setSearch] = useState('');
  const [setType, setSetType] = useState<StrengthSet['setType']>('working');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [rpe, setRpe] = useState('');
  const [rir, setRir] = useState('');
  const [bodyweight, setBodyweight] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [newExName, setNewExName] = useState('');
  const [newExMuscle, setNewExMuscle] = useState('Chest');
  const [tag, setTag] = useState('');

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? allExercises.filter((e) => e.name.toLowerCase().includes(q) || e.muscle.toLowerCase().includes(q)) : allExercises;
  }, [allExercises, search]);
  const currentDef = allExercises.find((e) => e.name === exercise) || { name: exercise, muscle: 'Other' };

  const prevSet = useMemo(() => {
    const past = store.sets
      .filter((s) => s.exercise === exercise && s.date < today && s.setType !== 'warmup')
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return past[0] || null;
  }, [store.sets, exercise, today]);

  const resetForm = () => { setWeight(''); setReps(''); setRpe(''); setRir(''); setEditId(null); setSetType('working'); };

  const submitSet = () => {
    const r = parseInt(reps, 10);
    if (!Number.isFinite(r) || r <= 0 || r > 500) { setMsg('Enter reps (1-500).'); return; }
    const w = bodyweight ? 0 : parseFloat(weight);
    if (!bodyweight && (!Number.isFinite(w) || w < 0 || w > 1000)) { setMsg('Enter a weight between 0 and 1000 kg.'); return; }
    const rpeVal = rpe ? parseFloat(rpe) : undefined;
    if (rpeVal !== undefined && (!Number.isFinite(rpeVal) || rpeVal < 1 || rpeVal > 10)) { setMsg('RPE must be 1-10.'); return; }
    const rirVal = rir ? parseInt(rir, 10) : undefined;

    if (editId) {
      const next = store.sets.map((s) => s.id === editId ? {
        ...s, exercise, muscle: currentDef.muscle, setType, weight: w, reps: r,
        rpe: rpeVal, rir: rirVal, bodyweight,
        calories: Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, s.minutes || DEFAULT_SET_MINUTES)),
      } : s);
      saveSets(next);
      setMsg('Set updated.');
      resetForm();
      return;
    }

    const newSet: StrengthSet = {
      id: uid(), date: today, exercise, muscle: currentDef.muscle, setType, weight: w, reps: r,
      rpe: rpeVal, rir: rirVal, bodyweight, minutes: DEFAULT_SET_MINUTES,
      calories: Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, DEFAULT_SET_MINUTES)),
      timestamp: new Date().toISOString(),
    };
    const before = store.sets.filter((s) => s.exercise === exercise).reduce((b, s) => Math.max(b, e1rm(s.weight, s.reps)), 0);
    saveSets([...store.sets, newSet]);
    const after = e1rm(w, r);
    setMsg(setType !== 'warmup' && after > before && before > 0 ? `New PR for ${exercise}! e1RM ${after} kg` : 'Set saved.');
    setReps('');
    if (setType === 'working' || setType === 'superset') startRest();
  };

  const editSet = (s: StrengthSet) => {
    setExercise(s.exercise); setSetType(s.setType || 'working'); setWeight(s.weight ? String(s.weight) : '');
    setReps(String(s.reps)); setRpe(s.rpe ? String(s.rpe) : ''); setRir(s.rir !== undefined ? String(s.rir) : '');
    setBodyweight(!!s.bodyweight); setEditId(s.id); setTab('log'); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const deleteSet = (id: string) => saveSets(store.sets.filter((s) => s.id !== id));
  const repeatSet = (s: StrengthSet) => {
    const copy: StrengthSet = { ...s, id: uid(), date: today, timestamp: new Date().toISOString() };
    saveSets([...store.sets, copy]);
    setMsg('Set repeated.');
    if (copy.setType === 'working' || copy.setType === 'superset') startRest();
  };

  // ---- PRs & volume ----
  const prs = useMemo(() => {
    const map: Record<string, { weight: number; reps: number; e1rm: number; date: string }> = {};
    for (const s of store.sets) {
      if (s.setType === 'warmup') continue;
      const est = e1rm(s.weight, s.reps);
      const cur = map[s.exercise];
      if (!cur || est > cur.e1rm) map[s.exercise] = { weight: s.weight, reps: s.reps, e1rm: est, date: s.date };
    }
    return map;
  }, [store.sets]);

  const weekStart = useMemo(() => { const d = parseLocalDate(today); d.setDate(d.getDate() - 6); return localDateStr(d); }, [today]);
  const weeklyVolume = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of store.sets) {
      if (s.date < weekStart || s.date > today || s.setType === 'warmup') continue;
      const load = s.bodyweight ? bodyWeightKg : s.weight;
      map[s.muscle] = (map[s.muscle] || 0) + load * s.reps;
    }
    return map;
  }, [store.sets, weekStart, today, bodyWeightKg]);
  const maxVolume = Math.max(1, ...Object.values(weeklyVolume));

  // 8-week calendar (56 days, Monday first)
  const calendarDays = useMemo(() => {
    const days: Array<{ date: string; has: boolean; count: number; isToday: boolean }> = [];
    const counts: Record<string, number> = {};
    for (const s of store.sets) counts[s.date] = (counts[s.date] || 0) + 1;
    const end = parseLocalDate(today);
    const start = new Date(end); start.setDate(start.getDate() - 55);
    for (let i = 0; i < 56; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const ds = localDateStr(d);
      days.push({ date: ds, has: !!counts[ds], count: counts[ds] || 0, isToday: ds === today });
    }
    return days;
  }, [store.sets, today]);

  // ---- Plate calculator ----
  const [plateTarget, setPlateTarget] = useState('');
  const [barWeight, setBarWeight] = useState('20');
  const plateResult = useMemo(() => {
    const target = parseFloat(plateTarget);
    const bar = parseFloat(barWeight);
    if (!Number.isFinite(target) || !Number.isFinite(bar) || target <= bar) return null;
    let perSide = (target - bar) / 2;
    const plates = [25, 20, 15, 10, 5, 2.5, 1.25];
    const used: Array<{ p: number; n: number }> = [];
    for (const p of plates) {
      const n = Math.floor((perSide + 1e-9) / p);
      if (n > 0) { used.push({ p, n }); perSide = Math.round((perSide - n * p) * 100) / 100; }
    }
    return { used, leftover: perSide, platesPerSide: bar + used.reduce((s, u) => s + u.p * 2 * u.n, 0) };
  }, [plateTarget, barWeight]);

  // ---- Routines ----
  const [routineName, setRoutineName] = useState('');
  const [routinePick, setRoutinePick] = useState<string[]>([]);
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const startRoutine = (r: Routine) => { setActiveRoutine(r); setExercise(r.exercises[0].name); setTab('log'); setMsg(`Routine started: ${r.name}. Pick your first exercise and log sets.`); };
  const saveRoutine = () => {
    const name = routineName.trim();
    if (!name) { setMsg('Enter a routine name.'); return; }
    if (routinePick.length === 0) { setMsg('Pick at least one exercise.'); return; }
    const exercises: RoutineExercise[] = routinePick.map((n) => {
      const def = allExercises.find((e) => e.name === n);
      return { name: n, muscle: def?.muscle || 'Other', sets: 3, reps: '8-12' };
    });
    const next: GymStore = { ...store, routines: [...store.routines, { id: uid(), name, exercises }] };
    setStore(next); persistStore(next); setRoutineName(''); setRoutinePick([]); setMsg('Routine saved.');
  };
  const deleteRoutine = (id: string) => {
    const next = { ...store, routines: store.routines.filter((r) => r.id !== id) };
    setStore(next); persistStore(next);
  };
  const addCustomExercise = () => {
    const name = newExName.trim();
    if (!name) { setMsg('Enter an exercise name.'); return; }
    if (allExercises.some((e) => e.name.toLowerCase() === name.toLowerCase())) { setMsg('Exercise already exists.'); return; }
    const next = { ...store, customExercises: [...store.customExercises, { name, muscle: newExMuscle }] };
    setStore(next); persistStore(next); setNewExName(''); setExercise(name); setMsg('Custom exercise added.');
  };

  const historyByDate = useMemo(() => {
    const map: Record<string, StrengthSet[]> = {};
    for (const s of store.sets) { (map[s.date] = map[s.date] || []).push(s); }
    const dates = Object.keys(map).sort((a, b) => b.localeCompare(a)).slice(0, 30);
    return dates.map((d) => ({ date: d, sets: map[d].sort((a, b) => b.timestamp.localeCompare(a.timestamp)) }));
  }, [store.sets]);

  const heatColor = (v: number) => {
    if (!v) return 'rgba(255,255,255,0.06)';
    const a = 0.2 + 0.75 * (v / maxVolume);
    return `rgba(129,140,248,${a.toFixed(2)})`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 text-white p-4 pb-28">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => goBack?.()} className={btnGhost}>← Back</button>
        <h1 className="text-xl font-bold">🏋️ Gym</h1>
        <span className="text-xs text-white/60">Est. burn today: {todayGymCalories} kcal</span>
      </div>

      <div className="grid grid-cols-4 gap-2 mb-4">
        {([['log', 'Log'], ['routines', 'Routines'], ['history', 'History & PRs'], ['tools', 'Tools']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`py-2 rounded-xl text-xs font-semibold ${tab === k ? 'bg-indigo-500 text-white' : 'bg-white/10 text-white/70'}`}>{label}</button>
        ))}
      </div>

      {msg && <div className="mb-3 text-sm bg-indigo-500/20 border border-indigo-400/30 rounded-xl px-3 py-2">{msg}</div>}

      {tab === 'log' && (
        <div className="space-y-4">
          {activeRoutine && (
            <div className={card}>
              <div className="flex justify-between items-center mb-2">
                <span className="font-semibold text-sm">Routine: {activeRoutine.name}</span>
                <button onClick={() => setActiveRoutine(null)} className="text-xs text-white/60">Close</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeRoutine.exercises.map((re) => (
                  <button key={re.name} onClick={() => setExercise(re.name)} className={`px-2 py-1 rounded-lg text-xs ${exercise === re.name ? 'bg-indigo-500' : 'bg-white/10'}`}>
                    {re.name} · {re.sets}×{re.reps}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={card}>
            <label className="text-xs text-white/60">Search exercise</label>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. Bench, Squat, Back" className={`${inputCls} mb-2`} />
            <select value={exercise} onChange={(e) => { setExercise(e.target.value); const d = allExercises.find((x) => x.name === e.target.value); if (d?.bodyweight) setBodyweight(true); }} className={`${inputCls} mb-2`}>
              {filteredExercises.map((e) => <option key={e.name} value={e.name} className="bg-slate-900">{e.name} ({e.muscle})</option>)}
            </select>
            <div className="flex flex-wrap gap-2 text-xs text-white/70">
              <span className="px-2 py-1 rounded-lg bg-white/10">Muscle: {currentDef.muscle}</span>
              {prevSet && <span className="px-2 py-1 rounded-lg bg-emerald-500/20">Last: {prevSet.bodyweight ? 'BW' : `${prevSet.weight} kg`} × {prevSet.reps}{prevSet.rpe ? ` @ RPE ${prevSet.rpe}` : ''} ({prevSet.date})</span>}
              {prs[exercise] && <span className="px-2 py-1 rounded-lg bg-amber-500/20">PR e1RM: {prs[exercise].e1rm} kg</span>}
            </div>
          </div>

          <div className={card}>
            <div className="text-sm font-semibold mb-2">{editId ? 'Edit set' : 'Add set'}</div>
            <div className="grid grid-cols-4 gap-2 mb-2">
              {(['warmup', 'working', 'drop', 'superset'] as const).map((t) => (
                <button key={t} onClick={() => setSetType(t)} className={`py-2 rounded-xl text-xs font-semibold capitalize ${setType === t ? 'bg-indigo-500' : 'bg-white/10 text-white/70'}`}>{t}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="text-xs text-white/60">Weight (kg)</label>
                <input type="number" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} disabled={bodyweight} placeholder={bodyweight ? 'Bodyweight' : 'e.g. 60'} className={inputCls} />
              </div>
              <div>
                <label className="text-xs text-white/60">Reps</label>
                <input type="number" inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} placeholder="e.g. 8" className={inputCls} />
              </div>
              <div>
                <label className="text-xs text-white/60">RPE (1-10, optional)</label>
                <input type="number" inputMode="decimal" value={rpe} onChange={(e) => setRpe(e.target.value)} placeholder="e.g. 8" className={inputCls} />
              </div>
              <div>
                <label className="text-xs text-white/60">RIR (optional)</label>
                <input type="number" inputMode="numeric" value={rir} onChange={(e) => setRir(e.target.value)} placeholder="e.g. 2" className={inputCls} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm mb-3">
              <input type="checkbox" checked={bodyweight} onChange={(e) => setBodyweight(e.target.checked)} /> Bodyweight exercise
            </label>
            <div className="flex gap-2">
              <button onClick={submitSet} className={`${btn} flex-1`}>{editId ? 'Save changes' : '+ Add set'}</button>
              {editId && <button onClick={resetForm} className={btnGhost}>Cancel</button>}
            </div>
            <p className="text-[11px] text-white/50 mt-2">Calories are MET-based estimates (5.0 MET × body weight × time), not measured values.</p>
          </div>

          <div className={card}>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-semibold">Today&apos;s sets ({todaySets.length})</span>
              <span className="text-xs text-white/60">Total volume: {todaySets.filter((s) => s.setType !== 'warmup').reduce((sum, s) => sum + (s.bodyweight ? bodyWeightKg : s.weight) * s.reps, 0)} kg</span>
            </div>
            {todaySets.length === 0 && <p className="text-sm text-white/50">No sets yet today. Add your first set above.</p>}
            <div className="space-y-2">
              {todaySets.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 bg-white/5 rounded-xl px-3 py-2">
                  <div className="text-sm min-w-0">
                    <div className="truncate font-medium">{s.exercise} <span className="text-[10px] uppercase text-white/50">{s.setType}</span></div>
                    <div className="text-xs text-white/60">{s.bodyweight ? 'Bodyweight' : `${s.weight} kg`} × {s.reps}{s.rpe ? ` · RPE ${s.rpe}` : ''}{s.rir !== undefined ? ` · RIR ${s.rir}` : ''}</div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button onClick={() => repeatSet(s)} className="px-2 py-1 rounded-lg bg-white/10 text-xs">Repeat</button>
                    <button onClick={() => editSet(s)} className="px-2 py-1 rounded-lg bg-white/10 text-xs">Edit</button>
                    <button onClick={() => deleteSet(s.id)} className="px-2 py-1 rounded-lg bg-rose-500/30 text-xs">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'routines' && (
        <div className="space-y-4">
          {store.routines.map((r) => (
            <div key={r.id} className={card}>
              <div className="flex justify-between items-center mb-2">
                <span className="font-semibold">{r.name}</span>
                <div className="flex gap-2">
                  <button onClick={() => startRoutine(r)} className="px-3 py-1 rounded-lg bg-indigo-500 text-xs font-semibold">Start</button>
                  {!DEFAULT_ROUTINES.some((d) => d.id === r.id) && <button onClick={() => deleteRoutine(r.id)} className="px-3 py-1 rounded-lg bg-rose-500/30 text-xs">Delete</button>}
                </div>
              </div>
              <div className="text-xs text-white/70 space-y-1">
                {r.exercises.map((e) => <div key={e.name}>{e.name} — {e.sets} × {e.reps} <span className="text-white/40">({e.muscle})</span></div>)}
              </div>
            </div>
          ))}
          <div className={card}>
            <div className="font-semibold text-sm mb-2">Create custom routine</div>
            <input value={routineName} onChange={(e) => setRoutineName(e.target.value)} placeholder="Routine name" className={`${inputCls} mb-2`} />
            <div className="max-h-48 overflow-y-auto flex flex-wrap gap-1 mb-2">
              {allExercises.map((e) => {
                const on = routinePick.includes(e.name);
                return <button key={e.name} onClick={() => setRoutinePick(on ? routinePick.filter((n) => n !== e.name) : [...routinePick, e.name])} className={`px-2 py-1 rounded-lg text-xs ${on ? 'bg-indigo-500' : 'bg-white/10 text-white/70'}`}>{e.name}</button>;
              })}
            </div>
            <button onClick={saveRoutine} className={btn}>Save routine</button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className={card}>
            <div className="font-semibold text-sm mb-2">Personal records (best estimated 1RM)</div>
            {Object.keys(prs).length === 0 && <p className="text-sm text-white/50">Log a working set to see your PRs.</p>}
            <div className="space-y-1">
              {Object.entries(prs).sort((a, b) => b[1].e1rm - a[1].e1rm).map(([name, pr]) => (
                <div key={name} className="flex justify-between text-sm"><span>{name}</span><span className="text-white/70">{pr.e1rm} kg e1RM <span className="text-white/40">({pr.weight}×{pr.reps}, {pr.date})</span></span></div>
              ))}
            </div>
            <p className="text-[11px] text-white/50 mt-2">e1RM = weight × (1 + reps ÷ 30). It is an estimate (Epley formula), not a tested max.</p>
          </div>

          <div className={card}>
            <div className="font-semibold text-sm mb-2">Weekly volume by muscle (last 7 days)</div>
            {Object.keys(weeklyVolume).length === 0 && <p className="text-sm text-white/50">No sets in the last 7 days.</p>}
            <div className="space-y-2">
              {MUSCLES.filter((m) => weeklyVolume[m]).map((m) => (
                <div key={m}>
                  <div className="flex justify-between text-xs mb-1"><span>{m}</span><span>{Math.round(weeklyVolume[m])} kg</span></div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full bg-indigo-400" style={{ width: `${Math.max(4, (weeklyVolume[m] / maxVolume) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          </div>

          <div className={card}>
            <div className="font-semibold text-sm mb-2">Muscle heatmap (last 7 days)</div>
            <div className="grid grid-cols-3 gap-2">
              {MUSCLES.map((m) => (
                <div key={m} className="rounded-xl p-2 text-center text-xs border border-white/10" style={{ background: heatColor(weeklyVolume[m] || 0) }}>
                  <div className="font-semibold">{m}</div><div className="text-white/70">{Math.round(weeklyVolume[m] || 0)} kg</div>
                </div>
              ))}
            </div>
          </div>

          <div className={card}>
            <div className="font-semibold text-sm mb-2">Workout calendar (last 8 weeks)</div>
            <div className="grid grid-cols-8 gap-1">
              {calendarDays.map((d) => (
                <div key={d.date} title={`${d.date}: ${d.count} sets`} className={`aspect-square rounded-md text-[8px] flex items-center justify-center ${d.isToday ? 'ring-1 ring-indigo-300' : ''}`} style={{ background: d.has ? 'rgba(129,140,248,0.8)' : 'rgba(255,255,255,0.06)' }}>{d.has ? d.count : ''}</div>
              ))}
            </div>
            <p className="text-[11px] text-white/50 mt-2">Each square is one day. Number = sets logged.</p>
          </div>

          {historyByDate.map((h) => (
            <div key={h.date} className={card}>
              <div className="font-semibold text-sm mb-2">{h.date} {h.date === today ? '(today)' : ''}</div>
              <div className="space-y-1 text-sm">
                {h.sets.map((s) => <div key={s.id} className="flex justify-between"><span>{s.exercise} <span className="text-[10px] uppercase text-white/40">{s.setType}</span></span><span className="text-white/70">{s.bodyweight ? 'BW' : `${s.weight} kg`} × {s.reps}{s.rpe ? ` @ ${s.rpe}` : ''}</span></div>)}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'tools' && (
        <div className="space-y-4">
          <div className={card}>
            <div className="font-semibold text-sm mb-2">Plate calculator</div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div><label className="text-xs text-white/60">Target weight (kg)</label><input type="number" inputMode="decimal" value={plateTarget} onChange={(e) => setPlateTarget(e.target.value)} placeholder="e.g. 100" className={inputCls} /></div>
              <div><label className="text-xs text-white/60">Bar weight (kg)</label><input type="number" inputMode="decimal" value={barWeight} onChange={(e) => setBarWeight(e.target.value)} className={inputCls} /></div>
            </div>
            {plateResult && (
              <div className="text-sm">
                {plateResult.used.length === 0 ? <p className="text-white/60">No plates needed.</p> : <p>Per side: {plateResult.used.map((u) => `${u.n}×${u.p} kg`).join(', ')}</p>}
                {plateResult.leftover > 0.01 && <p className="text-amber-300 text-xs mt-1">Closest loadable: {plateResult.platesPerSide} kg ({plateResult.leftover.toFixed(2)} kg per side not loadable).</p>}
              </div>
            )}
            <p className="text-[11px] text-white/50 mt-2">Standard plates: 25, 20, 15, 10, 5, 2.5, 1.25 kg.</p>
          </div>

          <div className={card}>
            <div className="font-semibold text-sm mb-2">Rest timer</div>
            <div className="text-center text-4xl font-bold mb-2">{restEnd > 0 ? `${Math.floor(restLeft / 60)}:${String(restLeft % 60).padStart(2, '0')}` : 'Ready'}</div>
            <div className="flex gap-2 justify-center mb-3">
              {[60, 90, 120, 180].map((s) => <button key={s} onClick={() => { setStore((st) => { const n = { ...st, restSeconds: s }; persistStore(n); return n; }); try { localStorage.setItem('wp_gym_rest_seconds', String(s)); } catch { /* ignore */ } startRest(s); }} className={`px-3 py-1 rounded-lg text-xs ${store.restSeconds === s ? 'bg-indigo-500' : 'bg-white/10'}`}>{s}s</button>)}
            </div>
            <div className="flex gap-2">
              <button onClick={() => startRest()} className={`${btn} flex-1`}>Start rest</button>
              <button onClick={stopRest} className={btnGhost}>Reset</button>
            </div>
            <p className="text-[11px] text-white/50 mt-2">The timer uses the clock, so it keeps counting when the app is in the background. The phone vibrates when time is up.</p>
          </div>

          <div className={card}>
            <div className="font-semibold text-sm mb-2">Add custom exercise</div>
            <input value={newExName} onChange={(e) => setNewExName(e.target.value)} placeholder="Exercise name" className={`${inputCls} mb-2`} />
            <select value={newExMuscle} onChange={(e) => setNewExMuscle(e.target.value)} className={`${inputCls} mb-2`}>
              {MUSCLES.map((m) => <option key={m} value={m} className="bg-slate-900">{m}</option>)}
            </select>
            <button onClick={addCustomExercise} className={btn}>Add exercise</button>
          </div>
        </div>
      )}
    </div>
  );
}
