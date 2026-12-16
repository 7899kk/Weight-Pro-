# Security review — updated 2026-12-16 (v1.5.0)

This note is for the AI helpers and the repo owner. Read it before you change
the build.

## Status of the earlier findings (2026-12-15)

1. **Build downloaded source from a file host** — FIXED. `SOURCE_ZIP_URL` and
   filebin are gone. The source is now committed in `app/` + `android/` in
   this repo and the build reads the checkout only.
2. **Old archive had real API keys** — keys were in old git history
   (`workspace-b40d2752-...zip`). They must be revoked at Google AI Studio and
   Groq if not already done. The new committed source contains no key.
3. **Keys baked into the APK** — FIXED. The build never writes a key; the
   bridge has empty `BUILTIN` values and the user adds a key on the phone.
   Source and APK checks fail the build on `AIza…`, `gsk_…`, `sk-or-v1-…` or
   the `__BUILTIN_` placeholder.
4. **Base archive old/incomplete** — FIXED. The real source is committed in
   `app/` + `android/` and a clean clone builds.
5. **WebView debugging on** — OFF. `setWebContentsDebuggingEnabled(false)`,
   `setAllowFileAccess(false)`, `allowBackup="false"`,
   `usesCleartextTraffic="false"`. File picker still works for food photos.

## Checks done for v1.5.0 (2026-12-16)

- **APK v1.4.0 inspected (to find the install bug):** size 1,598,173 bytes,
  sha256 `1f496634…f0982447`; v1 + v2/v3 signature block valid; signer
  `CN=Weight Pro, O=Scorpio Productions, C=IN`; package
  `com.scorpioproductions.weightpro`, versionCode 6 / 1.4.0, minSdk 24,
  targetSdk 34; `resources.arsc` stored and 4-byte aligned. The APK itself
  was valid. The phone-side "App not installed" is a package/signature clash
  with an older leftover install, so v1.5.0 uses a new package name
  (`com.scorpioproductions.weightpro2`) and installs clean.
- **Signing:** stable release keystore in GitHub Secrets only
  (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`); cert
  SHA-256 `1E:15:70:58:0A:52:A1:CD:57:9D:98:FF:5C:EC:36:F7:FD:7B:83:56:AA:15:49:B2:96:0D:BB:DD:C4:F9:0B:83`.
  No keystore or password in the repo.
- **Workflow permissions:** split jobs. `build` has `contents: read`,
  `release` has `contents: write`. Checkout uses `persist-credentials: false`
  everywhere. No `pull_request_target`. No `curl | bash`. Only official
  toolchains (dl.google.com Android SDK, actions/*, setup-bun).
- **No API key in repo or APK:** source grep and APK asset grep are build
  gates. `localStorage` keys stay on the phone; passcode stored as a hash
  only (`AI_PASS_HASH`).
- **Network hosts in the bridge:** `api.groq.com`,
  `generativelanguage.googleapis.com`, `openrouter.ai`, and Zhipu GLM
  `open.bigmodel.cn` + `api.z.ai` (free GLM text/vision, added in v1.4.0 with
  a comment in the bridge). All HTTPS.
- **No trackers/ads/analytics**, no admin pages, no telemetry.
- **Android permissions:** INTERNET, ACCESS_NETWORK_STATE, CAMERA, VIBRATE —
  all used by the app. `allowBackup="false"`.

## What the owner still must do

1. If not done yet: revoke the two old keys that were in the old archive
   history (Google AI Studio and Groq console).
2. Keep the repo private. A public release link still needs a GitHub login.
3. Do not paste personal AI keys into the repo or the chat. Add them in
   Settings → AI on the phone.
4. An APK cannot be installed on an iPhone (Android package format). Use an
   Android phone for the APK; on iPhone use the web app from Safari with Add
   to Home Screen.
