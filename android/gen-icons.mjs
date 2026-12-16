// =============================================================================
// Generates every PNG icon from the SVG logo at build time.
// =============================================================================
// The repository stores text sources only — the PNG icons are produced during
// the build with sharp (already a dependency of app/).
//
// Usage (run from anywhere):
//   node android/gen-icons.mjs [android-res-dir] [app-public-dir]
//
// Existing PNGs are left untouched, so the script is safe to run repeatedly.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..', 'app');

// sharp is installed in app/node_modules — resolve from there.
const requireFromApp = createRequire(path.join(appDir, 'package.json'));
let sharp;
try {
  sharp = requireFromApp('sharp');
} catch (err) {
  console.error('sharp is not installed — run "bun install" or "npm install" inside app/ first.');
  process.exit(1);
}

const resDir = process.argv[2] || path.join(here, 'res');
const publicDir = process.argv[3] || path.join(appDir, 'public');

// The Weight Pro "Vital" logo — emerald→teal tile with the white pulse mark
// and a goal dot (matches the new app logo.svg).
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="wpBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#059669"/>
      <stop offset="0.55" stop-color="#0D9488"/>
      <stop offset="1" stop-color="#14B8A6"/>
    </linearGradient>
    <linearGradient id="wpSheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.24"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="120" fill="url(#wpBg)"/>
  <rect width="512" height="256" rx="120" fill="url(#wpSheen)"/>
  <path d="M80 268 L154 268 L186 208 L224 340 L252 236 L280 268 L316 268"
        fill="none" stroke="#FFFFFF" stroke-width="34"
        stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M340 268 L432 268" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round" opacity="0.45"/>
  <circle cx="256" cy="118" r="17" fill="#FFFFFF" opacity="0.9"/>
</svg>`;

const svgBuffer = Buffer.from(LOGO_SVG);

async function renderPng(size, outFile) {
  if (fs.existsSync(outFile)) return false;
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await sharp(svgBuffer).resize(size, size).png().toFile(outFile);
  return true;
}

// ---- Android launcher icons -------------------------------------------------
const LAUNCHER_SIZES = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192,
};

// ---- Icons used by the web UI / PWA manifest --------------------------------
const PUBLIC_ICONS = {
  'app-logo.png': 512,
  'icon-192.png': 192,
  'icon-512.png': 512,
};

let made = 0;
for (const [dir, size] of Object.entries(LAUNCHER_SIZES)) {
  if (await renderPng(size, path.join(resDir, dir, 'ic_launcher.png'))) made += 1;
}
for (const [name, size] of Object.entries(PUBLIC_ICONS)) {
  if (await renderPng(size, path.join(publicDir, name))) made += 1;
}

console.log(`icons ready (${made} generated)`);
