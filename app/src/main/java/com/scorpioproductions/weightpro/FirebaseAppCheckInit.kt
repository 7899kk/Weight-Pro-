package com.scorpioproductions.weightpro

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.recaptcha.RecaptchaAppCheckProviderFactory
import java.security.MessageDigest

private const val TAG = "AppCheckInit"

private const val DEBUG_TOKEN_EXTRA = "FIREBASE_APPCHECK_DEBUG_TOKEN"
private const val DEBUG_STORE_PREFIX = "com.google.firebase.appcheck.debug.store."
private const val DEBUG_SECRET_KEY = "com.google.firebase.appcheck.debug.DEBUG_SECRET"
private const val RECAPTCHA_SITE_KEY_RES = "recaptcha_site_key"

@Volatile
private var appCheckProviderInstalled: Boolean = false

@Volatile
private var appCheckInitError: String? = null

private fun resolveRecaptchaSiteKey(context: Context): String {
    val dynamicValue = runCatching {
        val resId = context.resources.getIdentifier(RECAPTCHA_SITE_KEY_RES, "string", context.packageName)
        if (resId != 0) context.getString(resId).trim() else ""
    }.getOrDefault("")
    if (dynamicValue.isNotBlank()) return dynamicValue

    // Direct R.string fallback also prevents resource shrinkers from dropping recaptcha_site_key.
    return runCatching { context.getString(R.string.recaptcha_site_key).trim() }.getOrDefault("")
}

/**
 * Configures Firebase App Check before any Compose UI, ViewModel, or Firebase call.
 * Must be invoked from MainActivity.onCreate() after super.onCreate(savedInstanceState),
 * passing the launch intent so debug/test environments can inject their debug secret.
 */
fun configureAppCheck(context: Context, intent: Intent?) {
    appCheckProviderInstalled = false
    appCheckInitError = null
    try {
        if (FirebaseApp.getApps(context).isEmpty()) {
            FirebaseApp.initializeApp(context)
        }

        if (BuildConfig.DEBUG) {
            val debugToken = intent?.getStringExtra(DEBUG_TOKEN_EXTRA)
            if (!debugToken.isNullOrEmpty()) {
                val persistenceKey = FirebaseApp.getInstance().persistenceKey
                val prefs = context.getSharedPreferences(
                    "$DEBUG_STORE_PREFIX$persistenceKey",
                    Context.MODE_PRIVATE
                )
                // Synchronous commit() avoids a race before DebugAppCheckProviderFactory reads the secret.
                prefs.edit()
                    .putString(DEBUG_SECRET_KEY, debugToken)
                    .commit()
                Log.d(TAG, "App Check debug secret configured successfully.")
            } else {
                Log.w(TAG, "No debug token found in Intent extra.")
            }

            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                DebugAppCheckProviderFactory.getInstance()
            )
            appCheckProviderInstalled = true
            Log.d(TAG, "DebugAppCheckProviderFactory installed.")
        } else {
            val siteKey = resolveRecaptchaSiteKey(context)
            when {
                siteKey.isBlank() -> {
                    val err = "recaptcha_site_key string resource is missing or blank in this release build."
                    appCheckInitError = err
                    Log.e(TAG, err)
                }
                siteKey.equals("recaptcha-site-key-pending-publish", ignoreCase = true) -> {
                    val err = "recaptcha_site_key is still set to 'recaptcha-site-key-pending-publish'."
                    appCheckInitError = err
                    Log.e(TAG, err)
                }
                else -> {
                    FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                        RecaptchaAppCheckProviderFactory.getInstance(siteKey)
                    )
                    appCheckProviderInstalled = true
                    Log.d(TAG, "RecaptchaAppCheckProviderFactory installed.")
                }
            }
        }
    } catch (e: Exception) {
        val msg = e.localizedMessage?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName
        appCheckInitError = msg
        Log.e(TAG, "Failed to initialize Firebase App Check", e)
    }
}

@Suppress("DEPRECATION")
private fun readSigningCertSha256(context: Context): String = runCatching {
    val pm = context.packageManager
    val certBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val info = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
        val signingInfo = info.signingInfo ?: return@runCatching ""
        val sig = if (signingInfo.hasMultipleSigners()) {
            signingInfo.apkContentsSigners.firstOrNull()
        } else {
            signingInfo.signingCertificateHistory.firstOrNull()
        }
        sig?.toByteArray()
    } else {
        val info = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
        info.signatures?.firstOrNull()?.toByteArray()
    } ?: return@runCatching ""
    val digest = MessageDigest.getInstance("SHA-256").digest(certBytes)
    digest.joinToString(":") { "%02X".format(it) }
}.getOrDefault("")

data class AppCheckDiagnosticStatus(
    val firebaseInitialized: Boolean,
    val projectId: String,
    val packageName: String,
    val isPlaceholderConfig: Boolean,
    val isDebugBuild: Boolean,
    val providerLabel: String,
    val debugTokenStored: Boolean,
    val recaptchaKeyPresent: Boolean,
    val recaptchaKeyPendingPublish: Boolean,
    val providerInstalled: Boolean = true,
    val initError: String? = null,
    val signingSha256: String = ""
) {
    val isReady: Boolean
        get() = firebaseInitialized && !isPlaceholderConfig && providerInstalled && initError == null && (
            if (isDebugBuild) true else (recaptchaKeyPresent && !recaptchaKeyPendingPublish)
        )
}

/**
 * Inspects local Firebase & App Check configuration without ever returning raw secrets or tokens.
 */
fun inspectAppCheckStatus(context: Context): AppCheckDiagnosticStatus {
    val app = runCatching {
        if (FirebaseApp.getApps(context).isEmpty()) {
            FirebaseApp.initializeApp(context)
        }
        FirebaseApp.getInstance()
    }.getOrNull()

    val projectId = app?.options?.projectId.orEmpty().ifBlank { "Not configured" }
    val isPlaceholder = projectId.contains("placeholder", ignoreCase = true) ||
        projectId.contains("remixed-project-id", ignoreCase = true) ||
        projectId == "Not configured"

    val debugTokenStored = if (BuildConfig.DEBUG && app != null) {
        runCatching {
            val prefs = context.getSharedPreferences(
                "$DEBUG_STORE_PREFIX${app.persistenceKey}",
                Context.MODE_PRIVATE
            )
            !prefs.getString(DEBUG_SECRET_KEY, null).isNullOrBlank()
        }.getOrDefault(false)
    } else false

    val recaptchaValue = resolveRecaptchaSiteKey(context)
    val recaptchaPending = recaptchaValue.equals("recaptcha-site-key-pending-publish", ignoreCase = true)

    return AppCheckDiagnosticStatus(
        firebaseInitialized = app != null,
        projectId = projectId,
        packageName = context.packageName,
        isPlaceholderConfig = isPlaceholder,
        isDebugBuild = BuildConfig.DEBUG,
        providerLabel = if (BuildConfig.DEBUG) "DebugAppCheckProvider" else "reCAPTCHA Enterprise",
        debugTokenStored = debugTokenStored,
        recaptchaKeyPresent = recaptchaValue.isNotBlank(),
        recaptchaKeyPendingPublish = recaptchaPending,
        providerInstalled = appCheckProviderInstalled,
        initError = appCheckInitError,
        signingSha256 = readSigningCertSha256(context)
    )
}
