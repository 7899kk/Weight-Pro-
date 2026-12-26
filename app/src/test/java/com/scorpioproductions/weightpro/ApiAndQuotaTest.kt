package com.scorpioproductions.weightpro

import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.domain.HealthCalculations
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiAndQuotaTest {

    @Test
    fun `sanitizeApiKey strips quotes whitespace newlines zero-width chars and Bearer prefix`() {
        assertEquals(
            "AIzaSyTestKey123",
            NetworkServices.sanitizeApiKey("  \u200B\"Bearer AIzaSyTestKey123\r\n\"\t ")
        )
        assertEquals(
            "gsk_live_abc",
            NetworkServices.sanitizeApiKey("'bearer gsk_live_abc'")
        )
        assertEquals(
            "",
            NetworkServices.sanitizeApiKey("  \uFEFF\n  ")
        )
    }

    @Test
    fun `estimateImageQuota handles empty keys free-tier estimates and live header overrides`() {
        val empty = NetworkServices.estimateImageQuota(ApiKeys(), emptyMap())
        assertTrue(empty.providers.isEmpty())
        assertEquals(0, empty.totalEstimatedLimit)
        assertEquals(0, empty.totalRemainingToday)
        assertFalse(empty.hasServerExactCount)

        val keys = ApiKeys(
            geminiApiKey = "  \"Bearer AIza123\" ",
            groqApiKey = "gsk_456"
        )
        val estimated = NetworkServices.estimateImageQuota(
            keys = keys,
            usedByProvider = mapOf("gemini" to 5, "groq" to 12)
        )
        assertEquals(2, estimated.providers.size)
        assertEquals(17, estimated.totalUsedToday)
        assertEquals(1020, estimated.totalEstimatedLimit)
        assertEquals(1003, estimated.totalRemainingToday)
        assertFalse(estimated.hasServerExactCount)

        val withLiveHeader = NetworkServices.estimateImageQuota(
            keys = keys,
            usedByProvider = mapOf("gemini" to 5, "groq" to 12),
            serverRemaining = mapOf("groq" to 900)
        )
        assertTrue(withLiveHeader.hasServerExactCount)
        assertEquals(15, withLiveHeader.providers.first { it.provider == "gemini" }.remainingToday)
        assertEquals(900, withLiveHeader.providers.first { it.provider == "groq" }.remainingToday)
        assertEquals(915, withLiveHeader.totalRemainingToday)

        val clamped = NetworkServices.estimateImageQuota(
            keys = ApiKeys(geminiApiKey = "AIza123"),
            usedByProvider = mapOf("gemini" to 999)
        )
        assertEquals(0, clamped.totalRemainingToday)
    }

    @Test
    fun `strength set calories increase with harder RIR-implied RPE`() {
        val easyRpe = (10 - 5).coerceIn(1, 10).toDouble() // RIR 5 -> RPE 5
        val hardRpe = (10 - 0).coerceIn(1, 10).toDouble() // RIR 0 -> RPE 10
        val easyCal = HealthCalculations.calculateStrengthSetCalories(75.0, "Legs", "working", 10, easyRpe)
        val hardCal = HealthCalculations.calculateStrengthSetCalories(75.0, "Legs", "working", 10, hardRpe)
        assertTrue("Expected harder RIR/RPE set ($hardCal) to burn more than easy set ($easyCal)", hardCal > easyCal)
    }

    @Test
    fun `sanitizeApiKey handles uppercase BEARER and ApiKeys hasAnyKey rejects garbage-only keys`() {
        assertEquals("AIzaXYZ", NetworkServices.sanitizeApiKey("  \"BEARER AIzaXYZ\" "))
        assertFalse(ApiKeys(geminiApiKey = "  \"Bearer \" \n\u200B ").hasAnyKey())
        assertTrue(ApiKeys(groqApiKey = "gsk_ok").hasAnyKey())
    }

    @Test
    fun `extractDataUrlMimeAndBase64 detects png webp and jpeg data urls`() {
        assertEquals("image/png" to "iVBORw0KGgo=", NetworkServices.extractDataUrlMimeAndBase64("data:image/png;base64,iVBORw0KGgo="))
        assertEquals("image/webp" to "UklGRg==", NetworkServices.extractDataUrlMimeAndBase64("data:image/webp;base64,UklGRg=="))
        assertEquals("image/jpeg" to "/9j/4AAQ", NetworkServices.extractDataUrlMimeAndBase64("/9j/4AAQ"))
    }

    @Test
    fun `extractGeminiText skips Gemini 2_5 thought parts`() {
        val body = """
            {
              "candidates": [{
                "content": {
                  "parts": [
                    { "thought": true, "text": "internal reasoning..." },
                    { "text": "{\"foodName\":\"Idli\"}" }
                  ]
                }
              }]
            }
        """.trimIndent()
        assertEquals("{\"foodName\":\"Idli\"}", NetworkServices.extractGeminiText(body))
    }

    @Test
    fun `buildOpenAiMessages drops leading assistant errors and merges same-role turns`() {
        val msgs = listOf(
            com.scorpioproductions.weightpro.data.ChatMessage("1", "assistant", "Welcome!", ""),
            com.scorpioproductions.weightpro.data.ChatMessage("2", "user", "Hi", ""),
            com.scorpioproductions.weightpro.data.ChatMessage("3", "assistant", "Error", "", isError = true),
            com.scorpioproductions.weightpro.data.ChatMessage("4", "user", "Suggest dinner", ""),
            com.scorpioproductions.weightpro.data.ChatMessage("5", "assistant", "Dal & roti", "")
        )
        val arr = NetworkServices.buildOpenAiMessages("sys", msgs)
        assertEquals(3, arr.size) // system + merged user + assistant
        assertEquals("system", arr[0].toString().let { if (it.contains("\"role\":\"system\"")) "system" else "other" })
        assertTrue(arr[1].toString().contains("Hi\\n\\nSuggest dinner"))
        assertTrue(arr[2].toString().contains("Dal & roti"))
    }

    @Test
    fun `calculateWeeklyBurnFrequency maps 7 days and clamps negatives`() {
        val dates = listOf("2026-12-15", "2026-12-16", "2026-12-17")
        val pts = HealthCalculations.calculateWeeklyBurnFrequency(
            dates = dates,
            workoutCaloriesByDate = mapOf("2026-12-15" to 320, "2026-12-16" to -50),
            workoutCountByDate = mapOf("2026-12-15" to 2, "2026-12-17" to 1),
            today = "2026-12-17"
        )
        assertEquals(3, pts.size)
        assertEquals(320, pts[0].caloriesBurned)
        assertEquals(2, pts[0].workoutCount)
        assertEquals(0, pts[1].caloriesBurned)
        assertEquals(0, pts[1].workoutCount)
        assertTrue(pts[2].isToday)
        assertFalse(pts[0].isToday)
        assertEquals(1, pts[2].workoutCount)
    }

    @Test
    fun `free group credit plan grants 6 photo scans per member and 36 group budget`() {
        assertEquals(6, NetworkServices.GROUP_MEMBER_COUNT)
        assertEquals(6, NetworkServices.DAILY_IMAGE_CREDITS_PER_MEMBER)
        assertEquals(36, NetworkServices.DAILY_GROUP_IMAGE_BUDGET)

        val keys = ApiKeys(geminiApiKey = "AIza123")
        val fresh = NetworkServices.estimateImageQuota(keys, emptyMap())
        assertEquals(6, fresh.memberDailyLimit)
        assertEquals(0, fresh.memberUsedToday)
        assertEquals(6, fresh.memberRemainingToday)
        assertEquals(36, fresh.groupDailyBudget)

        val partial = NetworkServices.estimateImageQuota(keys, mapOf("gemini" to 4, "groq" to 1))
        assertEquals(5, partial.memberUsedToday)
        assertEquals(1, partial.memberRemainingToday)

        val exhausted = NetworkServices.estimateImageQuota(keys, mapOf("gemini" to 6))
        assertEquals(6, exhausted.memberUsedToday)
        assertEquals(0, exhausted.memberRemainingToday)

        val clamped = NetworkServices.estimateImageQuota(keys, mapOf("gemini" to 15))
        assertEquals(0, clamped.memberRemainingToday)

        val builtInOnly = NetworkServices.estimateImageQuota(
            keys = ApiKeys(),
            usedByProvider = mapOf("firebase-ai" to 4)
        )
        assertTrue(builtInOnly.providers.isEmpty())
        assertEquals(4, builtInOnly.memberUsedToday)
        assertEquals(2, builtInOnly.memberRemainingToday)
    }

    @Test
    fun `formatNetworkError produces readable messages for timeout and DNS failures`() {
        assertTrue(
            NetworkServices.formatNetworkError(java.net.SocketTimeoutException("Read timed out"))
                .contains("timed out", ignoreCase = true)
        )
        assertTrue(
            NetworkServices.formatNetworkError(java.net.UnknownHostException("generativelanguage.googleapis.com"))
                .contains("internet", ignoreCase = true)
        )
        assertEquals("Custom error", NetworkServices.formatNetworkError(RuntimeException("Custom error")))
    }

    @Test
    fun `selectBestDisplayMode picks highest native resolution and fastest refresh rate`() {
        assertEquals(null, selectBestDisplayMode(emptyList()))
        val modes = listOf(
            DisplayModeSpec(modeId = 1, physicalWidth = 1080, physicalHeight = 2400, refreshRate = 120f),
            DisplayModeSpec(modeId = 2, physicalWidth = 4320, physicalHeight = 7680, refreshRate = 60f),
            DisplayModeSpec(modeId = 3, physicalWidth = 4320, physicalHeight = 7680, refreshRate = 120f),
            DisplayModeSpec(modeId = 4, physicalWidth = 2160, physicalHeight = 3840, refreshRate = 144f)
        )
        assertEquals(3, selectBestDisplayMode(modes))
    }

    @Test
    fun `configured Gemini and Groq models are active and use valid thinking levels`() {
        val deprecatedGemini = setOf("gemini-1.5-flash", "gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-2.5-flash")
        assertTrue(NetworkServices.geminiChatModels.isNotEmpty())
        assertEquals("gemini-3.5-flash-lite", NetworkServices.geminiChatModels.first())
        assertTrue(NetworkServices.geminiChatModels.none { it in deprecatedGemini })

        assertTrue(NetworkServices.groqVisionModels.isNotEmpty())
        assertFalse(NetworkServices.groqVisionModels.contains("meta-llama/llama-4-scout-17b-16e-instruct"))

        assertEquals("LOW", NetworkServices.geminiThinkingLevelFor("gemini-4-hydrogen"))
        assertEquals("LOW", NetworkServices.geminiThinkingLevelFor("gemini-3.8-flash"))
        assertEquals("LOW", NetworkServices.geminiThinkingLevelFor("gemini-3.6-flash"))
        assertEquals("MINIMAL", NetworkServices.geminiThinkingLevelFor("gemini-3.5-flash-lite"))
        assertEquals("gemini-3.5-flash-lite", NetworkServices.geminiVisionModels.first())
        assertTrue(NetworkServices.geminiVisionModels.none { it in deprecatedGemini })
    }

    @Test
    fun `parsePhotoEstimate parses fenced multi-item Indian thali and reconciles Atwater math`() {
        val raw = """
            ```json
            {
              "detectedNonFood": false,
              "foodName": "North Indian Thali",
              "isIndianFood": true,
              "cookingMethod": "tadka",
              "estimatedOilTbsp": 1.0,
              "estimatedServingSize": "1 plate (340 g)",
              "estimatedServingGrams": 340,
              "items": [
                {"name": "Chapati", "estimatedGrams": 80, "portionDescription": "2 rotis", "calories": 240, "protein": 7.0, "carbs": 45.0, "fat": 3.0},
                {"name": "Dal Tadka", "estimatedGrams": 200, "portionDescription": "1 katori", "calories": 999, "protein": 12.0, "carbs": 30.0, "fat": 7.0}
              ],
              "confidence": "medium",
              "confidenceReason": "Home-style tadka oil estimated"
            }
            ```
        """.trimIndent()
        val est = NetworkServices.parsePhotoEstimate(raw, "Gemini Vision (gemini-4-hydrogen)")
        assertFalse(est.detectedNonFood)
        assertTrue(est.isIndianFood)
        assertTrue("Wildly mismatched 999 kcal item should reconcile to Atwater", est.macroAdjusted)
        assertEquals(2, est.items.size)
        // Dal Tadka: 12*4 + 30*4 + 7*9 = 48 + 120 + 63 = 231 kcal
        assertEquals(231.0, est.items[1].calories, 1.0)
        assertEquals(280.0, est.estimatedServingGrams, 0.1)
        assertTrue(est.totalCalories in 460.0..480.0)
    }

    @Test
    fun `parsePhotoEstimate detects non-food and rejects zero-calorie payloads`() {
        val nonFood = NetworkServices.parsePhotoEstimate(
            """{"detectedNonFood":true,"confidenceReason":"This shows a laptop keyboard."}""",
            "Gemini"
        )
        assertTrue(nonFood.detectedNonFood)
        assertEquals("low", nonFood.confidence)

        val threw = runCatching {
            NetworkServices.parsePhotoEstimate(
                """{"detectedNonFood":false,"foodName":"Water","totalCalories":0,"items":[]}""",
                "Gemini"
            )
        }.isFailure
        assertTrue("Zero-calorie non-empty food response should fail cleanly", threw)
    }

    @Test
    fun `buildBarcodeCandidates normalizes spaces hyphens and UPC-A EAN-13 leading zero`() {
        assertEquals(
            listOf("012345678905", "0012345678905"),
            NetworkServices.buildBarcodeCandidates("012345-678 905")
        )
        assertEquals(
            listOf("0012345678905", "012345678905"),
            NetworkServices.buildBarcodeCandidates("0012345678905")
        )
        assertEquals(
            listOf("8901233024136"),
            NetworkServices.buildBarcodeCandidates("8901233024136")
        )
        assertTrue(NetworkServices.buildBarcodeCandidates("12345").isEmpty())
        assertTrue(NetworkServices.buildBarcodeCandidates("abc123456").isEmpty())
    }

    @Test
    fun `parseOpenFoodFactsProduct handles status 0 serving scaling kJ conversion and Atwater fallback`() {
        val notFound = NetworkServices.parseOpenFoodFactsProduct("""{"status":0,"status_verbose":"product not found"}""", "8901233024136")
        assertEquals(null, notFound)

        val perServingOnly = """
            {
              "status": 1,
              "product": {
                "product_name": "Dairy Milk Chocolate",
                "brands": "Cadbury",
                "serving_quantity": 25,
                "nutriments": {
                  "energy-kcal_serving": 133,
                  "proteins_serving": 2.0,
                  "carbohydrates_serving": 15.0,
                  "fat_serving": 7.5
                }
              }
            }
        """.trimIndent()
        val scaled = NetworkServices.parseOpenFoodFactsProduct(perServingOnly, "8901233024136")
        requireNotNull(scaled)
        assertEquals("Dairy Milk Chocolate", scaled.name)
        assertEquals("25 g", scaled.servingQuantity)
        assertEquals(532.0, scaled.caloriesPer100g, 1.0)
        assertEquals(8.0, scaled.proteinPer100g, 0.1)
        assertEquals(60.0, scaled.carbsPer100g, 0.1)
        assertEquals(30.0, scaled.fatPer100g, 0.1)

        val kjOnly = """
            {
              "status": 1,
              "product": {
                "product_name_en": "Dark Chocolate",
                "serving_size": "40 g",
                "nutriments": {
                  "energy-kj_100g": 2092,
                  "proteins_100g": 6.0,
                  "carbohydrates_100g": 45.0,
                  "fat_100g": 32.0
                }
              }
            }
        """.trimIndent()
        val kjParsed = NetworkServices.parseOpenFoodFactsProduct(kjOnly, "123456789012")
        requireNotNull(kjParsed)
        assertEquals("40 g", kjParsed.servingQuantity)
        assertEquals(500.0, kjParsed.caloriesPer100g, 1.0)

        val atwaterOnly = """
            {
              "status": 1,
              "product": {
                "product_name": "Cocoa Bar",
                "nutriments": {
                  "proteins_100g": 10.0,
                  "carbohydrates_100g": 50.0,
                  "fat_100g": 30.0
                }
              }
            }
        """.trimIndent()
        val atwaterParsed = NetworkServices.parseOpenFoodFactsProduct(atwaterOnly, "123456789012")
        requireNotNull(atwaterParsed)
        assertEquals(510.0, atwaterParsed.caloriesPer100g, 0.1)
    }
}
