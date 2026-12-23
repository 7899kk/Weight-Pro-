package com.scorpioproductions.weightpro

import android.app.Application
import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.data.AppRepository
import com.scorpioproductions.weightpro.data.BodyStats
import com.scorpioproductions.weightpro.data.FoodLogEntry
import com.scorpioproductions.weightpro.data.GymStoreData
import com.scorpioproductions.weightpro.data.HydrationLog
import com.scorpioproductions.weightpro.data.SleepLog
import com.scorpioproductions.weightpro.data.StrengthSet
import com.scorpioproductions.weightpro.data.WeightLog
import com.scorpioproductions.weightpro.data.WorkoutLog
import com.scorpioproductions.weightpro.domain.CoachActionParser
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AuditRegressionTest {

    @Test
    fun foodDatabase_has387UniqueValidEntriesWithNoDuplicateNames() = runBlocking {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val repo = AppRepository(context)
        val foods = repo.loadFoodDatabase()
        assertEquals(387, foods.size)

        val ids = foods.map { it.id }
        assertEquals("Duplicate IDs found", ids.size, ids.distinct().size)

        val normalizedNames = foods.map { it.name.trim().lowercase() }
        assertEquals("Duplicate normalized names found", normalizedNames.size, normalizedNames.distinct().size)

        assertTrue(foods.any { it.id == "d9" && it.name == "Buttermilk (plain)" })
        assertTrue(foods.any { it.id == "dr18" && it.name == "Buttermilk (chaas / drink)" && it.isPer100ml })
        assertTrue(foods.any { it.id == "pk30" && it.name == "Mixed Fruit Jam (brand)" })
        assertFalse(foods.any { it.name.contains("Nissan", ignoreCase = true) })

        foods.forEach { item ->
            assertTrue("Name blank for ${item.id}", item.name.isNotBlank())
            assertTrue("Category blank for ${item.id}", item.category.isNotBlank())
            assertTrue("Invalid calories for ${item.id}", item.caloriesPer100g.isFinite() && item.caloriesPer100g >= 0.0)
            assertTrue("Invalid protein for ${item.id}", item.proteinPer100g.isFinite() && item.proteinPer100g >= 0.0)
            assertTrue("Invalid carbs for ${item.id}", item.carbsPer100g.isFinite() && item.carbsPer100g >= 0.0)
            assertTrue("Invalid fat for ${item.id}", item.fatPer100g.isFinite() && item.fatPer100g >= 0.0)
        }
    }

    @Test
    fun coachActionParser_reconcilesInconsistentAtwaterCaloriesAndDetectsBodyweight() {
        val raw = """
            Logged your chapati and push-ups.
            <WP_LOGS>
            [
              {"type":"food","meal":"Dinner","name":"Chapati","calories":900,"protein":3,"carbs":15,"fat":0.5,"quantity":1,"unit":"piece"},
              {"type":"food","meal":"Lunch","name":"Dal Tadka","calories":260,"protein":12,"carbs":30,"fat":10,"quantity":1,"unit":"bowl"},
              {"type":"gym_set","exercise":"Push-ups","reps":20,"sets":3},
              {"type":"gym_set","exercise":"Plank","reps":1,"sets":2},
              {"type":"gym_set","exercise":"Bench Press","weight":60,"reps":8,"sets":3}
            ]
            </WP_LOGS>
        """.trimIndent()
        val parsed = CoachActionParser.parse(raw)
        assertEquals(5, parsed.actions.size)

        val chapati = parsed.actions[0] as CoachActionParser.CoachAction.LogFood
        // 3*4 + 15*4 + 0.5*9 = 76.5 -> rounded 77 kcal (reconciled from bogus 900)
        assertEquals(77.0, chapati.calories, 0.01)

        val dal = parsed.actions[1] as CoachActionParser.CoachAction.LogFood
        // macroCal = 258, rawCal = 260 (<1% diff) -> keep 260
        assertEquals(260.0, dal.calories, 0.01)

        val pushups = parsed.actions[2] as CoachActionParser.CoachAction.LogGymSet
        assertTrue(pushups.bodyweight)
        assertEquals(0.0, pushups.weight, 0.01)

        val plank = parsed.actions[3] as CoachActionParser.CoachAction.LogGymSet
        assertTrue(plank.bodyweight)

        val bench = parsed.actions[4] as CoachActionParser.CoachAction.LogGymSet
        assertFalse(bench.bodyweight)
        assertEquals(60.0, bench.weight, 0.01)
    }

    @Test
    fun repository_recoversFromCorruptPrimaryUsingBakAndProtectsBakOnClear() = runBlocking {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val repo = AppRepository(context)
        repo.clearAll()

        val today = DateUtils.todayStr()
        val v1 = AppDataSnapshot(
            todaySteps = 4500,
            weightLogs = listOf(WeightLog("w1", today, 75.0))
        )
        val v2 = v1.copy(todaySteps = 8200)
        assertTrue(repo.saveSnapshot(v1))
        assertTrue(repo.saveSnapshot(v2))

        val dataFile = File(context.filesDir, "weight_pro_data.json")
        val dataBak = File(context.filesDir, "weight_pro_data.bak")
        assertTrue(dataBak.exists())

        // Corrupt primary snapshot -> should transparently recover from v1 backup.
        dataFile.writeText("{corrupted-json", Charsets.UTF_8)
        val recovered = repo.loadSnapshot()
        assertEquals(4500, recovered.todaySteps)
        assertEquals(1, recovered.weightLogs.size)

        // Repeat for gym data store.
        val g1 = GymStoreData(
            sets = listOf(
                StrengthSet("s1", today, "Squat", "Legs", "working", 80.0, 8, minutes = 4, calories = 30, timestamp = DateUtils.nowIso())
            )
        )
        val g2 = g1.copy(restSeconds = 120)
        assertTrue(repo.saveGymData(g1))
        assertTrue(repo.saveGymData(g2))
        val gymFile = File(context.filesDir, "wp_gym_v1.json")
        val gymBak = File(context.filesDir, "wp_gym_v1.bak")
        assertTrue(gymBak.exists())
        gymFile.writeText("{bad", Charsets.UTF_8)
        val recoveredGym = repo.loadGymData()
        assertEquals(1, recoveredGym.sets.size)
        assertEquals(90, recoveredGym.restSeconds)

        // Legacy plaintext key migration & round-trip.
        val prefs = context.getSharedPreferences("wp_secure_keys_local", Context.MODE_PRIVATE)
        prefs.edit().putString("groq", "gsk_legacy_plain_test_12345").commit()
        val loadedKeys = repo.loadApiKeys()
        assertEquals("gsk_legacy_plain_test_12345", loadedKeys.groqApiKey)

        // clearAll removes primary, .bak files, and stored keys.
        repo.clearAll()
        assertFalse(dataFile.exists())
        assertFalse(dataBak.exists())
        assertFalse(gymFile.exists())
        assertFalse(gymBak.exists())
        assertEquals("", repo.loadApiKeys().groqApiKey)
    }

    @Test
    fun importBackupJson_deduplicatesFiltersInvalidAndHandlesOlderVersion() = runBlocking {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val repo = AppRepository(app)
        repo.clearAll()
        val vm = MainViewModel(app)
        var tries = 0
        while (!vm.state.value.initialized && tries < 60) {
            Shadows.shadowOf(Looper.getMainLooper()).idle()
            delay(40)
            tries++
        }

        val olderSnapshot = AppDataSnapshot(
            version = "1.5.0",
            bodyStats = BodyStats(height = 176.0, currentWeight = 80.0, targetWeight = 72.0),
            weightLogs = listOf(
                WeightLog("w2", "2026-12-10", 74.5),
                WeightLog("w1", "2026-12-01", 76.0),
                WeightLog("w1", "2026-12-01", 76.0), // duplicate ID
                WeightLog("w_bad", "2026-12-05", 999.0) // out-of-range
            ),
            foodLogs = listOf(
                FoodLogEntry("f1", "2026-12-10", "Lunch", "id1", "Dal", 1.0, "bowl", 220.0, 10.0, 28.0, 7.0, timestamp = "t1"),
                FoodLogEntry("f1", "2026-12-10", "Lunch", "id1", "Dal", 1.0, "bowl", 220.0, 10.0, 28.0, 7.0, timestamp = "t1"), // duplicate
                FoodLogEntry("f_neg", "2026-12-10", "Lunch", "id2", "Bad", 1.0, "g", -50.0, 0.0, 0.0, 0.0, timestamp = "t2") // negative cal
            ),
            hydrationLogs = listOf(
                HydrationLog("h1", "2026-12-10", 500, "t1"),
                HydrationLog("h_bad", "2026-12-10", -100, "t2")
            ),
            sleepLogs = listOf(
                SleepLog("sl1", "2026-12-10", 7.5),
                SleepLog("sl_bad", "2026-12-10", 30.0)
            ),
            workoutLogs = listOf(
                WorkoutLog("wk1", "2026-12-10", "Run", 30, 250),
                WorkoutLog("wk_bad", "2026-12-10", "Walk", 0, -20)
            ),
            favoriteFoods = listOf("Chapati", "chapati", "Dal Tadka"),
            todaySteps = -500,
            gym = GymStoreData(
                sets = listOf(
                    StrengthSet("s1", "2026-12-10", "Bench Press", "Chest", "", 60.0, 10, calories = 25, timestamp = "t1"),
                    StrengthSet("s1", "2026-12-10", "Bench Press", "Chest", "working", 60.0, 10, calories = 25, timestamp = "t1"),
                    StrengthSet("s_bad", "2026-12-10", "Squat", "Legs", "working", -10.0, 0, calories = -5, timestamp = "t2")
                )
            )
        )

        val raw = repo.encodeBackup(olderSnapshot, olderSnapshot.gym!!).replace(
            "\"version\": \"${BuildConfig.VERSION_NAME}\"",
            "\"version\": \"1.5.0\""
        )
        val err = vm.importBackupJson(raw)
        assertNull("Expected valid older backup import", err)
        Shadows.shadowOf(Looper.getMainLooper()).idle()

        val state = vm.state.value
        assertEquals(2, state.data.weightLogs.size)
        assertEquals("2026-12-01", state.data.weightLogs.first().date)
        assertEquals("2026-12-10", state.data.weightLogs.last().date)
        assertEquals(74.5, state.data.bodyStats?.currentWeight ?: 0.0, 0.01)
        assertEquals(1, state.data.foodLogs.size)
        assertEquals(1, state.data.hydrationLogs.size)
        assertEquals(1, state.data.sleepLogs.size)
        assertEquals(1, state.data.workoutLogs.size)
        assertEquals(2, state.data.favoriteFoods.size)
        assertEquals(0, state.data.todaySteps)
        assertEquals(1, state.gym.sets.size)
        assertEquals("working", state.gym.sets.first().setType)

        repo.clearAll()
    }

    @Test
    fun combineDailyBurnAndCount_keepsUnsyncedStrengthBurnAlongsideCardio() {
        // Cardio logged (220 kcal) + unsynced gym sets (150 kcal) -> 370 kcal total & 2 workouts
        val (burn1, count1) = HealthCalculations.combineDailyBurnAndCount(
            workoutEntries = listOf("Run" to 220),
            gymSetCalories = listOf(50, 60, 40)
        )
        assertEquals(370, burn1)
        assertEquals(2, count1)

        // Strength workout ALREADY synced (160 kcal) + cardio (220 kcal) + raw sets (150 kcal) -> no double-counting
        val (burn2, count2) = HealthCalculations.combineDailyBurnAndCount(
            workoutEntries = listOf("Run" to 220, "Strength Training" to 160),
            gymSetCalories = listOf(50, 60, 40)
        )
        assertEquals(380, burn2)
        assertEquals(2, count2)
    }
}
