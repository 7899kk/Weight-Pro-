#!/bin/bash
# Builds the static web export that goes inside the APK.
# API routes are moved away for the export and put back after the build,
# so the source tree stays unchanged.
#
# WEIGHT PRO additions (this file is part of the patch/ overlay):
#   1. PNG icons are generated from the SVG logo when missing.
#   2. After the build, the built-in AI key(s) (from GitHub secrets) are baked
#      into out/wp-ai-bridge.js — the on-device AI bridge.
#   3. The bridge <script> tag is injected into every exported HTML page.
set -e

HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HERE/../app"
cd "$APP"

# ---------------------------------------------------------------------------
# 1. Icons (only when missing — the repo keeps text sources only)
# ---------------------------------------------------------------------------
if [ ! -f public/app-logo.png ] || [ ! -f public/icon-192.png ] || [ ! -f "$HERE/res/mipmap-xxxhdpi/ic_launcher.png" ]; then
  echo "== icons =="
  node "$HERE/gen-icons.mjs" "$HERE/res" "$APP/public"
fi

BACKUP="$(mktemp -d)"
if [ -d src/app/api ]; then
  mv src/app/api "$BACKUP/api"
fi
cp next.config.ts "$BACKUP/next.config.ts"

restore() {
  rm -f next.config.ts
  cp "$BACKUP/next.config.ts" next.config.ts
  if [ -d "$BACKUP/api" ]; then
    rm -rf src/app/api
    mv "$BACKUP/api" src/app/api
  fi
  rm -rf "$BACKUP"
}
trap restore EXIT

cat > next.config.ts <<'EOF'
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  typescript: { ignoreBuildErrors: true },
  reactStrictMode: false,
};

export default nextConfig;
EOF

rm -rf out .next
npx next build

if [ ! -f out/index.html ]; then
  echo "static export failed: out/index.html missing"
  exit 1
fi

# ---------------------------------------------------------------------------
# 2. Bake the built-in AI key(s) into the bridge copy that ships in the APK.
#    The repo copy of public/wp-ai-bridge.js keeps its placeholders — only the
#    build output carries the actual key.
# ---------------------------------------------------------------------------
if [ -f out/wp-ai-bridge.js ]; then
  echo "== ai key =="
  node -e '
const fs = require("fs");
let s = fs.readFileSync("out/wp-ai-bridge.js", "utf8");
const env = process.env;
const put = (ph, val) => { s = s.replace(ph, () => val || ""); };
put("__BUILTIN_GROQ_API_KEY__", env.NEXT_PUBLIC_BUILTIN_GROQ_API_KEY);
put("__BUILTIN_GEMINI_API_KEY__", env.NEXT_PUBLIC_BUILTIN_GEMINI_API_KEY);
put("__BUILTIN_OPENROUTER_API_KEY__", env.NEXT_PUBLIC_BUILTIN_OPENROUTER_API_KEY);
fs.writeFileSync("out/wp-ai-bridge.js", s);
const baked = ["groq", "gemini", "openrouter"].filter(
  (k) => env["NEXT_PUBLIC_BUILTIN_" + k.toUpperCase() + "_API_KEY"]
);
const left = (s.match(/__BUILTIN_[A-Z_]+__/g) || []).length;
console.log("built-in AI keys baked into the APK:", baked.length ? baked.join(", ") : "NONE (no BUILTIN_* secrets set)");
console.log("unreplaced placeholders: " + left + (left === 0 ? " (ok)" : " (WARNING — keys missing!)"));
'
else
  echo "WARN: out/wp-ai-bridge.js not found — the patch overlay was not applied?"
fi

# ---------------------------------------------------------------------------
# 3. Inject the bridge <script> tag into every exported HTML page so it loads
#    before the app bundle in the APK WebView.
# ---------------------------------------------------------------------------
echo "== bridge injection =="
node -e '
const fs = require("fs");
const path = require("path");
const TAG = "<script src=\"/wp-ai-bridge.js\"></script>";
let injected = 0, already = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.name.endsWith(".html")) {
      let html = fs.readFileSync(p, "utf8");
      if (html.includes("/wp-ai-bridge.js")) { already++; continue; }
      if (html.includes("<head>")) html = html.replace("<head>", "<head>" + TAG);
      else if (html.includes("</title>")) html = html.replace("</title>", "</title>" + TAG);
      else continue;
      fs.writeFileSync(p, html);
      injected++;
    }
  }
}
walk("out");
console.log("AI bridge injected into " + injected + " page(s), already present in " + already);
'

echo "== export ready: $APP/out =="
