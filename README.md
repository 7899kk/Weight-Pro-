# Weight Pro — Native Android (Kotlin + Jetpack Compose)

A privacy-first, offline-capable health, calorie, Indian food, gym, and vitals tracker built as a native Android application using Kotlin, Jetpack Compose, Material 3, and the Edge Dark + Aurora v3 (indigo → violet) design system.

- **Version:** `1.6.3` (`minSdk 24`, `targetSdk 36`, `compileSdk 36`)
- **Application ID:** `com.aistudio.weightpro.wpkxmt` (namespace: `com.scorpioproductions.weightpro`)

## Features

- **Home (Edge Dark + Aurora v3):** Personalized greeting, Calories / Water / Sleep progress rings, Weight progress summary, 2×2 glanceable tiles, Today's Plan checklist, and streak counter.
- **Account & Onboarding:** Local account setup and 4-step onboarding (profile, goals, activity level, daily targets) with an intro calligraphic animation and Skip button.
- **Food Log (387 Indian & everyday foods):** Instant search, category and favorites filters, meal tabs, food-specific Indian portion weights (idli, chapati, egg, cups, tbsp) with editable gram overrides, custom food creation, Open Food Facts barcode lookup, and AI food-photo estimation (editable before logging).
- **Gym Tracker:** Log workouts (warm-up, working, drop, superset sets, RPE/RIR, bodyweight, previous session comparison, repeat/edit/delete sets), PPL / Upper-Lower / Full Body / custom routines, PRs & Stats (Epley e1RM, weekly volume, muscle heatmap, 8-week workout calendar), and Tools (plate calculator, clock-based rest timer with vibration, custom exercise creator).
- **Health Tracking:** Weight tracker with US Navy body-fat estimate and compressed progress photos (zero-permission Android Photo Picker), Hydration, Sleep (0–100 quality score), Vitals (ACC/AHA 2017 blood pressure categories, SpO2, glucose, respiratory rate, VO2Max), and Activity (steps and MET-based cardio).
- **Insights:** 7-day energy balance, weekly burn & workout frequency chart (combining strength sets and cardio accurately), calories/protein/water/volume charts, weight trend, BMI & BMR/TDEE calculator, and 18 achievements.
- **Health Connect:** Native Jetpack Health Connect integration (`androidx.health.connect`) with API 34+ default provider checks, least-privilege read/write permissions for steps, workouts, sleep, water, weight, and vitals, monotonic record versioning, single-record retry, and honest warning reporting when unavailable or denied.
- **AI Coach & Built-In / BYO Keys:** Built-in Gemini via **Firebase AI Logic** (protected by Firebase App Check) with automatic fallback to optional user-supplied keys (**Gemini API**, **Groq**, **OpenRouter**, **Zhipu GLM**) encrypted at rest via `AndroidKeyStore` (AES-256/GCM) behind a local privacy passcode gate. Supports structured auto-logging (`<WP_LOGS>`) with Atwater calorie reconciliation and bodyweight exercise detection.
- **Backup & Restore:** Full JSON export and restore (including Gym data, excluding API keys) via the Android Storage Access Framework, with record deduplication, range/value validation, rotating `.bak` corruption recovery, and Clear All Data.
- **App Updates:** Manual/automatic release check against `api.github.com` for `7899kk/Weight-Pro-` releases (restricted to verified GitHub HTTPS URLs).

## Technical Architecture

- **UI:** Jetpack Compose + Material 3, light & dark themes, bundled `Inter` and `Space Grotesk` fonts, custom adaptive launcher icon, edge-to-edge layout.
- **Persistence:** Atomic on-device JSON storage (`weight_pro_data.json`, `wp_gym_v1.json`) with rotating validated `.bak` recovery copies, and `AndroidKeyStore` AES-256-GCM encrypted `SharedPreferences` for optional BYO API keys (`allowBackup="false"`).
- **Networking:** HTTPS-only (`usesCleartextTraffic="false"`) to Firebase AI Logic / App Check, `world.openfoodfacts.org`, `api.groq.com`, `generativelanguage.googleapis.com`, `openrouter.ai`, `open.bigmodel.cn`, `api.z.ai`, and `api.github.com`.
- **Dates & Calculations:** Device-local timezone calendar dates and validated health math (BMI, BMR/TDEE via Mifflin-St Jeor, US Navy body fat, MET/Keytel calories, water goal, sleep score, HR zones, ACC/AHA 2017 BP categories, Atwater 4/4/9 reconciliation).

## Building & CI

- GitHub Actions workflow: `.github/workflows/build-apk.yml`
- Uses **Temurin JDK 21** (required by Robolectric 4.16.1 + Android API 36) and the runner's **pre-installed Android SDK** (never installs the obsolete `tools` package).
- Runs `:app:testDebugUnitTest`, builds debug APK, release APK, and Play Store AAB, verifies v1+v2+v3 APK signing & zipalign, verifies AAB signing when release secrets are set, scans source/APK/AAB for private API keys, and uploads all artifacts.

Local verification commands:

```bash
./gradlew :app:testDebugUnitTest --no-daemon
./gradlew :app:assembleDebug :app:assembleRelease :app:bundleRelease --no-daemon
```

## Known Limitations

- The Settings → AI passcode is a **local privacy gate** only, not cryptographic or server authentication.
- Live camera barcode scanning and speech-to-text are omitted; barcodes are typed manually and food/progress photos use the zero-permission Android Photo Picker.
- Health Connect requires the Health Connect provider on the user's device and explicit user permission grants.
- Release signing for Play Store distribution requires configuring `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` in GitHub Secrets.
