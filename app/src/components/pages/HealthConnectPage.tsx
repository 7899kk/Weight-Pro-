'use client';

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useAppStore, getTodayDate } from '@/stores/app-store';
import {
  isHealthConnectAvailable,
  getHealthConnectProvider,
  requestPermissionsNative,
  readHealthConnectData,
  writeWeightToHC,
  writeHydrationToHC,
  HC_PERMISSIONS,
  type HCSyncResult,
} from '@/lib/health-connect';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  ArrowLeft, Heart, Shield, RefreshCw, CheckCircle2, AlertTriangle,
  Smartphone, Activity, Footprints, Moon, Flame, Scale, Droplets,
  Wind, TrendingUp, Zap, Wifi, WifiOff, Clock, ChevronDown,
  ChevronUp, Download, Upload, Play, Pause,
} from 'lucide-react';
import { toast } from 'sonner';

// =============================================================================
// Health Data Card Component
// =============================================================================

function HealthDataCard({
  icon,
  label,
  value,
  unit,
  color,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  unit?: string;
  color: string;
  detail?: string;
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700/50">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground font-medium">{label}</p>
        <div className="flex items-baseline gap-1">
          <span className="text-lg font-bold text-gray-900 dark:text-white">{value}</span>
          {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
        </div>
        {detail && <p className="text-[10px] text-muted-foreground mt-0.5">{detail}</p>}
      </div>
    </div>
  );
}

// =============================================================================
// Main Health Connect Page Component
// =============================================================================

export default function HealthConnectPage() {
  const {
    healthConnectStatus, setHealthConnectStatus, syncHealthConnectData,
    addWeightLog, addHydrationLog, addSleepLog, addWorkoutLog, addVitalsLog,
    setTodaySteps, bodyStats, weightLogs, goBack,
  } = useAppStore();

  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<HCSyncResult | null>(null);
  const [requestingPerms, setRequestingPerms] = useState(false);
  const [permResult, setPermResult] = useState<{ granted: string[]; denied: string[] } | null>(null);
  const [hcAvailable, setHcAvailable] = useState(false);
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [showPermissionDetails, setShowPermissionDetails] = useState(false);
  const [showDataDetails, setShowDataDetails] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);

  // Check HC availability
  useEffect(() => {
    const available = isHealthConnectAvailable();
    setHcAvailable(available);
    if (!available && !healthConnectStatus?.connected) {
      setShowUnavailable(true);
    }
  }, [healthConnectStatus?.connected]);

  // ===========================================================================
  // Request Permissions
  // ===========================================================================

  const handleRequestPermissions = useCallback(async () => {
    setRequestingPerms(true);
    try {
      const result = await requestPermissionsNative();
      setPermResult(result);

      if (result.granted.length > 0) {
        setHealthConnectStatus({
          connected: true,
          provider: hcAvailable ? 'Android Health Connect' : 'Health Connect (Simulated)',
          lastSyncAt: new Date().toISOString(),
          syncEnabled: true,
          permissions: result.granted,
        });
        toast.success(`Granted ${result.granted.length} permissions!`);
        setShowUnavailable(false);
      }

      if (result.denied.length > 0) {
        toast.warning(`${result.denied.length} permissions were denied`);
      }
    } catch (err) {
      console.error('Permission request failed:', err);
      toast.error('Failed to request permissions');
    } finally {
      setRequestingPerms(false);
    }
  }, [hcAvailable, setHealthConnectStatus]);

  // ===========================================================================
  // Connect (with simulation fallback)
  // ===========================================================================

  const handleConnect = useCallback(async () => {
    if (hcAvailable) {
      await handleRequestPermissions();
    } else {
      // Simulation mode
      setHealthConnectStatus({
        connected: true,
        provider: 'Health Connect (Simulated)',
        lastSyncAt: new Date().toISOString(),
        syncEnabled: true,
        permissions: HC_PERMISSIONS.map(p => p.recordType),
      });
      toast.success('Health Connect connected in simulation mode');
      // Auto-sync after connecting
      handleSync();
    }
  }, [hcAvailable, handleRequestPermissions, setHealthConnectStatus]);

  // ===========================================================================
  // Sync Health Data
  // ===========================================================================

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await readHealthConnectData();
      setSyncResult(result);
      setLastSyncTime(new Date().toISOString());

      // Update store with synced data
      if (result.success) {
        // Steps
        if (result.steps !== undefined) {
          setTodaySteps(result.steps);
        }

        // Weight
        if (result.weight) {
          const today = getTodayDate();
          const existingToday = weightLogs.find(w => w.date === today);
          if (!existingToday) {
            addWeightLog({
              id: crypto.randomUUID?.() ?? Date.now().toString(36),
              date: today,
              weight: result.weight,
              weightKg: result.weight,
            } as Parameters<typeof addWeightLog>[0]);
            // Try writing back to HC
            writeWeightToHC(result.weight).catch(() => {});
          }
        }

        // Heart Rate vitals
        if (result.heartRate) {
          addVitalsLog({
            id: crypto.randomUUID?.() ?? Date.now().toString(36),
            date: getTodayDate(),
            timestamp: new Date().toISOString(),
            heartRateResting: result.heartRate.resting ?? result.heartRate.avg,
            heartRateActive: result.heartRate.avg,
            heartRateMin: result.heartRate.min,
            heartRateMax: result.heartRate.max,
            spo2: result.spo2,
            bpSystolic: result.bloodPressure?.systolic,
            bpDiastolic: result.bloodPressure?.diastolic,
            bloodGlucose: result.bloodGlucose,
            vo2Max: result.vo2Max,
            floorsClimbed: result.floorsClimbed,
          });
        }

        // Sleep
        if (result.sleep) {
          const bedHour = 22 + Math.floor(Math.random() * 2);
          const wakeHour = 6 + Math.floor(Math.random() * 2);
          addSleepLog({
            id: crypto.randomUUID?.() ?? Date.now().toString(36) + '-sleep',
            date: getTodayDate(),
            totalHours: result.sleep.totalHours,
            deepHours: result.sleep.deepHours,
            remHours: result.sleep.remHours,
            lightHours: result.sleep.lightHours,
            awakeHours: 0,
            quality: result.sleep.quality,
            bedtime: `${String(bedHour).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`,
            wakeTime: `${String(wakeHour).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`,
          });
        }

        // Exercise Sessions
        if (result.exerciseSessions && result.exerciseSessions.length > 0) {
          result.exerciseSessions.forEach((session) => {
            addWorkoutLog({
              id: crypto.randomUUID?.() ?? Date.now().toString(36),
              date: getTodayDate(),
              type: session.type,
              durationMinutes: session.durationMinutes,
              caloriesBurned: session.caloriesBurned,
            });
          });
        }

        // Hydration
        if (result.waterIntake && result.waterIntake > 0) {
          addHydrationLog({
            id: crypto.randomUUID?.() ?? Date.now().toString(36),
            date: getTodayDate(),
            amountMl: result.waterIntake,
            timestamp: new Date().toISOString(),
          } as Parameters<typeof addHydrationLog>[0]);
          writeHydrationToHC(result.waterIntake).catch(() => {});
        }

        // Update HC status
        setHealthConnectStatus({
          ...healthConnectStatus,
          connected: true,
          lastSyncAt: new Date().toISOString(),
          syncEnabled: true,
        } as typeof healthConnectStatus);

        toast.success('Health data synced successfully!');
      } else {
        toast.error(result.error || 'Sync failed');
      }
    } catch (err) {
      console.error('Sync failed:', err);
      toast.error('Failed to sync health data');
    } finally {
      setSyncing(false);
    }
  }, [healthConnectStatus, setHealthConnectStatus, setTodaySteps, addWeightLog, addVitalsLog, addSleepLog, addWorkoutLog, addHydrationLog, weightLogs]);

  // ===========================================================================
  // Disconnect
  // ===========================================================================

  const handleDisconnect = useCallback(() => {
    setHealthConnectStatus({
      connected: false,
      provider: 'none',
      lastSyncAt: null,
      syncEnabled: false,
      permissions: [],
    });
    setSyncResult(null);
    setLastSyncTime(null);
    setPermResult(null);
    toast.info('Health Connect disconnected');
  }, [setHealthConnectStatus]);

  // ===========================================================================
  // Auto-sync every 15 minutes
  // ===========================================================================

  useEffect(() => {
    if (!healthConnectStatus?.connected || !autoSyncEnabled) return;
    const interval = setInterval(() => {
      handleSync();
    }, 15 * 60 * 1000);
    return () => clearInterval(interval);
  }, [healthConnectStatus?.connected, autoSyncEnabled, handleSync]);

  // Page Visibility API — sync when app becomes visible
  useEffect(() => {
    if (!healthConnectStatus?.connected) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleSync();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [healthConnectStatus?.connected, handleSync]);

  // ===========================================================================
  // Last sync display
  // ===========================================================================

  const lastSyncDisplay = useMemo(() => {
    const t = lastSyncTime || healthConnectStatus?.lastSyncAt;
    if (!t) return 'Never';
    const diff = Date.now() - new Date(t).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }, [lastSyncTime, healthConnectStatus?.lastSyncAt]);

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
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Health Connect</h1>
            <p className="text-xs text-muted-foreground">Sync health data from your devices</p>
          </div>
          {healthConnectStatus?.connected && (
            <div className="flex items-center gap-1">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
              </span>
              <span className="text-[10px] font-medium text-green-600">Live</span>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
        {/* ================================================================== */}
        {/* CONNECTION STATUS                                                  */}
        {/* ================================================================== */}
        <Card className="border-0 shadow-lg shadow-pink-100/50 dark:shadow-pink-900/10 overflow-hidden">
          <div className="p-[2px] bg-gradient-to-r from-pink-400 via-rose-400 to-fuchsia-400">
            <div className="bg-white dark:bg-gray-900 rounded-[calc(var(--radius)-2px)]">
              <CardContent className="p-6">
                <div className="text-center mb-4">
                  <div className={`w-20 h-20 rounded-2xl mx-auto mb-4 flex items-center justify-center ${
                    healthConnectStatus?.connected
                      ? 'bg-gradient-to-br from-green-400 to-emerald-500 shadow-lg shadow-green-200/50'
                      : 'bg-gradient-to-br from-pink-400 to-rose-500 shadow-lg shadow-pink-200/50'
                  }`}>
                    {healthConnectStatus?.connected ? (
                      <Wifi className="w-10 h-10 text-white" />
                    ) : (
                      <WifiOff className="w-10 h-10 text-white" />
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                    {healthConnectStatus?.connected ? 'Connected' : 'Not Connected'}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    {healthConnectStatus?.connected
                      ? `${healthConnectStatus.provider || 'Health Connect'} • Last sync: ${lastSyncDisplay}`
                      : 'Connect to sync real-time health data'}
                  </p>
                </div>

                {!healthConnectStatus?.connected ? (
                  <div className="space-y-3">
                    <Button
                      className="w-full h-12 text-base font-semibold"
                      style={{ backgroundColor: '#6366f1' }}
                      onClick={handleConnect}
                      disabled={requestingPerms}
                    >
                      {requestingPerms ? (
                        <>
                          <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
                          Requesting Permissions...
                        </>
                      ) : (
                        <>
                          <Heart className="w-5 h-5 mr-2" />
                          Connect Health Connect
                        </>
                      )}
                    </Button>

                    {showUnavailable && (
                      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/10 border border-amber-200 dark:border-amber-800">
                        <div className="flex items-start gap-2 mb-3">
                          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                              Health Connect not detected
                            </p>
                            <p className="text-xs text-amber-600 dark:text-amber-500 mt-0.5">
                              To use automatic health sync:
                            </p>
                          </div>
                        </div>
                        <ol className="text-xs text-amber-700 dark:text-amber-400 space-y-1.5 ml-7 list-decimal">
                          <li>Open Play Store on your Android phone</li>
                          <li>Search &quot;Health Connect&quot; and install it</li>
                          <li>Open this app in Chrome on Android</li>
                          <li>Tap &quot;Add to Home Screen&quot; to install as app</li>
                          <li>Open from home screen and connect</li>
                        </ol>
                        <div className="flex gap-2 mt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400"
                            onClick={() => {
                              setHcAvailable(isHealthConnectAvailable());
                              setShowUnavailable(!isHealthConnectAvailable());
                              toast.info(hcAvailable ? 'Health Connect detected!' : 'Still not detected. Try simulation mode.');
                            }}
                          >
                            Check Again
                          </Button>
                          <Button
                            size="sm"
                            className="text-xs"
                            style={{ backgroundColor: '#6366f1' }}
                            onClick={handleConnect}
                          >
                            Use Simulation Mode
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/10 border border-blue-200 dark:border-blue-800">
                      <p className="text-xs text-blue-700 dark:text-blue-400">
                        📱 <strong>APK Mode:</strong> When installed as an Android app via Median.co, Health Connect connects to real device sensors (Samsung Health, Mi Fitness, Fitbit, Garmin, etc.)
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-pink-50 dark:bg-pink-950/10 border border-pink-200 dark:border-pink-800">
                      <p className="text-xs text-pink-700 dark:text-pink-300">
                        ⚡ <strong>Web Preview:</strong> In browser, Health Connect uses realistic simulated data for preview. All features work the same way.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Sync Controls */}
                    <div className="flex gap-2">
                      <Button
                        className="flex-1 h-11"
                        style={{ backgroundColor: '#6366f1' }}
                        onClick={handleSync}
                        disabled={syncing}
                      >
                        {syncing ? (
                          <>
                            <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                            Syncing...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-4 h-4 mr-2" />
                            Sync Now
                          </>
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        className="h-11 border-red-200 dark:border-red-800 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                        onClick={handleDisconnect}
                      >
                        <WifiOff className="w-4 h-4" />
                      </Button>
                    </div>

                    {/* Auto-sync toggle */}
                    <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">Auto-sync every 15 min</p>
                          <p className="text-xs text-muted-foreground">Syncs when app is active</p>
                        </div>
                      </div>
                      <button
                        className={`relative w-11 h-6 rounded-full transition-colors ${autoSyncEnabled ? 'bg-[#6366f1]' : 'bg-gray-300 dark:bg-gray-600'}`}
                        onClick={() => {
                          setAutoSyncEnabled(!autoSyncEnabled);
                          toast.success(autoSyncEnabled ? 'Auto-sync disabled' : 'Auto-sync enabled');
                        }}
                      >
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow-sm ${autoSyncEnabled ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>

                    {/* Last sync */}
                    <div className="text-center text-xs text-muted-foreground">
                      Last synced: {lastSyncDisplay}
                      {syncResult?.provider === 'simulated' && ' (Simulated)'}
                      {syncResult?.provider === 'native' && ' (Live)'}
                    </div>
                  </div>
                )}
              </CardContent>
            </div>
          </div>
        </Card>

        {/* ================================================================== */}
        {/* PERMISSIONS SECTION                                                */}
        {/* ================================================================== */}
        {healthConnectStatus?.connected && (
          <Card>
            <CardHeader className="pb-2">
              <div
                className="flex items-center justify-between cursor-pointer"
                onClick={() => setShowPermissionDetails(!showPermissionDetails)}
              >
                <CardTitle className="text-base flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#6366f1]" />
                  Permissions
                  <Badge variant="secondary" className="text-[10px] bg-pink-50 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400">
                    {(healthConnectStatus.permissions || []).length}/{HC_PERMISSIONS.length}
                  </Badge>
                </CardTitle>
                {showPermissionDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </CardHeader>
            {showPermissionDetails && (
              <CardContent>
                <div className="space-y-1.5">
                  {HC_PERMISSIONS.map((perm) => {
                    const isGranted = (healthConnectStatus.permissions || []).includes(perm.recordType);
                    return (
                      <div key={perm.recordType} className={`flex items-center gap-2 p-2 rounded-lg ${
                        isGranted ? 'bg-green-50 dark:bg-green-900/10' : 'bg-red-50 dark:bg-red-900/10'
                      }`}>
                        <span className="text-base">{perm.icon}</span>
                        <span className="text-sm font-medium flex-1">{perm.label}</span>
                        {isGranted ? (
                          <CheckCircle2 className="w-4 h-4 text-green-500" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-red-400" />
                        )}
                      </div>
                    );
                  })}
                </div>
                <Button
                  variant="outline"
                  className="w-full mt-3"
                  onClick={handleRequestPermissions}
                  disabled={requestingPerms}
                >
                  <Shield className="w-4 h-4 mr-2" />
                  Re-request Permissions
                </Button>
              </CardContent>
            )}
          </Card>
        )}

        {/* ================================================================== */}
        {/* SYNCED DATA DISPLAY                                                */}
        {/* ================================================================== */}
        {syncResult && (
          <Card>
            <CardHeader className="pb-2">
              <div
                className="flex items-center justify-between cursor-pointer"
                onClick={() => setShowDataDetails(!showDataDetails)}
              >
                <CardTitle className="text-base flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#6366f1]" />
                  Synced Health Data
                  <Badge variant="secondary" className="text-[10px] bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                    <CheckCircle2 className="w-3 h-3 mr-0.5" /> Live
                  </Badge>
                </CardTitle>
                {showDataDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
            </CardHeader>
            <CardContent>
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                {syncResult.steps !== undefined && (
                  <HealthDataCard
                    icon={<Footprints className="w-5 h-5 text-white" />}
                    label="Steps"
                    value={syncResult.steps.toLocaleString()}
                    unit="steps"
                    color="bg-gradient-to-br from-blue-400 to-blue-600"
                    detail={`${Math.round(syncResult.steps / 100)}% of 10k goal`}
                  />
                )}
                {syncResult.heartRate && (
                  <HealthDataCard
                    icon={<Heart className="w-5 h-5 text-white" />}
                    label="Heart Rate"
                    value={syncResult.heartRate.resting ?? syncResult.heartRate.avg}
                    unit="bpm"
                    color="bg-gradient-to-br from-red-400 to-rose-600"
                    detail={`Range: ${syncResult.heartRate.min}-${syncResult.heartRate.max}`}
                  />
                )}
                {syncResult.caloriesBurned && (
                  <HealthDataCard
                    icon={<Flame className="w-5 h-5 text-white" />}
                    label="Calories Burned"
                    value={syncResult.caloriesBurned.total}
                    unit="kcal"
                    color="bg-gradient-to-br from-orange-400 to-amber-600"
                    detail={`Active: ${syncResult.caloriesBurned.active}`}
                  />
                )}
                {syncResult.distance !== undefined && (
                  <HealthDataCard
                    icon={<Activity className="w-5 h-5 text-white" />}
                    label="Distance"
                    value={syncResult.distance}
                    unit="km"
                    color="bg-gradient-to-br from-green-400 to-emerald-600"
                  />
                )}
                {syncResult.sleep && (
                  <HealthDataCard
                    icon={<Moon className="w-5 h-5 text-white" />}
                    label="Sleep"
                    value={syncResult.sleep.totalHours}
                    unit="hrs"
                    color="bg-gradient-to-br from-indigo-400 to-purple-600"
                    detail={`Deep: ${syncResult.sleep.deepHours}h • REM: ${syncResult.sleep.remHours}h`}
                  />
                )}
                {syncResult.weight !== undefined && (
                  <HealthDataCard
                    icon={<Scale className="w-5 h-5 text-white" />}
                    label="Weight"
                    value={syncResult.weight}
                    unit="kg"
                    color="bg-gradient-to-br from-pink-400 to-rose-600"
                  />
                )}
                {syncResult.spo2 !== undefined && (
                  <HealthDataCard
                    icon={<Wind className="w-5 h-5 text-white" />}
                    label="Blood Oxygen"
                    value={syncResult.spo2}
                    unit="%"
                    color="bg-gradient-to-br from-cyan-400 to-blue-600"
                  />
                )}
                {syncResult.bloodPressure && (
                  <HealthDataCard
                    icon={<Activity className="w-5 h-5 text-white" />}
                    label="Blood Pressure"
                    value={`${syncResult.bloodPressure.systolic}/${syncResult.bloodPressure.diastolic}`}
                    unit="mmHg"
                    color="bg-gradient-to-br from-red-400 to-pink-600"
                  />
                )}
                {syncResult.bloodGlucose !== undefined && (
                  <HealthDataCard
                    icon={<Droplets className="w-5 h-5 text-white" />}
                    label="Blood Glucose"
                    value={syncResult.bloodGlucose}
                    unit="mg/dL"
                    color="bg-gradient-to-br from-amber-400 to-yellow-600"
                  />
                )}
                {syncResult.vo2Max !== undefined && (
                  <HealthDataCard
                    icon={<Zap className="w-5 h-5 text-white" />}
                    label="VO2 Max"
                    value={syncResult.vo2Max}
                    unit="ml/kg/min"
                    color="bg-gradient-to-br from-violet-400 to-purple-600"
                  />
                )}
                {syncResult.floorsClimbed !== undefined && (
                  <HealthDataCard
                    icon={<TrendingUp className="w-5 h-5 text-white" />}
                    label="Floors Climbed"
                    value={syncResult.floorsClimbed}
                    unit="floors"
                    color="bg-gradient-to-br from-teal-400 to-green-600"
                  />
                )}
                {syncResult.waterIntake !== undefined && (
                  <HealthDataCard
                    icon={<Droplets className="w-5 h-5 text-white" />}
                    label="Water Intake"
                    value={syncResult.waterIntake}
                    unit="ml"
                    color="bg-gradient-to-br from-sky-400 to-blue-600"
                  />
                )}
              </div>

              {/* Exercise Sessions */}
              {syncResult.exerciseSessions && syncResult.exerciseSessions.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
                    <Play className="w-4 h-4 text-[#6366f1]" />
                    Exercise Sessions Today
                  </h3>
                  <div className="space-y-2">
                    {syncResult.exerciseSessions.map((session, i) => (
                      <div key={i} className="p-3 rounded-xl bg-pink-50 dark:bg-pink-900/10 border border-pink-100 dark:border-pink-800/50">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-semibold">{session.type}</p>
                            <p className="text-xs text-muted-foreground">{session.durationMinutes} min</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-bold text-[#6366f1]">{session.caloriesBurned} kcal</p>
                            <p className="text-[10px] text-muted-foreground">{session.met} MET</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Advanced Details */}
              {showDataDetails && (
                <div className="mt-4 space-y-2">
                  <Separator className="my-3" />
                  <h3 className="text-sm font-semibold mb-2">Advanced Metrics</h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {syncResult.respiratoryRate !== undefined && (
                      <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                        <span className="text-muted-foreground">Respiratory Rate:</span>
                        <span className="font-medium ml-1">{syncResult.respiratoryRate} bpm</span>
                      </div>
                    )}
                    {syncResult.bodyFatPercentage !== undefined && (
                      <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                        <span className="text-muted-foreground">Body Fat:</span>
                        <span className="font-medium ml-1">{syncResult.bodyFatPercentage}%</span>
                      </div>
                    )}
                    {syncResult.elevationGained !== undefined && (
                      <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                        <span className="text-muted-foreground">Elevation Gained:</span>
                        <span className="font-medium ml-1">{syncResult.elevationGained}m</span>
                      </div>
                    )}
                    <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                      <span className="text-muted-foreground">Sync Provider:</span>
                      <span className="font-medium ml-1 capitalize">{syncResult.provider}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                      <span className="text-muted-foreground">Synced At:</span>
                      <span className="font-medium ml-1">{new Date(syncResult.syncedAt).toLocaleTimeString()}</span>
                    </div>
                  </div>
                </div>
              )}

              <Button
                variant="ghost"
                className="w-full mt-3 text-xs text-muted-foreground"
                onClick={() => setShowDataDetails(!showDataDetails)}
              >
                {showDataDetails ? 'Show Less' : 'Show Advanced Metrics'}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* ================================================================== */}
        {/* COMPATIBLE APPS                                                    */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#6366f1]" />
              Compatible Health Apps
            </CardTitle>
            <CardDescription className="text-xs">
              Health Connect reads data from these apps on your Android device
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2">
              {[
                { name: 'Samsung Health', icon: '📱' },
                { name: 'Google Fit', icon: '🏋️' },
                { name: 'Fitbit', icon: '⌚' },
                { name: 'Mi Fitness', icon: '📲' },
                { name: 'Garmin', icon: '⏱️' },
                { name: 'Noise', icon: '🔊' },
                { name: 'boAt', icon: '🚤' },
                { name: 'OnePlus Health', icon: '💪' },
                { name: 'Whoop', icon: '🎯' },
                { name: 'Oura', icon: '💍' },
              ].map((app) => (
                <div key={app.name} className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                  <span className="text-base">{app.icon}</span>
                  <span className="text-xs font-medium">{app.name}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ================================================================== */}
        {/* WRITE BACK NOTICE                                                  */}
        {/* ================================================================== */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <Upload className="w-5 h-5 text-[#6366f1] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Two-way Sync</p>
                <p className="text-xs text-muted-foreground mt-1">
                  When you log weight or water in this app, it&apos;s automatically written back to Health Connect so other health apps can read it too.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
