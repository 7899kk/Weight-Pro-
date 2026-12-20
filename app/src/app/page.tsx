'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAppStore } from '@/stores/app-store';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';
import './edge-dark.css';
import { BottomNav, AIChatBubble } from '@/components/shell/BottomNav';
import SplashScreen from '@/components/shell/SplashScreen';
import ProgressPhotosPage from '@/components/home/ProgressPhotosPage';
import WorkoutLoggerPage from '@/components/home/WorkoutLoggerPage';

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
// Edge-style home screen (dark canvas, three rings, at-a-glance stats).
const EdgeHomePage = dynamic(() => import('@/components/pages/EdgeHomePage'), { ssr: false });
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

// ===========================================================================
// Main App Router
// ===========================================================================

export default function HomePage() {
  useEffect(() => {
    const onStorageError = () => toast.error('Phone storage is full. Export a backup and delete old photos or data.');
    window.addEventListener('wp:storage-error', onStorageError);
    return () => window.removeEventListener('wp:storage-error', onStorageError);
  }, []);

  const { currentPage, isAuthenticated, onboardingComplete, theme } = useAppStore();
  const mounted = useIsMounted();
  const [splashComplete, setSplashComplete] = useState(false);

  // Show splash for the logo, then transition
  useEffect(() => {
    if (!mounted) return;
    const t = setTimeout(() => {
      setSplashComplete(true);
    }, 4500);
    return () => clearTimeout(t);
  }, [mounted]);

  // Theme: the app now uses the dark "Edge" look by default.
  useEffect(() => {
    if (!splashComplete) return;
    const effectiveTheme = theme === 'system' ? 'dark' : theme;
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
        style={{ background: '#0a0c10' }}
        suppressHydrationWarning
      />
    );
  }

  if (!splashComplete) {
    return <SplashScreen />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'auth': return <AuthPage />;
      case 'onboarding': return <OnboardingPage />;
      case 'dashboard': return <EdgeHomePage />;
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
      default: return <EdgeHomePage />;
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0c10]" suppressHydrationWarning>
      {renderPage()}
      <BottomNav />
      <AIChatBubble />
    </div>
  );
}
