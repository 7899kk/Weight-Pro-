'use client';

import { localDateStr } from '@/lib/date';
import { useState } from 'react';
import { useAppStore } from '@/stores/app-store';

export default function WorkoutLoggerPage() {
  const { addWorkoutLog, bodyStats, navigateTo } = useAppStore();
  const [type, setType] = useState('Walk');
  const [duration, setDuration] = useState('30');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const exercises = [
    { name: 'Walk', met: 3.5 },
    { name: 'Run', met: 8.3 },
    { name: 'Cycle', met: 6.8 },
    { name: 'Swim', met: 6.0 },
    { name: 'Yoga', met: 2.5 },
    { name: 'Gym/Weights', met: 5.0 },
    { name: 'Dance', met: 4.5 },
    { name: 'Football', met: 7.0 },
    { name: 'Badminton', met: 5.5 },
    { name: 'Cricket', met: 4.8 },
    { name: 'HIIT', met: 8.0 },
    { name: 'Aerobics', met: 6.0 },
  ];

  const selectedExercise = exercises.find((e) => e.name === type);
  const weightKg = bodyStats?.currentWeight || 70;
  const durationMin = parseInt(duration) || 0;
  const caloriesBurned = selectedExercise ? Math.round(selectedExercise.met * weightKg * (durationMin / 60)) : 0;

  const handleSave = () => {
    if (!durationMin) return;
    setSaving(true);
    addWorkoutLog({
      id: Date.now().toString(),
      date: localDateStr(),
      type,
      durationMinutes: durationMin,
      caloriesBurned,
      notes,
    });
    setSaving(false);
    navigateTo('dashboard');
  };

  return (
    <div className="min-h-screen bg-[#0a0c10] pb-24">
      <div className="sticky top-0 z-10 bg-[#0a0c10]/88 backdrop-blur-md border-b border-white/[0.06] px-4 py-3 flex items-center gap-3">
        <button onClick={() => useAppStore.getState().goBack()} className="p-2 rounded-lg hover:bg-white/[0.06]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <h1 className="text-lg font-semibold">Log Workout</h1>
      </div>
      <div className="p-4 space-y-4">
        <div>
          <label className="text-sm font-medium text-[#9aa4b6] mb-2 block">Exercise type</label>
          <div className="grid grid-cols-3 gap-2">
            {exercises.map((ex) => (
              <button
                key={ex.name}
                onClick={() => setType(ex.name)}
                className={`p-3 rounded-xl border text-center transition-all ${
                  type === ex.name
                    ? 'border-[#8b7cff] bg-[#8b7cff]/15 text-[#c4bbff]'
                    : 'border-white/[0.07] bg-[#12161d] text-[#c9d1de]'
                }`}
              >
                <span className="text-xs font-medium block">{ex.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-sm font-medium text-[#9aa4b6] mb-1 block">Duration (minutes)</label>
          <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-white/10 bg-[#12161d] text-lg text-white" placeholder="30" />
        </div>
        <div>
          <label className="text-sm font-medium text-[#9aa4b6] mb-1 block">Notes (optional)</label>
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-white/10 bg-[#12161d] text-white" placeholder="How did it feel?" />
        </div>
        <div className="edge-card p-4 text-center">
          <p className="text-sm text-[#9aa4b6]">Estimated calories burned</p>
          <p className="text-3xl font-bold text-[#a99bff]">{caloriesBurned}</p>
          <p className="text-xs text-[#7b8598] mt-1">{selectedExercise?.met} MET × {weightKg}kg × {durationMin}min</p>
        </div>
        <button onClick={handleSave} disabled={!durationMin || saving} className="w-full py-3.5 bg-gradient-to-r from-[#7c6cff] to-[#a99bff] text-white rounded-xl font-semibold text-lg disabled:opacity-50 active:scale-95 transition-transform">
          {saving ? 'Saving...' : 'Log workout'}
        </button>
      </div>
    </div>
  );
}
