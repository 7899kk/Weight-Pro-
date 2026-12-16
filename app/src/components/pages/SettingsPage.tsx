'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAppStore } from '@/stores/app-store';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  ArrowLeft, User, Settings, Heart, Target, Palette, Database,
  Info, Trash2, Download, Upload, RefreshCw, CheckCircle2,
  Shield, Moon, Sun, Monitor, Smartphone, ChevronRight, LogOut,
  Bell, Globe, Type, HardDrive, AlertTriangle, Camera,
  Key, Eye, EyeOff, Loader2, Zap, Bot, Scale, Lock,
} from 'lucide-react';
import { toast } from 'sonner';

// =============================================================================
// Settings Page Component
// =============================================================================

export default function SettingsPage() {
  const {
    currentUser, bodyStats, healthConditions, lifestyle, dailyGoals, preferences,
    healthConnectStatus, apiKeys, updateUser, setBodyStats, setHealthConditions,
    setLifestyle, setDailyGoals, setPreferences, clearAllData,
    setHealthConnectStatus, syncHealthConnectData, setApiKeys, navigateTo, goBack, logout,
  } = useAppStore();

  // ===========================================================================
  // Profile State
  // ===========================================================================

  const [name, setName] = useState(currentUser?.name ?? '');
  const [email, setEmail] = useState(currentUser?.email ?? '');
  const [profileSaved, setProfileSaved] = useState(false);

  // ===========================================================================
  // API Keys State
  // ===========================================================================

  // Pre-fill with stored keys, falling back to built-in defaults so the
  // inputs always show a usable value on first launch.
  const DEFAULT_KEYS = {
    geminiApiKey: '',
    groqApiKey: '',
    glmApiKey: '',
    openRouterApiKey: '',
  };

  const [geminiKey, setGeminiKey] = useState(apiKeys?.geminiApiKey || DEFAULT_KEYS.geminiApiKey);
  const [groqKey, setGroqKey] = useState(apiKeys?.groqApiKey || DEFAULT_KEYS.groqApiKey);
  const [glmKey, setGlmKey] = useState(apiKeys?.glmApiKey || DEFAULT_KEYS.glmApiKey);
  const [openRouterKey, setOpenRouterKey] = useState(apiKeys?.openRouterApiKey || DEFAULT_KEYS.openRouterApiKey);

  // Universal paste — drop any provider's key in one field; it is detected
  // by its prefix/shape and routed to the matching provider automatically.
  const [universalKey, setUniversalKey] = useState('');
  const [universalHint, setUniversalHint] = useState('');

  const detectKeyProvider = (raw: string): 'gemini' | 'groq' | 'glm' | 'openrouter' | '' => {
    const k = raw.trim();
    if (!k) return '';
    if (k.startsWith('gsk_')) return 'groq';
    if (k.startsWith('AIza')) return 'gemini';
    if (k.startsWith('sk-or-')) return 'openrouter';
    if (/^[A-Za-z0-9]{12,}\.[A-Za-z0-9]{8,}$/.test(k)) return 'glm';
    return '';
  };

  const handleUniversalPaste = useCallback((raw: string) => {
    setUniversalKey(raw);
    if (!raw.trim()) {
      setUniversalHint('');
      return;
    }
    const p = detectKeyProvider(raw);
    if (!p) {
      setUniversalHint('Unrecognized key format — paste it into the matching field below.');
      return;
    }
    const label = p === 'groq' ? 'Groq' : p === 'gemini' ? 'Gemini' : p === 'openrouter' ? 'OpenRouter' : 'GLM';
    if (p === 'groq') setGroqKey(raw.trim());
    else if (p === 'gemini') setGeminiKey(raw.trim());
    else if (p === 'openrouter') setOpenRouterKey(raw.trim());
    else setGlmKey(raw.trim());
    setUniversalKey('');
    setUniversalHint(`${label} key detected — filled below. Tap "Save API Keys" to use it.`);
    toast.success(`${label} key detected`);
  }, []);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [showGlmKey, setShowGlmKey] = useState(false);
  const [showOpenRouterKey, setShowOpenRouterKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [testingGroq, setTestingGroq] = useState(false);
  const [testingGlm, setTestingGlm] = useState(false);
  const [testingOpenRouter, setTestingOpenRouter] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState<'idle' | 'success' | 'error'>('idle');
  const [groqTestResult, setGroqTestResult] = useState<'idle' | 'success' | 'error'>('idle');
  const [glmTestResult, setGlmTestResult] = useState<'idle' | 'success' | 'error'>('idle');
  const [openRouterTestResult, setOpenRouterTestResult] = useState<'idle' | 'success' | 'error'>('idle');

  // ===========================================================================
  // AI Section Lock (passcode gate)
  // ===========================================================================

  // Only the djb2 hash of the passcode is kept here, never the passcode.
  const AI_PASS_HASH = 2088255787;
  const [aiUnlocked, setAiUnlocked] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  const [passValue, setPassValue] = useState('');
  const [passError, setPassError] = useState('');
  const [passFails, setPassFails] = useState(0);
  const [passLockedUntil, setPassLockedUntil] = useState(0);
  const [passNow, setPassNow] = useState(Date.now());

  const passLocked = passLockedUntil > passNow;

  useEffect(() => {
    if (!passLockedUntil) return;
    const id = setInterval(() => setPassNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [passLockedUntil]);

  useEffect(() => {
    if (passLockedUntil && passNow >= passLockedUntil) {
      setPassLockedUntil(0);
      setPassFails(0);
    }
  }, [passNow, passLockedUntil]);

  const djb2Hash = (value: string) => {
    let h = 5381;
    for (let i = 0; i < value.length; i++) h = ((h * 33) + value.charCodeAt(i)) >>> 0;
    return h;
  };

  const openAiGate = useCallback(() => {
    if (aiUnlocked) {
      setAiOpen(true);
      return;
    }
    setPassValue('');
    setPassError('');
    setPassOpen(true);
  }, [aiUnlocked]);

  const handleUnlockAi = useCallback(() => {
    if (passLocked) return;
    if (djb2Hash(passValue) === AI_PASS_HASH) {
      setAiUnlocked(true);
      setAiOpen(true);
      setPassOpen(false);
      setPassValue('');
      setPassError('');
      setPassFails(0);
    } else {
      const fails = passFails + 1;
      setPassValue('');
      if (fails >= 5) {
        setPassFails(0);
        setPassLockedUntil(Date.now() + 60000);
        setPassNow(Date.now());
        setPassError('Too many tries. Wait 60 seconds.');
      } else {
        setPassFails(fails);
        setPassError('Wrong passcode');
      }
    }
  }, [passValue, passLocked, passFails]);

  const closeAiScreen = useCallback(() => {
    setAiOpen(false);
    setAiUnlocked(false);
    setPassValue('');
  }, []);

  // ===========================================================================
  // Goals State
  // ===========================================================================

  const [calorieGoal, setCalorieGoal] = useState(String(dailyGoals?.calorieGoal ?? 2000));
  const [stepGoal, setStepGoal] = useState(String(dailyGoals?.stepGoal ?? 10000));
  const [waterGoal, setWaterGoal] = useState(String(dailyGoals?.waterGoalMl ?? 2500));
  const [sleepGoal, setSleepGoal] = useState(String(dailyGoals?.sleepGoalHours ?? 7));
  const [workoutDays, setWorkoutDays] = useState(String(dailyGoals?.workoutDaysPerWeek ?? 3));
  const [goalsSaved, setGoalsSaved] = useState(false);

  // ===========================================================================
  // Profile Save
  // ===========================================================================

  const handleSaveProfile = useCallback(() => {
    if (!name.trim()) {
      toast.error('Name cannot be empty');
      return;
    }
    updateUser({ name: name.trim(), email: email.trim() });
    setProfileSaved(true);
    toast.success('Profile updated!');
    setTimeout(() => setProfileSaved(false), 2000);
  }, [name, email, updateUser]);

  // ===========================================================================
  // Goals Save
  // ===========================================================================

  const handleSaveGoals = useCallback(() => {
    const cal = parseInt(calorieGoal);
    const steps = parseInt(stepGoal);
    const water = parseInt(waterGoal);
    const sleep = parseFloat(sleepGoal);
    const workout = parseInt(workoutDays);

    if (isNaN(cal) || cal < 500 || cal > 10000) {
      toast.error('Calorie goal must be between 500-10000');
      return;
    }
    if (isNaN(steps) || steps < 1000 || steps > 50000) {
      toast.error('Step goal must be between 1000-50000');
      return;
    }
    if (isNaN(water) || water < 500 || water > 10000) {
      toast.error('Water goal must be between 500-10000 ml');
      return;
    }
    if (isNaN(sleep) || sleep < 4 || sleep > 12) {
      toast.error('Sleep goal must be between 4-12 hours');
      return;
    }
    if (isNaN(workout) || workout < 0 || workout > 7) {
      toast.error('Workout days must be between 0-7');
      return;
    }

    setDailyGoals({
      calorieGoal: cal,
      stepGoal: steps,
      waterGoalMl: water,
      sleepGoalHours: sleep,
      workoutDaysPerWeek: workout,
    });
    setGoalsSaved(true);
    toast.success('Goals updated!');
    setTimeout(() => setGoalsSaved(false), 2000);
  }, [calorieGoal, stepGoal, waterGoal, sleepGoal, workoutDays, setDailyGoals]);

  // ===========================================================================
  // Preferences
  // ===========================================================================

  const currentTheme = preferences?.theme ?? 'Auto';
  const currentFontSize = preferences?.fontSize ?? 'M';
  const currentNotifications = preferences?.notifications ?? true;
  const currentLanguage = preferences?.language ?? 'English';

  const handleThemeChange = useCallback((theme: 'Light' | 'Dark' | 'Auto') => {
    setPreferences({
      ...(preferences ?? {
        unitSystem: 'Metric',
        wakeUpTime: '07:00',
        sleepTime: '23:00',
        notifications: true,
        theme: 'Auto',
        fontSize: 'M',
        language: 'English',
        dailyWeightPrompt: true,
        weightReminderTime: '08:00',
      }),
      theme,
    });
    // Also set the app theme for immediate visual feedback
    const { setTheme } = useAppStore.getState();
    setTheme(theme === 'Auto' ? 'system' : theme.toLowerCase() as 'light' | 'dark');
    toast.success(`Theme set to ${theme}`);
  }, [preferences, setPreferences]);

  const handleFontSizeChange = useCallback((fontSize: 'S' | 'M' | 'L' | 'XL') => {
    setPreferences({
      ...(preferences ?? {
        unitSystem: 'Metric',
        wakeUpTime: '07:00',
        sleepTime: '23:00',
        notifications: true,
        theme: 'Auto',
        fontSize: 'M',
        language: 'English',
        dailyWeightPrompt: true,
        weightReminderTime: '08:00',
      }),
      fontSize,
    });
    toast.success(`Font size set to ${fontSize}`);
  }, [preferences, setPreferences]);

  const handleNotificationsToggle = useCallback((notifications: boolean) => {
    setPreferences({
      ...(preferences ?? {
        unitSystem: 'Metric',
        wakeUpTime: '07:00',
        sleepTime: '23:00',
        notifications: true,
        theme: 'Auto',
        fontSize: 'M',
        language: 'English',
        dailyWeightPrompt: true,
        weightReminderTime: '08:00',
      }),
      notifications,
    });
    toast.success(notifications ? 'Notifications enabled' : 'Notifications disabled');
  }, [preferences, setPreferences]);

  const handleLanguageChange = useCallback((language: 'English' | 'Hindi') => {
    setPreferences({
      ...(preferences ?? {
        unitSystem: 'Metric',
        wakeUpTime: '07:00',
        sleepTime: '23:00',
        notifications: true,
        theme: 'Auto',
        fontSize: 'M',
        language: 'English',
        dailyWeightPrompt: true,
        weightReminderTime: '08:00',
      }),
      language,
    });
    toast.success(`Language set to ${language}`);
  }, [preferences, setPreferences]);

  const handleDailyWeightPromptToggle = useCallback((dailyWeightPrompt: boolean) => {
    setPreferences({
      ...(preferences ?? {
        unitSystem: 'Metric',
        wakeUpTime: '07:00',
        sleepTime: '23:00',
        notifications: true,
        theme: 'Auto',
        fontSize: 'M',
        language: 'English',
        dailyWeightPrompt: true,
        weightReminderTime: '08:00',
      }),
      dailyWeightPrompt,
    });
    toast.success(dailyWeightPrompt ? 'Daily weight prompt enabled' : 'Daily weight prompt disabled');
  }, [preferences, setPreferences]);

  const handleWeightReminderTimeChange = useCallback((weightReminderTime: string) => {
    setPreferences({
      ...(preferences ?? {
        unitSystem: 'Metric',
        wakeUpTime: '07:00',
        sleepTime: '23:00',
        notifications: true,
        theme: 'Auto',
        fontSize: 'M',
        language: 'English',
        dailyWeightPrompt: true,
        weightReminderTime: '08:00',
      }),
      weightReminderTime,
    });
    toast.success(`Weight reminder set to ${weightReminderTime}`);
  }, [preferences, setPreferences]);

  // ===========================================================================
  // Health Connect
  // ===========================================================================

  const handleHealthConnectToggle = useCallback(async () => {
    if (healthConnectStatus?.connected) {
      setHealthConnectStatus({
        connected: false,
        provider: 'none',
        lastSyncAt: null,
        syncEnabled: false,
        permissions: [],
      });
      toast.success('Health Connect disconnected');
    } else {
      // Try to connect to Android Health Connect API first
      try {
        // Check if the Android Health Connect API is available (Median.co / Android WebView)
        const healthConnectAPI = (window as unknown as Record<string, unknown>).androidHealthConnect;
        if (healthConnectAPI && typeof (healthConnectAPI as { requestPermissions?: () => Promise<string> }).requestPermissions === 'function') {
          const result = await (healthConnectAPI as { requestPermissions: () => Promise<string> }).requestPermissions();
          const permissions = JSON.parse(result);
          setHealthConnectStatus({
            connected: true,
            provider: 'Android Health Connect',
            lastSyncAt: new Date().toISOString(),
            syncEnabled: true,
            permissions: permissions.granted || ['steps', 'heart_rate', 'sleep', 'exercise', 'blood_glucose', 'blood_pressure', 'oxygen_saturation'],
          });
          syncHealthConnectData();
          toast.success('Android Health Connect connected!');
          return;
        }
      } catch {
        console.log('Android Health Connect API not available, using simulation');
      }

      // Try Web API for health data (experimental)
      try {
        if ('requestPermission' in navigator) {
          // Some browsers support health-related permissions
          console.log('Checking for browser health APIs...');
        }
      } catch {
        // ignore
      }

      // Fallback: Simulate connection with realistic health data
      setHealthConnectStatus({
        connected: true,
        provider: 'Health Connect (Simulated)',
        lastSyncAt: new Date().toISOString(),
        syncEnabled: true,
        permissions: ['steps', 'heart_rate', 'sleep', 'exercise', 'blood_glucose', 'blood_pressure', 'oxygen_saturation'],
      });
      syncHealthConnectData();
      toast.success('Health Connect connected! Syncing health data...');
    }
  }, [healthConnectStatus, setHealthConnectStatus, syncHealthConnectData]);

  const handleSyncNow = useCallback(() => {
    syncHealthConnectData();
    toast.success('Syncing with Health Connect...');
  }, [syncHealthConnectData]);

  const hcLastSync = useMemo(() => {
    const hc = healthConnectStatus as unknown as Record<string, unknown>;
    const lastSync = (hc.lastSyncAt as string) || (hc.lastSyncTime as string);
    if (!lastSync) return 'Never';
    const diff = Date.now() - new Date(lastSync).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }, [healthConnectStatus]);

  // ===========================================================================
  // API Key Handlers
  // ===========================================================================

  const handleSaveApiKeys = useCallback(() => {
    setApiKeys({
      geminiApiKey: geminiKey.trim(),
      groqApiKey: groqKey.trim(),
      glmApiKey: glmKey.trim(),
      openRouterApiKey: openRouterKey.trim(),
    });
    toast.success('API keys saved securely!');
  }, [geminiKey, groqKey, glmKey, openRouterKey, setApiKeys]);

  const handleTestApiKey = useCallback(async (provider: 'gemini' | 'groq' | 'glm' | 'openrouter', key: string) => {
    // GLM doesn't require an API key — skip the empty-key check for it
    if (provider !== 'glm' && !key.trim()) {
      const label = provider === 'gemini' ? 'Gemini' : provider === 'groq' ? 'Groq' : 'OpenRouter';
      toast.error(`Please enter a ${label} API key first`);
      return;
    }

    const setLoading = provider === 'gemini' ? setTestingGemini : provider === 'groq' ? setTestingGroq : provider === 'openrouter' ? setTestingOpenRouter : setTestingGlm;
    const setResult = provider === 'gemini' ? setGeminiTestResult : provider === 'groq' ? setGroqTestResult : provider === 'openrouter' ? setOpenRouterTestResult : setGlmTestResult;
    const providerLabel = provider === 'gemini' ? 'Gemini' : provider === 'groq' ? 'Groq' : provider === 'openrouter' ? 'OpenRouter' : 'GLM';

    setLoading(true);
    setResult('idle');

    try {
      // Build the correct endpoint per provider
      // Groq: GET /api/ai/groq?apiKey=...
      // Gemini: GET /api/ai/gemini?apiKey=...
      // OpenRouter: GET /api/ai/openrouter?apiKey=...
      // GLM: GET /api/ai/glm  (no apiKey needed)
      let endpoint: string;
      if (provider === 'glm') {
        endpoint = key.trim() ? `/api/ai/glm?apiKey=${encodeURIComponent(key.trim())}` : '/api/ai/glm';
      } else if (provider === 'openrouter') {
        endpoint = `/api/ai/openrouter?apiKey=${encodeURIComponent(key.trim())}`;
      } else {
        endpoint = `/api/ai/${provider}?apiKey=${encodeURIComponent(key.trim())}`;
      }

      const response = await fetch(endpoint);
      const data = await response.json();

      if (data.success) {
        setResult('success');
        toast.success(`${providerLabel} API is working! ✅`);
      } else {
        setResult('error');
        toast.error(`${providerLabel} test failed: ${data.error || 'Invalid key'}`);
      }
    } catch (error) {
      setResult('error');
      toast.error('Connection failed. Check your internet.');
    } finally {
      setLoading(false);
      // Reset result after 5 seconds
      setTimeout(() => setResult('idle'), 5000);
    }
  }, []);

  // ===========================================================================
  // Profile Photo
  // ===========================================================================

  const handleProfilePhotoChange = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        toast.error('Image must be less than 2MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = (evt) => {
        const base64 = evt.target?.result as string;
        updateUser({ profilePhoto: base64 });
        toast.success('Profile photo updated!');
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }, [updateUser]);

  // ===========================================================================
  // Clear Data
  // ===========================================================================

  const handleClearData = useCallback(() => {
    clearAllData();
    toast.success('All data cleared');
  }, [clearAllData]);

  const handleDeleteAccount = useCallback(() => {
    clearAllData();
    toast.success('Account deleted');
  }, [clearAllData]);

  // ===========================================================================
  // Render
  // ===========================================================================

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/50 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Settings</h1>
            <p className="text-xs text-muted-foreground">Manage your profile & preferences</p>
          </div>
          <Settings className="h-5 w-5 text-[#6366f1]" />
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
        {/* ================================================================== */}
        {/* PROFILE SECTION                                                    */}
        {/* ================================================================== */}
        <Card className="border-0 shadow-lg shadow-pink-100/50 dark:shadow-pink-900/10">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4 text-[#6366f1]" />
              Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Profile Photo */}
            <div className="flex items-center gap-4">
              <button onClick={handleProfilePhotoChange} className="group relative" aria-label="Change profile photo">
                <Avatar className="w-16 h-16 border-2 border-[#6366f1]">
                  <AvatarImage src={currentUser?.profilePhoto} alt={currentUser?.name} />
                  <AvatarFallback className="bg-pink-100 dark:bg-pink-900/30 text-[#6366f1] text-xl font-bold">
                    {(currentUser?.name || 'U').charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="absolute inset-0 rounded-full bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-5 h-5 text-white" />
                </div>
              </button>
              <div>
                <p className="text-sm font-medium">Tap to change photo</p>
                <p className="text-xs text-muted-foreground">Max 2MB, JPG/PNG</p>
              </div>
            </div>

            <Separator />

            {/* Name */}
            <div>
              <Label htmlFor="settings-name" className="text-sm">Name</Label>
              <Input
                id="settings-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="mt-1"
              />
            </div>

            {/* Email */}
            <div>
              <Label htmlFor="settings-email" className="text-sm">Email</Label>
              <Input
                id="settings-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="mt-1"
              />
            </div>

            <Button
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              onClick={handleSaveProfile}
            >
              {profileSaved ? (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  Saved!
                </>
              ) : (
                'Save Profile'
              )}
            </Button>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* HEALTH CONNECT SECTION                                             */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Heart className="h-4 w-4 text-[#6366f1]" />
              Health Connect
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Connection Status */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${healthConnectStatus?.connected ? 'bg-green-100 dark:bg-green-900/30' : 'bg-gray-100 dark:bg-gray-800'}`}>
                  {healthConnectStatus?.connected ? (
                    <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                  ) : (
                    <Shield className="w-4 h-4 text-gray-400" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium">
                    {healthConnectStatus?.connected ? 'Connected' : 'Not Connected'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {healthConnectStatus?.connected
                      ? `${(healthConnectStatus as unknown as Record<string, unknown>).provider as string || 'Health Connect'} • Synced ${hcLastSync}`
                      : 'Connect to sync health data'}
                  </p>
                </div>
              </div>
              <Button
                variant={healthConnectStatus?.connected ? 'outline' : 'default'}
                size="sm"
                className={healthConnectStatus?.connected ? 'border-red-200 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400' : ''}
                style={!healthConnectStatus?.connected ? { backgroundColor: '#6366f1' } : {}}
                onClick={handleHealthConnectToggle}
              >
                {healthConnectStatus?.connected ? 'Disconnect' : 'Connect'}
              </Button>
            </div>

            {/* Permissions List */}
            {healthConnectStatus?.connected && (
              <>
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Permissions Granted:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(['Steps', 'Heart Rate', 'Sleep', 'Exercise', 'Blood Glucose', 'Blood Pressure', 'SpO2', 'Weight', 'Distance', 'Floors', 'Hydration', 'VO2 Max'] as const).map((perm) => (
                      <Badge
                        key={perm}
                        variant="secondary"
                        className="text-[10px] bg-pink-50 text-pink-700 dark:bg-pink-900/20 dark:text-pink-400"
                      >
                        <CheckCircle2 className="w-3 h-3 mr-0.5" />
                        {perm}
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* Last Sync with Live Indicator */}
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800/50">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                    </span>
                    <span className="text-xs font-medium text-green-700 dark:text-green-400">Live Sync Active</span>
                  </div>
                  <span className="text-xs text-green-600 dark:text-green-400">Last: {hcLastSync}</span>
                </div>

                {/* Sync Now */}
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleSyncNow}
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Sync Now
                </Button>

                {/* Open Full Health Connect Page */}
                <Button
                  variant="outline"
                  className="w-full border-pink-200 dark:border-pink-800 text-[#6366f1] hover:bg-pink-50 dark:hover:bg-pink-900/20"
                  onClick={() => navigateTo('health-connect')}
                >
                  <Heart className="w-4 h-4 mr-2" />
                  Open Health Connect Dashboard
                  <ChevronRight className="w-4 h-4 ml-auto" />
                </Button>
              </>
            )}

            {/* Explanation */}
            {!healthConnectStatus?.connected && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-pink-50 dark:bg-pink-950/10 border border-pink-200 dark:border-pink-800">
                  <p className="text-xs text-pink-700 dark:text-pink-300">
                    Health Connect syncs data from Google Fit, Samsung Health, Fitbit, Mi Fitness, boAt, Noise, OnePlus Health, Garmin, and other health apps.
                    Your data stays private and is never shared with third parties.
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/10 border border-blue-200 dark:border-blue-800">
                  <p className="text-xs text-blue-700 dark:text-blue-400">
                    📱 <strong>Android APK:</strong> When installed as an Android app via Median.co, Health Connect connects to the native Android Health Connect API for real step, heart rate, sleep, SpO2, blood glucose, blood pressure, and exercise data.
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/10 border border-amber-200 dark:border-amber-800">
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    ⚡ <strong>Web Preview:</strong> In the browser, Health Connect uses realistic simulated data for preview. All features work the same way. Auto-sync runs every 15 minutes.
                  </p>
                </div>

                {/* Connect Button - More Prominent */}
                <Button
                  className="w-full h-12 text-base font-semibold"
                  style={{ backgroundColor: '#6366f1' }}
                  onClick={handleHealthConnectToggle}
                >
                  <Heart className="w-5 h-5 mr-2" />
                  Connect Health Connect
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* AI SECTION — one locked row; opens the AI screen after the passcode */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#6366f1]" />
              AI
            </CardTitle>
            <CardDescription className="text-xs">
              AI key, engine and status. Protected with your passcode.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <button
              onClick={openAiGate}
              className="w-full flex items-center justify-between rounded-xl border border-indigo-100 dark:border-gray-800 bg-white/70 dark:bg-gray-900/60 px-4 py-3 transition active:scale-[0.99] hover:border-indigo-200 dark:hover:border-gray-700"
              aria-label="Open AI settings"
            >
              <span className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md shadow-indigo-500/20">
                  <Bot className="w-5 h-5 text-white" />
                </span>
                <span className="text-left">
                  <span className="block text-sm font-semibold text-gray-900 dark:text-white">AI</span>
                  <span className="block text-[11px] text-muted-foreground flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Tap to unlock
                  </span>
                </span>
              </span>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          </CardContent>
        </Card>

        {/* AI passcode dialog */}
        <AlertDialog open={passOpen} onOpenChange={(o) => { setPassOpen(o); if (!o) { setPassValue(''); setPassError(''); } }}>
          <AlertDialogContent className="max-w-xs rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4 text-[#6366f1]" />
                AI is locked
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs">
                Enter your passcode to manage the AI keys.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Passcode"
              value={passValue}
              disabled={passLocked}
              onChange={(e) => { setPassValue(e.target.value); setPassError(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleUnlockAi(); } }}
            />
            {passError && <p className="text-xs text-red-500">{passError}</p>}
            {passLocked && (
              <p className="text-xs text-amber-600">
                Wait {Math.ceil((passLockedUntil - passNow) / 1000)} s before the next try.
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => { setPassOpen(false); setPassValue(''); setPassError(''); }}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction disabled={passLocked} onClick={(e) => { e.preventDefault(); handleUnlockAi(); }}>
                Unlock
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* AI KEYS SCREEN — full-screen overlay, opens after the passcode */}
        {aiOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="sticky top-0 z-10 bg-white/90 dark:bg-gray-950/90 backdrop-blur-md border-b border-indigo-100 dark:border-gray-800">
              <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
                <Button variant="ghost" size="icon" onClick={closeAiScreen} aria-label="Back to settings">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                  <h1 className="text-xl font-bold text-gray-900 dark:text-white">AI</h1>
                  <p className="text-xs text-muted-foreground">Paste, view and test your AI keys</p>
                </div>
                <Button variant="ghost" size="icon" onClick={closeAiScreen} aria-label="Lock AI settings">
                  <Lock className="h-5 w-5 text-[#6366f1]" />
                </Button>
              </div>
            </div>
            <div className="max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Key className="h-4 w-4 text-[#6366f1]" />
              AI API Keys
            </CardTitle>
            <CardDescription className="text-xs">
              Add your own API keys for AI features. Keys are stored locally only.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Universal paste — one field for ANY provider's key */}
            <div className="space-y-2">
              <Label className="text-sm font-semibold flex items-center gap-2">
                <Key className="w-4 h-4 text-[#6366f1]" />
                Paste any API key
              </Label>
              <Input
                type="text"
                autoComplete="off"
                placeholder="Groq, Gemini, GLM or OpenRouter — detected automatically"
                value={universalKey}
                onChange={(e) => handleUniversalPaste(e.target.value)}
                className="rounded-xl"
              />
              {universalHint && (
                <p className="text-xs text-indigo-700 dark:text-indigo-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> {universalHint}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Free keys: Groq → console.groq.com (starts with gsk_) · GLM → open.bigmodel.cn or z.ai (looks like id.secret) · Gemini → aistudio.google.com · OpenRouter → openrouter.ai/keys
              </p>
            </div>

            {/* How the fallback works */}
            <div className="p-3 rounded-lg bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-200 dark:border-indigo-800">
              <p className="text-xs text-indigo-800 dark:text-indigo-300 flex items-start gap-2">
                <Shield className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Smart fallback:</strong> when one provider&apos;s free limit runs out, the app automatically switches to your next key. If every provider is used up, AI pauses and tells you — limits reset the next day. Keys are stored only on your device.
                </span>
              </p>
            </div>

            <Separator />

            {/* GLM (Zhipu) — free flash tier */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Bot className="w-4 h-4 text-indigo-600" />
                  GLM API Key (free tier — glm-4-flash)
                </Label>
                {glmTestResult === 'success' && (
                  <Badge className="bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 text-[10px]">
                    <CheckCircle2 className="w-3 h-3 mr-1" /> Working
                  </Badge>
                )}
                {glmTestResult === 'error' && (
                  <Badge className="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 text-[10px]">
                    Failed
                  </Badge>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    type={showGlmKey ? 'text' : 'password'}
                    placeholder="GLM key looks like id.secret — free at open.bigmodel.cn"
                    value={glmKey}
                    onChange={(e) => setGlmKey(e.target.value)}
                    className="pr-10 rounded-xl"
                  />
                  <button
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowGlmKey(!showGlmKey)}
                  >
                    {showGlmKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-xl border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-400"
                  disabled={testingGlm}
                  onClick={() => handleTestApiKey('glm', glmKey)}
                >
                  {testingGlm ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test'}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Get a free key in 2 minutes: open <span className="font-semibold">open.bigmodel.cn</span> (or <span className="font-semibold">z.ai</span>) → sign in → API Keys → Create. The free glm-4-flash tier needs no card.
              </p>
            </div>

            <Separator />

            {/* Optional External APIs Header */}
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <p className="text-xs font-semibold text-muted-foreground">Optional Enhancements (not required)</p>
            </div>

            {/* Gemini API Key — Optional Enhancement */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Zap className="w-4 h-4 text-blue-500" />
                  Google Gemini API Key
                </Label>
                {geminiTestResult === 'success' && (
                  <Badge className="bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400 text-[10px]">
                    <CheckCircle2 className="w-3 h-3 mr-1" /> Working
                  </Badge>
                )}
                {geminiTestResult === 'error' && (
                  <Badge className="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 text-[10px]">
                    Failed
                  </Badge>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    type={showGeminiKey ? 'text' : 'password'}
                    placeholder="AIza..."
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    className="pr-10 rounded-xl"
                  />
                  <button
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowGeminiKey(!showGeminiKey)}
                  >
                    {showGeminiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-xl"
                  disabled={testingGemini || !geminiKey.trim()}
                  onClick={() => handleTestApiKey('gemini', geminiKey)}
                >
                  {testingGemini ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test'}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Optional second key. Only used if Groq fails. Free key at
                aistudio.google.com (free tier, no card). This app allows 30 photo scans per day.
              </p>
            </div>

            <Separator />

            {/* Groq API Key — Optional Enhancement */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Bot className="w-4 h-4 text-orange-500" />
                  Groq API Key
                </Label>
                {groqTestResult === 'success' && (
                  <Badge className="bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400 text-[10px]">
                    <CheckCircle2 className="w-3 h-3 mr-1" /> Working
                  </Badge>
                )}
                {groqTestResult === 'error' && (
                  <Badge className="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 text-[10px]">
                    Failed
                  </Badge>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    type={showGroqKey ? 'text' : 'password'}
                    placeholder="gsk_..."
                    value={groqKey}
                    onChange={(e) => setGroqKey(e.target.value)}
                    className="pr-10 rounded-xl"
                  />
                  <button
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowGroqKey(!showGroqKey)}
                  >
                    {showGroqKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-xl"
                  disabled={testingGroq || !groqKey.trim()}
                  onClick={() => handleTestApiKey('groq', groqKey)}
                >
                  {testingGroq ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test'}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Main key for food photos. Free at console.groq.com: 1,000 requests a
                day and 200,000 tokens a day. One photo uses about 2,048 tokens.
              </p>
            </div>

            <Separator />

            {/* OpenRouter API Key — Optional Enhancement */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Globe className="w-4 h-4 text-green-500" />
                  OpenRouter API Key
                </Label>
                {openRouterTestResult === 'success' && (
                  <Badge className="bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400 text-[10px]">
                    <CheckCircle2 className="w-3 h-3 mr-1" /> Working
                  </Badge>
                )}
                {openRouterTestResult === 'error' && (
                  <Badge className="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 text-[10px]">
                    Failed
                  </Badge>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    type={showOpenRouterKey ? 'text' : 'password'}
                    placeholder="sk-or-v1-..."
                    value={openRouterKey}
                    onChange={(e) => setOpenRouterKey(e.target.value)}
                    className="pr-10 rounded-xl"
                  />
                  <button
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowOpenRouterKey(!showOpenRouterKey)}
                  >
                    {showOpenRouterKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-xl"
                  disabled={testingOpenRouter || !openRouterKey.trim()}
                  onClick={() => handleTestApiKey('openrouter', openRouterKey)}
                >
                  {testingOpenRouter ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test'}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Optional: Get key at openrouter.ai — multiple free AI models
              </p>
            </div>

            <Button
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              onClick={handleSaveApiKeys}
            >
              <Key className="w-4 h-4 mr-2" />
              Save API Keys
            </Button>
          </CardContent>
        </Card>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* GOALS SECTION                                                      */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Target className="h-4 w-4 text-[#6366f1]" />
              Daily Goals
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Calorie Goal (kcal)</Label>
                <Input
                  type="number"
                  value={calorieGoal}
                  onChange={(e) => setCalorieGoal(e.target.value)}
                  min={500}
                  max={10000}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Step Goal</Label>
                <Input
                  type="number"
                  value={stepGoal}
                  onChange={(e) => setStepGoal(e.target.value)}
                  min={1000}
                  max={50000}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Water Goal (ml)</Label>
                <Input
                  type="number"
                  value={waterGoal}
                  onChange={(e) => setWaterGoal(e.target.value)}
                  min={500}
                  max={10000}
                  step={100}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Sleep Goal (hrs)</Label>
                <Input
                  type="number"
                  value={sleepGoal}
                  onChange={(e) => setSleepGoal(e.target.value)}
                  min={4}
                  max={12}
                  step={0.5}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs">Workout Days / Week</Label>
              <div className="flex gap-1.5 mt-1">
                {Array.from({ length: 7 }, (_, i) => i + 1).map((day) => (
                  <button
                    key={day}
                    className={`w-10 h-10 rounded-lg text-sm font-medium transition-all ${
                      parseInt(workoutDays) >= day
                        ? 'bg-[#6366f1] text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                    }`}
                    onClick={() => setWorkoutDays(String(day))}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>

            <Button
              className="w-full"
              style={{ backgroundColor: '#6366f1' }}
              onClick={handleSaveGoals}
            >
              {goalsSaved ? (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  Saved!
                </>
              ) : (
                'Save Goals'
              )}
            </Button>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* DAILY REMINDERS SECTION                                            */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#6366f1]" />
              Daily Reminders
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Weight Everyday Toggle */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Weight Everyday</p>
                  <p className="text-xs text-muted-foreground">Prompt to log weight daily on dashboard</p>
                </div>
              </div>
              <Switch
                checked={preferences?.dailyWeightPrompt ?? true}
                onCheckedChange={handleDailyWeightPromptToggle}
              />
            </div>

            <Separator />

            {/* Weight Reminder Time */}
            <div>
              <Label className="text-sm font-medium flex items-center gap-2">
                <Bell className="w-4 h-4" />
                Weight Reminder Time
              </Label>
              <Input
                type="time"
                value={preferences?.weightReminderTime ?? '08:00'}
                onChange={(e) => handleWeightReminderTimeChange(e.target.value)}
                className="mt-2 max-w-[160px]"
              />
              <p className="text-xs text-muted-foreground mt-1">When to show the weight logging reminder</p>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* PREFERENCES SECTION                                                */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#6366f1]" />
              Preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Theme */}
            <div>
              <Label className="text-sm font-medium">Theme</Label>
              <div className="grid grid-cols-3 gap-2 mt-2">
                {([
                  { value: 'Light' as const, icon: Sun, label: 'Light' },
                  { value: 'Dark' as const, icon: Moon, label: 'Dark' },
                  { value: 'Auto' as const, icon: Monitor, label: 'Auto' },
                ]).map((option) => {
                  const Icon = option.icon;
                  const isActive = currentTheme === option.value;
                  return (
                    <button
                      key={option.value}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                        isActive
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20'
                          : 'border-gray-200 dark:border-gray-700 hover:border-pink-300 dark:hover:border-pink-700'
                      }`}
                      onClick={() => handleThemeChange(option.value)}
                    >
                      <Icon className={`w-5 h-5 ${isActive ? 'text-[#6366f1]' : 'text-muted-foreground'}`} />
                      <span className={`text-xs font-medium ${isActive ? 'text-[#6366f1]' : 'text-muted-foreground'}`}>
                        {option.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Separator />

            {/* Font Size */}
            <div>
              <Label className="text-sm font-medium flex items-center gap-2">
                <Type className="w-4 h-4" />
                Font Size
              </Label>
              <div className="grid grid-cols-4 gap-2 mt-2">
                {(['S', 'M', 'L', 'XL'] as const).map((size) => {
                  const isActive = currentFontSize === size;
                  return (
                    <button
                      key={size}
                      className={`py-2 rounded-lg text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-[#6366f1] text-white'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                      }`}
                      style={{ fontSize: size === 'S' ? '12px' : size === 'M' ? '14px' : size === 'L' ? '16px' : '18px' }}
                      onClick={() => handleFontSizeChange(size)}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            <Separator />

            {/* Notifications */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Notifications</p>
                  <p className="text-xs text-muted-foreground">Reminders & health tips</p>
                </div>
              </div>
              <Switch
                checked={currentNotifications}
                onCheckedChange={handleNotificationsToggle}
              />
            </div>

            <Separator />

            {/* Language */}
            <div>
              <Label className="text-sm font-medium flex items-center gap-2">
                <Globe className="w-4 h-4" />
                Language
              </Label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {(['English', 'Hindi'] as const).map((lang) => {
                  const isActive = currentLanguage === lang;
                  return (
                    <button
                      key={lang}
                      className={`py-2.5 rounded-lg text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-[#6366f1] text-white'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                      }`}
                      onClick={() => handleLanguageChange(lang)}
                    >
                      {lang === 'English' ? '🇬🇧 English' : '🇮🇳 Hindi'}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* DATA MANAGEMENT                                                    */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Database className="h-4 w-4 text-[#6366f1]" />
              Data Management
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              variant="outline"
              className="w-full justify-start gap-3 h-12"
              onClick={() => navigateTo('export')}
            >
              <Download className="w-4 h-4 text-[#6366f1]" />
              <div className="text-left">
                <p className="text-sm font-medium">Export All Data</p>
                <p className="text-[10px] text-muted-foreground">Download as Excel (.xlsx)</p>
              </div>
              <ChevronRight className="w-4 h-4 ml-auto text-muted-foreground" />
            </Button>

            <Button
              variant="outline"
              className="w-full justify-start gap-3 h-12"
              onClick={() => navigateTo('reports')}
            >
              <Upload className="w-4 h-4 text-[#6366f1]" />
              <div className="text-left">
                <p className="text-sm font-medium">Import Data</p>
                <p className="text-[10px] text-muted-foreground">Upload from Excel file</p>
              </div>
              <ChevronRight className="w-4 h-4 ml-auto text-muted-foreground" />
            </Button>

            <Separator className="my-2" />

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-start gap-3 h-12 border-red-200 dark:border-red-800 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  <Trash2 className="w-4 h-4" />
                  <div className="text-left">
                    <p className="text-sm font-medium">Clear All Data</p>
                    <p className="text-[10px] text-red-400">This cannot be undone</p>
                  </div>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-red-500" />
                    Clear All Data?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete all your health data, logs, achievements, and preferences. This action cannot be undone. You will be redirected to the start screen.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-red-500 hover:bg-red-600 text-white"
                    onClick={handleClearData}
                  >
                    Yes, Clear Everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* ABOUT SECTION                                                      */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Info className="h-4 w-4 text-[#6366f1]" />
              About
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center">
                <Heart className="w-6 h-6 text-[#6366f1]" />
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white">WEIGHT PRO PWA</p>
                <p className="text-xs text-muted-foreground">Version 1.0.0</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              WEIGHT PRO is a comprehensive health & calorie tracking Progressive Web App.
              Track your nutrition, activity, sleep, vitals, and hydration all in one place.
              Get AI-powered insights and personalized recommendations to achieve your health goals.
            </p>
            <div className="flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Smartphone className="w-3 h-3" />
                PWA Ready
              </span>
              <span className="flex items-center gap-1">
                <Shield className="w-3 h-3" />
                Privacy First
              </span>
              <span className="flex items-center gap-1">
                <HardDrive className="w-3 h-3" />
                Local Storage
              </span>
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* SIGN OUT                                                           */}
        {/* ================================================================== */}
        <Card>
          <CardContent className="p-4 space-y-2">
            <Button
              variant="outline"
              className="w-full gap-2 rounded-xl"
              onClick={() => {
                logout();
                toast.success('Signed out');
                navigateTo('auth');
              }}
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </Button>
            <p className="text-[10px] text-muted-foreground text-center">
              Your data stays on this phone. Sign in again with the same email and password.
            </p>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* DANGER ZONE                                                        */}
        {/* ================================================================== */}
        <Card className="border-red-200 dark:border-red-800">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-red-600 dark:text-red-400">
              <AlertTriangle className="h-4 w-4" />
              Danger Zone
            </CardTitle>
            <CardDescription className="text-xs text-red-500/70">
              Irreversible actions
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="destructive"
                  className="w-full gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  Delete Account
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-red-500" />
                    Delete Account?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete your account and all associated health data. You will be logged out immediately. This action is irreversible.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-red-500 hover:bg-red-600 text-white"
                    onClick={handleDeleteAccount}
                  >
                    Yes, Delete My Account
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>

        {/* Footer spacing */}
        <div className="text-center text-[10px] text-muted-foreground/50 pt-4 pb-2">
          WEIGHT PRO PWA v1.0.0 — Made with ❤️ for your health
        </div>
      </div>
    </div>
  );
}
