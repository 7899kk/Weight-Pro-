// =============================================================================
// Direct vision AI for the Android app (no server needed)
// =============================================================================
// The APK has no backend, so the phone calls the AI provider directly with the
// user's own free key (Settings → AI Keys).
//
// Providers, in order:
//   1. Google Gemini (free key from aistudio.google.com) — best at food.
//   2. Groq free plan (console.groq.com) — backup, ~1,000 requests a day.
//
// One photo scan = one request. The app stops the user at PHOTO_DAILY_LIMIT
// scans per day so a free key is enough.
// =============================================================================

export const PHOTO_DAILY_LIMIT = 30;

const USAGE_KEY = 'wp_photo_usage_v1';

export interface PhotoFoodResult {
  name: string;
  description: string;
  estimatedServingSize: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  sugarPer100g: number;
  sodiumPer100g: number;
  totalCalories: number;
  confidence: 'high' | 'medium' | 'low';
  ingredients: string[];
  healthNotes: string;
  isIndianFood: boolean;
  provider: string;
}

interface Usage {
  date: string;
  count: number;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getPhotoUsage(): Usage {
  try {
    const raw = localStorage.getItem(USAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Usage;
      if (parsed.date === todayKey()) return parsed;
    }
  } catch {
    /* ignore */
  }
  return { date: todayKey(), count: 0 };
}

export function remainingPhotoScans(): number {
  return Math.max(0, PHOTO_DAILY_LIMIT - getPhotoUsage().count);
}

export function recordPhotoScan(): void {
  const usage = getPhotoUsage();
  usage.count += 1;
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify(usage));
  } catch {
    /* ignore */
  }
}

// -----------------------------------------------------------------------------
// Shrink the photo before upload: faster, cheaper, fewer tokens
// -----------------------------------------------------------------------------

export function compressImageFile(file: File, maxSide = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(dataUrl);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

// -----------------------------------------------------------------------------
// Models
// -----------------------------------------------------------------------------

// Used when the model list cannot be read from Google.
const GEMINI_FALLBACK_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
];

// Groq renames and retires models often, so we also ask the API what the key
// can use and put the vision models first.
const GROQ_FALLBACK_MODELS = [
  'qwen/qwen3.8-27b',
  'meta-models/muse-spark-open',
  'meta-llama/llama-4-scout-17b-16e-instruct',
];

let cachedGroqModels: string[] | null = null;
let cachedGroqKey = '';

const GROQ_VISION_HINTS = /vision|scout|maverick|llava|pixtral|qwen3\.8|qwen.*vl|gemma.*vision|llama-4|spark/i;

async function groqModelsForKey(apiKey: string): Promise<string[]> {
  if (cachedGroqModels && cachedGroqKey === apiKey) return cachedGroqModels;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.ok) {
      const data = await res.json();
      const ids: string[] = (data?.data || [])
        .map((m: { id?: string; active?: boolean }) => (m.active === false ? '' : String(m.id || '')))
        .filter(Boolean);
      const vision = ids.filter((id) => GROQ_VISION_HINTS.test(id));
      const ordered = [...vision, ...GROQ_FALLBACK_MODELS.filter((m) => !vision.includes(m))];
      if (ordered.length) {
        cachedGroqModels = ordered.slice(0, 5);
        cachedGroqKey = apiKey;
        return cachedGroqModels;
      }
    }
  } catch {
    /* fall back to the static list */
  }
  return GROQ_FALLBACK_MODELS;
}

let cachedGeminiModels: string[] | null = null;
let cachedGeminiKey = '';

// Ask Google which models the key can use, then keep the flash models.
async function geminiModelsForKey(apiKey: string): Promise<string[]> {
  if (cachedGeminiModels && cachedGeminiKey === apiKey) return cachedGeminiModels;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(apiKey)}`,
    );
    if (res.ok) {
      const data = await res.json();
      const names: string[] = (data?.models || [])
        .filter(
          (m: { supportedGenerationMethods?: string[] }) =>
            Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes('generateContent'),
        )
        .map((m: { name?: string }) => String(m.name || '').replace(/^models\//, ''))
        .filter((n: string) => /flash/i.test(n) && !/image|tts|audio|live|embedding|vision/i.test(n));

      const lite = names.filter((n) => /lite/i.test(n));
      const other = names.filter((n) => !/lite/i.test(n));
      const ordered = [...lite.slice(0, 4), ...other.slice(0, 4)];
      if (ordered.length) {
        cachedGeminiModels = ordered;
        cachedGeminiKey = apiKey;
        return ordered;
      }
    }
  } catch {
    /* fall back to the static list */
  }
  return GEMINI_FALLBACK_MODELS;
}

const FOOD_JSON_SHAPE = `{"foodName":"","description":"","estimatedServingSize":"100g","caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0,"fiberPer100g":0,"sugarPer100g":0,"sodiumPer100g":0,"totalCalories":0,"confidence":"medium","ingredients":[],"healthNotes":"","isIndianFood":false}`;

const VISION_PROMPT = `You are a food nutrition expert. Look at the food in this photo and estimate its nutrition.

Reply with ONLY valid JSON, no markdown, exactly this shape:
${FOOD_JSON_SHAPE}

Rules:
- foodName: the dish name, as specific as you can (for Indian dishes use the usual Indian name).
- caloriesPer100g and the macros are per 100 g of the food as cooked and served.
- totalCalories: calories in the whole portion you see in the photo.
- estimatedServingSize: the portion in the photo, for example "250 g" or "1 plate (300 g)".
- confidence: "high" if the dish is clearly visible, "medium" or "low" otherwise.
- isIndianFood: true for Indian dishes.`;

const TEXT_PROMPT = (foodName: string) => `You are a food nutrition expert. Estimate the nutrition per 100 g for: "${foodName}".

Reply with ONLY valid JSON, no markdown, exactly this shape:
${FOOD_JSON_SHAPE}

Use typical Indian preparation methods when the dish is Indian. Fill realistic values.`;

// -----------------------------------------------------------------------------
// Low level calls
// -----------------------------------------------------------------------------

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}

async function callGemini(
  apiKey: string,
  model: string,
  parts: GeminiPart[],
  timeoutMs: number,
): Promise<{ ok: boolean; text?: string; status?: number; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
        }),
        signal: controller.signal,
      },
    );
    clearTimeout(timer);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const message =
        (data as { error?: { message?: string } })?.error?.message || `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: message };
    }

    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
    return { ok: true, text };
  } catch (error) {
    clearTimeout(timer);
    const msg = error instanceof Error ? error.message : 'Network error';
    return { ok: false, error: msg };
  }
}

async function callGroq(
  apiKey: string,
  model: string,
  userContent: Array<Record<string, unknown>>,
  timeoutMs: number,
): Promise<{ ok: boolean; text?: string; status?: number; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1024,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: userContent }],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const message =
        (data as { error?: { message?: string } })?.error?.message || `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: message };
    }

    const data = await res.json();
    const text: string = data?.choices?.[0]?.message?.content || '';
    return { ok: true, text };
  } catch (error) {
    clearTimeout(timer);
    const msg = error instanceof Error ? error.message : 'Network error';
    return { ok: false, error: msg };
  }
}

function parseFoodJson(content: string): PhotoFoodResult | null {
  const raw = content.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        data = JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
  }
  if (!data) return null;

  const num = (v: unknown) => {
    const n = typeof v === 'string' ? parseFloat(v) : (v as number);
    return Number.isFinite(n) ? n : 0;
  };

  const calories = Math.round(num(data.caloriesPer100g));
  if (calories <= 0) return null;

  const confidenceRaw = String(data.confidence || 'medium').toLowerCase();
  const confidence = confidenceRaw.startsWith('h')
    ? 'high'
    : confidenceRaw.startsWith('l')
      ? 'low'
      : 'medium';

  return {
    name: String(data.foodName || data.name || 'Unknown Food'),
    description: String(data.description || ''),
    estimatedServingSize: String(data.estimatedServingSize || '100g'),
    caloriesPer100g: calories,
    proteinPer100g: Math.round(num(data.proteinPer100g) * 10) / 10,
    carbsPer100g: Math.round(num(data.carbsPer100g) * 10) / 10,
    fatPer100g: Math.round(num(data.fatPer100g) * 10) / 10,
    fiberPer100g: Math.round(num(data.fiberPer100g) * 10) / 10,
    sugarPer100g: Math.round(num(data.sugarPer100g) * 10) / 10,
    sodiumPer100g: Math.round(num(data.sodiumPer100g) * 10) / 10,
    totalCalories: Math.round(num(data.totalCalories)),
    confidence,
    ingredients: Array.isArray(data.ingredients) ? (data.ingredients as string[]).map(String) : [],
    healthNotes: String(data.healthNotes || ''),
    isIndianFood: Boolean(data.isIndianFood),
    provider: 'gemini-vision',
  };
}

const NO_KEY_ERROR =
  'No AI key yet. Open Settings → AI Keys and paste your free Groq key (console.groq.com). You can also type the food name below.';

// -----------------------------------------------------------------------------
// Public: analyze a food photo on the device
// -----------------------------------------------------------------------------

export async function analyzeFoodPhotoDirect(
  imageDataUrl: string,
  geminiApiKey: string,
  groqApiKey = '',
): Promise<{ success: boolean; food?: PhotoFoodResult; error?: string }> {
  const geminiKey = (geminiApiKey || '').trim();
  const groq = (groqApiKey || '').trim();

  if (!geminiKey && !groq) {
    return { success: false, error: NO_KEY_ERROR };
  }
  if (remainingPhotoScans() <= 0) {
    return {
      success: false,
      error: `Daily limit reached (${PHOTO_DAILY_LIMIT} photos). Try again tomorrow, or type the food name instead.`,
    };
  }

  const mimeMatch = imageDataUrl.match(/^data:(image\/[\w+.-]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const base64 = imageDataUrl.replace(/^data:image\/[\w+.-]+;base64,/, '');
  const errors: string[] = [];
  let keyRejected = false;
  let quotaHit = false;

  // 1. Groq first — the main free key (1,000 requests a day).
  if (groq) {
    for (const model of await groqModelsForKey(groq)) {
      const res = await callGroq(
        groq,
        model,
        [
          { type: 'text', text: VISION_PROMPT },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
        30000,
      );

      if (!res.ok) {
        errors.push(`groq ${model}: ${res.error}`);
        if (res.status === 401) {
          keyRejected = true;
          break;
        }
        if (res.status === 429) quotaHit = true;
        continue;
      }

      const food = parseFoodJson(res.text || '');
      if (food) {
        recordPhotoScan();
        return { success: true, food: { ...food, provider: `groq-vision (${model})` } };
      }
      errors.push(`groq ${model}: could not read the answer`);
    }
  }

  // 2. Gemini as the second try, if the user has a key.
  if (geminiKey) {
    const models = await geminiModelsForKey(geminiKey);
    for (const model of models) {
      const res = await callGemini(
        geminiKey,
        model,
        [{ text: VISION_PROMPT }, { inline_data: { mime_type: mimeType, data: base64 } }],
        30000,
      );

      if (!res.ok) {
        errors.push(`${model}: ${res.error}`);
        if (res.status === 400 && /API key not valid|API_KEY_INVALID/i.test(res.error || '')) {
          keyRejected = true;
          break;
        }
        if (res.status === 403 || res.status === 429) quotaHit = true;
        continue;
      }

      const food = parseFoodJson(res.text || '');
      if (food) {
        recordPhotoScan();
        return { success: true, food: { ...food, provider: `gemini-vision (${model})` } };
      }
      errors.push(`${model}: could not read the answer`);
    }
  }

  if (quotaHit) {
    return {
      success: false,
      error:
        'The AI service says its free quota is used up for now. Wait a little, or type the food name below.',
    };
  }
  if (keyRejected) {
    return {
      success: false,
      error:
        'The AI refused the key. Check the key in Settings → AI Keys. A free Google AI Studio key works. You can also type the food name below.',
    };
  }
  if (errors.length) {
    return {
      success: false,
      error: 'Could not analyze this photo. Use a clear photo of the food, or type the food name below.',
    };
  }
  return {
    success: false,
    error: 'Could not analyze this photo. Use a clearer photo, or type the food name below.',
  };
}

// -----------------------------------------------------------------------------
// Public: estimate from a food name only (no photo, still needs a key)
// -----------------------------------------------------------------------------

export async function estimateFoodByNameDirect(
  foodName: string,
  geminiApiKey: string,
  groqApiKey = '',
): Promise<{ success: boolean; food?: PhotoFoodResult; error?: string }> {
  const geminiKey = (geminiApiKey || '').trim();
  const groq = (groqApiKey || '').trim();

  if (!geminiKey && !groq) {
    return { success: false, error: NO_KEY_ERROR };
  }

  if (groq) {
    for (const model of await groqModelsForKey(groq)) {
      const res = await callGroq(groq, model, [{ type: 'text', text: TEXT_PROMPT(foodName) }], 20000);
      if (!res.ok) continue;
      const food = parseFoodJson(res.text || '');
      if (food) {
        return { success: true, food: { ...food, provider: `groq-text (${model})` } };
      }
    }
  }

  if (geminiKey) {
    const models = await geminiModelsForKey(geminiKey);
    for (const model of models) {
      const res = await callGemini(geminiKey, model, [{ text: TEXT_PROMPT(foodName) }], 20000);
      if (!res.ok) continue;
      const food = parseFoodJson(res.text || '');
      if (food) {
        return { success: true, food: { ...food, provider: `gemini-text (${model})` } };
      }
    }
  }

  return { success: false, error: 'Could not estimate this food. Try a more specific name.' };
}
