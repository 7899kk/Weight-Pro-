// Health calculations — validated formulas with stated limits.
// Every function rejects impossible inputs (returns 0 instead of NaN).
// These are estimates for general information, not medical measurements.

const isNum = (n: number): boolean => typeof n === 'number' && Number.isFinite(n);
function validWeightKg(kg: number): boolean { return isNum(kg) && kg >= 2 && kg <= 500; }
function validHeightCm(cm: number): boolean { return isNum(cm) && cm >= 40 && cm <= 275; }
function validAge(age: number): boolean { return isNum(age) && age >= 2 && age <= 120; }

// BMR - Mifflin-St Jeor (kcal/day). Adults. Not for pregnancy or children.
export function calculateBMR(weightKg: number, heightCm: number, age: number, gender: 'Male' | 'Female' | 'Other'): number {
  if (!validWeightKg(weightKg) || !validHeightCm(heightCm) || !validAge(age)) return 0;
  const base = (10 * weightKg) + (6.25 * heightCm) - (5 * age);
  if (gender === 'Female') return Math.round(base - 161);
  return Math.round(base + 5);
}

export function calculateTDEE(bmr: number, activityLevel: 'Sedentary' | 'Lightly Active' | 'Moderate' | 'Very Active' | 'Athlete'): number {
  if (!isNum(bmr) || bmr <= 0) return 0;
  const multipliers: Record<string, number> = { 'Sedentary': 1.2, 'Lightly Active': 1.375, 'Moderate': 1.55, 'Very Active': 1.725, 'Athlete': 1.9 };
  return Math.round(bmr * (multipliers[activityLevel] || 1.2));
}

export function calculateBMI(weightKg: number, heightCm: number): number {
  if (!validWeightKg(weightKg) || !validHeightCm(heightCm)) return 0;
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

export function getBMICategory(bmi: number): string {
  if (!isNum(bmi) || bmi <= 0) return 'Enter height and weight';
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  if (bmi < 35) return 'Obese Class 1';
  if (bmi < 40) return 'Obese Class 2';
  return 'Obese Class 3';
}

export function getBMIColor(bmi: number): string {
  if (bmi < 18.5) return '#f59e0b';
  if (bmi < 25) return '#22c55e';
  if (bmi < 30) return '#f97316';
  return '#ef4444';
}

export function getIdealWeightRange(heightCm: number): { min: number; max: number } {
  if (!validHeightCm(heightCm)) return { min: 0, max: 0 };
  const heightM = heightCm / 100;
  return { min: Math.round(18.5 * heightM * heightM * 10) / 10, max: Math.round(24.9 * heightM * heightM * 10) / 10 };
}

// US Navy body fat estimate. Returns 0 if inputs are invalid.
export function calculateBodyFatMale(waistCm: number, neckCm: number, heightCm: number): number {
  if (!isNum(waistCm) || !isNum(neckCm) || !validHeightCm(heightCm)) return 0;
  if (waistCm <= neckCm + 1) return 0;
  const bf = 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
  if (!isNum(bf) || bf <= 0 || bf >= 75) return 0;
  return Math.round(bf * 10) / 10;
}

export function calculateBodyFatFemale(waistCm: number, hipCm: number, neckCm: number, heightCm: number): number {
  if (!isNum(waistCm) || !isNum(hipCm) || !isNum(neckCm) || !validHeightCm(heightCm)) return 0;
  if (waistCm + hipCm <= neckCm + 1) return 0;
  const bf = 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.22100 * Math.log10(heightCm)) - 450;
  if (!isNum(bf) || bf <= 0 || bf >= 75) return 0;
  return Math.round(bf * 10) / 10;
}

// MET estimate: kcal = MET x kg x hours. Estimate, not a measurement.
export function calculateCaloriesFromMET(met: number, weightKg: number, durationMinutes: number): number {
  if (!isNum(met) || met <= 0 || met > 25) return 0;
  if (!validWeightKg(weightKg)) return 0;
  if (!isNum(durationMinutes) || durationMinutes <= 0) return 0;
  return Math.round(met * weightKg * (Math.min(durationMinutes, 600) / 60));
}

// Keytel HR calorie estimate. Never negative.
export function calculateCaloriesFromHR(hr: number, weightKg: number, age: number, gender: 'Male' | 'Female' | 'Other', durationMinutes: number): number {
  if (!isNum(hr) || hr < 30 || hr > 230) return 0;
  if (!validWeightKg(weightKg) || !validAge(age)) return 0;
  if (!isNum(durationMinutes) || durationMinutes <= 0) return 0;
  const calPerMin = (gender === 'Female'
    ? (-20.4022 + 0.4472 * hr - 0.1263 * weightKg + 0.0741 * age)
    : (-55.0969 + 0.6309 * hr + 0.1988 * weightKg + 0.2017 * age)) / 4.184;
  if (!isNum(calPerMin)) return 0;
  return Math.max(0, Math.round(calPerMin * Math.min(durationMinutes, 600)));
}

export function calculateNetCalories(caloriesEaten: number, activeCaloriesBurned: number, bmrCalories: number): number {
  return (caloriesEaten || 0) - (activeCaloriesBurned || 0) - (bmrCalories || 0);
}

export function getNetCalorieStatus(netCalories: number): { label: string; color: string; emoji: string } {
  if (netCalories < -200) return { label: "Great! You're in a calorie deficit", color: '#22c55e', emoji: '🟢' };
  if (netCalories <= 200) return { label: "You're at maintenance", color: '#f59e0b', emoji: '🟡' };
  return { label: "You've exceeded your calorie goal", color: '#ef4444', emoji: '🔴' };
}

// 1 kg body fat ~ 7700 kcal. Rough estimate, capped for safety.
export function calculateWeightProjection(currentWeightKg: number, dailyNetCalories: number, days: number): number {
  if (!validWeightKg(currentWeightKg) || !isNum(dailyNetCalories) || !isNum(days) || days < 0) return validWeightKg(currentWeightKg) ? currentWeightKg : 0;
  const dailyChange = Math.max(-1500, Math.min(1500, dailyNetCalories)) / 7700;
  return Math.round(Math.max(1, currentWeightKg + dailyChange * Math.min(days, 730)) * 10) / 10;
}

export function calculateWeeklyProjection(currentWeightKg: number, avgWeeklyNetCalories: number): number {
  if (!validWeightKg(currentWeightKg) || !isNum(avgWeeklyNetCalories)) return validWeightKg(currentWeightKg) ? currentWeightKg : 0;
  const change = Math.max(-10500, Math.min(10500, avgWeeklyNetCalories)) / 7700;
  return Math.round(Math.max(1, currentWeightKg + change) * 10) / 10;
}

// ~33 ml per kg + 500 ml per 30 min exercise. General guide only.
export function calculateWaterGoal(weightKg: number, exerciseMinutes: number = 0): number {
  if (!validWeightKg(weightKg)) return 0;
  let waterMl = weightKg * 33;
  if (isNum(exerciseMinutes) && exerciseMinutes > 0) waterMl += Math.ceil(Math.min(exerciseMinutes, 360) / 30) * 500;
  return Math.round(Math.min(6000, Math.max(1500, waterMl)));
}

export function calculateSleepQuality(totalHours: number, deepHours: number, remHours: number, awakeHours: number): number {
  if (!isNum(totalHours) || totalHours <= 0 || totalHours > 24) return 0;
  const total = totalHours;
  const deep = Math.max(0, Math.min(total, isNum(deepHours) ? deepHours : 0));
  const rem = Math.max(0, Math.min(total - deep, isNum(remHours) ? remHours : 0));
  const awake = Math.max(0, Math.min(total, isNum(awakeHours) ? awakeHours : 0));
  let score = 0;
  if (total >= 7 && total <= 9) score += 40; else if (total >= 6) score += 25; else if (total >= 5) score += 15; else score += 5;
  const deepPercent = (deep / total) * 100;
  if (deepPercent >= 15 && deepPercent <= 25) score += 30; else if (deepPercent >= 10) score += 20; else score += 10;
  const remPercent = (rem / total) * 100;
  if (remPercent >= 20 && remPercent <= 30) score += 20; else if (remPercent >= 15) score += 12; else score += 5;
  if (awake <= 0.25) score += 10; else if (awake <= 0.5) score += 7; else if (awake <= 1) score += 4;
  return Math.min(100, Math.max(0, Math.round(score)));
}

// Five training bands as % of max HR.
export function getHeartRateZone(hr: number, maxHR: number): string {
  if (!isNum(hr) || !isNum(maxHR) || maxHR <= 0 || hr <= 0) return 'Unknown';
  const percent = (hr / maxHR) * 100;
  if (percent < 50) return 'Rest';
  if (percent < 60) return 'Very Light';
  if (percent < 70) return 'Fat Burn';
  if (percent < 80) return 'Cardio';
  if (percent < 90) return 'Hard';
  return 'Peak';
}

// 220 - age (simple formula, +/- 10-12 bpm error).
export function estimateMaxHR(age: number): number {
  if (!validAge(age)) return 0;
  return Math.round(220 - age);
}

// ACC/AHA 2017 adult blood pressure categories.
export function getBPCategory(systolic: number, diastolic: number): string {
  if (!isNum(systolic) || !isNum(diastolic) || systolic <= 0 || diastolic <= 0 || systolic > 300 || diastolic > 200) return 'Invalid reading';
  if (systolic < 90 || diastolic < 60) return 'Low';
  if (systolic >= 180 || diastolic >= 120) return 'Hypertensive Crisis';
  if (systolic >= 140 || diastolic >= 90) return 'High Stage 2';
  if (systolic >= 130 || diastolic >= 80) return 'High Stage 1';
  if (systolic >= 120) return 'Elevated';
  return 'Normal';
}

export function getSpO2Status(spo2: number): { status: string; color: string } {
  if (!isNum(spo2) || spo2 <= 0) return { status: 'Invalid', color: '#94a3b8' };
  if (spo2 >= 95) return { status: 'Normal', color: '#22c55e' };
  if (spo2 >= 90) return { status: 'Low', color: '#f59e0b' };
  return { status: 'Critical', color: '#ef4444' };
}

export function getGlucoseStatus(glucose: number, type: 'Fasting' | 'Post-meal'): { status: string; color: string } {
  if (!isNum(glucose) || glucose <= 0) return { status: 'Invalid', color: '#94a3b8' };
  if (type === 'Fasting') {
    if (glucose < 70) return { status: 'Low', color: '#f59e0b' };
    if (glucose <= 100) return { status: 'Normal', color: '#22c55e' };
    if (glucose <= 125) return { status: 'Pre-diabetic', color: '#f97316' };
    return { status: 'High', color: '#ef4444' };
  }
  if (glucose < 70) return { status: 'Low', color: '#f59e0b' };
  if (glucose <= 140) return { status: 'Normal', color: '#22c55e' };
  if (glucose <= 199) return { status: 'Pre-diabetic', color: '#f97316' };
  return { status: 'High', color: '#ef4444' };
}

export function getRespiratoryRateStatus(rate: number): { status: string; color: string } {
  if (!isNum(rate) || rate <= 0) return { status: 'Invalid', color: '#94a3b8' };
  if (rate >= 12 && rate <= 20) return { status: 'Normal', color: '#22c55e' };
  if (rate < 12) return { status: 'Low', color: '#f59e0b' };
  return { status: 'High', color: '#ef4444' };
}

export function getVO2MaxLevel(vo2max: number, gender: 'Male' | 'Female' | 'Other'): string {
  if (!isNum(vo2max) || vo2max <= 0) return 'Unknown';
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

export function calculateWeightProgress(currentKg: number, startKg: number, targetKg: number): number {
  if (!validWeightKg(currentKg) || !validWeightKg(startKg) || !validWeightKg(targetKg)) return 0;
  if (startKg === targetKg) return currentKg === targetKg ? 100 : 0;
  const totalChange = Math.abs(startKg - targetKg);
  const currentChange = Math.abs(startKg - currentKg);
  const progress = (currentChange / totalChange) * 100;
  if (targetKg < startKg && currentKg <= startKg) return Math.min(100, Math.max(0, progress));
  if (targetKg > startKg && currentKg >= startKg) return Math.min(100, Math.max(0, progress));
  return 0;
}

export function kgToLbs(kg: number): number { return isNum(kg) ? kg * 2.20462 : 0; }
export function lbsToKg(lbs: number): number { return isNum(lbs) ? lbs / 2.20462 : 0; }

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  if (!validHeightCm(cm)) return { feet: 0, inches: 0 };
  const totalInches = cm / 2.54;
  let feet = Math.floor(totalInches / 12);
  let inches = Math.round(totalInches % 12);
  if (inches === 12) { feet += 1; inches = 0; }
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  if (!isNum(feet) || !isNum(inches)) return 0;
  return (feet * 12 + inches) * 2.54;
}

export function adjustCalorieGoalForGoal(tdee: number, goal: string): number {
  if (!isNum(tdee) || tdee <= 0) return 0;
  let goalCal: number;
  switch (goal) {
    case 'Lose Weight': goalCal = tdee - 500; break;
    case 'Gain Muscle': goalCal = tdee + 300; break;
    case 'Maintain': goalCal = tdee; break;
    case 'Improve Fitness': goalCal = tdee; break;
    case 'Manage Health': goalCal = tdee - 200; break;
    default: goalCal = tdee;
  }
  return Math.round(Math.max(1200, goalCal));
}

export function calculateDynamicWaterGoal(weightKg: number, exerciseMinutes: number, isHotDay: boolean = false): number {
  const base = calculateWaterGoal(weightKg, exerciseMinutes);
  if (base === 0) return 0;
  return Math.min(6500, base + (isHotDay ? 300 : 0));
}

export function stepsToCalories(steps: number, weightKg: number): number {
  if (!isNum(steps) || steps < 0 || !validWeightKg(weightKg)) return 0;
  return Math.round(steps * 0.04 * (weightKg / 70));
}

export function stepsToDistance(steps: number, heightCm: number): number {
  if (!isNum(steps) || steps < 0 || !validHeightCm(heightCm)) return 0;
  const strideM = (heightCm / 100) * 0.415;
  return Math.round(steps * strideM * 10) / 10;
}
