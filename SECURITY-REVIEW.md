# Security review — 2026-12-15

This note is for the AI helper (GLM) and the repo owner. Read it before you
change the build.

## What is wrong now (must fix)

1. **The build downloads source from a file host.**
   `.github/workflows/build-apk.yml` uses `SOURCE_ZIP_URL` on `filebin.net`.
   Anyone who controls that link can put any code into the APK.
   Rule: build only from files that are in this repository. See `AGENTS.md`.

2. **The base source has real API keys in it.**
   The archive `workspace-b40d2752-...zip` in the repo root holds an old copy
   of the app. Its `src/stores/app-store.ts` and
   `src/components/pages/SettingsPage.tsx` contain a Gemini key (`AIza...`) and
   a Groq key (`gsk_...`). These keys are public in git history.
   Action: **revoke and replace both keys now** (Google AI Studio, Groq
   console). The strip script must stay in the build.

3. **Keys are baked into the APK.**
   `patch/android/make-export.sh` wrote `BUILTIN_*_API_KEY` secrets into
   `out/wp-ai-bridge.js`. Anything inside an APK can be read by whoever has
   the APK. A leaked key can be used by other people and burn the quota.
   Action: do not bake keys. The user adds one key in Settings -> AI Key; the
   bridge reads it from the phone. `patch/android/make-export.sh` now blanks
   the placeholders, ignores the `BUILTIN_*` secrets and stops the build if
   a key pattern shows up in the export.

4. **The base archive is old and incomplete.**
   `workspace-b40d2752-...zip` -> tar is the May version of the app only.
   - It has no `android/` folder. `patch/android/` has only 3 scripts, so the
     Android manifest, Java code and resources are missing.
   - It has none of the December fixes: single AI key, photo accuracy pass,
     clearer colours, faster splash, bug fixes.
   Building from it gives an old app. The current source must be committed to
   the repository (`app/` and `android/`) so the build uses it directly.

5. **Debugging is on in the release app.**
   `MainActivity.java` called `WebView.setWebContentsDebuggingEnabled(true)`
   and allowed file access. Both are off now.

## What is already good

- No telemetry or analytics in the app.
- AI calls use HTTPS and a small set of hosts.
- The workflow file is the only build entry point.
- Signing secrets stay in GitHub Secrets.

## Order of work

1. Revoke the two leaked keys.
2. Commit the real `app/` and `android/` source to the repo.
3. Remove `SOURCE_ZIP_URL` from the workflow and build from the checkout.
4. Keep the bridge, the overlay CSS and the build scripts.
5. Run the build. Check that no `gsk_`, `AIza` or `sk-or-` string is in
   `android/weight-pro.apk`.
