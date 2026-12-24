package com.scorpioproductions.weightpro

import com.scorpioproductions.weightpro.data.FoodItem
import com.scorpioproductions.weightpro.domain.FoodPortions
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import kotlin.math.roundToInt

class FoodPortionScalingTest {

    private val chapati = FoodItem(
        id = "c1",
        name = "Chapati",
        category = "Breads",
        caloriesPer100g = 297.0,
        proteinPer100g = 9.0,
        carbsPer100g = 56.0,
        fatPer100g = 3.7
    )

    private val dal = FoodItem(
        id = "d1",
        name = "Dal Tadka",
        category = "Dal",
        caloriesPer100g = 120.0,
        proteinPer100g = 6.0,
        carbsPer100g = 16.0,
        fatPer100g = 3.5
    )

    @Test
    fun fractionSelections_calculateAccurateIndianPortions() {
        // 1 chapati = 40g
        val full = FoodPortions.calculateNutrition(chapati, 1.0, "pieces")
        val half = FoodPortions.calculateNutrition(chapati, 0.5, "pieces")
        val quarter = FoodPortions.calculateNutrition(chapati, 0.25, "pieces")
        assertEquals(40.0, full.grams, 0.01)
        assertEquals(20.0, half.grams, 0.01)
        assertEquals(10.0, quarter.grams, 0.01)
        assertEquals(119.0, full.calories, 0.01)
        assertEquals(59.0, half.calories, 1.0)
        assertEquals(30.0, quarter.calories, 1.0)

        // 1 cup dal = 200g -> Half = 100g, Quarter = 50g
        val dalHalf = FoodPortions.calculateNutrition(dal, 0.5, "cups")
        val dalQuarter = FoodPortions.calculateNutrition(dal, 0.25, "cups")
        assertEquals(100.0, dalHalf.grams, 0.01)
        assertEquals(120.0, dalHalf.calories, 0.01)
        assertEquals(50.0, dalQuarter.grams, 0.01)
        assertEquals(60.0, dalQuarter.calories, 0.01)
    }

    @Test
    fun exactGramsMode_overridesUnitFractionsAccurately() {
        val exact = FoodPortions.calculateNutrition(dal, 135.0, "g")
        assertEquals(135.0, exact.grams, 0.01)
        assertEquals(162.0, exact.calories, 0.01)
        assertEquals(8.1, exact.protein, 0.01)
        assertEquals(21.6, exact.carbs, 0.01)
        assertEquals(4.7, exact.fat, 0.01)
    }

    @Test
    fun scaleGramsProportionally_preservesRatiosAndExactTotal() {
        val base = listOf(200.0, 150.0, 100.0) // Rice, Dal, Sabzi = 450g
        val quarter = FoodPortions.scaleGramsProportionally(base, 112.5)
        assertEquals(112.5, quarter.sum(), 0.01)
        assertEquals(50.0, quarter[0], 0.1)
        assertEquals(37.5, quarter[1], 0.1)
        assertEquals(25.0, quarter[2], 0.1)

        // Custom exact grams with tricky rounding (180g out of 450g = 0.4x exact)
        val custom = FoodPortions.scaleGramsProportionally(base, 180.0)
        assertEquals(180.0, custom.sum(), 0.01)
        assertEquals(80.0, custom[0], 0.01)
        assertEquals(60.0, custom[1], 0.01)
        assertEquals(40.0, custom[2], 0.01)

        // Non-divisible total (100g across 3 equal items) still sums to exact 100.0g
        val thirds = FoodPortions.scaleGramsProportionally(listOf(50.0, 50.0, 50.0), 100.0)
        assertEquals(100.0, ((thirds.sum() * 10.0).roundToInt() / 10.0), 0.01)
    }

    @Test
    fun decimalSanitizationAndFormatting_handleEdgeCases() {
        assertEquals("12.59", FoodPortions.sanitizeDecimalInput("12.5.9"))
        assertEquals("12.5", FoodPortions.sanitizeDecimalInput("12.5."))
        assertEquals("12.59", FoodPortions.sanitizeDecimalInput("12.599"))
        assertEquals("0.5", FoodPortions.sanitizeDecimalInput(".5"))
        assertEquals("1234", FoodPortions.sanitizeDecimalInput("123456abc"))
        assertEquals("100", FoodPortions.formatPortionNumber(100.0))
        assertEquals("12.5", FoodPortions.formatPortionNumber(12.5))
        assertEquals("0.25", FoodPortions.formatPortionNumber(0.25))

        assertNull(FoodPortions.parsePositiveDecimal(""))
        assertNull(FoodPortions.parsePositiveDecimal("."))
        assertNull(FoodPortions.parsePositiveDecimal("0"))
        assertNull(FoodPortions.parsePositiveDecimal("-5"))
        assertNull(FoodPortions.parsePositiveDecimal("6000"))
        assertEquals(87.5, FoodPortions.parsePositiveDecimal("87.5")!!, 0.001)
    }
}
