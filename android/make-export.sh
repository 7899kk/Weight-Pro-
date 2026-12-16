#!/bin/bash
# Builds the static web export that goes inside the APK.
# API routes are moved away for the export and put back after the build,
# so the source tree stays unchanged.
#
# Rules:
#   - No API key is baked into the build. The APK ships key-free.
#     The user adds a key in the app (Settings -> AI, passcode protected).
#   - The AI bridge script tag is RELATIVE, so it loads from the APK assets.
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
# 2. Inject the bridge <script> tag into every exported HTML page.
#    The src is RELATIVE: the APK serves pages from its asset folder, so an
#    absolute src="/wp-ai-bridge.js" would not load and every /api call would
#    fail.
# ---------------------------------------------------------------------------
echo "== bridge injection =="
node -e '
const fs = require("fs");
const path = require("path");
let injected = 0, already = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.name.endsWith(".html")) {
      const rel = path.relative(path.dirname(p), path.join("out", "wp-ai-bridge.js")).replace(/\\/g, "/");
      const TAG = "<script src=\"" + rel + "\"></script>";
      let html = fs.readFileSync(p, "utf8");
      if (html.includes("wp-ai-bridge.js")) { already++; continue; }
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

if [ ! -f out/wp-ai-bridge.js ]; then
  echo "static export failed: out/wp-ai-bridge.js missing"
  exit 1
fi

echo "== export ready: $APP/out =="
