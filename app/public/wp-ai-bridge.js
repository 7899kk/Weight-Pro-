// =============================================================================
// WEIGHT PRO — APK AI bridge (plain JS, injected into the exported HTML)
// =============================================================================
// The APK is a static export: requests to /api/... return HTML instead of
// JSON because there is no server. This bridge intercepts those calls and
// answers them directly from the device:
//
//   POST /api/ai              chat / tips / weekly summaries
//   POST /api/ai/glm          AI food estimates ("Ask AI to Estimate")
//   POST /api/food-photo      food photo nutrition (vision models)
//   GET  /api/barcode         Open Food Facts lookup (+ AI estimate fallback)
//   GET  /api/ai/{provider}   Settings -> AI Keys "Test" buttons
//
// Keys used, in priority order:
//   1. Keys sent by the app in the request body (Settings -> AI Keys)
//   2. Keys saved in localStorage
//   3. The built-in key baked in at build time (GitHub secrets -> placeholders
//      below are replaced by android/make-export.sh during the APK build)
//
// Real JSON responses from a real server are passed through untouched, so
// web deployments keep using /api/ai and GLM exactly as before.
// =============================================================================

(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  if (window.__WP_AI_BRIDGE__) return;
  window.__WP_AI_BRIDGE__ = true;

  // No built-in keys. The APK ships key-free; the user adds a key in the app
  // (Settings -> AI, passcode protected). The key stays on the phone.
  // open.bigmodel.cn and api.z.ai are the Zhipu (GLM) API hosts (China and
  // international) for the free glm-4-flash / glm-4v-flash models.
  var BUILTIN = { groq: '', gemini: '', openrouter: '', glm: '' };

  function providerOf(key) {
    if (!key) return '';
    key = String(key).trim();
    if (key.indexOf('gsk_') === 0) return 'groq';
    if (key.indexOf('AIza') === 0) return 'gemini';
    if (key.indexOf('sk-or-') === 0) return 'openrouter';
    // GLM / Zhipu (bigmodel.cn / z.ai) keys look like "id.secret"
    if (/^[A-Za-z0-9]{12,}\.[A-Za-z0-9]{8,}$/.test(key)) return 'glm';
    return '';
  }

  var SYSTEM_PROMPT =
    'You are WEIGHT PRO AI, an expert health and nutrition assistant specialized in Indian cuisine and lifestyle. You help users with:\n' +
    '- Diet recommendations based on health conditions, goals, and dietary preferences\n' +
    '- Calorie and macro estimates for foods\n' +
    '- Meal planning with Indian food options\n' +
    '- Exercise and fitness guidance\n' +
    '- Health insights based on tracked data\n' +
    '- Weight management strategies\n\n' +
    "Always consider the user's health conditions, dietary preferences, allergies, BMI, weight goals, and activity level.\n" +
    'Give practical, actionable advice. Use Indian food references when relevant. Be concise but thorough.\n\n' +
    'For food estimation requests, respond in this JSON format:\n' +
    '{"name":"Food Name","caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0,"fiberPer100g":0,"sugarPer100g":0,"confidence":"high/medium/low","note":"any note"}\n\n' +
    'For recipe decoder requests, respond in this JSON format:\n' +
    '{"recipeName":"Name","ingredients":[{"name":"ingredient","quantity":"amount","calories":0}],"totalCalories":0,"servings":1}\n\n' +
    'For meal plan requests, list meals with exact portions and calories.\n' +
    'For health tips, keep them under 2 sentences and make them personalized.';

  var ESTIMATE_PROMPT = function (what) {
    return (
      'You are a food nutrition expert. Estimate the nutritional values per 100g for ' + what + '\n' +
      'Respond ONLY with valid JSON in this exact format (no markdown, no extra text):\n' +
      '{"caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0}\n\n' +
      'Use realistic values for typical Indian preparation when relevant.'
    );
  };

  var VISION_PROMPT =
    'You are a food nutrition expert. Look at the food in this photo and estimate its nutrition.\n\n' +
    'Reply with ONLY valid JSON, no markdown, exactly this shape:\n' +
    '{"foodName":"","description":"","estimatedServingSize":"100g","caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0,"fiberPer100g":0,"sugarPer100g":0,"sodiumPer100g":0,"totalCalories":0,"confidence":"medium","ingredients":[],"healthNotes":"","isIndianFood":false}\n\n' +
    'Rules:\n' +
    '- foodName: the dish name, as specific as you can (for Indian dishes use the usual Indian name).\n' +
    '- caloriesPer100g and the macros are per 100 g of the food as cooked and served.\n' +
    '- totalCalories: calories in the whole portion you see in the photo.\n' +
    '- estimatedServingSize: the portion in the photo, for example "250 g" or "1 plate (300 g)".\n' +
    '- confidence: "high" if the dish is clearly visible, "medium" or "low" otherwise.\n' +
    '- isIndianFood: true for Indian dishes.';

  var PHOTO_DAILY_LIMIT = 30;
  var PHOTO_USAGE_KEY = 'wp_photo_usage_v1';

  function storedKeys() {
    try {
      var raw = localStorage.getItem('healthtracker_apiKeys');
      if (!raw) return {};
      var p = JSON.parse(raw);
      var one = String(p.aiApiKey || '').trim();
      var guess = providerOf(one);
      return {
        groq: String(p.groqApiKey || '').trim() || (guess === 'groq' ? one : ''),
        gemini: String(p.geminiApiKey || '').trim() || (guess === 'gemini' ? one : ''),
        openrouter: String(p.openRouterApiKey || '').trim() || (guess === 'openrouter' ? one : ''),
        glm: String(p.glmApiKey || '').trim() || (guess === 'glm' ? one : '')
      };
    } catch (e) {
      return {};
    }
  }

  function userContextSuffix(ctx) {
    if (!ctx) return '';
    var lines = [
      'Name: ' + (ctx.name || 'User'),
      'Age: ' + (ctx.age || 'N/A') + ', Gender: ' + (ctx.gender || 'N/A'),
      'Height: ' + (ctx.height || 'N/A') + 'cm, Weight: ' + (ctx.weight || 'N/A') + 'kg',
      'BMI: ' + (ctx.bmi || 'N/A') + ' (' + (ctx.bmiCategory || 'N/A') + ')',
      'Target Weight: ' + (ctx.targetWeight || 'N/A') + 'kg',
      'Activity Level: ' + (ctx.activityLevel || 'N/A'),
      'Goal: ' + (ctx.goal || 'N/A'),
      'Dietary Preference: ' + (ctx.dietaryPreference || 'N/A'),
      'Allergies: ' + (Array.isArray(ctx.allergies) ? ctx.allergies.join(', ') : 'None'),
      'Health Conditions: ' + (ctx.healthConditions || 'None'),
      'Daily Calorie Goal: ' + (ctx.calorieGoal || 'N/A'),
      "Today's Calories Eaten: " + (ctx.caloriesEaten || 0),
      "Today's Calories Remaining: " + (ctx.caloriesRemaining || 'N/A'),
      "Today's Steps: " + (ctx.steps || 0),
      "Today's Water: " + (ctx.waterMl || 0) + 'ml',
      "Today's Sleep: " + (ctx.sleepHours || 'N/A') + ' hours'
    ];
    return '\n\nCURRENT USER CONTEXT:\n- ' + lines.join('\n- ');
  }

  function keysFor(body) {
    var stored = storedKeys();
    var fromBody = String((body && (body.aiApiKey || body.apiKey)) || '').trim();
    var guess = providerOf(fromBody);
    function pick(v, s, b) {
      var val = (body && body[v]) || s || b || '';
      return String(val || '').trim();
    }
    return {
      groq: fromBody && guess === 'groq' ? fromBody : pick('groqApiKey', stored.groq, BUILTIN.groq),
      gemini: fromBody && guess === 'gemini' ? fromBody : pick('geminiApiKey', stored.gemini, BUILTIN.gemini),
      openrouter: fromBody && guess === 'openrouter' ? fromBody : pick('openRouterApiKey', stored.openrouter, BUILTIN.openrouter),
      glm: fromBody && guess === 'glm' ? fromBody : pick('glmApiKey', stored.glm, BUILTIN.glm)
    };
  }

  // ---------------------------------------------------------------------------
  // Daily quota memory — when a provider answers "limit reached", remember it
  // for the rest of the day so we do not waste a request on it again.
  // ---------------------------------------------------------------------------
  var EXHAUST_KEY = 'wp_ai_exhausted_v1';

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function exhaustionMap() {
    try {
      var raw = localStorage.getItem(EXHAUST_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && p.date === todayStr() && p.providers) return p.providers;
      }
    } catch (e) { /* ignore */ }
    return {};
  }

  function markExhausted(name) {
    try {
      localStorage.setItem(EXHAUST_KEY, JSON.stringify({ date: todayStr(), providers: Object.assign(exhaustionMap(), (function () { var o = {}; o[name] = true; return o; })()) }));
    } catch (e) { /* ignore */ }
  }

  function isExhausted(name) {
    return exhaustionMap()[name] === true;
  }

  // Does this failed attempt look like "quota / limit used up"?
  function quotaLike(status, msg) {
    if (status === 429 || status === 402) return true;
    return /quota|rate.?limit|limit reached|exceeded|billing|insufficient|credit|usage limit|too many request/i.test(String(msg || ''));
  }

  function json(data, status) {
    return new Response(JSON.stringify(data), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  function withTimeout(ms) {
    var c = new AbortController();
    var t = setTimeout(function () {
      try { c.abort(); } catch (e) { /* ignore */ }
    }, ms);
    return { signal: c.signal, done: function () { clearTimeout(t); } };
  }

  function chatMessagesFor(body) {
    var msgs = (body && Array.isArray(body.messages) ? body.messages : []).slice(-10);
    var turns = msgs.map(function (m) {
      return { role: m && m.role === 'assistant' ? 'assistant' : 'user', content: String((m && m.content) || '') };
    });
    var sys = SYSTEM_PROMPT + userContextSuffix(body && body.userContext);
    return { sys: sys, turns: turns };
  }

  // ===========================================================================
  // Text chat providers
  // ===========================================================================

  async function callGroq(key, sys, turns, opts) {
    opts = opts || {};
    var t = withTimeout(opts.timeoutMs || 25000);
    try {
      var payload = {
        model: opts.model || 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: sys }].concat(turns),
        temperature: opts.temperature != null ? opts.temperature : 0.7,
        max_tokens: opts.maxTokens || 2048
      };
      if (opts.jsonMode) payload.response_format = { type: 'json_object' };
      var res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify(payload),
        signal: t.signal
      });
      t.done();
      if (!res.ok) {
        var d = await res.json().catch(function () { return {}; });
        return { ok: false, status: res.status, error: (d && d.error && d.error.message) || ('HTTP ' + res.status) };
      }
      var data = await res.json();
      var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      return text ? { ok: true, text: text } : { ok: false, error: 'Empty response' };
    } catch (e) {
      t.done();
      return { ok: false, error: e && e.message ? e.message : 'Network error' };
    }
  }

  async function callGemini(key, sys, turns, opts) {
    opts = opts || {};
    var contents = turns.map(function (m) {
      return { role: m.role === 'assistant' ? 'model' : 'user', parts: m.__parts || [{ text: m.content }] };
    });
    var t = withTimeout(opts.timeoutMs || 25000);
    try {
      var res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + (opts.model || 'gemini-2.0-flash') +
          ':generateContent?key=' + encodeURIComponent(key),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: contents,
            systemInstruction: { parts: [{ text: sys }] },
            generationConfig: {
              temperature: opts.temperature != null ? opts.temperature : 0.7,
              maxOutputTokens: opts.maxTokens || 2048
            }
          }),
          signal: t.signal
        }
      );
      t.done();
      if (!res.ok) {
        var d = await res.json().catch(function () { return {}; });
        return { ok: false, status: res.status, error: (d && d.error && d.error.message) || ('HTTP ' + res.status) };
      }
      var data = await res.json();
      var parts =
        data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      var text = '';
      if (Array.isArray(parts)) {
        text = parts
          .map(function (p) { return (p && p.text) || ''; })
          .join('');
      }
      return text ? { ok: true, text: text } : { ok: false, error: 'Empty response' };
    } catch (e) {
      t.done();
      return { ok: false, error: e && e.message ? e.message : 'Network error' };
    }
  }

  async function callOpenRouter(key, sys, turns, opts) {
    opts = opts || {};
    var t = withTimeout(opts.timeoutMs || 25000);
    try {
      var res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + key,
          'HTTP-Referer': 'https://weight-pro.app',
          'X-Title': 'WEIGHT PRO'
        },
        body: JSON.stringify({
          model: opts.model || 'deepseek/deepseek-v4-flash:free',
          messages: [{ role: 'system', content: sys }].concat(turns),
          temperature: opts.temperature != null ? opts.temperature : 0.7,
          max_tokens: opts.maxTokens || 2048
        }),
        signal: t.signal
      });
      t.done();
      if (!res.ok) {
        var d = await res.json().catch(function () { return {}; });
        var msg = (d && d.error && d.error.message) || (d && d.message) || ('HTTP ' + res.status);
        return { ok: false, status: res.status, error: msg };
      }
      var data = await res.json();
      var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      return text ? { ok: true, text: text } : { ok: false, error: 'Empty response' };
    } catch (e) {
      t.done();
      return { ok: false, error: e && e.message ? e.message : 'Network error' };
    }
  }

  // ---------------------------------------------------------------------------
  // GLM (Zhipu) — free flash tier. Keys work on both open.bigmodel.cn (China)
  // and api.z.ai (international); try both hosts.
  // ---------------------------------------------------------------------------

  var GLM_HOSTS = ['https://open.bigmodel.cn/api/paas/v4', 'https://api.z.ai/api/paas/v4'];

  async function callGlm(key, sys, turns, opts) {
    opts = opts || {};
    var last = { ok: false, error: 'Network error' };
    for (var h = 0; h < GLM_HOSTS.length; h++) {
      var t = withTimeout(opts.timeoutMs || 25000);
      try {
        var payload = {
          model: opts.model || 'glm-4-flash',
          messages: [{ role: 'system', content: sys }].concat(turns),
          temperature: opts.temperature != null ? opts.temperature : 0.7,
          max_tokens: opts.maxTokens || 2048
        };
        if (opts.jsonMode) payload.response_format = { type: 'json_object' };
        var res = await fetch(GLM_HOSTS[h] + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify(payload),
          signal: t.signal
        });
        t.done();
        if (!res.ok) {
          var d = await res.json().catch(function () { return {}; });
          last = { ok: false, status: res.status, error: (d && d.error && d.error.message) || ('HTTP ' + res.status) };
          if (res.status === 401 || res.status === 404) continue; // try the other host
          return last;
        }
        var data = await res.json();
        var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (Array.isArray(text)) text = text.map(function (p) { return (p && p.text) || ''; }).join('');
        return text ? { ok: true, text: text } : { ok: false, error: 'Empty response' };
      } catch (e) {
        t.done();
        last = { ok: false, error: e && e.message ? e.message : 'Network error' };
      }
    }
    return last;
  }

  // ---------------------------------------------------------------------------
  // Chat with whichever providers have keys (preferred provider first)
  // ---------------------------------------------------------------------------

  async function directChat(body) {
    var keys = keysFor(body);
    var anyKey = keys.groq || keys.gemini || keys.openrouter || keys.glm;
    if (!anyKey) {
      return json({
        success: false,
        noKeys: true,
        error:
          'No AI key yet. Open Settings -> AI -> enter your passcode and paste a free key. Groq: console.groq.com (starts with gsk_). GLM: open.bigmodel.cn (looks like id.secret). Any key you paste is detected automatically.'
      });
    }

    var _c = chatMessagesFor(body);
    var sys = _c.sys;
    var turns = _c.turns;
    var preferred = String((body && body.provider) || '').toLowerCase();

    var plan = [];
    function add(name, key, fn) {
      if (!key) return;
      if (isExhausted(name)) return; // used up today — skip quietly
      for (var i = 0; i < plan.length; i++) {
        if (plan[i].name === name) return;
      }
      plan.push({ name: name, key: key, fn: fn });
    }
    if (preferred === 'glm') add('glm', keys.glm, function (k) { return callGlm(k, sys, turns); });
    if (preferred === 'groq') add('groq', keys.groq, function (k) { return callGroq(k, sys, turns); });
    if (preferred === 'gemini') add('gemini', keys.gemini, function (k) { return callGemini(k, sys, turns); });
    if (preferred === 'openrouter') add('openrouter', keys.openrouter, function (k) { return callOpenRouter(k, sys, turns); });
    add('glm', keys.glm, function (k) { return callGlm(k, sys, turns); });
    add('groq', keys.groq, function (k) { return callGroq(k, sys, turns); });
    add('gemini', keys.gemini, function (k) { return callGemini(k, sys, turns); });
    add('openrouter', keys.openrouter, function (k) { return callOpenRouter(k, sys, turns); });

    if (!plan.length) {
      // every provider with a key is marked exhausted today
      return json({
        success: false,
        exhausted: true,
        error:
          'AI will not work today — all your AI providers have used up their free limit. Limits reset tomorrow (Groq resets at midnight UTC, GLM and Gemini at midnight China/Pacific time). Add one more provider key in Settings -> AI if you want to keep going today.'
      });
    }

    var errors = [];
    var exhausted = [];
    for (var i = 0; i < plan.length; i++) {
      var attempt = plan[i];
      var res = await attempt.fn(attempt.key);
      if (res.ok) {
        return json({ success: true, response: res.text, provider: attempt.name, type: body && body.type });
      }
      if (res.status === 401 || /invalid api key|api key not valid|unauthorized/i.test(String(res.error || ''))) {
        errors.push(attempt.name + ': key rejected — check it in Settings -> AI');
      } else if (quotaLike(res.status, res.error)) {
        markExhausted(attempt.name);
        exhausted.push(attempt.name);
        errors.push(attempt.name + ': daily limit used up');
      } else {
        errors.push(attempt.name + ': ' + (res.error || 'failed'));
      }
    }

    if (exhausted.length) {
      var othersLeft = plan.length > exhausted.length;
      if (!othersLeft) {
        return json({
          success: false,
          exhausted: true,
          error:
            'AI will not work today — all your AI providers have used up their free limit. Limits reset tomorrow. Add one more provider key in Settings -> AI if you want to keep going today.'
        });
      }
      return json({
        success: false,
        error:
          'Some AI providers hit their limit today (' +
          exhausted.join(', ') +
          '). The others did not answer either: ' +
          errors.join('; ')
      });
    }
    return json({
      success: false,
      error: 'AI is not responding right now. Check your internet and try again. (' + errors.join('; ') + ')'
    });
  }

  // ---------------------------------------------------------------------------
  // Simple JSON estimate (barcode fallback / product nutrition)
  // ---------------------------------------------------------------------------

  async function estimateJson(keys, what) {
    var turns = [{ role: 'user', content: ESTIMATE_PROMPT(what) }];
    var sys = 'You are a food nutrition estimation AI. Respond only with JSON.';
    if (keys.glm) {
      var z = await callGlm(keys.glm, sys, turns, { jsonMode: true, temperature: 0.3, maxTokens: 200, timeoutMs: 20000 });
      if (z.ok) return z.text;
      if (quotaLike(z.status, z.error)) markExhausted('glm');
    }
    if (keys.groq) {
      var g = await callGroq(keys.groq, sys, turns, { jsonMode: true, temperature: 0.3, maxTokens: 200, timeoutMs: 20000 });
      if (g.ok) return g.text;
      if (quotaLike(g.status, g.error)) markExhausted('groq');
    }
    if (keys.gemini) {
      var m = await callGemini(keys.gemini, sys, turns, { temperature: 0.3, maxTokens: 200, timeoutMs: 20000 });
      if (m.ok) return m.text;
      if (quotaLike(m.status, m.error)) markExhausted('gemini');
    }
    if (keys.openrouter) {
      var o = await callOpenRouter(keys.openrouter, sys, turns, { temperature: 0.3, maxTokens: 200, timeoutMs: 20000 });
      if (o.ok) return o.text;
      if (quotaLike(o.status, o.error)) markExhausted('openrouter');
    }
    return null;
  }

  function extractJson(text) {
    if (!text) return null;
    var raw = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try {
      return JSON.parse(raw);
    } catch (e) { /* fall through */ }
    var match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (e2) { /* fall through */ }
    }
    return null;
  }

  // ===========================================================================
  // Food photo analysis (vision)
  // ===========================================================================

  function photoUsage() {
    try {
      var raw = localStorage.getItem(PHOTO_USAGE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        var d = new Date();
        var today =
          d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        if (p.date === today) return p;
      }
    } catch (e) { /* ignore */ }
    var d2 = new Date();
    return {
      date:
        d2.getFullYear() + '-' + String(d2.getMonth() + 1).padStart(2, '0') + '-' + String(d2.getDate()).padStart(2, '0'),
      count: 0
    };
  }

  function recordPhotoScan() {
    var u = photoUsage();
    u.count += 1;
    try {
      localStorage.setItem(PHOTO_USAGE_KEY, JSON.stringify(u));
    } catch (e) { /* ignore */ }
  }

  function parseFoodJson(content) {
    var data = extractJson(content);
    if (!data) return null;
    function num(v) {
      var n = typeof v === 'string' ? parseFloat(v) : v;
      return isFinite(n) ? n : 0;
    }
    var calories = Math.round(num(data.caloriesPer100g));
    if (calories <= 0) return null;
    var confidenceRaw = String(data.confidence || 'medium').toLowerCase();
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
      confidence: confidenceRaw.indexOf('h') === 0 ? 'high' : confidenceRaw.indexOf('l') === 0 ? 'low' : 'medium',
      ingredients: Array.isArray(data.ingredients) ? data.ingredients.map(String) : [],
      healthNotes: String(data.healthNotes || ''),
      isIndianFood: Boolean(data.isIndianFood),
      provider: 'ai-vision'
    };
  }

  var GROQ_VISION_HINTS = /vision|scout|maverick|llava|pixtral|qwen3\.8|qwen.*vl|gemma.*vision|llama-4|spark/i;
  var GROQ_VISION_FALLBACK = [
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'qwen/qwen3.8-27b',
    'meta-models/muse-spark-open'
  ];
  var GEMINI_VISION_FALLBACK = [
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite'
  ];

  async function groqVisionModels(key) {
    try {
      var res = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: 'Bearer ' + key }
      });
      if (res.ok) {
        var data = await res.json();
        var ids = (data && data.data ? data.data : [])
          .map(function (m) { return m && m.active === false ? '' : String((m && m.id) || ''); })
          .filter(Boolean);
        var vision = ids.filter(function (id) { return GROQ_VISION_HINTS.test(id); });
        var ordered = vision.concat(GROQ_VISION_FALLBACK.filter(function (m) { return vision.indexOf(m) < 0; }));
        if (ordered.length) return ordered.slice(0, 5);
      }
    } catch (e) { /* fall back */ }
    return GROQ_VISION_FALLBACK;
  }

  async function geminiVisionModels(key) {
    try {
      var res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' + encodeURIComponent(key)
      );
      if (res.ok) {
        var data = await res.json();
        var names = (data && data.models ? data.models : [])
          .filter(function (m) {
            return (
              Array.isArray(m.supportedGenerationMethods) &&
              m.supportedGenerationMethods.indexOf('generateContent') >= 0
            );
          })
          .map(function (m) { return String((m && m.name) || '').replace(/^models\//, ''); })
          .filter(function (n) {
            return /flash/i.test(n) && !/image|tts|audio|live|embedding|vision/i.test(n);
          });
        var lite = names.filter(function (n) { return /lite/i.test(n); });
        var other = names.filter(function (n) { return !/lite/i.test(n); });
        var ordered = lite.slice(0, 4).concat(other.slice(0, 4));
        if (ordered.length) return ordered;
      }
    } catch (e) { /* fall back */ }
    return GEMINI_VISION_FALLBACK;
  }

  async function groqVision(key, model, imageDataUrl) {
    var t = withTimeout(30000);
    try {
      var res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model: model,
          temperature: 0.2,
          max_tokens: 1024,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: VISION_PROMPT },
                { type: 'image_url', image_url: { url: imageDataUrl } }
              ]
            }
          ]
        }),
        signal: t.signal
      });
      t.done();
      if (!res.ok) {
        var d = await res.json().catch(function () { return {}; });
        return { ok: false, status: res.status, error: (d && d.error && d.error.message) || ('HTTP ' + res.status) };
      }
      var data = await res.json();
      var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      return text ? { ok: true, text: text } : { ok: false, error: 'Empty response' };
    } catch (e) {
      t.done();
      return { ok: false, error: e && e.message ? e.message : 'Network error' };
    }
  }

  async function geminiVision(key, model, imageDataUrl) {
    var mimeMatch = String(imageDataUrl).match(/^data:(image\/[\w+.-]+);base64,/);
    var mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    var base64 = String(imageDataUrl).replace(/^data:image\/[\w+.-]+;base64,/, '');
    var t = withTimeout(30000);
    try {
      var res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' +
          encodeURIComponent(key),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: VISION_PROMPT }, { inline_data: { mime_type: mimeType, data: base64 } }]
              }
            ],
            generationConfig: { temperature: 0.2, maxOutputTokens: 1024 }
          }),
          signal: t.signal
        }
      );
      t.done();
      if (!res.ok) {
        var d = await res.json().catch(function () { return {}; });
        return { ok: false, status: res.status, error: (d && d.error && d.error.message) || ('HTTP ' + res.status) };
      }
      var data = await res.json();
      var parts =
        data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
      var text = '';
      if (Array.isArray(parts)) {
        text = parts
          .map(function (p) { return (p && p.text) || ''; })
          .join('');
      }
      return text ? { ok: true, text: text } : { ok: false, error: 'Empty response' };
    } catch (e) {
      t.done();
      return { ok: false, error: e && e.message ? e.message : 'Network error' };
    }
  }

  // GLM vision — glm-4v-flash (free). OpenAI-style image_url content parts.
  async function glmVision(key, image) {
    for (var h = 0; h < GLM_HOSTS.length; h++) {
      var t = withTimeout(45000);
      try {
        var res = await fetch(GLM_HOSTS[h] + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify({
            model: 'glm-4v-flash',
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: VISION_PROMPT },
                  { type: 'image_url', image_url: { url: image } }
                ]
              }
            ],
            temperature: 0.2,
            max_tokens: 900
          }),
          signal: t.signal
        });
        t.done();
        if (!res.ok) {
          var d = await res.json().catch(function () { return {}; });
          var err = { ok: false, status: res.status, error: (d && d.error && d.error.message) || ('HTTP ' + res.status) };
          if (res.status === 401 || res.status === 404) continue;
          return err;
        }
        var data = await res.json();
        var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (Array.isArray(text)) text = text.map(function (p) { return (p && p.text) || ''; }).join('');
        return text ? { ok: true, text: text } : { ok: false, error: 'Empty response' };
      } catch (e) {
        t.done();
        if (h === GLM_HOSTS.length - 1) return { ok: false, error: e && e.message ? e.message : 'Network error' };
      }
    }
    return { ok: false, error: 'Network error' };
  }

  async function directFoodPhoto(body) {
    var keys = keysFor(body);
    if (!keys.groq && !keys.gemini && !keys.openrouter && !keys.glm) {
      return json({
        success: false,
        noKeys: true,
        error:
          'No AI key yet. Open Settings -> AI, paste a free key (Groq: console.groq.com, GLM: open.bigmodel.cn) and photo analysis starts working. You can also type the food name below.'
      });
    }
    if (photoUsage().count >= PHOTO_DAILY_LIMIT) {
      return json({
        success: false,
        error:
          'Daily limit reached (' + PHOTO_DAILY_LIMIT + ' photos). Try again tomorrow, or type the food name instead.'
      });
    }

    var image = String((body && body.imageBase64) || '');
    if (!image) {
      return json({ success: false, error: 'No image received. Try another photo.' });
    }
    if (image.indexOf('data:image') !== 0) {
      image = 'data:image/jpeg;base64,' + image;
    }

    var errors = [];
    var keyRejected = false;
    var quotaHit = false;

    // 1. Groq vision models first (generous free tier)
    if (keys.groq && !isExhausted('groq')) {
      var gModels = await groqVisionModels(keys.groq);
      for (var i = 0; i < gModels.length; i++) {
        var g = await groqVision(keys.groq, gModels[i], image);
        if (g.ok) {
          var gFood = parseFoodJson(g.text);
          if (gFood) {
            recordPhotoScan();
            gFood.provider = 'groq-vision (' + gModels[i] + ')';
            return json({ success: true, food: gFood, provider: gFood.provider });
          }
          errors.push('groq ' + gModels[i] + ': could not read the answer');
          continue;
        }
        errors.push('groq ' + gModels[i] + ': ' + (g.error || 'failed'));
        if (g.status === 401) { keyRejected = true; break; }
        if (quotaLike(g.status, g.error)) { markExhausted('groq'); quotaHit = true; }
      }
    }

    // 2. Gemini vision as the second try
    if (!keyRejected && keys.gemini && !isExhausted('gemini')) {
      var mModels = await geminiVisionModels(keys.gemini);
      for (var j = 0; j < mModels.length; j++) {
        var m = await geminiVision(keys.gemini, mModels[j], image);
        if (m.ok) {
          var mFood = parseFoodJson(m.text);
          if (mFood) {
            recordPhotoScan();
            mFood.provider = 'gemini-vision (' + mModels[j] + ')';
            return json({ success: true, food: mFood, provider: mFood.provider });
          }
          errors.push(mModels[j] + ': could not read the answer');
          continue;
        }
        errors.push(mModels[j] + ': ' + (m.error || 'failed'));
        if (m.status === 400 && /API key not valid|API_KEY_INVALID/i.test(m.error || '')) { keyRejected = true; break; }
        if (quotaLike(m.status, m.error)) { markExhausted('gemini'); quotaHit = true; }
      }
    }

    // 3. GLM vision (glm-4v-flash, free) as the third try
    if (!keyRejected && keys.glm && !isExhausted('glm')) {
      var v = await glmVision(keys.glm, image);
      if (v.ok) {
        var vFood = parseFoodJson(v.text);
        if (vFood) {
          recordPhotoScan();
          vFood.provider = 'glm-vision (glm-4v-flash)';
          return json({ success: true, food: vFood, provider: vFood.provider });
        }
        errors.push('glm vision: could not read the answer');
      } else {
        errors.push('glm vision: ' + (v.error || 'failed'));
        if (v.status === 401) keyRejected = true;
        if (quotaLike(v.status, v.error)) { markExhausted('glm'); quotaHit = true; }
      }
    }

    var usableLeft = ['groq', 'gemini', 'glm'].filter(function (n) {
      return keys[n] && !isExhausted(n);
    });
    var hasVisionKey = Boolean(keys.groq || keys.gemini || keys.glm);

    if ((quotaHit || (hasVisionKey && usableLeft.length === 0)) && hasVisionKey) {
      return json({
        success: false,
        exhausted: true,
        error:
          'AI will not work today — your AI providers have used up their free limit for photo analysis. It resets tomorrow, or add one more provider key in Settings -> AI. You can always type the food name below instead.'
      });
    }
    if (keyRejected) {
      return json({
        success: false,
        error:
          'The AI refused the key. Check the key in Settings -> AI Keys. A free Google AI Studio key works. You can also type the food name below.'
      });
    }
    return json({
      success: false,
      error:
        'Could not analyze this photo. Use a clear photo of the food, or type the food name below.'
    });
  }

  // ===========================================================================
  // Barcode lookup (Open Food Facts + AI estimate fallback)
  // ===========================================================================

  async function directBarcode(params) {
    var barcode = String(params.get('barcode') || '').trim();
    if (!barcode) {
      return json({ success: false, error: 'Barcode is required' }, 400);
    }
    var keys = keysFor({
      groqApiKey: params.get('groqApiKey'),
      geminiApiKey: params.get('geminiApiKey'),
      openRouterApiKey: params.get('openRouterApiKey'),
      glmApiKey: params.get('glmApiKey')
    });

    var product = null;
    try {
      var url =
        'https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(barcode) +
        '.json?fields=product_name,product_name_en,product_name_hi,brands,nutriments,serving_quantity,quantity,image_url,image_front_url,categories,countries,code,_id,status';
      var res = await fetch(url, {
        headers: { 'User-Agent': 'WEIGHT PRO-PWA/1.0 (health-tracker-app)' }
      });
      if (res.ok) {
        var data = await res.json();
        if (data && data.status !== 0 && data.product) {
          var p = data.product;
          var n = p.nutriments || {};
          var calories =
            n['energy-kcal_100g'] ||
            n['energy-kcal'] ||
            (n.energy_100g ? Math.round(n.energy_100g / 4.184) : 0);
          product = {
            name: p.product_name || p.product_name_en || p.product_name_hi || 'Unknown Product',
            brand: p.brands || '',
            barcode: barcode,
            caloriesPer100g: Math.round(calories || 0),
            proteinPer100g: Math.round((n.proteins_100g || 0) * 10) / 10,
            carbsPer100g: Math.round((n.carbohydrates_100g || 0) * 10) / 10,
            fatPer100g: Math.round((n.fat_100g || 0) * 10) / 10,
            fiberPer100g: Math.round((n.fiber_100g || 0) * 10) / 10,
            sugarPer100g: Math.round((n.sugars_100g || 0) * 10) / 10,
            sodiumPer100g: Math.round((n.sodium_100g || 0) * 10) / 10,
            servingQuantity: p.serving_quantity || p.quantity || '',
            imageUrl: p.image_url || p.image_front_url || '',
            categories: p.categories || '',
            source: 'Open Food Facts'
          };
        }
      }
    } catch (e) { /* offline or blocked — fall through to estimate */ }

    // Missing product or missing calories -> AI estimate with available keys
    if (!product || !(product.caloriesPer100g > 0)) {
      var what = product
        ? 'this packaged food product:\n- Product: ' + product.name + '\n- Brand: ' + (product.brand || 'Unknown')
        : 'this packaged food barcode: ' + barcode + ' (product name unknown — use a generic packaged snack of this barcode type)';
      var text = await estimateJson(keys, what);
      var parsed = extractJson(text);
      var cal = parsed && parsed.caloriesPer100g ? Math.round(parsed.caloriesPer100g) : 0;
      if (cal > 0) {
        if (!product) {
          product = {
            name: 'Product (' + barcode + ')',
            brand: 'Unknown — AI Estimated',
            barcode: barcode,
            caloriesPer100g: cal,
            proteinPer100g: 0,
            carbsPer100g: 0,
            fatPer100g: 0,
            fiberPer100g: 0,
            sugarPer100g: 0,
            sodiumPer100g: 0,
            servingQuantity: '',
            imageUrl: '',
            categories: '',
            source: 'AI Estimated (not in database)'
          };
        }
        product.caloriesPer100g = cal;
        if (!product.proteinPer100g && parsed.proteinPer100g) product.proteinPer100g = Math.round(parsed.proteinPer100g * 10) / 10;
        if (!product.carbsPer100g && parsed.carbsPer100g) product.carbsPer100g = Math.round(parsed.carbsPer100g * 10) / 10;
        if (!product.fatPer100g && parsed.fatPer100g) product.fatPer100g = Math.round(parsed.fatPer100g * 10) / 10;
        product.source = 'AI Estimated';
      }
    }

    if (!product) {
      return json({
        success: false,
        error: 'Product not found for barcode: ' + barcode + '. Try searching manually or add as custom food.'
      });
    }
    return json({ success: true, product: product });
  }

  // ===========================================================================
  // Settings "Test" buttons
  // ===========================================================================

  async function testKey(provider, key) {
    key = String(key || '').trim();
    var t = withTimeout(15000);
    try {
      var res;
      if (provider === 'groq') {
        if (!key) return json({ success: false, error: 'Missing key' });
        res = await fetch('https://api.groq.com/openai/v1/models', {
          headers: { Authorization: 'Bearer ' + key },
          signal: t.signal
        });
      } else if (provider === 'gemini') {
        if (!key) return json({ success: false, error: 'Missing key' });
        res = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(key),
          { signal: t.signal }
        );
      } else if (provider === 'openrouter') {
        if (!key) return json({ success: false, error: 'Missing key' });
        res = await fetch('https://openrouter.ai/api/v1/key', {
          headers: { Authorization: 'Bearer ' + key },
          signal: t.signal
        });
      } else if (provider === 'glm') {
        // Real GLM test — a tiny chat call on the free flash model.
        if (!key) return json({ success: false, error: 'Missing key' });
        var glmOk = false;
        var glmErr = '';
        for (var gh = 0; gh < GLM_HOSTS.length && !glmOk; gh++) {
          try {
            res = await fetch(GLM_HOSTS[gh] + '/chat/completions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
              body: JSON.stringify({
                model: 'glm-4-flash',
                messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
                max_tokens: 8,
                temperature: 0
              }),
              signal: t.signal
            });
            if (res.ok) glmOk = true;
            else {
              var gd = await res.json().catch(function () { return {}; });
              glmErr = (gd && gd.error && gd.error.message) || ('HTTP ' + res.status);
            }
          } catch (ge) {
            glmErr = (ge && ge.message) || 'Connection failed';
          }
        }
        t.done();
        if (glmOk) return json({ success: true, provider: 'glm' });
        var shaped = /^[A-Za-z0-9]{12,}\.[A-Za-z0-9]{8,}$/.test(key);
        return json({
          success: false,
          error:
            glmErr +
            (shaped
              ? ''
              : ' — This does not look like a GLM key. A GLM (Zhipu) key looks like "id.secret" and is free at open.bigmodel.cn (API Keys) or z.ai.')
        });
      } else {
        // GLM "test" — GLM itself runs server-side; in the APK answer with
        // whichever key is available so the button still reflects reality.
        var keys = keysFor(null);
        if (!keys.groq && !keys.gemini && !keys.openrouter) {
          return json({ success: false, error: 'GLM needs the server version; add a provider key for the APK.' });
        }
        return directChat({
          messages: [{ role: 'user', content: 'Say "AI is working!" in exactly those words.' }]
        });
      }
      t.done();
      if (res.ok) return json({ success: true, provider: provider });
      var errText = '';
      try {
        var d = await res.json();
        errText = (d && d.error && d.error.message) || '';
      } catch (e) { /* ignore */ }
      if (provider === 'groq' && String(key).indexOf('gsk_') !== 0) {
        errText =
          (errText ? errText + ' - ' : '') +
          'This does not look like a Groq key. A Groq key starts with gsk_ (free at console.groq.com). A Grok (xAI) key does not work here.';
      }
      return json({ success: false, error: errText || ('HTTP ' + res.status) });
    } catch (e) {
      t.done();
      return json({ success: false, error: (e && e.message) || 'Connection failed' });
    }
  }

  // ===========================================================================
  // The fetch interceptor
  // ===========================================================================

  var origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    var url = '';
    try {
      url = typeof input === 'string' ? input : (input && input.url) || '';
    } catch (e) {
      url = '';
    }
    var urlStr = String(url || '');
    var path = urlStr.split('?')[0];
    var method = String(
      (init && init.method) || (typeof input === 'object' && input && input.method) || 'GET'
    ).toUpperCase();

    // Key tests: GET /api/ai/{groq|gemini|openrouter|glm}?apiKey=...
    // and POST /api/ai/{provider} with JSON body { "apiKey": "..." }
    var m = path.match(/^\/api\/ai\/(groq|gemini|openrouter|glm)\/?$/);
    if (m && (method === 'GET' || method === 'POST')) {
      var qkey = '';
      try {
        var u = new URL(urlStr, window.location ? window.location.origin : 'https://weightpro.local');
        qkey = u.searchParams.get('apiKey') || '';
      } catch (e) { qkey = ''; }
      if (!qkey && method === 'POST') {
        try {
          var tb = JSON.parse(String((init && init.body) || '{}')) || {};
          qkey = String(tb.apiKey || tb.aiApiKey || '');
        } catch (e2) { qkey = ''; }
      }
      if (!qkey) {
        var fk = keysFor(null);
        qkey = m[1] === 'groq' ? fk.groq : m[1] === 'gemini' ? fk.gemini : m[1] === 'openrouter' ? fk.openrouter : fk.glm;
      }
      return testKey(m[1], qkey);
    }

    // Barcode lookup: GET /api/barcode?barcode=...&groqApiKey=...
    if (method === 'GET' && /^\/api\/barcode\/?$/.test(path)) {
      // A real server would answer with JSON — pass through if we get JSON.
      try {
        var barRes = await origFetch(input, init);
        var barCt = '';
        try {
          barCt = barRes.headers.get('content-type') || '';
        } catch (e) { barCt = ''; }
        if (barCt.indexOf('application/json') !== -1) return barRes;
      } catch (e) { /* no server — handle below */ }
      var params;
      try {
        params = new URL(urlStr, window.location ? window.location.origin : 'https://weightpro.local').searchParams;
      } catch (e2) {
        params = new URLSearchParams(urlStr.split('?')[1] || '');
      }
      return directBarcode(params);
    }

    // AI chat / tips / summaries / estimates: POST /api/ai and /api/ai/glm
    if (method === 'POST' && /^\/api\/ai(\/glm)?\/?$/.test(path)) {
      try {
        var serverRes = await origFetch(input, init);
        var ct = '';
        try {
          ct = serverRes.headers.get('content-type') || '';
        } catch (e) { ct = ''; }
        if (ct.indexOf('application/json') !== -1) return serverRes;
      } catch (e) { /* no server — handle below */ }
      var body = {};
      try {
        body = JSON.parse(String((init && init.body) || '{}'));
      } catch (e2) { body = {}; }
      return directChat(body);
    }

    // Food photo analysis: POST /api/food-photo
    if (method === 'POST' && /^\/api\/food-photo\/?$/.test(path)) {
      try {
        var photoRes = await origFetch(input, init);
        var pct = '';
        try {
          pct = photoRes.headers.get('content-type') || '';
        } catch (e) { pct = ''; }
        if (pct.indexOf('application/json') !== -1) return photoRes;
      } catch (e) { /* no server — handle below */ }
      var pbody = {};
      try {
        pbody = JSON.parse(String((init && init.body) || '{}'));
      } catch (e2) { pbody = {}; }
      return directFoodPhoto(pbody);
    }

    return origFetch(input, init);
  };

  console.log('[WP] AI bridge active (no built-in keys)');
})();
