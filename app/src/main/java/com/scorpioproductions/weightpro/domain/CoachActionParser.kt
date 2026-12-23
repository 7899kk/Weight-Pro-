package com.scorpioproductions.weightpro.domain

import com.scorpioproductions.weightpro.data.ExerciseDef
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlin.math.roundToInt

/**
 * Parses optional machine-readable `<WP_LOGS>[...]</WP_LOGS>` action blocks emitted by
 * the AI Coach whenever the user explicitly reports logging food, water, gym sets,
 * workouts, steps, sleep, weight, or vitals.
 *
 * Pure Kotlin (zero Android dependencies) so all validation rules are unit-tested on the JVM.
 */
object CoachActionParser {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val blockRegex = Regex("""<WP_LOGS>\s*(.*?)\s*</WP_LOGS>""", setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE))
    private val unclosedTagRegex = Regex("""<WP_LOGS>.*$""", setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE))

    private val validMeals = setOf("Breakfast", "Lunch", "Dinner", "Snacks")
    private val validSetTypes = setOf("warmup", "working", "drop", "superset")
    private val validMuscles = setOf(
        "Chest", "Back", "Shoulders", "Biceps", "Triceps",
        "Legs", "Glutes", "Core", "Full Body", "Cardio", "Other"
    )

    const val AUTO_LOG_PROTOCOL: String = """
AUTO-LOGGING INTERLINK PROTOCOL:
When the user EXPLICITLY says they just ate/logged food, drank water, completed gym exercises/sets, did a cardio workout, walked steps, slept, weighed in, or measured vitals, append ONE block at the very end of your reply:
<WP_LOGS>[{"type":"..."}]</WP_LOGS>
Do NOT emit <WP_LOGS> for questions, meal ideas, hypothetical plans, or general advice.
Supported JSON item shapes:
- Food: {"type":"food","meal":"Breakfast|Lunch|Dinner|Snacks","name":"Dish","calories":260,"protein":12,"carbs":30,"fat":10,"quantity":1,"unit":"serving"}
- Gym set(s): {"type":"gym_set","exercise":"Bench Press","muscle":"Chest","setType":"working","weight":60,"reps":10,"sets":3,"bodyweight":false}
- Cardio/workout: {"type":"workout","activity":"Run","durationMinutes":30,"met":8.3,"notes":""}
- Water: {"type":"water","amountMl":500}
- Sleep: {"type":"sleep","totalHours":7.5,"deepHours":0,"remHours":0,"awakeHours":0,"bedtime":"23:00","wakeTime":"06:30"}
- Weight: {"type":"weight","weightKg":74.2,"bodyFat":null,"notes":""}
- Steps: {"type":"steps","steps":6500,"mode":"set"}
- Vitals: {"type":"vitals","heartRateResting":64,"spo2":98,"bpSystolic":120,"bpDiastolic":80,"bloodGlucose":null,"bloodGlucoseType":"Fasting"}
Always estimate realistic Indian food calories/macros (4*P + 4*C + 9*F ≈ calories) and use accurate METs when logging. Briefly confirm in your text reply what you logged.
"""

    sealed class CoachAction {
        data class LogFood(
            val meal: String,
            val name: String,
            val calories: Double,
            val protein: Double,
            val carbs: Double,
            val fat: Double,
            val quantity: Double,
            val unit: String
        ) : CoachAction()

        data class LogGymSet(
            val exercise: String,
            val muscle: String,
            val setType: String,
            val weight: Double,
            val reps: Int,
            val sets: Int,
            val bodyweight: Boolean,
            val rpe: Double? = null,
            val rir: Int? = null
        ) : CoachAction()

        data class LogWorkout(
            val activity: String,
            val durationMinutes: Int,
            val met: Double,
            val notes: String? = null
        ) : CoachAction()

        data class LogWater(val amountMl: Int) : CoachAction()

        data class LogSleep(
            val totalHours: Double,
            val deepHours: Double = 0.0,
            val remHours: Double = 0.0,
            val awakeHours: Double = 0.0,
            val bedtime: String = "23:00",
            val wakeTime: String = "06:30"
        ) : CoachAction()

        data class LogWeight(
            val weightKg: Double,
            val bodyFat: Double? = null,
            val notes: String? = null
        ) : CoachAction()

        data class LogSteps(val steps: Int, val addToCurrent: Boolean = false) : CoachAction()

        data class LogVitals(
            val heartRateResting: Int? = null,
            val spo2: Int? = null,
            val bpSystolic: Int? = null,
            val bpDiastolic: Int? = null,
            val bloodGlucose: Double? = null,
            val bloodGlucoseType: String = "Fasting"
        ) : CoachAction()
    }

    data class ParsedCoachResponse(
        val visibleText: String,
        val actions: List<CoachAction>
    )

    fun parse(rawReply: String): ParsedCoachResponse {
        val actions = mutableListOf<CoachAction>()
        blockRegex.findAll(rawReply).forEach { match ->
            val rawJson = match.groupValues[1]
                .trim()
                .removePrefix("```json")
                .removePrefix("```JSON")
                .removePrefix("```")
                .removeSuffix("```")
                .trim()
            parseJsonActions(rawJson, actions)
        }
        val cleaned = rawReply
            .replace(blockRegex, "")
            .replace(unclosedTagRegex, "")
            .trim()
        return ParsedCoachResponse(
            visibleText = cleaned.ifBlank {
                if (actions.isNotEmpty()) "Logged to your dashboard!" else rawReply.trim()
            },
            actions = actions
        )
    }

    private fun parseJsonActions(rawJson: String, out: MutableList<CoachAction>) {
        if (rawJson.isBlank()) return
        val element = runCatching { json.parseToJsonElement(rawJson) }.getOrNull() ?: return
        val items = when (element) {
            is JsonArray -> element
            is JsonObject -> listOf(element)
            else -> return
        }
        for (el in items) {
            val obj = el as? JsonObject ?: continue
            val type = obj["type"].str()?.lowercase()?.trim() ?: continue
            when (type) {
                "food", "meal" -> parseFood(obj)?.let(out::add)
                "gym_set", "gym", "strength_set", "set" -> parseGymSet(obj)?.let(out::add)
                "workout", "cardio", "activity" -> parseWorkout(obj)?.let(out::add)
                "water", "hydration" -> parseWater(obj)?.let(out::add)
                "sleep" -> parseSleep(obj)?.let(out::add)
                "weight" -> parseWeight(obj)?.let(out::add)
                "steps", "step" -> parseSteps(obj)?.let(out::add)
                "vitals", "vital" -> parseVitals(obj)?.let(out::add)
            }
        }
    }

    private fun parseFood(obj: JsonObject): CoachAction.LogFood? {
        val name = obj["name"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(80) ?: return null
        val p = (obj["protein"].dbl() ?: 0.0).coerceIn(0.0, 300.0)
        val c = (obj["carbs"].dbl() ?: 0.0).coerceIn(0.0, 500.0)
        val f = (obj["fat"].dbl() ?: 0.0).coerceIn(0.0, 250.0)
        val rawCal = obj["calories"].dbl() ?: 0.0
        val macroCal = (p * 4.0) + (c * 4.0) + (f * 9.0)
        val cal = when {
            rawCal in 1.0..4000.0 && macroCal >= 20.0 &&
                kotlin.math.abs(rawCal - macroCal) / macroCal > 0.35 && macroCal <= 4000.0 -> macroCal
            rawCal in 1.0..4000.0 -> rawCal
            macroCal in 1.0..4000.0 -> macroCal
            else -> return null
        }.roundToInt().toDouble()
        val rawMeal = obj["meal"].str()?.trim()?.replaceFirstChar { it.uppercase() } ?: "Snacks"
        val meal = validMeals.firstOrNull { it.equals(rawMeal, ignoreCase = true) } ?: "Snacks"
        val qty = (obj["quantity"].dbl() ?: 1.0).coerceIn(0.1, 2000.0)
        val unit = obj["unit"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(20) ?: "serving"
        return CoachAction.LogFood(
            meal = meal,
            name = name,
            calories = cal,
            protein = r1(p),
            carbs = r1(c),
            fat = r1(f),
            quantity = r1(qty),
            unit = unit
        )
    }

    private fun parseGymSet(obj: JsonObject): CoachAction.LogGymSet? {
        val exercise = obj["exercise"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(60) ?: return null
        val reps = obj["reps"].int()?.takeIf { it in 1..500 } ?: return null
        val sets = (obj["sets"].int() ?: 1).coerceIn(1, 10)
        val rawWeight = obj["weight"].dbl()
        val bw = obj["bodyweight"].bool() ||
            (rawWeight != null && rawWeight <= 0.0) ||
            (rawWeight == null && isLikelyBodyweightExercise(exercise))
        val weight = if (bw) 0.0 else (rawWeight ?: 0.0).coerceIn(0.0, 1000.0)
        val rawMuscle = obj["muscle"].str()?.trim() ?: ""
        val muscle = validMuscles.firstOrNull { it.equals(rawMuscle, ignoreCase = true) }
            ?: guessMuscle(exercise)
        val rawType = obj["setType"].str()?.trim()?.lowercase() ?: "working"
        val setType = if (rawType in validSetTypes) rawType else "working"
        val rpe = obj["rpe"].dbl()?.takeIf { it in 1.0..10.0 }
        val rir = obj["rir"].int()?.takeIf { it in 0..10 }
        return CoachAction.LogGymSet(
            exercise = exercise,
            muscle = muscle,
            setType = setType,
            weight = r1(weight),
            reps = reps,
            sets = sets,
            bodyweight = bw,
            rpe = rpe,
            rir = rir
        )
    }

    private fun parseWorkout(obj: JsonObject): CoachAction.LogWorkout? {
        val activity = obj["activity"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(50)
            ?: obj["typeName"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(50)
            ?: return null
        val mins = obj["durationMinutes"].int()?.takeIf { it in 1..600 }
            ?: obj["minutes"].int()?.takeIf { it in 1..600 }
            ?: return null
        val met = (obj["met"].dbl() ?: guessMet(activity)).coerceIn(1.5, 18.0)
        val notes = obj["notes"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(120)
        return CoachAction.LogWorkout(activity = activity, durationMinutes = mins, met = r1(met), notes = notes)
    }

    private fun parseWater(obj: JsonObject): CoachAction.LogWater? {
        val ml = obj["amountMl"].int() ?: obj["ml"].int() ?: return null
        if (ml !in 50..5000) return null
        return CoachAction.LogWater(ml)
    }

    private fun parseSleep(obj: JsonObject): CoachAction.LogSleep? {
        val total = obj["totalHours"].dbl() ?: obj["hours"].dbl() ?: return null
        if (total !in 0.5..24.0) return null
        val deep = (obj["deepHours"].dbl() ?: 0.0).coerceIn(0.0, total)
        val rem = (obj["remHours"].dbl() ?: 0.0).coerceIn(0.0, total - deep)
        val awake = (obj["awakeHours"].dbl() ?: 0.0).coerceIn(0.0, total - deep - rem)
        val bedtime = obj["bedtime"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(10) ?: "23:00"
        val wakeTime = obj["wakeTime"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(10) ?: "06:30"
        return CoachAction.LogSleep(r1(total), r1(deep), r1(rem), r1(awake), bedtime, wakeTime)
    }

    private fun parseWeight(obj: JsonObject): CoachAction.LogWeight? {
        val kg = obj["weightKg"].dbl() ?: obj["weight"].dbl() ?: return null
        if (kg !in 2.0..500.0) return null
        val bf = obj["bodyFat"].dbl()?.takeIf { it in 1.0..75.0 }?.let(::r1)
        val notes = obj["notes"].str()?.trim()?.takeIf { it.isNotBlank() }?.take(120)
        return CoachAction.LogWeight(r1(kg), bf, notes)
    }

    private fun parseSteps(obj: JsonObject): CoachAction.LogSteps? {
        val steps = obj["steps"].int()?.takeIf { it in 1..150_000 } ?: return null
        val add = obj["mode"].str()?.equals("add", ignoreCase = true) == true
        return CoachAction.LogSteps(steps, addToCurrent = add)
    }

    private fun parseVitals(obj: JsonObject): CoachAction.LogVitals? {
        val hr = obj["heartRateResting"].int()?.takeIf { it in 25..250 }
        val spo2 = obj["spo2"].int()?.takeIf { it in 50..100 }
        val sys = obj["bpSystolic"].int()?.takeIf { it in 50..300 }
        val dia = obj["bpDiastolic"].int()?.takeIf { it in 30..200 }
        val validBp = sys != null && dia != null && sys > dia
        val glu = obj["bloodGlucose"].dbl()?.takeIf { it in 20.0..800.0 }?.let(::r1)
        val gluType = if (obj["bloodGlucoseType"].str()?.equals("Post-meal", ignoreCase = true) == true) "Post-meal" else "Fasting"
        if (hr == null && spo2 == null && !validBp && glu == null) return null
        return CoachAction.LogVitals(
            heartRateResting = hr,
            spo2 = spo2,
            bpSystolic = if (validBp) sys else null,
            bpDiastolic = if (validBp) dia else null,
            bloodGlucose = glu,
            bloodGlucoseType = gluType
        )
    }

    fun resolveExerciseMuscle(exerciseName: String, allExercises: List<ExerciseDef>, fallbackMuscle: String): String {
        val exact = allExercises.firstOrNull { it.name.equals(exerciseName, ignoreCase = true) }
        if (exact != null) return exact.muscle
        val partial = allExercises.firstOrNull {
            it.name.contains(exerciseName, ignoreCase = true) || exerciseName.contains(it.name, ignoreCase = true)
        }
        if (partial != null) return partial.muscle
        return if (fallbackMuscle in validMuscles && fallbackMuscle != "Other") fallbackMuscle else guessMuscle(exerciseName)
    }

    private fun guessMuscle(name: String): String {
        val n = name.lowercase()
        return when {
            "bench" in n || "chest" in n || "push-up" in n || "pushup" in n || "fly" in n -> "Chest"
            "deadlift" in n && "romanian" !in n -> "Back"
            "row" in n || "pull" in n || "lat" in n -> "Back"
            "overhead" in n || "shoulder" in n || "lateral raise" in n || "face pull" in n || "ohp" in n -> "Shoulders"
            "curl" in n && "leg" !in n -> "Biceps"
            "tricep" in n || "dip" in n || "skull" in n || "pushdown" in n -> "Triceps"
            "squat" in n || "leg" in n || "calf" in n || "lunge" in n || "rdl" in n -> "Legs"
            "hip thrust" in n || "glute" in n -> "Glutes"
            "plank" in n || "crunch" in n || "ab" in n || "core" in n -> "Core"
            "run" in n || "walk" in n || "cycle" in n || "swim" in n || "hiit" in n -> "Cardio"
            else -> "Full Body"
        }
    }

    private fun guessMet(activity: String): Double {
        val a = activity.lowercase()
        return when {
            "run" in a || "jog" in a -> 8.3
            "hiit" in a -> 8.0
            "football" in a || "soccer" in a -> 7.0
            "cycle" in a || "bike" in a -> 6.8
            "swim" in a -> 6.0
            "badminton" in a -> 5.5
            "strength" in a || "gym" in a || "weight" in a -> 5.0
            "cricket" in a -> 4.8
            "dance" in a -> 4.5
            "walk" in a -> 3.5
            "yoga" in a -> 2.5
            else -> 5.0
        }
    }

    private fun isLikelyBodyweightExercise(name: String): Boolean {
        val n = name.lowercase()
        val keywords = listOf(
            "push-up", "pushup", "pull-up", "pullup", "chin-up", "chinup",
            "plank", "crunch", "sit-up", "situp", "burpee", "dip",
            "glute bridge", "hanging leg raise", "mountain climber", "jumping jack"
        )
        return keywords.any { it in n }
    }

    private fun r1(v: Double): Double = (v * 10.0).roundToInt() / 10.0

    private fun JsonElement?.str(): String? = (this as? JsonPrimitive)?.contentOrNull

    private fun JsonElement?.dbl(): Double? = when (this) {
        is JsonPrimitive -> this.doubleOrNull ?: this.contentOrNull?.replace(Regex("[^0-9.-]"), "")?.toDoubleOrNull()
        else -> null
    }?.takeIf { it.isFinite() }

    private fun JsonElement?.int(): Int? = when (this) {
        is JsonPrimitive -> this.intOrNull ?: this.doubleOrNull?.roundToInt() ?: this.contentOrNull?.toIntOrNull()
        else -> null
    }

    private fun JsonElement?.bool(): Boolean =
        (this as? JsonPrimitive)?.contentOrNull?.equals("true", ignoreCase = true) == true
}
