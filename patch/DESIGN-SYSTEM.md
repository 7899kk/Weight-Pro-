# WEIGHT PRO — Aurora Design System (v2)

The new UI/UX language for the Weight Pro Android app. Implemented in
`app/src/app/globals.css` and shipped in the v1.1.0 APK.

> Note: the connected Figma integration is read-only (view/render/comment),
> so this design system was authored in code. Paste this file into Figma (or
> share the Figma file link) to mirror the tokens as Figma variables/styles.

## 1. Concept — "Aurora"

Deep, calm surfaces with a luminous indigo→violet accent — the same gradient
as the Weight Pro logo. Dark-first so the app feels premium and saves OLED
battery; the light mode uses cool porcelain neutrals instead of the old pink.

## 2. Color tokens

### Dark (default feel)

| Token | Value | Use |
|---|---|---|
| background | `#0B0D17` | app background |
| card | `#12142A` | cards, sheets, popovers |
| border | `rgba(255,255,255,.10)` | hairlines |
| primary | `#818CF8` (luminous indigo) | primary buttons, active states |
| accent gradient | `#6366F1 → #8B5CF6` | hero chips, active tab, gradient text |
| success / chart-3 | `#34D399` | positive trends |
| warning / chart-4 | `#FBBF24` | streaks, close-to-limit |
| destructive | `#F87171` | over-limit, delete |

### Light

| Token | Value | Use |
|---|---|---|
| background | `#F7F8FD` | app background |
| card | `#FFFFFF` | cards |
| border | `#E6E9F4` | hairlines |
| primary | `#6366F1` | primary buttons, active states |

### Legacy palette mapping (hardcoded Tailwind classes)

All legacy `pink-*` / `rose-*` utilities are re-tinted automatically by
redefining Tailwind v4 theme variables, so no component code changed:

| Old (pink/rose) | New (Aurora) |
|---|---|
| pink-50…300 | indigo-50…300 (`#EEF2FF…#A5B4FC`) |
| pink-400 / rose-400 | violet-400 `#A78BFA` |
| pink-500 / rose-500 | indigo-500 `#6366F1` |
| pink-600…700 | violet-600…700 (`#7C3AED`, `#6D28D9`) |
| pink-800…950 (dark) | deep indigo `#3730A3 → #26244F` |
| gray-800/900/950 (dark) | cool deep space `#181C36 / #11142A / #0B0D17` |

## 3. Typography & shape

- Font: Geist Sans (self-hosted via `next/font`) — unchanged.
- Radius: `1rem` base (was `0.75rem`) — softer, more modern cards and inputs.
- Scrollbars: 4px, indigo-tinted, auto-hiding.

## 4. Signature components

- **`.card-aurora`** — elevated card with a 2px indigo→violet top edge and a
  soft indigo glow shadow. Use for hero/summary cards.
- **`.glass-pink`** (kept name) — glassmorphism surface, now indigo-tinted
  (`rgba(255,255,255,.7)` light / `rgba(17,20,42,.72)` dark + 20px blur).
- **`.text-gradient`** — brand gradient text for KPI numbers and headings.
- **`.bg-aurora-gradient`** — primary CTA / active-tab background.

## 5. Motion

- Kept: fade-in-up, shimmer, float/pulse 3D, splash glow (retimed to indigo).
- New: `prefers-reduced-motion` disables all decorative animation — low-end
  phones stay smooth.
- Tap targets use `touch-action: manipulation` (no 300ms tap delay).

## 6. Performance (ships with v1.1.0)

- Service worker: stale-while-revalidate for static assets, network-first for
  navigations, offline shell fallback (`/public/sw.js`, cache `aurora-v4`).
- `experimental.optimizePackageImports` for lucide-react, recharts,
  framer-motion, date-fns — smaller JS bundles, faster cold start.
- WebView: hardware acceleration on, DOM storage on, font scale normalized.

## 7. App icon

Indigo→violet gradient tile (`#4F46E5 → #6D28D9 → #8B5CF6`) with the white
Weight Pro "W" mark — generated at build time by `android/gen-icons.mjs` at
mdpi…xxxhdpi (48–192px).
