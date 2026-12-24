package com.scorpioproductions.weightpro

import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.data.BodyStats
import com.scorpioproductions.weightpro.data.DailyGoals
import com.scorpioproductions.weightpro.data.FirebaseAiTipsService
import com.scorpioproductions.weightpro.data.FoodLogEntry
import com.scorpioproductions.weightpro.data.GymStoreData
import com.scorpioproductions.weightpro.data.HealthConditions
import com.scorpioproductions.weightpro.data.HydrationLog
import com.scorpioproductions.weightpro.data.Lifestyle
import com.scorpioproductions.weightpro.data.SleepLog
import com.scorpioproductions.weightpro.data.StrengthSet
import com.scorpioproductions.weightpro.data.TipCategory
import com.scorpioproductions.weightpro.data.TipFocus
import com.scorpioproductions.weightpro.data.TipPriority
import com.scorpioproductions.weightpro.data.User
import com.scorpioproductions.weightpro.data.VitalsLog
import com.scorpioproductions.weightpro.data.WeightLog
import com.scorpioproductions.weightpro.data.WorkoutLog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class PersonalizedTipsTest {

    @Test
    fun buildUserLogsContext_includesRealMetricsAndTrend() {
        val today = "2026-12-24"
        val snapshot = AppDataSnapshot(
            user = User(id = "u1", email = "test@example.com", name = "Asha", age = 29, gender = "Female", createdAt = today),
            bodyStats = BodyStats(height = 165.0, currentWeight = 69.2, targetWeight = 62.0),
            healthConditions = HealthConditions(pcos = true, none = false),
            lifestyle = Lifestyle(activityLevel = "Moderate", goal = "Lose Weight", dietaryPreference = "Veg"),
            dailyGoals = DailyGoals(calorieGoal = 1750, stepGoal = 9000, waterGoalMl = 2500, sleepGoalHours = 8.0),
            weightLogs = listOf(
                WeightLog(id = "w1", date = "2026-12-18", weight = 70.0),
                WeightLog(id = "w2", date = today, weight = 69.2)
            ),
            foodLogs = listOf(
                FoodLogEntry(
                    id = "f1", date = today, meal = "Breakfast", foodId = "p1", foodName = "Paneer Bhurji",
                    quantity = 150.0, unit = "g", calories = 320.0, protein = 22.0, carbs = 8.0, fat = 22.0,
                    timestamp = "${today}T08:00:00"
                )
            ),
            hydrationLogs = listOf(
                HydrationLog(id = "h1", date = today, amountMl = 1200, timestamp = "${today}T10:00:00")
            ),
            sleepLogs = listOf(
                SleepLog(id = "s1", date = today, totalHours = 6.5, quality = 74)
            ),
            workoutLogs = listOf(
                WorkoutLog(id = "wo1", date = today, type = "Strength Training", durationMinutes = 45, caloriesBurned = 260)
            ),
            vitalsLogs = listOf(
                VitalsLog(
                    id = "v1", date = today, heartRateResting = 66, bpSystolic = 118, bpDiastolic = 76,
                    timestamp = "${today}T07:30:00"
                )
            ),
            todaySteps = 5400
        )
        val gym = GymStoreData(
            sets = listOf(
                StrengthSet(
                    id = "gs1", date = today, exercise = "Squat", muscle = "Legs",
                    reps = 10, weight = 50.0, calories = 35,
                    timestamp = "${today}T17:00:00"
                )
            )
        )

        val ctx = FirebaseAiTipsService.buildUserLogsContext(snapshot, gym, TipFocus.WEIGHT, today)
        assertTrue(ctx.contains("REQUESTED FOCUS: Weight"))
        assertTrue(ctx.contains("69.2 kg"))
        assertTrue(ctx.contains("62.0 kg"))
        assertTrue(ctx.contains("-0.80 kg"))
        assertTrue(ctx.contains("Paneer Bhurji (320 kcal)"))
        assertTrue(ctx.contains("320 / 1750 kcal"))
        assertTrue(ctx.contains("PCOS"))
        assertTrue(ctx.contains("Veg"))
        assertTrue(ctx.contains("5400 / 9000"))
        assertTrue(ctx.contains("1200 ml / 2500 ml"))
        assertTrue(ctx.contains("6.5 h (score 74/100)"))
        assertTrue(ctx.contains("Legs"))
        assertTrue(ctx.contains("Resting HR 66 bpm"))
    }

    @Test
    fun buildUserLogsContext_handlesEmptyLogsWithoutInventingData() {
        val ctx = FirebaseAiTipsService.buildUserLogsContext(
            data = AppDataSnapshot(),
            gym = GymStoreData(),
            focus = TipFocus.BALANCED,
            today = "2026-12-24"
        )
        assertTrue(ctx.contains("Total weigh-ins logged: 0"))
        assertTrue(ctx.contains("Insufficient data"))
        assertTrue(ctx.contains("None logged today"))
        assertTrue(ctx.contains("Not logged today"))
        assertTrue(ctx.contains("None logged"))
    }

    @Test
    fun parseTipsResponse_parsesValidJsonAndSanitizesRoutes() {
        val json = """
            {
              "headline": "Steady fat-loss pace with room for more protein",
              "summary": "You dropped 0.8 kg over the past week and logged 320 kcal so far today.",
              "tips": [
                {
                  "title": "Boost lunch protein",
                  "body": "Add 100g tofu or dal tadka to push past 22g protein today.",
                  "category": "nutrition",
                  "priority": "high",
                  "metricHighlight": "22g protein today",
                  "actionLabel": "Log meal",
                  "actionRoute": "food_log"
                },
                {
                  "title": "Walk after dinner",
                  "body": "Close the gap from 5,400 toward your 9,000-step target.",
                  "category": "workout",
                  "priority": "medium",
                  "metricHighlight": "5,400 / 9,000 steps",
                  "actionLabel": "Open Activity",
                  "actionRoute": "invalid_hallucinated_route"
                },
                {
                  "title": "Keep hydrating",
                  "body": "Sip 1.3L more across the afternoon to reach 2.5L.",
                  "category": "hydration",
                  "priority": "low"
                }
              ],
              "disclaimer": "General wellness tips only."
            }
        """.trimIndent()

        val result = FirebaseAiTipsService.parseTipsResponse(
            rawJson = json,
            focus = TipFocus.NUTRITION,
            modelUsed = "gemini-4-hydrogen",
            generatedAtLabel = "Dec 24, 9:00 AM"
        ).getOrThrow()

        assertEquals("Steady fat-loss pace with room for more protein", result.headline)
        assertEquals(3, result.tips.size)
        assertEquals(TipFocus.NUTRITION, result.focus)
        assertEquals("gemini-4-hydrogen", result.modelUsed)

        val first = result.tips[0]
        assertEquals(TipCategory.NUTRITION, first.category)
        assertEquals(TipPriority.HIGH, first.priority)
        assertEquals("food_log", first.actionRoute)
        assertEquals("Log meal", first.actionLabel)

        // Invalid route from model must be stripped for safe navigation
        val second = result.tips[1]
        assertEquals("", second.actionRoute)
        assertEquals("", second.actionLabel)

        // Optional fields default cleanly
        val third = result.tips[2]
        assertEquals(TipCategory.HYDRATION, third.category)
        assertEquals(TipPriority.LOW, third.priority)
        assertEquals("", third.metricHighlight)
    }

    @Test
    fun parseTipsResponse_rejectsBlankHeadlineEmptyTipsAndFences() {
        assertTrue(
            FirebaseAiTipsService.parseTipsResponse(
                rawJson = """{"headline":" ","summary":"ok","tips":[{"title":"T","body":"B","category":"weight","priority":"low"}]}""",
                focus = TipFocus.BALANCED,
                modelUsed = "gemini-4-hydrogen",
                generatedAtLabel = "now"
            ).isFailure
        )
        assertTrue(
            FirebaseAiTipsService.parseTipsResponse(
                rawJson = """{"headline":"Good","summary":"ok","tips":[]}""",
                focus = TipFocus.BALANCED,
                modelUsed = "gemini-4-hydrogen",
                generatedAtLabel = "now"
            ).isFailure
        )
        // Must reject markdown fences directly without regex stripping
        assertTrue(
            FirebaseAiTipsService.parseTipsResponse(
                rawJson = "```json\n{\"headline\":\"Good\",\"summary\":\"ok\",\"tips\":[{\"title\":\"T\",\"body\":\"B\",\"category\":\"weight\",\"priority\":\"low\"}]}\n```",
                focus = TipFocus.BALANCED,
                modelUsed = "gemini-4-hydrogen",
                generatedAtLabel = "now"
            ).isFailure
        )
    }
}
