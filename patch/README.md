# WEIGHT PRO — APK build notes

The APK is built **only** by GitHub Actions, from files in this repository.
No other platform is used to build or to host code.

## Where the source comes from

- The app source is `weight-pro-source.zip`. It is kept in this repo's git
  history (commit `0f57a4e`). The workflow restores it from GitHub only.
- `patch/` is the overlay applied on top of that source:
  - `app/overlay/globals.css` — one-colour (indigo/violet) theme.
  - `app/overlay/layout.tsx`, `next.config.ts`, `sw.js`, `manifest.json` —
    shell and performance tuning.
  - `app/public/wp-ai-bridge.js` + `app/apply-overlay.mjs` — the on-device AI
    bridge (no built-in keys) and the passcode-locked Settings AI screen.
  - `app/apply-gym-calories.mjs` — automatic calorie burn from gym sets and
    the Dashboard burn card.
  - `android/make-export.sh`, `build-apk.sh`, `gen-icons.mjs`,
    `AndroidManifest.xml`, `MainActivity.java` — the hardened WebView shell
    and the APK build scripts.
- `.github/workflows/build-apk.yml` — the only APK build path.

## How the AI works in the APK

- The APK has no server. `app/public/wp-ai-bridge.js` answers `/api/ai`,
  `/api/ai/glm`, `/api/food-photo` and `/api/barcode` on the phone.
- Real JSON server responses pass through untouched, so web deployments keep
  working as before.
- **No API key is in the repo or in the APK.** The user adds a key in the app:
  **Settings → AI** → passcode → paste key → Save → Test.
- The key stays on the phone (`localStorage`, `healthtracker_apiKeys`).
- The key prefix picks the provider: `gsk_` = Groq, `AIza` = Google Gemini,
  `sk-or-` = OpenRouter.
- The passcode is stored only as a hash. It is not written in docs or code.
- After 5 wrong tries, the passcode input locks for 60 seconds.
- Leaving the AI screen locks it again.

## Signing the APK

`android/build-apk.sh` signs with the repo secrets when they are set
(`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`).
Without them it makes a fresh debug key each build.

## Release

The workflow creates release **v1.3.0** and attaches `weight-pro.apk`.
The repository is private, so the release download needs a GitHub login.
