// Applies the WEIGHT PRO code updates to the restored app source.
// Usage: node patch/apply-overlay.mjs <app-dir>
//
// 1. SettingsPage.tsx: the AI keys section becomes a locked "AI" row that
//    opens after a passcode (stored only as a djb2 hash). 5 wrong tries lock
//    the input for 60 seconds. Leaving the AI screen locks it again.
// 2. wp-ai-bridge.js: no built-in keys, one-key (aiApiKey) support, safe
//    query parsing, fallback to the saved key, GET + POST key test.
import fs from 'node:fs';
import path from 'node:path';

const appDir = process.argv[2] || 'app';

function fail(msg) {
  console.error('ERROR: ' + msg);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 1. SettingsPage.tsx
// ---------------------------------------------------------------------------
const settingsPath = path.join(appDir, 'src/components/pages/SettingsPage.tsx');
if (!fs.existsSync(settingsPath)) fail('SettingsPage.tsx not found at ' + settingsPath);
let s = fs.readFileSync(settingsPath, 'utf8');

if (!s.includes('AI_PASS_HASH')) {
  const importFrom = "  Key, Eye, EyeOff, Loader2, Zap, Bot, Scale,\n";
  const importTo = "  Key, Eye, EyeOff, Loader2, Zap, Bot, Scale, Lock,\n";
  if (s.includes(importFrom)) s = s.replace(importFrom, importTo);
  else if (!s.includes('Scale, Lock,')) fail('SettingsPage: lucide import not found');

  const stateAnchor =
    "  const [openRouterTestResult, setOpenRouterTestResult] = useState<'idle' | 'success' | 'error'>('idle');\n";
  if (!s.includes(stateAnchor)) fail('SettingsPage: state anchor not found');

  const stateAdd = stateAnchor + `
  // ===========================================================================
  // AI Section Lock (passcode gate)
  // ===========================================================================

  // Only the djb2 hash of the passcode is kept here, never the passcode.
  const AI_PASS_HASH = 2088255787;
  const [aiUnlocked, setAiUnlocked] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  const [passValue, setPassValue] = useState('');
  const [passError, setPassError] = useState('');
  const [passFails, setPassFails] = useState(0);
  const [passLockedUntil, setPassLockedUntil] = useState(0);
  const [passNow, setPassNow] = useState(Date.now());

  const passLocked = passLockedUntil > passNow;

  useEffect(() => {
    if (!passLockedUntil) return;
    const id = setInterval(() => setPassNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [passLockedUntil]);

  useEffect(() => {
    if (passLockedUntil && passNow >= passLockedUntil) {
      setPassLockedUntil(0);
      setPassFails(0);
    }
  }, [passNow, passLockedUntil]);

  const djb2Hash = (value: string) => {
    let h = 5381;
    for (let i = 0; i < value.length; i++) h = ((h * 33) + value.charCodeAt(i)) >>> 0;
    return h;
  };

  const openAiGate = useCallback(() => {
    if (aiUnlocked) {
      setAiOpen(true);
      return;
    }
    setPassValue('');
    setPassError('');
    setPassOpen(true);
  }, [aiUnlocked]);

  const handleUnlockAi = useCallback(() => {
    if (passLocked) return;
    if (djb2Hash(passValue) === AI_PASS_HASH) {
      setAiUnlocked(true);
      setAiOpen(true);
      setPassOpen(false);
      setPassValue('');
      setPassError('');
      setPassFails(0);
    } else {
      const fails = passFails + 1;
      setPassValue('');
      if (fails >= 5) {
        setPassFails(0);
        setPassLockedUntil(Date.now() + 60000);
        setPassNow(Date.now());
        setPassError('Too many tries. Wait 60 seconds.');
      } else {
        setPassFails(fails);
        setPassError('Wrong passcode');
      }
    }
  }, [passValue, passLocked, passFails]);

  const closeAiScreen = useCallback(() => {
    setAiOpen(false);
    setAiUnlocked(false);
    setPassValue('');
  }, []);
`;
  s = s.replace(stateAnchor, stateAdd);
}

if (!s.includes('{/* AI KEYS SCREEN')) {
  const startMarker = "        {/* ================================================================== */}\n        {/* API KEYS SECTION";
  const endMarker = "        {/* ================================================================== */}\n        {/* GOALS SECTION";
  const i = s.indexOf(startMarker);
  const j = s.indexOf(endMarker);
  if (i < 0 || j < 0 || j < i) fail('SettingsPage: API KEYS / GOALS markers not found');
  const origBlock = s.slice(i, j);
  const cardStart = origBlock.indexOf('        <Card>');
  if (cardStart < 0) fail('SettingsPage: AI card not found');
  const card = origBlock.slice(cardStart).replace(/\s+$/, '\n');
  if (!card.includes('</Card>')) fail('SettingsPage: AI card end not found');

  const newBlock = `        {/* ================================================================== */}
        {/* AI SECTION — one locked row; opens the AI screen after the passcode */}
        {/* ================================================================== */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#6366f1]" />
              AI
            </CardTitle>
            <CardDescription className="text-xs">
              AI key, engine and status. Protected with your passcode.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <button
              onClick={openAiGate}
              className="w-full flex items-center justify-between rounded-xl border border-indigo-100 dark:border-gray-800 bg-white/70 dark:bg-gray-900/60 px-4 py-3 transition active:scale-[0.99] hover:border-indigo-200 dark:hover:border-gray-700"
              aria-label="Open AI settings"
            >
              <span className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md shadow-indigo-500/20">
                  <Bot className="w-5 h-5 text-white" />
                </span>
                <span className="text-left">
                  <span className="block text-sm font-semibold text-gray-900 dark:text-white">AI</span>
                  <span className="block text-[11px] text-muted-foreground flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Tap to unlock
                  </span>
                </span>
              </span>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          </CardContent>
        </Card>

        {/* AI passcode dialog */}
        <AlertDialog open={passOpen} onOpenChange={(o) => { setPassOpen(o); if (!o) { setPassValue(''); setPassError(''); } }}>
          <AlertDialogContent className="max-w-xs rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4 text-[#6366f1]" />
                AI is locked
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs">
                Enter your passcode to manage the AI keys.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Passcode"
              value={passValue}
              disabled={passLocked}
              onChange={(e) => { setPassValue(e.target.value); setPassError(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleUnlockAi(); } }}
            />
            {passError && <p className="text-xs text-red-500">{passError}</p>}
            {passLocked && (
              <p className="text-xs text-amber-600">
                Wait {Math.ceil((passLockedUntil - passNow) / 1000)} s before the next try.
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => { setPassOpen(false); setPassValue(''); setPassError(''); }}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction disabled={passLocked} onClick={(e) => { e.preventDefault(); handleUnlockAi(); }}>
                Unlock
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* AI KEYS SCREEN — full-screen overlay, opens after the passcode */}
        {aiOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="sticky top-0 z-10 bg-white/90 dark:bg-gray-950/90 backdrop-blur-md border-b border-indigo-100 dark:border-gray-800">
              <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
                <Button variant="ghost" size="icon" onClick={closeAiScreen} aria-label="Back to settings">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                  <h1 className="text-xl font-bold text-gray-900 dark:text-white">AI</h1>
                  <p className="text-xs text-muted-foreground">Paste, view and test your AI keys</p>
                </div>
                <Button variant="ghost" size="icon" onClick={closeAiScreen} aria-label="Lock AI settings">
                  <Lock className="h-5 w-5 text-[#6366f1]" />
                </Button>
              </div>
            </div>
            <div className="max-w-lg mx-auto px-4 pt-4 pb-24 space-y-4">
${card}            </div>
          </div>
        )}

`;
  s = s.slice(0, i) + newBlock + s.slice(j);
}
fs.writeFileSync(settingsPath, s);
console.log('SettingsPage: AI lock applied');

// ---------------------------------------------------------------------------
// 2. wp-ai-bridge.js
// ---------------------------------------------------------------------------
const bridgePath = path.join(appDir, 'public/wp-ai-bridge.js');
if (!fs.existsSync(bridgePath)) fail('wp-ai-bridge.js not found at ' + bridgePath);
let b = fs.readFileSync(bridgePath, 'utf8');

const oldBuiltin = `  // Placeholders are replaced at build time by android/make-export.sh.
  var BUILTIN = {
    groq: '__BUILTIN_GROQ_API_KEY__',
    gemini: '__BUILTIN_GEMINI_API_KEY__',
    openrouter: '__BUILTIN_OPENROUTER_API_KEY__'
  };
  Object.keys(BUILTIN).forEach(function (k) {
    if (BUILTIN[k].indexOf('__BUILTIN_') === 0) BUILTIN[k] = '';
  });
`;
const newBuiltin = `  // No built-in keys. The APK ships key-free; the user adds a key in the app
  // (Settings -> AI, passcode protected). The key stays on the phone.
  var BUILTIN = { groq: '', gemini: '', openrouter: '' };

  function providerOf(key) {
    if (!key) return '';
    if (key.indexOf('gsk_') === 0) return 'groq';
    if (key.indexOf('AIza') === 0) return 'gemini';
    if (key.indexOf('sk-or-') === 0) return 'openrouter';
    return '';
  }
`;
if (!b.includes('function providerOf(key)')) {
  if (!b.includes(oldBuiltin)) fail('bridge: BUILTIN block not found');
  b = b.replace(oldBuiltin, newBuiltin);

  const oldStored = `      var p = JSON.parse(raw);
      return {
        groq: p.groqApiKey || '',
        gemini: p.geminiApiKey || '',
        openrouter: p.openRouterApiKey || ''
      };`;
  const newStored = `      var p = JSON.parse(raw);
      var one = String(p.aiApiKey || '').trim();
      var guess = providerOf(one);
      return {
        groq: String(p.groqApiKey || '').trim() || (guess === 'groq' ? one : ''),
        gemini: String(p.geminiApiKey || '').trim() || (guess === 'gemini' ? one : ''),
        openrouter: String(p.openRouterApiKey || '').trim() || (guess === 'openrouter' ? one : '')
      };`;
  if (!b.includes(oldStored)) fail('bridge: storedKeys block not found');
  b = b.replace(oldStored, newStored);

  const oldKeysFor = `  function keysFor(body) {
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
  }`;
  const newKeysFor = `  function keysFor(body) {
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
      openrouter: fromBody && guess === 'openrouter' ? fromBody : pick('openRouterApiKey', stored.openrouter, BUILTIN.openrouter)
    };
  }`;
  if (!b.includes(oldKeysFor)) fail('bridge: keysFor block not found');
  b = b.replace(oldKeysFor, newKeysFor);

  const oldTest = `    // Key tests: GET /api/ai/{groq|gemini|openrouter|glm}?apiKey=...
    var m = path.match(/^\\/api\\/ai\\/(groq|gemini|openrouter|glm)\\/?$/);
    if (method === 'GET' && m) {
      var qkey = '';
      try {
        qkey = urlStr.split('apiKey=')[1] || '';
        if (qkey) qkey = decodeURIComponent(qkey);
      } catch (e) { qkey = ''; }
      return testKey(m[1], qkey);
    }`;
  const newTest = `    // Key tests: GET /api/ai/{groq|gemini|openrouter|glm}?apiKey=...
    // and POST /api/ai/{provider} with JSON body { "apiKey": "..." }
    var m = path.match(/^\\/api\\/ai\\/(groq|gemini|openrouter|glm)\\/?$/);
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
        qkey = m[1] === 'groq' ? fk.groq : m[1] === 'gemini' ? fk.gemini : m[1] === 'openrouter' ? fk.openrouter : '';
      }
      return testKey(m[1], qkey);
    }`;
  if (!b.includes(oldTest)) fail('bridge: key test block not found');
  b = b.replace(oldTest, newTest);

  // Clear hint when a Test fails with a key that is not a Groq key (for
  // example a Grok/xAI key pasted in the Groq field).
  const oldErr = `      var errText = '';
      try {
        var d = await res.json();
        errText = (d && d.error && d.error.message) || '';
      } catch (e) { /* ignore */ }
      return json({ success: false, error: errText || ('HTTP ' + res.status) });`;
  const newErr = `      var errText = '';
      try {
        var d = await res.json();
        errText = (d && d.error && d.error.message) || '';
      } catch (e) { /* ignore */ }
      if (provider === 'groq' && String(key).indexOf('gsk_') !== 0) {
        errText =
          (errText ? errText + ' - ' : '') +
          'This does not look like a Groq key. A Groq key starts with gsk_ (free at console.groq.com). A Grok (xAI) key does not work here.';
      }
      return json({ success: false, error: errText || ('HTTP ' + res.status) });`;
  if (!b.includes('does not look like a Groq key')) {
    if (!b.includes(oldErr)) fail('bridge: test error block not found');
    b = b.replace(oldErr, newErr);
  }

  const oldLog = `  var builtinList = ['groq', 'gemini', 'openrouter'].filter(function (k) {
    return !!BUILTIN[k];
  });
  console.log(
    '[WP] AI bridge active. Built-in keys: ' + (builtinList.length ? builtinList.join(', ') : 'none')
  );`;
  if (b.includes(oldLog)) b = b.replace(oldLog, `  console.log('[WP] AI bridge active (no built-in keys)');`);
}
if (b.includes('__BUILTIN_')) fail('bridge: placeholder key left in the bridge');
fs.writeFileSync(bridgePath, b);
console.log('bridge: hardened');
