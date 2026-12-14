# WEIGHT PRO — APK patch overlay

This folder contains source files that are copied over the unpacked
`weight-pro-source.zip` before the APK build (see `.github/workflows/build-apk.yml`).

| File | Purpose |
|------|---------|
| `app/public/wp-ai-bridge.js` | APK AI bridge — answers `/api/ai` calls on the device when there is no server, using the AI key baked in at build time (GitHub secrets `BUILTIN_GROQ_API_KEY` / `BUILTIN_GEMINI_API_KEY` / `BUILTIN_OPENROUTER_API_KEY`). Real JSON server responses pass through untouched, so web deployments keep using GLM via `/api/ai`. |
| `app/src/lib/builtin-ai.ts` | Helper library exposing the built-in keys (inlined by Next.js from `NEXT_PUBLIC_*` build env vars). |
| `app/src/app/layout.tsx` | Loads the bridge before the app bundle (`next/script`, `beforeInteractive`). |

## How the AI key gets into the APK

1. Add your key as a repository secret: **Settings → Secrets and variables → Actions**
   (`BUILTIN_GROQ_API_KEY` — free key from https://console.groq.com,
   or `BUILTIN_GEMINI_API_KEY` — free key from https://aistudio.google.com).
2. The build workflow injects it at build time and it ends up inside the APK.
3. The key never appears in the source code or logs — only in GitHub Secrets
   and inside the built app.
4. A key the user enters in **Settings → AI Keys** inside the app always wins.
