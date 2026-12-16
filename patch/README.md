# patch/ — reference only

The real source is now committed in `app/` and `android/`; the build reads the
checkout directly and no longer applies this overlay. This folder is kept as
the reference for how the v1.4.0 → v1.5.0 overlay was made:

- `app/overlay/*` — Aurora v2 tokens, layout, next config, service worker, manifest
- `app/shell.css` — restored bottom nav / AI button / splash styles
- `app/aurora-v3.css` — Aurora v3 finish layer
- `app/apply-vital-ui.mjs` — GLM bridge + Settings AI screen + recovered Dashboard update from `blob/part-aa` + `part-ab` (part 3/3 was never committed)
- `app/apply-gym-calories.mjs`, `apply-overlay.mjs`, `public/wp-ai-bridge.js` (base), `strip-builtin-keys.sh`
- `android/*` — manifest (weightpro2, 1.5.0), MainActivity, styles, build/export/icon scripts

See the top-level `README.md`, `DESIGN-SYSTEM.md` and `SECURITY-REVIEW.md` for the
current state. Release: v1.5.0
https://github.com/7899kk/Weight-Pro-/releases/download/v1.5.0/weight-pro.apk
