// BMR - Mifflin-St Jeor Equation
export function calculateBMR(weightKg: number, heightCm: number, age: number, gender: 'Male' | 'Female' | 'Other'): number {
  if (gender === 'Female') {
    return (10 * weightKg) + (6.25 * heightCm) - (5 * age) - 161;
  }
  // Male and Other use Male formula
  return (10 * weightKg) + (6.25 * heightCm) - (5 * age) + 5;
}

// TDEE based on activity level
export function calculateTDEE(bmr: number, activityLevel: 'Sedentary' | 'Lightly Active' | 'Moderate' | 'Very Active' | 'Athlete'): number {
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
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

// BMI Category
export function getBMICategory(bmi: number): string {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  if (bmi < 35) return 'Obese Class 1';
  if (bmi < 40) return 'Obese Class 2';
  return 'Obese Class 3';
}

// BMI Color (for UI)
export function getBMIColor(bmi: number): string {
  if (bmi < 18.5) return '#f59e0b'; // amber
  if (bmi < 25) return '#22c55e'; // green
  if (bmi < 30) return '#f97316'; // orange
  return '#ef4444'; // red
}

// Ideal weight range
export function getIdealWeightRange(heightCm: number): { min: number; max: number } {
  const heightM = heightCm / 100;
  return {
    min: Math.round(18.5 * heightM * heightM * 10) / 10,
    max: Math.round(24.9 * heightM * heightM * 10) / 10,
  };
}

// Body Fat % - US Navy Formula
export function calculateBodyFatMale(waistCm: number, neckCm: number, heightCm: number): number {
  return 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
}

export function calculateBodyFatFemale(waistCm: number, hipCm: number, neckCm: number, heightCm: number): number {
  return 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.22100 * Math.log10(heightCm)) - 450;
}

// Calories burned from activity using MET formula
export function calculateCaloriesFromMET(met: number, weightKg: number, durationMinutes: number): number {
  return met * weightKg * (durationMinutes / 60);
}

// Heart rate based calorie burn
export function calculateCaloriesFromHR(hr: number, weightKg: number, age: number, gender: 'Male' | 'Female' | 'Other', durationMinutes: number): number {
  let calPerMin: number;
  if (gender === 'Female') {
    calPerMin = (-20.4022 + 0.4472 * hr - 0.1263 * weightKg + 0.0741 * age) / 4.184;
  } else {
    calPerMin = (-55.0969 + 0.6309 * hr + 0.1988 * weightKg + 0.2017 * age) / 4.184;
  }
  return calPerMin * durationMinutes;
}

// Net calories
export function calculateNetCalories(caloriesEaten: number, activeCaloriesBurned: number, bmrCalories: number): number {
  return caloriesEaten - activeCaloriesBurned - bmrCalories;
}

// Net calorie status
export function getNetCalorieStatus(netCalories: number): { label: string; color: string; emoji: string } {
  if (netCalories < -200) {
    return { label: "Great! You're in a calorie deficit", color: '#22c55e', emoji: '🟢' };
  } else if (netCalories <= 200) {
    return { label: "You're at maintenance", color: '#f59e0b', emoji: '🟡' };
  } else {
    return { label: "You've exceeded your calorie goal", color: '#ef4444', emoji: '🔴' };
  }
}

// Weight projection (1 kg fat = 7700 kcal)
export function calculateWeightProjection(currentWeightKg: number, dailyNetCalories: number, days: number): number {
  const dailyChange = dailyNetCalories / 7700;
  return currentWeightKg + (dailyChange * days);
}

// Weekly weight projection
export function calculateWeeklyProjection(currentWeightKg: number, avgWeeklyNetCalories: number): number {
  return currentWeightKg + (avgWeeklyNetCalories / 7700);
}

// Water goal calculation
export function calculateWaterGoal(weightKg: number, exerciseMinutes: number = 0): number {
  let waterMl = weightKg * 33;
  // Add 500ml per 30 mins exercise
  if (exerciseMinutes > 0) {
    waterMl += Math.ceil(exerciseMinutes / 30) * 500;
  }
  return Math.round(waterMl);
}

// Sleep quality score (0-100)
export function calculateSleepQuality(totalHours: number, deepHours: number, remHours: number, awakeHours: number): number {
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
  const deepPercent = totalHours > 0 ? (deepHours / totalHours) * 100 : 0;
  if (deepPercent >= 15 && deepPercent <= 25) {
    score += 30;
  } else if (deepPercent >= 10) {
    score += 20;
  } else {
    score += 10;
  }
  
  // REM % (0-20 points) - ideal is 20-25% of total
  const remPercent = totalHours > 0 ? (remHours / totalHours) * 100 : 0;
  if (remPercent >= 20 && remPercent <= 30) {
    score += 20;
  } else if (remPercent >= 15) {
    score += 12;
  } else {
    score += 5;
  }
  
  // Awake time (0-10 points) - less is better
  if (awakeHours <= 0.25) {
    score += 10;
  } else if (awakeHours <= 0.5) {
    score += 7;
  } else if (awakeHours <= 1) {
    score += 4;
  } else {
    score += 0;
  }
  
  return Math.min(100, Math.max(0, score));
}

// Heart rate zones
export function getHeartRateZone(hr: number, maxHR: number): string {
  const percent = (hr / maxHR) * 100;
  if (percent < 50) return 'Rest';
  if (percent < 60) return 'Fat Burn';
  if (percent < 80) return 'Cardio';
  return 'Peak';
}

// Max heart rate estimation
export function estimateMaxHR(age: number): number {
  return 220 - age;
}

// Blood pressure category
export function getBPCategory(systolic: number, diastolic: number): string {
  if (systolic < 120 && diastolic < 80) return 'Normal';
  if (systolic >= 120 && systolic < 130 && diastolic < 80) return 'Elevated';
  if (systolic >= 130 && systolic < 140 || diastolic >= 80 && diastolic < 90) return 'High Stage 1';
  return 'High Stage 2';
}

// SpO2 status
export function getSpO2Status(spo2: number): { status: string; color: string } {
  if (spo2 >= 95) return { status: 'Normal', color: '#22c55e' };
  if (spo2 >= 90) return { status: 'Low', color: '#f59e0b' };
  return { status: 'Critical', color: '#ef4444' };
}

// Blood glucose status
export function getGlucoseStatus(glucose: number, type: 'Fasting' | 'Post-meal'): { status: string; color: string } {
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
  if (rate >= 12 && rate <= 20) return { status: 'Normal', color: '#22c55e' };
  if (rate < 12) return { status: 'Low', color: '#f59e0b' };
  return { status: 'High', color: '#ef4444' };
}

// VO2 Max fitness level
export function getVO2MaxLevel(vo2max: number, gender: 'Male' | 'Female' | 'Other'): string {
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

// Calculate progress toward target weight (%)
export function calculateWeightProgress(currentKg: number, startKg: number, targetKg: number): number {
  if (startKg === targetKg) return 100;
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
  const totalInches = cm / 2.54;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * 2.54;
}

// Calorie goal adjustment based on goal
export function adjustCalorieGoalForGoal(tdee: number, goal: string): number {
  switch (goal) {
    case 'Lose Weight': return tdee - 500; // ~0.5kg/week deficit
    case 'Gain Muscle': return tdee + 300; // slight surplus
    case 'Maintain': return tdee;
    case 'Improve Fitness': return tdee; // eat at maintenance, exercise more
    case 'Manage Health': return tdee - 200; // slight deficit for health
    default: return tdee;
  }
}

// Water goal with exercise adjustment
export function calculateDynamicWaterGoal(weightKg: number, exerciseMinutes: number, isHotDay: boolean = false): number {
  let base = weightKg * 33;
  if (exerciseMinutes > 0) {
    base += Math.ceil(exerciseMinutes / 30) * 500;
  }
  if (isHotDay) {
    base += 300;
  }
  return Math.round(base);
}

// Steps to calories (approximate: 1 step ≈ 0.04 cal for 70kg person, scaled)
export function stepsToCalories(steps: number, weightKg: number): number {
  return Math.round(steps * 0.04 * (weightKg / 70));
}

// Steps to distance (approximate: 1 step ≈ 0.762m for average stride)
export function stepsToDistance(steps: number, heightCm: number): number {
  // Stride length is approximately 0.415 * height for women, 0.415 * height for men
  const strideM = (heightCm / 100) * 0.415;
  return steps * strideM;
}
