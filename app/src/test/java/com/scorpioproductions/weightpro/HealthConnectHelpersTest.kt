package com.scorpioproductions.weightpro

import com.scorpioproductions.weightpro.data.HealthConnectManager
import com.scorpioproductions.weightpro.domain.DateUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class HealthConnectHelpersTest {

    @Test
    fun parseHourMinute_supportsStandardShortSecondsAndIsoFormats() {
        assertEquals(7 to 30, HealthConnectManager.parseHourMinute("07:30", 12, 0))
        assertEquals(9 to 5, HealthConnectManager.parseHourMinute("9:05", 12, 0))
        assertEquals(18 to 45, HealthConnectManager.parseHourMinute("18:45:12", 12, 0))
        assertEquals(14 to 22, HealthConnectManager.parseHourMinute("2026-12-22T14:22:10.000Z", 12, 0))
        assertEquals(7 to 0, HealthConnectManager.parseHourMinute("not-a-time", 7, 0))
        assertEquals(7 to 0, HealthConnectManager.parseHourMinute("25:99", 7, 0))
        assertEquals(12 to 0, HealthConnectManager.parseHourMinute(null, 12, 0))
    }

    @Test
    fun computeWorkoutWindowsMs_clampsEndToPastAndAvoidsOverlapWithMixedDurations() {
        val dayStart = 1_700_000_000_000L
        // User logs workouts at 10:00 AM — well before the default 17:00 slot
        val nowMorning = dayStart + 10L * 3_600_000L
        val windows = HealthConnectManager.computeWorkoutWindowsMs(
            dayStartMs = dayStart,
            durationsMinutes = listOf(45, 30, 20),
            nowMs = nowMorning
        )
        assertEquals(3, windows.size)
        windows.forEachIndexed { idx, (s, e) ->
            assertTrue("Workout $idx start must be >= dayStart and < end", s >= dayStart && s < e)
            assertTrue("Workout $idx must end at or before now", e <= nowMorning)
            if (idx > 0) {
                val prevEnd = windows[idx - 1].second
                assertTrue("Workout $idx must start after workout ${idx - 1} ends", s >= prevEnd)
            }
        }
    }

    @Test
    fun computeWorkoutWindowsMs_staggersPastDayWorkoutsWithMixedDurations() {
        val dayStart = 1_700_000_000_000L
        val nextDayNow = dayStart + 36L * 3_600_000L
        val windows = HealthConnectManager.computeWorkoutWindowsMs(
            dayStartMs = dayStart,
            durationsMinutes = listOf(60, 45),
            nowMs = nextDayNow
        )
        assertEquals(2, windows.size)
        val (s0, e0) = windows[0]
        val (s1, e1) = windows[1]
        assertEquals(dayStart + 17L * 3_600_000L, s0)
        assertEquals(dayStart + 18L * 3_600_000L, e0)
        assertTrue("Second past-day workout must start after first ends", s1 > e0 && e1 > s1)
    }

    @Test
    fun dateUtilsNowTime_usesAsciiHHmm() {
        val nowTime = DateUtils.nowTime()
        assertTrue("Expected ASCII HH:mm but got '$nowTime'", Regex("^\\d{2}:\\d{2}$").matches(nowTime))
    }
}
