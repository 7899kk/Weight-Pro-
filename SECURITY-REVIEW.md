# Security Review — Updated 2026-12-22 (v1.6.3)

Current audit state for the native Kotlin/Jetpack Compose **Weight Pro** Android application (`applicationId = "com.aistudio.weightpro.wpkxmt"`, `namespace = "com.scorpioproductions.weightpro"`, `versionCode = 13 + ciBuildNumber`, `versionName = "1.6.3"`).

> Note: Earlier v1.5.0 notes referenced a legacy WebView build (`com.scorpioproductions.weightpro2`, `CAMERA` permission, `localStorage`). Those components no longer exist in this native Compose codebase.

## Findings & Mitigations Verified in v1.6.3

1. **GitHub Actions CI (`/.github/workflows/build-apk.yml`) — FIXED:**
   - Removed `android-actions/setup-android@v3` (which failed on `Failed to find package 'tools'`). Now verifies and uses the runner's pre-installed Android SDK (`$ANDROID_HOME`/`$ANDROID_SDK_ROOT`) and installs only missing `platforms;android-36` / `build-tools;36.0.0`.
   - Switched JDK from `'17'` to **Temurin JDK `'21'`** (required by Robolectric 4.16.1 + Android API 36, matching last successful Run #52).
   - Runs unit tests before building debug APK, release APK, and Play Store AAB.
   - Verifies APK v1+v2+v3 signing (`apksigner`), `zipalign`, and AAB signing (`jarsigner -verify` when release-signed).
   - Uses least-privilege permissions (`permissions: {}`, `build: contents: read`, `release: contents: write`, `persist-credentials: false`).
   - Hardened secret scan checks `app/src/main/`, APK/AAB `assets/*`, and `classes*.dex` for private key patterns (`gsk_`, `sk-or-v1-`, PEM private keys, `__BUILTIN_`) without false-positiving on Firebase's public client key inside `resources.arsc` from `app/google-services.json`.

2. **On-Device API Key Protection (`AppRepository.kt`) — HARDENED:**
   - Upgraded optional BYO keys (`gemini`, `groq`, `glm`, `openrouter`) from plaintext `SharedPreferences` to **Android Keystore AES-256/GCM/NoPadding** (`enc:v1:<iv>:<ct>`), with automatic migration of legacy plaintext entries.
   - Keys are excluded from JSON backups and cleared (including the Keystore alias) on `Clear All Data`.
   - The Settings → AI passcode is explicitly documented and presented as a **local privacy gate**, not server authentication.

3. **Backup Integrity & Corruption Recovery (`AppRepository.kt`, `MainViewModel.kt`) — HARDENED:**
   - Atomic temp-file writes now preserve rotating validated `.bak` copies (`weight_pro_data.bak`, `wp_gym_v1.bak`) so corrupt/truncated primary JSON recovers automatically instead of wiping data.
   - Backup import deduplicates records by ID, filters impossible/negative values (calories, weights, hydration, sleep, workouts, gym sets), sorts `weightLogs`, and syncs `bodyStats.currentWeight`.

4. **AI Coach Safety & Accuracy (`CoachActionParser.kt`) — HARDENED:**
   - Added Atwater calorie-macro reconciliation: if AI food calories differ from `4P + 4C + 9F` by more than 35% (when macro calories >= 20 kcal), the parsed entry reconciles to macro calories.
   - Added bodyweight keyword detection for exercises logged without explicit weight (e.g., push-ups, pull-ups, planks).
   - Out-of-range vitals, calories, water, sleep, and malformed/unclosed `<WP_LOGS>` blocks are rejected safely.

5. **Android Manifest & Permissions (`AndroidManifest.xml`) — VERIFIED:**
   - `allowBackup="false"`, `usesCleartextTraffic="false"`.
   - Zero broad storage permissions (`READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`) and no `CAMERA` permission; uses the zero-permission Android Photo Picker.
   - Least-privilege Health Connect permissions declared with `<queries>` intents and rationale activity (`PermissionsRationaleActivity`).

6. **Allowed HTTPS Hosts:**
   - Firebase AI Logic / App Check (via Firebase SDK & `app/google-services.json` / `firebase_applet_config.xml`)
   - `world.openfoodfacts.org`
   - `generativelanguage.googleapis.com`
   - `api.groq.com`
   - `openrouter.ai`
   - `open.bigmodel.cn`, `api.z.ai`
   - `api.github.com` (update checker; download URLs restricted to `github.com/7899kk/Weight-Pro-`)

7. **No Secrets or Trackers in Source:**
   - No private provider keys (`gsk_`, `sk-or-v1-`, PEM private keys), keystores, ads, or analytics trackers exist in `app/src/main`.

## Remaining Owner Actions Before Public Release

1. Confirm any legacy keys from pre-v1.5.0 git archive history remain revoked in Google AI Studio and Groq consoles.
2. Push these changes to `7899kk/Weight-Pro-` and confirm GitHub Actions runs green end-to-end (remote run logs #53–#57 were not publicly accessible from this environment).
3. Ensure release signing secrets (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`) are configured in GitHub Secrets for permanent Play Store-signed APKs/AABs.
4. Do not commit personal API keys or keystores to git; enter BYO keys only inside Settings → AI on device.
