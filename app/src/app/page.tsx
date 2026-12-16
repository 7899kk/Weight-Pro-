'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAppStore } from '@/stores/app-store';
import dynamic from 'next/dynamic';
import { House, UtensilsCrossed, Activity, ChartColumn, UserRound, Sparkles } from 'lucide-react';

// Hydration-safe client mount detection using React 19 pattern
const emptySubscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;
function useIsMounted() {
  return useSyncExternalStore(emptySubscribe, getSnapshot, getServerSnapshot);
}

// Dynamic imports for code splitting & performance
const AuthPage = dynamic(() => import('@/components/pages/AuthPage'), { ssr: false });
const OnboardingPage = dynamic(() => import('@/components/pages/OnboardingPage'), { ssr: false });
const DashboardPage = dynamic(() => import('@/components/pages/DashboardPage'), { ssr: false });
const FoodLogPage = dynamic(() => import('@/components/pages/FoodLogPage'), { ssr: false });
const FoodDatabasePage = dynamic(() => import('@/components/pages/FoodDatabasePage'), { ssr: false });
const WeightTrackerPage = dynamic(() => import('@/components/pages/WeightTrackerPage'), { ssr: false });
const ActivityPage = dynamic(() => import('@/components/pages/ActivityPage'), { ssr: false });
const SleepPage = dynamic(() => import('@/components/pages/SleepPage'), { ssr: false });
const HydrationPage = dynamic(() => import('@/components/pages/HydrationPage'), { ssr: false });
const VitalsPage = dynamic(() => import('@/components/pages/VitalsPage'), { ssr: false });
const BMIPage = dynamic(() => import('@/components/pages/BMIPage'), { ssr: false });
const AnalyticsPage = dynamic(() => import('@/components/pages/AnalyticsPage'), { ssr: false });
const AIChatPage = dynamic(() => import('@/components/pages/AIChatPage'), { ssr: false });
const ExportPage = dynamic(() => import('@/components/pages/ExportPage'), { ssr: false });
const ReportsPage = dynamic(() => import('@/components/pages/ReportsPage'), { ssr: false });
const AchievementsPage = dynamic(() => import('@/components/pages/AchievementsPage'), { ssr: false });
const SettingsPage = dynamic(() => import('@/components/pages/SettingsPage'), { ssr: false });
const HealthConnectPage = dynamic(() => import('@/components/pages/HealthConnectPage'), { ssr: false });
const GymPage = dynamic(() => import('@/components/pages/GymPage'), { ssr: false });

// Simple inline pages
function ProgressPhotosPage() {
  const { progressPhotos, addProgressPhoto, removeProgressPhoto, bodyStats } = useAppStore();
  const [showAdd, setShowAdd] = useState(false);
  const [notes, setNotes] = useState('');

  const handleAddPhoto = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          addProgressPhoto({
            id: Date.now().toString(),
            date: new Date().toISOString().split('T')[0],
            photo: reader.result as string,
            weight: bodyStats?.currentWeight,
            notes,
          });
          setNotes('');
          setShowAdd(false);
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/50 via-rose-25 to-cream dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 pb-24">
      <div className="sticky top-0 z-10 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800 px-4 py-3 flex items-center gap-3">
        <button onClick={() => useAppStore.getState().goBack()} className="p-2 rounded-lg hover:bg-pink-50 dark:hover:bg-gray-800">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <h1 className="text-lg font-semibold">Progress Photos</h1>
      </div>
      <div className="p-4">
        <button
          onClick={() => setShowAdd(true)}
          className="w-full py-3 bg-gradient-to-r from-pink-500 to-rose-500 text-white rounded-xl font-semibold mb-4 active:scale-95 transition-transform shadow-lg shadow-pink-200/50"
        >
          📸 Add Progress Photo
        </button>
        {showAdd && (
          <div className="bg-white dark:bg-gray-900 rounded-xl p-4 mb-4 border border-pink-100 dark:border-gray-800 shadow-sm">
            <input
              type="text"
              placeholder="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-pink-200 dark:border-gray-700 bg-pink-50/50 dark:bg-gray-800 mb-3"
            />
            <div className="flex gap-2">
              <button onClick={handleAddPhoto} className="flex-1 py-2 bg-gradient-to-r from-pink-500 to-rose-500 text-white rounded-lg font-medium">Choose Photo</button>
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 bg-gray-100 dark:bg-gray-800 rounded-lg font-medium">Cancel</button>
            </div>
          </div>
        )}
        {progressPhotos.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <p className="text-4xl mb-3">📸</p>
            <p className="font-medium">No progress photos yet</p>
            <p className="text-sm mt-1">Take weekly photos to track your visual progress</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {progressPhotos.map((photo) => (
              <div key={photo.id} className="bg-white dark:bg-gray-900 rounded-xl overflow-hidden border border-pink-100 dark:border-gray-800 shadow-sm">
                <div className="aspect-square bg-pink-50 dark:bg-gray-800">
                  <img src={photo.photo} alt="Progress" className="w-full h-full object-cover" />
                </div>
                <div className="p-2">
                  <p className="text-xs text-gray-400">{photo.date}</p>
                  {photo.weight && <p className="text-xs font-medium">{photo.weight} kg</p>}
                  {photo.notes && <p className="text-xs text-gray-400 truncate">{photo.notes}</p>}
                  <button onClick={() => removeProgressPhoto(photo.id)} className="text-xs text-red-500 mt-1">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function WorkoutLoggerPage() {
  const { addWorkoutLog, bodyStats, navigateTo } = useAppStore();
  const [type, setType] = useState('Walk');
  const [duration, setDuration] = useState('30');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const exercises = [
    { name: 'Walk', icon: '🚶', met: 3.5 },
    { name: 'Run', icon: '🏃', met: 8.3 },
    { name: 'Cycle', icon: '🚴', met: 6.8 },
    { name: 'Swim', icon: '🏊', met: 6.0 },
    { name: 'Yoga', icon: '🧘', met: 2.5 },
    { name: 'Gym/Weights', icon: '🏋️', met: 5.0 },
    { name: 'Dance', icon: '💃', met: 4.5 },
    { name: 'Football', icon: '⚽', met: 7.0 },
    { name: 'Badminton', icon: '🏸', met: 5.5 },
    { name: 'Cricket', icon: '🏏', met: 4.8 },
    { name: 'HIIT', icon: '🤸', met: 8.0 },
    { name: 'Aerobics', icon: '💪', met: 6.0 },
  ];

  const selectedExercise = exercises.find(e => e.name === type);
  const weightKg = bodyStats?.currentWeight || 70;
  const durationMin = parseInt(duration) || 0;
  const caloriesBurned = selectedExercise ? Math.round(selectedExercise.met * weightKg * (durationMin / 60)) : 0;

  const handleSave = () => {
    if (!durationMin) return;
    setSaving(true);
    addWorkoutLog({
      id: Date.now().toString(),
      date: new Date().toISOString().split('T')[0],
      type,
      durationMinutes: durationMin,
      caloriesBurned,
      notes,
    });
    setSaving(false);
    navigateTo('dashboard');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/50 via-rose-25 to-cream dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 pb-24">
      <div className="sticky top-0 z-10 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800 px-4 py-3 flex items-center gap-3">
        <button onClick={() => useAppStore.getState().goBack()} className="p-2 rounded-lg hover:bg-pink-50 dark:hover:bg-gray-800">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <h1 className="text-lg font-semibold">Log Workout</h1>
      </div>
      <div className="p-4 space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-500 mb-2 block">Exercise Type</label>
          <div className="grid grid-cols-3 gap-2">
            {exercises.map((ex) => (
              <button
                key={ex.name}
                onClick={() => setType(ex.name)}
                className={`p-3 rounded-xl border text-center transition-all ${
                  type === ex.name
                    ? 'border-pink-500 bg-pink-50 dark:bg-pink-900/20 text-pink-600 dark:text-pink-400 shadow-sm'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-pink-300'
                }`}
              >
                <span className="text-xl block">{ex.icon}</span>
                <span className="text-xs font-medium block mt-1">{ex.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-sm font-medium text-gray-500 mb-1 block">Duration (minutes)</label>
          <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-pink-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-lg" placeholder="30" />
        </div>
        <div>
          <label className="text-sm font-medium text-gray-500 mb-1 block">Notes (optional)</label>
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-pink-200 dark:border-gray-700 bg-white dark:bg-gray-900" placeholder="How did it feel?" />
        </div>
        <div className="bg-gradient-to-r from-pink-50 to-rose-50 dark:from-pink-900/10 dark:to-rose-900/10 rounded-xl p-4 text-center border border-pink-100 dark:border-pink-800/30">
          <p className="text-sm text-gray-500">Estimated Calories Burned</p>
          <p className="text-3xl font-bold text-pink-600 dark:text-pink-400">{caloriesBurned}</p>
          <p className="text-xs text-gray-400 mt-1">{selectedExercise?.met} MET × {weightKg}kg × {durationMin}min</p>
        </div>
        <button onClick={handleSave} disabled={!durationMin || saving} className="w-full py-3.5 bg-gradient-to-r from-pink-500 to-rose-500 text-white rounded-xl font-semibold text-lg disabled:opacity-50 active:scale-95 transition-transform shadow-lg shadow-pink-200/50">
          {saving ? 'Saving...' : 'Log Workout'}
        </button>
      </div>
    </div>
  );
}

// ===========================================================================
// Bottom Navigation — Pink Theme
// ===========================================================================

function BottomNav() {
  const { currentPage, navigateTo } = useAppStore();
  const hiddenPages = ['splash', 'auth', 'onboarding', 'ai-chat'];
  if (hiddenPages.includes(currentPage)) return null;

  const tabs = [
    { page: 'dashboard' as const, icon: House, label: 'Home' },
    { page: 'food-log' as const, icon: UtensilsCrossed, label: 'Food' },
    { page: 'activity' as const, icon: Activity, label: 'Activity' },
    { page: 'analytics' as const, icon: ChartColumn, label: 'Stats' },
    { page: 'settings' as const, icon: UserRound, label: 'Profile' },
  ];

  return (
    <nav className="wp-nav">
      <div className="wp-nav-inner">
        <div className="flex items-center justify-around px-1">
          {tabs.map((tab) => {
            const isActive = currentPage === tab.page;
            const Icon = tab.icon;
            return (
              <button
                key={tab.page}
                onClick={() => navigateTo(tab.page)}
                className={`wp-nav-item ${isActive ? 'is-active' : ''}`}
                aria-label={tab.label}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 1.9} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

// ===========================================================================
// AI Chat Robot Bubble — 3D Animated
// ===========================================================================

function AIChatBubble() {
  const { currentPage, navigateTo } = useAppStore();
  const hiddenPages = ['splash', 'auth', 'onboarding', 'ai-chat'];
  if (hiddenPages.includes(currentPage)) return null;

  return (
    <button onClick={() => navigateTo('ai-chat')} className="wp-fab" aria-label="AI Chat">
      <Sparkles className="h-6 w-6" strokeWidth={2} />
    </button>
  );
}

// ===========================================================================
// Splash Screen — 3D Animated WEIGHT PRO with Typewriter Credits
// ===========================================================================

function SplashScreen() {
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) { clearInterval(interval); return 100; }
        return p + 4;
      });
    }, 40);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (progress >= 100) {
      const t = setTimeout(() => setFadeOut(true), 400);
      return () => clearTimeout(t);
    }
  }, [progress]);

  return (
    <div className={`wp-splash transition-all duration-500 ${fadeOut ? 'opacity-0 scale-[0.99]' : 'opacity-100'}`}>
      <div className="wp-splash-logo">
        <img src="/app-logo.png" alt="Weight Pro" className="h-20 w-20 object-contain" />
      </div>

      <h1 className="mt-6 text-2xl font-semibold tracking-tight">WEIGHT PRO</h1>
      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
        Calories, weight and health in one place
      </p>

      <div className="wp-splash-bar mt-8">
        <span style={{ width: `${progress}%` }} />
      </div>

      <p className="mt-6 text-[10px] uppercase tracking-[0.2em] text-slate-400">
        Made by Karthik · Scorpio Productions
      </p>
    </div>
  );
}

// ===========================================================================
// Main App Router
// ===========================================================================

export default function HomePage() {
  const { currentPage, isAuthenticated, onboardingComplete, theme } = useAppStore();
  const mounted = useIsMounted();
  const [splashComplete, setSplashComplete] = useState(false);

  // Show splash for typewriter credits, then transition
  useEffect(() => {
    if (!mounted) return;
    const t = setTimeout(() => {
      setSplashComplete(true);
    }, 4500);
    return () => clearTimeout(t);
  }, [mounted]);

  // Theme management — default to light for pink theme
  useEffect(() => {
    if (!splashComplete) return;
    const effectiveTheme = theme === 'system'
      ? 'light' // Force light for pink/cream theme
      : theme;
    document.documentElement.classList.toggle('dark', effectiveTheme === 'dark');
  }, [theme, splashComplete]);

  // PWA shortcut routing: read ?page= query param or #hash from URL
  useEffect(() => {
    if (!splashComplete) return;
    if (!isAuthenticated || !onboardingComplete) return;

    const params = new URLSearchParams(window.location.search);
    const pageParam = params.get('page');
    const hashPage = window.location.hash.replace('#', '');
    const targetPage = pageParam || hashPage;

    const validPages: string[] = [
      'food-log', 'weight-tracker', 'ai-chat', 'dashboard',
      'food-database', 'activity', 'sleep', 'hydration',
      'vitals', 'bmi', 'analytics', 'progress-photos', 'gym',
      'export', 'reports', 'achievements', 'health-connect', 'settings',
    ];

    if (targetPage && validPages.includes(targetPage)) {
      useAppStore.getState().navigateTo(targetPage as any);
      // Clean up URL so it doesn't re-navigate on refresh
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('page');
      cleanUrl.hash = '';
      window.history.replaceState({}, '', cleanUrl.pathname);
    }
  }, [splashComplete, isAuthenticated, onboardingComplete]);

  // Auto-navigate based on auth/onboarding state
  useEffect(() => {
    if (!splashComplete) return;
    if (currentPage === 'splash') return;

    if (!isAuthenticated) {
      if (currentPage !== 'auth') {
        useAppStore.getState().navigateTo('auth');
      }
    } else if (!onboardingComplete) {
      if (currentPage !== 'onboarding') {
        useAppStore.getState().navigateTo('onboarding');
      }
    } else if (currentPage === 'auth' || currentPage === 'onboarding' || (currentPage as string) === 'splash') {
      useAppStore.getState().navigateTo('dashboard');
    }
  }, [isAuthenticated, onboardingComplete, currentPage, splashComplete]);

  // SSR: render minimal placeholder to avoid hydration mismatch
  if (!mounted) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: 'linear-gradient(135deg, #f5f6fb 0%, #ede9fe 20%, #ddd6fe 40%, #c4b5fd 60%, #6366f1 80%, #4f46e5 100%)' }}
        suppressHydrationWarning
      />
    );
  }

  // Client: show splash screen, then app
  if (!splashComplete) {
    return <SplashScreen />;
  }

  // Route to the correct page
  const renderPage = () => {
    switch (currentPage) {
      case 'auth': return <AuthPage />;
      case 'onboarding': return <OnboardingPage />;
      case 'dashboard': return <DashboardPage />;
      case 'food-log': return <FoodLogPage />;
      case 'food-database': return <FoodDatabasePage />;
      case 'weight-tracker': return <WeightTrackerPage />;
      case 'activity': return <ActivityPage />;
      case 'workout-logger': return <WorkoutLoggerPage />;
      case 'gym': return <GymPage />;
      case 'sleep': return <SleepPage />;
      case 'hydration': return <HydrationPage />;
      case 'vitals': return <VitalsPage />;
      case 'bmi': return <BMIPage />;
      case 'analytics': return <AnalyticsPage />;
      case 'ai-chat': return <AIChatPage />;
      case 'progress-photos': return <ProgressPhotosPage />;
      case 'export': return <ExportPage />;
      case 'reports': return <ReportsPage />;
      case 'achievements': return <AchievementsPage />;
      case 'health-connect': return <HealthConnectPage />;
      case 'settings': return <SettingsPage />;
      default: return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/30 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950" suppressHydrationWarning>
      {renderPage()}
      <BottomNav />
      <AIChatBubble />
    </div>
  );
}
