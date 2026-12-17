// Food-specific serving weights.
// A "piece" is not always 150 g and a "cup" is not always 240 g.
// Values are typical edible weights for common Indian and everyday foods.
// They are estimates; the user can change the gram weight in the add-food sheet.

import type { FoodItem } from './types';

export interface ServingInfo {
  pieceGrams?: number;
  cupGrams?: number;
  tbspGrams?: number;
  density?: number;
  pieceLabel?: string;
}

const NAME_RULES: Array<{ match: string[]; info: ServingInfo }> = [
  { match: ['idli'], info: { pieceGrams: 40, pieceLabel: 'idli' } },
  { match: ['dosa'], info: { pieceGrams: 80, pieceLabel: 'dosa' } },
  { match: ['uttapam'], info: { pieceGrams: 90, pieceLabel: 'uttapam' } },
  { match: ['chapati', 'roti'], info: { pieceGrams: 40, pieceLabel: 'roti' } },
  { match: ['paratha'], info: { pieceGrams: 60, pieceLabel: 'paratha' } },
  { match: ['puri'], info: { pieceGrams: 30, pieceLabel: 'puri' } },
  { match: ['bhatura'], info: { pieceGrams: 65, pieceLabel: 'bhatura' } },
  { match: ['naan'], info: { pieceGrams: 90, pieceLabel: 'naan' } },
  { match: ['bread roll'], info: { pieceGrams: 45, pieceLabel: 'bread roll' } },
  { match: ['bread'], info: { pieceGrams: 28, pieceLabel: 'slice' } },
  { match: ['egg white'], info: { pieceGrams: 33, pieceLabel: 'egg white' } },
  { match: ['egg yolk'], info: { pieceGrams: 17, pieceLabel: 'yolk' } },
  { match: ['egg'], info: { pieceGrams: 50, pieceLabel: 'egg' } },
  { match: ['banana'], info: { pieceGrams: 118, pieceLabel: 'medium banana' } },
  { match: ['apple'], info: { pieceGrams: 182, pieceLabel: 'medium apple' } },
  { match: ['orange'], info: { pieceGrams: 140, pieceLabel: 'medium orange' } },
  { match: ['mango'], info: { pieceGrams: 200, pieceLabel: 'medium mango' } },
  { match: ['paneer'], info: { pieceGrams: 20, pieceLabel: 'cube', density: 1.0 } },
  { match: ['samosa'], info: { pieceGrams: 60, pieceLabel: 'samosa' } },
  { match: ['vada'], info: { pieceGrams: 45, pieceLabel: 'vada' } },
  { match: ['pakora', 'bhaji'], info: { pieceGrams: 25, pieceLabel: 'piece' } },
  { match: ['laddu', 'ladoo'], info: { pieceGrams: 40, pieceLabel: 'laddu' } },
  { match: ['gulab jamun'], info: { pieceGrams: 40, pieceLabel: 'piece' } },
  { match: ['biscuit', 'cookie'], info: { pieceGrams: 12, pieceLabel: 'biscuit' } },
  { match: ['almond'], info: { pieceGrams: 1.2, pieceLabel: 'almond' } },
  { match: ['peanut'], info: { pieceGrams: 0.8, pieceLabel: 'peanut' } },
  { match: ['chicken breast'], info: { pieceGrams: 150, pieceLabel: 'breast' } },
  { match: ['chicken'], info: { pieceGrams: 100, pieceLabel: 'piece' } },
  { match: ['fish'], info: { pieceGrams: 100, pieceLabel: 'piece' } },
  { match: ['rice (cooked)', 'brown rice', 'khichdi', 'pulao', 'biryani'], info: { cupGrams: 160 } },
  { match: ['dal', 'rajma', 'chole', 'sambar', 'curry'], info: { cupGrams: 240 } },
  { match: ['oats', 'poha', 'upma', 'daliya'], info: { cupGrams: 120 } },
  { match: ['vegetable', 'spinach', 'cabbage', 'broccoli', 'peas'], info: { cupGrams: 150 } },
  { match: ['milk'], info: { density: 1.03, cupGrams: 245 } },
  { match: ['oil', 'ghee'], info: { density: 0.92, tbspGrams: 13.6 } },
  { match: ['honey'], info: { density: 1.42, tbspGrams: 21 } },
  { match: ['water', 'juice', 'tea', 'coffee', 'shake', 'drink'], info: { density: 1.0, cupGrams: 240 } },
];

const DEFAULT_INFO: ServingInfo = { pieceGrams: 100, cupGrams: 240, tbspGrams: 15, density: 1.0 };

export function getServingInfo(food: Pick<FoodItem, 'name'> & Partial<FoodItem>): ServingInfo {
  if (food.pieceGrams || food.cupGrams || food.tbspGrams || food.density) {
    return { pieceGrams: food.pieceGrams, cupGrams: food.cupGrams, tbspGrams: food.tbspGrams, density: food.density, pieceLabel: food.pieceLabel };
  }
  const lower = (food.name || '').toLowerCase();
  for (const rule of NAME_RULES) {
    if (rule.match.some((m) => lower.includes(m))) return rule.info;
  }
  return DEFAULT_INFO;
}

export function pieceGramsFor(food: Pick<FoodItem, 'name'> & Partial<FoodItem>, override?: number): number {
  if (override && override > 0) return override;
  const info = getServingInfo(food);
  return info.pieceGrams && info.pieceGrams > 0 ? info.pieceGrams : 100;
}

export function cupGramsFor(food: Pick<FoodItem, 'name'> & Partial<FoodItem>): number {
  const info = getServingInfo(food);
  return info.cupGrams && info.cupGrams > 0 ? info.cupGrams : 240;
}

export function tbspGramsFor(food: Pick<FoodItem, 'name'> & Partial<FoodItem>): number {
  const info = getServingInfo(food);
  return info.tbspGrams && info.tbspGrams > 0 ? info.tbspGrams : 15;
}

export function mlToGrams(ml: number, food: Pick<FoodItem, 'name'> & Partial<FoodItem>): number {
  const info = getServingInfo(food);
  return ml * (info.density && info.density > 0 ? info.density : 1.0);
}

export type ServingUnit = 'g' | 'ml' | 'pieces' | 'cups' | 'tbsp';

/** Convert a quantity + unit into grams for a specific food. */
export function servingGrams(quantity: number, unit: ServingUnit, food: Pick<FoodItem, 'name'> & Partial<FoodItem>, pieceGramsOverride?: number): number {
  const q = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  switch (unit) {
    case 'g': return q;
    case 'ml': return mlToGrams(q, food);
    case 'pieces': return q * pieceGramsFor(food, pieceGramsOverride);
    case 'cups': return q * cupGramsFor(food);
    case 'tbsp': return q * tbspGramsFor(food);
    default: return q;
  }
}

/** Parse a barcode serving text like "30 g", "1 bar (40 g)", "250 ml". */
export function parseServingGrams(servingText: string | undefined | null): { grams: number; unit: 'g' | 'ml'; label: string } | null {
  if (!servingText) return null;
  const text = String(servingText).trim();
  const gramMatch = text.match(/([\d.]+)\s*(g|gram|grams|ml|millilitre|milliliter)\b/i);
  if (gramMatch) {
    const value = parseFloat(gramMatch[1]);
    if (Number.isFinite(value) && value > 0 && value <= 5000) {
      const unit = /ml|millilit/i.test(gramMatch[2]) ? 'ml' : 'g';
      return { grams: Math.round(value), unit, label: text };
    }
  }
  return null;
}
