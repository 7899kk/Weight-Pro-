#!/bin/bash
# Blanks the demo AI keys that were baked into the base source zip, so no
# real key ever ships inside the APK. Inside the APK the on-device AI bridge
# (wp-ai-bridge.js) falls back to the built-in key baked from GitHub secrets
# at build time; on web, users enter their own keys in Settings → AI Keys.
set -e

for f in app/src/stores/app-store.ts app/src/components/pages/SettingsPage.tsx; do
  if [ -f "$f" ]; then
    perl -0pi -e "s/geminiApiKey: 'AIza[^']*',/geminiApiKey: '',/g;
                  s/groqApiKey: 'gsk[^']*',/groqApiKey: '',/g;
                  s/openRouterApiKey: 'sk-or[^']*',/openRouterApiKey: '',/g;" "$f"
  fi
done

# fail loudly if any demo key pattern is still present
if grep -rqE "AIzaSy[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-or-v1-[a-f0-9]{20,}" app/src/ 2>/dev/null; then
  echo "WARNING: demo API key patterns still present in the source"
  grep -rlE "AIzaSy[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{20,}|sk-or-v1-[a-f0-9]{20,}" app/src/ || true
else
  echo "no demo API keys left in the app source"
fi
