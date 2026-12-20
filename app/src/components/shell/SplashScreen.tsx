'use client';

import { useEffect, useState } from 'react';

export default function SplashScreen() {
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
