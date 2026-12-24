package com.scorpioproductions.weightpro.data

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.Serializable
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.roundToInt

@Serializable
enum class TipFocus(val label: String, val promptDirective: String) {
    BALANCED(
        "Balanced",
        "Give a balanced mix of weight management, nutrition, workout, hydration, and recovery tips."
    ),
    WEIGHT(
        "Weight",
        "Prioritize sustainable calorie balance, weigh-in consistency, and realistic pace toward the target weight."
    ),
    NUTRITION(
        "Nutrition",
        "Prioritize protein intake, meal quality, portion control, and practical everyday food swaps matching the user's dietary preference."
    ),
    WORKOUT(
        "Workouts",
        "Prioritize strength training progression, step count, cardio balance, and muscle-group recovery based on recent sessions."
    ),
    RECOVERY(
        "Recovery",
        "Prioritize sleep duration/quality, hydration timing, readiness, and sustainable habit consistency."
    )
}

@Serializable
enum class TipCategory {
    NUTRITION, WORKOUT, WEIGHT, HYDRATION, RECOVERY
}

@Serializable
enum class TipPriority {
    HIGH, MEDIUM, LOW
}

@Serializable
data class PersonalizedTip(
    val title: String,
    val body: String,
    val category: TipCategory = TipCategory.WEIGHT,
    val priority: TipPriority = TipPriority.MEDIUM,
    val metricHighlight: String = "",
    val actionLabel: String = "",
    val actionRoute: String = ""
)

@Serializable
data class PersonalizedTipsResult(
    val headline: String,
    val summary: String,
    val tips: List<PersonalizedTip>,
    val focus: TipFocus = TipFocus.BALANCED,
    val modelUsed: String = "",
    val generatedAtLabel: String = "",
    val disclaimer: String = "For general wellness and fitness guidance only — not medical advice."
)

sealed interface TipsUiState {
    data object Idle : TipsUiState
    data object Loading : TipsUiState
    data class Success(val result: PersonalizedTipsResult) : TipsUiState
    data class Error(val message: String) : TipsUiState
}

/**
 * Generates personalized fitness and weight-management tips from the user's real app logs
 * using Firebase AI Logic (`Firebase.ai`) with zero API key and split-timeout failover:
 *  - Primary:  gemini-4-hydrogen (ThinkingLevel.LOW, 25s)
 *  - Fallback: gemini-3.5-flash-lite (ThinkingLevel.MINIMAL, 35s)
 */
object FirebaseAiTipsService {
    private const val TAG = "FirebaseAiTipsService"
    const val PRIMARY_MODEL_NAME = "gemini-4-hydrogen"
    const val FALLBACK_MODEL_NAME = "gemini-3.5-flash-lite"
    private const val PRIMARY_TIMEOUT_MS = 25_000L
    private const val FALLBACK_TIMEOUT_MS = 35_000L

    internal val ALLOWED_ACTION_ROUTES = setOf(
        "food_log",
        "gym",
        "activity",
        "weight_tracker",
        "hydration",
        "sleep",
        "vitals",
        "ai_chat"
    )

    private val TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:429|503|504)\\b")
    private val NON_TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:400|401|403)\\b")
    private val TRANSIENT_SERVER_ERROR_PHRASES = listOf(
        "unavailable",
        "overloaded",
        "high demand",
        "resource exhausted",
        "resource_exhausted",
        "quota",
        "rate limit",
        "too many requests",
        "deadline exceeded"
    )

    private const val SYSTEM_INSTRUCTION = """
        You are an evidence-based, encouraging fitness and weight-management coach inside the Weight Pro Android app.
        Analyze ONLY the user logs provided in the prompt. Never fabricate or assume meals, workouts, weights, or vitals that are not listed.
        If data is sparse, gently acknowledge it and recommend realistic first logging steps alongside safe general habits.
        Never diagnose medical conditions, prescribe medication, or recommend extreme calorie deficits (stay above safe minimums) or crash diets.
        Respect the user's dietary preference and health conditions when giving nutrition advice.
        Keep each tip concise, concrete, and directly tied to the numbers in the user's logs.
    """

    private val tipItemSchema = Schema.obj(
        properties = mapOf(
            "title" to Schema.string(description = "Short punchy tip title (3 to 7 words)"),
            "body" to Schema.string(description = "Actionable 1-2 sentence recommendation citing the user's actual numbers"),
            "category" to Schema.enumeration(
                values = listOf("nutrition", "workout", "weight", "hydration", "recovery"),
                description = "Topic category"
            ),
            "priority" to Schema.enumeration(
                values = listOf("high", "medium", "low"),
                description = "Impact priority for this user right now"
            ),
            "metricHighlight" to Schema.string(description = "Short metric badge e.g. 'Protein 42g today' or '7d delta -0.4 kg'"),
            "actionLabel" to Schema.string(description = "Short button label e.g. 'Log meal', 'Open Gym', 'Add water'"),
            "actionRoute" to Schema.enumeration(
                values = listOf("food_log", "gym", "activity", "weight_tracker", "hydration", "sleep", "vitals", "ai_chat"),
                description = "Target screen route inside Weight Pro"
            )
        ),
        optionalProperties = listOf("metricHighlight", "actionLabel", "actionRoute")
    )

    private val tipsResponseSchema = Schema.obj(
        properties = mapOf(
            "headline" to Schema.string(description = "One concise motivating headline summarizing today's focus"),
            "summary" to Schema.string(description = "1-2 sentence overview grounded in the user's recent trend and logs"),
            "tips" to Schema.array(
                items = tipItemSchema,
                description = "3 to 5 specific, prioritized fitness and weight-management tips"
            ),
            "disclaimer" to Schema.string(description = "Brief non-medical wellness reminder")
        ),
        optionalProperties = listOf("disclaimer")
    )

    private fun buildModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                temperature = 0.6f
                responseMimeType = "application/json"
                responseSchema = tipsResponseSchema
                maxOutputTokens = 4096
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            },
            systemInstruction = content {
                text(SYSTEM_INSTRUCTION)
            }
        )

    private val primaryTipsModel by lazy {
        buildModel(PRIMARY_MODEL_NAME, ThinkingLevel.LOW)
    }

    private val fallbackTipsModel by lazy {
        buildModel(FALLBACK_MODEL_NAME, ThinkingLevel.MINIMAL)
    }

    private fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) return true
        if (e is ServerException) {
            val message = e.message.orEmpty().lowercase()
            if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
                return false
            }
            return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
                TRANSIENT_SERVER_ERROR_PHRASES.any { it in message }
        }
        return false
    }

    private suspend fun <T> runWithFallback(
        primary: GenerativeModel,
        fallback: GenerativeModel,
        block: suspend (GenerativeModel, String) -> T
    ): Pair<T, String> {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primary, PRIMARY_MODEL_NAME) } to PRIMARY_MODEL_NAME
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary model ($PRIMARY_MODEL_NAME) timed out after ${PRIMARY_TIMEOUT_MS}ms; failing over", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isTransientAiFailure(e)) throw e
            Log.w(TAG, "Primary model ($PRIMARY_MODEL_NAME) hit transient failure; failing over", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallback, FALLBACK_MODEL_NAME) } to FALLBACK_MODEL_NAME
    }

    private fun formatFriendlyError(e: Exception): String {
        val raw = e.localizedMessage?.takeIf { it.isNotBlank() } ?: "Could not generate personalized tips."
        return when {
            raw.contains("app check", ignoreCase = true) || raw.contains("403") ->
                "App Check verification failed on this build. Open AI Diagnostics to inspect status, or verify internet access. ($raw)"
            e is QuotaExceededException || raw.contains("429") || raw.contains("quota", ignoreCase = true) ->
                "Built-in Gemini is temporarily busy (rate limit). Wait a moment and tap Retry."
            else -> raw
        }
    }

    /** Builds a factual, compact summary of real user logs for the prompt. Never invents missing entries. */
    fun buildUserLogsContext(
        data: AppDataSnapshot,
        gym: GymStoreData,
        focus: TipFocus,
        today: String = DateUtils.todayStr()
    ): String {
        val days7 = DateUtils.lastNDays(7, today).toSet()
        val days30 = DateUtils.lastNDays(30, today).toSet()

        val sortedWeights = data.weightLogs.sortedBy { it.date }
        val latestWeight = sortedWeights.lastOrNull()?.weight ?: data.bodyStats?.currentWeight ?: 0.0
        val targetWeight = data.bodyStats?.targetWeight ?: 0.0
        val weights7 = sortedWeights.filter { it.date in days7 }
        val weights30 = sortedWeights.filter { it.date in days30 }
        val delta7 = if (weights7.size >= 2) weights7.last().weight - weights7.first().weight else null
        val delta30 = if (weights30.size >= 2) weights30.last().weight - weights30.first().weight else null

        val bs = data.bodyStats
        val bmi = if (bs != null && latestWeight > 0 && bs.height > 0) {
            HealthCalculations.calculateBMI(latestWeight, bs.height)
        } else 0.0

        val todayFoods = data.foodLogs.filter { it.date == today }
        val eatenToday = todayFoods.sumOf { it.calories }.roundToInt()
        val proteinToday = todayFoods.sumOf { it.protein }.roundToInt()
        val carbsToday = todayFoods.sumOf { it.carbs }.roundToInt()
        val fatToday = todayFoods.sumOf { it.fat }.roundToInt()
        val recentMeals = todayFoods.takeLast(6).joinToString(", ") { "${it.foodName} (${it.calories.roundToInt()} kcal)" }
            .ifBlank { "None logged today" }

        val foods7ByDay = data.foodLogs.filter { it.date in days7 }.groupBy { it.date }
        val avgCal7 = if (foods7ByDay.isNotEmpty()) {
            foods7ByDay.values.map { list -> list.sumOf { it.calories } }.average().roundToInt()
        } else null
        val avgProt7 = if (foods7ByDay.isNotEmpty()) {
            foods7ByDay.values.map { list -> list.sumOf { it.protein } }.average().roundToInt()
        } else null

        val waterToday = data.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl }
        val waterGoal = data.dailyGoals?.waterGoalMl ?: 2500
        val calorieGoal = data.dailyGoals?.calorieGoal ?: 2000
        val stepGoal = data.dailyGoals?.stepGoal ?: 8000
        val sleepGoal = data.dailyGoals?.sleepGoalHours ?: 8.0

        val sleepToday = data.sleepLogs.lastOrNull { it.date == today }
        val sleep7 = data.sleepLogs.filter { it.date in days7 }
        val avgSleep7 = if (sleep7.isNotEmpty()) sleep7.map { it.totalHours }.average() else null

        val todayWorkouts = data.workoutLogs.filter { it.date == today }
        val gymBurnToday = todayWorkouts.filter { HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
        val cardioBurnToday = todayWorkouts.filterNot { HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
        val stepBurnToday = HealthCalculations.stepsToCalories(data.todaySteps, if (latestWeight > 0) latestWeight else 70.0)

        val workouts7 = data.workoutLogs.filter { it.date in days7 }
        val gymSetsToday = gym.sets.filter { it.date == today }
        val gymSets7 = gym.sets.filter { it.date in days7 }
        val recentMuscles7 = gymSets7.map { it.muscle }.filter { it.isNotBlank() }.distinct().take(6).joinToString(", ")

        val latestVital = data.vitalsLogs.lastOrNull()
        val vitalsText = latestVital?.let { v ->
            buildList {
                v.heartRateResting?.let { add("Resting HR $it bpm") }
                if (v.bpSystolic != null && v.bpDiastolic != null) add("BP ${v.bpSystolic}/${v.bpDiastolic}")
                v.spo2?.let { add("SpO2 $it%") }
                v.bloodGlucose?.let { add("Glucose $it mg/dL") }
            }.joinToString(", ")
        }.orEmpty().ifBlank { "None logged" }

        val conds = data.healthConditions?.summaryList()?.joinToString(", ").orEmpty().ifBlank { "None reported" }
        val targetDeltaText = if (latestWeight > 0 && targetWeight > 0) {
            val diff = latestWeight - targetWeight
            if (abs(diff) < 0.05) "At target"
            else if (diff > 0) "${"%.1f".format(diff)} kg above target"
            else "${"%.1f".format(abs(diff))} kg below target"
        } else "No target set"

        return buildString {
            appendLine("REQUESTED FOCUS: ${focus.label} — ${focus.promptDirective}")
            appendLine("TODAY'S DATE: $today")
            appendLine("USER PROFILE:")
            appendLine("- Age: ${data.user?.age ?: "N/A"}, Gender: ${data.user?.gender ?: "N/A"}")
            appendLine("- Height: ${bs?.height?.takeIf { it > 0 }?.let { "${it.roundToInt()} cm" } ?: "Not set"}")
            appendLine("- Current Weight: ${if (latestWeight > 0) "${"%.1f".format(latestWeight)} kg" else "Not logged"}")
            appendLine("- Target Weight: ${if (targetWeight > 0) "${"%.1f".format(targetWeight)} kg ($targetDeltaText)" else "Not set"}")
            appendLine("- BMI: ${if (bmi > 0) "${"%.1f".format(bmi)} (${HealthCalculations.getBMICategory(bmi)})" else "N/A"}")
            appendLine("- Goal: ${data.lifestyle?.goal ?: "Not set"} | Activity: ${data.lifestyle?.activityLevel ?: "Not set"} | Diet: ${data.lifestyle?.dietaryPreference ?: "Not set"}")
            appendLine("- Health Conditions: $conds")
            appendLine("WEIGHT TREND:")
            appendLine("- Total weigh-ins logged: ${sortedWeights.size}")
            appendLine("- 7-day change: ${delta7?.let { "${"%+.2f".format(it)} kg (${weights7.size} entries)" } ?: "Insufficient data"}")
            appendLine("- 30-day change: ${delta30?.let { "${"%+.2f".format(it)} kg (${weights30.size} entries)" } ?: "Insufficient data"}")
            appendLine("NUTRITION:")
            appendLine("- Today: $eatenToday / $calorieGoal kcal (Protein ${proteinToday}g, Carbs ${carbsToday}g, Fat ${fatToday}g)")
            appendLine("- Today's Meals: $recentMeals")
            appendLine("- 7-day Avg (${foods7ByDay.size} logged days): ${avgCal7?.let { "$it kcal/day" } ?: "No logs"}, Protein ${avgProt7?.let { "${it}g/day" } ?: "N/A"}")
            appendLine("ACTIVITY & GYM:")
            appendLine("- Steps today: ${data.todaySteps} / $stepGoal (est. $stepBurnToday kcal)")
            appendLine("- Active burn today: Gym $gymBurnToday kcal, Cardio $cardioBurnToday kcal")
            appendLine("- Gym today: ${if (gymSetsToday.isNotEmpty()) "${gymSetsToday.size} sets (${gymSetsToday.map { it.muscle }.distinct().joinToString(", ")})" else "None logged today"}")
            appendLine("- Last 7 days: ${workouts7.size} workout logs, ${gymSets7.size} gym sets${if (recentMuscles7.isNotBlank()) " [$recentMuscles7]" else ""}")
            appendLine("HYDRATION, SLEEP & VITALS:")
            appendLine("- Water today: $waterToday ml / $waterGoal ml")
            appendLine("- Sleep today: ${sleepToday?.let { "${"%.1f".format(it.totalHours)} h (score ${it.quality}/100)" } ?: "Not logged today"} (goal ${"%.1f".format(sleepGoal)} h)")
            appendLine("- 7-day avg sleep: ${avgSleep7?.let { "${"%.1f".format(it)} h across ${sleep7.size} nights" } ?: "No logs"}")
            appendLine("- Latest Vitals: $vitalsText")
            appendLine("- Current Logging Streak: ${data.streaks.currentStreak} days")
            appendLine()
            appendLine("Return 3 to 5 concise, high-impact, personalized tips as raw JSON matching the schema.")
        }.trimEnd()
    }

    /** Parses the structured JSON response directly without regex or markdown fence stripping. */
    internal fun parseTipsResponse(
        rawJson: String,
        focus: TipFocus,
        modelUsed: String,
        generatedAtLabel: String
    ): Result<PersonalizedTipsResult> = runCatching {
        val obj = JSONObject(rawJson)
        val headline = obj.getString("headline").trim()
        val summary = obj.optString("summary", "").trim()
        require(headline.isNotEmpty()) { "Missing 'headline' in AI response." }

        val tipsArr = obj.getJSONArray("tips")
        val tips = buildList {
            for (i in 0 until tipsArr.length()) {
                val item = tipsArr.optJSONObject(i) ?: continue
                val title = item.optString("title", "").trim()
                val body = item.optString("body", "").trim()
                if (title.isEmpty() || body.isEmpty()) continue
                val category = when (item.optString("category", "").trim().lowercase()) {
                    "nutrition" -> TipCategory.NUTRITION
                    "workout" -> TipCategory.WORKOUT
                    "weight" -> TipCategory.WEIGHT
                    "hydration" -> TipCategory.HYDRATION
                    "recovery" -> TipCategory.RECOVERY
                    else -> TipCategory.WEIGHT
                }
                val priority = when (item.optString("priority", "").trim().lowercase()) {
                    "high" -> TipPriority.HIGH
                    "low" -> TipPriority.LOW
                    else -> TipPriority.MEDIUM
                }
                val metric = item.optString("metricHighlight", "").trim()
                val rawRoute = item.optString("actionRoute", "").trim().lowercase()
                val safeRoute = if (rawRoute in ALLOWED_ACTION_ROUTES) rawRoute else ""
                val rawLabel = item.optString("actionLabel", "").trim()
                val safeLabel = if (safeRoute.isNotEmpty()) rawLabel else ""
                add(
                    PersonalizedTip(
                        title = title,
                        body = body,
                        category = category,
                        priority = priority,
                        metricHighlight = metric,
                        actionLabel = safeLabel,
                        actionRoute = safeRoute
                    )
                )
            }
        }
        require(tips.isNotEmpty()) { "AI response did not include any usable tips." }
        val disclaimer = obj.optString("disclaimer", "").trim()
            .ifBlank { "For general wellness and fitness guidance only — not medical advice." }

        PersonalizedTipsResult(
            headline = headline,
            summary = summary,
            tips = tips.take(5),
            focus = focus,
            modelUsed = modelUsed,
            generatedAtLabel = generatedAtLabel,
            disclaimer = disclaimer
        )
    }

    /** Generates real personalized tips via Firebase AI Logic streaming + structured JSON schema. */
    suspend fun generateTips(
        data: AppDataSnapshot,
        gym: GymStoreData,
        focus: TipFocus,
        generatedAtLabel: String
    ): Result<PersonalizedTipsResult> {
        val prompt = buildUserLogsContext(data, gym, focus)
        return try {
            val (rawJson, modelUsed) = runWithFallback(primaryTipsModel, fallbackTipsModel) { model, _ ->
                val buffer = StringBuilder()
                model.generateContentStream(prompt).collect { chunk ->
                    val delta = chunk.text
                    if (!delta.isNullOrEmpty()) {
                        buffer.append(delta)
                    }
                }
                buffer.toString().trim()
            }
            if (rawJson.isBlank()) {
                return Result.failure(IllegalStateException("Built-in Gemini returned an empty tips response."))
            }
            parseTipsResponse(
                rawJson = rawJson,
                focus = focus,
                modelUsed = modelUsed,
                generatedAtLabel = generatedAtLabel
            ).onFailure { err ->
                Log.e(TAG, "Failed to parse tips JSON", err)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Tips generation timed out after fallback attempt", e)
            Result.failure(IllegalStateException("Tips generation timed out. Check your internet and try again.", e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Tips generation failed", e)
            Result.failure(IllegalStateException(formatFriendlyError(e), e))
        }
    }
}
