// Connects the Strength Training (Gym) page to the activity log.
// Usage: node patch/app/apply-gym-calories.mjs <app-dir>
//
// 1. GymPage.tsx: every logged set gets a time (default 3 min, rest included)
//    and a calorie estimate (MET 5.0 x body weight x minutes). One
//    "Strength Training" workout per day is kept in sync in the app store, so
//    the Dashboard burn total and the Activity history update by themselves.
// 2. DashboardPage.tsx: shows a clear "Calories burned today" card for gym and
//    workout calories. Those calories are already added to Burned and Net.
// 3. Chains the Vital UI overlay (patch/app/apply-vital-ui.mjs) and the
//    emerald Android styles, so the whole redesign ships through patch/ files.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const appDir = process.argv[2] || 'app';

function fail(msg) {
  console.error('ERROR: ' + msg);
  process.exit(1);
}

function mustReplace(src, from, to, label) {
  if (!src.includes(from)) fail(label + ': anchor not found');
  return src.replace(from, to);
}

// ---------------------------------------------------------------------------
// 0. SettingsPage.tsx: the AI lock code needs useEffect. Add the import if
//    the source or the earlier overlay left it out.
// ---------------------------------------------------------------------------
const settingsPath = path.join(appDir, 'src/components/pages/SettingsPage.tsx');
if (fs.existsSync(settingsPath)) {
  let sp = fs.readFileSync(settingsPath, 'utf8');
  const reactImportFrom = "import React, { useState, useMemo, useCallback } from 'react';";
  const reactImportTo = "import React, { useState, useEffect, useMemo, useCallback } from 'react';";
  if (sp.includes(reactImportFrom) && sp.includes('useEffect(')) {
    sp = sp.replace(reactImportFrom, reactImportTo);
    fs.writeFileSync(settingsPath, sp);
    console.log('SettingsPage: useEffect import added');
  }
}

// ---------------------------------------------------------------------------
// 1. GymPage.tsx
// ---------------------------------------------------------------------------
const gymPath = path.join(appDir, 'src/components/pages/GymPage.tsx');
if (!fs.existsSync(gymPath)) fail('GymPage.tsx not found at ' + gymPath);
let g = fs.readFileSync(gymPath, 'utf8');

if (!g.includes('syncDailyWorkout')) {
  g = mustReplace(
    g,
    "import { ArrowLeft, Dumbbell, Timer, Trophy, Play, Pause, RotateCcw, Plus, Trash2, Search } from 'lucide-react';\n\nconst STORE_KEY = 'wp_gym_v1';\n\nexport interface StrengthSet {\n  id: string;\n  date: string; // YYYY-MM-DD\n  exercise: string;\n  muscle: string;\n  weight: number; // kg\n  reps: number;\n  timestamp: string;\n}",
    "import { ArrowLeft, Dumbbell, Timer, Trophy, Play, Pause, RotateCcw, Plus, Trash2, Search, Flame } from 'lucide-react';\nimport { calculateCaloriesFromMET } from '@/lib/health-calculations';\n\nconst STORE_KEY = 'wp_gym_v1';\nconst WORKOUT_TYPE = 'Strength Training';\n// MET 5.0 = moderate-to-vigorous strength training (Compendium of Physical Activities).\nconst STRENGTH_MET = 5.0;\nconst DEFAULT_SET_MINUTES = 3;\n\nexport interface StrengthSet {\n  id: string;\n  date: string; // YYYY-MM-DD\n  exercise: string;\n  muscle: string;\n  weight: number; // kg\n  reps: number;\n  minutes?: number; // time for this set incl. rest\n  calories?: number; // estimated burn for this set\n  timestamp: string;\n}",
    'GymPage import/interface',
  );

  g = mustReplace(
    g,
    "export default function GymPage() {\n  const { goBack } = useAppStore();\n  const [store, setStore] = useState<GymStore>({ sets: [], restSeconds: 90 });\n  const [muscle, setMuscle] = useState('All');\n  const [query, setQuery] = useState('');\n  const [selected, setSelected] = useState<string>('Bench Press');\n  const [weight, setWeight] = useState('');\n  const [reps, setReps] = useState('');\n  const [saved, setSaved] = useState('');",
    "export default function GymPage() {\n  const {\n    goBack,\n    workoutLogs,\n    addWorkoutLog,\n    removeWorkoutLog,\n    bodyStats,\n  } = useAppStore();\n  const [store, setStore] = useState<GymStore>({ sets: [], restSeconds: 90 });\n  const [muscle, setMuscle] = useState('All');\n  const [query, setQuery] = useState('');\n  const [selected, setSelected] = useState<string>('Bench Press');\n  const [weight, setWeight] = useState('');\n  const [reps, setReps] = useState('');\n  const [minutes, setMinutes] = useState(String(DEFAULT_SET_MINUTES));\n  const [saved, setSaved] = useState('');",
    'GymPage state',
  );

  g = mustReplace(
    g,
    "  const today = todayStr();\n\n  const todaySets = useMemo(\n    () => store.sets.filter((s) => s.date === today).slice().reverse(),\n    [store.sets, today],\n  );",
    "  const today = todayStr();\n  const bodyWeightKg = bodyStats?.currentWeight || 70;\n\n  const todaySets = useMemo(\n    () => store.sets.filter((s) => s.date === today).slice().reverse(),\n    [store.sets, today],\n  );\n\n  // One \"Strength Training\" workout per day. The Gym page updates it after\n  // every set change, so the Dashboard burn total stays in sync.\n  const todayGymLog = useMemo(\n    () => workoutLogs\n      .filter((w) => w.date === today && w.type === WORKOUT_TYPE)\n      .slice()\n      .sort((a, b) => a.id.localeCompare(b.id))\n      .pop() || null,\n    [workoutLogs, today],\n  );\n\n  const todayGymCalories = useMemo(\n    () => todaySets.reduce((sum, s) => {\n      const mins = s.minutes && s.minutes > 0 ? s.minutes : DEFAULT_SET_MINUTES;\n      return sum + (s.calories && s.calories > 0\n        ? s.calories\n        : Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, mins)));\n    }, 0),\n    [todaySets, bodyWeightKg],\n  );\n\n  const syncDailyWorkout = useCallback((allSets: StrengthSet[], weightKg: number) => {\n    const sets = allSets\n      .filter((s) => s.date === today)\n      .slice()\n      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));\n    const existing = workoutLogs\n      .filter((w) => w.date === today && w.type === WORKOUT_TYPE)\n      .slice()\n      .sort((a, b) => a.id.localeCompare(b.id))\n      .pop();\n\n    if (existing) removeWorkoutLog(existing.id);\n    if (sets.length === 0) return;\n\n    const totalMinutes = sets.reduce(\n      (sum, s) => sum + (s.minutes && s.minutes > 0 ? s.minutes : DEFAULT_SET_MINUTES),\n      0,\n    );\n    const totalCalories = Math.round(calculateCaloriesFromMET(STRENGTH_MET, weightKg, totalMinutes));\n    const names = Array.from(new Set(sets.map((s) => s.exercise))).join(', ');\n    addWorkoutLog({\n      id: `gym-${today}`,\n      date: today,\n      type: WORKOUT_TYPE,\n      durationMinutes: totalMinutes,\n      caloriesBurned: totalCalories,\n      notes: `Gym: ${sets.length} set${sets.length === 1 ? '' : 's'} - ${names}`,\n    });\n  }, [workoutLogs, today, removeWorkoutLog, addWorkoutLog]);",
    'GymPage daily sync',
  );

  g = mustReplace(
    g,
    "  const addSet = () => {\n    const w = parseFloat(weight);\n    const r = parseInt(reps, 10);\n    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(r) || r <= 0) return;\n    const info = EXERCISES.find((e) => e.name === selected);\n    const newSet: StrengthSet = {\n      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,\n      date: today,\n      exercise: selected,\n      muscle: info?.muscle || 'Other',\n      weight: w,\n      reps: r,\n      timestamp: new Date().toISOString(),\n    };\n    const currentPr = store.sets\n      .filter((s) => s.exercise === selected)\n      .reduce((best, s) => Math.max(best, estimatedOneRepMax(s.weight, s.reps)), 0);\n    persist({ ...store, sets: [...store.sets, newSet] });\n    const e1rm = estimatedOneRepMax(w, r);\n    setSaved(e1rm > currentPr && currentPr > 0 ? `New PR! ${selected} ${w}kg × ${r} (e1RM ${e1rm}kg)` : '');\n    setReps('');\n    setSecondsLeft(store.restSeconds);\n    setRunning(true);\n  };\n\n  const removeSet = (id: string) => {\n    persist({ ...store, sets: store.sets.filter((s) => s.id !== id) });\n  };",
    "  const addSet = () => {\n    const w = parseFloat(weight);\n    const r = parseInt(reps, 10);\n    const m = parseInt(minutes, 10);\n    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(r) || r <= 0) return;\n    const durationMin = Number.isFinite(m) && m > 0 ? Math.min(m, 180) : DEFAULT_SET_MINUTES;\n    const info = EXERCISES.find((e) => e.name === selected);\n    const newSet: StrengthSet = {\n      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,\n      date: today,\n      exercise: selected,\n      muscle: info?.muscle || 'Other',\n      weight: w,\n      reps: r,\n      minutes: durationMin,\n      calories: Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, durationMin)),\n      timestamp: new Date().toISOString(),\n    };\n    const currentPr = store.sets\n      .filter((s) => s.exercise === selected)\n      .reduce((best, s) => Math.max(best, estimatedOneRepMax(s.weight, s.reps)), 0);\n    const nextSets = [...store.sets, newSet];\n    persist({ ...store, sets: nextSets });\n    syncDailyWorkout(nextSets, bodyWeightKg);\n    const e1rm = estimatedOneRepMax(w, r);\n    setSaved(\n      e1rm > currentPr && currentPr > 0\n        ? `New PR! ${selected} ${w}kg × ${r} (e1RM ${e1rm}kg) · ${newSet.calories} cal added to Dashboard`\n        : `${newSet.calories} cal added to Dashboard`,\n    );\n    setReps('');\n    setMinutes(String(DEFAULT_SET_MINUTES));\n    setSecondsLeft(store.restSeconds);\n    setRunning(true);\n  };\n\n  const removeSet = (id: string) => {\n    const nextSets = store.sets.filter((s) => s.id !== id);\n    persist({ ...store, sets: nextSets });\n    syncDailyWorkout(nextSets, bodyWeightKg);\n  };",
    'GymPage add/remove set',
  );

  g = mustReplace(
    g,
    '        {/* Exercise picker */}',
    "        {/* Auto calorie burn from today's gym sets */}\n        <Card className=\"border-orange-200/70 dark:border-orange-900/40 bg-orange-50/50 dark:bg-orange-950/10\">\n          <CardContent className=\"p-4\">\n            <div className=\"flex items-center gap-3\">\n              <div className=\"h-10 w-10 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0\">\n                <Flame className=\"h-5 w-5 text-orange-500\" />\n              </div>\n              <div className=\"flex-1 min-w-0\">\n                <p className=\"text-sm font-semibold\">Calories burned today</p>\n                <p className=\"text-[11px] text-muted-foreground\">\n                  Auto estimate: {bodyWeightKg} kg × {STRENGTH_MET} MET × set minutes. Added to Dashboard.\n                </p>\n              </div>\n              <p className=\"text-2xl font-bold text-orange-500 tabular-nums\">{todayGymCalories} <span className=\"text-xs font-medium\">cal</span></p>\n            </div>\n            {todayGymLog && (\n              <p className=\"text-[11px] text-muted-foreground mt-2\">\n                Saved workout: {todayGymLog.durationMinutes} min · {todayGymLog.caloriesBurned} cal\n              </p>\n            )}\n          </CardContent>\n        </Card>\n\n        {/* Exercise picker */}",
    'GymPage calories card',
  );

  g = mustReplace(
    g,
    "            <div className=\"flex items-end gap-2\">\n              <div className=\"flex-1\">\n                <label className=\"text-xs text-muted-foreground\">Weight (kg)</label>\n                <Input\n                  type=\"number\"\n                  inputMode=\"decimal\"\n                  value={weight}\n                  placeholder={lastSession ? String(lastSession.weight) : '40'}\n                  onChange={(e) => setWeight(e.target.value)}\n                  className=\"h-10 rounded-xl\"\n                />\n              </div>\n              <div className=\"flex-1\">\n                <label className=\"text-xs text-muted-foreground\">Reps</label>\n                <Input\n                  type=\"number\"\n                  inputMode=\"numeric\"\n                  value={reps}\n                  placeholder={lastSession ? String(lastSession.reps) : '8'}\n                  onChange={(e) => setReps(e.target.value)}\n                  className=\"h-10 rounded-xl\"\n                />\n              </div>\n              <Button onClick={addSet} className=\"h-10 rounded-xl text-white\" style={{ backgroundColor: '#6366f1' }}>\n                <Plus className=\"h-4 w-4 mr-1\" /> Set\n              </Button>\n            </div>",
    "            <div className=\"grid grid-cols-3 gap-2\">\n              <div>\n                <label className=\"text-xs text-muted-foreground\" htmlFor=\"gym-weight\">Weight (kg)</label>\n                <Input\n                  id=\"gym-weight\"\n                  type=\"number\"\n                  inputMode=\"decimal\"\n                  value={weight}\n                  placeholder={lastSession ? String(lastSession.weight) : '40'}\n                  onChange={(e) => setWeight(e.target.value)}\n                  className=\"h-10 rounded-xl\"\n                />\n              </div>\n              <div>\n                <label className=\"text-xs text-muted-foreground\" htmlFor=\"gym-reps\">Reps</label>\n                <Input\n                  id=\"gym-reps\"\n                  type=\"number\"\n                  inputMode=\"numeric\"\n                  value={reps}\n                  placeholder={lastSession ? String(lastSession.reps) : '8'}\n                  onChange={(e) => setReps(e.target.value)}\n                  className=\"h-10 rounded-xl\"\n                />\n              </div>\n              <div>\n                <label className=\"text-xs text-muted-foreground\" htmlFor=\"gym-minutes\">Minutes</label>\n                <Input\n                  id=\"gym-minutes\"\n                  type=\"number\"\n                  inputMode=\"numeric\"\n                  value={minutes}\n                  placeholder=\"3\"\n                  onChange={(e) => setMinutes(e.target.value)}\n                  className=\"h-10 rounded-xl\"\n                />\n              </div>\n            </div>\n            <Button onClick={addSet} className=\"w-full h-10 rounded-xl text-white\" style={{ backgroundColor: '#6366f1' }}>\n              <Plus className=\"h-4 w-4 mr-1\" /> Add set\n            </Button>\n            <p className=\"text-[11px] text-muted-foreground\">\n              Minutes = time for this set and its rest. Default is {DEFAULT_SET_MINUTES} min.\n              {' '}Estimated burn for this set:{' '}\n              <span className=\"font-semibold text-orange-500\">\n                {Math.round(\n                  calculateCaloriesFromMET(\n                    STRENGTH_MET,\n                    bodyWeightKg,\n                    parseInt(minutes, 10) > 0 ? Math.min(parseInt(minutes, 10), 180) : DEFAULT_SET_MINUTES,\n                  ),\n                )} cal\n              </span>\n            </p>",
    'GymPage set inputs',
  );

  g = mustReplace(
    g,
    "                        {s.weight} kg × {s.reps} · e1RM {estimatedOneRepMax(s.weight, s.reps)} kg\n                      </p>",
    "                        {s.weight} kg × {s.reps} · e1RM {estimatedOneRepMax(s.weight, s.reps)} kg\n                        {' '}· {s.minutes ?? DEFAULT_SET_MINUTES} min · {s.calories ?? Math.round(calculateCaloriesFromMET(STRENGTH_MET, bodyWeightKg, s.minutes ?? DEFAULT_SET_MINUTES))} cal\n                      </p>",
    'GymPage set row',
  );
}
fs.writeFileSync(gymPath, g);
console.log('GymPage: auto calories applied');

// ---------------------------------------------------------------------------
// 2. DashboardPage.tsx
// ---------------------------------------------------------------------------
const dashPath = path.join(appDir, 'src/components/pages/DashboardPage.tsx');
if (!fs.existsSync(dashPath)) fail('DashboardPage.tsx not found at ' + dashPath);
let d = fs.readFileSync(dashPath, 'utf8');

if (!d.includes('WORKOUT / GYM CALORIES BURNED')) {
  d = mustReplace(
    d,
    "        {/* ================================================================== */}\n        {/* 2. QUICK ACTION BUTTONS (4-column with badges + animation)          */}\n        {/* ================================================================== */}",
    "        {/* ================================================================== */}\n        {/* WORKOUT / GYM CALORIES BURNED (auto from Gym + Activity logs)       */}\n        {/* ================================================================== */}\n        <Card className=\"rounded-2xl border-orange-200/70 dark:border-orange-900/40 bg-orange-50/50 dark:bg-orange-950/10\">\n          <CardContent className=\"p-4 flex items-center gap-3\">\n            <div className=\"h-10 w-10 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0\">\n              <Flame className=\"h-5 w-5 text-orange-500\" />\n            </div>\n            <div className=\"flex-1 min-w-0\">\n              <p className=\"text-sm font-semibold\">Calories burned today</p>\n              <p className=\"text-[11px] text-muted-foreground\">\n                Gym and workouts · added to Burned and Net\n              </p>\n            </div>\n            <p className=\"text-2xl font-bold text-orange-500 tabular-nums\">\n              {todayCaloriesBurned.toLocaleString()} <span className=\"text-xs font-medium\">kcal</span>\n            </p>\n          </CardContent>\n        </Card>\n\n        {/* ================================================================== */}\n        {/* 2. QUICK ACTION BUTTONS (4-column with badges + animation)          */}\n        {/* ================================================================== */}",
    'DashboardPage burn card',
  );
}
fs.writeFileSync(dashPath, d);
console.log('DashboardPage: gym burn card applied');

// ---------------------------------------------------------------------------
// 3. Vital chain — the workflow calls this script, so it chains the rest of
//    the overlay from here: the emerald/teal UI codemod + Android styles.
// ---------------------------------------------------------------------------
const repoRoot = process.cwd();
const vitalScript = fileURLToPath(new URL('./apply-vital-ui.mjs', import.meta.url));
if (!fs.existsSync(vitalScript)) {
  console.error('ERROR: patch/app/apply-vital-ui.mjs not found — Vital UI overlay incomplete');
  process.exit(1);
}
const vital = spawnSync('node', [vitalScript, appDir], { stdio: 'inherit' });
if (vital.status !== 0) process.exit(vital.status || 1);

const styleSrc = path.join(repoRoot, 'patch', 'android', 'res', 'values', 'styles.xml');
if (fs.existsSync(styleSrc)) {
  const styleDir = path.join(repoRoot, 'android', 'res', 'values');
  fs.mkdirSync(styleDir, { recursive: true });
  fs.copyFileSync(styleSrc, path.join(styleDir, 'styles.xml'));
  console.log('android: Vital styles.xml applied (emerald status bar)');
} else {
  console.log('android: styles.xml overlay not present — skipped (non-fatal)');
}
console.log('overlay chain complete');
