import { NextRequest, NextResponse } from 'next/server';
import ZAI from 'z-ai-web-dev-sdk';

// =============================================================================
// Barcode Route — Open Food Facts + GLM AI fallback
// =============================================================================
// Strategy: Open Food Facts (real data) → GLM AI estimation (always works)
// External APIs (Groq, Gemini, OpenRouter) are optional enhancements.
// =============================================================================

let barcodeZaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null;

async function getBarcodeZAI() {
  if (!barcodeZaiInstance) {
    barcodeZaiInstance = await ZAI.create();
  }
  return barcodeZaiInstance;
}

interface OpenFoodFactsProduct {
  product_name?: string;
  product_name_en?: string;
  product_name_hi?: string;
  brands?: string;
  nutriments?: {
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
  };
  serving_quantity?: string;
  quantity?: string;
  image_url?: string;
  image_front_url?: string;
  categories?: string;
  countries?: string;
  _id?: string;
  code?: string;
  status?: number;
}

interface OpenFoodFactsResponse {
  status: number;
  status_verbose?: string;
  product?: OpenFoodFactsProduct;
  code?: string;
}

// ---------------------------------------------------------------------------
// GLM-based nutrition estimation (PRIMARY — always works, no API key needed)
// ---------------------------------------------------------------------------

async function estimateNutritionWithGLM(
  productName: string,
  brand: string,
): Promise<{
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
} | null> {
  const prompt = `You are a food nutrition expert. Estimate the nutritional values per 100g for this packaged food product:
- Product: ${productName}
- Brand: ${brand}

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{"caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0}

Be as accurate as possible based on typical products of this type. Use realistic values.`;

  try {
    const zai = await getBarcodeZAI();
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: 'You are a food nutrition estimation AI. Respond only with JSON.' },
        { role: 'user', content: prompt },
      ],
      thinking: { type: 'disabled' },
    });
    const content = completion.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.caloriesPer100g > 0) {
        return {
          caloriesPer100g: Math.round(parsed.caloriesPer100g),
          proteinPer100g: Math.round((parsed.proteinPer100g || 0) * 10) / 10,
          carbsPer100g: Math.round((parsed.carbsPer100g || 0) * 10) / 10,
          fatPer100g: Math.round((parsed.fatPer100g || 0) * 10) / 10,
        };
      }
    }
  } catch (e) {
    console.error('GLM nutrition estimation failed:', e);
  }

  return null;
}

// ---------------------------------------------------------------------------
// Optional: Gemini Vision fallback for barcode estimation
// ---------------------------------------------------------------------------

async function estimateNutritionWithGemini(
  productName: string,
  brand: string,
  geminiApiKey: string,
): Promise<{
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
} | null> {
  const prompt = `You are a food nutrition expert. Estimate the nutritional values per 100g for this packaged food product:
- Product: ${productName}
- Brand: ${brand}

Respond ONLY with valid JSON: {"caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0}`;

  try {
    const models = ['gemini-2.0-flash', 'gemini-1.5-flash-latest'];
    for (const model of models) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
      const res = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          systemInstruction: { parts: [{ text: 'You are a food nutrition estimation AI. Respond only with JSON.' }] },
          generationConfig: { temperature: 0.3, maxOutputTokens: 200 },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const content = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.caloriesPer100g > 0) {
            return {
              caloriesPer100g: Math.round(parsed.caloriesPer100g),
              proteinPer100g: Math.round((parsed.proteinPer100g || 0) * 10) / 10,
              carbsPer100g: Math.round((parsed.carbsPer100g || 0) * 10) / 10,
              fatPer100g: Math.round((parsed.fatPer100g || 0) * 10) / 10,
            };
          }
        }
      }
    }
  } catch (e) {
    console.error('Gemini barcode estimation failed:', e);
  }

  return null;
}

export async function GET(request: NextRequest) {
  const barcode = request.nextUrl.searchParams.get('barcode');
  const geminiApiKey = request.nextUrl.searchParams.get('geminiApiKey') || undefined;

  if (!barcode) {
    return NextResponse.json(
      { success: false, error: 'Barcode is required' },
      { status: 400 }
    );
  }

  try {
    // Query Open Food Facts API (free, no API key needed)
    const url = `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_en,product_name_hi,brands,nutriments,serving_quantity,quantity,image_url,image_front_url,categories,countries,code,_id,status`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'WEIGHT PRO-PWA/1.0 (health-tracker-app)',
      },
    });

    if (!response.ok) {
      // Open Food Facts API error — try GLM fallback
      if (response.status === 404) {
        const glmEstimate = await estimateNutritionWithGLM(`Barcode ${barcode}`, 'Unknown');
        if (glmEstimate && glmEstimate.caloriesPer100g > 0) {
          return NextResponse.json({
            success: true,
            product: {
              name: `Product (${barcode})`,
              brand: 'Unknown — GLM Estimated',
              barcode,
              caloriesPer100g: glmEstimate.caloriesPer100g,
              proteinPer100g: glmEstimate.proteinPer100g,
              carbsPer100g: glmEstimate.carbsPer100g,
              fatPer100g: glmEstimate.fatPer100g,
              fiberPer100g: 0,
              sugarPer100g: 0,
              sodiumPer100g: 0,
              servingQuantity: '',
              imageUrl: '',
              categories: '',
              source: 'GLM AI Estimated (not in database)',
            },
          });
        }
      }
      return NextResponse.json(
        { success: false, error: `Open Food Facts API error: ${response.status}` },
        { status: response.status }
      );
    }

    const data: OpenFoodFactsResponse = await response.json();

    if (data.status === 0 || !data.product) {
      // Product not found — try GLM estimation
      const glmEstimate = await estimateNutritionWithGLM(`Barcode ${barcode}`, 'Unknown');
      if (glmEstimate && glmEstimate.caloriesPer100g > 0) {
        return NextResponse.json({
          success: true,
          product: {
            name: `Product (${barcode})`,
            brand: 'Unknown — GLM Estimated',
            barcode,
            caloriesPer100g: glmEstimate.caloriesPer100g,
            proteinPer100g: glmEstimate.proteinPer100g,
            carbsPer100g: glmEstimate.carbsPer100g,
            fatPer100g: glmEstimate.fatPer100g,
            fiberPer100g: 0,
            sugarPer100g: 0,
            sodiumPer100g: 0,
            servingQuantity: '',
            imageUrl: '',
            categories: '',
            source: 'GLM AI Estimated (not in database)',
          },
        });
      }

      return NextResponse.json({
        success: false,
        error: `Product not found for barcode: ${barcode}. Try searching manually or add as custom food.`,
      });
    }

    const product = data.product;
    const nutriments = product.nutriments || {};

    // Extract nutrition data per 100g
    let caloriesPer100g = nutriments['energy-kcal_100g'] || nutriments['energy-kcal'] ||
      (nutriments.energy_100g ? Math.round(nutriments.energy_100g / 4.184) : 0);
    let proteinPer100g = nutriments.proteins_100g || 0;
    let carbsPer100g = nutriments.carbohydrates_100g || 0;
    let fatPer100g = nutriments.fat_100g || 0;
    const fiberPer100g = nutriments.fiber_100g || 0;
    const sugarPer100g = nutriments.sugars_100g || 0;
    const sodiumPer100g = nutriments.sodium_100g || 0;

    const productName = product.product_name || product.product_name_en || product.product_name_hi || 'Unknown Product';
    const brand = product.brands || '';
    const imageUrl = product.image_url || product.image_front_url || '';
    const categories = product.categories || '';
    const servingQuantity = product.serving_quantity || product.quantity || '';

    // If calories are zero or missing, try GLM AI estimation first
    if (caloriesPer100g === 0) {
      const glmEstimate = await estimateNutritionWithGLM(productName, brand);
      if (glmEstimate && glmEstimate.caloriesPer100g > 0) {
        caloriesPer100g = glmEstimate.caloriesPer100g;
        if (proteinPer100g === 0) proteinPer100g = glmEstimate.proteinPer100g;
        if (carbsPer100g === 0) carbsPer100g = glmEstimate.carbsPer100g;
        if (fatPer100g === 0) fatPer100g = glmEstimate.fatPer100g;
      }

      // Optional: Try Gemini as enhancement if GLM failed
      if (caloriesPer100g === 0 && geminiApiKey) {
        const geminiEstimate = await estimateNutritionWithGemini(productName, brand, geminiApiKey);
        if (geminiEstimate && geminiEstimate.caloriesPer100g > 0) {
          caloriesPer100g = geminiEstimate.caloriesPer100g;
          if (proteinPer100g === 0) proteinPer100g = geminiEstimate.proteinPer100g;
          if (carbsPer100g === 0) carbsPer100g = geminiEstimate.carbsPer100g;
          if (fatPer100g === 0) fatPer100g = geminiEstimate.fatPer100g;
        }
      }
    }

    return NextResponse.json({
      success: true,
      product: {
        name: productName,
        brand,
        barcode,
        caloriesPer100g: Math.round(caloriesPer100g),
        proteinPer100g: Math.round(proteinPer100g * 10) / 10,
        carbsPer100g: Math.round(carbsPer100g * 10) / 10,
        fatPer100g: Math.round(fatPer100g * 10) / 10,
        fiberPer100g: Math.round(fiberPer100g * 10) / 10,
        sugarPer100g: Math.round(sugarPer100g * 10) / 10,
        sodiumPer100g: Math.round(sodiumPer100g * 10) / 10,
        servingQuantity,
        imageUrl,
        categories,
        source: caloriesPer100g > 0 ? 'Open Food Facts' : 'AI Estimated',
      },
    });
  } catch (error) {
    console.error('Barcode lookup error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to look up barcode. Please check your internet connection.' },
      { status: 500 }
    );
  }
}
