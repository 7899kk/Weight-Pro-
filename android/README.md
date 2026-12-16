# WEIGHT PRO — Android APK

A small WebView shell around the static web build of the app in `../app`.
No Gradle, no Android Studio. The APK is built and signed with the Android
command line tools only.

## Build on GitHub (recommended)

The APK is built by GitHub Actions, not on a laptop.

1. Push the folder that holds `app/` and `android/` to the repo.
2. Open the repo on GitHub → **Actions** → **Build APK** → **Run workflow**.
3. When the job is green, open the run and download the artifact
   **weight-pro-apk**. Inside it is `weight-pro.apk`.

The workflow file is `.github/workflows/build-apk.yml`.

Signing:

- Without secrets the APK is signed with a debug key. It installs, but Play
  Store will not accept it, and an update needs the same key.
- To use your own key, add these repo secrets
  (Settings → Secrets and variables → Actions):
  - `KEYSTORE_BASE64` – your `.keystore` file, `base64 -w0 my.keystore`
  - `KEYSTORE_PASSWORD` – the store password
  - `KEY_ALIAS` – the key alias
  - `KEY_PASSWORD` – the key password

## Build on a computer (same steps as CI)

```bash
# 1. static web export -> app/out
bash android/make-export.sh

# 2. APK
SDK=/path/to/android-sdk JAVA_HOME=/path/to/jdk bash android/build-apk.sh
```

`make-export.sh` moves `src/app/api` away for the export and puts it back after
the build, so the repo stays deployable on Vercel.

## What the APK contains

- `assets/app` — the static export of the Next.js app.
- WebView loads it from the fake origin `https://weightpro.local`, so
  `/_next/...`, `localStorage`, the service worker and the camera file picker
  work like on the web.
- Data stays on the phone in `localStorage`. There is no server.

## Security settings

- `usesCleartextTraffic=false` — only HTTPS traffic is allowed.
- `allowBackup=false` — health data is not copied into cloud backups.
- Permissions: INTERNET, ACCESS_NETWORK_STATE, CAMERA, VIBRATE.
- No API key is inside the APK. The user pastes their own free Google AI Studio
  key in Settings → AI Keys. It is stored on the phone and sent only to Google.
- Passwords are never stored as text. The app keeps a random salt and a salted
  SHA-256 hash in localStorage.

## Works / does not work in the APK

Works: food log, food database, photo → calorie (with the user's own free
Groq key, 30 photos a day, Gemini as optional backup), pick a photo from the gallery,
paste a photo from the clipboard, weight, activity, strength training (sets,
PR, rest timer), sleep, water, vitals, BMI, analytics, achievements, reports,
export to Excel, sign up and sign in, settings.

Does not work: AI chat and the AI weekly report, barcode lookup, email
verification and Health Connect sync. These need a server or native code.
