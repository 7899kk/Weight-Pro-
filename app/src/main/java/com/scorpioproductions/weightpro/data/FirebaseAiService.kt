package com.scorpioproductions.weightpro.data

import android.graphics.Bitmap
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout

/**
 * Built-in, zero-API-key Gemini client powered by Firebase AI Logic (`Firebase.ai`)
 * and protected by Firebase App Check.
 *
 * Model strategy (no Cloud Billing required):
 *  - Primary:  gemini-4-hydrogen (ThinkingLevel.LOW — never MINIMAL)
 *  - Fallback: gemini-3.5-flash-lite (ThinkingLevel.MINIMAL)
 *  - Split timeouts: 25s primary, 35s fallback (total <= 60s)
 */
object FirebaseAiService {
    private const val TAG = "FirebaseAiService"
    private const val PRIMARY_MODEL_NAME = "gemini-4-hydrogen"
    private const val FALLBACK_MODEL_NAME = "gemini-3.5-flash-lite"
    private const val PRIMARY_TIMEOUT_MS = 25_000L
    private const val FALLBACK_TIMEOUT_MS = 35_000L

    private val TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:429|503|504)\\b")
    private val NON_TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:400|401|403)\\b")
    private val TRANSIENT_SERVER_ERROR_PHRASES = listOf(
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

    private val detectedFoodItemSchema = Schema.obj(
        properties = mapOf(
            "name" to Schema.string(description = "Dish or item name"),
            "estimatedGrams" to Schema.double(description = "Estimated gram weight"),
            "portionDescription" to Schema.string(description = "Human-readable portion e.g. 1 katori"),
            "calories" to Schema.double(description = "Estimated kcal"),
            "protein" to Schema.double(description = "Protein in grams"),
            "carbs" to Schema.double(description = "Carbohydrates in grams"),
            "fat" to Schema.double(description = "Fat in grams")
        )
    )

    private val foodPhotoSchema = Schema.obj(
        properties = mapOf(
            "detectedNonFood" to Schema.boolean(description = "True if image has no edible food or drink"),
            "foodName" to Schema.string(description = "Main dish or meal title"),
            "description" to Schema.string(description = "Short meal description"),
            "isIndianFood" to Schema.boolean(description = "True if Indian cuisine"),
            "cookingMethod" to Schema.string(description = "Cooking style e.g. steamed, tadka, fried"),
            "estimatedOilTbsp" to Schema.double(description = "Estimated oil/ghee in tablespoons"),
            "estimatedServingSize" to Schema.string(description = "Total serving label e.g. 1 plate (320 g)"),
            "estimatedServingGrams" to Schema.double(description = "Total estimated grams"),
            "items" to Schema.array(
                items = detectedFoodItemSchema,
                description = "Individual food items visible on the plate"
            ),
            "caloriesPer100g" to Schema.double(),
            "proteinPer100g" to Schema.double(),
            "carbsPer100g" to Schema.double(),
            "fatPer100g" to Schema.double(),
            "totalCalories" to Schema.double(),
            "totalProtein" to Schema.double(),
            "totalCarbs" to Schema.double(),
            "totalFat" to Schema.double(),
            "confidence" to Schema.enumeration(values = listOf("high", "medium", "low")),
            "confidenceReason" to Schema.string(),
            "ingredients" to Schema.array(items = Schema.string()),
            "healthNotes" to Schema.string()
        ),
        optionalProperties = listOf("cookingMethod", "estimatedOilTbsp", "confidenceReason", "ingredients", "healthNotes")
    )

    private fun buildChatModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                temperature = 0.7f
                maxOutputTokens = 2048
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            },
            systemInstruction = content {
                text(NetworkServices.SYSTEM_PROMPT)
            }
        )

    private fun buildPhotoModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                temperature = 0.0f
                responseMimeType = "application/json"
                responseSchema = foodPhotoSchema
                maxOutputTokens = 4096
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            }
        )

    private val primaryChatModel by lazy {
        buildChatModel(PRIMARY_MODEL_NAME, ThinkingLevel.LOW)
    }

    private val fallbackChatModel by lazy {
        buildChatModel(FALLBACK_MODEL_NAME, ThinkingLevel.MINIMAL)
    }

    private val primaryPhotoModel by lazy {
        buildPhotoModel(PRIMARY_MODEL_NAME, ThinkingLevel.LOW)
    }

    private val fallbackPhotoModel by lazy {
        buildPhotoModel(FALLBACK_MODEL_NAME, ThinkingLevel.MINIMAL)
    }

    private fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) return true
        if (e is ServerException) {
            val message = e.message.orEmpty().lowercase()
            if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
                return false
            }
            return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
                TRANSIENT_SERVER_ERROR_PHRASES.any { it in message }
        }
        return false
    }

    private suspend fun <T> runWithFallback(
        primary: GenerativeModel,
        fallback: GenerativeModel,
        block: suspend (GenerativeModel, String) -> T
    ): Pair<T, String> {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primary, PRIMARY_MODEL_NAME) } to PRIMARY_MODEL_NAME
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary model ($PRIMARY_MODEL_NAME) timed out after ${PRIMARY_TIMEOUT_MS}ms; failing over", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) throw e
            Log.w(TAG, "Primary model ($PRIMARY_MODEL_NAME) hit transient failure; failing over", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallback, FALLBACK_MODEL_NAME) } to FALLBACK_MODEL_NAME
    }

    private fun formatFriendlyError(e: Exception, fallback: String): String {
        val raw = e.localizedMessage?.takeIf { it.isNotBlank() } ?: fallback
        return when {
            raw.contains("app check", ignoreCase = true) || raw.contains("403") ->
                "Built-in Gemini App Check verification failed on this build. Check internet access or add your own key in Settings → AI Coach & Backup Keys. ($raw)"
            e is QuotaExceededException || raw.contains("429") || raw.contains("quota", ignoreCase = true) ->
                "Built-in Gemini is temporarily busy (rate limit). Wait a moment or try again."
            else -> raw
        }
    }

    /** Multi-turn streaming AI Coach chat with user profile context and split-timeout failover. */
    suspend fun chat(
        history: List<ChatMessage>,
        userContext: String
    ): NetworkServices.AiResult<String> {
        val cleanTurns = NetworkServices.sanitizeGeminiTurns(history)
        if (cleanTurns.isEmpty()) {
            return NetworkServices.AiResult.Error("Type a message first.")
        }
        val latest = cleanTurns.last()
        if (latest.first != "user") {
            return NetworkServices.AiResult.Error("Type a message first.")
        }
        val priorTurns = cleanTurns.dropLast(1).map { (role, text) ->
            content(role) { text(text) }
        }
        val contextualUserMessage = buildString {
            append("CURRENT USER CONTEXT:\n")
            append(userContext)
            append("\n\nUSER QUESTION:\n")
            append(latest.second)
        }

        return try {
            val (reply, modelUsed) = runWithFallback(primaryChatModel, fallbackChatModel) { model, _ ->
                val session = model.startChat(history = priorTurns)
                val buffer = StringBuilder()
                session.sendMessageStream(contextualUserMessage).collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        buffer.append(delta)
                    }
                }
                buffer.toString().trim()
            }
            if (reply.isNotBlank()) {
                NetworkServices.AiResult.Success(reply, "firebase-ai ($modelUsed)")
            } else {
                NetworkServices.AiResult.Error("Built-in Gemini returned an empty response.")
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Chat timed out after fallback attempt", e)
            NetworkServices.AiResult.Error("Gemini timed out. Please check your internet and try again.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Chat failed", e)
            NetworkServices.AiResult.Error(formatFriendlyError(e, "Built-in Gemini chat failed."))
        }
    }

    /** Multimodal structured-JSON food photo estimation using Firebase AI Logic. */
    suspend fun analyzeFoodPhoto(
        bitmap: Bitmap,
        userHint: String = ""
    ): NetworkServices.AiResult<FoodPhotoEstimate> {
        val promptText = buildString {
            append(NetworkServices.VISION_PROMPT)
            val cleanHint = userHint.trim()
            if (cleanHint.isNotEmpty()) {
                append("\n\nUSER CONTEXT HINT (prioritize this detail for portions, oil, and dish name): ")
                append(cleanHint)
            }
        }
        val requestContent = content {
            image(bitmap)
            text(promptText)
        }

        return try {
            val (jsonText, modelUsed) = runWithFallback(primaryPhotoModel, fallbackPhotoModel) { model, _ ->
                val buffer = StringBuilder()
                model.generateContentStream(requestContent).collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        buffer.append(delta)
                    }
                }
                buffer.toString().trim()
            }
            if (jsonText.isBlank()) {
                return NetworkServices.AiResult.Error("Built-in Gemini returned empty photo analysis.")
            }
            val parsed = NetworkServices.parsePhotoEstimate(jsonText, "Gemini AI ($modelUsed)")
            NetworkServices.AiResult.Success(parsed, "firebase-ai")
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Food photo analysis timed out after fallback attempt", e)
            NetworkServices.AiResult.Error("Photo analysis timed out. Please try again with a clearer photo.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Food photo analysis failed", e)
            NetworkServices.AiResult.Error(formatFriendlyError(e, "Could not analyze this photo."))
        }
    }

    /** Real minimal connectivity probe for built-in Gemini AI Logic. */
    suspend fun testConnection(): NetworkServices.AiResult<String> {
        return try {
            val (reply, modelUsed) = runWithFallback(primaryChatModel, fallbackChatModel) { model, _ ->
                val buffer = StringBuilder()
                model.generateContentStream("Reply with exactly: OK").collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        buffer.append(delta)
                    }
                }
                buffer.toString().trim()
            }
            if (reply.isNotBlank()) {
                NetworkServices.AiResult.Success("Built-in Gemini ready ($modelUsed)!", "firebase-ai")
            } else {
                NetworkServices.AiResult.Error("Built-in Gemini returned an empty response.")
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Gemini connection test timed out", e)
            NetworkServices.AiResult.Error("Gemini test timed out. Check your internet connection.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Gemini connection test failed", e)
            NetworkServices.AiResult.Error(formatFriendlyError(e, "Built-in Gemini check failed."))
        }
    }
}
