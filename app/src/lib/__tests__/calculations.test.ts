import { describe, expect, test } from 'bun:test';
import {
  calculateBMI, getBMICategory, calculateBMR, calculateTDEE, calculateBodyFatMale,
  calculateBodyFatFemale, getBPCategory, getHeartRateZone, estimateMaxHR,
  calculateCaloriesFromMET, calculateCaloriesFromHR, calculateWaterGoal,
  calculateSleepQuality, calculateWeightProjection, stepsToCalories, stepsToDistance,
} from '../health-calculations';
import { servingGrams, parseServingGrams, pieceGramsFor, cupGramsFor } from '../serving-weights';
import { localDateStr, addDaysStr } from '../date';

describe('BMI', () => {
  test('normal adult', () => {
    expect(calculateBMI(70, 175)).toBe(22.9);
    expect(getBMICategory(22.9)).toBe('Normal');
  });
  test('rejects invalid inputs', () => {
    expect(calculateBMI(70, 0)).toBe(0);
    expect(calculateBMI(-5, 175)).toBe(0);
    expect(calculateBMI(70, 400)).toBe(0);
    expect(getBMICategory(0)).toBe('Enter height and weight');
  });
  test('categories', () => {
    expect(getBMICategory(17)).toBe('Underweight');
    expect(getBMICategory(27)).toBe('Overweight');
    expect(getBMICategory(31)).toBe('Obese Class 1');
  });
});

describe('BMR / TDEE', () => {
  test('Mifflin-St Jeor male', () => { expect(calculateBMR(70, 175, 30, 'Male')).toBe(1649); });
  test('Mifflin-St Jeor female', () => { expect(calculateBMR(60, 165, 30, 'Female')).toBe(1320); });
  test('rejects missing data', () => {
    expect(calculateBMR(0, 175, 30, 'Male')).toBe(0);
    expect(calculateTDEE(0, 'Moderate')).toBe(0);
  });
  test('TDEE multiplier', () => { expect(calculateTDEE(1600, 'Moderate')).toBe(2480); });
});

describe('body fat', () => {
  test('US Navy male', () => {
    const bf = calculateBodyFatMale(90, 40, 175);
    expect(bf).toBeGreaterThan(15);
    expect(bf).toBeLessThan(30);
  });
  test('invalid circumference gives 0', () => {
    expect(calculateBodyFatMale(38, 40, 175)).toBe(0);
    expect(calculateBodyFatFemale(0, 0, 0, 0)).toBe(0);
  });
});

describe('blood pressure', () => {
  test('ACC/AHA categories', () => {
    expect(getBPCategory(115, 75)).toBe('Normal');
    expect(getBPCategory(125, 75)).toBe('Elevated');
    expect(getBPCategory(135, 85)).toBe('High Stage 1');
    expect(getBPCategory(145, 95)).toBe('High Stage 2');
    expect(getBPCategory(185, 100)).toBe('Hypertensive Crisis');
    expect(getBPCategory(85, 55)).toBe('Low');
    expect(getBPCategory(0, 0)).toBe('Invalid reading');
  });
});

describe('heart rate', () => {
  test('max HR and zones', () => {
    expect(estimateMaxHR(30)).toBe(190);
    expect(getHeartRateZone(100, 190)).toBe('Very Light');
    expect(getHeartRateZone(130, 190)).toBe('Fat Burn');
    expect(getHeartRateZone(150, 190)).toBe('Cardio');
    expect(getHeartRateZone(160, 190)).toBe('Hard');
    expect(getHeartRateZone(180, 190)).toBe('Peak');
    expect(getHeartRateZone(0, 190)).toBe('Unknown');
  });
});

describe('calories', () => {
  test('MET formula', () => {
    expect(calculateCaloriesFromMET(5, 70, 60)).toBe(350);
    expect(calculateCaloriesFromMET(0, 70, 60)).toBe(0);
    expect(calculateCaloriesFromMET(5, 0, 60)).toBe(0);
  });
  test('HR formula never negative', () => {
    expect(calculateCaloriesFromHR(60, 70, 30, 'Male', 30)).toBeGreaterThanOrEqual(0);
    expect(calculateCaloriesFromHR(0, 70, 30, 'Male', 30)).toBe(0);
  });
});

describe('water, sleep, projection', () => {
  test('water goal', () => {
    expect(calculateWaterGoal(70)).toBe(2310);
    expect(calculateWaterGoal(70, 60)).toBe(3310);
    expect(calculateWaterGoal(0)).toBe(0);
  });
  test('sleep quality bounds', () => {
    const q = calculateSleepQuality(8, 1.6, 2, 0.1);
    expect(q).toBeGreaterThanOrEqual(0);
    expect(q).toBeLessThanOrEqual(100);
    expect(calculateSleepQuality(30, 2, 2, 0)).toBe(0);
  });
  test('weight projection', () => {
    expect(calculateWeightProjection(80, -500, 7)).toBe(79.5);
    expect(calculateWeightProjection(80, -500, -7)).toBe(80);
  });
  test('steps', () => {
    expect(stepsToCalories(10000, 70)).toBe(400);
    expect(stepsToDistance(10000, 175)).toBeGreaterThan(0);
    expect(stepsToCalories(-1, 70)).toBe(0);
  });
});

describe('serving weights', () => {
  test('food-specific piece weights, not a fixed 150 g', () => {
    expect(pieceGramsFor({ name: 'Idli' })).toBe(40);
    expect(pieceGramsFor({ name: 'Chapati' })).toBe(40);
    expect(pieceGramsFor({ name: 'Egg (whole)' })).toBe(50);
    expect(pieceGramsFor({ name: 'Dosa' })).toBe(80);
    expect(servingGrams(2, 'pieces', { name: 'Idli' })).toBe(80);
  });
  test('piece override for custom sizes', () => {
    expect(servingGrams(1, 'pieces', { name: 'Chapati' }, 55)).toBe(55);
  });
  test('cup weights differ by food', () => {
    expect(cupGramsFor({ name: 'Rice (cooked)' })).toBe(160);
    expect(cupGramsFor({ name: 'Milk' })).toBe(245);
    expect(cupGramsFor({ name: 'Water' })).toBe(240);
  });
  test('ml uses density', () => {
    expect(servingGrams(100, 'ml', { name: 'Oil' })).toBeCloseTo(92, 0);
    expect(servingGrams(100, 'ml', { name: 'Water' })).toBe(100);
  });
  test('barcode serving text', () => {
    expect(parseServingGrams('30 g')).toEqual({ grams: 30, unit: 'g', label: '30 g' });
    expect(parseServingGrams('1 bar (40 g)')).toEqual({ grams: 40, unit: 'g', label: '1 bar (40 g)' });
    expect(parseServingGrams('250 ml')).toEqual({ grams: 250, unit: 'ml', label: '250 ml' });
    expect(parseServingGrams('1')).toBeNull();
    expect(parseServingGrams('')).toBeNull();
  });
});

describe('local dates', () => {
  test('formats local day, not UTC', () => {
    const d = new Date(2026, 11, 17, 0, 30);
    expect(localDateStr(d)).toBe('2026-12-17');
  });
  test('add days across month and year', () => {
    expect(addDaysStr('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysStr('2026-03-01', -1)).toBe('2026-02-28');
  });
});
