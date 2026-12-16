#!/bin/bash
# Builds and signs the WEIGHT PRO APK without Gradle:
# aapt2 (resources) -> javac -> d8 (dex) -> zip -> zipalign -> apksigner
#
# Works locally and on GitHub Actions.
# Local:  SDK=/tmp/android/sdk JAVA_HOME=/tmp/android/jdk bash build-apk.sh
# CI:     SDK from ANDROID_SDK_ROOT, JDK from the runner
set -e

HERE="$(cd "$(dirname "$0")" && pwd)"
SDK="${SDK:-${ANDROID_SDK_ROOT:-/tmp/android/sdk}}"
BUILD_TOOLS="${BUILD_TOOLS_VERSION:-34.0.0}"
BT="$SDK/build-tools/$BUILD_TOOLS"
PLATFORM="$SDK/platforms/android-34/android.jar"
BUILD="$HERE/build"
NAME=weight-pro
APP_PKG=com/scorpioproductions/weightpro2

if [ -n "${JAVA_HOME:-}" ] && [ -d "${JAVA_HOME}/bin" ]; then
  export PATH="$JAVA_HOME/bin:$PATH"
fi
export PATH="$BT:$PATH"

if [ ! -f "$PLATFORM" ]; then
  echo "android.jar not found at $PLATFORM"
  exit 1
fi

rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex"

echo "== assets =="
rm -rf "$HERE/assets/app"
mkdir -p "$HERE/assets"
cp -r "$HERE/../app/out" "$HERE/assets/app"

echo "== resources =="
"$BT/aapt2" compile --dir "$HERE/res" -o "$BUILD/res.zip"
"$BT/aapt2" link \
  -o "$BUILD/$NAME-unsigned.apk" \
  -I "$PLATFORM" \
  --manifest "$HERE/AndroidManifest.xml" \
  -A "$HERE/assets" \
  --auto-add-overlay \
  "$BUILD/res.zip"

echo "== java =="
find "$HERE/src" -name '*.java' > "$BUILD/sources.txt"
if ! javac -source 11 -target 11 -nowarn -encoding UTF-8 \
  -classpath "$PLATFORM" -d "$BUILD/classes" @"$BUILD/sources.txt" > "$BUILD/javac.log" 2>&1; then
  echo "ERROR: javac failed"
  cat "$BUILD/javac.log"
  exit 1
fi
grep -v "^warning" "$BUILD/javac.log" || true
if [ ! -f "$BUILD/classes/$APP_PKG/MainActivity.class" ]; then
  echo "ERROR: MainActivity.class was not produced"
  exit 1
fi

echo "== dex =="
find "$BUILD/classes" -name '*.class' > "$BUILD/classes.txt"
"$BT/d8" --lib "$PLATFORM" --min-api 24 --output "$BUILD/dex" @"$BUILD/classes.txt"

echo "== package =="
cd "$BUILD/dex" && zip -q "$BUILD/$NAME-unsigned.apk" classes.dex && cd "$HERE"
"$BT/zipalign" -f -p 4 "$BUILD/$NAME-unsigned.apk" "$BUILD/$NAME-aligned.apk"

echo "== sign =="
if [ -n "${KEYSTORE_BASE64:-}" ]; then
  KS="$BUILD/release.keystore"
  echo "$KEYSTORE_BASE64" | base64 -d > "$KS"
  ALIAS="${KEY_ALIAS:-weightpro}"
  KS_PASS="${KEYSTORE_PASSWORD:?KEYSTORE_PASSWORD is required}"
  K_PASS="${KEY_PASSWORD:-$KS_PASS}"
else
  KS="$BUILD/debug.keystore"
  keytool -genkeypair -keystore "$KS" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US"
  ALIAS=androiddebugkey
  KS_PASS=android
  K_PASS=android
fi

"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$KS_PASS" --key-pass "pass:$K_PASS" \
  --ks-key-alias "$ALIAS" --out "$HERE/$NAME.apk" "$BUILD/$NAME-aligned.apk"
"$BT/apksigner" verify --print-certs "$HERE/$NAME.apk" | head -5

ls -lh "$HERE/$NAME.apk"
echo "== DONE =="
