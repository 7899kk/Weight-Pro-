# Weight Pro — Native Android (Kotlin + Jetpack Compose)

A privacy-first, offline-capable health, calorie, Indian food, gym, and vitals tracker rewritten as a native Android application using Kotlin, Jetpack Compose, Material 3, and the Edge Dark + Aurora v3 (indigo → violet) design system.

## Features

- **Home (Edge Dark + Aurora v3):** Personalized greeting, Calories / Water / Sleep progress rings, Weight progress summary, 2×2 glanceable tiles, Today's Plan checklist, and streak counter.
- **Account & Onboarding:** Local account setup and 4-step onboarding (profile, goals, activity level, daily targets).
- **Food Log (387 Indian & everyday foods):** Instant search, category and favorites filters, meal tabs, food-specific Indian portion weights (idli, chapati, egg, cups, tbsp) with editable gram overrides, custom food creation, Open Food Facts barcode lookup, and AI food-photo estimation (editable before logging).
- **Gym Tracker:** Log workouts (warm-up, working, drop, superset sets, RPE/RIR, bodyweight, previous session comparison, repeat/edit/delete sets), PPL / Upper-Lower / Full Body / custom routines, PRs & Stats (Epley e1RM, weekly volume, muscle heatmap, 8-week workout calendar), and Tools (plate calculator, clock-based rest timer with vibration, custom exercise creator).
- **Health Tracking:** Weight tracker with US Navy body-fat estimate and compressed progress photos (Android Photo Picker), Hydration, Sleep (0–100 quality score), Vitals (ACC/AHA 2017 blood pressure categories, SpO2, glucose, respiratory rate, VO2Max), and Activity (steps and MET-based cardio).
- **Insights:** Analytics charts, BMI calculator, and 18 achievements.
- **Health Connect:** Honest availability status — never fabricates steps, sleep, heart rate, or vitals without a live Health Connect integration.
- **AI Coach & BYO Keys:** Direct HTTPS calls to user-supplied API keys (Groq, Gemini, OpenRouter, Zhipu GLM) stored locally behind a privacy passcode gate in Settings. Zero keys are shipped in the repo or APK.
- **Backup & Restore:** Full JSON export and restore (including Gym data, excluding API keys) via the Android Storage Access Framework, plus Clear All Data.

## Technical Architecture

- **UI:** Jetpack Compose + Material 3, bundled `Inter` and `Space Grotesk` fonts, custom adaptive launcher icon, edge-to-edge layout.
- **Persistence:** Atomic on-device JSON storage (`weight_pro_data.json`, `wp_gym_v1.json`) and local `SharedPreferences` for API keys and rest timer state (`allowBackup="false"`).
- **Networking:** HTTPS-only clients to `world.openfoodfacts.org`, `api.groq.com`, `generativelanguage.googleapis.com`, `openrouter.ai`, `open.bigmodel.cn`, and `api.z.ai`.
- **Dates & Calculations:** Uses device-local timezone for calendar days and validates all health formula inputs (BMI, BMR/TDEE via Mifflin-St Jeor, US Navy body fat, MET/Keytel calories, water goal, sleep score, HR zones, ACC/AHA 2017 BP categories).

## Known Limitations

- The Settings → AI passcode is a local privacy gate, not cryptographic authentication.
- User-entered AI API keys are stored in app-private `SharedPreferences` rather than Android Keystore encryption.
- Live camera barcode scanning and speech-to-text are omitted; barcodes can be typed manually and food/progress photos use the zero-permission Android Photo Picker.
- Native Health Connect SDK syncing is not enabled; the screen transparently reports that no simulated data is generated.
