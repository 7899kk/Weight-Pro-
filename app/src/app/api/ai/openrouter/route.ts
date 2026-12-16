import { NextRequest, NextResponse } from 'next/server';

// =============================================================================
// OpenRouter AI Route — Uses OpenAI-compatible chat completions API
// Updated: 2025-07-04 with current free models
// =============================================================================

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

// Currently available free models on OpenRouter (updated 2025-07-04)
const FREE_MODELS = [
  'deepseek/deepseek-v4-flash:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-nano-9b-v2:free',
  'qwen/qwen3-coder:free',
  'openai/gpt-oss-20b:free',
  'z-ai/glm-4.5-air:free',
  'minimax/minimax-m2.5:free',
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { messages, apiKey, userContext, model } = body;

    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'OpenRouter API key is required. Please add it in Settings > API Keys.' },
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

    // Build messages array for OpenRouter API (OpenAI-compatible)
    const chatMessages: { role: string; content: string }[] = [
      { role: 'system', content: systemPrompt },
    ];

    if (messages && Array.isArray(messages)) {
      const recentMessages = messages.slice(-10);
      for (const msg of recentMessages) {
        chatMessages.push({
          role: msg.role === 'assistant' ? 'assistant' : 'user',
          content: msg.content,
        });
      }
    }

    // If a specific model is requested, try only that model
    const modelsToTry = model ? [model] : FREE_MODELS;
    const errors: string[] = [];

    for (const modelId of modelsToTry) {
      try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
            'HTTP-Referer': 'https://weight-pro.app',
            'X-Title': 'WEIGHT PRO - Health & Calorie Tracker',
          },
          body: JSON.stringify({
            model: modelId,
            messages: chatMessages,
            temperature: 0.7,
            max_tokens: 2048,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          const errObj = errorData as { error?: { message?: string; code?: number }; message?: string };
          const errorMessage = errObj?.error?.message || errObj?.message || `API error: ${response.status}`;

          // If insufficient quota or auth error, try next model
          if (response.status === 402 || response.status === 401 || response.status === 403) {
            errors.push(`${modelId}: ${errorMessage}`);
            continue;
          }
          // If model not found (404), try next
          if (response.status === 404) {
            errors.push(`${modelId}: Model not found`);
            continue;
          }
          // Rate limited, try next
          if (response.status === 429) {
            errors.push(`${modelId}: Rate limited`);
            continue;
          }

          errors.push(`${modelId}: ${errorMessage}`);
          continue;
        }

        const data = await response.json();
        const text = data.choices?.[0]?.message?.content || 'I could not generate a response. Please try again.';

        return NextResponse.json({ success: true, response: text, provider: 'openrouter', model: modelId });
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        errors.push(`${modelId}: ${msg}`);
        continue;
      }
    }

    return NextResponse.json(
      { success: false, error: `All OpenRouter models failed: ${errors.join('; ')}` },
      { status: 502 }
    );
  } catch (error) {
    console.error('OpenRouter API Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get OpenRouter response. Check your API key and credits.' },
      { status: 500 }
    );
  }
}

// Test endpoint — tries free models as fallback
export async function GET(request: NextRequest) {
  const apiKey = request.nextUrl.searchParams.get('apiKey');
  if (!apiKey) {
    return NextResponse.json({ success: false, error: 'API key is required' }, { status: 400 });
  }

  const errors: string[] = [];

  for (const model of FREE_MODELS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://weight-pro.app',
          'X-Title': 'WEIGHT PRO - Test',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: 'You are a helpful assistant.' },
            { role: 'user', content: 'Say "Hello! OpenRouter is working!" in exactly those words.' },
          ],
          max_tokens: 50,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const text = data.choices?.[0]?.message?.content || 'No response';
        return NextResponse.json({ success: true, response: text, provider: 'openrouter', model });
      }

      const errorData = await response.json().catch(() => ({}));
      const errObj = errorData as { error?: { message?: string }; message?: string };
      const errorMessage = errObj?.error?.message || errObj?.message || `HTTP ${response.status}`;
      errors.push(`${model}: ${errorMessage}`);

      // If auth/quota error, no point trying other models
      if (response.status === 401 || response.status === 402 || response.status === 403) {
        break;
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`${model}: ${msg}`);
      continue;
    }
  }

  // Provide helpful error messages
  const allErrors = errors.join('; ');
  let userMessage = 'All OpenRouter models failed.';
  if (allErrors.includes('insufficient_quota') || allErrors.includes('Out of credits')) {
    userMessage = 'OpenRouter account has no credits. Top up at openrouter.ai/dashboard/billing or use the built-in GLM AI (always free).';
  } else if (allErrors.includes('Invalid') || allErrors.includes('Unauthorized') || allErrors.includes('Forbidden')) {
    userMessage = 'OpenRouter API key is invalid. Check your key at openrouter.ai/keys.';
  }

  return NextResponse.json(
    { success: false, error: userMessage },
    { status: 403 },
  );
}
