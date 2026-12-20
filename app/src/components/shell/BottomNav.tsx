'use client';

import { useAppStore } from '@/stores/app-store';
import { House, UtensilsCrossed, Activity, ChartColumn, UserRound, Sparkles } from 'lucide-react';

const HIDDEN = ['splash', 'auth', 'onboarding', 'ai-chat'];

export function BottomNav() {
  const { currentPage, navigateTo } = useAppStore();
  if (HIDDEN.includes(currentPage)) return null;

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

export function AIChatBubble() {
  const { currentPage, navigateTo } = useAppStore();
  if (HIDDEN.includes(currentPage)) return null;

  return (
    <button onClick={() => navigateTo('ai-chat')} className="wp-fab" aria-label="AI Chat">
      <Sparkles className="h-6 w-6" strokeWidth={2} />
    </button>
  );
}
