package com.scorpioproductions.weightpro

import com.scorpioproductions.weightpro.domain.HealthCalculations
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HealthCalculationsTest {

    @Test
    fun `BMR and TDEE compute expected values for male and female case-insensitively`() {
        val maleBmr = HealthCalculations.calculateBMR(75.0, 175.0, 27, "male")
        val femaleBmr = HealthCalculations.calculateBMR(60.0, 165.0, 27, "FEMALE")
        assertTrue("Expected male BMR ~1714, got $maleBmr", maleBmr in 1705..1720)
        assertTrue("Expected female BMR ~1335, got $femaleBmr", femaleBmr in 1330..1345)
        assertTrue(HealthCalculations.calculateTDEE(maleBmr, "Moderate") > maleBmr)
        assertEquals(0, HealthCalculations.calculateBMR(-10.0, 170.0, 25, "Male"))
    }

    @Test
    fun `gym strength set calories scale by muscle, set type, and RPE`() {
        val warmup = HealthCalculations.calculateStrengthSetCalories(76.0, "Legs", "warmup", 10, null)
        val workingArms = HealthCalculations.calculateStrengthSetCalories(76.0, "Biceps", "working", 12, 7.5)
        val workingLegs = HealthCalculations.calculateStrengthSetCalories(76.0, "Legs", "working", 8, 8.5)
        val supersetLegs = HealthCalculations.calculateStrengthSetCalories(76.0, "Legs", "superset", 10, 9.5)

        assertTrue("Warmup ($warmup) should be lower than working legs ($workingLegs)", warmup < workingLegs)
        assertTrue("Arms ($workingArms) should be lower than legs ($workingLegs)", workingArms < workingLegs)
        assertTrue("Superset RPE 9.5 ($supersetLegs) should be highest", supersetLegs > workingLegs)
        assertEquals(0, HealthCalculations.calculateStrengthSetCalories(0.0, "Chest", "working", 10))
    }

    @Test
    fun `daily energy balance combines gym, cardio, and step burn accurately`() {
        val bal = HealthCalculations.calculateDailyEnergyBalance(
            eatenKcal = 1800,
            calorieGoal = 2100,
            gymBurnKcal = 240,
            cardioBurnKcal = 180,
            stepBurnKcal = 320
        )
        assertEquals(740, bal.totalActiveBurnKcal)
        assertEquals(1060, bal.netKcal)
        assertEquals(300, bal.remainingVsGoalKcal)
    }

    @Test
    fun `readiness score reflects sleep, hydration, resting HR, and load`() {
        val fresh = HealthCalculations.calculateReadinessScore(
            sleepQuality = 90,
            sleepHours = 8.0,
            waterPct = 1.0f,
            restingHr = 56,
            workoutsLast3Days = 1
        )
        val fatigued = HealthCalculations.calculateReadinessScore(
            sleepQuality = 40,
            sleepHours = 5.0,
            waterPct = 0.3f,
            restingHr = 86,
            workoutsLast3Days = 4
        )
        assertTrue("Fresh readiness (${fresh.score}) should be >= 82", fresh.score >= 82)
        assertTrue("Fatigued readiness (${fatigued.score}) should be < 50", fatigued.score < 50)
    }

    @Test
    fun `e1RM, BP guards, and plate calculator behave accurately`() {
        assertEquals(100.0, HealthCalculations.e1rm(100.0, 1), 0.01)
        assertTrue(HealthCalculations.e1rm(80.0, 10) > 100.0)
        assertEquals("Invalid reading", HealthCalculations.getBPCategory(80, 90))
        assertEquals("Normal", HealthCalculations.getBPCategory(116, 76))
        val plates = HealthCalculations.calculatePlates(100.0, 20.0)
        assertNotNull(plates)
        assertEquals(100.0, plates!!.loadableTotal, 0.01)
        assertNull(HealthCalculations.calculatePlates(15.0, 20.0))
    }
}
