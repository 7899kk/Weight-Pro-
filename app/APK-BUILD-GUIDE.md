# WEIGHT PRO — Android APK Build Guide

Complete guide for building the WEIGHT PRO Android APK using Median.co, with alternative approaches using PWABuilder and Capacitor.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Median.co Build (Recommended)](#median-co-build-recommended)
3. [Configuring Health Connect in the APK](#configuring-health-connect-in-the-apk)
4. [Google Play Console Setup](#google-play-console-setup)
5. [Testing the APK](#testing-the-apk)
6. [Replacing the Placeholder URL](#replacing-the-placeholder-url)
7. [Alternative: PWABuilder](#alternative-pwabuilder)
8. [Alternative: Capacitor](#alternative-capacitor)
9. [Environment Setup Checklist](#environment-setup-checklist)
10. [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before you begin, ensure you have the following:

- **Median.co Account**: Sign up at [median.co](https://median.co) (Pro plan or higher for Health Connect plugin)
- **Google Play Developer Account**: $25 one-time fee at [play.google.com/console](https://play.google.com/console)
- **Firebase Project**: For push notifications at [console.firebase.google.com](https://console.firebase.google.com)
- **Deployed PWA URL**: The Next.js app must be deployed (Vercel, Netlify, or custom server)
- **Android Keystore**: For signing the release APK
- **App Icons**: 512x512 PNG (foreground), solid color background, monochrome variant

### PWA Deployment

The WEIGHT PRO app must be deployed and accessible via HTTPS before building the APK:

```bash
# Deploy to Vercel (recommended)
cd /home/z/my-project
npx vercel --prod

# The deployed URL will be something like:
# https://weight-pro.vercel.app
```

Copy this URL — you'll need it in the Median.co configuration.

---

## Median.co Build (Recommended)

Median.co (formerly GoNative) wraps your PWA into a native Android app with full access to device APIs including Health Connect.

### Step 1: Prepare App Icons

Create the following icon files in a `icons/` directory:

| File | Size | Description |
|------|------|-------------|
| `ic_launcher_foreground.png` | 512x512 | App icon foreground (transparent background) |
| `ic_launcher_background.png` | 512x512 | Solid pink background (#ec4899) |
| `ic_launcher_monochrome.png` | 512x512 | Monochrome icon for Android 13+ themed icons |
| `splash.png` | 512x512 | Splash screen logo |
| `brand.png` | 800x200 | "Scorpio Productions" brand text for splash |
| `notification_icon.png` | 96x96 | White silhouette icon for notifications |

You can generate these from the existing `public/app-logo.png`:

```bash
# Using ImageMagick or an online tool like romannurik.github.io/AndroidAssetStudio
# Upload public/app-logo.png to Android Asset Studio
# Select "Launcher Icons" → Adaptive
# Background color: #ec4899
# Download and extract to icons/ directory
```

### Step 2: Create a Median.co Project

1. Go to [median.co/app](https://median.co/app) and log in
2. Click **"Create New App"**
3. Select **"Android"** as the platform
4. Enter the app URL: `https://YOUR-DEPLOYED-URL.vercel.app` (replace with actual URL)
5. Click **"Create"**

### Step 3: Upload the Configuration

1. In the Median.co dashboard, navigate to **Configure → Advanced**
2. Switch to **"JSON Mode"**
3. Copy the contents of `median-config.json` from this project
4. **Replace all placeholder values** (see [Replacing the Placeholder URL](#replacing-the-placeholder-url))
5. Paste and save

### Step 4: Configure Health Connect Plugin

1. In the Median.co dashboard, go to **Plugins → Health Connect**
2. Enable the plugin
3. Select all 18 record types for both Read and Write permissions:
   - Steps, Heart Rate, Sleep, Total Calories, Active Calories
   - Distance, Weight, Floors Climbed, Blood Oxygen, Blood Pressure
   - Blood Glucose, VO2 Max, Exercise Sessions, Hydration
   - Resting Heart Rate, Respiratory Rate, Elevation Gained, Body Fat
4. Save the configuration

### Step 5: Configure Push Notifications

1. Go to **Plugins → Push Notifications**
2. Upload your `google-services.json` from Firebase
3. Configure notification channels (already defined in median-config.json)
4. Test push notifications from the dashboard

### Step 6: Upload Icons and Assets

1. Go to **Design → App Icons**
2. Upload the adaptive icon foreground image
3. Upload the adaptive icon background image
4. Upload the monochrome icon
5. Go to **Design → Splash Screen**
6. Upload splash image and brand image
7. Set background color to `#fdf2f8`

### Step 7: Build the APK

1. Go to **Build → Android**
2. Select **"Release Build"** for production (or **"Debug Build"** for testing)
3. For release build, upload your keystore file or let Median generate one
4. Click **"Build"** and wait (typically 5-15 minutes)
5. Download the generated APK/AAB file

### Step 8: Configure Signing (Release Build)

If you don't have a keystore, generate one:

```bash
keytool -genkey -v \
  -keystore weight-pro-release.jks \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -alias weight-pro \
  -storepass YOUR-KEYSTORE-PASSWORD \
  -keypass YOUR-KEY-PASSWORD
```

**Important**: Back up the keystore file and passwords securely. You cannot update the app on Google Play without the same keystore.

---

## Configuring Health Connect in the APK

Health Connect requires specific Android configuration that goes beyond standard permissions.

### Android Manifest Requirements

The Median.co config already includes these, but verify the following are present in the final manifest:

```xml
<!-- Health Connect permissions (Android 14+) -->
<uses-permission android:name="android.permission.health.READ_STEPS"/>
<uses-permission android:name="android.permission.health.WRITE_STEPS"/>
<uses-permission android:name="android.permission.health.READ_HEART_RATE"/>
<uses-permission android:name="android.permission.health.WRITE_HEART_RATE"/>
<uses-permission android:name="android.permission.health.READ_EXERCISE"/>
<uses-permission android:name="android.permission.health.WRITE_EXERCISE"/>
<uses-permission android:name="android.permission.health.READ_SLEEP"/>
<uses-permission android:name="android.permission.health.WRITE_SLEEP"/>
<uses-permission android:name="android.permission.health.READ_WEIGHT"/>
<uses-permission android:name="android.permission.health.WRITE_WEIGHT"/>
<uses-permission android:name="android.permission.health.READ_NUTRITION"/>
<uses-permission android:name="android.permission.health.WRITE_NUTRITION"/>
<uses-permission android:name="android.permission.health.READ_HYDRATION"/>
<uses-permission android:name="android.permission.health.WRITE_HYDRATION"/>
<uses-permission android:name="android.permission.health.READ_BLOOD_GLUCOSE"/>
<uses-permission android:name="android.permission.health.WRITE_BLOOD_GLUCOSE"/>
<uses-permission android:name="android.permission.health.READ_BLOOD_PRESSURE"/>
<uses-permission android:name="android.permission.health.WRITE_BLOOD_PRESSURE"/>
<uses-permission android:name="android.permission.health.READ_OXYGEN_SATURATION"/>
<uses-permission android:name="android.permission.health.WRITE_OXYGEN_SATURATION"/>
<uses-permission android:name="android.permission.health.READ_BODY_FAT"/>
<uses-permission android:name="android.permission.health.WRITE_BODY_FAT"/>
<uses-permission android:name="android.permission.health.READ_DISTANCE"/>
<uses-permission android:name="android.permission.health.WRITE_DISTANCE"/>
<uses-permission android:name="android.permission.health.READ_FLOORS_CLIMBED"/>
<uses-permission android:name="android.permission.health.WRITE_FLOORS_CLIMBED"/>
<uses-permission android:name="android.permission.health.READ_VO2_MAX"/>
<uses-permission android:name="android.permission.health.WRITE_VO2_MAX"/>
<uses-permission android:name="android.permission.health.READ_RESTING_HEART_RATE"/>
<uses-permission android:name="android.permission.health.WRITE_RESTING_HEART_RATE"/>
<uses-permission android:name="android.permission.health.READ_RESPIRATORY_RATE"/>
<uses-permission android:name="android.permission.health.WRITE_RESPIRATORY_RATE"/>
<uses-permission android:name="android.permission.health.READ_ELEVATION_GAINED"/>
<uses-permission android:name="android.permission.health.WRITE_ELEVATION_GAINED"/>
<uses-permission android:name="android.permission.health.READ_ACTIVE_CALORIES_BURNED"/>
<uses-permission android:name="android.permission.health.WRITE_ACTIVE_CALORIES_BURNED"/>
<uses-permission android:name="android.permission.health.READ_TOTAL_CALORIES_BURNED"/>
<uses-permission android:name="android.permission.health.WRITE_TOTAL_CALORIES_BURNED"/>
```

### Health Connect Activity Declaration

The app must declare an activity that handles the Health Connect permissions rationale intent:

```xml
<activity
    android:name=".HealthConnectPermissionsRationaleActivity"
    android:exported="true">
    <intent-filter>
        <action android:name="androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"/>
        <category android:name="android.intent.category.DEFAULT"/>
    </intent-filter>
</activity>
```

### JavaScript Bridge Integration

The Median.co build exposes `window.androidHealthConnect` with these methods:

```javascript
// Check availability
const available = window.androidHealthConnect.isHealthConnectAvailable();

// Request permissions
const result = await window.androidHealthConnect.requestPermissions(
  'StepsRecord,HeartRateRecord,WeightRecord'
);
// Returns: { granted: [...], denied: [...] }

// Read records
const data = await window.androidHealthConnect.readRecords(
  'StepsRecord',
  JSON.stringify({
    timeRangeFilter: {
      type: 'between',
      startTime: '2024-01-01T00:00:00.000Z',
      endTime: '2024-12-31T23:59:59.999Z'
    }
  })
);

// Insert records
await window.androidHealthConnect.insertRecords(
  JSON.stringify([{
    recordType: 'WeightRecord',
    time: new Date().toISOString(),
    weight: { unit: 'kilograms', value: 70.5 }
  }])
);

// Check current permissions
const perms = await window.androidHealthConnect.checkPermissions();

// Open Health Connect settings
window.androidHealthConnect.openHealthConnectSettings();
```

### Health Connect Data Type Reference

| Record Type | Read | Write | Description |
|-------------|------|-------|-------------|
| `StepsRecord` | ✅ | ✅ | Daily step count |
| `HeartRateRecord` | ✅ | ✅ | Heart rate samples (bpm) |
| `SleepSessionRecord` | ✅ | ✅ | Sleep sessions with stages |
| `TotalCaloriesBurnedRecord` | ✅ | ✅ | Total calories (kcal) |
| `ActiveCaloriesBurnedRecord` | ✅ | ✅ | Active calories (kcal) |
| `DistanceRecord` | ✅ | ✅ | Distance (meters) |
| `WeightRecord` | ✅ | ✅ | Body weight (kg) |
| `FloorsClimbedRecord` | ✅ | ✅ | Floors climbed |
| `OxygenSaturationRecord` | ✅ | ✅ | Blood oxygen SpO2 (%) |
| `BloodPressureRecord` | ✅ | ✅ | Blood pressure (mmHg) |
| `BloodGlucoseRecord` | ✅ | ✅ | Blood glucose (mg/dL) |
| `Vo2MaxRecord` | ✅ | ✅ | VO2 max (mL/kg/min) |
| `ExerciseSessionRecord` | ✅ | ✅ | Exercise sessions |
| `HydrationRecord` | ✅ | ✅ | Water intake (L) |
| `RestingHeartRateRecord` | ✅ | ✅ | Resting heart rate (bpm) |
| `RespiratoryRateRecord` | ✅ | ✅ | Breathing rate (breaths/min) |
| `ElevationGainedRecord` | ✅ | ✅ | Elevation gained (m) |
| `BodyFatRecord` | ✅ | ✅ | Body fat percentage |

---

## Google Play Console Setup

### Step 1: Create the App

1. Go to [Google Play Console](https://play.google.com/console)
2. Click **"Create App"**
3. Fill in the details:
   - **App name**: WEIGHT PRO
   - **Default language**: English
   - **App or game**: App
   - **Free or paid**: Free
4. Accept the Developer Program Policies and US export laws

### Step 2: Store Listing

1. Go to **Store Presence → Store Listing**
2. Fill in required fields:
   - **Short description** (80 chars): "Track calories, weight & health with AI. Indian food DB & Health Connect."
   - **Full description**:
     ```
     WEIGHT PRO is your all-in-one health tracker with AI-powered insights.

     Features:
     • Calorie & food tracking with Indian food database (500+ items)
     • Weight tracking with daily prompts and progress charts
     • Activity & workout logging with MET calculations
     • Sleep, hydration, and vitals tracking
     • AI chat assistant (GLM, Groq, Gemini, OpenRouter)
     • Barcode scanning (Open Food Facts database)
     • Food photo analysis with AI vision
     • Android Health Connect integration (18 data types)
     • Excel export with SheetJS
     • Progress photos
     • Achievements & streaks
     • Dark/light theme

     Made by Karthik | Scorpio Productions
     ```
   - Upload screenshots (phone, 7-inch tablet, 10-inch tablet)
   - Upload feature graphic (1024x500)
   - **Category**: Health & Fitness
   - **Tags**: calorie tracker, weight loss, health, fitness, nutrition

### Step 3: Content Rating

1. Go to **Store Presence → Content Rating**
2. Complete the IARC questionnaire
3. Select "Health & Fitness" category
4. Answer questions about:
   - No violence, no profanity, no controlled substances
   - Health data sharing: Yes (with Health Connect)
   - Digital goods purchases: No

### Step 4: Privacy Policy

1. Create a privacy policy page (hosted on your website)
2. Go to **App Content → Privacy Policy**
3. Enter the URL: `https://YOUR-DEPLOYED-URL.vercel.app/privacy`
4. The privacy policy must cover:
   - What health data is collected (weight, calories, vitals, etc.)
   - How Health Connect data is used
   - Third-party services (AI providers, Open Food Facts)
   - Data storage (local device + optional cloud sync)
   - User rights (data export, deletion)

### Step 5: Health Connect Declaration

1. Go to **App Content → Health Connect**
2. Click **"Start"** or **"Manage"**
3. Declare all 18 data types your app reads and writes
4. Provide justification for each data type:
   - **Steps**: Display daily step count and calculate activity levels
   - **Heart Rate**: Monitor cardiovascular health trends
   - **Sleep**: Track sleep quality and provide recommendations
   - **Weight**: Core feature — daily weight tracking
   - **Calories**: Calorie tracking and nutrition planning
   - **Hydration**: Water intake tracking and reminders
   - **Blood Pressure/Glucose/SpO2**: Vitals monitoring
   - **Exercise**: Activity logging and calorie calculation
   - **Body Fat/VO2 Max**: Fitness progress tracking
   - **Distance/Floors/Elevation**: Activity metrics
   - **Respiratory/Resting HR**: Health insights
5. Submit the declaration for Google review

### Step 6: Upload the AAB

1. Go to **Release → Production**
2. Click **"Create New Release"**
3. Upload the `.aab` file (Android App Bundle) from Median.co
4. Enter release notes:
   ```
   Initial release of WEIGHT PRO!

   • Full calorie & food tracking with Indian food database
   • Weight tracking with daily prompts
   • Android Health Connect integration
   • AI health assistant
   • Barcode scanning & food photo analysis
   • Sleep, hydration, and vitals tracking
   • Excel export and progress photos
   ```
5. Save and **"Review Release"**
6. Click **"Start Rollout to Production"**

### Step 7: Review Timeline

- **Internal testing**: Immediate
- **Closed testing**: 1-2 days
- **Open testing**: 1-3 days
- **Production**: 3-7 days (longer for Health Connect apps — may take up to 14 days)

---

## Testing the APK

### Install Debug APK

```bash
# Enable USB debugging on Android device
# Settings → About Phone → Tap Build Number 7 times
# Settings → Developer Options → USB Debugging → Enable

# Install the APK
adb install weight-pro-debug.apk

# Or for release APK
adb install weight-pro-release.apk
```

### Test Health Connect Integration

1. **Install Health Connect** on the test device:
   - Android 14+: Health Connect is built-in (Settings → Health Connect)
   - Android 13: Install from [Play Store](https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata)
2. **Open WEIGHT PRO** → Navigate to Health Connect page
3. **Grant permissions**: The app should request all 18 data types
4. **Verify data sync**: Check that steps, weight, and other metrics appear
5. **Test two-way sync**: Log weight in WEIGHT PRO → verify it appears in Health Connect

### Test Checklist

- [ ] App loads correctly with deployed URL
- [ ] Splash screen shows with typewriter animation (4.5s)
- [ ] Status bar is pink (#ec4899) with white text
- [ ] Navigation is fullscreen (no browser chrome)
- [ ] Camera opens for barcode scanning
- [ ] Camera opens for food photo analysis
- [ ] Push notifications are received
- [ ] Health Connect permissions are requested
- [ ] Health Connect data reads correctly (steps, HR, sleep, etc.)
- [ ] Weight data writes to Health Connect
- [ ] Hydration data writes to Health Connect
- [ ] Offline mode works when network is lost
- [ ] Dark/light theme toggle works
- [ ] Excel export saves to device storage
- [ ] Deep links open correct pages
- [ ] App resumes correctly after being backgrounded
- [ ] Back button navigation works properly

### ADB Logging

```bash
# Watch app logs
adb logcat | grep -i "weightpro\|healthconnect\|median"

# Watch Health Connect specific logs
adb logcat | grep -i "HealthConnect\|connect-client"

# Watch JavaScript console (Chrome DevTools)
# Connect device → chrome://inspect → Select WebView → Console tab
```

---

## Replacing the Placeholder URL

The `median-config.json` contains several placeholder values that must be replaced with real values before building:

### Placeholder Reference

| Placeholder | Replace With | Where to Find |
|-------------|-------------|---------------|
| `YOUR-DEPLOYED-URL.vercel.app` | Your actual deployed PWA URL | Vercel dashboard or `npx vercel ls` |
| `YOUR-FIREBASE-PROJECT-ID` | Firebase project ID | Firebase Console → Project Settings |
| `YOUR-FIREBASE-SENDER-ID` | Firebase Cloud Messaging sender ID | Firebase Console → Cloud Messaging |
| `YOUR-FIREBASE-API-KEY` | Firebase Web API key | Firebase Console → Project Settings → Web App |
| `YOUR-FIREBASE-APP-ID` | Firebase App ID | Firebase Console → Project Settings → Web App |
| `YOUR-KEYSTORE-PASSWORD` | Your keystore password | Generated when creating keystore |
| `YOUR-KEY-PASSWORD` | Your key password | Generated when creating keystore |

### Quick Replace Script

```bash
#!/bin/bash
# replace-placeholders.sh

DEPLOYED_URL="weight-pro-abc123.vercel.app"
FIREBASE_PROJECT_ID="weight-pro-prod"
FIREBASE_SENDER_ID="123456789"
FIREBASE_API_KEY="AIzaSy..."
FIREBASE_APP_ID="1:123456789:web:abc123"
KEYSTORE_PASS="your-secure-password"
KEY_PASS="your-secure-password"

sed -i \
  -e "s|YOUR-DEPLOYED-URL.vercel.app|$DEPLOYED_URL|g" \
  -e "s|YOUR-FIREBASE-PROJECT-ID|$FIREBASE_PROJECT_ID|g" \
  -e "s|YOUR-FIREBASE-SENDER-ID|$FIREBASE_SENDER_ID|g" \
  -e "s|YOUR-FIREBASE-API-KEY|$FIREBASE_API_KEY|g" \
  -e "s|YOUR-FIREBASE-APP-ID|$FIREBASE_APP_ID|g" \
  -e "s|YOUR-KEYSTORE-PASSWORD|$KEYSTORE_PASS|g" \
  -e "s|YOUR-KEY-PASSWORD|$KEY_PASS|g" \
  median-config.json

echo "Placeholders replaced successfully!"
```

### Deploy and Get URL

```bash
# Deploy to Vercel
npx vercel --prod

# The output will show the URL:
# 🔗  Production: https://weight-pro-xyz.vercel.app

# Use this URL as your DEPLOYED_URL
```

---

## Alternative: PWABuilder

PWABuilder (by Microsoft) is a free alternative for converting PWAs to native apps.

### Step 1: Validate Your PWA

1. Go to [pwabuilder.com](https://pwabuilder.com)
2. Enter your deployed PWA URL
3. Click **"Start"**
4. PWABuilder will analyze your manifest and service worker
5. Fix any issues reported (WEIGHT PRO should score well)

### Step 2: Package for Android

1. Click **"Package for stores"**
2. Select **"Android"**
3. Configure settings:
   - **Package name**: `com.scorpioproductions.weightpro`
   - **App name**: WEIGHT PRO
   - **Launcher name**: WEIGHT PRO
   - **Theme color**: `#ec4899`
   - **Background color**: `#fdf2f8`
4. Click **"Generate"** and download the APK

### Limitations of PWABuilder

- ❌ **No Health Connect plugin** — cannot access Android Health Connect API
- ❌ **No custom JavaScript bridge** — limited native API access
- ❌ **No barcode scanner plugin** — relies on web APIs only
- ❌ **Limited push notification support** — requires additional setup
- ✅ Free and fast
- ✅ Good for basic PWA wrapping
- ✅ Trusted Signing with digital asset links

### When to Use PWABuilder

Use PWABuilder if you want a **quick, free** Android app without Health Connect integration. The app will still work with web-based features (AI chat, food logging, etc.) but won't have native Health Connect sync.

---

## Alternative: Capacitor

Capacitor (by Ionic) provides a more developer-centric approach with full native API access.

### Step 1: Install Capacitor

```bash
cd /home/z/my-project

# Install Capacitor core and CLI
npm install @capacitor/core @capacitor/cli
npm install @capacitor/android

# Initialize Capacitor
npx cap init "WEIGHT PRO" "com.scorpioproductions.weightpro" \
  --web-dir=".next/static" \
  --config=capacitor.config.ts
```

### Step 2: Create capacitor.config.ts

```typescript
import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.scorpioproductions.weightpro',
  appName: 'WEIGHT PRO',
  webDir: 'out', // After `npx next export`
  server: {
    url: 'https://YOUR-DEPLOYED-URL.vercel.app',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 4500,
      launchAutoHide: true,
      backgroundColor: '#fdf2f8',
      showSpinner: false,
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#ec4899',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_weight_pro',
      iconColor: '#ec4899',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
  android: {
    backgroundColor: '#fdf2f8',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
```

### Step 3: Add Android Platform

```bash
# Export Next.js static site
npx next export

# Add Android platform
npx cap add android

# Sync web assets
npx cap sync android
```

### Step 4: Add Health Connect Plugin

Create a custom Capacitor plugin for Health Connect:

```bash
npm install @capacitor/plugin-cli
npx @capacitor/cli plugin generate
# Name: HealthConnect
# Package: com.scorpioproductions.weightpro.plugins
```

Or use a community plugin (if available):

```bash
# Check for existing Health Connect Capacitor plugins
npm search capacitor health connect
```

### Step 5: Update Android Manifest

Edit `android/app/src/main/AndroidManifest.xml` and add all Health Connect permissions (see [Configuring Health Connect](#configuring-health-connect-in-the-apk)).

### Step 6: Add Health Connect Dependency

Edit `android/app/build.gradle`:

```gradle
dependencies {
    implementation 'androidx.health.connect:connect-client:1.1.0-alpha07'
    // ... other dependencies
}
```

### Step 7: Build with Android Studio

```bash
# Open in Android Studio
npx cap open android

# Build → Generate Signed Bundle / APK
# Select "Android App Bundle" for Play Store
# Or "APK" for direct distribution
```

### Pros and Cons of Capacitor

- ✅ Full native API access
- ✅ Custom Health Connect plugin possible
- ✅ Open source and free
- ✅ Active community and ecosystem
- ❌ Requires Android Studio and Java/Knowledge
- ❌ More complex setup than Median.co
- ❌ Must maintain native Android code
- ❌ Next.js static export has limitations (no SSR routes)

---

## Environment Setup Checklist

Complete this checklist before building the APK:

### Development Environment

- [ ] Node.js 18+ installed (`node -v`)
- [ ] Bun runtime installed (`bun -v`)
- [ ] Git installed and configured
- [ ] VS Code with recommended extensions

### PWA Readiness

- [ ] App deployed to HTTPS URL (Vercel/Netlify)
- [ ] `manifest.json` is valid and accessible at `/manifest.json`
- [ ] Service worker (`sw.js`) is registered and functional
- [ ] All app icons exist in `/public/` directory
- [ ] App loads and functions correctly in mobile Chrome
- [ ] Offline mode works in browser

### Median.co Configuration

- [ ] `median-config.json` placeholder URLs replaced
- [ ] Firebase project created and configured
- [ ] `google-services.json` downloaded from Firebase
- [ ] App icons prepared (adaptive + splash + notification)
- [ ] Keystore generated for release signing
- [ ] Health Connect record types selected (all 18)

### Google Play Console

- [ ] Developer account created ($25 fee)
- [ ] App created with correct package name
- [ ] Store listing completed (descriptions, screenshots, graphics)
- [ ] Content rating questionnaire completed
- [ ] Privacy policy URL added
- [ ] Health Connect declaration submitted and approved
- [ ] Data safety section completed

### Testing

- [ ] Debug APK tested on physical Android device
- [ ] Health Connect permissions granted and verified
- [ ] All app features work in native wrapper
- [ ] Push notifications received and displayed
- [ ] Camera access works (barcode + photo)
- [ ] Offline mode works in native app
- [ ] Back button navigation works correctly
- [ ] No crashes on rotation or resume

### Pre-Launch

- [ ] Release APK signed with production keystore
- [ ] AAB uploaded to Google Play Console
- [ ] Internal test track tested by at least 3 users
- [ ] All critical bugs fixed
- [ ] Release notes prepared
- [ ] Rollout to production initiated

---

## Troubleshooting

### Common Issues

#### 1. White Screen on Launch

**Cause**: PWA URL is unreachable or SSL certificate issue.

**Fix**:
```bash
# Verify your PWA URL loads in Chrome
curl -I https://YOUR-DEPLOYED-URL.vercel.app

# Check SSL certificate
openssl s_client -connect YOUR-DEPLOYED-URL.vercel.app:443
```

#### 2. Health Connect Permissions Not Showing

**Cause**: Health Connect is not installed on the device, or the APK was signed with a debug key.

**Fix**:
- Install Health Connect from Play Store
- Use a release-signed APK (debug APKs may not work with Health Connect on some devices)
- Ensure the package name matches the Google Play Console registration

#### 3. Camera Not Opening

**Cause**: Camera permission not granted or not declared in manifest.

**Fix**:
- Check that `android.permission.CAMERA` is in the permissions list
- Verify the app requests camera permission at runtime
- Test with: `adb shell pm list permissions -g`

#### 4. Push Notifications Not Received

**Cause**: Firebase not configured or google-services.json missing.

**Fix**:
- Verify Firebase project is linked to the app
- Check that `google-services.json` is in the correct location
- Test FCM token generation: `adb logcat | grep -i "firebase\|fcm"`

#### 5. Offline Mode Not Working

**Cause**: Service worker not caching resources properly.

**Fix**:
- Verify `sw.js` is accessible at the root URL
- Check Cache API in Chrome DevTools: Application → Cache Storage
- Ensure `offlineSupport.enabled` is `true` in median-config.json

#### 6. APK Too Large

**Cause**: Unnecessary resources or native libraries included.

**Fix**:
- Use Android App Bundle (AAB) instead of APK
- Enable ProGuard/R8 minification
- Remove unused density-specific resources
- Target: APK < 50MB, AAB with dynamic feature delivery

#### 7. Health Connect Data Returns Empty

**Cause**: No health data on the test device, or permissions not fully granted.

**Fix**:
- Install Samsung Health or Google Fit and add some test data
- Grant permissions explicitly in Health Connect settings
- Use `adb shell am start -a androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE`

---

## Quick Reference

### File Locations

| File | Purpose |
|------|---------|
| `median-config.json` | Median.co build configuration |
| `public/manifest.json` | PWA manifest |
| `public/sw.js` | Service worker |
| `public/app-logo.png` | App icon (1024x1024) |
| `src/lib/health-connect.ts` | Health Connect service utility |
| `src/components/pages/HealthConnectPage.tsx` | HC management page |

### Key URLs

| Resource | URL |
|----------|-----|
| Median.co Dashboard | [median.co/app](https://median.co/app) |
| Median.co Docs | [docs.median.co](https://docs.median.co) |
| Google Play Console | [play.google.com/console](https://play.google.com/console) |
| Firebase Console | [console.firebase.google.com](https://console.firebase.google.com) |
| PWABuilder | [pwabuilder.com](https://pwabuilder.com) |
| Capacitor Docs | [capacitorjs.com/docs](https://capacitorjs.com/docs) |
| Health Connect Docs | [developer.android.com/health-connect](https://developer.android.com/health-and-fitness/guides/health-connect) |
| Android Asset Studio | [romannurik.github.io/AndroidAssetStudio](https://romannurik.github.io/AndroidAssetStudio/) |

---

*Built with ❤️ by Karthik | Scorpio Productions*
