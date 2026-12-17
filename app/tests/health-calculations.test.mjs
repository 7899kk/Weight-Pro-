// Unit tests for health-calculations.ts (run with Node >= 22:
// node --experimental-strip-types --test tests/)
// Impossible inputs are rejected: functions return 0 or an invalid status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBMR, calculateTDEE, calculateBMI, getBMICategory,
  calculateBodyFatMale, calculateBodyFatFemale,
  calculateCaloriesFromMET, calculateCaloriesFromHR,
  calculateWaterGoal, getHeartRateZone, estimateMaxHR,
  getBPCategory, getGlucoseStatus, getSpO2Status,
  cmToFeetInches, adjustCalorieGoalForGoal,
  calculateWeightProgress, stepsToDistance, stepsToCalories,
} from '../src/lib/health-calculations.ts';

test('BMR (Mifflin-St Jeor) known values', () => {
  // Male 70kg, 175cm, 30y -> 10*70 + 6.25*175 - 150 + 5 = 1648.75
  assert.equal(Math.round(calculateBMR(70, 175, 30, 'Male')), 1649);
  // Female 60kg, 160cm, 28y -> 600 + 1000 - 140 - 161 = 1299
  assert.equal(Math.round(calculateBMR(60, 160, 28, 'Female')), 1299);
});

test('BMR rejects invalid input', () => {
  assert.equal(calculateBMR(0, 175, 30, 'Male'), 0);
  assert.equal(calculateBMR(70, 0, 30, 'Male'), 0);
  assert.equal(calculateBMR(70, 175, 300, 'Male'), 0);
  assert.equal(calculateBMR(-5, 175, 30, 'Female'), 0);
});

test('TDEE multipliers and guards', () => {
  assert.equal(Math.round(calculateTDEE(1000, 'Sedentary')), 1200);
  assert.equal(Math.round(calculateTDEE(1000, 'Athlete')), 1900);
  assert.equal(calculateTDEE(0, 'Moderate'), 0);
  assert.equal(calculateTDEE(NaN, 'Moderate'), 0);
});

test('BMI and categories', () => {
  assert.equal(Math.round(calculateBMI(70, 175) * 10) / 10, 22.9);
  assert.equal(getBMICategory(22.9), 'Normal');
  assert.equal(getBMICategory(17), 'Underweight');
  assert.equal(getBMICategory(31), 'Obese Class 1');
  assert.equal(getBMICategory(NaN), 'Enter height and weight');
  assert.equal(calculateBMI(70, 0), 0);
});

test('body fat guards against log10 of non-positive (returns 0, not -450%/NaN)', () => {
  // waist == neck used to produce log10(0) -> NaN / -450
  assert.equal(calculateBodyFatMale(80, 80, 175), 0);
  assert.equal(calculateBodyFatMale(70, 80, 175), 0); // waist < neck
  assert.equal(calculateBodyFatMale(0, 35, 175), 0);
  assert.equal(calculateBodyFatFemale(0, 95, 32, 165), 0);
  // Valid male: waist 90, neck 38, height 178 -> ~20-22% typical
  const bf = calculateBodyFatMale(90, 38, 178);
  assert.ok(Number.isFinite(bf) && bf > 10 && bf < 30, `got ${bf}`);
  // Valid female: waist 80, hip 100, neck 32, height 165 -> ~28-33%
  const bfF = calculateBodyFatFemale(80, 100, 32, 165);
  assert.ok(Number.isFinite(bfF) && bfF > 20 && bfF < 40, `got ${bfF}`);
});

test('MET calories are estimates and guard input', () => {
  // 5 MET * 70kg * 30min = 175 kcal
  assert.equal(Math.round(calculateCaloriesFromMET(5, 70, 30)), 175);
  assert.equal(calculateCaloriesFromMET(5, 0, 30), 0);
  assert.equal(calculateCaloriesFromMET(5, 70, 0), 0);
  assert.equal(calculateCaloriesFromMET(-1, 70, 30), 0);
});

test('HR calories never negative, guards input', () => {
  assert.equal(calculateCaloriesFromHR(0, 70, 30, 'Male', 30), 0);
  assert.ok(calculateCaloriesFromHR(60, 70, 30, 'Male', 30) >= 0);
});

test('water goal 33ml/kg + exercise bonus', () => {
  assert.equal(calculateWaterGoal(70), 2310); // 70*33
  assert.equal(calculateWaterGoal(70, 30), 2810); // +500
  assert.equal(calculateWaterGoal(0), 0); // invalid weight -> no goal
});

test('HR zones guard maxHR=0 (old bug: 0 -> Peak)', () => {
  assert.equal(getHeartRateZone(150, 0), 'Unknown');
  assert.equal(getHeartRateZone(60, 190), 'Rest'); // 31%
  assert.equal(getHeartRateZone(105, 190), 'Very Light'); // 55%
  assert.equal(getHeartRateZone(120, 190), 'Fat Burn'); // 63%
  assert.equal(getHeartRateZone(150, 190), 'Cardio'); // 79%
  assert.equal(getHeartRateZone(170, 190), 'Hard'); // 89%
  assert.equal(getHeartRateZone(180, 190), 'Peak'); // 95%
});

test('estimateMaxHR rejects out-of-range age', () => {
  assert.equal(estimateMaxHR(30), 190);
  assert.equal(estimateMaxHR(5), 215);
  assert.equal(estimateMaxHR(150), 0); // invalid age -> 0
});

test('BP category matches ACC/AHA 2017', () => {
  assert.equal(getBPCategory(118, 76), 'Normal');
  assert.equal(getBPCategory(124, 78), 'Elevated');
  assert.equal(getBPCategory(134, 78), 'High Stage 1');
  assert.equal(getBPCategory(124, 85), 'High Stage 1');
  assert.equal(getBPCategory(145, 95), 'High Stage 2');
  assert.equal(getBPCategory(0, 80), 'Invalid reading');
});

test('glucose and SpO2 status guard invalid input', () => {
  assert.equal(getGlucoseStatus(95, 'Fasting').status, 'Normal');
  assert.equal(getGlucoseStatus(110, 'Fasting').status, 'Pre-diabetic');
  assert.equal(getGlucoseStatus(130, 'Post-meal').status, 'Normal');
  assert.equal(getGlucoseStatus(0, 'Fasting').status, 'Invalid');
  assert.equal(getSpO2Status(0).status, 'Invalid');
  assert.equal(getSpO2Status(97).status, 'Normal');
});

test('cmToFeetInches carries the inch (old bug: 6 feet 12 inches)', () => {
  assert.deepEqual(cmToFeetInches(183), { feet: 6, inches: 0 });
  assert.deepEqual(cmToFeetInches(180), { feet: 5, inches: 11 });
  assert.deepEqual(cmToFeetInches(0), { feet: 0, inches: 0 });
});

test('calorie goal never below 1200 kcal floor', () => {
  // TDEE 1400 with Lose Weight -> 900 raw, floored to 1200
  assert.equal(adjustCalorieGoalForGoal(1400, 'Lose Weight'), 1200);
  assert.equal(adjustCalorieGoalForGoal(2000, 'Lose Weight'), 1500);
  assert.equal(adjustCalorieGoalForGoal(2000, 'Maintain'), 2000);
  assert.equal(adjustCalorieGoalForGoal(0, 'Maintain'), 0); // invalid TDEE
});

test('weight progress direction aware', () => {
  // 80 -> target 70, currently 75 => 50%
  assert.equal(calculateWeightProgress(75, 80, 70), 50);
  // Moving the wrong way -> 0
  assert.equal(calculateWeightProgress(85, 80, 70), 0);
  // Gaining toward a gain goal
  assert.equal(calculateWeightProgress(75, 70, 80), 50);
});

test('step conversions guard input', () => {
  assert.equal(stepsToCalories(0, 70), 0);
  assert.equal(stepsToDistance(0, 170), 0);
  // 1000 steps at 170cm: stride 0.7055 m -> ~705 m
  assert.ok(Math.abs(stepsToDistance(1000, 170) - 705.5) < 1);
});
