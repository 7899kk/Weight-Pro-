package com.scorpioproductions.weightpro

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.data.AppRepository
import com.scorpioproductions.weightpro.data.BodyStats
import com.scorpioproductions.weightpro.data.DailyGoals
import com.scorpioproductions.weightpro.data.FoodLogEntry
import com.scorpioproductions.weightpro.data.GymStoreData
import com.scorpioproductions.weightpro.data.HealthConditions
import com.scorpioproductions.weightpro.data.HydrationLog
import com.scorpioproductions.weightpro.data.Lifestyle
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.data.SleepLog
import com.scorpioproductions.weightpro.data.StrengthSet
import com.scorpioproductions.weightpro.data.VitalsLog
import com.scorpioproductions.weightpro.data.WeightLog
import com.scorpioproductions.weightpro.data.WorkoutLog
import com.scorpioproductions.weightpro.domain.CoachActionParser
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.FoodPortions
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows
import org.robolectric.annotation.Config
import android.os.Looper
import kotlin.math.abs

/**
 * Thorough 30-day end-to-end test suite exercising every core Weight Pro feature
 * using realistic one-month dummy data strictly inside src/test/ (never in production APK).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class FullApp30DayFlowTest {

    private lateinit var app: Application
    private lateinit var repo: AppRepository
    private lateinit var vm: MainViewModel

    @Before
    fun setUp() = runBlocking {
        app = ApplicationProvider.getApplicationContext()
        repo = AppRepository(app)
        repo.clearAll()
        vm = MainViewModel(app)
        // Wait for async initialization of food DB and snapshot on Robolectric's main looper
        var tries = 0
        while ((!vm.state.value.initialized || vm.state.value.foodDatabase.isEmpty()) && tries < 60) {
            Shadows.shadowOf(Looper.getMainLooper()).idle()
            delay(50)
            tries++
        }
        Shadows.shadowOf(Looper.getMainLooper()).idle()
    }

    private fun build30DayDummySnapshot(today: String): Pair<AppDataSnapshot, GymStoreData> {
        val dates = DateUtils.lastNDays(30, today)
        val foodLogs = mutableListOf<FoodLogEntry>()
        val workoutLogs = mutableListOf<WorkoutLog>()
        val gymSets = mutableListOf<StrengthSet>()
        val waterLogs = mutableListOf<HydrationLog>()
        val sleepLogs = mutableListOf<SleepLog>()
        val weightLogs = mutableListOf<WeightLog>()
        val vitalsLogs = mutableListOf<VitalsLog>()

        dates.forEachIndexed { idx, d ->
            // 4 meals per day -> 120 meals over 30 days
            foodLogs += FoodLogEntry("f_b_$idx", d, "Breakfast", "food_egg", "Boiled Eggs & Oats", 2.0, "pieces", 340.0, 22.0, 38.0, 11.0, timestamp = "${d}T08:00:00Z")
            foodLogs += FoodLogEntry("f_l_$idx", d, "Lunch", "food_chapati", "Chapati & Dal Tadka", 2.0, "pieces", 520.0, 19.0, 74.0, 15.0, timestamp = "${d}T13:15:00Z")
            foodLogs += FoodLogEntry("f_s_$idx", d, "Snacks", "food_sprouts", "Roasted Chana & Tea", 1.0, "serving", 220.0, 10.0, 30.0, 6.0, timestamp = "${d}T17:00:00Z")
            foodLogs += FoodLogEntry("f_d_$idx", d, "Dinner", "food_paneer", "Paneer Bhurji & 2 Roti", 1.0, "plate", 610.0, 34.0, 48.0, 31.0, timestamp = "${d}T20:30:00Z")

            // Alternate gym Push/Pull/Legs + cardio days -> 30 workouts over 30 days
            val bodyWeight = 78.0 - (idx * 0.1)
            if (idx % 2 == 0) {
                val exName = when (idx % 6) {
                    0 -> "Barbell Bench Press"
                    2 -> "Barbell Row"
                    else -> "Barbell Squat"
                }
                val muscle = when (idx % 6) {
                    0 -> "Chest"
                    2 -> "Back"
                    else -> "Legs"
                }
                val daySets = (0 until 3).map { s ->
                    val mins = HealthCalculations.estimateStrengthSetMinutes("working", 10, 8.0)
                    val cals = HealthCalculations.calculateStrengthSetCalories(bodyWeight, muscle, "working", 10, 8.0, mins)
                    StrengthSet(
                        id = "gs_${idx}_$s",
                        date = d,
                        exercise = exName,
                        muscle = muscle,
                        setType = "working",
                        weight = 60.0 + (idx / 6) * 2.5,
                        reps = 10,
                        rpe = 8.0,
                        minutes = mins,
                        calories = cals,
                        timestamp = "${d}T18:0${s}:00Z"
                    )
                }
                gymSets += daySets
                workoutLogs += WorkoutLog(
                    id = "gym-$d",
                    date = d,
                    type = "Strength Training",
                    durationMinutes = daySets.sumOf { it.minutes },
                    caloriesBurned = daySets.sumOf { it.calories },
                    notes = "Gym: 3 working · 3 total sets — $exName (MET est.)"
                )
            } else {
                val cardioCal = HealthCalculations.calculateCaloriesFromMET(8.3, bodyWeight, 30)
                workoutLogs += WorkoutLog("cardio_$idx", d, "Run", 30, cardioCal, notes = "Morning jog")
            }

            // Daily water (2800 ml), sleep (7.5 h), weight trend (78.0 -> 75.1), vitals
            waterLogs += HydrationLog("w_${idx}_1", d, 1000, "09:00")
            waterLogs += HydrationLog("w_${idx}_2", d, 1000, "14:00")
            waterLogs += HydrationLog("w_${idx}_3", d, 800, "19:30")
            sleepLogs += SleepLog(
                id = "sl_$idx",
                date = d,
                totalHours = 7.5,
                deepHours = 1.6,
                remHours = 1.7,
                lightHours = 3.9,
                awakeHours = 0.3,
                quality = HealthCalculations.calculateSleepQuality(7.5, 1.6, 1.7, 0.3),
                bedtime = "23:00",
                wakeTime = "06:30"
            )
            weightLogs += WeightLog("wt_$idx", d, ((78.0 - idx * 0.1) * 10.0).toInt() / 10.0, 21.0 - idx * 0.05)
            vitalsLogs += VitalsLog("v_$idx", d, "${d}T07:15:00Z", heartRateResting = 64 - (idx / 10), spo2 = 98, bpSystolic = 118, bpDiastolic = 76)
        }

        val gym = GymStoreData(sets = gymSets)
        val snapshot = AppDataSnapshot(
            onboardingComplete = true,
            bodyStats = BodyStats(height = 175.0, currentWeight = weightLogs.last().weight, targetWeight = 72.0, targetDate = DateUtils.addDays(today, 60)),
            lifestyle = Lifestyle(activityLevel = "Moderate", goal = "Weight Loss", dietaryPreference = "Vegetarian"),
            healthConditions = HealthConditions(),
            dailyGoals = DailyGoals(calorieGoal = 1900, stepGoal = 8000, waterGoalMl = 2500, sleepGoalHours = 8.0),
            foodLogs = foodLogs,
            workoutLogs = workoutLogs,
            hydrationLogs = waterLogs,
            sleepLogs = sleepLogs,
            weightLogs = weightLogs,
            vitalsLogs = vitalsLogs,
            todaySteps = 8400,
            gym = gym
        )
        return snapshot to gym
    }

    @Test
    fun full30DayUserJourney_allFeaturesInterlinkedAndCleanReset() {
        val today = DateUtils.todayStr()

        // 1. Auth & Onboarding flow
        assertNull(vm.signup("Karthik Test", "karthik@test.local", "StrongPass#1", "IronMan"))
        assertTrue(vm.state.value.isAuthenticated)
        vm.logout()
        assertFalse(vm.state.value.isAuthenticated)
        assertNotNull(vm.login("karthik@test.local", "WrongPass", "IronMan"))
        assertNotNull(vm.login("karthik@test.local", "StrongPass#1", "WrongHero"))
        assertNull(vm.login("karthik@test.local", "StrongPass#1", "IronMan"))
        assertTrue(vm.state.value.isAuthenticated)
        assertNull(vm.resetPasswordWithSecurityQuestion("karthik@test.local", "IronMan", "NewPass#2"))
        assertNull(vm.login("karthik@test.local", "NewPass#2", "IronMan"))
        vm.completeOnboarding(25, "Male", 175.0, 78.0, 72.0, DateUtils.addDays(today, 60), "Moderate", "Weight Loss", "Vegetarian", HealthConditions())
        assertTrue(vm.state.value.onboardingComplete)

        // 2. Verify real Indian food database loaded from assets
        val foodDb = vm.state.value.foodDatabase
        assertTrue("Expected bundled food_database.json to contain foods", foodDb.size >= 50)
        val chapati = foodDb.firstOrNull { it.name.contains("chapati", ignoreCase = true) || it.name.contains("roti", ignoreCase = true) }
        assertNotNull("Expected Chapati/Roti in bundled food DB", chapati)
        val chapatiNut = FoodPortions.calculateNutrition(chapati!!, 2.0, "pieces")
        assertTrue("2 chapatis must have realistic calories (> 100 kcal)", chapatiNut.calories > 100.0)

        // 3. Import full 30-day dummy dataset
        val (dummy30, dummyGym) = build30DayDummySnapshot(today)
        val backupJson = repo.encodeBackup(dummy30, dummyGym)
        assertNull(vm.importBackupJson(backupJson))

        val loaded = vm.state.value.data
        assertEquals(120, loaded.foodLogs.size)
        assertEquals(30, loaded.workoutLogs.size)
        assertEquals(90, loaded.hydrationLogs.size)
        assertEquals(30, loaded.sleepLogs.size)
        assertEquals(30, loaded.weightLogs.size)
        assertEquals(30, loaded.vitalsLogs.size)
        assertEquals(45, vm.state.value.gym.sets.size) // 15 gym days × 3 sets

        // 4. Verify 30-day streak & achievements computed accurately
        assertEquals(30, loaded.streaks.currentStreak)
        assertEquals(30, loaded.streaks.longestStreak)
        assertEquals(30, loaded.streaks.totalActiveDays)
        val earnedIds = loaded.achievements.filter { it.earnedAt != null }.map { it.id }.toSet()
        listOf(
            "first_meal", "meals_10", "meals_50", "meals_100",
            "first_workout", "workouts_10", "workouts_30",
            "water_goal", "sleep_logged", "quality_sleep",
            "first_weight", "weight_10", "first_vitals",
            "streak_3", "streak_7"
        ).forEach { id ->
            assertTrue("Expected achievement '$id' unlocked after 30 days", id in earnedIds)
        }

        // 5. Verify AI Coach auto-logging ("Today I ate 2 chapatis, please log it there")
        val coachReply = """
            Got it! I've logged 2 whole wheat chapatis (208 kcal) to your Lunch today. Great fiber choice!
            <WP_LOGS>[{"type":"food","meal":"Lunch","name":"Chapati (Whole Wheat)","calories":208,"protein":6.2,"carbs":38.0,"fat":3.4,"quantity":2,"unit":"pieces"},{"type":"water","amountMl":300},{"type":"steps","steps":1200,"mode":"add"},{"type":"gym_set","exercise":"Dumbbell Curl","muscle":"Biceps","setType":"working","weight":12.5,"reps":12,"sets":2,"bodyweight":false}]</WP_LOGS>
        """.trimIndent()
        val parsedCoach = CoachActionParser.parse(coachReply)
        assertFalse("Visible reply must strip <WP_LOGS>", parsedCoach.visibleText.contains("WP_LOGS"))
        assertEquals(4, parsedCoach.actions.size)

        val mealsBefore = vm.state.value.data.foodLogs.size
        val waterBefore = vm.state.value.data.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl }
        val stepsBefore = vm.state.value.data.todaySteps
        val setsBefore = vm.state.value.gym.sets.size

        val summaryChips = vm.applyCoachActions(parsedCoach.actions)
        assertEquals(4, summaryChips.size)
        assertEquals(mealsBefore + 1, vm.state.value.data.foodLogs.size)
        assertTrue(vm.state.value.data.foodLogs.last().foodName.contains("Chapati"))
        assertEquals(waterBefore + 300, vm.state.value.data.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl })
        assertEquals(stepsBefore + 1200, vm.state.value.data.todaySteps)
        assertEquals(setsBefore + 2, vm.state.value.gym.sets.size)
        // Auto-synced gym workout should reflect the new bicep sets too
        val todayGymWorkout = vm.state.value.data.workoutLogs.firstOrNull { it.id == "gym-$today" }
        assertNotNull("Today's auto-synced gym workout should exist", todayGymWorkout)
        assertTrue(todayGymWorkout!!.notes?.contains("Dumbbell Curl") == true)

        // 6. Verify Image-to-Calorie JSON parsing (multi-item Indian plate + non-food)
        val photoJson = """
            {
              "detectedNonFood": false,
              "foodName": "Chapati Dal Paneer Plate",
              "isIndianFood": true,
              "cookingMethod": "tadka",
              "estimatedOilTbsp": 1.0,
              "estimatedServingSize": "1 plate (390 g)",
              "estimatedServingGrams": 390,
              "items": [
                {"name": "Chapati", "estimatedGrams": 80, "portionDescription": "2 pieces", "calories": 210, "protein": 6.0, "carbs": 38.0, "fat": 3.5},
                {"name": "Dal Tadka", "estimatedGrams": 190, "portionDescription": "1 katori", "calories": 220, "protein": 11.0, "carbs": 26.0, "fat": 8.0},
                {"name": "Paneer Bhurji", "estimatedGrams": 120, "portionDescription": "1 small bowl", "calories": 290, "protein": 18.0, "carbs": 6.0, "fat": 21.0}
              ],
              "confidence": "high",
              "healthNotes": "Balanced high-protein meal."
            }
        """.trimIndent()
        val estimate = NetworkServices.parsePhotoEstimate(photoJson, "Gemini AI")
        assertFalse(estimate.detectedNonFood)
        assertEquals(3, estimate.items.size)
        assertEquals(390.0, estimate.estimatedServingGrams, 0.1)
        assertTrue("Reconciled total should be realistic (~700-740 kcal)", estimate.totalCalories in 650.0..780.0)
        // Log photo items and confirm FoodLog grows by 3
        val countBeforePhoto = vm.state.value.data.foodLogs.size
        val photoEntries = estimate.items.mapIndexed { idx, it ->
            FoodLogEntry("ph_$idx", today, "Dinner", "photo_$idx", it.name, it.estimatedGrams, "g", it.calories, it.protein, it.carbs, it.fat, timestamp = "${today}T20:45:00Z")
        }
        vm.logMultipleFoodItems(photoEntries)
        assertEquals(countBeforePhoto + 3, vm.state.value.data.foodLogs.size)

        val nonFoodEst = NetworkServices.parsePhotoEstimate("""{"detectedNonFood":true,"confidenceReason":"This is a laptop."}""", "Gemini AI")
        assertTrue(nonFoodEst.detectedNonFood)

        // 7. Verify weight change updates today's gym set calories
        val oldTodayGymCal = vm.state.value.gym.sets.filter { it.date == today }.sumOf { it.calories }
        vm.addWeightLog(95.0, date = today, notes = "Recalc test")
        val newTodayGymCal = vm.state.value.gym.sets.filter { it.date == today }.sumOf { it.calories }
        assertTrue("Heavier body weight should increase estimated gym burn ($oldTodayGymCal -> $newTodayGymCal)", newTodayGymCal > oldTodayGymCal)

        // 8. Verify daily Energy Balance stays mathematically consistent
        val eatenToday = vm.state.value.data.foodLogs.filter { it.date == today }.sumOf { it.calories }.toInt()
        val gymBurnToday = vm.state.value.data.workoutLogs.filter { it.date == today && HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
        val cardioBurnToday = vm.state.value.data.workoutLogs.filter { it.date == today && !HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
        val stepBurnToday = HealthCalculations.stepsToCalories(vm.state.value.data.todaySteps, vm.state.value.bodyWeightKg)
        val bal = HealthCalculations.calculateDailyEnergyBalance(eatenToday, 1900, gymBurnToday, cardioBurnToday, stepBurnToday)
        assertEquals(eatenToday, bal.eatenKcal)
        assertEquals(gymBurnToday + cardioBurnToday + stepBurnToday, bal.totalActiveBurnKcal)
        assertTrue(abs(bal.netKcal - (eatenToday - bal.totalActiveBurnKcal)) <= 1)

        // 9. Verify pasted AI API keys sanitize cleanly, persist, and NEVER appear in backups
        val pastedKeys = ApiKeys(
            geminiApiKey = "  GEMINI_API_KEY=\"AIzaSyDummyKey12345\"\n ",
            groqApiKey = "Bearer gsk_DummyGroqKey67890\t",
            glmApiKey = " 'glmId.glmSecret'\u200B ",
            openRouterApiKey = "bearer: \"sk-or-v1-DummyRouterKey\""
        )
        vm.saveApiKeys(pastedKeys, silent = true)
        val reloadedKeys = repo.loadApiKeys()
        assertEquals("AIzaSyDummyKey12345", reloadedKeys.geminiApiKey)
        assertEquals("gsk_DummyGroqKey67890", reloadedKeys.groqApiKey)
        assertEquals("glmId.glmSecret", reloadedKeys.glmApiKey)
        assertEquals("sk-or-v1-DummyRouterKey", reloadedKeys.openRouterApiKey)
        assertTrue(NetworkServices.isInvalidGeminiKeyError(400, "API key not valid. Please pass a valid API key."))
        assertFalse(NetworkServices.isInvalidGeminiKeyError(400, "Invalid JSON payload received."))

        val exportedAfterKeys = vm.exportBackupJson()
        assertFalse("Backup MUST exclude Gemini key", exportedAfterKeys.contains("AIzaSyDummyKey12345"))
        assertFalse("Backup MUST exclude Groq key", exportedAfterKeys.contains("gsk_DummyGroqKey67890"))
        assertFalse("Backup MUST exclude GLM key", exportedAfterKeys.contains("glmSecret"))
        assertFalse("Backup MUST exclude OpenRouter key", exportedAfterKeys.contains("sk-or-v1-DummyRouterKey"))

        // 10. Verify deleting today's logs updates streak dynamically (30 -> 29)
        val todayOnly = vm.state.value.data.copy(
            foodLogs = vm.state.value.data.foodLogs.filterNot { it.date == today },
            workoutLogs = vm.state.value.data.workoutLogs.filterNot { it.date == today },
            hydrationLogs = vm.state.value.data.hydrationLogs.filterNot { it.date == today },
            sleepLogs = vm.state.value.data.sleepLogs.filterNot { it.date == today }
        )
        val streakAfterDeleteToday = vm.computeStreaksFromSnapshot(todayOnly, today)
        assertEquals(29, streakAfterDeleteToday.currentStreak)
        assertEquals(29, streakAfterDeleteToday.longestStreak)
        assertEquals(29, streakAfterDeleteToday.totalActiveDays)

        // 11. Remove ALL dummy data and verify app returns to spotless publish-ready state
        vm.clearAllData()
        assertTrue(vm.state.value.data.foodLogs.isEmpty())
        assertTrue(vm.state.value.data.workoutLogs.isEmpty())
        assertTrue(vm.state.value.data.hydrationLogs.isEmpty())
        assertTrue(vm.state.value.data.sleepLogs.isEmpty())
        assertTrue(vm.state.value.data.weightLogs.isEmpty())
        assertTrue(vm.state.value.data.vitalsLogs.isEmpty())
        assertTrue(vm.state.value.gym.sets.isEmpty())
        assertFalse(vm.state.value.apiKeys.hasAnyKey())
        assertFalse(repo.loadApiKeys().hasAnyKey())
        assertEquals(0, vm.state.value.data.streaks.currentStreak)
    }
}
