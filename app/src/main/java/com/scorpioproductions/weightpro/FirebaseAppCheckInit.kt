package com.scorpioproductions.weightpro

import android.content.Context
import android.content.Intent
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.recaptcha.RecaptchaAppCheckProviderFactory

private const val TAG = "AppCheckInit"

private const val DEBUG_TOKEN_EXTRA = "FIREBASE_APPCHECK_DEBUG_TOKEN"
private const val DEBUG_STORE_PREFIX = "com.google.firebase.appcheck.debug.store."
private const val DEBUG_SECRET_KEY = "com.google.firebase.appcheck.debug.DEBUG_SECRET"
private const val RECAPTCHA_SITE_KEY_RES = "recaptcha_site_key"

/**
 * Configures Firebase App Check before any Compose UI, ViewModel, or Firebase call.
 * Must be invoked from MainActivity.onCreate() after super.onCreate(savedInstanceState),
 * passing the launch intent so debug/test environments can inject their debug secret.
 */
fun configureAppCheck(context: Context, intent: Intent?) {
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
            Log.d(TAG, "DebugAppCheckProviderFactory installed.")
        } else {
            val resId = context.resources.getIdentifier(RECAPTCHA_SITE_KEY_RES, "string", context.packageName)
            if (resId != 0) {
                val siteKey = context.getString(resId)
                if (siteKey.isNotBlank()) {
                    FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                        RecaptchaAppCheckProviderFactory.getInstance(siteKey)
                    )
                    Log.d(TAG, "RecaptchaAppCheckProviderFactory installed.")
                } else {
                    Log.e(TAG, "recaptcha_site_key resource string is blank.")
                }
            } else {
                Log.e(TAG, "recaptcha_site_key string resource not found in package.")
            }
        }
    } catch (e: Exception) {
        Log.e(TAG, "Failed to initialize Firebase App Check", e)
    }
}

data class AppCheckDiagnosticStatus(
    val firebaseInitialized: Boolean,
    val projectId: String,
    val packageName: String,
    val isPlaceholderConfig: Boolean,
    val isDebugBuild: Boolean,
    val providerLabel: String,
    val debugTokenStored: Boolean,
    val recaptchaKeyPresent: Boolean,
    val recaptchaKeyPendingPublish: Boolean
) {
    val isReady: Boolean
        get() = firebaseInitialized && !isPlaceholderConfig && (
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

    val recaptchaValue = runCatching {
        val resId = context.resources.getIdentifier(RECAPTCHA_SITE_KEY_RES, "string", context.packageName)
        if (resId != 0) context.getString(resId).trim() else ""
    }.getOrDefault("")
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
        recaptchaKeyPendingPublish = recaptchaPending
    )
}
