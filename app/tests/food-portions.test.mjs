// Unit tests for food-portions.ts (run with Node >= 22)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  smartGrams, pieceGrams, cupGrams, tbspGrams, needsPortionLookup,
} from '../src/lib/food-portions.ts';

test('piece weights are food-specific, not flat 150 g', () => {
  const idli = { name: 'Idli' };
  const egg = { name: 'Boiled Egg' };
  const chapati = { name: 'Chapati' };
  assert.equal(pieceGrams(idli), 40);
  assert.equal(pieceGrams(egg), 50);
  assert.equal(pieceGrams(chapati), 45);
  // 2 idlis = 80 g (old code said 300 g!)
  assert.equal(smartGrams(idli, 2, 'pieces').grams, 80);
  // 1 boiled egg = 50 g (old code said 150 g!)
  assert.equal(smartGrams(egg, 1, 'pieces').grams, 50);
  // keyword containment: "Masala Dosa" matches dosa table
  assert.equal(pieceGrams({ name: 'Masala Dosa' }), 150);
});

test('unknown piece foods fall back to 150 g and say so', () => {
  const r = smartGrams({ name: 'Totally Unknown Dish' }, 2, 'pieces');
  assert.equal(r.grams, 300);
  assert.equal(r.source, 'fallback');
});

test('cups: liquids use volume, dry goods use food-specific weight', () => {
  // Milk is per-100ml -> 1 cup = 244 g (table value)
  assert.equal(cupGrams({ name: 'Full Cream Milk', isPer100ml: true }), 244);
  assert.equal(cupGrams({ name: 'Coconut Water', isPer100ml: true }), 240); // unknown liquid -> volume
  // Cooked rice cup = 158 g (old code said 240 g)
  assert.equal(cupGrams({ name: 'Cooked Rice' }), 158);
  // Atta/flour cup = 120 g
  assert.equal(cupGrams({ name: 'Whole Wheat Atta' }), 120);
  // Unknown dry food -> conservative 150 g fallback
  assert.equal(cupGrams({ name: 'Mystery Casserole' }), 150);
});

test('tbsp is per-food', () => {
  assert.equal(tbspGrams({ name: 'Olive Oil' }), 13.5);
  assert.equal(tbspGrams({ name: 'Honey' }), 21);
  assert.equal(tbspGrams({ name: 'Random Sauce' }), 16); // sauce-specific
  assert.equal(tbspGrams({ name: 'Mystery Dip' }), 15); // true fallback
});

test('grams and ml pass through unchanged', () => {
  assert.equal(smartGrams({ name: 'Rice' }, 250, 'g').grams, 250);
  assert.equal(smartGrams({ name: 'Water' }, 300, 'ml').grams, 300);
  assert.equal(smartGrams({ name: 'Rice' }, 250, 'g').source, 'grams');
});

test('invalid quantity yields 0 grams', () => {
  assert.equal(smartGrams({ name: 'Idli' }, 0, 'pieces').grams, 0);
  assert.equal(smartGrams({ name: 'Idli' }, -2, 'pieces').grams, 0);
  assert.equal(smartGrams({ name: 'Idli' }, NaN, 'pieces').grams, 0);
});

test('needsPortionLookup', () => {
  assert.equal(needsPortionLookup('pieces'), true);
  assert.equal(needsPortionLookup('cups'), true);
  assert.equal(needsPortionLookup('tbsp'), true);
  assert.equal(needsPortionLookup('g'), false);
  assert.equal(needsPortionLookup('ml'), false);
});

test('calorie math end-to-end: 2 idlis vs 1 egg', () => {
  // Idli ≈ 130 kcal/100g → 80 g ≈ 104 kcal (old bug: 300 g ≈ 390 kcal)
  const idliKcal = Math.round(130 * (smartGrams({ name: 'Idli' }, 2, 'pieces').grams / 100));
  assert.ok(idliKcal >= 95 && idliKcal <= 115, `idli kcal ${idliKcal}`);
  // Egg ≈ 155 kcal/100g → 50 g ≈ 78 kcal
  const eggKcal = Math.round(155 * (smartGrams({ name: 'Boiled Egg' }, 1, 'pieces').grams / 100));
  assert.ok(eggKcal >= 70 && eggKcal <= 85, `egg kcal ${eggKcal}`);
});
