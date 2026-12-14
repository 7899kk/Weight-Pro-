// =============================================================================
// WEIGHT PRO — APK AI bridge (plain JS, loaded before the app bundle)
// =============================================================================
// The APK is a static export: requests to /api/... return HTML instead of
// JSON because there is no server. This bridge intercepts those calls and
// answers them directly from the device using the AI providers:
//
//   1. Keys sent by the app in the request body (Settings -> AI Keys)
//   2. Keys saved in localStorage
//   3. The built-in key baked in at build time (GitHub secrets, see
//      android/make-export.sh and .github/workflows/build-apk.yml)
//
// Provider order: the requested provider (if any) -> Groq -> Gemini ->
// OpenRouter. Real JSON responses from a server are passed through untouched,
// so web deployments keep using /api/ai and GLM exactly as before.
// =============================================================================

(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  if (window.__WP_AI_BRIDGE__) return;
  window.__WP_AI_BRIDGE__ = true;

  // Placeholders are replaced at build time by android/make-export.sh.
  var BUILTIN = {
    groq: '__BUILTIN_GROQ_API_KEY__',
    gemini: '__BUILTIN_GEMINI_API_KEY__',
    openrouter: '__BUILTIN_OPENROUTER_API_KEY__'
  };
  Object.keys(BUILTIN).forEach(function (k) {
    if (BUILTIN[k].indexOf('__BUILTIN_') === 0) BUILTIN[k] = '';
  });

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

  function storedKeys() {
    try {
      var raw = localStorage.getItem('healthtracker_apiKeys');
      if (!raw) return {};
      var p = JSON.parse(raw);
      return {
        groq: p.groqApiKey || '',
        gemini: p.geminiApiKey || '',
        openrouter: p.openRouterApiKey || ''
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
    function pick(v, s, b) {
      var val = (body && body[v]) || s || b || '';
      return String(val || '').trim();
    }
    return {
      groq: pick('groqApiKey', stored.groq, BUILTIN.groq),
      gemini: pick('geminiApiKey', stored.gemini, BUILTIN.gemini),
      openrouter: pick('openRouterApiKey', stored.openrouter, BUILTIN.openrouter)
    };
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

  async function callGroq(key, sys, turns) {
    var t = withTimeout(25000);
    try {
      var res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [{ role: 'system', content: sys }].concat(turns),
          temperature: 0.7,
          max_tokens: 2048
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

  async function callGemini(key, sys, turns) {
    var contents = turns.map(function (m) {
      return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
    });
    var t = withTimeout(25000);
    try {
      var res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' +
          encodeURIComponent(key),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: contents,
            systemInstruction: { parts: [{ text: sys }] },
            generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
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

  async function callOpenRouter(key, sys, turns) {
    var t = withTimeout(25000);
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
          model: 'deepseek/deepseek-v4-flash:free',
          messages: [{ role: 'system', content: sys }].concat(turns),
          temperature: 0.7,
          max_tokens: 2048
        }),
        signal: t.signal
      });
      t.done();
      if (!res.ok) {
        var d = await res.json().catch(function () { return {}; });
        var msg =
          (d && d.error && d.error.message) || (d && d.message) || ('HTTP ' + res.status);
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

  async function directChat(body) {
    var keys = keysFor(body);
    if (!keys.groq && !keys.gemini && !keys.openrouter) {
      return json({
        success: false,
        error:
          'No AI key available. Open Settings -> AI Keys and paste a free Groq key (console.groq.com).'
      });
    }

    var _chatMessagesFor = chatMessagesFor(body);
    var sys = _chatMessagesFor.sys;
    var turns = _chatMessagesFor.turns;
    var preferred = String((body && body.provider) || '').toLowerCase();

    var plan = [];
    function add(name, key, fn) {
      if (!key) return;
      for (var i = 0; i < plan.length; i++) {
        if (plan[i].name === name) return;
      }
      plan.push({ name: name, key: key, fn: fn });
    }
    if (preferred === 'groq') add('groq', keys.groq, function (k) { return callGroq(k, sys, turns); });
    if (preferred === 'gemini') add('gemini', keys.gemini, function (k) { return callGemini(k, sys, turns); });
    if (preferred === 'openrouter') add('openrouter', keys.openrouter, function (k) { return callOpenRouter(k, sys, turns); });
    add('groq', keys.groq, function (k) { return callGroq(k, sys, turns); });
    add('gemini', keys.gemini, function (k) { return callGemini(k, sys, turns); });
    add('openrouter', keys.openrouter, function (k) { return callOpenRouter(k, sys, turns); });

    var errors = [];
    for (var i = 0; i < plan.length; i++) {
      var attempt = plan[i];
      var res = await attempt.fn(attempt.key);
      if (res.ok) {
        return json({ success: true, response: res.text, provider: attempt.name, type: body && body.type });
      }
      errors.push(attempt.name + ': ' + (res.error || 'failed'));
    }
    return json({
      success: false,
      error: 'All AI providers failed' + (errors.length ? ' (' + errors.join('; ') + ')' : '')
    });
  }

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
      } else {
        // GLM "test" — GLM itself runs server-side; in the APK answer with
        // whichever key is available so the button still reflects reality.
        var keys = keysFor(null);
        if (!keys.groq && !keys.gemini && !keys.openrouter) {
          return json({ success: false, error: 'GLM needs the server version; add a provider key for the APK.' });
        }
        var body = {
          messages: [{ role: 'user', content: 'Say "AI is working!" in exactly those words.' }]
        };
        return directChat(body);
      }
      t.done();
      if (res.ok) return json({ success: true, provider: provider });
      var errText = '';
      try {
        var d = await res.json();
        errText = (d && d.error && d.error.message) || '';
      } catch (e) { /* ignore */ }
      return json({ success: false, error: errText || ('HTTP ' + res.status) });
    } catch (e) {
      t.done();
      return json({ success: false, error: (e && e.message) || 'Connection failed' });
    }
  }

  var origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    var url = '';
    try {
      url = typeof input === 'string' ? input : (input && input.url) || '';
    } catch (e) {
      url = '';
    }
    var path = String(url || '').split('?')[0];
    var method = String((init && init.method) || (typeof input === 'object' && input && input.method) || 'GET').toUpperCase();

    // Key tests: GET /api/ai/{groq|gemini|openrouter}?apiKey=... and GET /api/ai/glm
    var m = path.match(/^\/api\/ai\/(groq|gemini|openrouter|glm)\/?$/);
    if (method === 'GET' && m) {
      var qkey = '';
      try {
        qkey = String(url).split('apiKey=')[1] || '';
        if (qkey) qkey = decodeURIComponent(qkey);
      } catch (e) { qkey = ''; }
      return testKey(m[1], qkey);
    }

    // Chat / tips / summaries / estimates: POST /api/ai and /api/ai/glm
    if (method === 'POST' && /^\/api\/ai(\/glm)?\/?$/.test(path)) {
      // A real server (web deployment) answers with JSON — pass it through.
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
      } catch (e) { body = {}; }
      return directChat(body);
    }

    return origFetch(input, init);
  };

  var builtinList = ['groq', 'gemini', 'openrouter'].filter(function (k) {
    return !!BUILTIN[k];
  });
  console.log(
    '[WP] AI bridge active. Built-in keys: ' + (builtinList.length ? builtinList.join(', ') : 'none')
  );
})();
