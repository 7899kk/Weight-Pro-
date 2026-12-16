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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { messages, apiKey, userContext, model } = body;

    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'Groq API key is required. Please add it in Settings > API Keys.' },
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

    // Build messages array for Groq API (OpenAI-compatible)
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

    const selectedModel = model || 'llama-3.3-70b-versatile';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: chatMessages,
        temperature: 0.7,
        max_tokens: 2048,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errObj = errorData as { error?: { message?: string } };
      const errorMessage = errObj?.error?.message || `API error: ${response.status}`;

      let userMessage = `Groq API error: ${errorMessage}`;
      if (response.status === 401 || response.status === 403) {
        userMessage = 'Groq API key is invalid or banned. Get a new key at console.groq.com. The built-in GLM AI always works for free!';
      } else if (response.status === 429) {
        userMessage = 'Groq rate limit exceeded. Please wait a moment and try again, or use the built-in GLM AI.';
      }

      return NextResponse.json(
        { success: false, error: userMessage },
        { status: response.status }
      );
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content || 'I could not generate a response. Please try again.';

    return NextResponse.json({ success: true, response: text, provider: 'groq' });
  } catch (error) {
    console.error('Groq API Error:', error);
    const msg = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Groq request failed: ${msg}. The built-in GLM AI always works!` },
      { status: 500 }
    );
  }
}

// Test endpoint — tries multiple models as fallback
export async function GET(request: NextRequest) {
  const apiKey = request.nextUrl.searchParams.get('apiKey');
  if (!apiKey) {
    return NextResponse.json({ success: false, error: 'API key is required' }, { status: 400 });
  }

  const models = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'];
  const errors: string[] = [];

  for (const model of models) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: 'You are a helpful assistant.' },
            { role: 'user', content: 'Say "Hello! Groq is working!" in exactly those words.' },
          ],
          max_tokens: 50,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const text = data.choices?.[0]?.message?.content || 'No response';
        return NextResponse.json({ success: true, response: text, provider: 'groq', model });
      }

      const errorData = await response.json().catch(() => ({}));
      const errObj = errorData as { error?: { message?: string } };
      const errorMessage = errObj?.error?.message || `HTTP ${response.status}`;
      errors.push(`${model}: ${errorMessage}`);

      // If auth failure, no point trying other models
      if (response.status === 401 || response.status === 403) {
        return NextResponse.json(
          { success: false, error: 'Groq API key is invalid or banned. Get a new key at console.groq.com. The built-in GLM AI always works for free!' },
          { status: response.status },
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`${model}: ${msg}`);
      continue;
    }
  }

  return NextResponse.json(
    { success: false, error: `All Groq models failed: ${errors.join('; ')}. The built-in GLM AI always works!` },
    { status: 403 },
  );
}
