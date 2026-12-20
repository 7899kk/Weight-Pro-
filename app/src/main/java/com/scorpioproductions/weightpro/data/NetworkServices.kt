package com.scorpioproductions.weightpro.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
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
 *
 * No API keys are hardcoded or shipped in the APK.
 */
object NetworkServices {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val glmHosts = listOf(
        "https://open.bigmodel.cn/api/paas/v4",
        "https://api.z.ai/api/paas/v4"
    )

    private const val SYSTEM_PROMPT =
        "You are WEIGHT PRO AI, an expert health and nutrition assistant specialized in Indian cuisine and lifestyle. " +
            "Consider the user's health conditions, dietary preferences, allergies, BMI, weight goals, and activity level. " +
            "Give practical, concise, actionable advice using Indian food options when relevant."

    private const val VISION_PROMPT =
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

    private fun httpRequest(
        urlStr: String,
        method: String = "GET",
        headers: Map<String, String> = emptyMap(),
        body: String? = null,
        timeoutMs: Int = 25_000
    ): Pair<Int, String> {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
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
            code to text
        } finally {
            conn.disconnect()
        }
    }

    private fun extractErrorMessage(body: String, code: Int): String {
        val parsed = runCatching {
            val obj = json.parseToJsonElement(body).jsonObject
            obj["error"]?.let { err ->
                if (err is JsonObject) err["message"]?.jsonPrimitive?.contentOrNull
                else err.jsonPrimitive.contentOrNull
            } ?: obj["message"]?.jsonPrimitive?.contentOrNull
        }.getOrNull()
        return parsed?.takeIf { it.isNotBlank() } ?: "HTTP $code"
    }

    private fun extractOpenAiText(body: String): String? = runCatching {
        val obj = json.parseToJsonElement(body).jsonObject
        val content = obj["choices"]?.jsonArray?.firstOrNull()?.jsonObject
            ?.get("message")?.jsonObject?.get("content")
        when (content) {
            is JsonPrimitive -> content.contentOrNull
            is JsonArray -> content.joinToString("") {
                it.jsonObject["text"]?.jsonPrimitive?.contentOrNull ?: ""
            }
            else -> null
        }
    }.getOrNull()

    private fun extractGeminiText(body: String): String? = runCatching {
        val obj = json.parseToJsonElement(body).jsonObject
        val parts = obj["candidates"]?.jsonArray?.firstOrNull()?.jsonObject
            ?.get("content")?.jsonObject?.get("parts")?.jsonArray
        parts?.joinToString("") { it.jsonObject["text"]?.jsonPrimitive?.contentOrNull ?: "" }
            ?.takeIf { it.isNotBlank() }
    }.getOrNull()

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

    /** Real barcode lookup via Open Food Facts (no API key required). */
    suspend fun lookupBarcode(barcode: String): AiResult<BarcodeProduct> = withContext(Dispatchers.IO) {
        val code = barcode.replace(Regex("\\s+"), "")
        if (!Regex("^\\d{6,14}$").matches(code)) {
            return@withContext AiResult.Error("Enter the 6 to 14 digit number under the barcode.")
        }
        runCatching {
            val fields = "product_name,product_name_en,product_name_hi,brands,nutriments,serving_quantity,quantity"
            val url = "https://world.openfoodfacts.org/api/v2/product/" +
                URLEncoder.encode(code, "UTF-8") + ".json?fields=$fields"
            val (status, body) = httpRequest(
                urlStr = url,
                headers = mapOf(
                    "Accept" to "application/json",
                    "User-Agent" to "WEIGHT PRO-Android/1.6.0 (health-tracker-app)"
                ),
                timeoutMs = 15_000
            )
            if (status !in 200..299) {
                return@withContext AiResult.Error("Food database returned HTTP $status. Try again shortly.")
            }
            val root = json.parseToJsonElement(body).jsonObject
            val product = root["product"]?.jsonObject
                ?: return@withContext AiResult.Error("This barcode is not in Open Food Facts. Add it as a custom food.")
            val n = product["nutriments"]?.jsonObject ?: JsonObject(emptyMap())
            val kcal = n["energy-kcal_100g"]?.asDoubleSafe()?.takeIf { it > 0 }
                ?: n["energy-kcal"]?.asDoubleSafe()?.takeIf { it > 0 }
                ?: n["energy_100g"]?.asDoubleSafe()?.let { it / 4.184 }
                ?: 0.0
            val name = product["product_name"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                ?: product["product_name_en"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                ?: product["product_name_hi"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                ?: "Unknown Product"
            val serving = product["serving_quantity"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                ?: product["quantity"]?.jsonPrimitive?.contentOrNull
                ?: ""
            AiResult.Success(
                BarcodeProduct(
                    name = name,
                    brand = product["brands"]?.jsonPrimitive?.contentOrNull ?: "",
                    barcode = code,
                    caloriesPer100g = kcal.roundToInt().toDouble(),
                    proteinPer100g = r1(n["proteins_100g"].asDoubleSafe()),
                    carbsPer100g = r1(n["carbohydrates_100g"].asDoubleSafe()),
                    fatPer100g = r1(n["fat_100g"].asDoubleSafe()),
                    fiberPer100g = r1(n["fiber_100g"].asDoubleSafe()),
                    sugarPer100g = r1(n["sugars_100g"].asDoubleSafe()),
                    sodiumPer100g = (n["sodium_100g"].asDoubleSafe() * 1000.0).roundToInt().toDouble(),
                    servingQuantity = serving,
                    source = "Open Food Facts"
                )
            )
        }.getOrElse {
            AiResult.Error("No internet or database unavailable. Check your connection and try again.")
        }
    }

    /** Send chat messages to the user's configured AI providers (GLM -> Groq -> Gemini -> OpenRouter). */
    suspend fun chat(
        keys: ApiKeys,
        history: List<ChatMessage>,
        userContext: String
    ): AiResult<String> = withContext(Dispatchers.IO) {
        if (!keys.hasAnyKey()) {
            return@withContext AiResult.Error(
                message = "No AI key yet. Open Settings → AI Keys (passcode protected) and paste a free key from Groq (gsk_...), Gemini (AIza...), OpenRouter (sk-or-...), or GLM (id.secret).",
                noKeys = true
            )
        }
        val sys = SYSTEM_PROMPT + "\n\nCURRENT USER CONTEXT:\n$userContext"
        val turns = history.takeLast(10)
        val errors = mutableListOf<String>()

        if (keys.glmApiKey.isNotBlank()) {
            val res = callGlm(keys.glmApiKey, sys, turns)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("GLM: ${res.message}")
        }
        if (keys.groqApiKey.isNotBlank()) {
            val res = callGroq(keys.groqApiKey, sys, turns)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("Groq: ${res.message}")
        }
        if (keys.geminiApiKey.isNotBlank()) {
            val res = callGemini(keys.geminiApiKey, sys, turns)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("Gemini: ${res.message}")
        }
        if (keys.openRouterApiKey.isNotBlank()) {
            val res = callOpenRouter(keys.openRouterApiKey, sys, turns)
            if (res is AiResult.Success) return@withContext res
            if (res is AiResult.Error) errors.add("OpenRouter: ${res.message}")
        }
        AiResult.Error("AI providers did not respond (${errors.joinToString("; ")}).")
    }

    /** Analyze a food photo (base64 data URL) using the user's configured vision-capable key. */
    suspend fun analyzeFoodPhoto(
        keys: ApiKeys,
        imageDataUrl: String,
        userHint: String = ""
    ): AiResult<FoodPhotoEstimate> = withContext(Dispatchers.IO) {
        if (!keys.hasAnyKey()) {
            return@withContext AiResult.Error(
                "No AI key configured. Add a Groq, Gemini, or GLM key in Settings → AI Keys to analyze food photos.",
                noKeys = true
            )
        }
        val prompt = buildString {
            append(VISION_PROMPT)
            val cleanHint = userHint.trim()
            if (cleanHint.isNotEmpty()) {
                append("\n\nUSER CONTEXT HINT (prioritize this detail for portions, oil, and dish name): ")
                append(cleanHint)
            }
        }
        val errors = mutableListOf<String>()

        // 1. Gemini Vision (strongest multi-item Indian plate recognition & native JSON mode)
        if (keys.geminiApiKey.isNotBlank()) {
            val base64 = imageDataUrl.substringAfter("base64,", imageDataUrl)
            val res = runCatching {
                val payload = buildJsonObject {
                    put("contents", buildJsonArray {
                        add(buildJsonObject {
                            put("role", "user")
                            put("parts", buildJsonArray {
                                add(buildJsonObject { put("text", prompt) })
                                add(buildJsonObject {
                                    put("inline_data", buildJsonObject {
                                        put("mime_type", "image/jpeg")
                                        put("data", base64)
                                    })
                                })
                            })
                        })
                    })
                    put("generationConfig", buildJsonObject {
                        put("temperature", 0.0)
                        put("maxOutputTokens", 1600)
                        put("responseMimeType", "application/json")
                    })
                }.toString()
                val url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
                val (code, body) = httpRequest(
                    url,
                    method = "POST",
                    headers = mapOf("x-goog-api-key" to keys.geminiApiKey.trim()),
                    body = payload,
                    timeoutMs = 35_000
                )
                if (code !in 200..299) error(extractErrorMessage(body, code))
                parsePhotoEstimate(extractGeminiText(body) ?: error("Empty response"), "Gemini Vision")
            }
            res.getOrNull()?.let { return@withContext AiResult.Success(it, "gemini") }
            errors.add("Gemini: ${res.exceptionOrNull()?.message ?: "failed"}")
        }

        // 2. Groq Vision (Llama 4 Scout)
        if (keys.groqApiKey.isNotBlank()) {
            val res = runCatching {
                val payload = buildJsonObject {
                    put("model", "meta-llama/llama-4-scout-17b-16e-instruct")
                    put("temperature", 0.0)
                    put("max_tokens", 1600)
                    put("response_format", buildJsonObject { put("type", "json_object") })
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
                val (code, body) = httpRequest(
                    "https://api.groq.com/openai/v1/chat/completions",
                    method = "POST",
                    headers = mapOf("Authorization" to "Bearer ${keys.groqApiKey.trim()}"),
                    body = payload,
                    timeoutMs = 35_000
                )
                if (code !in 200..299) error(extractErrorMessage(body, code))
                parsePhotoEstimate(extractOpenAiText(body) ?: error("Empty response"), "Groq Vision")
            }
            res.getOrNull()?.let { return@withContext AiResult.Success(it, "groq") }
            errors.add("Groq: ${res.exceptionOrNull()?.message ?: "failed"}")
        }

        // 3. GLM Vision (glm-4v-flash)
        if (keys.glmApiKey.isNotBlank()) {
            for (host in glmHosts) {
                val res = runCatching {
                    val payload = buildJsonObject {
                        put("model", "glm-4v-flash")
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
                    val (code, body) = httpRequest(
                        "$host/chat/completions",
                        method = "POST",
                        headers = mapOf("Authorization" to "Bearer ${keys.glmApiKey.trim()}"),
                        body = payload,
                        timeoutMs = 35_000
                    )
                    if (code !in 200..299) error(extractErrorMessage(body, code))
                    parsePhotoEstimate(extractOpenAiText(body) ?: error("Empty response"), "GLM Vision")
                }
                res.getOrNull()?.let { return@withContext AiResult.Success(it, "glm") }
                errors.add("GLM: ${res.exceptionOrNull()?.message ?: "failed"}")
            }
        }
        AiResult.Error("Could not analyze this photo (${errors.joinToString("; ")}). Try adding a clearer photo or short hint.")
    }

    /** Test a provider API key from Settings -> AI Keys. */
    suspend fun testKey(provider: String, rawKey: String): AiResult<String> = withContext(Dispatchers.IO) {
        val key = rawKey.trim()
        if (key.isEmpty()) return@withContext AiResult.Error("Paste a key first.")
        when (provider) {
            "groq" -> runCatching {
                val (code, body) = httpRequest(
                    "https://api.groq.com/openai/v1/models",
                    headers = mapOf("Authorization" to "Bearer $key"),
                    timeoutMs = 15_000
                )
                if (code in 200..299) AiResult.Success("Groq key verified!", "groq")
                else AiResult.Error(extractErrorMessage(body, code))
            }.getOrElse { AiResult.Error(it.message ?: "Connection failed") }

            "gemini" -> runCatching {
                val (code, body) = httpRequest(
                    "https://generativelanguage.googleapis.com/v1beta/models",
                    headers = mapOf("x-goog-api-key" to key),
                    timeoutMs = 15_000
                )
                if (code in 200..299) AiResult.Success("Gemini key verified!", "gemini")
                else AiResult.Error(extractErrorMessage(body, code))
            }.getOrElse { AiResult.Error(it.message ?: "Connection failed") }

            "openrouter" -> runCatching {
                val (code, body) = httpRequest(
                    "https://openrouter.ai/api/v1/key",
                    headers = mapOf("Authorization" to "Bearer $key"),
                    timeoutMs = 15_000
                )
                if (code in 200..299) AiResult.Success("OpenRouter key verified!", "openrouter")
                else AiResult.Error(extractErrorMessage(body, code))
            }.getOrElse { AiResult.Error(it.message ?: "Connection failed") }

            "glm" -> {
                var lastErr = "Connection failed"
                for (host in glmHosts) {
                    val res = runCatching {
                        val payload = buildJsonObject {
                            put("model", "glm-4-flash")
                            put("max_tokens", 8)
                            put("temperature", 0)
                            put("messages", buildJsonArray {
                                add(buildJsonObject {
                                    put("role", "user")
                                    put("content", "Reply with exactly: OK")
                                })
                            })
                        }.toString()
                        val (code, body) = httpRequest(
                            "$host/chat/completions",
                            method = "POST",
                            headers = mapOf("Authorization" to "Bearer $key"),
                            body = payload,
                            timeoutMs = 15_000
                        )
                        if (code in 200..299) return@withContext AiResult.Success("GLM key verified!", "glm")
                        lastErr = extractErrorMessage(body, code)
                    }
                    res.exceptionOrNull()?.message?.let { lastErr = it }
                }
                AiResult.Error(lastErr)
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

    private fun parsePhotoEstimate(raw: String, provider: String): FoodPhotoEstimate {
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

    private fun callGroq(key: String, sys: String, turns: List<ChatMessage>): AiResult<String> = runCatching {
        val payload = buildJsonObject {
            put("model", "llama-3.3-70b-versatile")
            put("temperature", 0.7)
            put("max_tokens", 1500)
            put("messages", buildOpenAiMessages(sys, turns))
        }.toString()
        val (code, body) = httpRequest(
            "https://api.groq.com/openai/v1/chat/completions",
            method = "POST",
            headers = mapOf("Authorization" to "Bearer $key"),
            body = payload
        )
        if (code !in 200..299) return AiResult.Error(extractErrorMessage(body, code))
        val text = extractOpenAiText(body) ?: return AiResult.Error("Empty response")
        AiResult.Success(text, "Groq")
    }.getOrElse { AiResult.Error(it.message ?: "Network error") }

    private fun callOpenRouter(key: String, sys: String, turns: List<ChatMessage>): AiResult<String> = runCatching {
        val payload = buildJsonObject {
            put("model", "deepseek/deepseek-v4-flash:free")
            put("temperature", 0.7)
            put("max_tokens", 1500)
            put("messages", buildOpenAiMessages(sys, turns))
        }.toString()
        val (code, body) = httpRequest(
            "https://openrouter.ai/api/v1/chat/completions",
            method = "POST",
            headers = mapOf(
                "Authorization" to "Bearer $key",
                "HTTP-Referer" to "https://weight-pro.app",
                "X-Title" to "WEIGHT PRO"
            ),
            body = payload
        )
        if (code !in 200..299) return AiResult.Error(extractErrorMessage(body, code))
        val text = extractOpenAiText(body) ?: return AiResult.Error("Empty response")
        AiResult.Success(text, "OpenRouter")
    }.getOrElse { AiResult.Error(it.message ?: "Network error") }

    private fun callGemini(key: String, sys: String, turns: List<ChatMessage>): AiResult<String> = runCatching {
        val payload = buildJsonObject {
            put("systemInstruction", buildJsonObject {
                put("parts", buildJsonArray { add(buildJsonObject { put("text", sys) }) })
            })
            put("contents", buildJsonArray {
                turns.forEach { msg ->
                    add(buildJsonObject {
                        put("role", if (msg.role == "assistant") "model" else "user")
                        put("parts", buildJsonArray { add(buildJsonObject { put("text", msg.content) }) })
                    })
                }
            })
            put("generationConfig", buildJsonObject {
                put("temperature", 0.7)
                put("maxOutputTokens", 1500)
            })
        }.toString()
        val url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
        val (code, body) = httpRequest(
            url,
            method = "POST",
            headers = mapOf("x-goog-api-key" to key.trim()),
            body = payload
        )
        if (code !in 200..299) return AiResult.Error(extractErrorMessage(body, code))
        val text = extractGeminiText(body) ?: return AiResult.Error("Empty response")
        AiResult.Success(text, "Gemini")
    }.getOrElse { AiResult.Error(it.message ?: "Network error") }

    private fun callGlm(key: String, sys: String, turns: List<ChatMessage>): AiResult<String> {
        var lastError = "Network error"
        for (host in glmHosts) {
            val res = runCatching {
                val payload = buildJsonObject {
                    put("model", "glm-4-flash")
                    put("temperature", 0.7)
                    put("max_tokens", 1500)
                    put("messages", buildOpenAiMessages(sys, turns))
                }.toString()
                val (code, body) = httpRequest(
                    "$host/chat/completions",
                    method = "POST",
                    headers = mapOf("Authorization" to "Bearer $key"),
                    body = payload
                )
                if (code !in 200..299) {
                    lastError = extractErrorMessage(body, code)
                    if (code == 401 || code == 404) return@runCatching null
                    return AiResult.Error(lastError)
                }
                val text = extractOpenAiText(body) ?: return AiResult.Error("Empty response")
                AiResult.Success(text, "GLM")
            }
            res.getOrNull()?.let { return it }
            res.exceptionOrNull()?.message?.let { lastError = it }
        }
        return AiResult.Error(lastError)
    }

    private fun buildOpenAiMessages(sys: String, turns: List<ChatMessage>): JsonArray = buildJsonArray {
        add(buildJsonObject { put("role", "system"); put("content", sys) })
        turns.forEach { msg ->
            add(buildJsonObject {
                put("role", if (msg.role == "assistant") "assistant" else "user")
                put("content", msg.content)
            })
        }
    }
}
