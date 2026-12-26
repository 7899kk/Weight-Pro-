package com.scorpioproductions.weightpro.data

import com.scorpioproductions.weightpro.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlin.math.roundToInt

/**
 * Direct HTTPS clients matching Weight Pro's allowlisted hosts (AGENTS.md):
 *  - world.openfoodfacts.org (barcode food database)
 *  - api.groq.com
 *  - generativelanguage.googleapis.com
 *  - openrouter.ai
 *  - open.bigmodel.cn / api.z.ai (Zhipu GLM)
 *  - api.github.com (read-only check for latest 7899kk/Weight-Pro- release tag; sends no user or health data)
 *
 * No API keys are hardcoded or shipped in the APK.
 */
object NetworkServices {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val glmHosts = listOf(
        "https://open.bigmodel.cn/api/paas/v4",
        "https://api.z.ai/api/paas/v4"
    )
    internal val geminiChatModels = listOf(
        "gemini-3.5-flash-lite",
        "gemini-4-hydrogen",
        "gemini-3.8-flash",
        "gemini-3.6-flash"
    )
    // Fastest vision-capable Gemini model first (MINIMAL thinking) for ~5-6s food photo scans.
    internal val geminiVisionModels = listOf(
        "gemini-3.5-flash-lite",
        "gemini-4-hydrogen"
    )
    private val groqChatModels = listOf(
        "llama-3.3-70b-versatile",
        "llama-3.1-8b-instant",
        "meta-llama/llama-3.3-70b-instruct"
    )
    internal val groqVisionModels = listOf(
        "qwen/qwen3.8-27b",
        "qwen/qwen3-vl-32b-instruct",
        "meta-llama/llama-4-maverick-17b-128e-instruct"
    )
    private val openRouterChatModels = listOf(
        "openrouter/free",
        "meta-llama/llama-3.3-70b-instruct:free",
        "google/gemma-3-27b-it:free",
        "deepseek/deepseek-r1-0528:free"
    )
    private val openRouterVisionModels = listOf(
        "openrouter/free",
        "google/gemma-3-27b-it:free"
    )
    private val glmChatModels = listOf(
        "glm-4-flash",
        "glm-4.5-flash"
    )
    private val glmVisionModels = listOf(
        "glm-4v-flash",
        "glm-4v-plus"
    )

    internal const val SYSTEM_PROMPT =
        "You are WEIGHT PRO AI, an expert health and nutrition assistant specialized in Indian cuisine and lifestyle. " +
            "Consider the user's health conditions, dietary preferences, allergies, BMI, weight goals, and activity level. " +
            "Give practical, concise, actionable advice using Indian food options when relevant."

    internal const val VISION_PROMPT =
        "You are a registered clinical dietitian and Indian cuisine nutrition expert. " +
            "Carefully inspect every visible food item, sauce, chutney, bread, rice, garnish, and oil/ghee sheen on the plate.\n" +
            "PORTION ESTIMATION RULES:\n" +
            "- Estimate gram weight using visual cues (plate diameter ~25-27 cm, small steel katori ~150 ml, standard roti/chapati ~40 g, idli ~40 g, boiled egg ~50 g, cooked rice 1 katori ~160 g, cooked dal 1 katori ~190 g, paratha ~80 g, masala dosa ~150 g, plain dosa ~90 g, gulab jamun ~40 g).\n" +
            "- ALWAYS account for cooking oil, ghee, butter, cream, coconut milk, tadka, or deep-frying fat (1 tbsp oil/ghee = 13.5 g = 120 kcal).\n" +
            "- Decompose multi-item plates (thalis, combos, meals) into separate objects inside \"items\" so every food is counted.\n" +
            "- Verify math: for EVERY item and total, calories MUST approximately equal (4 * protein + 4 * carbs + 9 * fat).\n" +
            "- If the photo does NOT contain edible food or drinks, set \"detectedNonFood\": true and explain briefly in \"confidenceReason\".\n" +
            "- Be honest about uncertainty: set \"confidence\" to \"high\" (clear single/weighed item), \"medium\" (typical plate with estimated oil/portions), or \"low\" (blurry, hidden ingredients, heavy restaurant gravy, or obstructed).\n" +
            "Reply ONLY with valid JSON (no markdown fences, no commentary):\n" +
            "{\"detectedNonFood\":false,\"foodName\":\"\",\"description\":\"\",\"isIndianFood\":false," +
            "\"cookingMethod\":\"\",\"estimatedOilTbsp\":0.0,\"estimatedServingSize\":\"1 plate (320 g)\"," +
            "\"estimatedServingGrams\":320,\"items\":[{\"name\":\"\",\"estimatedGrams\":100," +
            "\"portionDescription\":\"1 katori\",\"calories\":0,\"protein\":0,\"carbs\":0,\"fat\":0}]," +
            "\"caloriesPer100g\":0,\"proteinPer100g\":0,\"carbsPer100g\":0,\"fatPer100g\":0," +
            "\"totalCalories\":0,\"totalProtein\":0,\"totalCarbs\":0,\"totalFat\":0," +
            "\"confidence\":\"medium\",\"confidenceReason\":\"\",\"ingredients\":[],\"healthNotes\":\"\"}"

    sealed class AiResult<out T> {
        data class Success<T>(val data: T, val provider: String = "") : AiResult<T>()
        data class Error(val message: String, val noKeys: Boolean = false) : AiResult<Nothing>()
    }

    private fun r1(v: Double): Double = (v * 10.0).roundToInt() / 10.0

    /** Strips accidental whitespace, newlines, zero-width chars, quotes, "Bearer " or "KEY=..." prefixes. */
    internal fun sanitizeApiKey(raw: String): String = raw
        .replace(Regex("[\\u200B-\\u200D\\uFEFF\\r\\n\\t]"), "")
        .trim()
        .trim('"', '\'')
        .trim()
        .replace(Regex("^(?i)(bearer(\\s+|$)|bearer[:=]\\s*|[a-z0-9_]*api[_-]?key\\s*[:=]\\s*)"), "")
        .trim()
        .trim('"', '\'')
        .trim()

    /** Detects when two Gemini keys were accidentally pasted together (e.g. oldKey + newKey). */
    internal fun hasDuplicateGeminiKey(raw: String): Boolean =
        raw.length >= 50 && Regex("AIza[0-9A-Za-z_-]{20,}?").findAll(raw).count() >= 2

    internal fun isInvalidGeminiKeyError(code: Int, message: String): Boolean {
        if (code == 401 || code == 403) return true
        if (code == 400) {
            val lower = message.lowercase()
            return "api key" in lower || "api_key_invalid" in lower || "invalid key" in lower
        }
        return false
    }

    /** Returns the supported Gemini REST thinkingLevel for [model], avoiding HTTP 400 errors. */
    internal fun geminiThinkingLevelFor(model: String): String? = when {
        model.contains("3.5-flash-lite") -> "MINIMAL"
        model.contains("4-hydrogen") || model.contains("3.8-flash") || model.contains("3.6-flash") -> "LOW"
        else -> null
    }

    internal fun extractDataUrlMimeAndBase64(dataUrl: String): Pair<String, String> {
        val clean = dataUrl.trim()
        val mime = if (clean.startsWith("data:") && clean.contains(";base64,")) {
            clean.substringAfter("data:").substringBefore(";base64,").trim().ifBlank { "image/jpeg" }
        } else {
            "image/jpeg"
        }
        val base64 = clean.substringAfter("base64,", clean)
        return mime to base64
    }

    internal fun formatNetworkError(err: Throwable?): String {
        val msg = err?.message.orEmpty()
        return when {
            err is java.net.SocketTimeoutException -> "Request timed out. Check your internet speed and try again."
            err is java.net.UnknownHostException -> "No internet connection or DNS error."
            msg.isNotBlank() -> msg
            else -> "Network request failed."
        }
    }

    data class HttpResponse(
        val code: Int,
        val body: String,
        val rateLimitRemaining: Int? = null,
        val rateLimitLimit: Int? = null
    )

    data class ProviderImageQuota(
        val provider: String,
        val label: String,
        val estimatedDailyLimit: Int,
        val usedToday: Int,
        val serverRemaining: Int? = null
    ) {
        val remainingToday: Int
            get() = serverRemaining ?: (estimatedDailyLimit - usedToday).coerceAtLeast(0)
    }

    /**
     * Free group credit plan for 6 friends (no paid tiers or billing):
     * - 6 image-to-calorie scans per member per day (36 scans/day across the group)
     * - Auto-resets at local midnight
     * - AI Coach chat, API key checks, and all Gym features are unlimited
     */
    const val GROUP_MEMBER_COUNT = 6
    const val DAILY_IMAGE_CREDITS_PER_MEMBER = 6
    const val DAILY_GROUP_IMAGE_BUDGET = GROUP_MEMBER_COUNT * DAILY_IMAGE_CREDITS_PER_MEMBER

    data class ImageQuotaSummary(
        val totalUsedToday: Int,
        val totalEstimatedLimit: Int,
        val totalRemainingToday: Int,
        val providers: List<ProviderImageQuota>,
        val hasServerExactCount: Boolean,
        val memberDailyLimit: Int = DAILY_IMAGE_CREDITS_PER_MEMBER,
        val memberUsedToday: Int = 0,
        val memberRemainingToday: Int = DAILY_IMAGE_CREDITS_PER_MEMBER,
        val groupMemberCount: Int = GROUP_MEMBER_COUNT,
        val groupDailyBudget: Int = DAILY_GROUP_IMAGE_BUDGET
    )

    /**
     * Conservative free-tier daily image scan estimates per vision-capable provider,
     * paired with the app's free 6-member group cap (6 image scans/day per member).
     */
    fun estimateImageQuota(
        keys: ApiKeys,
        usedByProvider: Map<String, Int>,
        serverRemaining: Map<String, Int> = emptyMap()
    ): ImageQuotaSummary {
        val list = mutableListOf<ProviderImageQuota>()
        if (sanitizeApiKey(keys.geminiApiKey).isNotEmpty()) {
            list += ProviderImageQuota("gemini", "Gemini", 20, usedByProvider["gemini"] ?: 0, serverRemaining["gemini"])
        }
        if (sanitizeApiKey(keys.groqApiKey).isNotEmpty()) {
            list += ProviderImageQuota("groq", "Groq", 1000, usedByProvider["groq"] ?: 0, serverRemaining["groq"])
        }
        if (sanitizeApiKey(keys.glmApiKey).isNotEmpty()) {
            list += ProviderImageQuota("glm", "GLM", 100, usedByProvider["glm"] ?: 0, serverRemaining["glm"])
        }
        if (sanitizeApiKey(keys.openRouterApiKey).isNotEmpty()) {
            list += ProviderImageQuota("openrouter", "OpenRouter", 50, usedByProvider["openrouter"] ?: 0, serverRemaining["openrouter"])
        }
        val used = usedByProvider.values.sum()
        val limit = list.sumOf { it.estimatedDailyLimit }
        val remaining = list.sumOf { it.remainingToday }
        val memberUsed = used.coerceAtLeast(0)
        val memberRemaining = (DAILY_IMAGE_CREDITS_PER_MEMBER - memberUsed).coerceAtLeast(0)
        return ImageQuotaSummary(
            totalUsedToday = used,
            totalEstimatedLimit = limit,
            totalRemainingToday = remaining,
            providers = list,
            hasServerExactCount = list.any { it.serverRemaining != null },
            memberDailyLimit = DAILY_IMAGE_CREDITS_PER_MEMBER,
            memberUsedToday = memberUsed,
            memberRemainingToday = memberRemaining,
            groupMemberCount = GROUP_MEMBER_COUNT,
            groupDailyBudget = DAILY_GROUP_IMAGE_BUDGET
        )
    }

    private fun httpRequestWithHeaders(
        urlStr: String,
        method: String = "GET",
        headers: Map<String, String> = emptyMap(),
        body: String? = null,
        timeoutMs: Int = 25_000,
        connectTimeoutMs: Int = timeoutMs
    ): HttpResponse {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = connectTimeoutMs
            readTimeout = timeoutMs
            instanceFollowRedirects = true
            useCaches = false
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
        }
        return try {
            if (body != null) {
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            val rem = conn.getHeaderField("x-ratelimit-remaining-requests")
                ?.toIntOrNull()
                ?: conn.getHeaderField("X-RateLimit-Remaining-Requests")?.toIntOrNull()
            val lim = conn.getHeaderField("x-ratelimit-limit-requests")
                ?.toIntOrNull()
                ?: conn.getHeaderField("X-RateLimit-Limit-Requests")?.toIntOrNull()
            HttpResponse(code, text, rem, lim)
        } finally {
            conn.disconnect()
        }
    }

    private fun httpRequest(
        urlStr: String,
        method: String = "GET",
        headers: Map<String, String> = emptyMap(),
        body: String? = null,
        timeoutMs: Int = 25_000
    ): Pair<Int, String> {
        val resp = httpRequestWithHeaders(urlStr, method, headers, body, timeoutMs)
        return resp.code to resp.body
    }

    // In-memory latest live remaining request counts from provider response headers (today only).
    @Volatile
    private var liveRemainingByProvider: MutableMap<String, Pair<String, Int>> = mutableMapOf()

    private fun recordLiveRemaining(provider: String, remaining: Int?) {
        if (remaining == null || remaining < 0) return
        val today = com.scorpioproductions.weightpro.domain.DateUtils.todayStr()
        liveRemainingByProvider[provider] = today to remaining
    }

    fun getLiveRemaining(provider: String): Int? {
        val today = com.scorpioproductions.weightpro.domain.DateUtils.todayStr()
        return liveRemainingByProvider[provider]?.takeIf { it.first == today }?.second
    }

    fun getAllLiveRemaining(): Map<String, Int> {
        val today = com.scorpioproductions.weightpro.domain.DateUtils.todayStr()
        return liveRemainingByProvider.filter { it.value.first == today }.mapValues { it.value.second }
    }

    internal fun extractErrorMessage(body: String, code: Int): String {
        val parsed = runCatching {
            val obj = json.parseToJsonElement(body).jsonObject
            obj["error"]?.let { err ->
                if (err is JsonObject) {
                    err["message"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                        ?: err["metadata"]?.let { it as? JsonObject }?.get("raw")?.jsonPrimitive?.contentOrNull
                } else err.jsonPrimitive.contentOrNull
            } ?: obj["message"]?.jsonPrimitive?.contentOrNull
        }.getOrNull()?.takeIf { it.isNotBlank() }

        return when (code) {
            401 -> parsed ?: "Invalid API key (HTTP 401)."
            403 -> parsed ?: "Access denied or billing/region restriction (HTTP 403)."
            429 -> parsed ?: "Rate limit or quota reached (HTTP 429). Try again in a moment."
            else -> parsed ?: "HTTP $code"
        }
    }

    private fun extractOpenAiText(body: String): String? = runCatching {
        val obj = json.parseToJsonElement(body).jsonObject
        val content = obj["choices"]?.jsonArray?.firstOrNull()?.jsonObject
            ?.get("message")?.jsonObject?.get("content")
        when (content) {
            is JsonPrimitive -> content.contentOrNull?.takeIf { it.isNotBlank() }
            is JsonArray -> content.joinToString("") {
                it.jsonObject["text"]?.jsonPrimitive?.contentOrNull ?: ""
            }.takeIf { it.isNotBlank() }
            else -> null
        }
    }.getOrNull()

    internal fun extractGeminiText(body: String): String? = runCatching {
        val obj = json.parseToJsonElement(body).jsonObject
        val parts = obj["candidates"]?.jsonArray?.firstOrNull()?.jsonObject
            ?.get("content")?.jsonObject?.get("parts")?.jsonArray
        parts?.filterNot { part ->
            (part as? JsonObject)?.get("thought").asBooleanSafe()
        }?.joinToString("") {
            (it as? JsonObject)?.get("text")?.jsonPrimitive?.contentOrNull ?: ""
        }?.takeIf { it.isNotBlank() }
    }.getOrNull()

    private fun extractGeminiBlockReason(body: String): String? = runCatching {
        val obj = json.parseToJsonElement(body).jsonObject
        obj["promptFeedback"]?.jsonObject?.get("blockReason")?.jsonPrimitive?.contentOrNull
            ?.takeIf { it.isNotBlank() }
            ?.let { "Response blocked ($it)" }
            ?: obj["candidates"]?.jsonArray?.firstOrNull()?.jsonObject
                ?.get("finishReason")?.jsonPrimitive?.contentOrNull
                ?.takeIf { it.isNotBlank() && it != "STOP" }
                ?.let { "Incomplete response ($it)" }
    }.getOrNull()

    /** Ensures Gemini contents start with a user turn and strictly alternate user/model. */
    internal fun sanitizeGeminiTurns(turns: List<ChatMessage>): List<Pair<String, String>> {
        val out = mutableListOf<Pair<String, String>>()
        for (msg in turns) {
            if (msg.isError) continue
            val text = msg.content.trim()
            if (text.isEmpty()) continue
            val role = if (msg.role == "assistant" || msg.role == "model") "model" else "user"
            if (out.isEmpty() && role == "model") continue
            if (out.isNotEmpty() && out.last().first == role) {
                val prev = out.removeAt(out.lastIndex)
                out.add(role to "${prev.second}\n\n$text")
            } else {
                out.add(role to text)
            }
        }
        return out
    }

    private fun extractJsonObject(raw: String): JsonObject? {
        val cleaned = raw.trim()
            .removePrefix("```json")
            .removePrefix("```JSON")
            .removePrefix("```")
            .removeSuffix("```")
            .trim()
        runCatching { return json.parseToJsonElement(cleaned).jsonObject }
        val start = cleaned.indexOf('{')
        val end = cleaned.lastIndexOf('}')
        if (start >= 0 && end > start) {
            runCatching { return json.parseToJsonElement(cleaned.substring(start, end + 1)).jsonObject }
        }
        return null
    }

    private fun JsonElement?.asStringSafe(): String? =
        (this as? JsonPrimitive)?.contentOrNull

    private fun JsonElement?.asDoubleSafe(): Double = when (this) {
        is JsonPrimitive -> {
            val raw = this.doubleOrNull ?: this.contentOrNull?.replace(Regex("[^0-9.-]"), "")?.toDoubleOrNull() ?: 0.0
            if (raw.isFinite() && raw >= 0.0) raw else 0.0
        }
        else -> 0.0
    }

    private fun JsonElement?.asBooleanSafe(): Boolean = when (this) {
        is JsonPrimitive -> this.contentOrNull?.equals("true", ignoreCase = true) == true
        else -> false
    }

    internal fun buildBarcodeCandidates(rawCode: String): List<String> {
        val code = rawCode.replace(Regex("[\\s-]"), "")
        if (!Regex("^\\d{6,14}$").matches(code)) return emptyList()
        return buildList {
            add(code)
            if (code.length == 12) add("0$code")
            if (code.length == 13 && code.startsWith("0")) add(code.removePrefix("0"))
        }.distinct()
    }

    internal fun parseOpenFoodFactsProduct(body: String, fallbackCode: String): BarcodeProduct? = runCatching {
        val root = json.parseToJsonElement(body).jsonObject
        val status = root["status"]?.jsonPrimitive?.contentOrNull
        if (status == "0") return@runCatching null
        val product = root["product"]?.jsonObject ?: return@runCatching null
        val n = product["nutriments"]?.jsonObject ?: JsonObject(emptyMap())
        val servingSizeText = product["serving_size"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
        val rawServingQty = product["serving_quantity"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
        val rawServingUnit = product["serving_quantity_unit"]?.jsonPrimitive?.contentOrNull?.trim()
            ?.takeIf { it.isNotBlank() } ?: "g"
        val serving = when {
            servingSizeText.isNotBlank() -> servingSizeText
            rawServingQty.isNotBlank() -> {
                if (rawServingQty.any { it.isLetter() }) rawServingQty else "$rawServingQty $rawServingUnit"
            }
            else -> product["quantity"]?.jsonPrimitive?.contentOrNull?.trim().orEmpty()
        }
        val bareServingGrams = product["serving_quantity"]?.asDoubleSafe()
            ?.takeIf { it > 0.0 && it <= 5000.0 }
        val servingGrams = com.scorpioproductions.weightpro.domain.FoodPortions
            .parseServingGrams(servingSizeText.ifBlank { serving })?.first?.toDouble()?.takeIf { it > 0.0 }
            ?: bareServingGrams
        val to100 = if (servingGrams != null) 100.0 / servingGrams else 0.0

        val protein = n["proteins_100g"]?.asDoubleSafe()?.takeIf { it > 0 }
            ?: n["proteins_serving"]?.asDoubleSafe()?.takeIf { it > 0 && to100 > 0 }?.times(to100)
            ?: 0.0
        val carbs = n["carbohydrates_100g"]?.asDoubleSafe()?.takeIf { it > 0 }
            ?: n["carbohydrates_serving"]?.asDoubleSafe()?.takeIf { it > 0 && to100 > 0 }?.times(to100)
            ?: 0.0
        val fat = n["fat_100g"]?.asDoubleSafe()?.takeIf { it > 0 }
            ?: n["fat_serving"]?.asDoubleSafe()?.takeIf { it > 0 && to100 > 0 }?.times(to100)
            ?: 0.0
        val atwater = (protein * 4.0) + (carbs * 4.0) + (fat * 9.0)
        val kcal = n["energy-kcal_100g"]?.asDoubleSafe()?.takeIf { it > 0 }
            ?: n["energy-kcal"]?.asDoubleSafe()?.takeIf { it > 0 }
            ?: n["energy-kcal_serving"]?.asDoubleSafe()?.takeIf { it > 0 && to100 > 0 }?.times(to100)
            ?: n["energy-kj_100g"]?.asDoubleSafe()?.takeIf { it > 0 }?.div(4.184)
            ?: n["energy_100g"]?.asDoubleSafe()?.takeIf { it > 0 }?.div(4.184)
            ?: atwater.takeIf { it > 0 }
            ?: 0.0
        val name = product["product_name"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            ?: product["product_name_en"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            ?: product["product_name_hi"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            ?: return@runCatching null
        BarcodeProduct(
            name = name,
            brand = product["brands"]?.jsonPrimitive?.contentOrNull ?: "",
            barcode = fallbackCode,
            caloriesPer100g = kcal.roundToInt().toDouble(),
            proteinPer100g = r1(protein),
            carbsPer100g = r1(carbs),
            fatPer100g = r1(fat),
            fiberPer100g = r1(n["fiber_100g"].asDoubleSafe()),
            sugarPer100g = r1(n["sugars_100g"].asDoubleSafe()),
            sodiumPer100g = (n["sodium_100g"].asDoubleSafe() * 1000.0).roundToInt().toDouble(),
            servingQuantity = serving,
            source = "Open Food Facts"
        )
    }.getOrNull()

    /** Real barcode lookup via Open Food Facts (world v2 -> India v2 -> world v0; no API key required). */
    suspend fun lookupBarcode(barcode: String): AiResult<BarcodeProduct> = withContext(Dispatchers.IO) {
        val candidates = buildBarcodeCandidates(barcode)
        if (candidates.isEmpty()) {
            return@withContext AiResult.Error("Enter the 6 to 14 digit number under the barcode.")
        }
        val fields = "product_name,product_name_en,product_name_hi,brands,nutriments,serving_size,serving_quantity,serving_quantity_unit,quantity"
        val headers = mapOf(
            "Accept" to "application/json",
            "User-Agent" to "WeightPro-Android/${BuildConfig.VERSION_NAME} (health-tracker-app)"
        )
        var hadReachableResponse = false
        var lastHttpCode: Int? = null
        val deadlineMs = System.currentTimeMillis() + 18_000L

        for (code in candidates) {
            val encoded = URLEncoder.encode(code, "UTF-8")
            val urls = listOf(
                "https://world.openfoodfacts.org/api/v2/product/$encoded.json?fields=$fields",
                "https://in.openfoodfacts.org/api/v2/product/$encoded.json?fields=$fields",
                "https://world.openfoodfacts.org/api/v0/product/$encoded.json"
            )
            for (url in urls) {
                val leftMs = (deadlineMs - System.currentTimeMillis()).toInt()
                if (leftMs < 1_500) break
                val resp = runCatching {
                    httpRequestWithHeaders(
                        urlStr = url,
                        headers = headers,
                        timeoutMs = leftMs.coerceAtMost(8_000),
                        connectTimeoutMs = leftMs.coerceAtMost(5_000)
                    )
                }.getOrNull() ?: continue
                if (resp.code == 404) {
                    hadReachableResponse = true
                    lastHttpCode = 404
                    continue
                }
                if (resp.code !in 200..299) {
                    lastHttpCode = resp.code
                    continue
                }
                hadReachableResponse = true
                val parsed = parseOpenFoodFactsProduct(resp.body, code)
                if (parsed != null) return@withContext AiResult.Success(parsed, "Open Food Facts")
            }
        }
        if (hadReachableResponse) {
            AiResult.Error(
                "Barcode ${candidates.first()} was not found in Open Food Facts. " +
                    "Tap 'Scan wrapper with AI' below to read its label photo, or add it as a custom food."
            )
        } else if (lastHttpCode != null) {
            AiResult.Error("Food database returned HTTP $lastHttpCode. Try again shortly.")
        } else {
            AiResult.Error("No internet or Open Food Facts is temporarily unavailable. Check your connection and try again.")
        }
    }

    /** Send chat messages to the user's configured AI providers (Gemini -> Groq -> GLM -> OpenRouter). */
    suspend fun chat(
        keys: ApiKeys,
        history: List<ChatMessage>,
        userContext: String
    ): AiResult<String> = withContext(Dispatchers.IO) {
        val glmKey = sanitizeApiKey(keys.glmApiKey)
        val groqKey = sanitizeApiKey(keys.groqApiKey)
        val geminiKey = sanitizeApiKey(keys.geminiApiKey)
        val openRouterKey = sanitizeApiKey(keys.openRouterApiKey)
        if (glmKey.isEmpty() && groqKey.isEmpty() && geminiKey.isEmpty() && openRouterKey.isEmpty()) {
            return@withContext AiResult.Error(
                message = "No AI key yet. Open Profile & Settings → AI Coach & Backup Keys (passcode protected) and paste a free key from Groq (gsk_...), Gemini (AIza...), OpenRouter (sk-or-...), or GLM (id.secret).",
                noKeys = true
            )
        }
        val sys = SYSTEM_PROMPT + "\n\nCURRENT USER CONTEXT:\n$userContext"
        val turns = history.filter { !it.isError && it.content.isNotBlank() }.takeLast(10)
        if (turns.isEmpty()) {
            return@withContext AiResult.Error("Type a message first.")
        }
        val errors = mutableListOf<String>()

        if (geminiKey.isNotEmpty()) {
            val res = callGemini(geminiKey, sys, turns, maxTokens = 1500, timeoutMs = 15_000)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("Gemini: ${res.message}")
        }
        if (groqKey.isNotEmpty()) {
            val res = callGroq(groqKey, sys, turns)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("Groq: ${res.message}")
        }
        if (glmKey.isNotEmpty()) {
            val res = callGlm(glmKey, sys, turns)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("GLM: ${res.message}")
        }
        if (openRouterKey.isNotEmpty()) {
            val res = callOpenRouter(openRouterKey, sys, turns)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("OpenRouter: ${res.message}")
        }
        AiResult.Error("AI providers did not respond (${errors.joinToString("; ")}).")
    }

    /** Generates a JSON object using the user's saved BYO API keys (no chat auto-log protocol injected). */
    suspend fun generateJsonWithKeys(
        keys: ApiKeys,
        systemPrompt: String,
        userPrompt: String
    ): AiResult<String> = withContext(Dispatchers.IO) {
        val glmKey = sanitizeApiKey(keys.glmApiKey)
        val groqKey = sanitizeApiKey(keys.groqApiKey)
        val geminiKey = sanitizeApiKey(keys.geminiApiKey)
        val openRouterKey = sanitizeApiKey(keys.openRouterApiKey)
        if (glmKey.isEmpty() && groqKey.isEmpty() && geminiKey.isEmpty() && openRouterKey.isEmpty()) {
            return@withContext AiResult.Error("No backup API key configured.", noKeys = true)
        }
        val singleTurn = listOf(ChatMessage(id = "tips_req", role = "user", content = userPrompt, timestamp = ""))
        val errors = mutableListOf<String>()

        suspend fun tryProvider(label: String, call: suspend () -> AiResult<String>): AiResult.Success<String>? {
            return when (val r = call()) {
                is AiResult.Success -> {
                    val obj = extractJsonObject(r.data)
                    if (obj != null) AiResult.Success(obj.toString(), r.provider)
                    else { errors.add("$label: Invalid JSON response"); null }
                }
                is AiResult.Error -> { errors.add("$label: ${r.message}"); null }
            }
        }

        if (geminiKey.isNotEmpty()) tryProvider("Gemini") {
            callGemini(geminiKey, systemPrompt, singleTurn, maxTokens = 2500, timeoutMs = 15_000, responseJson = true)
        }?.let { return@withContext it }
        if (groqKey.isNotEmpty()) tryProvider("Groq") { callGroq(groqKey, systemPrompt, singleTurn) }?.let { return@withContext it }
        if (glmKey.isNotEmpty()) tryProvider("GLM") { callGlm(glmKey, systemPrompt, singleTurn) }?.let { return@withContext it }
        if (openRouterKey.isNotEmpty()) tryProvider("OpenRouter") { callOpenRouter(openRouterKey, systemPrompt, singleTurn) }?.let { return@withContext it }
        AiResult.Error("Saved AI keys failed (${errors.joinToString("; ")}).")
    }

    /** Analyze a food photo (base64 data URL) using the user's configured vision-capable key. */
    suspend fun analyzeFoodPhoto(
        keys: ApiKeys,
        imageDataUrl: String,
        userHint: String = ""
    ): AiResult<FoodPhotoEstimate> = withContext(Dispatchers.IO) {
        val geminiKey = sanitizeApiKey(keys.geminiApiKey)
        val groqKey = sanitizeApiKey(keys.groqApiKey)
        val glmKey = sanitizeApiKey(keys.glmApiKey)
        val orKey = sanitizeApiKey(keys.openRouterApiKey)
        if (geminiKey.isEmpty() && groqKey.isEmpty() && glmKey.isEmpty() && orKey.isEmpty()) {
            return@withContext AiResult.Error(
                "No AI key configured. Add a Gemini, Groq, GLM, or OpenRouter key in Profile & Settings → AI Coach & Backup Keys to analyze food photos.",
                noKeys = true
            )
        }
        val (mimeType, base64Data) = extractDataUrlMimeAndBase64(imageDataUrl)
        val prompt = buildString {
            append(VISION_PROMPT)
            val cleanHint = userHint.trim()
            if (cleanHint.isNotEmpty()) {
                append("\n\nUSER CONTEXT HINT (prioritize this detail for portions, oil, and dish name): ")
                append(cleanHint)
            }
        }
        val errors = mutableListOf<String>()

        // 1. Gemini Vision (fast MINIMAL-thinking model first, strict 18s total budget so it never hangs)
        if (geminiKey.isNotEmpty()) {
            val deadlineMs = System.currentTimeMillis() + 18_000L
            for (model in geminiVisionModels) {
                val remainingMs = (deadlineMs - System.currentTimeMillis()).toInt()
                if (remainingMs < 2_000) {
                    errors.add("Gemini: Timed out")
                    break
                }
                val perAttemptReadMs = remainingMs.coerceAtMost(10_000)
                val perAttemptConnectMs = remainingMs.coerceAtMost(5_000)
                var fatalAuth = false
                for (useExtras in listOf(true, false)) {
                    val leftMs = (deadlineMs - System.currentTimeMillis()).toInt()
                    if (leftMs < 2_000) break
                    val res = runCatching {
                        val payload = buildJsonObject {
                            put("contents", buildJsonArray {
                                add(buildJsonObject {
                                    put("role", "user")
                                    put("parts", buildJsonArray {
                                        add(buildJsonObject { put("text", prompt) })
                                        add(buildJsonObject {
                                            put("inline_data", buildJsonObject {
                                                put("mime_type", mimeType)
                                                put("data", base64Data)
                                            })
                                        })
                                    })
                                })
                            })
                            put("generationConfig", buildJsonObject {
                                put("temperature", 0.0)
                                put("maxOutputTokens", 1400)
                                if (useExtras) {
                                    put("responseMimeType", "application/json")
                                    geminiThinkingLevelFor(model)?.let { lvl ->
                                        put("thinkingConfig", buildJsonObject { put("thinkingLevel", lvl) })
                                    }
                                }
                            })
                        }.toString()
                        val url = "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent"
                        val resp = httpRequestWithHeaders(
                            url,
                            method = "POST",
                            headers = mapOf("x-goog-api-key" to geminiKey),
                            body = payload,
                            timeoutMs = leftMs.coerceAtMost(perAttemptReadMs),
                            connectTimeoutMs = leftMs.coerceAtMost(perAttemptConnectMs)
                        )
                        recordLiveRemaining("gemini", resp.rateLimitRemaining)
                        if (resp.code !in 200..299) {
                            val err = extractErrorMessage(resp.body, resp.code)
                            val fatal = isInvalidGeminiKeyError(resp.code, err)
                            return@runCatching Triple(null as FoodPhotoEstimate?, err to fatal, resp.code)
                        }
                        val text = extractGeminiText(resp.body) ?: error(extractGeminiBlockReason(resp.body) ?: "Empty response")
                        Triple(parsePhotoEstimate(text, "Gemini Vision ($model)"), "" to false, resp.code)
                    }
                    val triple = res.getOrNull()
                    triple?.first?.let { return@withContext AiResult.Success(it, "gemini") }
                    val errText = triple?.second?.first ?: formatNetworkError(res.exceptionOrNull())
                    val fatal = triple?.second?.second == true
                    val statusCode = triple?.third ?: 0
                    if (fatal) {
                        errors.add("Gemini ($model): $errText")
                        fatalAuth = true
                        break
                    }
                    if (useExtras && statusCode == 400) {
                        continue
                    }
                    errors.add("Gemini ($model): $errText")
                    break
                }
                if (fatalAuth) break
            }
        }

        // 2. Groq Vision (Llama 4 Scout / Maverick) — falls back cleanly if response_format is rejected
        if (groqKey.isNotEmpty()) {
            for (model in groqVisionModels) {
                for (useJsonMode in listOf(true, false)) {
                    val res = runCatching {
                        val payload = buildJsonObject {
                            put("model", model)
                            put("temperature", 0.0)
                            put("max_tokens", 1600)
                            if (useJsonMode) {
                                put("response_format", buildJsonObject { put("type", "json_object") })
                            }
                            put("messages", buildJsonArray {
                                add(buildJsonObject {
                                    put("role", "user")
                                    put("content", buildJsonArray {
                                        add(buildJsonObject {
                                            put("type", "text")
                                            put("text", prompt)
                                        })
                                        add(buildJsonObject {
                                            put("type", "image_url")
                                            put("image_url", buildJsonObject { put("url", imageDataUrl) })
                                        })
                                    })
                                })
                            })
                        }.toString()
                        val resp = httpRequestWithHeaders(
                            "https://api.groq.com/openai/v1/chat/completions",
                            method = "POST",
                            headers = mapOf("Authorization" to "Bearer $groqKey"),
                            body = payload,
                            timeoutMs = 12_000,
                            connectTimeoutMs = 5_000
                        )
                        recordLiveRemaining("groq", resp.rateLimitRemaining)
                        if (resp.code !in 200..299) {
                            val err = extractErrorMessage(resp.body, resp.code)
                            return@runCatching Triple(null as FoodPhotoEstimate?, err, resp.code)
                        }
                        Triple(
                            parsePhotoEstimate(extractOpenAiText(resp.body) ?: error("Empty response"), "Groq Vision"),
                            "",
                            resp.code
                        )
                    }
                    val triple = res.getOrNull()
                    triple?.first?.let { return@withContext AiResult.Success(it, "groq") }
                    val errText = triple?.second ?: formatNetworkError(res.exceptionOrNull())
                    val statusCode = triple?.third ?: 0
                    if (statusCode == 401) {
                        errors.add("Groq ($model): $errText")
                        break
                    }
                    if (useJsonMode && statusCode == 400) {
                        continue
                    }
                    errors.add("Groq ($model): $errText")
                    break
                }
                if (errors.lastOrNull()?.contains("401") == true) break
            }
        }

        // 3. GLM Vision (glm-4v-flash -> glm-4v-plus fallback across both hosts)
        if (glmKey.isNotEmpty()) {
            var glmAuthFailed = false
            for (host in glmHosts) {
                if (glmAuthFailed) break
                for (model in glmVisionModels) {
                    val res = runCatching {
                        val payload = buildJsonObject {
                            put("model", model)
                            put("temperature", 0.0)
                            put("max_tokens", 1600)
                            put("messages", buildJsonArray {
                                add(buildJsonObject {
                                    put("role", "user")
                                    put("content", buildJsonArray {
                                        add(buildJsonObject { put("type", "text"); put("text", prompt) })
                                        add(buildJsonObject {
                                            put("type", "image_url")
                                            put("image_url", buildJsonObject { put("url", imageDataUrl) })
                                        })
                                    })
                                })
                            })
                        }.toString()
                        val resp = httpRequestWithHeaders(
                            "$host/chat/completions",
                            method = "POST",
                            headers = mapOf("Authorization" to "Bearer $glmKey"),
                            body = payload,
                            timeoutMs = 12_000,
                            connectTimeoutMs = 5_000
                        )
                        recordLiveRemaining("glm", resp.rateLimitRemaining)
                        if (resp.code !in 200..299) {
                            val err = extractErrorMessage(resp.body, resp.code)
                            return@runCatching Triple(null as FoodPhotoEstimate?, err, resp.code)
                        }
                        Triple(
                            parsePhotoEstimate(extractOpenAiText(resp.body) ?: error("Empty response"), "GLM Vision ($model)"),
                            "",
                            resp.code
                        )
                    }
                    val triple = res.getOrNull()
                    triple?.first?.let { return@withContext AiResult.Success(it, "glm") }
                    val errText = triple?.second ?: formatNetworkError(res.exceptionOrNull())
                    errors.add("GLM ($model): $errText")
                    if (triple?.third == 401 || triple?.third == 403) {
                        glmAuthFailed = true
                        break
                    }
                }
            }
        }

        // 4. OpenRouter Vision fallback (free router / Gemma 3)
        if (orKey.isNotEmpty()) {
            for (model in openRouterVisionModels) {
                val res = runCatching {
                    val payload = buildJsonObject {
                        put("model", model)
                        put("temperature", 0.0)
                        put("max_tokens", 1600)
                        put("messages", buildJsonArray {
                            add(buildJsonObject {
                                put("role", "user")
                                put("content", buildJsonArray {
                                    add(buildJsonObject { put("type", "text"); put("text", prompt) })
                                    add(buildJsonObject {
                                        put("type", "image_url")
                                        put("image_url", buildJsonObject { put("url", imageDataUrl) })
                                    })
                                })
                            })
                        })
                    }.toString()
                    val resp = httpRequestWithHeaders(
                        "https://openrouter.ai/api/v1/chat/completions",
                        method = "POST",
                        headers = mapOf(
                            "Authorization" to "Bearer $orKey",
                            "HTTP-Referer" to "https://weight-pro.app",
                            "X-Title" to "WEIGHT PRO"
                        ),
                        body = payload,
                        timeoutMs = 12_000,
                        connectTimeoutMs = 5_000
                    )
                    recordLiveRemaining("openrouter", resp.rateLimitRemaining)
                    if (resp.code !in 200..299) {
                        val err = extractErrorMessage(resp.body, resp.code)
                        return@runCatching null to (err to (resp.code == 401 || resp.code == 402))
                    }
                    parsePhotoEstimate(extractOpenAiText(resp.body) ?: error("Empty response"), "OpenRouter Vision") to ("" to false)
                }
                val pair = res.getOrNull()
                pair?.first?.let { return@withContext AiResult.Success(it, "openrouter") }
                val errText = pair?.second?.first ?: formatNetworkError(res.exceptionOrNull())
                val fatal = pair?.second?.second == true
                errors.add("OpenRouter ($model): $errText")
                if (fatal) break
            }
        }
        AiResult.Error("Could not analyze this photo (${errors.joinToString("; ")}). Try adding a clearer photo or short hint.")
    }

    /**
     * Tests a provider API key with a real minimal chat completion using the exact
     * same endpoint and model fallback chain as AI Coach (never just /models).
     * Uses maxTokens=64 + thinkingBudget=0 on Gemini 2.5 so thinking tokens never truncate "OK".
     */
    suspend fun testKey(provider: String, rawKey: String): AiResult<String> = withContext(Dispatchers.IO) {
        val key = sanitizeApiKey(rawKey)
        if (key.isEmpty()) return@withContext AiResult.Error("Paste a key first.")
        val pingTurn = listOf(ChatMessage("ping", "user", "Reply with exactly: OK", ""))
        val sys = "Reply with OK only."
        when (provider) {
            "groq" -> when (val res = callGroq(key, sys, pingTurn, maxTokens = 128, timeoutMs = 15_000)) {
                is AiResult.Success -> AiResult.Success("Groq verified & ready (${res.provider})!", "groq")
                is AiResult.Error -> res
            }
            "gemini" -> when (val res = callGemini(key, sys, pingTurn, maxTokens = 512, timeoutMs = 15_000)) {
                is AiResult.Success -> AiResult.Success("Gemini verified & ready (${res.provider})!", "gemini")
                is AiResult.Error -> res
            }
            "openrouter" -> when (val res = callOpenRouter(key, sys, pingTurn, maxTokens = 128, timeoutMs = 20_000)) {
                is AiResult.Success -> AiResult.Success("OpenRouter verified & ready (${res.provider})!", "openrouter")
                is AiResult.Error -> res
            }
            "glm" -> when (val res = callGlm(key, sys, pingTurn, maxTokens = 128, timeoutMs = 15_000)) {
                is AiResult.Success -> AiResult.Success("GLM verified & ready (${res.provider})!", "glm")
                is AiResult.Error -> res
            }
            else -> AiResult.Error("Unknown provider")
        }
    }

    private fun reconcileAtwater(
        calories: Double,
        protein: Double,
        carbs: Double,
        fat: Double
    ): Pair<Double, Boolean> {
        val macroKcal = (protein * 4.0) + (carbs * 4.0) + (fat * 9.0)
        if (macroKcal <= 5.0) return calories.roundToInt().toDouble() to false
        if (calories <= 0.0) return macroKcal.roundToInt().toDouble() to true
        val diffRatio = kotlin.math.abs(calories - macroKcal) / macroKcal
        // Allow up to 22% variance (accounts for fiber/polyols/alcohol/rounding); beyond that reconcile to Atwater.
        return if (diffRatio > 0.22) macroKcal.roundToInt().toDouble() to true else calories.roundToInt().toDouble() to false
    }

    internal fun parsePhotoEstimate(raw: String, provider: String): FoodPhotoEstimate {
        val obj = extractJsonObject(raw) ?: error("Could not parse nutrition JSON")
        val nonFood = obj["detectedNonFood"].asBooleanSafe()
        if (nonFood) {
            return FoodPhotoEstimate(
                name = "No food detected",
                description = obj["description"].asStringSafe() ?: "",
                confidence = "low",
                confidenceReason = obj["confidenceReason"].asStringSafe()
                    ?.takeIf { it.isNotBlank() }
                    ?: "This photo doesn't appear to contain food. Try a clearer top-down meal photo.",
                detectedNonFood = true,
                provider = provider
            )
        }

        var macroAdjusted = false
        val rawItems = (obj["items"] as? JsonArray)?.mapNotNull { el ->
            val io = el as? JsonObject ?: return@mapNotNull null
            val itemName = io["name"].asStringSafe()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
            val g = io["estimatedGrams"].asDoubleSafe().takeIf { it > 0.0 } ?: 100.0
            val p = r1(io["protein"].asDoubleSafe())
            val c = r1(io["carbs"].asDoubleSafe())
            val f = r1(io["fat"].asDoubleSafe())
            val (kcal, adj) = reconcileAtwater(io["calories"].asDoubleSafe(), p, c, f)
            if (adj) macroAdjusted = true
            DetectedFoodItem(
                name = itemName,
                estimatedGrams = g.roundToInt().toDouble(),
                portionDescription = io["portionDescription"].asStringSafe() ?: "${g.roundToInt()} g",
                calories = kcal,
                protein = p,
                carbs = c,
                fat = f
            )
        }.orEmpty()

        val servingText = obj["estimatedServingSize"].asStringSafe()?.takeIf { it.isNotBlank() } ?: "100 g"
        val parsedGramsFromText = com.scorpioproductions.weightpro.domain.FoodPortions
            .parseServingGrams(servingText)?.first?.toDouble()
        val rawServingGrams = obj["estimatedServingGrams"].asDoubleSafe().takeIf { it in 5.0..3000.0 }
            ?: parsedGramsFromText

        val rawCal100 = obj["caloriesPer100g"].asDoubleSafe()
        val rawTotalCal = obj["totalCalories"].asDoubleSafe()

        val finalItems: List<DetectedFoodItem>
        val totalGrams: Double
        val totalCal: Double
        val totalP: Double
        val totalC: Double
        val totalF: Double

        if (rawItems.isNotEmpty()) {
            finalItems = rawItems
            totalGrams = rawItems.sumOf { it.estimatedGrams }.coerceAtLeast(10.0)
            totalP = r1(rawItems.sumOf { it.protein })
            totalC = r1(rawItems.sumOf { it.carbs })
            totalF = r1(rawItems.sumOf { it.fat })
            val rawItemCalSum = rawItems.sumOf { it.calories }
            val (reconciled, adj) = reconcileAtwater(rawItemCalSum, totalP, totalC, totalF)
            if (adj) macroAdjusted = true
            totalCal = reconciled
        } else {
            // Single-item fallback with consistent gram + Atwater math
            totalGrams = rawServingGrams
                ?: if (rawCal100 > 0 && rawTotalCal > 0) ((rawTotalCal / rawCal100) * 100.0).coerceIn(10.0, 2000.0)
                else 100.0
            val p100 = r1(obj["proteinPer100g"].asDoubleSafe())
            val c100 = r1(obj["carbsPer100g"].asDoubleSafe())
            val f100 = r1(obj["fatPer100g"].asDoubleSafe())
            val tP = obj["totalProtein"].asDoubleSafe().takeIf { it > 0 } ?: (p100 * totalGrams / 100.0)
            val tC = obj["totalCarbs"].asDoubleSafe().takeIf { it > 0 } ?: (c100 * totalGrams / 100.0)
            val tF = obj["totalFat"].asDoubleSafe().takeIf { it > 0 } ?: (f100 * totalGrams / 100.0)
            val baseCal = rawTotalCal.takeIf { it > 0 } ?: (rawCal100 * totalGrams / 100.0)
            totalP = r1(tP)
            totalC = r1(tC)
            totalF = r1(tF)
            val (reconciled, adj) = reconcileAtwater(baseCal, totalP, totalC, totalF)
            if (adj) macroAdjusted = true
            totalCal = reconciled
            val dishName = obj["foodName"].asStringSafe()?.takeIf { it.isNotBlank() }
                ?: obj["name"].asStringSafe()?.takeIf { it.isNotBlank() }
                ?: "Estimated Dish"
            finalItems = if (totalCal > 0) {
                listOf(
                    DetectedFoodItem(
                        name = dishName,
                        estimatedGrams = totalGrams.roundToInt().toDouble(),
                        portionDescription = servingText,
                        calories = totalCal,
                        protein = totalP,
                        carbs = totalC,
                        fat = totalF
                    )
                )
            } else emptyList()
        }

        if (totalCal <= 0.0) error("Model returned zero calories")

        val factor = 100.0 / totalGrams.coerceAtLeast(1.0)
        val cal100 = (totalCal * factor).roundToInt().toDouble()
        val p100 = r1(totalP * factor)
        val c100 = r1(totalC * factor)
        val f100 = r1(totalF * factor)

        val ingredients = (obj["ingredients"] as? JsonArray)
            ?.mapNotNull { it.asStringSafe()?.takeIf { s -> s.isNotBlank() } }
            ?: emptyList()
        val confidence = obj["confidence"].asStringSafe()?.lowercase()
            ?.takeIf { it in setOf("high", "medium", "low") } ?: "medium"

        return FoodPhotoEstimate(
            name = obj["foodName"].asStringSafe()?.takeIf { it.isNotBlank() }
                ?: obj["name"].asStringSafe()?.takeIf { it.isNotBlank() }
                ?: "Estimated Dish",
            description = obj["description"].asStringSafe() ?: "",
            estimatedServingSize = servingText,
            estimatedServingGrams = totalGrams.roundToInt().toDouble(),
            caloriesPer100g = cal100,
            proteinPer100g = p100,
            carbsPer100g = c100,
            fatPer100g = f100,
            totalCalories = totalCal,
            totalProtein = totalP,
            totalCarbs = totalC,
            totalFat = totalF,
            confidence = confidence,
            confidenceReason = obj["confidenceReason"].asStringSafe() ?: "",
            cookingMethod = obj["cookingMethod"].asStringSafe() ?: "",
            estimatedOilTbsp = r1(obj["estimatedOilTbsp"].asDoubleSafe()),
            items = finalItems,
            ingredients = ingredients,
            healthNotes = obj["healthNotes"].asStringSafe() ?: "",
            isIndianFood = obj["isIndianFood"].asBooleanSafe(),
            macroAdjusted = macroAdjusted,
            detectedNonFood = false,
            provider = provider
        )
    }

    private fun callGroq(
        rawKey: String,
        sys: String,
        turns: List<ChatMessage>,
        maxTokens: Int = 1500,
        timeoutMs: Int = 25_000
    ): AiResult<String> {
        val key = sanitizeApiKey(rawKey)
        var lastError = "Network error"
        for (model in groqChatModels) {
            val res = runCatching {
                val payload = buildJsonObject {
                    put("model", model)
                    put("temperature", if (maxTokens <= 64) 0.0 else 0.7)
                    put("max_tokens", maxTokens)
                    put("messages", buildOpenAiMessages(sys, turns))
                }.toString()
                val resp = httpRequestWithHeaders(
                    "https://api.groq.com/openai/v1/chat/completions",
                    method = "POST",
                    headers = mapOf("Authorization" to "Bearer $key"),
                    body = payload,
                    timeoutMs = timeoutMs
                )
                recordLiveRemaining("groq", resp.rateLimitRemaining)
                if (resp.code !in 200..299) {
                    val err = extractErrorMessage(resp.body, resp.code)
                    if (resp.code == 401) return AiResult.Error(err)
                    lastError = err
                    return@runCatching null
                }
                val text = extractOpenAiText(resp.body)
                if (text != null) AiResult.Success(text, model) else {
                    lastError = "Empty response"
                    null
                }
            }
            res.getOrNull()?.let { return it }
            res.exceptionOrNull()?.let { lastError = formatNetworkError(it) }
        }
        return AiResult.Error(lastError)
    }

    private fun callOpenRouter(
        rawKey: String,
        sys: String,
        turns: List<ChatMessage>,
        maxTokens: Int = 1500,
        timeoutMs: Int = 25_000
    ): AiResult<String> {
        val key = sanitizeApiKey(rawKey)
        var lastError = "Network error"
        for (model in openRouterChatModels) {
            val res = runCatching {
                val payload = buildJsonObject {
                    put("model", model)
                    put("temperature", if (maxTokens <= 64) 0.0 else 0.7)
                    put("max_tokens", maxTokens)
                    put("messages", buildOpenAiMessages(sys, turns))
                }.toString()
                val resp = httpRequestWithHeaders(
                    "https://openrouter.ai/api/v1/chat/completions",
                    method = "POST",
                    headers = mapOf(
                        "Authorization" to "Bearer $key",
                        "HTTP-Referer" to "https://weight-pro.app",
                        "X-Title" to "WEIGHT PRO"
                    ),
                    body = payload,
                    timeoutMs = timeoutMs
                )
                recordLiveRemaining("openrouter", resp.rateLimitRemaining)
                if (resp.code !in 200..299) {
                    val err = extractErrorMessage(resp.body, resp.code)
                    if (resp.code == 401 || resp.code == 402) return AiResult.Error(err)
                    lastError = err
                    return@runCatching null
                }
                val text = extractOpenAiText(resp.body)
                if (text != null) AiResult.Success(text, model) else {
                    lastError = "Empty response"
                    null
                }
            }
            res.getOrNull()?.let { return it }
            res.exceptionOrNull()?.let { lastError = formatNetworkError(it) }
        }
        return AiResult.Error(lastError)
    }

    private fun callGemini(
        rawKey: String,
        sys: String,
        turns: List<ChatMessage>,
        maxTokens: Int = 1500,
        timeoutMs: Int = 15_000,
        responseJson: Boolean = false
    ): AiResult<String> {
        val key = sanitizeApiKey(rawKey)
        val cleanTurns = sanitizeGeminiTurns(turns)
        if (cleanTurns.isEmpty()) return AiResult.Error("No valid user prompt to send.")
        val deadlineMs = System.currentTimeMillis() + (timeoutMs * 2L).coerceAtMost(24_000L)
        var lastError = "Network error"
        for (model in geminiChatModels) {
            val remainingMs = (deadlineMs - System.currentTimeMillis()).toInt()
            if (remainingMs < 2_000) break
            val thinkingLvl = geminiThinkingLevelFor(model)
            val attemptFlags = if (thinkingLvl != null || responseJson) listOf(true, false) else listOf(false)
            for (useExtras in attemptFlags) {
                val leftMs = (deadlineMs - System.currentTimeMillis()).toInt()
                if (leftMs < 2_000) break
                val res = runCatching {
                    val payload = buildJsonObject {
                        put("systemInstruction", buildJsonObject {
                            put("parts", buildJsonArray { add(buildJsonObject { put("text", sys) }) })
                        })
                        put("contents", buildJsonArray {
                            cleanTurns.forEach { (role, content) ->
                                add(buildJsonObject {
                                    put("role", role)
                                    put("parts", buildJsonArray { add(buildJsonObject { put("text", content) }) })
                                })
                            }
                        })
                        put("generationConfig", buildJsonObject {
                            put("temperature", if (responseJson || maxTokens <= 512) 0.0 else 0.7)
                            put("maxOutputTokens", maxTokens)
                            if (useExtras) {
                                if (responseJson) {
                                    put("responseMimeType", "application/json")
                                }
                                if (thinkingLvl != null) {
                                    put("thinkingConfig", buildJsonObject { put("thinkingLevel", thinkingLvl) })
                                }
                            }
                        })
                    }.toString()
                    val url = "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent"
                    val resp = httpRequestWithHeaders(
                        url,
                        method = "POST",
                        headers = mapOf("x-goog-api-key" to key),
                        body = payload,
                        timeoutMs = leftMs.coerceAtMost(timeoutMs),
                        connectTimeoutMs = leftMs.coerceAtMost(6_000)
                    )
                    recordLiveRemaining("gemini", resp.rateLimitRemaining)
                    if (resp.code !in 200..299) {
                        val err = extractErrorMessage(resp.body, resp.code)
                        if (isInvalidGeminiKeyError(resp.code, err)) return AiResult.Error(err)
                        lastError = err
                        return@runCatching Triple(null as AiResult<String>?, err, resp.code)
                    }
                    val text = extractGeminiText(resp.body)
                    if (text != null) {
                        Triple(AiResult.Success(text, model), "", resp.code)
                    } else {
                        val reason = extractGeminiBlockReason(resp.body) ?: "Empty response"
                        lastError = reason
                        Triple(null as AiResult<String>?, reason, resp.code)
                    }
                }
                val triple = res.getOrNull()
                triple?.first?.let { return it }
                res.exceptionOrNull()?.let { lastError = formatNetworkError(it) }
                if (useExtras && triple?.third == 400) continue
                break
            }
        }
        return AiResult.Error(lastError)
    }

    private fun callGlm(
        rawKey: String,
        sys: String,
        turns: List<ChatMessage>,
        maxTokens: Int = 1500,
        timeoutMs: Int = 25_000
    ): AiResult<String> {
        val key = sanitizeApiKey(rawKey)
        var lastError = "Network error"
        for (host in glmHosts) {
            for (model in glmChatModels) {
                val res = runCatching {
                    val payload = buildJsonObject {
                        put("model", model)
                        put("temperature", if (maxTokens <= 64) 0.0 else 0.7)
                        put("max_tokens", maxTokens)
                        put("messages", buildOpenAiMessages(sys, turns))
                    }.toString()
                    val resp = httpRequestWithHeaders(
                        "$host/chat/completions",
                        method = "POST",
                        headers = mapOf("Authorization" to "Bearer $key"),
                        body = payload,
                        timeoutMs = timeoutMs
                    )
                    recordLiveRemaining("glm", resp.rateLimitRemaining)
                    if (resp.code !in 200..299) {
                        val err = extractErrorMessage(resp.body, resp.code)
                        if (resp.code == 401 || resp.code == 403) return AiResult.Error(err)
                        lastError = err
                        return@runCatching null
                    }
                    val text = extractOpenAiText(resp.body)
                    if (text != null) AiResult.Success(text, model) else {
                        lastError = "Empty response"
                        null
                    }
                }
                res.getOrNull()?.let { return it }
                res.exceptionOrNull()?.let { lastError = formatNetworkError(it) }
            }
        }
        return AiResult.Error(lastError)
    }

    internal fun buildOpenAiMessages(sys: String, turns: List<ChatMessage>): JsonArray = buildJsonArray {
        add(buildJsonObject { put("role", "system"); put("content", sys) })
        val merged = mutableListOf<Pair<String, String>>()
        for (msg in turns) {
            if (msg.isError) continue
            val text = msg.content.trim()
            if (text.isEmpty()) continue
            val role = if (msg.role == "assistant" || msg.role == "model") "assistant" else "user"
            if (merged.isEmpty() && role == "assistant") continue
            if (merged.isNotEmpty() && merged.last().first == role) {
                val prev = merged.removeAt(merged.lastIndex)
                merged.add(role to "${prev.second}\n\n$text")
            } else {
                merged.add(role to text)
            }
        }
        merged.forEach { (role, content) ->
            add(buildJsonObject {
                put("role", role)
                put("content", content)
            })
        }
    }

    // ---- GitHub Release Update Checker (Play-Store-safe: metadata only, opens browser link) ----
    private const val GITHUB_REPO = "7899kk/Weight-Pro-"
    const val GITHUB_RELEASES_URL = "https://github.com/$GITHUB_REPO/releases"
    private const val GITHUB_LATEST_RELEASE_API = "https://api.github.com/repos/$GITHUB_REPO/releases/latest"
    private const val GITHUB_RELEASES_LIST_API = "https://api.github.com/repos/$GITHUB_REPO/releases?per_page=5"

    data class AppUpdateInfo(
        val tagName: String,
        val versionLabel: String,
        val releaseNotes: String,
        val downloadUrl: String,
        val apkAssetUrl: String? = null
    )

    internal data class ParsedVersion(
        val major: Int,
        val minor: Int,
        val patch: Int,
        val build: Int
    )

    internal fun parseReleaseTag(rawTag: String): ParsedVersion? {
        val clean = rawTag.trim().removePrefix("v").removePrefix("V")
        val regex = Regex("""^(\d+)\.(\d+)(?:\.(\d+))?(?:[-+._]?(?:build|b)?\.?(\d+))?""", RegexOption.IGNORE_CASE)
        val m = regex.find(clean) ?: return null
        val major = m.groupValues[1].toIntOrNull() ?: return null
        val minor = m.groupValues[2].toIntOrNull() ?: return null
        val patch = m.groupValues[3].toIntOrNull() ?: 0
        val build = m.groupValues[4].toIntOrNull() ?: 0
        return ParsedVersion(major, minor, patch, build)
    }

    internal fun isNewerRelease(
        remoteTag: String,
        currentVersionName: String,
        currentBuildNumber: Int
    ): Boolean {
        val remote = parseReleaseTag(remoteTag) ?: return false
        val current = parseReleaseTag(currentVersionName) ?: return false
        if (remote.major != current.major) return remote.major > current.major
        if (remote.minor != current.minor) return remote.minor > current.minor
        if (remote.patch != current.patch) return remote.patch > current.patch
        // Compare CI build numbers so both local/AI Studio installs (build 0) and older CI builds
        // detect newer vX.Y.Z-build.N releases; installing the CI build sets BUILD_NUMBER = N to stop re-prompting.
        return remote.build > currentBuildNumber
    }

    internal fun sanitizeGitHubReleaseUrl(rawUrl: String?): String {
        val candidate = rawUrl?.trim().orEmpty()
        return if (candidate.startsWith("https://github.com/$GITHUB_REPO/releases")) {
            candidate
        } else {
            GITHUB_RELEASES_URL
        }
    }

    internal fun parseReleaseObject(
        obj: JsonObject,
        currentVersionName: String,
        currentBuildNumber: Int,
        allowPrerelease: Boolean = false
    ): AppUpdateInfo? = runCatching {
        if (obj["draft"]?.jsonPrimitive?.let { it.booleanOrNull == true || it.contentOrNull == "true" } == true) return@runCatching null
        if (!allowPrerelease && obj["prerelease"]?.jsonPrimitive?.let { it.booleanOrNull == true || it.contentOrNull == "true" } == true) return@runCatching null
        val tag = obj["tag_name"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            ?: return@runCatching null
        if (!isNewerRelease(tag, currentVersionName, currentBuildNumber)) return@runCatching null
        val htmlUrl = sanitizeGitHubReleaseUrl(obj["html_url"]?.jsonPrimitive?.contentOrNull)
        val notes = obj["body"]?.jsonPrimitive?.contentOrNull.orEmpty().trim().take(400)
        val apkAsset = obj["assets"]?.jsonArray
            ?.mapNotNull { it as? JsonObject }
            ?.firstOrNull {
                val name = it["name"]?.jsonPrimitive?.contentOrNull.orEmpty()
                name.endsWith(".apk", ignoreCase = true)
            }
            ?.get("browser_download_url")?.jsonPrimitive?.contentOrNull
            ?.takeIf { it.startsWith("https://github.com/$GITHUB_REPO/releases/download/") }
        AppUpdateInfo(
            tagName = tag,
            versionLabel = tag.removePrefix("v").removePrefix("V"),
            releaseNotes = notes,
            downloadUrl = htmlUrl,
            apkAssetUrl = apkAsset
        )
    }.getOrNull()

    internal fun parseLatestReleaseJson(
        body: String,
        currentVersionName: String,
        currentBuildNumber: Int
    ): AppUpdateInfo? = runCatching {
        parseReleaseObject(json.parseToJsonElement(body).jsonObject, currentVersionName, currentBuildNumber, allowPrerelease = false)
    }.getOrNull()

    /** Parses /releases?per_page=N and returns the newest non-draft release ahead of the installed build. */
    internal fun parseReleasesListJson(
        body: String,
        currentVersionName: String,
        currentBuildNumber: Int
    ): AppUpdateInfo? = runCatching {
        val arr = json.parseToJsonElement(body).jsonArray
        for (el in arr) {
            val obj = el as? JsonObject ?: continue
            val parsed = parseReleaseObject(obj, currentVersionName, currentBuildNumber, allowPrerelease = true)
            if (parsed != null) return@runCatching parsed
        }
        null
    }.getOrNull()

    suspend fun checkLatestGitHubRelease(
        currentVersionName: String = BuildConfig.VERSION_NAME,
        currentBuildNumber: Int = BuildConfig.BUILD_NUMBER
    ): AiResult<AppUpdateInfo?> = withContext(Dispatchers.IO) {
        val headers = mapOf(
            "Accept" to "application/vnd.github+json",
            "Cache-Control" to "no-cache",
            "Pragma" to "no-cache",
            "User-Agent" to "WeightPro-Android/${BuildConfig.VERSION_NAME}"
        )
        runCatching {
            val (code, body) = httpRequest(
                GITHUB_LATEST_RELEASE_API,
                method = "GET",
                headers = headers,
                timeoutMs = 10_000
            )
            if (code == 404) {
                // Fallback for repos where releases weren't marked --latest or are prereleases.
                val (listCode, listBody) = httpRequest(
                    GITHUB_RELEASES_LIST_API,
                    method = "GET",
                    headers = headers,
                    timeoutMs = 10_000
                )
                if (listCode in 200..299) {
                    val hasAnyRelease = runCatching { json.parseToJsonElement(listBody).jsonArray.isNotEmpty() }.getOrDefault(false)
                    if (hasAnyRelease) {
                        val fallbackInfo = parseReleasesListJson(listBody, currentVersionName, currentBuildNumber)
                        return@runCatching AiResult.Success(fallbackInfo, "GitHub")
                    }
                }
                return@runCatching AiResult.Error("No published GitHub release found yet. Confirm GitHub Actions completed the Release job on $GITHUB_REPO.")
            }
            if (code == 403 || code == 429) {
                return@runCatching AiResult.Error("GitHub rate limit reached (HTTP $code). Wait a few minutes and retry.")
            }
            if (code !in 200..299) return@runCatching AiResult.Error("Update check failed (HTTP $code)")
            val info = parseLatestReleaseJson(body, currentVersionName, currentBuildNumber)
            AiResult.Success(info, "GitHub")
        }.getOrElse { e ->
            AiResult.Error(e.message ?: "Could not reach GitHub")
        }
    }
}
