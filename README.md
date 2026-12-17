# WEIGHT PRO — build and release notes (v1.6.0)

The APK is built **only** by GitHub Actions from files in this repository.
No other platform builds it.

## Source layout

- `app/` — the Next.js web app (static export), Aurora v3 design.
- `android/` — the native WebView shell (`MainActivity.java`), manifest, icons and the build scripts (`make-export.sh`, `build-apk.sh`, `gen-icons.mjs`).
- `.github/workflows/build-apk.yml` — the only APK build path. It runs the unit checks, builds the static export, builds and signs the APK, checks that no API key is inside it, then publishes the release.

## What changed in v1.6.0 (audit and fix release)

- Package stays `com.scorpioproductions.weightpro3` (versionCode 9, versionName 1.6.0), so this update installs over 1.5.1 and keeps your data.
- **No fake health data:** Health Connect never invents steps, sleep, heart rate or other values. Without a real Android Health Connect bridge the app says it is not available and syncs nothing.
- **Health calculations:** BMI, BMR/TDEE, body fat, calories, water, sleep score, heart-rate zones and blood-pressure categories validate inputs and return safe values. Blood pressure uses ACC/AHA 2017 adult categories. Formulas are estimates, not medical measurements.
- **Dates:** calendar days use the phone's local timezone (fixes the midnight-to-05:30 day shift in India).
- **Food serving sizes:** pieces and cups use food-specific weights (idli 40 g, chapati 40 g, egg 50 g, cooked rice cup 160 g, milk cup 245 g). You can change the piece weight in the add-food sheet. Barcode labels like "1 bar (40 g)" use 40 g. AI photo estimates can be edited before logging.
- **Gym:** routines (PPL, Upper/Lower, Full Body, custom), warm-up/working/drop/superset sets, RPE/RIR, bodyweight exercises, editable/deletable sets, repeat set, previous-session comparison, exercise history, personal records with e1RM, weekly volume by muscle, muscle heatmap, 8-week workout calendar, plate calculator, and a clock-based rest timer that survives backgrounding and vibrates at zero. Calories are labelled as MET-based estimates.
- **Backup and restore:** full JSON backup includes Gym data. Restore is on the Export page. Clear All Data also removes Gym and AI usage data. Progress photos are compressed before saving.
- Unit checks: `app/src/lib/__tests__/calculations.test.ts` runs on every build.

## AI keys (no key in the repo or APK)

The APK has no server: `wp-ai-bridge.js` answers `/api/ai`, `/api/ai/glm`, `/api/food-photo` and `/api/barcode` on the phone. Add a free key in **Settings → AI** (passcode gate) → paste key → Save → Test. Prefixes: `gsk_` Groq, `AIza` Gemini, `sk-or-` OpenRouter, `id.secret` GLM/Zhipu. Keys stay on the phone.

Known limit: the passcode is a privacy gate, not real authentication. A future release should move API keys to Android Keystore storage.

## iPhone

An APK is an Android package. An iPhone cannot install it.

## Release

Release **v1.6.0**, asset `WeightPro-1.6.0.apk` (private repo: sign in as 7899kk):
https://github.com/7899kk/Weight-Pro-/releases/download/v1.6.0/WeightPro-1.6.0.apk
