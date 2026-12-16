import { NextRequest, NextResponse } from 'next/server';
import ZAI from 'z-ai-web-dev-sdk';

// =============================================================================
// GLM AI Route — uses z-ai-web-dev-sdk (always available, no API key needed)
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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { messages, userContext } = body;

    // Build context-aware system prompt
    let systemPrompt = SYSTEM_PROMPT;
    if (userContext) {
      const ctx = userContext as Record<string, unknown>;
      systemPrompt += `\n\nCURRENT USER CONTEXT:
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
    }

    // Build messages array for GLM (z-ai-web-dev-sdk)
    // IMPORTANT: z-ai-web-dev-sdk uses 'assistant' role for system prompt, NOT 'system'
    const chatMessages: { role: 'assistant' | 'user'; content: string }[] = [
      { role: 'assistant', content: systemPrompt },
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

    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: chatMessages,
      thinking: { type: 'disabled' },
    });

    const text =
      completion.choices?.[0]?.message?.content ||
      'I could not generate a response. Please try again.';

    return NextResponse.json({ success: true, response: text, provider: 'glm' });
  } catch (error) {
    console.error('GLM API Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get GLM response.' },
      { status: 500 },
    );
  }
}

// Test endpoint — always available via z-ai-web-dev-sdk
export async function GET() {
  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'Say "Hello! GLM is working!" in exactly those words.' },
      ],
      thinking: { type: 'disabled' },
    });

    const text = completion.choices?.[0]?.message?.content || 'No response';
    return NextResponse.json({ success: true, response: text, provider: 'glm' });
  } catch (error) {
    console.error('GLM test error:', error);
    return NextResponse.json({ success: false, error: 'GLM connection failed' }, { status: 500 });
  }
}
