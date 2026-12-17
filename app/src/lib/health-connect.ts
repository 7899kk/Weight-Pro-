// Android Health Connect service.
// Reads and writes ONLY through a real native bridge (window.androidHealthConnect).
// When the bridge is missing, the app reports "not available" and never fabricates health data.

export interface HCSyncResult {
  success: boolean;
  steps?: number;
  heartRate?: { avg: number; min: number; max: number; resting?: number };
  sleep?: { totalHours: number; deepHours: number; remHours: number; lightHours: number; quality: number };
  caloriesBurned?: { total: number; active: number };
  distance?: number;
  weight?: number;
  floorsClimbed?: number;
  spo2?: number;
  bloodPressure?: { systolic: number; diastolic: number };
  bloodGlucose?: number;
  vo2Max?: number;
  waterIntake?: number;
  exerciseSessions?: HCExerciseSession[];
  respiratoryRate?: number;
  bodyFatPercentage?: number;
  elevationGained?: number;
  error?: string;
  provider: 'native' | 'unavailable';
  syncedAt: string;
}

export interface HCExerciseSession {
  type: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  caloriesBurned: number;
  met: number;
}

export interface HCPermissionResult {
  granted: string[];
  denied: string[];
}

export const HC_PERMISSIONS = [
  { recordType: 'StepsRecord', label: 'Steps', icon: '👣' },
  { recordType: 'HeartRateRecord', label: 'Heart Rate', icon: '❤️' },
  { recordType: 'SleepSessionRecord', label: 'Sleep', icon: '😴' },
  { recordType: 'TotalCaloriesBurnedRecord', label: 'Total Calories', icon: '🔥' },
  { recordType: 'ActiveCaloriesBurnedRecord', label: 'Active Calories', icon: '⚡' },
  { recordType: 'DistanceRecord', label: 'Distance', icon: '📏' },
  { recordType: 'WeightRecord', label: 'Weight', icon: '⚖️' },
  { recordType: 'FloorsClimbedRecord', label: 'Floors Climbed', icon: '🏢' },
  { recordType: 'OxygenSaturationRecord', label: 'Blood Oxygen (SpO2)', icon: '🫁' },
  { recordType: 'BloodPressureRecord', label: 'Blood Pressure', icon: '🩺' },
  { recordType: 'BloodGlucoseRecord', label: 'Blood Glucose', icon: '🩸' },
  { recordType: 'Vo2MaxRecord', label: 'VO2 Max', icon: '🏃' },
  { recordType: 'ExerciseSessionRecord', label: 'Exercise Sessions', icon: '🏋️' },
  { recordType: 'HydrationRecord', label: 'Hydration', icon: '💧' },
  { recordType: 'RestingHeartRateRecord', label: 'Resting Heart Rate', icon: '💓' },
  { recordType: 'RespiratoryRateRecord', label: 'Respiratory Rate', icon: '🌬️' },
  { recordType: 'ElevationGainedRecord', label: 'Elevation Gained', icon: '⛰️' },
  { recordType: 'BodyFatPercentageRecord', label: 'Body Fat %', icon: '📊' },
] as const;

const EXERCISE_TYPE_MAP: Record<number, { name: string; met: number }> = {
  56: { name: 'Running', met: 7.0 },
  79: { name: 'Walking', met: 3.5 },
  8: { name: 'Cycling', met: 6.0 },
  82: { name: 'Swimming', met: 6.0 },
  61: { name: 'Yoga', met: 2.5 },
  97: { name: 'Weightlifting', met: 5.0 },
  64: { name: 'HIIT', met: 8.0 },
  1: { name: 'Badminton', met: 5.5 },
  73: { name: 'Football', met: 7.0 },
  2: { name: 'Basketball', met: 6.0 },
  7: { name: 'Cricket', met: 4.8 },
  52: { name: 'Dancing', met: 4.5 },
  0: { name: 'Other', met: 4.0 },
};

interface NativeBridge {
  requestPermissions?: (perms: string) => Promise<string> | string;
  readRecords?: (type: string, opts: string) => Promise<string> | string;
  insertRecords?: (records: string) => Promise<string> | string;
}

function getBridge(): NativeBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const bridge = win.androidHealthConnect as NativeBridge | undefined;
  return bridge && typeof bridge.readRecords === 'function' ? bridge : null;
}

export function isHealthConnectAvailable(): boolean {
  return getBridge() !== null;
}

export function getHealthConnectProvider(): 'native' | 'unavailable' {
  return isHealthConnectAvailable() ? 'native' : 'unavailable';
}

export async function requestPermissionsNative(): Promise<HCPermissionResult> {
  const bridge = getBridge();
  if (!bridge?.requestPermissions) {
    return { granted: [], denied: HC_PERMISSIONS.map((p) => p.recordType) };
  }
  try {
    const permList = HC_PERMISSIONS.map((p) => p.recordType).join(',');
    const result = await bridge.requestPermissions(permList);
    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    return { granted: parsed.granted || [], denied: parsed.denied || [] };
  } catch {
    return { granted: [], denied: HC_PERMISSIONS.map((p) => p.recordType) };
  }
}

function dateBounds(): { start: string; end: string } {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return { start: startOfDay.toISOString(), end: now.toISOString() };
}

async function readRecords<T = Record<string, unknown>>(type: string, start: string, end: string): Promise<T[]> {
  const bridge = getBridge();
  if (!bridge?.readRecords) return [];
  const raw = await bridge.readRecords(type, JSON.stringify({ timeRangeFilter: { type: 'between', startTime: start, endTime: end } }));
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return Array.isArray(parsed?.records) ? parsed.records as T[] : [];
}

// Read today's real Health Connect data from the native bridge.
// Missing record types are skipped; nothing is invented.
export async function readHealthConnectDataNative(): Promise<Partial<HCSyncResult>> {
  const result: Partial<HCSyncResult> = {};
  if (!isHealthConnectAvailable()) return result;
  const { start, end } = dateBounds();
  const safe = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn(); } catch { return null; }
  };

  const stepsRecords = await safe(() => readRecords<{ count?: number }>('StepsRecord', start, end));
  if (stepsRecords && stepsRecords.length) {
    result.steps = stepsRecords.reduce((sum, r) => sum + (r.count || 0), 0);
  }

  const hrRecords = await safe(() => readRecords<{ samples?: Array<{ beatsPerMinute: number }> }>('HeartRateRecord', start, end));
  if (hrRecords) {
    const vals = hrRecords.flatMap((r) => r.samples || []).map((s) => s.beatsPerMinute).filter((v) => Number.isFinite(v));
    if (vals.length) {
      result.heartRate = {
        avg: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
        min: Math.min(...vals),
        max: Math.max(...vals),
      };
    }
  }

  const rhrRecords = await safe(() => readRecords<{ beatsPerMinute?: number }>('RestingHeartRateRecord', start, end));
  if (rhrRecords && rhrRecords.length) {
    const rhr = Math.round(rhrRecords[rhrRecords.length - 1].beatsPerMinute ?? 0);
    if (rhr > 0) {
      result.heartRate = result.heartRate
        ? { ...result.heartRate, resting: rhr }
        : { avg: rhr, min: rhr, max: rhr, resting: rhr };
    }
  }

  const sleepStart = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const sleepRecords = await safe(() => readRecords<{
    startTime: string; endTime: string; stages?: Array<{ stage: number; startTime: string; endTime: string }>;
  }>('SleepSessionRecord', sleepStart, end));
  if (sleepRecords && sleepRecords.length) {
    const session = sleepRecords[sleepRecords.length - 1];
    const toHours = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
    const totalHours = Math.round(toHours(session.startTime, session.endTime) * 10) / 10;
    const stages = session.stages || [];
    const stageHours = (codes: number[]) => +(stages
      .filter((s) => codes.includes(s.stage))
      .reduce((sum, s) => sum + toHours(s.startTime, s.endTime), 0)).toFixed(1);
    if (totalHours > 0 && totalHours <= 24) {
      result.sleep = {
        totalHours,
        deepHours: stageHours([4]),
        remHours: stageHours([5]),
        lightHours: stageHours([2, 3]),
        quality: Math.min(100, Math.round((totalHours / 8) * 70)),
      };
    }
  }

  const totalCal = await safe(() => readRecords<{ energy?: { inKilocalories?: number } }>('TotalCaloriesBurnedRecord', start, end));
  const activeCal = await safe(() => readRecords<{ energy?: { inKilocalories?: number } }>('ActiveCaloriesBurnedRecord', start, end));
  if (totalCal || activeCal) {
    result.caloriesBurned = {
      total: Math.round((totalCal || []).reduce((s, r) => s + (r.energy?.inKilocalories || 0), 0)),
      active: Math.round((activeCal || []).reduce((s, r) => s + (r.energy?.inKilocalories || 0), 0)),
    };
  }

  const distance = await safe(() => readRecords<{ distance?: { inMeters?: number } }>('DistanceRecord', start, end));
  if (distance && distance.length) {
    const meters = distance.reduce((s, r) => s + (r.distance?.inMeters || 0), 0);
    result.distance = Math.round((meters / 1000) * 100) / 100;
  }

  const weight = await safe(() => readRecords<{ weight?: { inKilograms?: number; value?: number } }>('WeightRecord', start, end));
  if (weight && weight.length) {
    const kg = weight[weight.length - 1].weight?.inKilograms ?? weight[weight.length - 1].weight?.value;
    if (kg && kg > 2 && kg < 500) result.weight = Math.round(kg * 10) / 10;
  }

  const floors = await safe(() => readRecords<{ floors?: number }>('FloorsClimbedRecord', start, end));
  if (floors && floors.length) result.floorsClimbed = Math.round(floors.reduce((s, r) => s + (r.floors || 0), 0));

  const spo2 = await safe(() => readRecords<{ percentage?: number; value?: number }>('OxygenSaturationRecord', start, end));
  if (spo2 && spo2.length) {
    const v = spo2[spo2.length - 1].percentage ?? spo2[spo2.length - 1].value;
    if (v && v > 50) result.spo2 = Math.round(v * 100) / 100;
  }

  const bp = await safe(() => readRecords<{ systolic?: { inMillimetersOfMercury?: number }; diastolic?: { inMillimetersOfMercury?: number } }>('BloodPressureRecord', start, end));
  if (bp && bp.length) {
    const last = bp[bp.length - 1];
    if (last.systolic?.inMillimetersOfMercury && last.diastolic?.inMillimetersOfMercury) {
      result.bloodPressure = {
        systolic: Math.round(last.systolic.inMillimetersOfMercury),
        diastolic: Math.round(last.diastolic.inMillimetersOfMercury),
      };
    }
  }

  const glucose = await safe(() => readRecords<{ level?: { inMilligramsPerDeciliter?: number } }>('BloodGlucoseRecord', start, end));
  if (glucose && glucose.length) {
    const v = glucose[glucose.length - 1].level?.inMilligramsPerDeciliter;
    if (v && v > 0) result.bloodGlucose = Math.round(v);
  }

  const vo2 = await safe(() => readRecords<{ vo2MillilitersPerMinuteKilogram?: number }>('Vo2MaxRecord', start, end));
  if (vo2 && vo2.length) {
    const v = vo2[vo2.length - 1].vo2MillilitersPerMinuteKilogram;
    if (v && v > 0) result.vo2Max = Math.round(v * 10) / 10;
  }

  const hydration = await safe(() => readRecords<{ volume?: { inMilliliters?: number; inLiters?: number } }>('HydrationRecord', start, end));
  if (hydration && hydration.length) {
    const ml = hydration.reduce((s, r) => s + (r.volume?.inMilliliters ?? (r.volume?.inLiters ? r.volume.inLiters * 1000 : 0)), 0);
    if (ml > 0) result.waterIntake = Math.round(ml);
  }

  const respiratory = await safe(() => readRecords<{ rate?: number }>('RespiratoryRateRecord', start, end));
  if (respiratory && respiratory.length) {
    const v = respiratory[respiratory.length - 1].rate;
    if (v && v > 0) result.respiratoryRate = Math.round(v);
  }

  const bodyFat = await safe(() => readRecords<{ percentage?: number }>('BodyFatPercentageRecord', start, end));
  if (bodyFat && bodyFat.length) {
    const v = bodyFat[bodyFat.length - 1].percentage;
    if (v && v > 0 && v < 75) result.bodyFatPercentage = Math.round(v * 10) / 10;
  }

  const elevation = await safe(() => readRecords<{ elevation?: { inMeters?: number } }>('ElevationGainedRecord', start, end));
  if (elevation && elevation.length) {
    result.elevationGained = Math.round(elevation.reduce((s, r) => s + (r.elevation?.inMeters || 0), 0));
  }

  const sessions = await safe(() => readRecords<{
    exerciseType?: number; startTime: string; endTime: string;
    energy?: { inKilocalories?: number };
  }>('ExerciseSessionRecord', start, end));
  if (sessions && sessions.length) {
    result.exerciseSessions = sessions.map((s) => {
      const durationMinutes = Math.max(1, Math.round((new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 60000));
      const info = EXERCISE_TYPE_MAP[s.exerciseType ?? 0] || EXERCISE_TYPE_MAP[0];
      return {
        type: info.name,
        startTime: s.startTime,
        endTime: s.endTime,
        durationMinutes,
        caloriesBurned: Math.round(s.energy?.inKilocalories || 0),
        met: info.met,
      };
    });
  }

  return result;
}

// Full sync — native only. No simulation fallback.
export async function readHealthConnectData(): Promise<HCSyncResult> {
  const failed = (error: string): HCSyncResult => ({
    success: false,
    error,
    provider: 'unavailable',
    syncedAt: new Date().toISOString(),
  });

  if (getHealthConnectProvider() !== 'native') {
    return failed('Health Connect is not available on this device. Nothing was synced.');
  }

  try {
    const nativeData = await readHealthConnectDataNative();
    if (Object.keys(nativeData).length > 0) {
      return {
        success: true,
        ...nativeData,
        provider: 'native',
        syncedAt: new Date().toISOString(),
      } as HCSyncResult;
    }
    return failed('No Health Connect data was returned. Check the Health Connect permissions.');
  } catch {
    return failed('Could not read Health Connect. Check permissions and try again.');
  }
}

export async function writeWeightToHC(weightKg: number): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge?.insertRecords || !Number.isFinite(weightKg)) return false;
  try {
    await bridge.insertRecords(JSON.stringify([{
      recordType: 'WeightRecord',
      time: new Date().toISOString(),
      weight: { unit: 'kilograms', value: weightKg },
    }]));
    return true;
  } catch {
    return false;
  }
}

export async function writeHydrationToHC(ml: number): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge?.insertRecords || !Number.isFinite(ml)) return false;
  try {
    const now = new Date().toISOString();
    await bridge.insertRecords(JSON.stringify([{
      recordType: 'HydrationRecord',
      startTime: now,
      endTime: now,
      volume: { unit: 'liters', value: ml / 1000 },
    }]));
    return true;
  } catch {
    return false;
  }
}
