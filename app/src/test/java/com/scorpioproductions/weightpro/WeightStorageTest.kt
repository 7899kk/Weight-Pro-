package com.scorpioproductions.weightpro

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36]) // Pinned to 36 for Robolectric 4.16.1 compatibility
class WeightStorageTest {

    private val testDispatcher = UnconfinedTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private fun awaitVmReady(vm: MainViewModel) {
        val deadline = System.currentTimeMillis() + 5_000L
        while (!vm.state.value.initialized && System.currentTimeMillis() < deadline) {
            testDispatcher.scheduler.runCurrent()
            Thread.sleep(20)
        }
        assertTrue("ViewModel should initialize", vm.state.value.initialized)
    }

    @Test
    fun `add, backdate, edit, delete, unit preference, and reload stay consistent`() = runTest {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val vm = MainViewModel(app)
        awaitVmReady(vm)
        vm.clearAllData()
        Thread.sleep(100)

        val today = DateUtils.todayStr()
        val threeDaysAgo = DateUtils.addDays(today, -3)

        // Invalid weights must be ignored
        vm.addWeightLog(-5.0, date = today)
        vm.addWeightLog(Double.NaN, date = today)
        vm.addWeightLog(900.0, date = today)
        assertTrue(vm.state.value.data.weightLogs.isEmpty())

        // Log today's weight (75.0 kg)
        vm.addWeightLog(75.0, bodyFat = 18.2, notes = "Morning", date = today)
        assertEquals(75.0, vm.state.value.data.bodyStats?.currentWeight ?: 0.0, 0.01)

        // Backdated entry must NOT overwrite newer currentWeight
        vm.addWeightLog(76.8, bodyFat = 19.0, notes = "Earlier weigh-in", date = threeDaysAgo)
        assertEquals(2, vm.state.value.data.weightLogs.size)
        assertEquals(75.0, vm.state.value.data.bodyStats?.currentWeight ?: 0.0, 0.01)

        // Edit today's entry in place
        val todayEntry = vm.state.value.data.weightLogs.first { it.date == today }
        vm.updateWeightLog(todayEntry.id, weightKg = 74.6, bodyFat = 18.0, notes = "Updated", date = today)
        assertEquals(74.6, vm.state.value.data.bodyStats?.currentWeight ?: 0.0, 0.01)
        assertEquals("Updated", vm.state.value.data.weightLogs.first { it.id == todayEntry.id }.notes)

        // Switch unit preference to lbs and verify persistence
        vm.setWeightUnit("lbs")
        assertEquals("lbs", vm.state.value.data.bodyStats?.weightUnit)

        // Delete today's entry -> currentWeight must fall back to remaining latest (76.8 kg)
        vm.removeWeightLog(todayEntry.id)
        assertEquals(1, vm.state.value.data.weightLogs.size)
        assertEquals(76.8, vm.state.value.data.bodyStats?.currentWeight ?: 0.0, 0.01)

        // Backup export & restore preserves weight entries and unit preference
        val backup = vm.exportBackupJson()
        assertTrue(backup.contains("76.8"))
        assertTrue(backup.contains("lbs"))
        vm.clearAllData()
        Thread.sleep(100)
        assertFalse(vm.state.value.data.weightLogs.isNotEmpty())
        assertNull(vm.importBackupJson(backup))
        assertEquals(1, vm.state.value.data.weightLogs.size)
        assertEquals("lbs", vm.state.value.data.bodyStats?.weightUnit)

        // Update height for live BMI calculation (reject out-of-range values)
        vm.updateHeightCm(180.4)
        assertEquals(180.4, vm.state.value.data.bodyStats?.height ?: 0.0, 0.01)
        vm.updateHeightCm(10.0)
        vm.updateHeightCm(400.0)
        assertEquals(180.4, vm.state.value.data.bodyStats?.height ?: 0.0, 0.01)

        // Update goal weight & target date (reject invalid weight and date)
        vm.updateWeightGoal(70.2, "2027-03-01")
        assertEquals(70.2, vm.state.value.data.bodyStats?.targetWeight ?: 0.0, 0.01)
        assertEquals("2027-03-01", vm.state.value.data.bodyStats?.targetDate)
        vm.updateWeightGoal(0.5, "2027-03-01")
        vm.updateWeightGoal(600.0, "2027-03-01")
        vm.updateWeightGoal(68.0, "not-a-date")
        assertEquals(70.2, vm.state.value.data.bodyStats?.targetWeight ?: 0.0, 0.01)
        assertEquals("2027-03-01", vm.state.value.data.bodyStats?.targetDate)

        // Progress calculation across weight loss, gain, and reached states
        assertEquals(0.5f, com.scorpioproductions.weightpro.domain.HealthCalculations.calculateWeightProgress(75.0, 80.0, 70.0), 0.01f)
        assertEquals(1.0f, com.scorpioproductions.weightpro.domain.HealthCalculations.calculateWeightProgress(69.0, 80.0, 70.0), 0.01f)
        assertEquals(0.5f, com.scorpioproductions.weightpro.domain.HealthCalculations.calculateWeightProgress(65.0, 60.0, 70.0), 0.01f)
        assertEquals(0.0f, com.scorpioproductions.weightpro.domain.HealthCalculations.calculateWeightProgress(82.0, 80.0, 70.0), 0.01f)

        // Allow clearing optional target date
        vm.updateWeightGoal(72.0, "")
        assertEquals(72.0, vm.state.value.data.bodyStats?.targetWeight ?: 0.0, 0.01)
        assertEquals("", vm.state.value.data.bodyStats?.targetDate)

        vm.clearAllData()
        Thread.sleep(100)
    }
}
