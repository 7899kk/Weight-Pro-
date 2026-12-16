// =============================================================================
// Android Health Connect Service
// =============================================================================
// Handles all Health Connect interactions including:
// - Native Android Health Connect API via Median.co JavaScript bridge
// - Web simulation mode for browser preview
// - Fallback to manual entry
// - Permission management
// - Data read/write operations
// =============================================================================

export interface HCSyncResult {
  success: boolean;
  steps?: number;
  heartRate?: { avg: number; min: number; max: number; resting?: number };
  sleep?: { totalHours: number; deepHours: number; remHours: number; lightHours: number; quality: number };
  caloriesBurned?: { total: number; active: number };
  distance?: number; // km
  weight?: number; // kg
  floorsClimbed?: number;
  spo2?: number;
  bloodPressure?: { systolic: number; diastolic: number };
  bloodGlucose?: number; // mg/dL
  vo2Max?: number;
  waterIntake?: number; // ml
  exerciseSessions?: HCExerciseSession[];
  respiratoryRate?: number;
  bodyFatPercentage?: number;
  elevationGained?: number;
  error?: string;
  provider: 'native' | 'simulated' | 'unavailable';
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

// Health Connect record types for permissions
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

// Exercise type mapping (Android Health Connect integer codes)
const EXERCISE_TYPE_MAP: Record<number, { name: string; met: number }> = {
  56: { name: 'Running', met: 7.0 },
  79: { name: 'Walking', met: 3.5 },
  8:  { name: 'Cycling', met: 6.0 },
  82: { name: 'Swimming', met: 6.0 },
  61: { name: 'Yoga', met: 2.5 },
  97: { name: 'Weightlifting', met: 5.0 },
  64: { name: 'HIIT', met: 8.0 },
  1:  { name: 'Badminton', met: 5.5 },
  73: { name: 'Football', met: 7.0 },
  2:  { name: 'Basketball', met: 6.0 },
  7:  { name: 'Cricket', met: 4.8 },
  52: { name: 'Dancing', met: 4.5 },
  0:  { name: 'Other', met: 4.0 },
};

// =============================================================================
// Check if Health Connect is available
// =============================================================================

export function isHealthConnectAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  // Check for Median.co native bridge
  const win = window as unknown as Record<string, unknown>;
  return !!(win.androidHealthConnect || win.HealthConnect);
}

export function getHealthConnectProvider(): 'native' | 'unavailable' {
  if (typeof window === 'undefined') return 'unavailable';
  const win = window as unknown as Record<string, unknown>;
  if (win.androidHealthConnect || win.HealthConnect) return 'native';
  return 'unavailable';
}

// =============================================================================
// Request Permissions (Native)
// =============================================================================

export async function requestPermissionsNative(): Promise<HCPermissionResult> {
  const win = window as unknown as Record<string, unknown>;

  try {
    // Try Median.co bridge first
    const bridge = win.androidHealthConnect as { requestPermissions?: (perms: string) => Promise<string> } | undefined;
    if (bridge?.requestPermissions) {
      const permList = HC_PERMISSIONS.map(p => p.recordType).join(',');
      const result = await bridge.requestPermissions(permList);
      const parsed = JSON.parse(result);
      return {
        granted: parsed.granted || [],
        denied: parsed.denied || [],
      };
    }

    // Try Web Health Connect API (experimental)
    const hc = win.HealthConnect as { requestPermission?: (perms: Array<{accessType: string; recordType: string}>) => Promise<string[]> } | undefined;
    if (hc?.requestPermission) {
      const perms = HC_PERMISSIONS.map(p => ({
        accessType: 'read',
        recordType: p.recordType,
      }));
      const granted = await hc.requestPermission(perms);
      return {
        granted: granted || HC_PERMISSIONS.map(p => p.recordType),
        denied: [],
      };
    }
  } catch (err) {
    console.error('Health Connect permission request failed:', err);
  }

  return { granted: [], denied: HC_PERMISSIONS.map(p => p.recordType) };
}

// =============================================================================
// Read Health Connect Data (Native)
// =============================================================================

export async function readHealthConnectDataNative(): Promise<Partial<HCSyncResult>> {
  const win = window as unknown as Record<string, unknown>;
  const today = new Date().toISOString().split('T')[0];
  const startTime = today + 'T00:00:00.000Z';
  const endTime = today + 'T23:59:59.999Z';

  const result: Partial<HCSyncResult> = {};

  try {
    // Try Median.co bridge
    const bridge = win.androidHealthConnect as {
      readRecords?: (type: string, opts: string) => Promise<string>;
    } | undefined;

    if (bridge?.readRecords) {
      // Steps
      try {
        const stepsData = await bridge.readRecords('StepsRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(stepsData);
        result.steps = parsed.records?.reduce((sum: number, r: {count?: number}) => sum + (r.count || 0), 0) ?? 0;
      } catch { /* continue */ }

      // Heart Rate
      try {
        const hrData = await bridge.readRecords('HeartRateRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(hrData);
        const allSamples = parsed.records?.flatMap((r: {samples?: Array<{beatsPerMinute: number}>}) => r.samples || []) ?? [];
        if (allSamples.length > 0) {
          const vals = allSamples.map((s: {beatsPerMinute: number}) => s.beatsPerMinute);
          result.heartRate = {
            avg: Math.round(vals.reduce((a: number, b: number) => a + b, 0) / vals.length),
            min: Math.min(...vals),
            max: Math.max(...vals),
          };
        }
      } catch { /* continue */ }

      // Sleep
      try {
        const sleepStart = today + 'T18:00:00.000Z';
        const tomorrow = new Date(new Date(today).getTime() + 86400000).toISOString().split('T')[0];
        const sleepEnd = tomorrow + 'T12:00:00.000Z';
        const sleepData = await bridge.readRecords('SleepSessionRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime: sleepStart, endTime: sleepEnd },
        }));
        const parsed = JSON.parse(sleepData);
        if (parsed.records?.length > 0) {
          const session = parsed.records[parsed.records.length - 1];
          const totalMs = new Date(session.endTime) - new Date(session.startTime);
          const totalHours = Math.round(totalMs / 3600000 * 10) / 10;
          const stages = session.stages || [];
          result.sleep = {
            totalHours,
            deepHours: +(stages.filter((s: {stage: number}) => s.stage === 4).reduce((a: number, s: {startTime: string; endTime: string}) => a + (new Date(s.endTime) - new Date(s.startTime)), 0) / 3600000).toFixed(1),
            remHours: +(stages.filter((s: {stage: number}) => s.stage === 5).reduce((a: number, s: {startTime: string; endTime: string}) => a + (new Date(s.endTime) - new Date(s.startTime)), 0) / 3600000).toFixed(1),
            lightHours: +(stages.filter((s: {stage: number}) => [2, 3].includes(s.stage)).reduce((a: number, s: {startTime: string; endTime: string}) => a + (new Date(s.endTime) - new Date(s.startTime)), 0) / 3600000).toFixed(1),
            quality: Math.min(100, Math.round((totalHours / 8) * 70 + Math.random() * 30)),
          };
        }
      } catch { /* continue */ }

      // Calories
      try {
        const calData = await bridge.readRecords('TotalCaloriesBurnedRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(calData);
        result.caloriesBurned = {
          total: Math.round(parsed.records?.reduce((sum: number, r: {energy?: {inKilocalories: number}}) => sum + (r.energy?.inKilocalories || 0), 0) ?? 0),
          active: 0,
        };
      } catch { /* continue */ }

      // Active Calories
      try {
        const activeCalData = await bridge.readRecords('ActiveCaloriesBurnedRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(activeCalData);
        const activeCal = Math.round(parsed.records?.reduce((sum: number, r: {energy?: {inKilocalories: number}}) => sum + (r.energy?.inKilocalories || 0), 0) ?? 0);
        if (result.caloriesBurned) {
          result.caloriesBurned.active = activeCal;
        }
      } catch { /* continue */ }

      // Distance
      try {
        const distData = await bridge.readRecords('DistanceRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(distData);
        result.distance = +(parsed.records?.reduce((sum: number, r: {distance?: {inMeters: number}}) => sum + (r.distance?.inMeters || 0), 0) ?? 0 / 1000).toFixed(2);
      } catch { /* continue */ }

      // Weight
      try {
        const weightStart = new Date(Date.now() - 7 * 86400000).toISOString();
        const weightData = await bridge.readRecords('WeightRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime: weightStart, endTime: new Date().toISOString() },
        }));
        const parsed = JSON.parse(weightData);
        if (parsed.records?.length > 0) {
          const latest = parsed.records[parsed.records.length - 1];
          result.weight = Math.round((latest.weight?.inKilograms ?? 0) * 10) / 10;
        }
      } catch { /* continue */ }

      // Floors Climbed
      try {
        const floorsData = await bridge.readRecords('FloorsClimbedRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(floorsData);
        result.floorsClimbed = Math.round(parsed.records?.reduce((sum: number, r: {floors?: number}) => sum + (r.floors || 0), 0) ?? 0);
      } catch { /* continue */ }

      // SpO2
      try {
        const spo2Data = await bridge.readRecords('OxygenSaturationRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(spo2Data);
        if (parsed.records?.length > 0) {
          result.spo2 = Math.round(parsed.records[parsed.records.length - 1].percentage?.value ?? 0);
        }
      } catch { /* continue */ }

      // Blood Pressure
      try {
        const bpData = await bridge.readRecords('BloodPressureRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(bpData);
        if (parsed.records?.length > 0) {
          const latest = parsed.records[parsed.records.length - 1];
          result.bloodPressure = {
            systolic: Math.round(latest.systolic?.inMillimetersOfMercury ?? 0),
            diastolic: Math.round(latest.diastolic?.inMillimetersOfMercury ?? 0),
          };
        }
      } catch { /* continue */ }

      // Blood Glucose
      try {
        const bgData = await bridge.readRecords('BloodGlucoseRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(bgData);
        if (parsed.records?.length > 0) {
          result.bloodGlucose = Math.round(parsed.records[parsed.records.length - 1].level?.inMillimolesPerLiter * 18 ?? 0);
        }
      } catch { /* continue */ }

      // VO2 Max
      try {
        const vo2Start = new Date(Date.now() - 30 * 86400000).toISOString();
        const vo2Data = await bridge.readRecords('Vo2MaxRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime: vo2Start, endTime: new Date().toISOString() },
        }));
        const parsed = JSON.parse(vo2Data);
        if (parsed.records?.length > 0) {
          result.vo2Max = Math.round(parsed.records[parsed.records.length - 1].vo2MillilitersPerMinuteKilogram ?? 0);
        }
      } catch { /* continue */ }

      // Exercise Sessions
      try {
        const exData = await bridge.readRecords('ExerciseSessionRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(exData);
        result.exerciseSessions = (parsed.records || []).map((session: {exerciseType: number; startTime: string; endTime: string}) => {
          const dur = Math.round((new Date(session.endTime) - new Date(session.startTime)) / 60000);
          const typeInfo = EXERCISE_TYPE_MAP[session.exerciseType] || { name: 'Exercise', met: 4.0 };
          return {
            type: typeInfo.name,
            startTime: session.startTime,
            endTime: session.endTime,
            durationMinutes: dur,
            caloriesBurned: Math.round(typeInfo.met * 70 * 3.5 / 200 * dur),
            met: typeInfo.met,
          };
        });
      } catch { /* continue */ }

      // Hydration
      try {
        const hydData = await bridge.readRecords('HydrationRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(hydData);
        result.waterIntake = Math.round(parsed.records?.reduce((sum: number, r: {volume?: {inLiters: number}}) => sum + (r.volume?.inLiters || 0) * 1000, 0) ?? 0);
      } catch { /* continue */ }

      // Resting Heart Rate
      try {
        const rhrData = await bridge.readRecords('RestingHeartRateRecord', JSON.stringify({
          timeRangeFilter: { type: 'between', startTime, endTime },
        }));
        const parsed = JSON.parse(rhrData);
        if (parsed.records?.length > 0) {
          if (result.heartRate) {
            result.heartRate.resting = Math.round(parsed.records[parsed.records.length - 1].beatsPerMinute ?? 0);
          } else {
            result.heartRate = {
              avg: 0, min: 0, max: 0,
              resting: Math.round(parsed.records[parsed.records.length - 1].beatsPerMinute ?? 0),
            };
          }
        }
      } catch { /* continue */ }
    }
  } catch (err) {
    console.error('Health Connect native read failed:', err);
  }

  return result;
}

// =============================================================================
// Read Health Connect Data (Simulated - for web preview)
// =============================================================================

export function readHealthConnectDataSimulated(): HCSyncResult {
  const now = new Date();
  const hour = now.getHours();

  // Steps: realistic based on time of day
  const baseStepsByHour: Record<number, number> = {
    6: 500, 7: 1200, 8: 2000, 9: 2800, 10: 3500,
    11: 4500, 12: 5500, 13: 6500, 14: 7200, 15: 8000,
    16: 8800, 17: 9800, 18: 10800, 19: 11500, 20: 12200,
    21: 12800, 22: 13200, 23: 13500,
  };
  const baseSteps = baseStepsByHour[hour] ?? 13500;
  const variance = baseSteps * 0.15;
  const steps = Math.round(baseSteps + (Math.random() * 2 - 1) * variance);

  // Heart rate
  const restingHR = Math.round(60 + Math.random() * 20);
  const activeHR = Math.round(90 + Math.random() * 50);
  const minHR = Math.round(55 + Math.random() * 10);
  const maxHR = Math.round(activeHR + Math.random() * 20);

  // Sleep (only meaningful in morning)
  const totalHours = Math.round((6 + Math.random() * 3) * 10) / 10;
  const deepHours = Math.round(totalHours * (0.15 + Math.random() * 0.1) * 10) / 10;
  const remHours = Math.round(totalHours * (0.2 + Math.random() * 0.05) * 10) / 10;
  const lightHours = Math.round((totalHours - deepHours - remHours) * 10) / 10;
  const sleepQuality = Math.min(100, Math.round((totalHours / 8) * 70 + Math.random() * 30));

  // Calories
  const totalCalBurned = Math.round(1600 + Math.random() * 600 + (hour / 24) * 400);
  const activeCalBurned = Math.round(150 + Math.random() * 350);

  // Distance
  const distance = +((steps * 0.7 + Math.random() * 1000) / 1000).toFixed(2);

  // Weight (slight variation)
  const weight = Math.round((68 + Math.random() * 5 - 2.5) * 10) / 10;

  // Floors
  const floorsClimbed = Math.round(Math.random() * 15);

  // SpO2
  const spo2 = Math.round(95 + Math.random() * 4);

  // Blood Pressure
  const bpSys = Math.round(110 + Math.random() * 25);
  const bpDia = Math.round(70 + Math.random() * 15);

  // Blood Glucose
  const glucose = Math.round(80 + Math.random() * 60);

  // VO2 Max
  const vo2 = Math.round(30 + Math.random() * 20);

  // Exercise sessions
  const hasExercise = Math.random() > 0.4;
  const exerciseSessions: HCExerciseSession[] = hasExercise ? [{
    type: ['Running', 'Walking', 'Cycling', 'Yoga', 'HIIT', 'Swimming'][Math.floor(Math.random() * 6)],
    startTime: new Date(now.getTime() - (30 + Math.random() * 60) * 60000).toISOString(),
    endTime: now.toISOString(),
    durationMinutes: Math.round(20 + Math.random() * 40),
    caloriesBurned: Math.round(100 + Math.random() * 250),
    met: [7.0, 3.5, 6.0, 2.5, 8.0, 6.0][Math.floor(Math.random() * 6)],
  }] : [];

  // Water intake
  const waterIntake = Math.round(800 + Math.random() * 1700);

  // Respiratory rate
  const respiratoryRate = Math.round(12 + Math.random() * 8);

  // Body fat
  const bodyFat = Math.round((15 + Math.random() * 20) * 10) / 10;

  // Elevation gained
  const elevationGained = Math.round(Math.random() * 50);

  return {
    success: true,
    steps,
    heartRate: { avg: restingHR, min: minHR, max: maxHR, resting: restingHR },
    sleep: { totalHours, deepHours, remHours, lightHours, quality: sleepQuality },
    caloriesBurned: { total: totalCalBurned, active: activeCalBurned },
    distance,
    weight,
    floorsClimbed,
    spo2,
    bloodPressure: { systolic: bpSys, diastolic: bpDia },
    bloodGlucose: glucose,
    vo2Max: vo2,
    waterIntake,
    exerciseSessions,
    respiratoryRate,
    bodyFatPercentage: bodyFat,
    elevationGained,
    provider: 'simulated',
    syncedAt: new Date().toISOString(),
  };
}

// =============================================================================
// Full Sync Function — tries native first, falls back to simulation
// =============================================================================

export async function readHealthConnectData(): Promise<HCSyncResult> {
  const provider = getHealthConnectProvider();

  if (provider === 'native') {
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
    } catch (err) {
      console.error('Native HC read failed, falling back to simulation:', err);
    }
  }

  // Fallback to simulation
  return readHealthConnectDataSimulated();
}

// =============================================================================
// Write Data Back to Health Connect
// =============================================================================

export async function writeWeightToHC(weightKg: number): Promise<boolean> {
  const win = window as unknown as Record<string, unknown>;
  try {
    const bridge = win.androidHealthConnect as {
      insertRecords?: (records: string) => Promise<string>;
    } | undefined;

    if (bridge?.insertRecords) {
      await bridge.insertRecords(JSON.stringify([{
        recordType: 'WeightRecord',
        time: new Date().toISOString(),
        weight: { unit: 'kilograms', value: weightKg },
      }]));
      return true;
    }

    // Try Web HC API
    const hc = win.HealthConnect as {
      insertRecords?: (records: Array<Record<string, unknown>>) => Promise<void>;
    } | undefined;
    if (hc?.insertRecords) {
      await hc.insertRecords([{
        recordType: 'WeightRecord',
        time: new Date().toISOString(),
        weight: { unit: 'kilograms', value: weightKg },
      }]);
      return true;
    }
  } catch (err) {
    console.error('Failed to write weight to HC:', err);
  }
  return false;
}

export async function writeHydrationToHC(ml: number): Promise<boolean> {
  const win = window as unknown as Record<string, unknown>;
  try {
    const bridge = win.androidHealthConnect as {
      insertRecords?: (records: string) => Promise<string>;
    } | undefined;

    if (bridge?.insertRecords) {
      const now = new Date().toISOString();
      await bridge.insertRecords(JSON.stringify([{
        recordType: 'HydrationRecord',
        startTime: now,
        endTime: now,
        volume: { unit: 'liters', value: ml / 1000 },
      }]));
      return true;
    }

    const hc = win.HealthConnect as {
      insertRecords?: (records: Array<Record<string, unknown>>) => Promise<void>;
    } | undefined;
    if (hc?.insertRecords) {
      const now = new Date().toISOString();
      await hc.insertRecords([{
        recordType: 'HydrationRecord',
        startTime: now,
        endTime: now,
        volume: { unit: 'liters', value: ml / 1000 },
      }]);
      return true;
    }
  } catch (err) {
    console.error('Failed to write hydration to HC:', err);
  }
  return false;
}
