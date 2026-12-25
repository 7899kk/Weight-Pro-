package com.scorpioproductions.weightpro

import com.scorpioproductions.weightpro.data.DiagnosticCheckState
import com.scorpioproductions.weightpro.data.DiagnosticErrorCategory
import com.scorpioproductions.weightpro.data.FirebaseAiDiagnostics
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class FirebaseAiDiagnosticsTest {

    @Test
    fun classifyError_mapsEveryDiagnosticCategory() {
        assertEquals(
            DiagnosticErrorCategory.APP_CHECK_403,
            FirebaseAiDiagnostics.classifyError("HTTP 403 App Check token rejected")
        )
        assertEquals(
            DiagnosticErrorCategory.APP_CHECK_403,
            FirebaseAiDiagnostics.classifyError("PERMISSION_DENIED during attestation")
        )
        assertEquals(
            DiagnosticErrorCategory.QUOTA_429,
            FirebaseAiDiagnostics.classifyError("HTTP 429 RESOURCE_EXHAUSTED quota limit")
        )
        assertEquals(
            DiagnosticErrorCategory.TIMEOUT,
            FirebaseAiDiagnostics.classifyError("Anything", isTimeout = true)
        )
        assertEquals(
            DiagnosticErrorCategory.TIMEOUT,
            FirebaseAiDiagnostics.classifyError("Request timed out: deadline exceeded")
        )
        assertEquals(
            DiagnosticErrorCategory.PLACEHOLDER_CONFIG,
            FirebaseAiDiagnostics.classifyError("Using weightpro-placeholder config")
        )
        assertEquals(
            DiagnosticErrorCategory.OFFLINE,
            FirebaseAiDiagnostics.classifyError("Unable to resolve host firebasevertexai.googleapis.com")
        )
        assertEquals(
            DiagnosticErrorCategory.HTTP_400,
            FirebaseAiDiagnostics.classifyError("HTTP 400 INVALID_ARGUMENT thinkingLevel unsupported")
        )
        assertEquals(
            DiagnosticErrorCategory.PARSE_ERROR,
            FirebaseAiDiagnostics.classifyError("Response JSON missing required field")
        )
        assertEquals(
            DiagnosticErrorCategory.OTHER,
            FirebaseAiDiagnostics.classifyError("Completely unexpected failure")
        )
    }

    @Test
    fun parseAndValidateNutritionJson_acceptsValidAndFlagsInvalidAtwater() {
        val validJson = """{"name":"Boiled Egg","servingGrams":50,"calories":78,"protein":6.3,"carbs":0.6,"fat":5.3}"""
        val valid = FirebaseAiDiagnostics.parseAndValidateNutritionJson(validJson).getOrThrow()
        assertEquals("Boiled Egg", valid.name)
        assertEquals(78.0, valid.calories, 0.01)
        assertTrue(valid.atwaterValid)

        val badAtwaterJson = """{"name":"Egg","servingGrams":50,"calories":400,"protein":6.0,"carbs":1.0,"fat":5.0}"""
        val badAtwater = FirebaseAiDiagnostics.parseAndValidateNutritionJson(badAtwaterJson).getOrThrow()
        assertFalse(badAtwater.atwaterValid)
    }

    @Test
    fun parseAndValidateNutritionJson_rejectsBadValuesAndFencedOutput() {
        assertTrue(
            FirebaseAiDiagnostics.parseAndValidateNutritionJson(
                """{"name":"Water","calories":0,"protein":0,"carbs":0,"fat":0}"""
            ).isFailure
        )
        assertTrue(
            FirebaseAiDiagnostics.parseAndValidateNutritionJson(
                """{"name":"   ","calories":100,"protein":5,"carbs":10,"fat":3}"""
            ).isFailure
        )
        assertTrue(
            FirebaseAiDiagnostics.parseAndValidateNutritionJson(
                """{"name":"Bad","calories":100,"protein":-2,"carbs":10,"fat":3}"""
            ).isFailure
        )
        // Must reject markdown fences directly without regex stripping
        assertTrue(
            FirebaseAiDiagnostics.parseAndValidateNutritionJson(
                "```json\n{\"name\":\"Egg\",\"calories\":78,\"protein\":6,\"carbs\":1,\"fat\":5}\n```"
            ).isFailure
        )
    }

    @Test
    fun formatDiagnosticReport_containsAllChecksAndZeroSecrets() {
        val env = AppCheckDiagnosticStatus(
            firebaseInitialized = true,
            projectId = "weightpro-placeholder",
            packageName = "com.aistudio.weightpro.wpkxmt",
            isPlaceholderConfig = true,
            isDebugBuild = true,
            providerLabel = "DebugAppCheckProvider",
            debugTokenStored = true,
            recaptchaKeyPresent = false,
            recaptchaKeyPendingPublish = false
        )
        val report = FirebaseAiDiagnostics.formatDiagnosticReport(
            appCheck = env,
            online = true,
            ping = DiagnosticCheckState.Passed("Response received (\"OK\")", "ok", "gemini-4-hydrogen", 420L, 180L, 1),
            json = DiagnosticCheckState.Failed(DiagnosticErrorCategory.APP_CHECK_403, "403 rejected", 310L, "gemini-4-hydrogen"),
            stream = DiagnosticCheckState.Idle,
            vision = DiagnosticCheckState.Running
        )
        assertTrue(report.contains("[PLACEHOLDER!]"))
        assertTrue(report.contains("Zero-API-Key Mode: Enabled"))
        assertTrue(report.contains("Debug Secret Stored: Yes"))
        assertTrue(report.contains("1. Ping: PASS"))
        assertTrue(report.contains("2. Structured JSON: FAIL [App Check / HTTP 403]"))
        assertTrue(report.contains("3. Streaming Prompt: NOT RUN"))
        assertTrue(report.contains("4. Multimodal Vision: RUNNING"))
        assertFalse(report.contains("AIza"))
        assertFalse(report.contains("DEBUG_SECRET="))
    }

    @Test
    fun appCheckDiagnosticStatus_isReadyLogic() {
        val readyDebug = AppCheckDiagnosticStatus(
            firebaseInitialized = true,
            projectId = "gen-lang-client-0216488973",
            packageName = "com.aistudio.weightpro.wpkxmt",
            isPlaceholderConfig = false,
            isDebugBuild = true,
            providerLabel = "DebugAppCheckProvider",
            debugTokenStored = false,
            recaptchaKeyPresent = false,
            recaptchaKeyPendingPublish = false
        )
        assertTrue(readyDebug.isReady)

        val pendingRelease = readyDebug.copy(
            isDebugBuild = false,
            providerLabel = "reCAPTCHA Enterprise",
            recaptchaKeyPresent = true,
            recaptchaKeyPendingPublish = true
        )
        assertFalse(pendingRelease.isReady)

        val readyRelease = pendingRelease.copy(recaptchaKeyPendingPublish = false)
        assertTrue(readyRelease.isReady)

        val placeholder = readyDebug.copy(projectId = "weightpro-placeholder", isPlaceholderConfig = true)
        assertFalse(placeholder.isReady)

        val notInstalled = readyRelease.copy(providerInstalled = false)
        assertFalse(notInstalled.isReady)

        val withInitError = readyRelease.copy(initError = "recaptcha_site_key missing")
        assertFalse(withInitError.isReady)

        val report = FirebaseAiDiagnostics.formatDiagnosticReport(
            appCheck = withInitError.copy(signingSha256 = "AA:BB:CC:DD"),
            online = true,
            ping = DiagnosticCheckState.Idle,
            json = DiagnosticCheckState.Idle,
            stream = DiagnosticCheckState.Idle,
            vision = DiagnosticCheckState.Idle
        )
        assertTrue(report.contains("App Check Init Error: recaptcha_site_key missing"))
        assertTrue(report.contains("APK Signing SHA-256: AA:BB:CC:DD"))
    }
}
