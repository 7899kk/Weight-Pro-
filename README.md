# WEIGHT PRO — build and release notes (v1.5.0)

The APK is built **only** by GitHub Actions from files in this repository.
No other platform builds it or hosts the source.

## Source layout (committed)

The real source now lives in git:

- `app/` — the Next.js web app (static export), with the overlay already
  applied: Aurora v3 + shell CSS, GLM AI bridge, passcode-locked Settings AI
  screen, recovered Vital Dashboard update, and the gym calories card.
- `android/` — the native WebView shell (`MainActivity.java`), manifest, icons,
  resources and the build scripts (`make-export.sh`, `build-apk.sh`,
  `gen-icons.mjs`).
- `.github/workflows/build-apk.yml` — the only APK build path. It builds from
  the checkout, then a separate release job attaches the APK.
- `patch/` — kept as the reference overlay and history (the blob parts live in
  `patch/blob/`). It is not needed to build anymore.

## What changed in v1.5.0

- **Install fix:** the package is now `com.scorpioproductions.weightpro2`
  (versionCode 7, versionName 1.5.0). The v1.4.0 APK was verified valid and
  signed with the release key, so the phone-side "App not installed" comes from
  a package/signature clash with an older leftover copy. A new package name
  always installs clean. Future builds stay on this package so updates work.
- **Recovered missing Dashboard update:** the v1.4.0 blob was cut off
  (part 3/3 never committed). The complete prefix still held the `dailyMessage`
  memo, the Vital "Daily weigh-in" card (one-tap save) and the "Daily message"
  card (headline + context + quote). These are applied to the Dashboard now,
  next to the base cards and the gym "Calories burned today" card.
- **One colour theme:** all Vital emerald/teal accents (Settings AI screen and
  Dashboard cards) are re-tinted to Aurora indigo/violet.
- **Aurora v3 ("Aurora Depth"):** ambient aurora backdrop, luminous glass
  cards, indigo focus rings, gradient progress bars, nav pill + glow on the AI
  button, splash float, iPhone safe-area spacing, reduced-motion support.
  Android shell: indigo status bar, porcelain navigation bar.
- **Hardened build:** separate jobs — build has `contents: read`, release has
  `contents: write`; key-free checks for source and APK; the build fails if a
  key pattern or `__BUILTIN_` placeholder is present.

## AI keys (no key in the repo or APK)

The APK has no server: `wp-ai-bridge.js` answers `/api/ai`, `/api/ai/glm`,
`/api/food-photo` and `/api/barcode` on the phone. The user adds a key in
**Settings → AI** → passcode → paste key → Save → Test. Prefixes: `gsk_` Groq,
`AIza` Gemini, `sk-or-` OpenRouter, `id.secret` GLM/Zhipu (free at
open.bigmodel.cn or z.ai). When a free limit runs out, the next saved key is
tried. Keys stay on the phone. The passcode is stored only as a hash.

## iPhone

An APK is an Android package. An iPhone cannot install it. Use an Android
phone for the APK. On iPhone, the same web app can be added to the home screen
from Safari (Add to Home Screen).

## Release

Release **v1.5.0**, asset `weight-pro.apk` (private repo: sign in as 7899kk):
https://github.com/7899kk/Weight-Pro-/releases/download/v1.5.0/weight-pro.apk
