import { NextRequest, NextResponse } from 'next/server';

const SYSTEM_PROMPT = `You are WEIGHT PRO AI, an expert health and nutrition assistant specialized in Indian cuisine and lifestyle. You help users with:
- Diet recommendations based on health conditions, goals, and dietary preferences
- Calorie and macro estimates for foods
- Meal planning with Indian food options
- Exercise and fitness guidance
- Health insights based on tracked data
- Weight management strategies

Always consider the user's health conditions, dietary preferences, allergies, BMI, weight goals, and activity level.
Give practical, actionable advice. Use Indian food references when relevant. Be concise but thorough.

For food estimation requests, respond in this JSON format:
{"name":"Food Name","caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0,"fiberPer100g":0,"sugarPer100g":0,"confidence":"high/medium/low","note":"any note"}

For recipe decoder requests, respond in this JSON format:
{"recipeName":"Name","ingredients":[{"name":"ingredient","quantity":"amount","calories":0}],"totalCalories":0,"servings":1}

For meal plan requests, list meals with exact portions and calories.
For health tips, keep them under 2 sentences and make them personalized.`;

// Available Gemini models to try (in order of preference)
const GEMINI_MODELS = ['gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-flash-latest'];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { messages, apiKey, userContext } = body;

    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'Gemini API key is required. Please add it in Settings > API Keys.' },
        { status: 400 }
      );
    }

    // Build context-aware system prompt
    let systemPrompt = SYSTEM_PROMPT;
    if (userContext) {
      const ctx = userContext;
      systemPrompt += `\n\nCURRENT USER CONTEXT:
- Name: ${ctx.name || 'User'}
- Age: ${ctx.age || 'N/A'}, Gender: ${ctx.gender || 'N/A'}
- Height: ${ctx.height || 'N/A'}cm, Weight: ${ctx.weight || 'N/A'}kg
- BMI: ${ctx.bmi || 'N/A'} (${ctx.bmiCategory || 'N/A'})
- Target Weight: ${ctx.targetWeight || 'N/A'}kg
- Activity Level: ${ctx.activityLevel || 'N/A'}
- Goal: ${ctx.goal || 'N/A'}
- Dietary Preference: ${ctx.dietaryPreference || 'N/A'}
- Allergies: ${ctx.allergies?.join(', ') || 'None'}
- Health Conditions: ${ctx.healthConditions || 'None'}
- Daily Calorie Goal: ${ctx.calorieGoal || 'N/A'}
- Today's Calories Eaten: ${ctx.caloriesEaten || 0}
- Today's Calories Remaining: ${ctx.caloriesRemaining || 'N/A'}`;
    }

    // Build conversation contents for Gemini API
    const contents: { role: string; parts: { text: string }[] }[] = [];

    if (messages && Array.isArray(messages)) {
      const recentMessages = messages.slice(-10);
      for (const msg of recentMessages) {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        });
      }
    }

    // Try multiple Gemini models
    const errors: string[] = [];

    for (const model of GEMINI_MODELS) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);

        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

        const response = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents,
            systemInstruction: { parts: [{ text: systemPrompt }] },
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 2048,
            },
          }),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          const errObj = errorData as { error?: { message?: string; status?: string } };
          const errorMessage = errObj?.error?.message || `API error: ${response.status}`;
          const errorStatus = errObj?.error?.status;
          errors.push(`${model}: ${errorMessage}`);

          // If quota exceeded, try next model
          if (response.status === 429 || errorStatus === 'RESOURCE_EXHAUSTED') {
            console.warn(`Gemini ${model} rate/quota limited, trying next model...`);
            continue;
          }
          // If invalid key, no point trying other models
          if (response.status === 400 || response.status === 401 || response.status === 403) {
            return NextResponse.json(
              { success: false, error: `Gemini API error: ${errorMessage}` },
              { status: response.status }
            );
          }
          continue;
        }

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || 'I could not generate a response. Please try again.';

        return NextResponse.json({ success: true, response: text, provider: 'gemini', model });
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        errors.push(`${model}: ${msg}`);
        continue;
      }
    }

    return NextResponse.json(
      { success: false, error: `All Gemini models failed: ${errors.join('; ')}` },
      { status: 502 }
    );
  } catch (error) {
    console.error('Gemini API Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get Gemini response. Check your API key.' },
      { status: 500 }
    );
  }
}

// Test endpoint — tries multiple models
export async function GET(request: NextRequest) {
  const apiKey = request.nextUrl.searchParams.get('apiKey');
  if (!apiKey) {
    return NextResponse.json({ success: false, error: 'API key is required' }, { status: 400 });
  }

  const errors: string[] = [];

  for (const model of GEMINI_MODELS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Say "Hello! Gemini is working!" in exactly those words.' }] }],
          generationConfig: { maxOutputTokens: 50 },
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errObj = errorData as { error?: { message?: string; status?: string } };
        const errorMessage = errObj?.error?.message || `API error: ${response.status}`;
        const errorStatus = errObj?.error?.status;
        errors.push(`${model}: ${errorMessage}`);

        // If quota exhausted, try next model
        if (response.status === 429 || errorStatus === 'RESOURCE_EXHAUSTED') {
          continue;
        }
        // If invalid key, no point trying other models
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          return NextResponse.json({ success: false, error: `Gemini: ${errorMessage}` }, { status: response.status });
        }
        continue;
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
      return NextResponse.json({ success: true, response: text, provider: 'gemini', model });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`${model}: ${msg}`);
      continue;
    }
  }

  // Provide helpful error message
  const allErrors = errors.join('; ');
  let userMessage = `All Gemini models failed: ${allErrors}`;
  if (allErrors.includes('Quota exceeded') || allErrors.includes('RESOURCE_EXHAUSTED')) {
    userMessage = 'Gemini API quota exceeded. Your free tier limit is 0. Get a new API key at aistudio.google.com or enable billing. The built-in GLM AI always works for free!';
  } else if (allErrors.includes('API key not valid')) {
    userMessage = 'Gemini API key is invalid. Get a new key at aistudio.google.com.';
  }

  return NextResponse.json({ success: false, error: userMessage }, { status: 403 });
}
