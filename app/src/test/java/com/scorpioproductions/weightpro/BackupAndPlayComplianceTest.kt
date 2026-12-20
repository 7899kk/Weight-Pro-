package com.scorpioproductions.weightpro

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.data.AppRepository
import com.scorpioproductions.weightpro.data.BodyStats
import com.scorpioproductions.weightpro.data.FoodLogEntry
import com.scorpioproductions.weightpro.data.GymStoreData
import com.scorpioproductions.weightpro.data.HealthConnectManager
import com.scorpioproductions.weightpro.data.StrengthSet
import com.scorpioproductions.weightpro.data.WeightLog
import com.scorpioproductions.weightpro.data.WorkoutLog
import com.scorpioproductions.weightpro.domain.DateUtils
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36]) // Pinned to 36 for Robolectric 4.16.1 compatibility
class BackupAndPlayComplianceTest {

    @Test
    fun `app name meets Play Store metadata policy`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val name = context.getString(R.string.app_name)
        assertEquals("Weight Pro", name)
        assertTrue("App title must be <= 30 chars", name.length <= 30)
        assertFalse("App title must not be ALL CAPS", name == name.uppercase())
    }

    @Test
    fun `backup JSON round-trip preserves gym data and excludes API keys`() = runTest {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val repo = AppRepository(context)
        val today = DateUtils.todayStr()
        val secretKey = "gsk_test_key_excluded_from_backup"
        repo.saveApiKeys(ApiKeys(groqApiKey = secretKey))

        val snapshot = AppDataSnapshot(
            onboardingComplete = true,
            bodyStats = BodyStats(height = 175.0, currentWeight = 76.0, targetWeight = 72.0),
            weightLogs = listOf(WeightLog(id = "w1", date = today, weight = 76.0)),
            foodLogs = listOf(
                FoodLogEntry(
                    id = "f1",
                    date = today,
                    meal = "Breakfast",
                    foodId = "custom",
                    foodName = "Oats",
                    quantity = 60.0,
                    unit = "g",
                    calories = 230.0,
                    protein = 8.0,
                    carbs = 40.0,
                    fat = 4.0,
                    timestamp = DateUtils.nowIso()
                )
            ),
            workoutLogs = listOf(
                WorkoutLog(
                    id = "gym-$today",
                    date = today,
                    type = "Strength Training",
                    durationMinutes = 40,
                    caloriesBurned = 240
                )
            )
        )
        val gym = GymStoreData(
            sets = listOf(
                StrengthSet(
                    id = "s1",
                    date = today,
                    exercise = "Bench Press",
                    muscle = "Chest",
                    weight = 60.0,
                    reps = 8,
                    minutes = 4,
                    calories = 24,
                    timestamp = DateUtils.nowIso()
                )
            )
        )

        val exported = repo.encodeBackup(snapshot, gym)
        assertFalse("API key must NEVER appear in exported JSON", exported.contains(secretKey))

        val decoded = repo.decodeAndValidateBackup(exported).getOrThrow()
        assertEquals(BuildConfig.VERSION_NAME, decoded.version)
        assertEquals(1, decoded.foodLogs.size)
        assertEquals(1, decoded.gym?.sets?.size)
        assertEquals(1, decoded.workoutLogs.size)

        assertTrue(repo.saveSnapshot(snapshot))
        assertTrue(repo.saveGymData(gym))
        assertEquals(1, repo.loadSnapshot().weightLogs.size)
        assertEquals(1, repo.loadGymData().sets.size)

        repo.clearAll()
    }

    @Test
    fun `stored photo reader rejects paths outside photos directory`() = runTest {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val repo = AppRepository(context)
        val outsideFile = File(context.filesDir, "weight_pro_data.json")
        outsideFile.writeText("{}")
        assertNull(repo.decodeStoredPhoto(outsideFile.absolutePath))
        repo.deletePhotoFile(outsideFile.absolutePath)
        assertTrue("File outside photosDir must not be deleted", outsideFile.exists())
        outsideFile.delete()
    }

    @Test
    fun `health connect permission set declares read and write fitness records`() {
        val items = HealthConnectManager.permissionItems()
        val allPerms = HealthConnectManager.allPermissions()
        assertTrue("Expected Health Connect permissions to be non-empty on SDK 36", items.isNotEmpty())
        assertEquals(items.size, allPerms.size)
        assertTrue(items.any { it.label.contains("Steps") })
        assertTrue(items.any { it.label.contains("Workouts") })
        assertTrue(items.any { it.label.contains("Sleep") })
        assertTrue(items.any { it.label.contains("Water") })
    }
}
