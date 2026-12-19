// =============================================================================
// Barcode lookup that runs on the phone (no server needed)
// =============================================================================
// The APK has no backend, so /api/barcode does not exist inside the app.
// This file calls Open Food Facts directly from the phone. If the product has
// no calorie data, it asks the user's own AI key for a typical estimate.
// =============================================================================

import { estimateFoodByNameDirect } from '@/lib/vision-ai';

export interface BarcodeProduct {
  name: string;
  brand: string;
  barcode: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  sugarPer100g: number;
  sodiumPer100g: number;
  imageUrl: string;
  categories: string;
  source: string;
  servingQuantity: string;
}

export interface BarcodeResult {
  success: boolean;
  product?: BarcodeProduct;
  error?: string;
}

const OFF_FIELDS = [
  'product_name',
  'product_name_en',
  'product_name_hi',
  'brands',
  'nutriments',
  'serving_quantity',
  'quantity',
  'image_url',
  'image_front_url',
  'categories',
].join(',');

interface OffNutriments {
  'energy-kcal_100g'?: number;
  'energy-kcal'?: number;
  energy_100g?: number;
  proteins_100g?: number;
  carbohydrates_100g?: number;
  fat_100g?: number;
  fiber_100g?: number;
  sugars_100g?: number;
  sodium_100g?: number;
  salt_100g?: number;
}

interface OffProduct {
  product_name?: string;
  product_name_en?: string;
  product_name_hi?: string;
  brands?: string;
  nutriments?: OffNutriments;
  serving_quantity?: string | number;
  quantity?: string;
  image_url?: string;
  image_front_url?: string;
  categories?: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function kcalFromNutriments(n: OffNutriments): number {
  if (typeof n['energy-kcal_100g'] === 'number') return n['energy-kcal_100g'];
  if (typeof n['energy-kcal'] === 'number') return n['energy-kcal'];
  if (typeof n.energy_100g === 'number') return n.energy_100g / 4.184;
  return 0;
}

export async function lookupBarcodeDirect(
  barcode: string,
  geminiApiKey = '',
  groqApiKey = '',
): Promise<BarcodeResult> {
  const code = barcode.replace(/\s+/g, '');
  if (!/^\d{6,14}$/.test(code)) {
    return { success: false, error: 'Type the number under the barcode (6 to 14 digits).' };
  }

  let product: OffProduct | undefined;
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) {
      return { success: false, error: 'The food database is busy. Try again in a moment.' };
    }
    const data = (await res.json()) as { status?: number; product?: OffProduct };
    product = data?.product;
    if (!product) {
      return {
        success: false,
        error: 'This barcode is not in the food database. Add it as a custom food.',
      };
    }
  } catch {
    // Some WebViews block the direct call. The injected bridge can fetch it instead.
    try {
      const qs = new URLSearchParams({ barcode: code });
      if (geminiApiKey) qs.set('geminiApiKey', geminiApiKey);
      if (groqApiKey) qs.set('groqApiKey', groqApiKey);
      const res = await fetch(`/api/barcode?${qs.toString()}`);
      const data = (await res.json()) as BarcodeResult;
      if (data && data.success && data.product) return data;
      return { success: false, error: data?.error || 'Product not found. Add it as a custom food.' };
    } catch {
      return { success: false, error: 'No internet. Check the connection and try again.' };
    }
  }

  const n = product.nutriments || {};
  const name =
    product.product_name || product.product_name_en || product.product_name_hi || 'Unknown Product';
  const brand = product.brands || '';
  let calories = kcalFromNutriments(n);
  let protein = n.proteins_100g || 0;
  let carbs = n.carbohydrates_100g || 0;
  let fat = n.fat_100g || 0;

  let source = 'Open Food Facts';

  // No calorie data on the packet record: ask the user's own AI key.
  if (calories <= 0 && (geminiApiKey || groqApiKey)) {
    const estimate = await estimateFoodByNameDirect(name, geminiApiKey, groqApiKey);
    if (estimate.success && estimate.food && estimate.food.caloriesPer100g > 0) {
      calories = estimate.food.caloriesPer100g;
      if (protein <= 0) protein = estimate.food.proteinPer100g;
      if (carbs <= 0) carbs = estimate.food.carbsPer100g;
      if (fat <= 0) fat = estimate.food.fatPer100g;
      source = 'AI Estimated';
    }
  }

  return {
    success: true,
    product: {
      name,
      brand,
      barcode: code,
      caloriesPer100g: Math.round(calories),
      proteinPer100g: round1(protein),
      carbsPer100g: round1(carbs),
      fatPer100g: round1(fat),
      fiberPer100g: round1(n.fiber_100g || 0),
      sugarPer100g: round1(n.sugars_100g || 0),
      sodiumPer100g: Math.round((n.sodium_100g || 0) * 1000),
      imageUrl: product.image_url || product.image_front_url || '',
      categories: product.categories || '',
      source,
      servingQuantity: String(product.serving_quantity || product.quantity || ''),
    },
  };
}
