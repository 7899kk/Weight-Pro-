# WEIGHT PRO — APK patch overlay

This folder contains the AI-key integration for the Android APK. The files are
copied over the unpacked `weight-pro-source.zip` before the APK build, so the
zip stays the single source of truth and only **new** files are added.

| File | Purpose |
|------|---------|
| `app/public/wp-ai-bridge.js` | On-device AI bridge. The APK is a static export (no server), so this script intercepts `/api/ai`, `/api/ai/glm`, `/api/food-photo`, `/api/barcode` and the key-test calls and answers them directly from the phone. Real JSON server responses pass through untouched, so web deployments keep using GLM via `/api/ai` exactly as before. |
| `android/make-export.sh` | The static-export build script + two additions: it bakes the built-in AI key(s) from GitHub secrets into `out/wp-ai-bridge.js`, and injects `<script src="/wp-ai-bridge.js"></script>` into every exported HTML page. |
| `android/gen-icons.mjs` | Generates PNG icons from the SVG logo at build time (only used when icons are missing). |

## How the AI API key gets into the APK

1. Add your key as a repository secret: **Settings → Secrets and variables → Actions → New repository secret**
   - `BUILTIN_GROQ_API_KEY` — free key from https://console.groq.com (recommended, generous free tier)
   - `BUILTIN_GEMINI_API_KEY` — free key from https://aistudio.google.com
   - `BUILTIN_OPENROUTER_API_KEY` — free key from https://openrouter.ai
   (one is enough; the bridge tries Groq → Gemini → OpenRouter)
2. The workflow passes the secret to the build as `NEXT_PUBLIC_BUILTIN_*_API_KEY`.
3. `make-export.sh` replaces the placeholders in `out/wp-ai-bridge.js` with the
   real key, so the finished APK carries it — **the key never appears in the
   source code, the repo, or the build logs**.
4. A key the user enters in **Settings → AI Keys** inside the app always takes
   priority over the built-in one.

## Key priority inside the app

```
request body keys (Settings → AI Keys)  >  localStorage keys  >  built-in key (baked at build time)
```

## Notes

- Food photo scans are limited to 30/day per device (same limit as the app's
  own direct path) so a free key is enough.
- Anything baked into an APK can technically be extracted by a determined
  user — use a free-tier key and rotate it if abused.
