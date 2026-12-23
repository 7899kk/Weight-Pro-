package com.scorpioproductions.weightpro.domain

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Validated health formulas ported verbatim from health-calculations.ts.
 * Every function guards against impossible inputs and returns safe values (0 instead of NaN).
 * Estimates are for general information, not medical measurements.
 */
object HealthCalculations {
    private fun validWeightKg(kg: Double): Boolean = kg.isFinite() && kg in 2.0..500.0
    private fun validHeightCm(cm: Double): Boolean = cm.isFinite() && cm in 40.0..275.0
    private fun validAge(age: Int): Boolean = age in 2..120

    private fun round1(v: Double): Double = (v * 10.0).roundToInt() / 10.0

    // BMR - Mifflin-St Jeor (kcal/day)
    fun calculateBMR(weightKg: Double, heightCm: Double, age: Int, gender: String): Int {
        if (!validWeightKg(weightKg) || !validHeightCm(heightCm) || !validAge(age)) return 0
        val base = (10.0 * weightKg) + (6.25 * heightCm) - (5.0 * age)
        return if (gender.equals("Female", ignoreCase = true)) (base - 161.0).roundToInt() else (base + 5.0).roundToInt()
    }

    fun calculateTDEE(bmr: Int, activityLevel: String): Int {
        if (bmr <= 0) return 0
        val multiplier = when (activityLevel) {
            "Sedentary" -> 1.2
            "Lightly Active" -> 1.375
            "Moderate" -> 1.55
            "Very Active" -> 1.725
            "Athlete" -> 1.9
            else -> 1.2
        }
        return (bmr * multiplier).roundToInt()
    }

    fun calculateBMI(weightKg: Double, heightCm: Double): Double {
        if (!validWeightKg(weightKg) || !validHeightCm(heightCm)) return 0.0
        val heightM = heightCm / 100.0
        return round1(weightKg / (heightM * heightM))
    }

    fun getBMICategory(bmi: Double): String = when {
        !bmi.isFinite() || bmi <= 0.0 -> "Enter height and weight"
        bmi < 18.5 -> "Underweight"
        bmi < 25.0 -> "Normal"
        bmi < 30.0 -> "Overweight"
        bmi < 35.0 -> "Obese Class 1"
        bmi < 40.0 -> "Obese Class 2"
        else -> "Obese Class 3"
    }

    fun getIdealWeightRange(heightCm: Double): Pair<Double, Double> {
        if (!validHeightCm(heightCm)) return 0.0 to 0.0
        val heightM = heightCm / 100.0
        return round1(18.5 * heightM * heightM) to round1(24.9 * heightM * heightM)
    }

    // US Navy body fat estimate
    fun calculateBodyFatMale(waistCm: Double, neckCm: Double, heightCm: Double): Double {
        if (!waistCm.isFinite() || !neckCm.isFinite() || !validHeightCm(heightCm)) return 0.0
        if (waistCm <= neckCm + 1.0) return 0.0
        val bf = 495.0 / (1.0324 - 0.19077 * log10(waistCm - neckCm) + 0.15456 * log10(heightCm)) - 450.0
        return if (!bf.isFinite() || bf <= 0.0 || bf >= 75.0) 0.0 else round1(bf)
    }

    fun calculateBodyFatFemale(waistCm: Double, hipCm: Double, neckCm: Double, heightCm: Double): Double {
        if (!waistCm.isFinite() || !hipCm.isFinite() || !neckCm.isFinite() || !validHeightCm(heightCm)) return 0.0
        if (waistCm + hipCm <= neckCm + 1.0) return 0.0
        val bf = 495.0 / (1.29579 - 0.35004 * log10(waistCm + hipCm - neckCm) + 0.22100 * log10(heightCm)) - 450.0
        return if (!bf.isFinite() || bf <= 0.0 || bf >= 75.0) 0.0 else round1(bf)
    }

    // MET estimate: kcal = MET x kg x hours
    fun calculateCaloriesFromMET(met: Double, weightKg: Double, durationMinutes: Int): Int {
        if (!met.isFinite() || met <= 0.0 || met > 25.0) return 0
        if (!validWeightKg(weightKg) || durationMinutes <= 0) return 0
        return (met * weightKg * (min(durationMinutes, 600) / 60.0)).roundToInt()
    }

    // Keytel HR calorie estimate
    fun calculateCaloriesFromHR(hr: Int, weightKg: Double, age: Int, gender: String, durationMinutes: Int): Int {
        if (hr !in 30..230 || !validWeightKg(weightKg) || !validAge(age) || durationMinutes <= 0) return 0
        val calPerMin = if (gender.equals("Female", ignoreCase = true)) {
            (-20.4022 + 0.4472 * hr - 0.1263 * weightKg + 0.0741 * age) / 4.184
        } else {
            (-55.0969 + 0.6309 * hr + 0.1988 * weightKg + 0.2017 * age) / 4.184
        }
        return if (!calPerMin.isFinite()) 0 else max(0, (calPerMin * min(durationMinutes, 600)).roundToInt())
    }

    fun calculateWaterGoal(weightKg: Double, exerciseMinutes: Int = 0): Int {
        if (!validWeightKg(weightKg)) return 2500
        var waterMl = weightKg * 33.0
        if (exerciseMinutes > 0) {
            waterMl += ceil(min(exerciseMinutes, 360) / 30.0) * 500.0
        }
        return min(6000.0, max(1500.0, waterMl)).roundToInt()
    }

    fun calculateSleepQuality(totalHours: Double, deepHours: Double, remHours: Double, awakeHours: Double): Int {
        if (!totalHours.isFinite() || totalHours <= 0.0 || totalHours > 24.0) return 0
        val deep = deepHours.coerceIn(0.0, totalHours)
        val rem = remHours.coerceIn(0.0, totalHours - deep)
        val awake = awakeHours.coerceIn(0.0, totalHours)
        var score = when {
            totalHours in 7.0..9.0 -> 40
            totalHours >= 6.0 -> 25
            totalHours >= 5.0 -> 15
            else -> 5
        }
        val deepPercent = (deep / totalHours) * 100.0
        score += when {
            deepPercent in 15.0..25.0 -> 30
            deepPercent >= 10.0 -> 20
            else -> 10
        }
        val remPercent = (rem / totalHours) * 100.0
        score += when {
            remPercent in 20.0..30.0 -> 20
            remPercent >= 15.0 -> 12
            else -> 5
        }
        score += when {
            awake <= 0.25 -> 10
            awake <= 0.5 -> 7
            awake <= 1.0 -> 4
            else -> 0
        }
        return score.coerceIn(0, 100)
    }

    fun estimateMaxHR(age: Int): Int = if (validAge(age)) 220 - age else 0

    fun getHeartRateZone(hr: Int, maxHR: Int): String {
        if (hr <= 0 || maxHR <= 0) return "Unknown"
        val pct = (hr.toDouble() / maxHR) * 100.0
        return when {
            pct < 50.0 -> "Rest"
            pct < 60.0 -> "Very Light"
            pct < 70.0 -> "Fat Burn"
            pct < 80.0 -> "Cardio"
            pct < 90.0 -> "Hard"
            else -> "Peak"
        }
    }

    // ACC/AHA 2017 adult blood pressure categories
    fun getBPCategory(systolic: Int, diastolic: Int): String = when {
        systolic <= 0 || diastolic <= 0 || systolic > 300 || diastolic > 200 || systolic <= diastolic -> "Invalid reading"
        systolic < 90 || diastolic < 60 -> "Low"
        systolic >= 180 || diastolic >= 120 -> "Hypertensive Crisis"
        systolic >= 140 || diastolic >= 90 -> "High Stage 2"
        systolic >= 130 || diastolic >= 80 -> "High Stage 1"
        systolic >= 120 -> "Elevated"
        else -> "Normal"
    }

    fun getSpO2Status(spo2: Int): String = when {
        spo2 <= 0 -> "Invalid"
        spo2 >= 95 -> "Normal"
        spo2 >= 90 -> "Low"
        else -> "Critical"
    }

    fun getGlucoseStatus(glucose: Double, type: String): String {
        if (!glucose.isFinite() || glucose <= 0.0) return "Invalid"
        return if (type == "Fasting") {
            when {
                glucose < 70.0 -> "Low"
                glucose <= 100.0 -> "Normal"
                glucose <= 125.0 -> "Pre-diabetic"
                else -> "High"
            }
        } else {
            when {
                glucose < 70.0 -> "Low"
                glucose <= 140.0 -> "Normal"
                glucose <= 199.0 -> "Pre-diabetic"
                else -> "High"
            }
        }
    }

    fun getRespiratoryRateStatus(rate: Int): String = when {
        rate <= 0 -> "Invalid"
        rate in 12..20 -> "Normal"
        rate < 12 -> "Low"
        else -> "High"
    }

    fun getVO2MaxLevel(vo2max: Double, gender: String): String {
        if (!vo2max.isFinite() || vo2max <= 0.0) return "Unknown"
        return if (gender.equals("Female", ignoreCase = true)) {
            when {
                vo2max < 25 -> "Poor"
                vo2max < 30 -> "Fair"
                vo2max < 35 -> "Good"
                vo2max < 40 -> "Excellent"
                else -> "Superior"
            }
        } else {
            when {
                vo2max < 30 -> "Poor"
                vo2max < 35 -> "Fair"
                vo2max < 40 -> "Good"
                vo2max < 45 -> "Excellent"
                else -> "Superior"
            }
        }
    }

    fun adjustCalorieGoalForGoal(tdee: Int, goal: String): Int {
        if (tdee <= 0) return 2000
        val adjusted = when (goal) {
            "Lose Weight" -> tdee - 500
            "Gain Muscle" -> tdee + 300
            "Manage Health" -> tdee - 200
            else -> tdee
        }
        return max(1200, adjusted)
    }

    fun calculateWeightProgress(currentKg: Double, startKg: Double, targetKg: Double): Float {
        if (!validWeightKg(currentKg) || !validWeightKg(startKg) || !validWeightKg(targetKg)) return 0f
        if (abs(startKg - targetKg) < 0.05) return if (abs(currentKg - targetKg) < 0.05) 1f else 0f
        val total = abs(startKg - targetKg)
        val moved = abs(startKg - currentKg)
        return when {
            targetKg < startKg && currentKg <= startKg -> (moved / total).toFloat().coerceIn(0f, 1f)
            targetKg > startKg && currentKg >= startKg -> (moved / total).toFloat().coerceIn(0f, 1f)
            else -> 0f
        }
    }

    fun stepsToCalories(steps: Int, weightKg: Double): Int {
        if (steps < 0 || !validWeightKg(weightKg)) return 0
        return (steps * 0.04 * (weightKg / 70.0)).roundToInt()
    }

    fun stepsToDistance(steps: Int, heightCm: Double): Double {
        if (steps < 0 || !validHeightCm(heightCm)) return 0.0
        val strideM = (heightCm / 100.0) * 0.415
        return round1(steps * strideM)
    }

    fun calculateWeightProjection(currentWeightKg: Double, dailyNetCalories: Double, days: Int): Double {
        if (!validWeightKg(currentWeightKg) || !dailyNetCalories.isFinite() || days < 0) {
            return if (validWeightKg(currentWeightKg)) currentWeightKg else 0.0
        }
        val dailyChange = dailyNetCalories.coerceIn(-1500.0, 1500.0) / 7700.0
        return round1(max(1.0, currentWeightKg + dailyChange * min(days, 730)))
    }

    // Epley estimated 1RM for gym PRs (exact weight when reps == 1)
    fun e1rm(weight: Double, reps: Int): Double {
        if (!weight.isFinite() || weight <= 0.0 || reps <= 0) return 0.0
        if (reps == 1) return round1(weight)
        return round1(weight * (1.0 + reps / 30.0))
    }

    // Plate calculator (standard plates per side)
    data class PlateBreakdown(
        val platesPerSide: List<Pair<Double, Int>>,
        val loadableTotal: Double,
        val leftoverPerSide: Double
    )

    fun calculatePlates(targetKg: Double, barKg: Double): PlateBreakdown? {
        if (!targetKg.isFinite() || !barKg.isFinite() || targetKg <= barKg || barKg < 0) return null
        var perSide = (targetKg - barKg) / 2.0
        val plates = listOf(25.0, 20.0, 15.0, 10.0, 5.0, 2.5, 1.25)
        val used = mutableListOf<Pair<Double, Int>>()
        for (p in plates) {
            val n = ((perSide + 1e-9) / p).toInt()
            if (n > 0) {
                used.add(p to n)
                perSide = ((perSide - n * p) * 100.0).roundToInt() / 100.0
            }
        }
        val loaded = barKg + used.sumOf { (p, n) -> p * 2.0 * n }
        return PlateBreakdown(used, round1(loaded), perSide)
    }

    // ---- Unified Gym & Energy Balance Formulas ----

    fun isStrengthWorkoutType(type: String): Boolean {
        val t = type.trim().lowercase()
        return t == "strength training" ||
            t == "gym/weights" ||
            t == "gym" ||
            t == "weights" ||
            t == "weightlifting" ||
            t == "resistance training"
    }

    fun estimateStrengthSetMinutes(setType: String, reps: Int, rpe: Double? = null): Int {
        val base = when (setType.lowercase()) {
            "warmup" -> 1.5
            "drop" -> 3.5
            "superset" -> 4.0
            else -> 3.0
        }
        val repAdj = when {
            reps >= 20 -> 0.5
            reps in 1..4 -> 0.5 // heavier singles/triples need slightly longer rest
            else -> 0.0
        }
        val rpeAdj = if (rpe != null && rpe >= 9.0) 0.5 else 0.0
        return (base + repAdj + rpeAdj).roundToInt().coerceIn(1, 10)
    }

    fun estimateStrengthSetMET(muscle: String, setType: String, rpe: Double? = null): Double {
        if (setType.equals("warmup", ignoreCase = true)) return 3.0
        val muscleBase = when (muscle) {
            "Legs", "Full Body", "Back" -> 6.0
            "Chest", "Shoulders", "Glutes" -> 5.0
            "Cardio" -> 7.0
            "Biceps", "Triceps", "Core" -> 4.0
            else -> 5.0
        }
        val typeBoost = when (setType.lowercase()) {
            "drop", "superset" -> 1.0
            else -> 0.0
        }
        val rpeBoost = when {
            rpe != null && rpe >= 9.0 -> 0.8
            rpe != null && rpe >= 8.0 -> 0.4
            else -> 0.0
        }
        return (muscleBase + typeBoost + rpeBoost).coerceIn(2.5, 10.0)
    }

    fun calculateStrengthSetCalories(
        bodyWeightKg: Double,
        muscle: String,
        setType: String,
        reps: Int,
        rpe: Double? = null,
        minutes: Int = estimateStrengthSetMinutes(setType, reps, rpe)
    ): Int {
        if (!validWeightKg(bodyWeightKg) || reps <= 0 || minutes <= 0) return 0
        val met = estimateStrengthSetMET(muscle, setType, rpe)
        return calculateCaloriesFromMET(met, bodyWeightKg, minutes)
    }

    data class DailyEnergyBalance(
        val eatenKcal: Int,
        val gymBurnKcal: Int,
        val cardioBurnKcal: Int,
        val stepBurnKcal: Int,
        val totalActiveBurnKcal: Int,
        val netKcal: Int,
        val remainingVsGoalKcal: Int
    )

    fun calculateDailyEnergyBalance(
        eatenKcal: Int,
        calorieGoal: Int,
        gymBurnKcal: Int,
        cardioBurnKcal: Int,
        stepBurnKcal: Int
    ): DailyEnergyBalance {
        val g = max(0, gymBurnKcal)
        val c = max(0, cardioBurnKcal)
        val s = max(0, stepBurnKcal)
        val totalBurn = g + c + s
        val net = eatenKcal - totalBurn
        val remaining = max(0, calorieGoal - eatenKcal)
        return DailyEnergyBalance(
            eatenKcal = max(0, eatenKcal),
            gymBurnKcal = g,
            cardioBurnKcal = c,
            stepBurnKcal = s,
            totalActiveBurnKcal = totalBurn,
            netKcal = net,
            remainingVsGoalKcal = remaining
        )
    }

    data class ReadinessScore(
        val score: Int,
        val label: String,
        val reason: String
    )

    fun calculateReadinessScore(
        sleepQuality: Int?,
        sleepHours: Double?,
        waterPct: Float,
        restingHr: Int?,
        workoutsLast3Days: Int
    ): ReadinessScore {
        var score = 60
        val reasons = mutableListOf<String>()

        if (sleepQuality != null && sleepQuality > 0) {
            score += when {
                sleepQuality >= 80 -> 20
                sleepQuality >= 65 -> 12
                sleepQuality >= 50 -> 4
                else -> -12
            }
            if (sleepQuality < 60) reasons.add("low sleep score")
            else if (sleepQuality >= 80) reasons.add("great sleep")
        } else if (sleepHours != null && sleepHours > 0) {
            score += when {
                sleepHours in 7.0..9.0 -> 15
                sleepHours >= 6.0 -> 6
                else -> -10
            }
        }

        val clampedWater = waterPct.coerceIn(0f, 1.5f)
        score += when {
            clampedWater >= 0.85f -> 10
            clampedWater >= 0.55f -> 4
            else -> -6
        }
        if (clampedWater < 0.5f) reasons.add("hydrate more")

        if (restingHr != null && restingHr in 35..120) {
            score += when {
                restingHr <= 62 -> 10
                restingHr <= 72 -> 5
                restingHr >= 82 -> -8
                else -> 0
            }
        }

        if (workoutsLast3Days >= 3) {
            score -= 8
            reasons.add("heavy recent load")
        } else if (workoutsLast3Days in 1..2) {
            score += 2
        }

        val finalScore = score.coerceIn(10, 100)
        val label = when {
            finalScore >= 82 -> "Ready to push"
            finalScore >= 64 -> "Good to train"
            finalScore >= 45 -> "Moderate / light day"
            else -> "Prioritize recovery"
        }
        val reason = if (reasons.isEmpty()) "Based on sleep, water, HR & training load" else reasons.joinToString(" · ")
        return ReadinessScore(finalScore, label, reason)
    }

    data class WeeklyBurnFrequencyPoint(
        val date: String,
        val label: String,
        val caloriesBurned: Int,
        val workoutCount: Int,
        val isToday: Boolean = false
    )

    fun calculateWeeklyBurnFrequency(
        dates: List<String>,
        workoutCaloriesByDate: Map<String, Int>,
        workoutCountByDate: Map<String, Int>,
        today: String = DateUtils.todayStr()
    ): List<WeeklyBurnFrequencyPoint> = dates.map { date ->
        WeeklyBurnFrequencyPoint(
            date = date,
            label = DateUtils.shortWeekday(date),
            caloriesBurned = (workoutCaloriesByDate[date] ?: 0).coerceAtLeast(0),
            workoutCount = (workoutCountByDate[date] ?: 0).coerceAtLeast(0),
            isToday = date == today
        )
    }

    /**
     * Combines logged workouts with unsynced gym sets for a single date so cardio burn
     * never masks strength-set calories and gym sessions are counted once.
     */
    fun combineDailyBurnAndCount(
        workoutEntries: List<Pair<String, Int>>,
        gymSetCalories: List<Int>
    ): Pair<Int, Int> {
        val loggedStrengthBurn = workoutEntries
            .filter { isStrengthWorkoutType(it.first) }
            .sumOf { it.second.coerceAtLeast(0) }
        val cardioBurn = workoutEntries
            .filterNot { isStrengthWorkoutType(it.first) }
            .sumOf { it.second.coerceAtLeast(0) }
        val hasLoggedStrength = workoutEntries.any { isStrengthWorkoutType(it.first) }
        val strengthBurn = if (loggedStrengthBurn > 0) loggedStrengthBurn else gymSetCalories.sumOf { it.coerceAtLeast(0) }
        val extraGymSession = if (!hasLoggedStrength && gymSetCalories.isNotEmpty()) 1 else 0
        return (strengthBurn + cardioBurn) to (workoutEntries.size + extraGymSession)
    }

    fun kgToLbs(kg: Double): Double = round1(kg * 2.20462)
    fun lbsToKg(lbs: Double): Double = round1(lbs / 2.20462)
}
