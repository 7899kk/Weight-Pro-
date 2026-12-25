package com.scorpioproductions.weightpro.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.SystemClock
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import com.scorpioproductions.weightpro.AppCheckDiagnosticStatus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.roundToInt

enum class DiagnosticErrorCategory(val label: String, val guidance: String) {
    APP_CHECK_403(
        "App Check / HTTP 403",
        "App Check rejected this build. On a downloaded GitHub APK, register the APK's Signing SHA-256 in Firebase Console / reCAPTCHA Enterprise — or paste a free backup API key in Settings → AI Coach & Backup Keys."
    ),
    QUOTA_429(
        "Rate Limit / HTTP 429",
        "Built-in Gemini quota is temporarily busy. Wait a few seconds and retry."
    ),
    TIMEOUT(
        "Timeout",
        "Both primary and fallback models exceeded the timeout budget. Check internet speed and retry."
    ),
    PLACEHOLDER_CONFIG(
        "Placeholder Firebase Config",
        "This build uses weightpro-placeholder instead of your real google-services.json."
    ),
    OFFLINE(
        "No Internet",
        "Connect to Wi-Fi or mobile data and re-run diagnostics."
    ),
    HTTP_400(
        "Invalid Request / HTTP 400",
        "Model rejected the request config (check ThinkingLevel or Schema compatibility)."
    ),
    PARSE_ERROR(
        "Schema / JSON Error",
        "Model replied but output did not match the expected JSON schema or nutrition math."
    ),
    OTHER(
        "Unexpected Error",
        "See the raw error message below for details."
    )
}

sealed interface DiagnosticCheckState {
    data object Idle : DiagnosticCheckState
    data object Running : DiagnosticCheckState
    data class Streaming(
        val partialText: String,
        val elapsedMs: Long,
        val chunkCount: Int
    ) : DiagnosticCheckState
    data class Passed(
        val summary: String,
        val detail: String,
        val modelUsed: String,
        val latencyMs: Long,
        val ttftMs: Long? = null,
        val chunkCount: Int = 0
    ) : DiagnosticCheckState
    data class Failed(
        val category: DiagnosticErrorCategory,
        val message: String,
        val latencyMs: Long,
        val modelAttempted: String = ""
    ) : DiagnosticCheckState
}

data class NutritionProbeResult(
    val name: String,
    val calories: Double,
    val protein: Double,
    val carbs: Double,
    val fat: Double,
    val atwaterCalories: Double,
    val atwaterValid: Boolean
)

/**
 * Real, zero-API-key diagnostic probes against Firebase AI Logic (`Firebase.ai`).
 * Every check makes an authentic network request with split-timeout failover:
 *  - Primary:  gemini-4-hydrogen (ThinkingLevel.LOW)
 *  - Fallback: gemini-3.5-flash-lite (ThinkingLevel.MINIMAL)
 */
object FirebaseAiDiagnostics {
    private const val TAG = "FirebaseAiDiagnostics"
    const val PRIMARY_MODEL = "gemini-4-hydrogen"
    const val FALLBACK_MODEL = "gemini-3.5-flash-lite"
    private const val PRIMARY_TIMEOUT_MS = 25_000L
    private const val FALLBACK_TIMEOUT_MS = 35_000L

    private val TRANSIENT_HTTP_REGEX = Regex("\\b(?:429|503|504)\\b")
    private val NON_TRANSIENT_HTTP_REGEX = Regex("\\b(?:400|401|403)\\b")
    private val TRANSIENT_PHRASES = listOf(
        "unavailable",
        "overloaded",
        "high demand",
        "resource exhausted",
        "resource_exhausted",
        "quota",
        "rate limit",
        "too many requests",
        "deadline exceeded"
    )

    private val nutritionProbeSchema = Schema.obj(
        properties = mapOf(
            "name" to Schema.string(description = "Food item name"),
            "servingGrams" to Schema.double(description = "Serving size in grams"),
            "calories" to Schema.double(description = "Total kcal"),
            "protein" to Schema.double(description = "Protein in grams"),
            "carbs" to Schema.double(description = "Carbohydrates in grams"),
            "fat" to Schema.double(description = "Fat in grams")
        )
    )

    private fun buildTextModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                temperature = 0.0f
                maxOutputTokens = 1024
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            }
        )

    private fun buildJsonModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                temperature = 0.0f
                responseMimeType = "application/json"
                responseSchema = nutritionProbeSchema
                maxOutputTokens = 4096
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            }
        )

    private val primaryTextModel by lazy { buildTextModel(PRIMARY_MODEL, ThinkingLevel.LOW) }
    private val fallbackTextModel by lazy { buildTextModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL) }
    private val primaryJsonModel by lazy { buildJsonModel(PRIMARY_MODEL, ThinkingLevel.LOW) }
    private val fallbackJsonModel by lazy { buildJsonModel(FALLBACK_MODEL, ThinkingLevel.MINIMAL) }

    private fun isTransientFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) return true
        if (e is ServerException) {
            val msg = e.message.orEmpty().lowercase()
            if ("app check" in msg || NON_TRANSIENT_HTTP_REGEX.containsMatchIn(msg)) return false
            return TRANSIENT_HTTP_REGEX.containsMatchIn(msg) || TRANSIENT_PHRASES.any { it in msg }
        }
        return false
    }

    internal fun classifyError(rawMessage: String, isTimeout: Boolean = false): DiagnosticErrorCategory {
        if (isTimeout) return DiagnosticErrorCategory.TIMEOUT
        val lower = rawMessage.lowercase()
        return when {
            "weightpro-placeholder" in lower || "placeholder" in lower -> DiagnosticErrorCategory.PLACEHOLDER_CONFIG
            "app check" in lower || "403" in lower || "attestation" in lower || "permission_denied" in lower ->
                DiagnosticErrorCategory.APP_CHECK_403
            "429" in lower || "quota" in lower || "rate limit" in lower || "resource exhausted" in lower || "resource_exhausted" in lower ->
                DiagnosticErrorCategory.QUOTA_429
            "timeout" in lower || "timed out" in lower || "deadline exceeded" in lower ->
                DiagnosticErrorCategory.TIMEOUT
            "unable to resolve host" in lower || "unknownhost" in lower || "no internet" in lower || "network is unreachable" in lower ->
                DiagnosticErrorCategory.OFFLINE
            "400" in lower || "invalid argument" in lower || "thinking" in lower ->
                DiagnosticErrorCategory.HTTP_400
            "json" in lower || "schema" in lower || "missing" in lower || "empty" in lower ->
                DiagnosticErrorCategory.PARSE_ERROR
            else -> DiagnosticErrorCategory.OTHER
        }
    }

    /** Parses the structured JSON nutrition probe directly (no regex or fence stripping). */
    internal fun parseAndValidateNutritionJson(rawJson: String): Result<NutritionProbeResult> = runCatching {
        val obj = JSONObject(rawJson)
        val name = obj.getString("name").trim()
        require(name.isNotEmpty()) { "JSON field 'name' is blank." }
        val calories = obj.getDouble("calories")
        val protein = obj.getDouble("protein")
        val carbs = obj.getDouble("carbs")
        val fat = obj.getDouble("fat")
        require(calories.isFinite() && calories > 0.0) { "JSON field 'calories' must be > 0." }
        require(protein >= 0.0 && carbs >= 0.0 && fat >= 0.0) { "Macros must be non-negative." }
        val atwater = (protein * 4.0) + (carbs * 4.0) + (fat * 9.0)
        val valid = atwater <= 5.0 || (abs(calories - atwater) / atwater) <= 0.30
        NutritionProbeResult(
            name = name,
            calories = calories,
            protein = protein,
            carbs = carbs,
            fat = fat,
            atwaterCalories = atwater,
            atwaterValid = valid
        )
    }

    private suspend fun <T> runWithFallback(
        primary: GenerativeModel,
        fallback: GenerativeModel,
        block: suspend (GenerativeModel, String) -> T
    ): Pair<T, String> {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primary, PRIMARY_MODEL) } to PRIMARY_MODEL
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary model ($PRIMARY_MODEL) timed out; falling back to $FALLBACK_MODEL", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientFailure(e)) throw e
            Log.w(TAG, "Primary model ($PRIMARY_MODEL) transient failure; falling back to $FALLBACK_MODEL", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallback, FALLBACK_MODEL) } to FALLBACK_MODEL
    }

    fun isNetworkConnected(context: Context): Boolean = runCatching {
        val cm = context.getSystemService(ConnectivityManager::class.java) ?: return@runCatching false
        val network = cm.activeNetwork ?: return@runCatching false
        val caps = cm.getNetworkCapabilities(network) ?: return@runCatching false
        caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }.getOrDefault(false)

    /** Test 1: Zero-key streamed connectivity ping checking response text, TTFT, and latency. */
    suspend fun runPingCheck(): DiagnosticCheckState {
        val start = SystemClock.elapsedRealtime()
        return try {
            var ttftMs: Long? = null
            var chunks = 0
            val (text, model) = runWithFallback(primaryTextModel, fallbackTextModel) { model, _ ->
                ttftMs = null
                chunks = 0
                val buffer = StringBuilder()
                model.generateContentStream("Reply with exactly: OK").collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        if (ttftMs == null) ttftMs = SystemClock.elapsedRealtime() - start
                        chunks++
                        buffer.append(delta)
                    }
                }
                buffer.toString().trim()
            }
            val elapsed = SystemClock.elapsedRealtime() - start
            if (text.isBlank()) {
                DiagnosticCheckState.Failed(
                    category = DiagnosticErrorCategory.PARSE_ERROR,
                    message = "Model returned an empty response.",
                    latencyMs = elapsed,
                    modelAttempted = model
                )
            } else {
                DiagnosticCheckState.Passed(
                    summary = "Response received (\"${text.take(60)}\")",
                    detail = "Zero-key Firebase AI Logic round-trip succeeded.",
                    modelUsed = model,
                    latencyMs = elapsed,
                    ttftMs = ttftMs,
                    chunkCount = chunks
                )
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Ping timed out", e)
            DiagnosticCheckState.Failed(
                DiagnosticErrorCategory.TIMEOUT,
                "Ping timed out after primary + fallback window.",
                SystemClock.elapsedRealtime() - start
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Ping failed", e)
            val msg = e.localizedMessage?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName
            DiagnosticCheckState.Failed(
                category = classifyError(msg),
                message = msg,
                latencyMs = SystemClock.elapsedRealtime() - start
            )
        }
    }

    /** Test 2: Structured JSON output via Schema.obj parsed directly with org.json.JSONObject. */
    suspend fun runStructuredJsonCheck(): DiagnosticCheckState {
        val start = SystemClock.elapsedRealtime()
        return try {
            var ttftMs: Long? = null
            var chunks = 0
            val (rawJson, model) = runWithFallback(primaryJsonModel, fallbackJsonModel) { model, _ ->
                ttftMs = null
                chunks = 0
                val buffer = StringBuilder()
                model.generateContentStream("Return nutrition JSON for 1 large boiled egg (50 g).").collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        if (ttftMs == null) ttftMs = SystemClock.elapsedRealtime() - start
                        chunks++
                        buffer.append(delta)
                    }
                }
                buffer.toString().trim()
            }
            val elapsed = SystemClock.elapsedRealtime() - start
            if (rawJson.isBlank()) {
                return DiagnosticCheckState.Failed(
                    DiagnosticErrorCategory.PARSE_ERROR,
                    "Model returned empty JSON.",
                    elapsed,
                    model
                )
            }
            parseAndValidateNutritionJson(rawJson).fold(
                onSuccess = { n ->
                    val atwaterLabel = if (n.atwaterValid) "Atwater check OK" else "Atwater variance >30%"
                    DiagnosticCheckState.Passed(
                        summary = "${n.name}: ${n.calories.roundToInt()} kcal",
                        detail = "P ${n.protein}g · C ${n.carbs}g · F ${n.fat}g · $atwaterLabel (est. ${n.atwaterCalories.roundToInt()} kcal)",
                        modelUsed = model,
                        latencyMs = elapsed,
                        ttftMs = ttftMs,
                        chunkCount = chunks
                    )
                },
                onFailure = { err ->
                    DiagnosticCheckState.Failed(
                        category = DiagnosticErrorCategory.PARSE_ERROR,
                        message = "${err.message ?: "Invalid JSON"} — raw: ${rawJson.take(180)}",
                        latencyMs = elapsed,
                        modelAttempted = model
                    )
                }
            )
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Structured JSON check timed out", e)
            DiagnosticCheckState.Failed(
                DiagnosticErrorCategory.TIMEOUT,
                "Structured JSON request timed out.",
                SystemClock.elapsedRealtime() - start
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Structured JSON check failed", e)
            val msg = e.localizedMessage?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName
            DiagnosticCheckState.Failed(
                category = classifyError(msg),
                message = msg,
                latencyMs = SystemClock.elapsedRealtime() - start
            )
        }
    }

    /** Test 3: Live multi-chunk streaming test with custom user prompt. */
    suspend fun runStreamingPromptCheck(
        prompt: String,
        onStreaming: (DiagnosticCheckState.Streaming) -> Unit
    ): DiagnosticCheckState {
        val cleanPrompt = prompt.trim().ifBlank { "Give one practical 10-word hydration tip for Indian summers." }
        val start = SystemClock.elapsedRealtime()
        return try {
            var ttftMs: Long? = null
            var chunks = 0
            val (text, model) = runWithFallback(primaryTextModel, fallbackTextModel) { model, _ ->
                ttftMs = null
                chunks = 0
                val buffer = StringBuilder()
                model.generateContentStream(cleanPrompt).collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        val elapsed = SystemClock.elapsedRealtime() - start
                        if (ttftMs == null) ttftMs = elapsed
                        chunks++
                        buffer.append(delta)
                        onStreaming(DiagnosticCheckState.Streaming(buffer.toString(), elapsed, chunks))
                    }
                }
                buffer.toString().trim()
            }
            val elapsed = SystemClock.elapsedRealtime() - start
            if (text.isBlank()) {
                DiagnosticCheckState.Failed(
                    DiagnosticErrorCategory.PARSE_ERROR,
                    "Streaming completed with no text.",
                    elapsed,
                    model
                )
            } else {
                DiagnosticCheckState.Passed(
                    summary = "Streamed ${text.length} chars across $chunks chunk${if (chunks == 1) "" else "s"}",
                    detail = text,
                    modelUsed = model,
                    latencyMs = elapsed,
                    ttftMs = ttftMs,
                    chunkCount = chunks
                )
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Streaming prompt timed out", e)
            DiagnosticCheckState.Failed(
                DiagnosticErrorCategory.TIMEOUT,
                "Streaming prompt timed out.",
                SystemClock.elapsedRealtime() - start
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Streaming prompt failed", e)
            val msg = e.localizedMessage?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName
            DiagnosticCheckState.Failed(
                category = classifyError(msg),
                message = msg,
                latencyMs = SystemClock.elapsedRealtime() - start
            )
        }
    }

    /** Generates a clean synthetic non-food diagnostic card bitmap for zero-permission vision testing. */
    fun createSyntheticTestBitmap(): Bitmap {
        val bmp = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val bg = Paint().apply { color = android.graphics.Color.rgb(241, 245, 249) }
        canvas.drawRect(0f, 0f, 256f, 256f, bg)
        val accent = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.rgb(99, 102, 241) }
        canvas.drawRoundRect(RectF(32f, 64f, 224f, 192f), 28f, 28f, accent)
        val txt = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.WHITE
            textSize = 26f
            textAlign = Paint.Align.CENTER
            isFakeBoldText = true
        }
        canvas.drawText("AI TEST", 128f, 122f, txt)
        txt.textSize = 16f
        txt.isFakeBoldText = false
        canvas.drawText("NOT FOOD", 128f, 154f, txt)
        return bmp
    }

    /** Test 4: Multimodal vision probe (reuses production FirebaseAiService.analyzeFoodPhoto). */
    suspend fun runVisionCheck(bitmap: Bitmap, isSyntheticNonFood: Boolean): DiagnosticCheckState {
        val start = SystemClock.elapsedRealtime()
        return when (val res = FirebaseAiService.analyzeFoodPhoto(bitmap)) {
            is NetworkServices.AiResult.Success -> {
                val est = res.data
                val elapsed = SystemClock.elapsedRealtime() - start
                if (isSyntheticNonFood) {
                    val detail = if (est.detectedNonFood) {
                        "Correctly classified synthetic test card as non-food: ${est.confidenceReason}"
                    } else {
                        "Multimodal call succeeded & parsed JSON (detected: ${est.name}, ${est.totalCalories.roundToInt()} kcal)."
                    }
                    DiagnosticCheckState.Passed(
                        summary = if (est.detectedNonFood) "Vision OK (non-food detected)" else "Vision pipeline OK",
                        detail = detail,
                        modelUsed = est.provider.ifBlank { PRIMARY_MODEL },
                        latencyMs = elapsed
                    )
                } else {
                    DiagnosticCheckState.Passed(
                        summary = "${est.name} · ${est.totalCalories.roundToInt()} kcal",
                        detail = "Items: ${est.items.size} · P ${est.totalProtein}g · C ${est.totalCarbs}g · F ${est.totalFat}g · Confidence: ${est.confidence}",
                        modelUsed = est.provider.ifBlank { PRIMARY_MODEL },
                        latencyMs = elapsed
                    )
                }
            }
            is NetworkServices.AiResult.Error -> {
                val elapsed = SystemClock.elapsedRealtime() - start
                DiagnosticCheckState.Failed(
                    category = classifyError(res.message),
                    message = res.message,
                    latencyMs = elapsed
                )
            }
        }
    }

    /** Builds a shareable, secret-free diagnostic summary string for troubleshooting. */
    fun formatDiagnosticReport(
        appCheck: AppCheckDiagnosticStatus,
        online: Boolean,
        ping: DiagnosticCheckState,
        json: DiagnosticCheckState,
        stream: DiagnosticCheckState,
        vision: DiagnosticCheckState
    ): String = buildString {
        appendLine("Weight Pro — Firebase AI Logic Diagnostic Report")
        appendLine("Project ID: ${appCheck.projectId}${if (appCheck.isPlaceholderConfig) " [PLACEHOLDER!]" else ""}")
        appendLine("Package: ${appCheck.packageName}")
        appendLine("Build: ${if (appCheck.isDebugBuild) "DEBUG" else "RELEASE"} · App Check: ${appCheck.providerLabel}")
        appendLine("FirebaseApp Init: ${if (appCheck.firebaseInitialized) "OK" else "FAIL"} · Provider Installed: ${if (appCheck.providerInstalled) "Yes" else "No"} · Network: ${if (online) "Online" else "Offline"}")
        appCheck.initError?.takeIf { it.isNotBlank() }?.let {
            appendLine("App Check Init Error: $it")
        }
        if (appCheck.signingSha256.isNotBlank()) {
            appendLine("APK Signing SHA-256: ${appCheck.signingSha256}")
        }
        appendLine("Zero-API-Key Mode: Enabled (No GEMINI_API_KEY used)")
        if (appCheck.isDebugBuild) {
            appendLine("Debug Secret Stored: ${if (appCheck.debugTokenStored) "Yes" else "No"}")
        } else {
            appendLine("reCAPTCHA Key: ${when {
                !appCheck.recaptchaKeyPresent -> "Missing"
                appCheck.recaptchaKeyPendingPublish -> "Pending publish"
                else -> "Present"
            }}")
        }
        appendLine("Models: $PRIMARY_MODEL (LOW) -> $FALLBACK_MODEL (MINIMAL)")
        appendLine("---")
        appendLine("1. Ping: ${summarizeState(ping)}")
        appendLine("2. Structured JSON: ${summarizeState(json)}")
        appendLine("3. Streaming Prompt: ${summarizeState(stream)}")
        appendLine("4. Multimodal Vision: ${summarizeState(vision)}")
    }.trimEnd()

    private fun summarizeState(state: DiagnosticCheckState): String = when (state) {
        DiagnosticCheckState.Idle -> "NOT RUN"
        DiagnosticCheckState.Running -> "RUNNING"
        is DiagnosticCheckState.Streaming -> "STREAMING (${state.chunkCount} chunks)"
        is DiagnosticCheckState.Passed -> {
            val ttft = state.ttftMs?.let { ", TTFT ${it}ms" }.orEmpty()
            "PASS (${state.modelUsed}, ${state.latencyMs}ms$ttft) — ${state.summary}"
        }
        is DiagnosticCheckState.Failed ->
            "FAIL [${state.category.label}] (${state.latencyMs}ms) — ${state.message}"
    }
}
