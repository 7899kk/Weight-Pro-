# Security rules for Weight Pro

Short version: build on GitHub with JDK 21 and the pre-installed Android SDK, keep keys encrypted on the phone, never commit secrets, and trust no outside links.

## Build & CI

- APKs and AABs are built by GitHub Actions (`.github/workflows/build-apk.yml`) directly from this repository checkout. Nothing is downloaded from third-party file hosts.
- The workflow runs unit/Robolectric tests (`:app:testDebugUnitTest`) before building debug APK, release APK, and Play Store AAB.
- The `build` job uses least privilege (`contents: read`); the `release` job uses `contents: write`. Workflow default is `permissions: {}`.
- Release signing secrets (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`) live exclusively in GitHub Secrets and are deleted after signing via shell `trap`.

## Keys, auth, and user data

- **Built-in Gemini:** Powered by **Firebase AI Logic** with **Firebase App Check** (reCAPTCHA Enterprise in release, Debug provider in debug). Public Firebase client config in `app/google-services.json` is standard Android client metadata, not a private server secret.
- **Optional BYO provider keys:** Users can optionally paste Gemini, Groq, OpenRouter, or Zhipu GLM keys in **Settings → AI Coach & Backup Keys**. Keys are encrypted at rest using **Android Keystore (AES-256/GCM/NoPadding)** inside app-private `SharedPreferences` (`allowBackup="false"`), never logged, and never included in JSON backups.
- **Local privacy gate:** The Settings → AI passcode is strictly a **local privacy gate** to reduce casual snooping on a shared phone — it is **not** server authentication or cryptographic protection against rooted device access.
- **On-device storage:** Health records, gym logs, sleep, water, vitals, and progress photos stay on the phone in app-private storage (`weight_pro_data.json`, `wp_gym_v1.json`, validated `.bak` recovery copies, `progress_photos/`). No ads, trackers, or analytics SDKs are bundled.
- **Explicit data deletion:** Settings → Clear All Data removes primary and `.bak` files, progress photos, timer/quota prefs, stored API keys, and the Keystore key alias.
- **HTTPS-only networking (`usesCleartextTraffic="false"`):** The app communicates only over HTTPS with:
  - Firebase AI Logic / App Check endpoints (via Google Play Services / Firebase SDK)
  - `world.openfoodfacts.org` (barcode lookup)
  - `generativelanguage.googleapis.com` (optional BYO Gemini key)
  - `api.groq.com` (optional BYO Groq key)
  - `openrouter.ai` (optional BYO OpenRouter key)
  - `open.bigmodel.cn` and `api.z.ai` (optional BYO Zhipu GLM key)
  - `api.github.com` (update checker, download links restricted to `github.com/7899kk/Weight-Pro-` releases)

## Do not add

- Third-party upload or file-share links in the build.
- Private API keys (`gsk_`, `sk-or-v1-`, private keys, server tokens), keystores, or raw logs in git.
- Broad storage/camera permissions (`READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `CAMERA`) — continue using the zero-permission Android Photo Picker.
- Trackers, ads, hidden network calls, or dynamic code loading.
