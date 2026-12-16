import { NextRequest, NextResponse } from 'next/server';
import ZAI from 'z-ai-web-dev-sdk';

// =============================================================================
// Food Photo Analysis — Two-Step Approach (Detect → Estimate)
// =============================================================================
// Strategy:
//   Step 1: VLM quickly identifies the food name from the image (SHORT prompt)
//   Step 2: GLM estimates full nutrition data from just the food name (text)
//   This two-step approach is MUCH faster than asking VLM to do both at once.
//
// Fallback chain: VLM detect → GLM estimate → Gemini Vision → GLM generic
// =============================================================================

// Single module-level ZAI instance (unique name to avoid Turbopack conflicts)
let foodPhotoVlmZai: Awaited<ReturnType<typeof ZAI.create>> | null = null;

async function getFoodPhotoVlmZai() {
  if (!foodPhotoVlmZai) {
    foodPhotoVlmZai = await ZAI.create();
  }
  return foodPhotoVlmZai;
}

// ---------------------------------------------------------------------------
// Timeout wrapper for promises
// ---------------------------------------------------------------------------

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise
      .then((result) => { clearTimeout(timer); resolve(result); })
      .catch((error) => { clearTimeout(timer); reject(error); });
  });
}

// ---------------------------------------------------------------------------
// Parse food JSON from AI response
// ---------------------------------------------------------------------------

function parseFoodFromResponse(content: string) {
  let foodData;
  try {
    foodData = JSON.parse(content);
  } catch {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        foodData = JSON.parse(jsonMatch[0]);
      } catch {
        return null;
      }
    }
  }

  if (foodData) {
    return {
      name: foodData.foodName || 'Unknown Food',
      description: foodData.description || '',
      estimatedServingSize: foodData.estimatedServingSize || '100g',
      caloriesPer100g: Math.round(foodData.caloriesPer100g || 0),
      proteinPer100g: Math.round((foodData.proteinPer100g || 0) * 10) / 10,
      carbsPer100g: Math.round((foodData.carbsPer100g || 0) * 10) / 10,
      fatPer100g: Math.round((foodData.fatPer100g || 0) * 10) / 10,
      fiberPer100g: Math.round((foodData.fiberPer100g || 0) * 10) / 10,
      sugarPer100g: Math.round((foodData.sugarPer100g || 0) * 10) / 10,
      sodiumPer100g: Math.round((foodData.sodiumPer100g || 0) * 10) / 10,
      totalCalories: Math.round(foodData.totalCalories || 0),
      confidence: foodData.confidence || 'low',
      ingredients: foodData.ingredients || [],
      healthNotes: foodData.healthNotes || '',
      isIndianFood: foodData.isIndianFood || false,
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// STEP 1: VLM — Quickly identify the food name from the image
// Uses a SHORT prompt to get just the food name (much faster than full analysis)
// ---------------------------------------------------------------------------

async function identifyFoodWithVLM(
  imageBase64: string | undefined,
  imageUrl: string | undefined,
): Promise<{ success: boolean; foodName?: string; error?: string }> {
  if (!imageBase64 && !imageUrl) {
    return { success: false, error: 'No image data provided for VLM analysis' };
  }

  try {
    const zai = await getFoodPhotoVlmZai();

    const imageContent = imageBase64
      ? { type: 'image_url' as const, image_url: { url: imageBase64 } }
      : { type: 'image_url' as const, image_url: { url: imageUrl! } };

    // Short prompt — just need the food name, nothing else
    const response = await withTimeout(
      zai.chat.completions.createVision({
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Identify the food in this image. Reply with ONLY the food name, nothing else.' },
              imageContent,
            ],
          },
        ],
        thinking: { type: 'disabled' },
      }),
      15000, // 15s timeout for fast identification
      'VLM-identify',
    );

    const foodName = response.choices[0]?.message?.content?.trim() || '';
    if (foodName && foodName.length > 0 && foodName.length < 200) {
      // Clean up any quotes or extra formatting the model might add
      const cleanName = foodName.replace(/^["'`]+|["'`]+$/g, '').trim();
      if (cleanName.length > 0) {
        console.log(`[food-photo] VLM identified: "${cleanName}"`);
        return { success: true, foodName: cleanName };
      }
    }

    return { success: false, error: 'VLM could not identify food in the image' };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error('[food-photo] VLM identification failed:', msg);
    return { success: false, error: `VLM identification failed: ${msg}` };
  }
}

// ---------------------------------------------------------------------------
// STEP 2: GLM — Estimate full nutrition data from food name (text-only)
// Fast text completion, no image processing needed
// ---------------------------------------------------------------------------

async function estimateNutritionWithGLM(
  foodName: string,
): Promise<{ success: boolean; food?: ReturnType<typeof parseFoodFromResponse>; error?: string }> {
  const prompt = `You are a food nutrition expert. Estimate the nutritional values per 100g for this food: "${foodName}"

Be as accurate as possible. For Indian foods, use typical preparation methods.

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{"foodName":"${foodName}","description":"Estimated nutrition for ${foodName}","estimatedServingSize":"100g","caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0,"fiberPer100g":0,"sugarPer100g":0,"sodiumPer100g":0,"totalCalories":0,"confidence":"medium","ingredients":[],"healthNotes":"","isIndianFood":false}

Replace the 0 values with realistic estimates. Include visible/detectable ingredients.`;

  try {
    const zai = await getFoodPhotoVlmZai();
    const completion = await withTimeout(
      zai.chat.completions.create({
        messages: [
          { role: 'assistant', content: 'You are a food nutrition estimation AI. Respond only with JSON.' },
          { role: 'user', content: prompt },
        ],
        thinking: { type: 'disabled' },
      }),
      10000, // 10s timeout for fast text estimation
      'GLM-estimate',
    );

    const content = completion.choices?.[0]?.message?.content || '';
    const food = parseFoodFromResponse(content);
    if (food && food.caloriesPer100g > 0) {
      return { success: true, food };
    }
    return { success: false, error: 'GLM could not estimate nutrition' };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error('[food-photo] GLM estimation error:', msg);
    return { success: false, error: `GLM estimation failed: ${msg}` };
  }
}

// ---------------------------------------------------------------------------
// OPTIONAL: Gemini Vision API (enhancement, needs API key)
// Tries Gemini as a fallback if VLM+GLM two-step fails
// ---------------------------------------------------------------------------

const GEMINI_MODELS = ['gemini-2.0-flash', 'gemini-1.5-flash'] as const;

const GEMINI_FOOD_PROMPT = `You are an expert food nutrition analyst specializing in Indian cuisine. Analyze the food in this image and provide detailed nutritional information.

IMPORTANT: Respond ONLY with valid JSON in this exact format, no other text:
{
  "foodName": "Name of the food identified",
  "description": "Brief description of what you see",
  "estimatedServingSize": "estimated serving size in grams",
  "caloriesPer100g": 0,
  "proteinPer100g": 0,
  "carbsPer100g": 0,
  "fatPer100g": 0,
  "fiberPer100g": 0,
  "sugarPer100g": 0,
  "sodiumPer100g": 0,
  "totalCalories": 0,
  "confidence": "high/medium/low",
  "ingredients": [],
  "healthNotes": "",
  "isIndianFood": false
}

Be as accurate as possible with calorie and macro estimates. For Indian foods, use typical preparation methods for estimation.`;

async function analyzeWithGeminiVision(
  imageBase64: string,
  apiKey: string,
): Promise<{ success: boolean; food?: ReturnType<typeof parseFoodFromResponse>; error?: string; model?: string }> {
  const mimeMatch = imageBase64.match(/^data:(image\/\w+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');

  const errors: string[] = [];

  for (const model of GEMINI_MODELS) {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const res = await withTimeout(
        fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                { text: GEMINI_FOOD_PROMPT },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: base64Data,
                  },
                },
              ],
            }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 1024,
            },
          }),
        }),
        15000,
        `Gemini ${model}`,
      );

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errorMessage = (errorData as { error?: { message?: string } })?.error?.message || `API error: ${res.status}`;
        errors.push(`Gemini ${model}: ${errorMessage}`);
        if (res.status === 429 || res.status === 403) {
          console.warn(`Gemini ${model} quota/rate limited, trying next model...`);
          continue;
        }
        break;
      }

      const data = await res.json();
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

      const food = parseFoodFromResponse(content);
      if (food && food.caloriesPer100g > 0) {
        return { success: true, food, model };
      }

      errors.push(`Gemini ${model}: Could not parse food data from response`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`Gemini ${model}: ${msg}`);
      console.warn(`Gemini ${model} failed:`, msg);
    }
  }

  return { success: false, error: errors.join('; ') };
}

// ---------------------------------------------------------------------------
// Main POST handler
// Fallback chain: VLM detect → GLM estimate → Gemini Vision → GLM generic
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageBase64, imageUrl, geminiApiKey, foodNameHint } = body;

    if (!imageBase64 && !imageUrl && !foodNameHint) {
      return NextResponse.json(
        { success: false, error: 'Image data or food name is required. Please provide an image or describe your food.' },
        { status: 400 },
      );
    }

    const errors: string[] = [];

    // =========================================================================
    // 0. If only a food name hint is provided (no image), use GLM text estimation
    // =========================================================================
    if (!imageBase64 && !imageUrl && foodNameHint) {
      console.log('[food-photo] Text-only estimation via GLM...');
      const glmResult = await estimateNutritionWithGLM(foodNameHint);
      if (glmResult.success && glmResult.food && glmResult.food.caloriesPer100g > 0) {
        return NextResponse.json({
          success: true,
          food: glmResult.food,
          provider: 'glm-text-estimation',
        });
      }
      if (glmResult.error) errors.push(glmResult.error);
      return NextResponse.json({
        success: false,
        error: 'Could not estimate nutrition from the food name. Try providing a photo or a more specific description.',
      });
    }

    // =========================================================================
    // 1. TWO-STEP APPROACH: VLM identify → GLM estimate (primary, fast)
    // =========================================================================
    if (imageBase64 || imageUrl) {
      console.log('[food-photo] Step 1: VLM identifying food...');
      const vlmResult = await identifyFoodWithVLM(imageBase64, imageUrl);

      if (vlmResult.success && vlmResult.foodName) {
        console.log(`[food-photo] Step 2: GLM estimating nutrition for "${vlmResult.foodName}"...`);
        const glmResult = await estimateNutritionWithGLM(vlmResult.foodName);

        if (glmResult.success && glmResult.food && glmResult.food.caloriesPer100g > 0) {
          // Update description to indicate this was image-identified
          glmResult.food.description = glmResult.food.description || `Identified from photo: ${vlmResult.foodName}`;
          glmResult.food.confidence = glmResult.food.confidence || 'medium';
          return NextResponse.json({
            success: true,
            food: glmResult.food,
            provider: 'vlm+glm',
          });
        }
        if (glmResult.error) errors.push(`GLM estimation: ${glmResult.error}`);
      } else if (vlmResult.error) {
        errors.push(`VLM identification: ${vlmResult.error}`);
      }
    }

    // =========================================================================
    // 2. OPTIONAL: Gemini Vision API (if user has a key and two-step failed)
    // =========================================================================
    if (geminiApiKey && imageBase64) {
      console.log('[food-photo] Trying Gemini Vision (optional fallback)...');
      const geminiResult = await analyzeWithGeminiVision(imageBase64, geminiApiKey);
      if (geminiResult.success && geminiResult.food && geminiResult.food.caloriesPer100g > 0) {
        return NextResponse.json({
          success: true,
          food: geminiResult.food,
          provider: `gemini-vision-${geminiResult.model || 'unknown'}`,
        });
      }
      if (geminiResult.error) errors.push(geminiResult.error);
    }

    // =========================================================================
    // 3. GLM text estimation with food name hint (fallback)
    // =========================================================================
    const foodName = foodNameHint || '';
    if (foodName) {
      console.log('[food-photo] Trying GLM text estimation with hint (fallback)...');
      const glmResult = await estimateNutritionWithGLM(foodName);
      if (glmResult.success && glmResult.food && glmResult.food.caloriesPer100g > 0) {
        return NextResponse.json({
          success: true,
          food: glmResult.food,
          provider: 'glm-text-estimation',
          partialAnalysis: true,
        });
      }
      if (glmResult.error) errors.push(glmResult.error);
    }

    // =========================================================================
    // 4. GLM generic food estimation (final fallback)
    // =========================================================================
    if (!foodName && (imageBase64 || imageUrl)) {
      console.log('[food-photo] Trying GLM generic food estimation (final fallback)...');
      const glmResult = await estimateNutritionWithGLM('a typical meal portion');
      if (glmResult.success && glmResult.food && glmResult.food.caloriesPer100g > 0) {
        return NextResponse.json({
          success: true,
          food: glmResult.food,
          provider: 'glm-generic-estimation',
          partialAnalysis: true,
        });
      }
    }

    // All methods failed
    console.warn('[food-photo] All providers failed:', errors.join('; '));
    const helpfulError = 'Could not analyze the food photo. The AI could not identify the food. Try taking a clearer photo with good lighting, or use the "Describe your food" option to manually enter the food name.';

    return NextResponse.json({
      success: false,
      error: helpfulError,
      debugErrors: errors,
    });
  } catch (error) {
    console.error('Food photo analysis error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to analyze food photo. Please try again or describe your food manually.' },
      { status: 500 },
    );
  }
}
