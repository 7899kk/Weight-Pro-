package com.scorpioproductions.weightpro.domain

import com.scorpioproductions.weightpro.data.FoodItem
import kotlin.math.roundToInt

/**
 * Indian food-specific portion weights ported from food-portions.ts & serving-weights.ts.
 * Prevents flat "150g piece / 240g cup" overestimation on staples like idli (40g), chapati (40g), etc.
 */
object FoodPortions {
    private val PIECE_GRAMS = listOf(
        "masala dosa" to 150.0, "plain dosa" to 90.0, "dosa" to 90.0,
        "idli" to 40.0, "medu vada" to 40.0, "vada" to 40.0,
        "uttapam" to 120.0, "appam" to 90.0, "idiyappam" to 80.0,
        "chapati" to 40.0, "phulka" to 40.0, "roti" to 40.0, "paratha" to 80.0,
        "naan" to 90.0, "poori" to 35.0, "bhature" to 90.0, "puri" to 35.0,
        "pav" to 45.0, "kulcha" to 80.0, "dhokla" to 50.0, "khandvi" to 50.0,
        "pani puri" to 12.0, "gol gappa" to 12.0, "samosa" to 60.0, "kachori" to 40.0,
        "mathri" to 20.0, "papad" to 12.0, "momos" to 25.0, "dim sum" to 25.0,
        "egg white" to 33.0, "boiled egg" to 50.0, "fried egg" to 55.0, "omelette" to 60.0,
        "egg" to 50.0, "paneer cube" to 15.0, "paneer" to 20.0,
        "cheese cube" to 15.0, "cheese slice" to 20.0,
        "banana" to 118.0, "apple" to 182.0, "orange" to 131.0, "mango" to 200.0,
        "guava" to 100.0, "pear" to 178.0, "peach" to 150.0, "plum" to 66.0,
        "kiwi" to 69.0, "fig" to 50.0, "date" to 24.0, "apricot" to 35.0,
        "lemon" to 60.0, "strawberry" to 12.0, "grape" to 5.0, "raisin" to 1.0,
        "almond" to 1.2, "cashew" to 1.6, "walnut" to 2.0, "pistachio" to 0.7, "peanut" to 0.8,
        "biscuit" to 8.0, "cookie" to 12.0, "marie" to 6.0, "jalebi" to 25.0,
        "gulab jamun" to 40.0, "rasgulla" to 45.0, "laddu" to 40.0, "ladoo" to 40.0,
        "barfi" to 25.0, "kaju katli" to 15.0, "sandesh" to 25.0, "chikki" to 20.0,
        "bread slice" to 30.0, "bread roll" to 45.0, "bread" to 28.0, "toast" to 30.0,
        "chicken breast" to 150.0, "chicken" to 100.0, "fish" to 100.0, "sausage" to 50.0
    )

    private val CUP_GRAMS = listOf(
        "rice (cooked)" to 160.0, "cooked rice" to 158.0, "rice cooked" to 158.0,
        "steamed rice" to 158.0, "basmati" to 158.0, "brown rice" to 160.0,
        "khichdi" to 160.0, "pulao" to 160.0, "biryani" to 160.0,
        "cooked dal" to 198.0, "dal" to 200.0, "sambar" to 240.0, "rasam" to 240.0,
        "soup" to 240.0, "curry" to 240.0, "kadhi" to 240.0,
        "flour" to 120.0, "atta" to 120.0, "sugar" to 200.0,
        "oats" to 90.0, "poha" to 60.0, "upma" to 185.0,
        "pasta" to 140.0, "noodles" to 140.0, "cornflakes" to 30.0,
        "paneer" to 226.0, "curd" to 245.0, "yogurt" to 245.0, "dahi" to 245.0,
        "milk" to 245.0, "buttermilk" to 244.0, "lassi" to 240.0,
        "tea" to 150.0, "coffee" to 240.0, "water" to 240.0,
        "salad" to 90.0, "spinach" to 30.0, "vegetable" to 150.0,
        "rajma" to 177.0, "chole" to 164.0, "chana" to 164.0,
        "peanut" to 146.0, "ghee" to 205.0, "butter" to 227.0, "oil" to 218.0, "honey" to 339.0
    )

    private val TBSP_GRAMS = listOf(
        "oil" to 13.5, "ghee" to 13.5, "butter" to 14.0, "honey" to 21.0,
        "sugar" to 12.5, "salt" to 18.0, "flour" to 8.0, "atta" to 8.0,
        "peanut butter" to 16.0, "jam" to 20.0, "chutney" to 15.0, "sauce" to 16.0
    )

    fun pieceGrams(food: FoodItem): Double? {
        food.pieceGrams?.takeIf { it > 0 }?.let { return it }
        val lower = food.name.lowercase()
        return PIECE_GRAMS.firstOrNull { (k, _) -> lower.contains(k) }?.second
    }

    fun cupGrams(food: FoodItem): Double {
        food.cupGrams?.takeIf { it > 0 }?.let { return it }
        val lower = food.name.lowercase()
        CUP_GRAMS.firstOrNull { (k, _) -> lower.contains(k) }?.let { return it.second }
        return if (food.isPer100ml) 240.0 else 150.0
    }

    fun tbspGrams(food: FoodItem): Double {
        food.tbspGrams?.takeIf { it > 0 }?.let { return it }
        val lower = food.name.lowercase()
        return TBSP_GRAMS.firstOrNull { (k, _) -> lower.contains(k) }?.second ?: 15.0
    }

    fun gramsFor(food: FoodItem, quantity: Double, unit: String, pieceOverrideGrams: Double? = null): Double {
        if (!quantity.isFinite() || quantity <= 0.0) return 0.0
        return when (unit) {
            "g" -> quantity
            "ml" -> quantity * (food.density?.takeIf { it > 0 } ?: 1.0)
            "pieces" -> quantity * (pieceOverrideGrams?.takeIf { it > 0 } ?: pieceGrams(food) ?: 100.0)
            "cups" -> quantity * cupGrams(food)
            "tbsp" -> quantity * tbspGrams(food)
            else -> quantity
        }
    }

    data class NutritionResult(
        val grams: Double,
        val calories: Double,
        val protein: Double,
        val carbs: Double,
        val fat: Double
    )

    fun calculateNutrition(
        food: FoodItem,
        quantity: Double,
        unit: String,
        pieceOverrideGrams: Double? = null
    ): NutritionResult {
        val grams = gramsFor(food, quantity, unit, pieceOverrideGrams)
        val factor = grams / 100.0
        val r1: (Double) -> Double = { (it * 10.0).roundToInt() / 10.0 }
        return NutritionResult(
            grams = r1(grams),
            calories = (food.caloriesPer100g * factor).roundToInt().toDouble(),
            protein = r1(food.proteinPer100g * factor),
            carbs = r1(food.carbsPer100g * factor),
            fat = r1(food.fatPer100g * factor)
        )
    }

    /** Parse barcode serving text like "30 g", "1 bar (40 g)", "250 ml". */
    fun parseServingGrams(servingText: String?): Pair<Int, String>? {
        if (servingText.isNullOrBlank()) return null
        val regex = Regex("""([\d.]+)\s*(g|gram|grams|ml|millilitre|milliliter)\b""", RegexOption.IGNORE_CASE)
        val match = regex.find(servingText) ?: return null
        val value = match.groupValues[1].toDoubleOrNull() ?: return null
        if (!value.isFinite() || value <= 0 || value > 5000) return null
        val unit = if (match.groupValues[2].lowercase().startsWith("ml") ||
            match.groupValues[2].lowercase().startsWith("millilit")
        ) "ml" else "g"
        return value.roundToInt() to unit
    }
}
