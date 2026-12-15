#!/bin/bash
# Builds the static web export that goes inside the APK.
# API routes are moved away for the export and put back after the build,
# so the source tree stays unchanged.
#
# WEIGHT PRO additions (this file is part of the patch/ overlay):
#   1. PNG icons are generated from the SVG logo when missing.
#   2. The bridge placeholders are blanked, so NO API key is baked into the
#      APK. The user enters the AI key inside the app.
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
# 2. No baked keys. Blank any placeholder so the bridge never sends a
#    placeholder string as a key. Keys come only from the phone (Settings).
# ---------------------------------------------------------------------------
if [ -f out/wp-ai-bridge.js ]; then
  echo "== ai key: none baked (key stays on the phone) =="
  node -e '
const fs = require("fs");
let s = fs.readFileSync("out/wp-ai-bridge.js", "utf8");
s = s.replace(/__BUILTIN_[A-Z_]+__/g, "");
fs.writeFileSync("out/wp-ai-bridge.js", s);
const left = (s.match(/__BUILTIN_[A-Z_]+__/g) || []).length;
console.log("placeholders left: " + left + (left === 0 ? " (ok)" : " (WARNING)"));
'
else
  echo "WARN: out/wp-ai-bridge.js not found — the patch overlay was not applied?"
fi

# Fail the build if a real looking key got into the exported app.
if grep -rqE "AIzaSy[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-or-v1-[a-f0-9]{20,}" out/ 2>/dev/null; then
  echo "BUILD STOPPED: an API key pattern was found in the web export"
  grep -rlE "AIzaSy[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-or-v1-[a-f0-9]{20,}" out/ || true
  exit 1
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
