'use client';

// Edge-style home screen for WEIGHT PRO.
// Layout ideas follow the OpenStrap "edge" app (dark canvas, big rings,
// "at a glance" stats, a short plan list). All code here is written for this
// app and reads live data from the local store.

import { localDateStr } from '@/lib/date';
import { useAppStore } from '@/stores/app-store';
import type { AppPage } from '@/lib/types';
import {
  Settings, Sparkles, Flame, Droplets, Moon, Footprints, HeartPulse,
  UtensilsCrossed, Scale, Trophy,
} from 'lucide-react';
import { Ring, Tile, greeting } from '@/components/home/edge-parts';
import TodayPlan from '@/components/home/TodayPlan';

export default function EdgeHomePage() {
  const {
    currentUser, bodyStats, dailyGoals, foodLogs, hydrationLogs, sleepLogs,
    workoutLogs, vitalsLogs, weightLogs, todaySteps, streaks, navigateTo,
  } = useAppStore();

  const today = localDateStr();
  const go = (p: AppPage) => () => navigateTo(p);

  const todaysFood = foodLogs.filter((f) => f.date === today);
  const eaten = Math.round(todaysFood.reduce((s, f) => s + f.calories, 0));
  const protein = Math.round(todaysFood.reduce((s, f) => s + f.protein, 0));

  const calorieGoal = dailyGoals?.calorieGoal ?? 2000;
  const stepGoal = dailyGoals?.stepGoal ?? 8000;
  const waterGoal = dailyGoals?.waterGoalMl ?? dailyGoals?.waterGoal ?? 2500;
  const sleepGoal = dailyGoals?.sleepGoalHours ?? 8;

  const water = hydrationLogs
    .filter((h) => h.date === today)
    .reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0);

  const sleepToday = sleepLogs.find((s) => s.date === today) ?? null;
  const sleepHours = sleepToday?.totalHours ?? 0;

  const burned = Math.round(
    workoutLogs.filter((w) => w.date === today).reduce((s, w) => s + (w.caloriesBurned ?? 0), 0),
  );

  const latestVitals = vitalsLogs.length > 0 ? vitalsLogs[vitalsLogs.length - 1] : null;
  const restingHr = latestVitals?.heartRateResting ?? null;

  const sortedWeights = [...weightLogs].sort((a, b) => a.date.localeCompare(b.date));
  const lastWeight = sortedWeights.length > 0
    ? (sortedWeights[sortedWeights.length - 1].weightKg ?? sortedWeights[sortedWeights.length - 1].weight)
    : bodyStats?.currentWeight ?? 0;
  const targetWeight = bodyStats?.targetWeight ?? 0;
  const startWeight = sortedWeights.length > 0
    ? (sortedWeights[0].weightKg ?? sortedWeights[0].weight)
    : lastWeight;

  // Weight progress: 0% at the first logged weight, 100% at the target.
  const totalToLose = Math.abs(startWeight - targetWeight);
  const lost = Math.abs(startWeight - lastWeight);
  const weighProgress = totalToLose > 0.1 ? Math.min(1, lost / totalToLose) : 0;
  const kgToGo = Math.max(0, Math.abs(lastWeight - targetWeight));

  const stepsPct = stepGoal > 0 ? Math.min(100, Math.round((todaySteps / stepGoal) * 100)) : 0;
  const kcalLeft = Math.max(0, calorieGoal - eaten);
  const streak = streaks?.currentStreak ?? 0;
  const firstName = (currentUser?.name || 'there').split(' ')[0];

  const dateLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  return (
    <div className="edge-shell min-h-screen pb-28 text-white">
      <div className="mx-auto w-full max-w-md px-4 pt-5">
        {/* ---------- greeting ---------- */}
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-[27px] font-bold leading-tight tracking-[-0.03em]">
              {greeting()}, {firstName}
            </h1>
            <p className="mt-0.5 text-[14px] text-[#9aa4b6]">{dateLabel}</p>
          </div>
          <button
            onClick={go('ai-chat')}
            aria-label="Ask the AI coach"
            className="edge-icon-btn"
          >
            <Sparkles className="h-[18px] w-[18px]" />
          </button>
          <button onClick={go('settings')} aria-label="Settings" className="edge-icon-btn">
            <Settings className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* ---------- rings ---------- */}
        <section className="edge-card mt-5 px-4 py-5">
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col items-center">
              <Ring value={eaten} max={calorieGoal} color="#8b7cff">
                <Flame className="h-5 w-5" />
              </Ring>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7b8598]">Calories</p>
              <p className="text-[17px] font-semibold tabular-nums">{eaten}</p>
              <p className="text-[11px] text-[#7b8598]">of {calorieGoal}</p>
            </div>
            <div className="flex flex-col items-center">
              <Ring value={water / 1000} max={waterGoal / 1000} color="#4aa8ff">
                <Droplets className="h-5 w-5" />
              </Ring>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7b8598]">Water</p>
              <p className="text-[17px] font-semibold tabular-nums">{(water / 1000).toFixed(1)}L</p>
              <p className="text-[11px] text-[#7b8598]">of {(waterGoal / 1000).toFixed(1)}L</p>
            </div>
            <div className="flex flex-col items-center">
              <Ring value={sleepHours} max={sleepGoal} color="#34d399">
                <Moon className="h-5 w-5" />
              </Ring>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7b8598]">Sleep</p>
              <p className="text-[17px] font-semibold tabular-nums">
                {sleepHours > 0 ? `${Math.floor(sleepHours)}h ${Math.round((sleepHours % 1) * 60)}m` : '—'}
              </p>
              <p className="text-[11px] text-[#7b8598]">of {sleepGoal}h</p>
            </div>
          </div>
        </section>

        {/* ---------- weight ---------- */}
        <button
          onClick={go('weight-tracker')}
          className="edge-card mt-3 w-full px-4 py-4 text-left active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[12px] font-medium text-[#9aa4b6]">Weight</p>
              <p className="mt-1 flex items-baseline gap-1">
                <span className="text-[30px] font-semibold leading-none tracking-tight tabular-nums">
                  {lastWeight ? lastWeight.toFixed(1) : '—'}
                </span>
                <span className="text-[13px] text-[#9aa4b6]">kg</span>
              </p>
              <p className="mt-1 text-[12px] text-[#7b8598]">
                {targetWeight ? `Target ${targetWeight.toFixed(1)} kg` : 'Set a target in Profile'}
                {bodyStats?.targetDate ? ` by ${bodyStats.targetDate}` : ''}
              </p>
            </div>
            <div className="flex w-[104px] flex-col items-end gap-2">
              <Ring value={weighProgress} max={1} size={64} stroke={7} color="#facc15">
                <Scale className="h-4 w-4" />
              </Ring>
              <p className="text-[11px] text-[#7b8598]">
                {kgToGo > 0 ? `${kgToGo.toFixed(1)} kg to go` : 'Target reached'}
              </p>
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.round(weighProgress * 100)}%`, background: 'linear-gradient(90deg,#7c6cff,#facc15)' }}
            />
          </div>
        </button>

        {/* ---------- at a glance ---------- */}
        <h2 className="mt-6 text-[17px] font-semibold tracking-[-0.01em]">At a glance</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Tile
            icon={<Footprints className="h-4 w-4" />}
            iconBg="rgba(52,211,153,0.14)"
            iconColor="#34d399"
            title="Steps"
            value={todaySteps.toLocaleString('en-IN')}
            foot={`${stepsPct}% of ${stepGoal.toLocaleString('en-IN')}`}
            onClick={go('activity')}
          />
          <Tile
            icon={<Flame className="h-4 w-4" />}
            iconBg="rgba(255,138,76,0.14)"
            iconColor="#ff8a4c"
            title="Active energy"
            value={burned.toLocaleString('en-IN')}
            unit="kcal"
            foot={`${kcalLeft} kcal left to eat`}
            onClick={go('activity')}
          />
          <Tile
            icon={<HeartPulse className="h-4 w-4" />}
            iconBg="rgba(244,114,182,0.14)"
            iconColor="#f472b6"
            title="Resting heart rate"
            value={restingHr ? String(restingHr) : '—'}
            unit={restingHr ? 'bpm' : undefined}
            foot={restingHr ? 'Last reading' : 'Add in Vitals'}
            onClick={go('vitals')}
          />
          <Tile
            icon={<UtensilsCrossed className="h-4 w-4" />}
            iconBg="rgba(139,124,255,0.16)"
            iconColor="#a99bff"
            title="Protein"
            value={String(protein)}
            unit="g"
            foot={`${todaysFood.length} item${todaysFood.length === 1 ? '' : 's'} logged today`}
            onClick={go('food-log')}
          />
        </div>

        <TodayPlan
          eaten={eaten}
          kcalLeft={kcalLeft}
          water={water}
          waterGoal={waterGoal}
          kgToGo={kgToGo}
          burned={burned}
          streak={streak}
          onFood={go('food-log')}
          onWater={go('hydration')}
          onWeigh={go('weight-tracker')}
          onGym={go('gym')}
        />
      </div>
    </div>
  );
}
