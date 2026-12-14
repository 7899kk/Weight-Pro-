#!/bin/bash
# =============================================================================
# WEIGHT PRO — builds the signed APK from the static web export.
# (This file is part of the patch/ overlay and ships inside the source zip.)
#
# Pure Android SDK command-line build — no Gradle, no Android Studio:
#   aapt2 compile/link  ->  resources + assets (the out/ web build)
#   javac + d8          ->  MainActivity.dex (WebView wrapper)
#   zip                 ->  inject classes.dex
#   zipalign + apksigner->  aligned, signed APK
#
# Inputs:
#   ANDROID_SDK_ROOT  — SDK with platforms;android-34 + build-tools;34.0.0
#   $HERE/../app/out  — static export produced by make-export.sh
#   KEYSTORE_BASE64 / KEYSTORE_PASSWORD / KEY_ALIAS / KEY_PASSWORD
#                     — optional release signing (a debug key is generated
#                       when these are absent so the build never fails)
# Output:
#   $HERE/weight-pro.apk
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HERE/../app"
OUT="$APP/out"
RES_DIR="$HERE/res"
PKG="com.scorpioproductions.weightpro"
VERSION_NAME="1.1.0"
VERSION_CODE="2"
APK_OUT="$HERE/weight-pro.apk"

test -f "$OUT/index.html" || { echo "ERROR: $OUT/index.html missing — run make-export.sh first"; exit 1; }
SDK="${ANDROID_SDK_ROOT:?ANDROID_SDK_ROOT is not set}"
BT="$SDK/build-tools/34.0.0"
test -x "$BT/aapt2" || { echo "ERROR: aapt2 not found in $BT"; exit 1; }
PLATFORM="$SDK/platforms/android-34/android.jar"
test -f "$PLATFORM" || { echo "ERROR: android.jar not found at $PLATFORM"; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
echo "== apk build: workdir $WORK =="
mkdir -p "$WORK/res/values" "$WORK/java" "$WORK/classes" "$WORK/dex"

# -----------------------------------------------------------------------------
# 1. Launcher icons (generated from the logo when missing)
# -----------------------------------------------------------------------------
if [ ! -f "$RES_DIR/mipmap-xxxhdpi/ic_launcher.png" ]; then
  echo "== icons =="
  node "$HERE/gen-icons.mjs" "$RES_DIR" "$APP/public"
fi

# -----------------------------------------------------------------------------
# 2. Resources: app name + manifest
# -----------------------------------------------------------------------------
cat > "$WORK/res/values/strings.xml" <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="app_name">Weight Pro</string>
</resources>
EOF

cat > "$WORK/AndroidManifest.xml" <<EOF
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="$PKG">

  <uses-permission android:name="android.permission.INTERNET" />
  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

  <application
      android:label="@string/app_name"
      android:icon="@mipmap/ic_launcher"
      android:allowBackup="true"
      android:hardwareAccelerated="true"
      android:usesCleartextTraffic="false"
      android:theme="@android:style/Theme.DeviceDefault.NoActionBar">

    <activity
        android:name=".MainActivity"
        android:exported="true"
        android:configChanges="orientation|screenSize|keyboardHidden|uiMode"
        android:windowSoftInputMode="adjustResize">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
    </activity>
  </application>
</manifest>
EOF

# -----------------------------------------------------------------------------
# 3. MainActivity — the WebView shell that runs the exported app
# -----------------------------------------------------------------------------
mkdir -p "$WORK/java/com/scorpioproductions/weightpro"
cat > "$WORK/java/com/scorpioproductions/weightpro/MainActivity.java" <<'EOF'
package com.scorpioproductions.weightpro;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/index.html";
    private static final int BRAND_BG = Color.parseColor("#0B0D17");
    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(BRAND_BG);
        getWindow().setNavigationBarColor(BRAND_BG);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        // fetch()/XHR from the file:// origin to https AI endpoints
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100); // keep the layout independent of system font scale
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl().toString());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.setBackgroundColor(BRAND_BG);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    // file:// URLs stay in the app; everything else opens outside
    private boolean handleUrl(String url) {
        if (url == null || url.startsWith("file://") || url.startsWith("about:")) {
            return false;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) {
        }
        return true;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
EOF

# -----------------------------------------------------------------------------
# 4. aapt2: compile resources, link with the web build as assets
# -----------------------------------------------------------------------------
echo "== aapt2 compile =="
# bring the launcher icons into the compile set
if [ -d "$RES_DIR" ]; then
  cp -r "$RES_DIR"/mipmap-* "$WORK/res/" 2>/dev/null || true
fi
"$BT/aapt2" compile --dir "$WORK/res" -o "$WORK/res.zip"
echo "== aapt2 link (assets = the web export) =="
"$BT/aapt2" link \
  -o "$WORK/base.apk" \
  -I "$PLATFORM" \
  --manifest "$WORK/AndroidManifest.xml" \
  -A "$OUT" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  --auto-add-overlay \
  "$WORK/res.zip"

# -----------------------------------------------------------------------------
# 5. javac + d8: compile and dex the WebView shell
# -----------------------------------------------------------------------------
echo "== javac + d8 =="
javac --release 8 -nowarn -classpath "$PLATFORM" -d "$WORK/classes" \
  "$WORK/java/com/scorpioproductions/weightpro/MainActivity.java"

"$BT/d8" --release --lib "$PLATFORM" --min-api 24 \
  --output "$WORK/dex" \
  "$WORK/classes/com/scorpioproductions/weightpro/MainActivity.class"

# -----------------------------------------------------------------------------
# 6. Inject classes.dex into the APK
# -----------------------------------------------------------------------------
echo "== package =="
if command -v zip >/dev/null 2>&1; then
  (cd "$WORK/dex" && zip -q "$WORK/base.apk" classes.dex)
else
  python3 - "$WORK/base.apk" "$WORK/dex/classes.dex" <<'PYEOF'
import sys, zipfile
apk, dex = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk, "a", zipfile.ZIP_DEFLATED) as z:
    z.write(dex, "classes.dex")
PYEOF
fi

# -----------------------------------------------------------------------------
# 7. zipalign + sign
# -----------------------------------------------------------------------------
echo "== zipalign + apksigner =="
"$BT/zipalign" -f 4 "$WORK/base.apk" "$WORK/aligned.apk"

if [ -n "${KEYSTORE_BASE64:-}" ]; then
  echo "== signing with the provided release keystore =="
  echo "$KEYSTORE_BASE64" | base64 -d > "$WORK/release.keystore"
  KS_ARGS=(--ks "$WORK/release.keystore"
           --ks-key-alias "${KEY_ALIAS:-weightpro}"
           --ks-pass "env:KEYSTORE_PASSWORD"
           --key-pass "env:${KEY_PASSWORD:-KEYSTORE_PASSWORD}")
else
  echo "== no release keystore found — using a local debug key =="
  echo "   (set KEYSTORE_BASE64 + KEYSTORE_PASSWORD + KEY_ALIAS + KEY_PASSWORD"
  echo "    as repo secrets for a stable signature across builds)"
  keytool -genkeypair -keystore "$WORK/debug.keystore" \
    -storepass android -keypass android -alias weightpro \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Weight Pro, O=Scorpio Productions, C=IN" >/dev/null 2>&1
  KS_ARGS=(--ks "$WORK/debug.keystore" --ks-key-alias weightpro \
           --ks-pass pass:android --key-pass pass:android)
fi

"$BT/apksigner" sign "${KS_ARGS[@]}" --out "$APK_OUT" "$WORK/aligned.apk"
"$BT/apksigner" verify "$APK_OUT"

echo ""
echo "== APK ready =="
ls -lh "$APK_OUT" | awk '{print "   size: " $5 "  (" $9 ")"}'
if command -v sha256sum >/dev/null 2>&1; then
  echo "   sha256: $(sha256sum "$APK_OUT" | awk '{print $1}')"
fi
echo "   version: $VERSION_NAME (code $VERSION_CODE) — package $PKG"
