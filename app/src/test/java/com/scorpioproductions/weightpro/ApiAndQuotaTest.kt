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
}
