// Applies the Vital / GLM / Aurora v3 update that was left incomplete in the
// v1.4.0 blob, plus the shell and Aurora v3 style layers.
// Usage: node patch/app/apply-vital-ui.mjs <app-dir>
//
// The v1.4.0 update was committed as base64 chunks in patch/blob/ (part-aa,
// part-ab, ...). Only parts 1-2 are in the repo, so the xz stream is cut off.
// Complete tar entries recovered from it:
//   - app/public/wp-ai-bridge.js       real GLM (Zhipu) key support, glm-4-flash
//                                      text + vision, and smart provider fallback
//   - app/src/components/pages/SettingsPage.tsx
//                                      passcode-locked AI screen with GLM key
//                                      field, universal key paste, masked keys
//                                      and real Test buttons
// Partial entry (58 KB of 100 KB, cut off by the missing part 3/3):
//   - app/src/components/pages/DashboardPage.tsx
//     The complete pieces before the cut are recovered here: the dailyMessage
//     memo, the Vital "Daily weigh-in" card and the "Daily message" card.
//     The rest of the Dashboard stays the base page + gym-calorie card.
// All Vital emerald/teal accents are re-tinted to Aurora indigo/violet so the
// app keeps one colour theme.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const appDir = process.argv[2] || 'app';
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');

function fail(msg) {
  console.error('ERROR: ' + msg);
  process.exit(1);
}

// Vital emerald/teal -> Aurora indigo/violet (one colour theme).
function tint(s) {
  return s
    .replace(/emerald-/g, 'indigo-')
    .replace(/teal-/g, 'violet-')
    .replace(/#059669/g, '#6366f1')
    .replace(/#0d9488/g, '#7c3aed')
    .replace(/#10b981/g, '#818cf8')
    .replace(/#34d399/g, '#818cf8')
    .replace(/#047857/g, '#4f46e5');
}

// 0. Restore the bottom nav, AI button, splash and sticky-header styles that
//    the Aurora overlay CSS dropped, then append the Aurora v3 layer.
const globalsPath = path.join(appDir, 'src', 'app', 'globals.css');
if (!fs.existsSync(globalsPath)) fail('globals.css not found at ' + globalsPath);
let globals = fs.readFileSync(globalsPath, 'utf8');
const shellCss = path.join(here, 'shell.css');
if (!fs.existsSync(shellCss)) fail('patch/app/shell.css is missing');
if (!globals.includes('.wp-nav {')) {
  globals = globals.trimEnd() + '\n\n' + fs.readFileSync(shellCss, 'utf8');
  fs.writeFileSync(globalsPath, globals);
  console.log('globals.css: shell styles (nav, AI button, splash) restored');
}
const v3Css = path.join(here, 'aurora-v3.css');
if (!fs.existsSync(v3Css)) fail('patch/app/aurora-v3.css is missing');
if (!globals.includes('Aurora v3')) {
  globals = fs.readFileSync(globalsPath, 'utf8').trimEnd() + '\n\n' + fs.readFileSync(v3Css, 'utf8');
  fs.writeFileSync(globalsPath, globals);
  console.log('globals.css: Aurora v3 design layer applied');
}

// 1. Join the base64 chunks and decompress as much of the xz stream as exists.
const blobDir = path.join(repoRoot, 'patch', 'blob');
if (!fs.existsSync(blobDir)) fail('patch/blob is missing');
const parts = fs.readdirSync(blobDir).filter((n) => n.startsWith('part-')).sort();
if (parts.length === 0) fail('patch/blob has no part-* files');
let b64 = '';
for (const p of parts) {
  b64 += fs.readFileSync(path.join(blobDir, p), 'utf8').replace(/\s+/g, '');
}
const xz = Buffer.from(b64, 'base64');

const py = [
  'import sys,lzma',
  'd=sys.stdin.buffer.read()',
  'dec=lzma.LZMADecompressor()',
  'out=bytearray()',
  'i=0',
  'while i<len(d):',
  '    try:',
  '        out.extend(dec.decompress(d[i:i+4096]))',
  '    except (lzma.LZMAError, EOFError):',
  '        break',
  '    i+=4096',
  'sys.stdout.buffer.write(out)',
].join('\n');
const dec = spawnSync('python3', ['-c', py], { input: xz, maxBuffer: 64 * 1024 * 1024 });
if (dec.status !== 0 || !dec.stdout || dec.stdout.length === 0) {
  fail('could not read the v1.4.0 blob: ' + String(dec.stderr || dec.error || '').slice(0, 300));
}
const tar = dec.stdout;

// 2. Read the tar entries we need. A complete file needs all its bytes; the
//    Dashboard entry is accepted as a partial prefix (cut off by missing data).
const wanted = {
  'app/public/wp-ai-bridge.js': null,
  'app/src/components/pages/SettingsPage.tsx': null,
  'app/src/components/pages/DashboardPage.tsx': null,
};
let pos = 0;
while (pos + 512 <= tar.length) {
  const hdr = tar.subarray(pos, pos + 512);
  if (hdr[0] === 0) break;
  const name = hdr.subarray(0, 100).toString('utf8').split('\0')[0];
  const sizeField = hdr.subarray(124, 136).toString('utf8').split('\0')[0].trim();
  const size = sizeField ? parseInt(sizeField, 8) : 0;
  const data = tar.subarray(pos + 512, pos + 512 + size);
  if (name in wanted && data.length > 0) {
    if (data.length === size) wanted[name] = Buffer.from(data);
    else if (name.endsWith('DashboardPage.tsx') && data.length > 40000) wanted[name] = Buffer.from(data);
  }
  pos += 512 + Math.ceil(size / 512) * 512;
}
for (const [name, buf] of Object.entries(wanted)) {
  if (!buf) fail('blob is missing usable data for ' + name);
}

// 3. Write the new AI bridge, key-free (no built-in key, no placeholder).
let bridge = wanted['app/public/wp-ai-bridge.js'].toString('utf8');
const startMark = '  // Built-in keys are injected at build time:';
const endMark = '  function providerOf(key) {';
const si = bridge.indexOf(startMark);
const ei = bridge.indexOf(endMark);
if (si < 0 || ei < 0 || ei < si) fail('bridge: built-in key block not found');
const cleanBlock = [
  '  // No built-in keys. The APK ships key-free; the user adds a key in the app',
  '  // (Settings -> AI, passcode protected). The key stays on the phone.',
  '  // open.bigmodel.cn and api.z.ai are the Zhipu (GLM) API hosts (China and',
  '  // international) for the free glm-4-flash / glm-4v-flash models.',
  "  var BUILTIN = { groq: '', gemini: '', openrouter: '', glm: '' };",
  '',
  '',
].join('\n');
bridge = bridge.slice(0, si) + cleanBlock + bridge.slice(ei);
if (bridge.includes('__BUILTIN_')) fail('bridge: placeholder key left in the bridge');
if (!bridge.includes('glm-4-flash') || !bridge.includes('callGlm')) fail('bridge: GLM support missing');
const bridgeOut = path.join(appDir, 'public', 'wp-ai-bridge.js');
if (!fs.existsSync(path.dirname(bridgeOut))) fail('app/public is missing');
fs.writeFileSync(bridgeOut, bridge);
console.log('bridge: GLM support + provider fallback applied (' + bridge.length + ' bytes)');

// 4. Write the new Settings page (AI lock + GLM key field + key manager).
let settings = wanted['app/src/components/pages/SettingsPage.tsx'].toString('utf8');
for (const marker of ['AI_PASS_HASH', 'glmApiKey', 'GLM API Key', 'AI KEYS SCREEN']) {
  if (!settings.includes(marker)) fail('Vital SettingsPage: missing ' + marker);
}
settings = tint(settings);
const settingsOut = path.join(appDir, 'src/components/pages/SettingsPage.tsx');
if (!fs.existsSync(settingsOut)) fail('SettingsPage.tsx not found at ' + settingsOut);
fs.writeFileSync(settingsOut, settings);
console.log('SettingsPage: Vital AI screen with GLM key field applied, Aurora tint (' + settings.length + ' bytes)');

// 5. Recover the missing Dashboard update from the complete part of the blob.
const blobDash = wanted['app/src/components/pages/DashboardPage.tsx'].toString('utf8');
const dmStart = blobDash.indexOf('  // ===========================================================================\n  // Daily Message');
const dmEnd = blobDash.indexOf('\n  // Render', dmStart);
if (dmStart < 0 || dmEnd < 0) fail('blob: Daily Message memo block not found');
const dailyMemo = tint(blobDash.slice(dmStart, dmEnd).trimEnd());

const cardStart = blobDash.indexOf('        {/* ================================================================== */}\n        {/* DAILY WEIGH-IN');
const cardEnd = blobDash.indexOf('        {/* ================================================================== */}\n        {/* AI KEY PROMPT', cardStart);
if (cardStart < 0 || cardEnd < 0) fail('blob: Vital dashboard cards not found');
const cards = tint(blobDash.slice(cardStart, cardEnd).trimEnd())
  .replace('Vital redesign (calm, one-tap save)', 'Vital redesign (Aurora v3, calm, one-tap save)');

const dashPath = path.join(appDir, 'src/components/pages/DashboardPage.tsx');
if (!fs.existsSync(dashPath)) fail('DashboardPage.tsx not found at ' + dashPath);
let dash = fs.readFileSync(dashPath, 'utf8');
if (!dash.includes('Vital redesign (Aurora v3')) {
  const renderMarker = '  // ===========================================================================\n  // Render\n';
  const ri = dash.indexOf(renderMarker);
  if (ri < 0) fail('Dashboard: Render marker not found');
  dash = dash.slice(0, ri) + dailyMemo + '\n\n' + dash.slice(ri);
  const promptStart = '        {/* ================================================================== */}\n        {/* DAILY WEIGHT PROMPT';
  const promptEnd = '        {/* ================================================================== */}\n        {/* AI KEY PROMPT — only when no key is saved';
  const ps = dash.indexOf(promptStart);
  if (ps < 0) fail('Dashboard: Daily weight prompt block not found');
  const pe = dash.indexOf(promptEnd, ps);
  if (pe < 0) fail('Dashboard: AI key prompt marker not found');
  dash = dash.slice(0, ps) + cards + '\n\n' + dash.slice(pe);
  fs.writeFileSync(dashPath, dash);
  console.log('Dashboard: missing Vital update recovered from the blob (Daily weigh-in + Daily message)');
}
