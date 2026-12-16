# WEIGHT PRO — APK build notes

The APK is built **only** by GitHub Actions from files in this repository.
No other platform is used to build or to host code.

## Where the source comes from

- The app source is `weight-pro-source.zip`. It is kept in this repo's git
  history (commit `0f57a4e`). The workflow restores it from GitHub only.
- `patch/` is the overlay applied on top of that source:
  - `app/overlay/globals.css` — Aurora (indigo/violet) theme.
  - `app/shell.css` — bottom nav, AI button, splash and sticky-header styles
    (the Aurora file had dropped them; they are appended at build time).
  - `app/overlay/layout.tsx`, `next.config.ts`, `sw.js`, `manifest.json` —
    shell and performance tuning.
  - `app/apply-overlay.mjs` — passcode-locked Settings AI row.
  - `app/public/wp-ai-bridge.js` — base on-device AI bridge.
  - `app/apply-gym-calories.mjs` — gym calorie burn on the Dashboard. It chains
    `app/apply-vital-ui.mjs`.
  - `app/apply-vital-ui.mjs` — applies the complete files from the GLM v1.4.0
    blob in `patch/blob/part-aa` + `part-ab`: the GLM (Zhipu) AI bridge
    (`glm-4-flash` text + `glm-4v-flash` vision, smart provider fallback) and
    the Settings AI screen with a GLM key field and "paste any key" box.
    The third blob entry (Dashboard) was cut off (part 3/3 was never
    committed), so the base Dashboard plus the gym overlay stay in place.
  - `android/make-export.sh`, `build-apk.sh`, `gen-icons.mjs`,
    `AndroidManifest.xml`, `MainActivity.java` — hardened WebView shell and
    APK build scripts.
- `.github/workflows/build-apk.yml` — the only APK build path.

## How the AI works in the APK

- The APK has no server. `wp-ai-bridge.js` answers `/api/ai`, `/api/ai/glm`,
  `/api/food-photo` and `/api/barcode` on the phone.
- **No API key is in the repo or in the APK.** The user adds a key in
  **Settings → AI** → passcode → paste key → Save → Test.
- Key prefixes: `gsk_` = Groq, `AIza` = Gemini, `sk-or-` = OpenRouter,
  `id.secret` = GLM (Zhipu; free at open.bigmodel.cn or z.ai). Keys stay only
  on the phone.
- When one provider's free limit runs out, the app tries the next saved key.
- The passcode is stored only as a hash. After 5 wrong tries the input locks
  for 60 seconds. Leaving the AI screen locks it again.

## Signing the APK

`android/build-apk.sh` signs with the repo secrets `KEYSTORE_BASE64`,
`KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` — a stable release key, so new
builds install as updates over older ones. Without them it would make a fresh
debug key each build (updates fail with "App not installed").

## Release

The workflow creates release **v1.4.0** and attaches `weight-pro.apk`.
The repository is private, so the release download needs a GitHub login.
Direct link:
https://github.com/7899kk/Weight-Pro-/releases/download/v1.4.0/weight-pro.apk
