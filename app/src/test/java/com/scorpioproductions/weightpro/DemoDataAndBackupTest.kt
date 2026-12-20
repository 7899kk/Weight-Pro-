package com.scorpioproductions.weightpro

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.AppRepository
import com.scorpioproductions.weightpro.data.DemoDataGenerator
import com.scorpioproductions.weightpro.data.HealthConnectManager
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36]) // Pinned to 36 for Robolectric 4.16.1 compatibility
class DemoDataAndBackupTest {

    @Test
    fun `app name matches Weight Pro`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        assertEquals("Weight Pro", context.getString(R.string.app_name))
    }

    @Test
    fun `demo data generator builds consistent 14-day dataset with synced gym calories`() {
        val today = DateUtils.todayStr()
        val bundle = DemoDataGenerator.create(today)
        val snap = bundle.snapshot
        val gym = bundle.gym

        assertTrue(snap.isDemoData)
        assertTrue(snap.onboardingComplete)
        assertEquals(14, snap.weightLogs.size)
        assertEquals(14, snap.sleepLogs.size)
        assertTrue(snap.foodLogs.isNotEmpty())
        assertTrue(gym.sets.isNotEmpty())
        assertTrue(snap.todaySteps > 0)

        // Verify today's gym WorkoutLog matches the sum of today's StrengthSet calories & duration
        val todaySets = gym.sets.filter { it.date == today }
        assertTrue("Demo should include today's gym sets", todaySets.isNotEmpty())
        val todayGymWorkout = snap.workoutLogs.firstOrNull { it.id == "gym-$today" }
        assertTrue("Demo should sync today's gym sets into workoutLogs", todayGymWorkout != null)
        assertEquals(todaySets.sumOf { it.calories }, todayGymWorkout!!.caloriesBurned)
        assertEquals(todaySets.sumOf { it.minutes }, todayGymWorkout.durationMinutes)

        // Verify step + workout burn energy balance works cleanly
        val eaten = snap.foodLogs.filter { it.date == today }.sumOf { it.calories }.toInt()
        val stepBurn = HealthCalculations.stepsToCalories(snap.todaySteps, snap.bodyStats!!.currentWeight)
        val totalWorkoutBurn = snap.workoutLogs.filter { it.date == today }.sumOf { it.caloriesBurned }
        assertTrue(totalWorkoutBurn > 0 && stepBurn > 0 && eaten > 0)
    }

    @Test
    fun `backup JSON round-trip preserves gym data and excludes API keys`() = runTest {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val repo = AppRepository(context)
        val secretKey = "gsk_super_secret_test_key_never_backup"
        repo.saveApiKeys(ApiKeys(groqApiKey = secretKey))

        val demo = DemoDataGenerator.create()
        val exported = repo.encodeBackup(demo.snapshot, demo.gym)
        assertFalse("API key must NEVER appear in exported JSON", exported.contains(secretKey))

        val decoded = repo.decodeAndValidateBackup(exported).getOrThrow()
        assertEquals(demo.snapshot.foodLogs.size, decoded.foodLogs.size)
        assertEquals(demo.gym.sets.size, decoded.gym?.sets?.size)
        assertEquals(demo.snapshot.workoutLogs.size, decoded.workoutLogs.size)

        // Verify saveSnapshot + loadSnapshot works cleanly
        assertTrue(repo.saveSnapshot(demo.snapshot))
        assertTrue(repo.saveGymData(demo.gym))
        assertEquals(demo.snapshot.weightLogs.size, repo.loadSnapshot().weightLogs.size)
        assertEquals(demo.gym.sets.size, repo.loadGymData().sets.size)

        repo.clearAll()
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
