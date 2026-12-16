import { NextRequest, NextResponse } from 'next/server';
import ZAI from 'z-ai-web-dev-sdk';

// =============================================================================
// Health Tracker AI — Main Route
// =============================================================================
// GLM (z-ai-web-dev-sdk) is the PRIMARY and DEFAULT AI engine.
// It always works without any API key.
// External APIs (Groq, Gemini, OpenRouter) are optional enhancements.
// Strategy: GLM (always works) → optional external APIs if specifically requested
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

// -----------------------------------------------------------------------------
// Build the context-aware system prompt
// -----------------------------------------------------------------------------

function buildSystemPrompt(userContext?: Record<string, unknown>): string {
  let prompt = SYSTEM_PROMPT;
  if (!userContext) return prompt;

  const ctx = userContext;
  prompt += `\n\nCURRENT USER CONTEXT:
- Name: ${ctx.name || 'User'}
- Age: ${ctx.age || 'N/A'}, Gender: ${ctx.gender || 'N/A'}
- Height: ${ctx.height || 'N/A'}cm, Weight: ${ctx.weight || 'N/A'}kg
- BMI: ${ctx.bmi || 'N/A'} (${ctx.bmiCategory || 'N/A'})
- Target Weight: ${ctx.targetWeight || 'N/A'}kg
- Activity Level: ${ctx.activityLevel || 'N/A'}
- Goal: ${ctx.goal || 'N/A'}
- Dietary Preference: ${ctx.dietaryPreference || 'N/A'}
- Allergies: ${Array.isArray(ctx.allergies) ? ctx.allergies.join(', ') : 'None'}
- Health Conditions: ${ctx.healthConditions || 'None'}
- Daily Calorie Goal: ${ctx.calorieGoal || 'N/A'}
- Today's Calories Eaten: ${ctx.caloriesEaten || 0}
- Today's Calories Remaining: ${ctx.caloriesRemaining || 'N/A'}
- Today's Steps: ${ctx.steps || 0}
- Today's Water: ${ctx.waterMl || 0}ml
- Today's Sleep: ${ctx.sleepHours || 'N/A'} hours`;

  return prompt;
}

// -----------------------------------------------------------------------------
// GLM call (z-ai-web-dev-sdk — always available, no API key needed)
// PRIMARY AI ENGINE
// -----------------------------------------------------------------------------

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null;

async function getZAI() {
  if (!zaiInstance) {
    zaiInstance = await ZAI.create();
  }
  return zaiInstance;
}

async function callGLM(
  systemPrompt: string,
  messages: { role: string; content: string }[],
): Promise<{ success: boolean; response?: string; error?: string }> {
  try {
    const zai = await getZAI();
    const chatMessages: { role: 'assistant' | 'user'; content: string }[] = [
      { role: 'assistant', content: systemPrompt },
      ...messages.map((m) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'assistant' | 'user',
        content: m.content,
      })),
    ];
    const completion = await zai.chat.completions.create({
      messages: chatMessages,
      thinking: { type: 'disabled' },
    });
    const text =
      completion.choices?.[0]?.message?.content ||
      'I could not generate a response.';
    return { success: true, response: text };
  } catch (error) {
    console.error('GLM API Error:', error);
    return { success: false, error: 'GLM request failed' };
  }
}

// -----------------------------------------------------------------------------
// Groq call (OpenAI-compatible API — optional enhancement)
// -----------------------------------------------------------------------------

async function callGroq(
  apiKey: string,
  systemPrompt: string,
  messages: { role: string; content: string }[],
  model?: string,
): Promise<{ success: boolean; response?: string; error?: string }> {
  const chatMessages: { role: string; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
  ];

  const models = model ? [model] : ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];

  for (const m of models) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: m,
          messages: chatMessages,
          temperature: 0.7,
          max_tokens: 2048,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errorMessage =
          (errorData as { error?: { message?: string } })?.error?.message ||
          `API error: ${res.status}`;
        if (res.status === 401 || res.status === 403) {
          return { success: false, error: `Groq: Key invalid (${errorMessage})` };
        }
        if (res.status === 429) {
          continue;
        }
        return { success: false, error: `Groq: ${errorMessage}` };
      }

      const data = await res.json();
      const text =
        data.choices?.[0]?.message?.content ||
        'I could not generate a response. Please try again.';
      return { success: true, response: text };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      if (msg.includes('abort')) continue;
      console.error(`Groq model ${m} error:`, msg);
      continue;
    }
  }

  return { success: false, error: 'Groq: All models failed' };
}

// -----------------------------------------------------------------------------
// OpenRouter call (optional enhancement)
// -----------------------------------------------------------------------------

const OPENROUTER_MODELS = [
  'deepseek/deepseek-v4-flash:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-nano-9b-v2:free',
];

async function callOpenRouter(
  apiKey: string,
  systemPrompt: string,
  messages: { role: string; content: string }[],
): Promise<{ success: boolean; response?: string; error?: string }> {
  const chatMessages: { role: string; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
  ];

  const errors: string[] = [];

  for (const model of OPENROUTER_MODELS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);

      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://weight-pro.app',
          'X-Title': 'WEIGHT PRO',
        },
        body: JSON.stringify({
          model,
          messages: chatMessages,
          temperature: 0.7,
          max_tokens: 2048,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errObj = errorData as { error?: { message?: string }; message?: string };
        const errorMessage = errObj?.error?.message || errObj?.message || `API error: ${res.status}`;
        errors.push(`${model}: ${errorMessage}`);

        if (res.status === 401 || res.status === 402 || res.status === 403) {
          return { success: false, error: `OpenRouter: ${errorMessage}` };
        }
        continue;
      }

      const data = await res.json();
      const text =
        data.choices?.[0]?.message?.content ||
        'I could not generate a response. Please try again.';
      return { success: true, response: text };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`${model}: ${msg}`);
      continue;
    }
  }

  return { success: false, error: `OpenRouter: All models failed — ${errors.join('; ')}` };
}

// -----------------------------------------------------------------------------
// Gemini call (optional enhancement)
// -----------------------------------------------------------------------------

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  messages: { role: string; content: string }[],
): Promise<{ success: boolean; response?: string; error?: string }> {
  const contents: { role: string; parts: { text: string }[] }[] = [];

  for (const msg of messages) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    });
  }

  const models = ['gemini-2.0-flash', 'gemini-1.5-flash-latest'];
  const errors: string[] = [];

  for (const model of models) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const res = await fetch(geminiUrl, {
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

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errObj = errorData as { error?: { message?: string; status?: string } };
        const errorMessage = errObj?.error?.message || `API error: ${res.status}`;
        const errorStatus = errObj?.error?.status;
        errors.push(`Gemini ${model}: ${errorMessage}`);

        if (res.status === 429 || errorStatus === 'RESOURCE_EXHAUSTED') {
          continue;
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          return { success: false, error: `Gemini: ${errorMessage}` };
        }
        continue;
      }

      const data = await res.json();
      const text =
        data.candidates?.[0]?.content?.parts?.[0]?.text ||
        'I could not generate a response. Please try again.';
      return { success: true, response: text };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`Gemini ${model}: ${msg}`);
      continue;
    }
  }

  return { success: false, error: `Gemini: All models failed — ${errors.join('; ')}` };
}

// -----------------------------------------------------------------------------
// Main POST handler
// GLM is always tried FIRST. External APIs are only used when specifically
// requested via the `provider` parameter.
// -----------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { messages, type, userContext } = body;

    const groqApiKey: string = body.groqApiKey || '';
    const geminiApiKey: string = body.geminiApiKey || '';
    const openRouterApiKey: string = body.openRouterApiKey || '';
    const provider: string = body.provider || '';

    // Build the system prompt with user context
    const systemPrompt = buildSystemPrompt(userContext as Record<string, unknown> | undefined);

    // Prepare the conversation messages (last 10 for context window)
    const recentMessages: { role: string; content: string }[] = [];
    if (messages && Array.isArray(messages)) {
      const slice = messages.slice(-10);
      for (const msg of slice) {
        recentMessages.push({ role: msg.role, content: msg.content });
      }
    }

    // --- If a specific external provider is requested, try it then fall back to GLM ---
    if (provider === 'groq' && groqApiKey) {
      const groqResult = await callGroq(groqApiKey, systemPrompt, recentMessages, body.model);
      if (groqResult.success) {
        return NextResponse.json({ success: true, response: groqResult.response, provider: 'groq', type });
      }
      console.warn('Groq failed, using GLM fallback:', groqResult.error);
      const glmResult = await callGLM(systemPrompt, recentMessages);
      if (glmResult.success) {
        return NextResponse.json({ success: true, response: glmResult.response, provider: 'glm', type, fallback: true });
      }
      return NextResponse.json({ success: false, error: groqResult.error }, { status: 502 });
    }

    if (provider === 'openrouter' && openRouterApiKey) {
      const orResult = await callOpenRouter(openRouterApiKey, systemPrompt, recentMessages);
      if (orResult.success) {
        return NextResponse.json({ success: true, response: orResult.response, provider: 'openrouter', type });
      }
      console.warn('OpenRouter failed, using GLM fallback:', orResult.error);
      const glmResult = await callGLM(systemPrompt, recentMessages);
      if (glmResult.success) {
        return NextResponse.json({ success: true, response: glmResult.response, provider: 'glm', type, fallback: true });
      }
      return NextResponse.json({ success: false, error: orResult.error }, { status: 502 });
    }

    if (provider === 'gemini' && geminiApiKey) {
      const geminiResult = await callGemini(geminiApiKey, systemPrompt, recentMessages);
      if (geminiResult.success) {
        return NextResponse.json({ success: true, response: geminiResult.response, provider: 'gemini', type });
      }
      console.warn('Gemini failed, using GLM fallback:', geminiResult.error);
      const glmResult = await callGLM(systemPrompt, recentMessages);
      if (glmResult.success) {
        return NextResponse.json({ success: true, response: glmResult.response, provider: 'glm', type, fallback: true });
      }
      return NextResponse.json({ success: false, error: geminiResult.error }, { status: 502 });
    }

    // --- DEFAULT: Use GLM (always works, no API key needed) ---
    // This is the primary path for all AI requests.
    const glmResult = await callGLM(systemPrompt, recentMessages);
    if (glmResult.success) {
      return NextResponse.json({ success: true, response: glmResult.response, provider: 'glm', type });
    }

    // GLM failed (very rare) — try external APIs as fallback
    console.warn('GLM failed (unusual), trying external APIs...');

    if (groqApiKey) {
      const groqResult = await callGroq(groqApiKey, systemPrompt, recentMessages, body.model);
      if (groqResult.success) {
        return NextResponse.json({ success: true, response: groqResult.response, provider: 'groq', type });
      }
    }

    if (openRouterApiKey) {
      const orResult = await callOpenRouter(openRouterApiKey, systemPrompt, recentMessages);
      if (orResult.success) {
        return NextResponse.json({ success: true, response: orResult.response, provider: 'openrouter', type });
      }
    }

    if (geminiApiKey) {
      const geminiResult = await callGemini(geminiApiKey, systemPrompt, recentMessages);
      if (geminiResult.success) {
        return NextResponse.json({ success: true, response: geminiResult.response, provider: 'gemini', type });
      }
    }

    // All providers failed
    return NextResponse.json(
      {
        success: false,
        error: 'All AI providers failed. Please check your internet connection and try again.',
      },
      { status: 502 },
    );
  } catch (error) {
    console.error('AI Route Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get AI response. Please try again.' },
      { status: 500 },
    );
  }
}

// -----------------------------------------------------------------------------
// GET — health check
// -----------------------------------------------------------------------------

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    message: 'WEIGHT PRO AI endpoint is running. GLM (primary, always free) is available. External APIs (Groq, Gemini, OpenRouter) are optional enhancements.',
  });
}
