// Applies the Vital / GLM update that was left incomplete in the v1.4.0 blob.
// Usage: node patch/app/apply-vital-ui.mjs <app-dir>
//
// The v1.4.0 update was committed as base64 chunks in patch/blob/ (part-aa,
// part-ab, ...). Only parts 1-2 are in the repo, so the xz stream is cut off.
// The first two tar entries are complete, and they are the important ones:
//   - app/public/wp-ai-bridge.js       real GLM (Zhipu) key support, glm-4-flash
//                                      text + vision, and smart provider fallback
//   - app/src/components/pages/SettingsPage.tsx
//                                      passcode-locked AI screen with GLM key
//                                      field, universal key paste, masked keys
//                                      and real Test buttons
// The third entry (DashboardPage.tsx) is cut off and is NOT used: the base
// Dashboard plus the gym-calorie overlay stay in place.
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

// 0. Restore the bottom nav, AI button, splash and sticky-header styles that
//    the Aurora overlay CSS dropped (the classes are still used by page.tsx).
const shellCss = path.join(here, 'shell.css');
if (!fs.existsSync(shellCss)) fail('patch/app/shell.css is missing');
const globalsPath = path.join(appDir, 'src', 'app', 'globals.css');
if (!fs.existsSync(globalsPath)) fail('globals.css not found at ' + globalsPath);
let globals = fs.readFileSync(globalsPath, 'utf8');
if (!globals.includes('.wp-nav {')) {
  const add = fs.readFileSync(shellCss, 'utf8');
  globals = globals.trimEnd() + '\n\n' + add;
  fs.writeFileSync(globalsPath, globals);
  console.log('globals.css: shell styles (nav, AI button, splash) restored');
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

// 2. Read the tar entries we need. A file counts only when all its bytes exist.
const wanted = {
  'app/public/wp-ai-bridge.js': null,
  'app/src/components/pages/SettingsPage.tsx': null,
};
let pos = 0;
while (pos + 512 <= tar.length) {
  const hdr = tar.subarray(pos, pos + 512);
  if (hdr[0] === 0) break;
  const name = hdr.subarray(0, 100).toString('utf8').split('\0')[0];
  const sizeField = hdr.subarray(124, 136).toString('utf8').split('\0')[0].trim();
  const size = sizeField ? parseInt(sizeField, 8) : 0;
  const data = tar.subarray(pos + 512, pos + 512 + size);
  if (name in wanted && data.length === size && size > 0) {
    wanted[name] = Buffer.from(data);
  }
  pos += 512 + Math.ceil(size / 512) * 512;
}
for (const [name, buf] of Object.entries(wanted)) {
  if (!buf) fail('blob is missing a complete ' + name);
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
const settingsOut = path.join(appDir, 'src/components/pages/SettingsPage.tsx');
if (!fs.existsSync(settingsOut)) fail('SettingsPage.tsx not found at ' + settingsOut);
fs.writeFileSync(settingsOut, settings);
console.log('SettingsPage: Vital AI screen with GLM key field applied (' + settings.length + ' bytes)');
