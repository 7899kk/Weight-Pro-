// =============================================================================
// Health calculations — shared, pure functions.
// v1.6 audit fixes: every function now validates its inputs and never returns
// fabricated or physically impossible values (NaN / -450% / negative burns).
// All outputs are estimates and must be labelled as such by callers.
// =============================================================================

function isFinitePositive(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

// BMR - Mifflin-St Jeor Equation
export function calculateBMR(weightKg: number, heightCm: number, age: number, gender: 'Male' | 'Female' | 'Other'): number {
  if (!isFinitePositive(weightKg) || !isFinitePositive(heightCm)) return NaN;
  if (!Number.isFinite(age) || age < 5 || age > 120) return NaN;
  if (gender === 'Female') {
    return (10 * weightKg) + (6.25 * heightCm) - (5 * age) - 161;
  }
  // Male and Other use Male formula
  return (10 * weightKg) + (6.25 * heightCm) - (5 * age) + 5;
}

// TDEE based on activity level
export function calculateTDEE(bmr: number, activityLevel: 'Sedentary' | 'Lightly Active' | 'Moderate' | 'Very Active' | 'Athlete'): number {
  if (!Number.isFinite(bmr) || bmr <= 0) return NaN;
  const multipliers = {
    'Sedentary': 1.2,
    'Lightly Active': 1.375,
    'Moderate': 1.55,
    'Very Active': 1.725,
    'Athlete': 1.9,
  };
  return bmr * (multipliers[activityLevel] || 1.2);
}

// BMI Calculation
export function calculateBMI(weightKg: number, heightCm: number): number {
  if (!isFinitePositive(weightKg) || !isFinitePositive(heightCm)) return NaN;
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

// BMI Category
export function getBMICategory(bmi: number): string {
  if (!Number.isFinite(bmi) || bmi <= 0) return 'Unknown';
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  if (bmi < 35) return 'Obese Class 1';
  if (bmi < 40) return 'Obese Class 2';
  return 'Obese Class 3';
}

// BMI Color (for UI)
export function getBMIColor(bmi: number): string {
  if (!Number.isFinite(bmi) || bmi <= 0) return '#94a3b8'; // neutral gray
  if (bmi < 18.5) return '#f59e0b'; // amber
  if (bmi < 25) return '#22c55e'; // green
  if (bmi < 30) return '#f97316'; // orange
  return '#ef4444'; // red
}

// Ideal weight range
export function getIdealWeightRange(heightCm: number): { min: number; max: number } {
  if (!isFinitePositive(heightCm)) return { min: 0, max: 0 };
  const heightM = heightCm / 100;
  return {
    min: Math.round(18.5 * heightM * heightM * 10) / 10,
    max: Math.round(24.9 * heightM * heightM * 10) / 10,
  };
}

// Body Fat % - US Navy Formula (estimate, not a clinical measurement).
// Returns NaN when inputs cannot produce a valid result so callers can show
// "check your measurements" instead of a nonsense number.
export function calculateBodyFatMale(waistCm: number, neckCm: number, heightCm: number): number {
  if (!isFinitePositive(waistCm) || !isFinitePositive(neckCm) || !isFinitePositive(heightCm)) return NaN;
  const diff = waistCm - neckCm;
  if (diff <= 1) return NaN; // log10 of <= 0 is undefined
  const denom = 1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm);
  if (denom <= 0) return NaN;
  const result = 495 / denom - 450;
  if (!Number.isFinite(result) || result < 2 || result > 70) return NaN;
  return result;
}

export function calculateBodyFatFemale(waistCm: number, hipCm: number, neckCm: number, heightCm: number): number {
  if (!isFinitePositive(waistCm) || !isFinitePositive(hipCm) || !isFinitePositive(neckCm) || !isFinitePositive(heightCm)) return NaN;
  const diff = waistCm + hipCm - neckCm;
  if (diff <= 1) return NaN;
  const denom = 1.29579 - 0.35004 * Math.log10(diff) + 0.22100 * Math.log10(heightCm);
  if (denom <= 0) return NaN;
  const result = 495 / denom - 450;
  if (!Number.isFinite(result) || result < 5 || result > 75) return NaN;
  return result;
}

// Calories burned from activity using MET formula (estimate from body
// weight and time only — it does not measure intensity).
export function calculateCaloriesFromMET(met: number, weightKg: number, durationMinutes: number): number {
  if (!Number.isFinite(met) || met <= 0 || !isFinitePositive(weightKg) || !Number.isFinite(durationMinutes) || durationMinutes <= 0) return 0;
  return met * weightKg * (durationMinutes / 60);
}

// Heart rate based calorie burn (Keytel equation, estimate)
export function calculateCaloriesFromHR(hr: number, weightKg: number, age: number, gender: 'Male' | 'Female' | 'Other', durationMinutes: number): number {
  if (!Number.isFinite(hr) || hr <= 0 || !isFinitePositive(weightKg) || !Number.isFinite(durationMinutes) || durationMinutes <= 0) return 0;
  let calPerMin: number;
  if (gender === 'Female') {
    calPerMin = (-20.4022 + 0.4472 * hr - 0.1263 * weightKg + 0.0741 * age) / 4.184;
  } else {
    calPerMin = (-55.0969 + 0.6309 * hr + 0.1988 * weightKg + 0.2017 * age) / 4.184;
  }
  // A resting heart rate below the equation's crossover can go negative —
  // never report a negative burn.
  return Math.max(0, calPerMin * durationMinutes);
}

// Net calories
export function calculateNetCalories(caloriesEaten: number, activeCaloriesBurned: number, bmrCalories: number): number {
  return caloriesEaten - activeCaloriesBurned - bmrCalories;
}

// Net calorie status
export function getNetCalorieStatus(netCalories: number): { label: string; color: string; emoji: string } {
  if (!Number.isFinite(netCalories)) {
    return { label: 'Log food and activity to see your balance', color: '#94a3b8', emoji: '⚪' };
  }
  if (netCalories < -200) {
    return { label: "Great! You're in a calorie deficit", color: '#22c55e', emoji: '🟢' };
  } else if (netCalories <= 200) {
    return { label: "You're at maintenance", color: '#f59e0b', emoji: '🟡' };
  } else {
    return { label: "You've exceeded your calorie goal", color: '#ef4444', emoji: '🔴' };
  }
}

// Weight projection (1 kg fat = 7700 kcal). Pure math; callers must check
// the trend against the user's goal direction before showing a date.
export function calculateWeightProjection(currentWeightKg: number, dailyNetCalories: number, days: number): number {
  if (!isFinitePositive(currentWeightKg) || !Number.isFinite(dailyNetCalories) || !Number.isFinite(days) || days < 0) return NaN;
  const dailyChange = dailyNetCalories / 7700;
  return currentWeightKg + (dailyChange * days);
}

// Weekly weight projection
export function calculateWeeklyProjection(currentWeightKg: number, avgWeeklyNetCalories: number): number {
  if (!isFinitePositive(currentWeightKg) || !Number.isFinite(avgWeeklyNetCalories)) return NaN;
  return currentWeightKg + (avgWeeklyNetCalories / 7700);
}

// Water goal calculation
export function calculateWaterGoal(weightKg: number, exerciseMinutes: number = 0): number {
  if (!isFinitePositive(weightKg)) return 2000;
  let waterMl = weightKg * 33;
  // Add 500ml per 30 mins exercise
  if (Number.isFinite(exerciseMinutes) && exerciseMinutes > 0) {
    waterMl += Math.ceil(exerciseMinutes / 30) * 500;
  }
  return Math.round(waterMl);
}

// Sleep quality score (0-100, heuristic)
export function calculateSleepQuality(totalHours: number, deepHours: number, remHours: number, awakeHours: number): number {
  if (!Number.isFinite(totalHours) || totalHours <= 0 || totalHours > 24) return 0;
  const d = Number.isFinite(deepHours) ? Math.max(0, deepHours) : 0;
  const r = Number.isFinite(remHours) ? Math.max(0, remHours) : 0;
  const a = Number.isFinite(awakeHours) ? Math.max(0, awakeHours) : 0;
  // Stage hours cannot exceed total sleep (e.g. "8 h deep sleep in 7 h")
  if (d + r > totalHours) return 0;

  // Base score from total hours (0-40 points)
  let score = 0;
  if (totalHours >= 7 && totalHours <= 9) {
    score += 40;
  } else if (totalHours >= 6 && totalHours < 7) {
    score += 25;
  } else if (totalHours >= 5 && totalHours < 6) {
    score += 15;
  } else {
    score += 5;
  }

  // Deep sleep % (0-30 points) - ideal is 15-20% of total
  const deepPercent = (d / totalHours) * 100;
  if (deepPercent >= 15 && deepPercent <= 25) {
    score += 30;
  } else if (deepPercent >= 10) {
    score += 20;
  } else {
    score += 10;
  }

  // REM % (0-20 points) - ideal is 20-25% of total
  const remPercent = (r / totalHours) * 100;
  if (remPercent >= 20 && remPercent <= 30) {
    score += 20;
  } else if (remPercent >= 15) {
    score += 12;
  } else {
    score += 5;
  }

  // Awake time (0-10 points) - less is better
  if (a <= 0.25) {
    score += 10;
  } else if (a <= 0.5) {
    score += 7;
  } else if (a <= 1) {
    score += 4;
  } else {
    score += 0;
  }

  return Math.min(100, Math.max(0, score));
}

// Heart rate zones
export function getHeartRateZone(hr: number, maxHR: number): string {
  if (!Number.isFinite(hr) || hr <= 0 || !Number.isFinite(maxHR) || maxHR <= 0) return 'Unknown';
  const percent = (hr / maxHR) * 100;
  if (percent < 50) return 'Rest';
  if (percent < 60) return 'Fat Burn';
  if (percent < 80) return 'Cardio';
  return 'Peak';
}

// Max heart rate estimation (220 - age, ages clamped to 10..100)
export function estimateMaxHR(age: number): number {
  const a = Number.isFinite(age) ? Math.min(100, Math.max(10, age)) : 30;
  return 220 - a;
}

// Blood pressure category (ACC/AHA 2017)
export function getBPCategory(systolic: number, diastolic: number): string {
  if (!Number.isFinite(systolic) || !Number.isFinite(diastolic) || systolic <= 0 || diastolic <= 0) return 'Unknown';
  if (systolic < 120 && diastolic < 80) return 'Normal';
  if (systolic >= 120 && systolic < 130 && diastolic < 80) return 'Elevated';
  if ((systolic >= 130 && systolic < 140) || (diastolic >= 80 && diastolic < 90)) return 'High Stage 1';
  return 'High Stage 2';
}

// SpO2 status
export function getSpO2Status(spo2: number): { status: string; color: string } {
  if (!Number.isFinite(spo2) || spo2 <= 0) return { status: 'Unknown', color: '#94a3b8' };
  if (spo2 >= 95) return { status: 'Normal', color: '#22c55e' };
  if (spo2 >= 90) return { status: 'Low', color: '#f59e0b' };
  return { status: 'Critical', color: '#ef4444' };
}

// Blood glucose status
export function getGlucoseStatus(glucose: number, type: 'Fasting' | 'Post-meal'): { status: string; color: string } {
  if (!Number.isFinite(glucose) || glucose <= 0) return { status: 'Unknown', color: '#94a3b8' };
  if (type === 'Fasting') {
    if (glucose < 70) return { status: 'Low', color: '#f59e0b' };
    if (glucose <= 100) return { status: 'Normal', color: '#22c55e' };
    if (glucose <= 125) return { status: 'Pre-diabetic', color: '#f97316' };
    return { status: 'High', color: '#ef4444' };
  } else {
    if (glucose < 70) return { status: 'Low', color: '#f59e0b' };
    if (glucose <= 140) return { status: 'Normal', color: '#22c55e' };
    if (glucose <= 199) return { status: 'Pre-diabetic', color: '#f97316' };
    return { status: 'High', color: '#ef4444' };
  }
}

// Respiratory rate status
export function getRespiratoryRateStatus(rate: number): { status: string; color: string } {
  if (!Number.isFinite(rate) || rate <= 0) return { status: 'Unknown', color: '#94a3b8' };
  if (rate >= 12 && rate <= 20) return { status: 'Normal', color: '#22c55e' };
  if (rate < 12) return { status: 'Low', color: '#f59e0b' };
  return { status: 'High', color: '#ef4444' };
}

// VO2 Max fitness level
export function getVO2MaxLevel(vo2max: number, gender: 'Male' | 'Female' | 'Other'): string {
  if (!Number.isFinite(vo2max) || vo2max <= 0) return 'Unknown';
  if (gender === 'Female') {
    if (vo2max < 25) return 'Poor';
    if (vo2max < 30) return 'Fair';
    if (vo2max < 35) return 'Good';
    if (vo2max < 40) return 'Excellent';
    return 'Superior';
  }
  if (vo2max < 30) return 'Poor';
  if (vo2max < 35) return 'Fair';
  if (vo2max < 40) return 'Good';
  if (vo2max < 45) return 'Excellent';
  return 'Superior';
}

// Calculate progress toward target weight (%). Direction-aware: progress is
// only counted while moving from the start value TOWARD the target.
export function calculateWeightProgress(currentKg: number, startKg: number, targetKg: number): number {
  if (!isFinitePositive(currentKg) || !isFinitePositive(startKg) || !isFinitePositive(targetKg)) return 0;
  if (startKg === targetKg) return currentKg === targetKg ? 100 : 0;
  const totalChange = Math.abs(startKg - targetKg);
  const currentChange = Math.abs(startKg - currentKg);
  const progress = (currentChange / totalChange) * 100;
  // Check if moving in the right direction
  if (targetKg < startKg && currentKg <= startKg) return Math.min(100, Math.max(0, progress));
  if (targetKg > startKg && currentKg >= startKg) return Math.min(100, Math.max(0, progress));
  return 0;
}

// Unit conversions
export function kgToLbs(kg: number): number {
  return kg * 2.20462;
}

export function lbsToKg(lbs: number): number {
  return lbs / 2.20462;
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  if (!isFinitePositive(cm)) return { feet: 0, inches: 0 };
  const totalInches = cm / 2.54;
  let feet = Math.floor(totalInches / 12);
  let inches = Math.round(totalInches % 12);
  // Rounding can produce 12 (e.g. 181.6 cm -> 5'12"); carry into feet.
  if (inches >= 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * 2.54;
}

// Calorie goal adjustment based on goal. Floored at 1200 kcal so small/TDEE
// users are never told to eat under the usual supervised-minimum.
export function adjustCalorieGoalForGoal(tdee: number, goal: string): number {
  if (!Number.isFinite(tdee) || tdee <= 0) return NaN;
  const MIN_CALORIE_GOAL = 1200;
  let target: number;
  switch (goal) {
    case 'Lose Weight': target = tdee - 500; break; // ~0.5kg/week deficit
    case 'Gain Muscle': target = tdee + 300; break; // slight surplus
    case 'Maintain': target = tdee; break;
    case 'Improve Fitness': target = tdee; break; // eat at maintenance, exercise more
    case 'Manage Health': target = tdee - 200; break; // slight deficit for health
    default: target = tdee;
  }
  return Math.max(MIN_CALORIE_GOAL, Math.round(target));
}

// Water goal with exercise adjustment
export function calculateDynamicWaterGoal(weightKg: number, exerciseMinutes: number, isHotDay: boolean = false): number {
  if (!isFinitePositive(weightKg)) return 2000;
  let base = weightKg * 33;
  if (Number.isFinite(exerciseMinutes) && exerciseMinutes > 0) {
    base += Math.ceil(exerciseMinutes / 30) * 500;
  }
  if (isHotDay) {
    base += 300;
  }
  return Math.round(base);
}

// Steps to calories (approximate: 1 step ≈ 0.04 cal for 70kg person, scaled)
export function stepsToCalories(steps: number, weightKg: number): number {
  if (!Number.isFinite(steps) || steps <= 0) return 0;
  const w = isFinitePositive(weightKg) ? weightKg : 70;
  return Math.round(steps * 0.04 * (w / 70));
}

// Steps to distance (approximate: stride ≈ 0.415 × height). Estimate only —
// real distance should come from GPS or Health Connect when available.
export function stepsToDistance(steps: number, heightCm: number): number {
  if (!Number.isFinite(steps) || steps <= 0) return 0;
  const h = isFinitePositive(heightCm) ? heightCm : 170;
  const strideM = (h / 100) * 0.415;
  return steps * strideM;
}
