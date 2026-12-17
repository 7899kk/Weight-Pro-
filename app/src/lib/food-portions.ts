// =============================================================================
// Food portion weights — food-specific gram conversions.
// =============================================================================
// Fixes the old assumption that "every piece = 150 g" and "every cup = 240 g".
// Weights are typical values for the foods in src/lib/food-database.ts
// (heavily Indian). Matching is by lowercase keyword on the food name, first
// match wins (longest/specific keys listed first in each table).
//
// These are practical kitchen averages, not lab measurements. When a food is
// not found we fall back to conservative defaults and say so via
// `portionSource` so callers can label estimates.
// =============================================================================

/** Piece (unit) weights in grams, matched against the food name. */
const PIECE_GRAMS: Array<[string, number]> = [
  // Indian staples / South Indian
  ['masala dosa', 150], ['plain dosa', 90], ['dosa', 90],
  ['idli', 40], ['medu vada', 40], ['vada', 40],
  ['uttapam', 120], ['appam', 90], ['idiyappam', 80],
  ['chapati', 45], ['phulka', 40], ['roti', 45], ['paratha', 80],
  ['naan', 90], ['poori', 35], ['bhature', 90], ['puri', 35],
  ['pav', 45], ['kulcha', 80], ['dhokla', 50], ['khandvi', 50],
  ['pani puri', 12], ['gol gappa', 12], ['samosa', 60], ['kachori', 40],
  ['mathri', 20], ['papad', 12], ['momos', 25], ['dim sum', 25],
  // Eggs & dairy pieces
  ['egg white', 33], ['boiled egg', 50], ['fried egg', 55], ['omelette', 60],
  ['egg', 50], ['paneer cube', 15], ['cheese cube', 15], ['cheese slice', 20],
  // Fruits (medium, edible portion)
  ['banana', 118], ['apple', 182], ['orange', 131], ['mango', 200],
  ['guava', 100], ['pear', 178], ['peach', 150], ['plum', 66],
  ['kiwi', 69], ['fig', 50], ['date', 24], ['apricot', 35],
  ['lemon', 60], ['strawberry', 12], ['grape', 5], ['raisin', 1],
  ['almond', 1.2], ['cashew', 1.6], ['walnut half', 2], ['pistachio', 0.7],
  // Snacks / sweets / misc
  ['biscuit', 8], ['cookie', 12], ['marie', 6], ['jalebi', 25],
  ['gulab jamun', 40], ['rasgulla', 45], ['laddu', 40], ['ladoo', 40],
  ['barfi', 25], ['kaju katli', 15], ['halwa piece', 50], ['sandesh', 25],
  ['chikki', 20], ['chips', 15], ['cracker', 5], ['waffle', 85],
  ['pancake', 70], ['doughnut', 60], ['muffin', 90], ['cupcake', 70],
  ['brownie', 55], ['sandwich', 120], ['burger', 150], ['patty', 60],
  ['cutlet', 60], ['kebab', 50], ['tikka', 40], ['meatball', 25],
  ['kofta', 30],
  // Breads & grains
  ['bread slice', 30], ['bread', 30], ['toast', 30], ['rusk', 10],
  ['rice cake', 9],
];

/** Cup weights in grams for common dry/cooked foods (1 US cup ≈ 240 ml volume). */
const CUP_GRAMS: Array<[string, number]> = [
  ['cooked rice', 158], ['rice cooked', 158], ['steamed rice', 158],
  ['basmati', 158], ['brown rice', 195], ['quinoa cooked', 185],
  ['cooked dal', 198], ['dal cooked', 198], ['sambar', 240], ['rasam', 240],
  ['soup', 240], ['curry', 240], ['gravy', 240], ['kadhi', 240],
  ['flour', 120], ['atta', 120], ['maida', 120], ['besan', 104],
  ['sugar', 200], ['rice raw', 185], ['raw rice', 185], ['oats', 90],
  ['rolled oats', 90], ['poha', 60], ['flattened rice', 60],
  ['upma', 185], ['pasta cooked', 140], ['noodles cooked', 140],
  ['cornflakes', 30], ['muesli', 55], ['paneer', 226], ['curd', 245],
  ['yogurt', 245], ['dahi', 245], ['milk', 244], ['buttermilk', 244],
  ['lassi', 240], ['tea', 150], ['coffee', 240], ['water', 240],
  ['chopped onion', 160], ['onion chopped', 160], ['tomato chopped', 180],
  ['chopped tomato', 180], ['vegetable', 150], ['salad', 90], ['spinach', 30],
  ['lettuce', 47], ['cooked vegetable', 150], ['sprouts', 126],
  ['chana', 164], ['chickpea', 164], ['rajma', 177], ['kidney bean', 177],
  ['peanut', 146], ['groundnut', 146], ['ghee', 205], ['butter', 227],
  ['oil', 218], ['honey', 339],
];

/** Tablespoon weights (level tbsp ≈ 15 ml volume). */
const TBSP_GRAMS: Array<[string, number]> = [
  ['oil', 13.5], ['ghee', 13.5], ['butter', 14], ['honey', 21],
  ['sugar', 12.5], ['salt', 18], ['flour', 8], ['atta', 8],
  ['peanut butter', 16], ['jam', 20], ['chutney', 15], ['sauce', 16],
];

export interface PortionFoodLike {
  name: string;
  isPer100ml?: boolean;
}

export type PortionSource = 'exact' | 'drink-ml' | 'fallback' | 'grams';

/**
 * Best-effort gram weight for one "piece" of the given food.
 * Returns null when no food-specific weight is known.
 */
export function pieceGrams(food: PortionFoodLike): number | null {
  const name = (food.name || '').toLowerCase();
  if (!name) return null;
  for (const [key, grams] of PIECE_GRAMS) {
    if (name.includes(key)) return grams;
  }
  return null;
}

/** Gram weight of one level cup for this food. */
export function cupGrams(food: PortionFoodLike): number {
  const name = (food.name || '').toLowerCase();
  if (!name) return 240;
  for (const [key, grams] of CUP_GRAMS) {
    if (name.includes(key)) return grams;
  }
  // Liquids fill the cup: 1 cup ≈ 240 ml. Solids vary too much to guess —
  // use 150 g as a conservative default and flag it as a fallback estimate.
  return food.isPer100ml ? 240 : 150;
}

/** Gram weight of one level tablespoon for this food. */
export function tbspGrams(food: PortionFoodLike): number {
  const name = (food.name || '').toLowerCase();
  if (!name) return 15;
  for (const [key, grams] of TBSP_GRAMS) {
    if (name.includes(key)) return grams;
  }
  return 15;
}

/**
 * Convert a logged quantity + unit into grams for this food.
 * Units: 'g' and 'ml' pass through; 'pieces', 'cups' and 'tbsp' use the
 * food-specific tables above instead of flat constants.
 */
export function smartGrams(
  food: PortionFoodLike,
  quantity: number,
  unit: 'g' | 'ml' | 'pieces' | 'cups' | 'tbsp',
): { grams: number; source: PortionSource } {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { grams: 0, source: 'fallback' };
  }
  switch (unit) {
    case 'g':
      return { grams: quantity, source: 'grams' };
    case 'ml':
      // Density ≈ 1 g/ml for drinks; correct for milk/water-based items.
      return { grams: quantity, source: 'drink-ml' };
    case 'pieces': {
      const g = pieceGrams(food);
      return { grams: quantity * (g ?? 150), source: g != null ? 'exact' : 'fallback' };
    }
    case 'cups': {
      const g = cupGrams(food);
      return { grams: quantity * g, source: g !== 150 || food.isPer100ml ? 'exact' : 'fallback' };
    }
    case 'tbsp': {
      const g = tbspGrams(food);
      return { grams: quantity * g, source: g !== 15 ? 'exact' : 'fallback' };
    }
    default:
      return { grams: quantity, source: 'fallback' };
  }
}

/** True when this entry's unit needs a food-specific conversion. */
export function needsPortionLookup(unit: string): boolean {
  return unit === 'pieces' || unit === 'cups' || unit === 'tbsp';
}
