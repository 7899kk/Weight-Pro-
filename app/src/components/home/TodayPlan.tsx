'use client';

import { UtensilsCrossed, Plus, Scale, Dumbbell, Trophy } from 'lucide-react';
import { PlanRow } from '@/components/home/edge-parts';

export default function TodayPlan({
  eaten, kcalLeft, water, waterGoal, kgToGo, burned, streak, onFood, onWater, onWeigh, onGym,
}: {
  eaten: number; kcalLeft: number; water: number; waterGoal: number; kgToGo: number;
  burned: number; streak: number; onFood: () => void; onWater: () => void; onWeigh: () => void; onGym: () => void;
}) {
  return (
    <>
      <div className="mt-6 flex items-center justify-between">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Today&apos;s plan</h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-[#9aa4b6]">
          <Trophy className="h-3 w-3" /> {streak} day streak
        </span>
      </div>
      <div className="edge-card mt-3 divide-y divide-white/[0.06] overflow-hidden py-0">
        <PlanRow
          icon={<UtensilsCrossed className="h-[18px] w-[18px]" />}
          tint="linear-gradient(135deg,#7c6cff,#a99bff)"
          title="Log your next meal"
          sub={eaten > 0 ? `${eaten} kcal eaten, ${kcalLeft} left` : 'Start with breakfast'}
          right="Food"
          onClick={onFood}
        />
        <PlanRow
          icon={<Plus className="h-[18px] w-[18px]" />}
          tint="linear-gradient(135deg,#3b82f6,#4aa8ff)"
          title="Drink water"
          sub={`${(water / 1000).toFixed(1)} L of ${(waterGoal / 1000).toFixed(1)} L`}
          right="Water"
          onClick={onWater}
        />
        <PlanRow
          icon={<Scale className="h-[18px] w-[18px]" />}
          tint="linear-gradient(135deg,#eab308,#facc15)"
          title="Daily weigh-in"
          sub={kgToGo > 0 ? `${kgToGo.toFixed(1)} kg to target` : 'Target reached'}
          right="Weigh"
          onClick={onWeigh}
        />
        <PlanRow
          icon={<Dumbbell className="h-[18px] w-[18px]" />}
          tint="linear-gradient(135deg,#10b981,#34d399)"
          title="Train today"
          sub={burned > 0 ? `${burned} kcal burned` : 'No workout logged yet'}
          right="Gym"
          onClick={onGym}
        />
      </div>
    </>
  );
}
