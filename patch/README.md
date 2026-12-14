# WEIGHT PRO — APK patch overlay

The base app source lives in **`workspace-b40d2752-8e45-4d7f-95a0-2dd481c049d2 (2).zip`**
in the repository root (zip → tar → project). At build time the CI unpacks it,
strips the demo API keys, then copies this overlay on top — so the zip stays
the base and only new/updated files are added.

| File | Purpose |
|------|--------|
| `app/public/wp-ai-bridge.js` | On-device AI bridge. The APK is a static export (no server), so this script intercepts `/api/ai`, `/api/ai/glm`, `/api/food-photo`, `/api/barcode` and the key-test calls and answers them directly from the phone. Real JSON server responses pass through untouched, so web deployments keep using GLM via `/api/ai` exactly as before. |
| `app/strip-builtin-keys.sh` | Blanks the demo AI keys baked into the base source (Gemini / Groq / OpenRouter) so no real key ships inside the APK. |
| `app/overlay/globals.css` | **Aurora UI v2** — dark-first design system with indigo→violet accents matching the app logo. Re-tints every legacy `pink-*`/`rose-*` utility via Tailwind v4 theme variables, adds `.card-aurora`, `.text-gradient`, reduced-motion guards and touch improvements. See `DESIGN-SYSTEM.md`. |
| `app/overlay/layout.tsx` | Light/dark `theme-color` meta values for the Aurora theme. |
| `app/overlay/next.config.ts` | Bundle-size tuning: `optimizePackageImports` for lucide-react, recharts, framer-motion, date-fns. |
| `app/overlay/sw.js` | Service worker v4: stale-while-revalidate for static assets, network-first for navigations with offline shell fallback, `/api/*` never cached. |
| `app/overlay/manifest.json` | PWA manifest re-tinted to the Aurora palette (`#0B0D17`). |
| `android/make-export.sh` | The static-export build script: generates PNG icons from the SVG logo, bakes the built-in AI key(s) from GitHub secrets into `out/wp-ai-bridge.js`, and injects `<script src="/wp-ai-bridge.js"></script>` into every exported HTML page. |
| `android/build-apk.sh` | The signed-APK builder — pure Android SDK command-line tools (aapt2 → javac → d8 → zip → zipalign → apksigner), no Gradle needed. Packs the `out/` web build as WebView assets and produces `android/weight-pro.apk` (v1.1.0, `com.scorpioproductions.weightpro`, minSdk 24). |
| `android/gen-icons.mjs` | Generates PNG launcher + web icons from the SVG logo at build time (only when missing). |

## How the AI API key gets into the APK

1. Add your key as a repository secret: **Settings → Secrets and variables → Actions → New repository secret**
   - `BUILTIN_GROQ_API_KEY` — free key from https://console.groq.com (recommended, generous free tier)
   - `BUILTIN_GEMINI_API_KEY` — free key from https://aistudio.google.com
   - `BUILTIN_OPENROUTER_API_KEY` — free key from https://openrouter.ai
   (one is enough; the bridge tries Groq → Gemini → OpenRouter)
2. The workflow passes the secret to the export step as `NEXT_PUBLIC_BUILTIN_*_API_KEY`.
3. `make-export.sh` replaces the placeholders in `out/wp-ai-bridge.js` with the
   real key, so the finished APK carries it — **the key never appears in the
   source code, the repo, or the build logs**.
4. A key the user enters in **Settings → AI Keys** inside the app always takes
   priority over the built-in one.

## Key priority inside the app

```
request body keys (Settings → AI Keys)  >  localStorage keys  >  built-in key (baked at build time)
```

## Signing the APK

`build-apk.sh` signs with the repo secrets when present
(`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`).
Without them it generates a fresh debug key each build — installs fine, but
APK updates need the same signature, so add the secrets for a stable identity.

## Direct download link (after the workflow finishes)

```
https://github.com/7899kk/Weight-Pro-/releases/download/v1.1.0/weight-pro.apk
```

## Notes

- Food photo scans are limited to 30/day per device (same limit as the app's
  own direct path) so a free key is enough.
- Anything baked into an APK can technically be extracted by a determined
  user — use a free-tier key and rotate it if abused.
- The demo keys that were previously hardcoded in the base source are public
  (the zip is in a public repo) — **rotate them at the provider** and keep
  only the GitHub secrets route going forward.
