package com.scorpioproductions.weightpro.data

import kotlinx.serialization.Serializable

@Serializable
data class User(
    val id: String,
    val email: String,
    val passwordHash: String? = null,
    val passwordSalt: String? = null,
    val name: String,
    val age: Int? = null,
    val dateOfBirth: String? = null,
    val gender: String? = "Male", // "Male" | "Female" | "Other"
    val profilePhoto: String? = null,
    val securityQuestion: String? = null,
    val securityAnswer: String? = null,
    val securityAnswerSalt: String? = null,
    val createdAt: String,
    val updatedAt: String? = null,
    val isOnboarded: Boolean = false
)

@Serializable
data class BodyStats(
    val height: Double = 170.0, // cm
    val heightUnit: String = "cm", // "cm" | "ft"
    val heightFeet: Int? = null,
    val heightInches: Int? = null,
    val currentWeight: Double = 70.0, // kg
    val weightUnit: String = "kg", // "kg" | "lbs"
    val targetWeight: Double = 65.0, // kg
    val targetDate: String = "",
    val bodyType: String = "Mesomorph" // "Ectomorph" | "Mesomorph" | "Endomorph"
)

@Serializable
data class HealthConditions(
    val diabetesType1: Boolean = false,
    val diabetesType2: Boolean = false,
    val highBloodPressure: Boolean = false,
    val pcos: Boolean = false,
    val thyroidHypo: Boolean = false,
    val thyroidHyper: Boolean = false,
    val highCholesterol: Boolean = false,
    val heartCondition: Boolean = false,
    val none: Boolean = true
) {
    fun summaryList(): List<String> {
        val list = mutableListOf<String>()
        if (diabetesType1) list.add("Diabetes Type 1")
        if (diabetesType2) list.add("Diabetes Type 2")
        if (highBloodPressure) list.add("High BP")
        if (pcos) list.add("PCOS")
        if (thyroidHypo) list.add("Hypothyroid")
        if (thyroidHyper) list.add("Hyperthyroid")
        if (highCholesterol) list.add("High Cholesterol")
        if (heartCondition) list.add("Heart Condition")
        return list
    }
}

@Serializable
data class Lifestyle(
    val activityLevel: String = "Moderate", // Sedentary | Lightly Active | Moderate | Very Active | Athlete
    val goal: String = "Lose Weight", // Lose Weight | Maintain | Gain Muscle | Improve Fitness | Manage Health
    val dietaryPreference: String = "Non-Veg",
    val allergies: List<String> = emptyList()
)

@Serializable
data class DailyGoals(
    val calorieGoal: Int = 2000,
    val stepGoal: Int = 8000,
    val waterGoalMl: Int = 2500,
    val sleepGoalHours: Double = 8.0,
    val workoutDaysPerWeek: Int = 4
)

@Serializable
data class Preferences(
    val unitSystem: String = "Metric", // Metric | Imperial
    val wakeUpTime: String = "06:30",
    val sleepTime: String = "22:30",
    val notifications: Boolean = true,
    val theme: String = "Light", // Light | Dark | Auto
    val language: String = "English", // English | Hindi
    val dailyWeightPrompt: Boolean = true,
    val weightReminderTime: String = "07:00"
)

@Serializable
data class FoodItem(
    val id: String,
    val name: String,
    val category: String,
    val caloriesPer100g: Double,
    val proteinPer100g: Double,
    val carbsPer100g: Double,
    val fatPer100g: Double,
    val isPer100ml: Boolean = false,
    val healthWarnings: List<String> = emptyList(),
    val pieceGrams: Double? = null,
    val cupGrams: Double? = null,
    val tbspGrams: Double? = null,
    val density: Double? = null,
    val pieceLabel: String? = null
)

@Serializable
data class FoodLogEntry(
    val id: String,
    val date: String, // YYYY-MM-DD local
    val meal: String, // Breakfast | Lunch | Dinner | Snacks
    val foodId: String,
    val foodName: String,
    val quantity: Double,
    val unit: String, // g | ml | pieces | cups | tbsp
    val calories: Double,
    val protein: Double,
    val carbs: Double,
    val fat: Double,
    val fiber: Double? = null,
    val sugar: Double? = null,
    val sodium: Double? = null,
    val timestamp: String
)

@Serializable
data class CustomFood(
    val id: String,
    val name: String,
    val caloriesPer100g: Double,
    val proteinPer100g: Double,
    val carbsPer100g: Double,
    val fatPer100g: Double,
    val category: String = "Custom",
    val addedAt: String
) {
    fun toFoodItem(): FoodItem = FoodItem(
        id = id,
        name = name,
        category = category,
        caloriesPer100g = caloriesPer100g,
        proteinPer100g = proteinPer100g,
        carbsPer100g = carbsPer100g,
        fatPer100g = fatPer100g
    )
}

@Serializable
data class WeightLog(
    val id: String,
    val date: String,
    val weight: Double, // kg
    val bodyFat: Double? = null,
    val notes: String? = null
)

@Serializable
data class BodyMeasurements(
    val id: String,
    val date: String,
    val waist: Double? = null,
    val hip: Double? = null,
    val chest: Double? = null,
    val arms: Double? = null,
    val thighs: Double? = null,
    val neck: Double? = null
)

@Serializable
data class SleepLog(
    val id: String,
    val date: String,
    val totalHours: Double,
    val deepHours: Double = 0.0,
    val remHours: Double = 0.0,
    val lightHours: Double = 0.0,
    val awakeHours: Double = 0.0,
    val quality: Int = 0, // 0-100
    val bedtime: String = "23:00",
    val wakeTime: String = "07:00"
)

@Serializable
data class HydrationLog(
    val id: String,
    val date: String,
    val amountMl: Int,
    val timestamp: String
)

@Serializable
data class WorkoutLog(
    val id: String,
    val date: String,
    val type: String,
    val durationMinutes: Int,
    val caloriesBurned: Int,
    val steps: Int? = null,
    val distance: Double? = null,
    val heartRateAvg: Int? = null,
    val notes: String? = null
)

@Serializable
data class VitalsLog(
    val id: String,
    val date: String,
    val timestamp: String,
    val heartRateResting: Int? = null,
    val heartRateActive: Int? = null,
    val heartRateMin: Int? = null,
    val heartRateMax: Int? = null,
    val spo2: Int? = null,
    val bpSystolic: Int? = null,
    val bpDiastolic: Int? = null,
    val bloodGlucose: Double? = null,
    val bloodGlucoseType: String? = "Fasting", // Fasting | Post-meal
    val respiratoryRate: Int? = null,
    val vo2Max: Double? = null,
    val floorsClimbed: Int? = null
)

@Serializable
data class Achievement(
    val id: String,
    val type: String = "general",
    val title: String,
    val description: String,
    val icon: String,
    val earnedAt: String? = null,
    val progress: Int = 0,
    val target: Int = 1,
    val category: String = "general"
)

@Serializable
data class StreakData(
    val currentStreak: Int = 0,
    val longestStreak: Int = 0,
    val lastActiveDate: String? = null,
    val startDate: String? = null,
    val totalActiveDays: Int = 0
)

@Serializable
data class ChatMessage(
    val id: String,
    val role: String, // "user" | "assistant"
    val content: String,
    val timestamp: String,
    val isError: Boolean = false,
    val loggedSummary: List<String> = emptyList()
)

@Serializable
data class ProgressPhoto(
    val id: String,
    val date: String,
    val photoPath: String, // local file path or base64 data URL from backup
    val weight: Double? = null,
    val notes: String? = null
)

@Serializable
data class HealthConnectStatus(
    val connected: Boolean = false,
    val lastSyncAt: String? = null,
    val provider: String = "none",
    val syncEnabled: Boolean = false,
    val permissions: List<String> = emptyList()
)

@Serializable
data class ApiKeys(
    val geminiApiKey: String = "",
    val groqApiKey: String = "",
    val glmApiKey: String = "",
    val openRouterApiKey: String = ""
) {
    fun hasAnyKey(): Boolean =
        NetworkServices.sanitizeApiKey(geminiApiKey).isNotEmpty() ||
            NetworkServices.sanitizeApiKey(groqApiKey).isNotEmpty() ||
            NetworkServices.sanitizeApiKey(glmApiKey).isNotEmpty() ||
            NetworkServices.sanitizeApiKey(openRouterApiKey).isNotEmpty()
}

// ---- Gym models ----

@Serializable
data class StrengthSet(
    val id: String,
    val date: String,
    val exercise: String,
    val muscle: String,
    val setType: String = "working", // warmup | working | drop | superset
    val weight: Double = 0.0,
    val reps: Int = 0,
    val rpe: Double? = null,
    val rir: Int? = null,
    val bodyweight: Boolean = false,
    val minutes: Int = 3,
    val calories: Int = 0,
    val timestamp: String
)

@Serializable
data class ExerciseDef(
    val name: String,
    val muscle: String,
    val bodyweight: Boolean = false
)

@Serializable
data class RoutineExercise(
    val name: String,
    val muscle: String,
    val sets: Int = 3,
    val reps: String = "8-12"
)

@Serializable
data class Routine(
    val id: String,
    val name: String,
    val exercises: List<RoutineExercise>
)

@Serializable
data class GymStoreData(
    val sets: List<StrengthSet> = emptyList(),
    val restSeconds: Int = 90,
    val customExercises: List<ExerciseDef> = emptyList(),
    val routines: List<Routine> = defaultRoutines()
)

@Serializable
data class AppDataSnapshot(
    val version: String = "1.6.3",
    val exportedAt: String = "",
    val user: User? = null,
    val account: User? = null,
    val onboardingComplete: Boolean = false,
    val bodyStats: BodyStats? = null,
    val healthConditions: HealthConditions? = null,
    val lifestyle: Lifestyle? = null,
    val dailyGoals: DailyGoals? = null,
    val preferences: Preferences? = null,
    val foodLogs: List<FoodLogEntry> = emptyList(),
    val weightLogs: List<WeightLog> = emptyList(),
    val bodyMeasurements: List<BodyMeasurements> = emptyList(),
    val sleepLogs: List<SleepLog> = emptyList(),
    val hydrationLogs: List<HydrationLog> = emptyList(),
    val workoutLogs: List<WorkoutLog> = emptyList(),
    val vitalsLogs: List<VitalsLog> = emptyList(),
    val chatMessages: List<ChatMessage> = emptyList(),
    val customFoods: List<CustomFood> = emptyList(),
    val progressPhotos: List<ProgressPhoto> = emptyList(),
    val favoriteFoods: List<String> = emptyList(),
    val achievements: List<Achievement> = emptyList(),
    val streaks: StreakData = StreakData(),
    val healthConnectStatus: HealthConnectStatus = HealthConnectStatus(),
    val todaySteps: Int = 0,
    val theme: String = "light", // "light" | "dark"
    val hasSeenIntro: Boolean = false,
    val gym: GymStoreData? = null
)

// API keys are kept strictly separate so they are NEVER included in JSON backups!
@Serializable
data class BarcodeProduct(
    val name: String,
    val brand: String = "",
    val barcode: String,
    val caloriesPer100g: Double = 0.0,
    val proteinPer100g: Double = 0.0,
    val carbsPer100g: Double = 0.0,
    val fatPer100g: Double = 0.0,
    val fiberPer100g: Double = 0.0,
    val sugarPer100g: Double = 0.0,
    val sodiumPer100g: Double = 0.0,
    val servingQuantity: String = "",
    val source: String = "Open Food Facts"
)

@Serializable
data class DetectedFoodItem(
    val name: String,
    val estimatedGrams: Double = 100.0,
    val portionDescription: String = "",
    val calories: Double = 0.0,
    val protein: Double = 0.0,
    val carbs: Double = 0.0,
    val fat: Double = 0.0
)

@Serializable
data class FoodPhotoEstimate(
    val name: String,
    val description: String = "",
    val estimatedServingSize: String = "100 g",
    val estimatedServingGrams: Double = 100.0,
    val caloriesPer100g: Double = 0.0,
    val proteinPer100g: Double = 0.0,
    val carbsPer100g: Double = 0.0,
    val fatPer100g: Double = 0.0,
    val totalCalories: Double = 0.0,
    val totalProtein: Double = 0.0,
    val totalCarbs: Double = 0.0,
    val totalFat: Double = 0.0,
    val confidence: String = "medium",
    val confidenceReason: String = "",
    val cookingMethod: String = "",
    val estimatedOilTbsp: Double = 0.0,
    val items: List<DetectedFoodItem> = emptyList(),
    val ingredients: List<String> = emptyList(),
    val healthNotes: String = "",
    val isIndianFood: Boolean = false,
    val macroAdjusted: Boolean = false,
    val detectedNonFood: Boolean = false,
    val provider: String = ""
)

val GYM_MUSCLES = listOf(
    "Chest", "Back", "Shoulders", "Biceps", "Triceps",
    "Legs", "Glutes", "Core", "Full Body", "Cardio"
)

val DEFAULT_EXERCISES = listOf(
    ExerciseDef("Bench Press", "Chest"),
    ExerciseDef("Incline Bench Press", "Chest"),
    ExerciseDef("Dumbbell Press", "Chest"),
    ExerciseDef("Push-ups", "Chest", bodyweight = true),
    ExerciseDef("Cable Fly", "Chest"),
    ExerciseDef("Deadlift", "Back"),
    ExerciseDef("Barbell Row", "Back"),
    ExerciseDef("Lat Pulldown", "Back"),
    ExerciseDef("Pull-ups", "Back", bodyweight = true),
    ExerciseDef("Seated Cable Row", "Back"),
    ExerciseDef("Overhead Press", "Shoulders"),
    ExerciseDef("Lateral Raise", "Shoulders"),
    ExerciseDef("Face Pull", "Shoulders"),
    ExerciseDef("Barbell Curl", "Biceps"),
    ExerciseDef("Dumbbell Curl", "Biceps"),
    ExerciseDef("Hammer Curl", "Biceps"),
    ExerciseDef("Triceps Pushdown", "Triceps"),
    ExerciseDef("Skull Crushers", "Triceps"),
    ExerciseDef("Dips", "Triceps", bodyweight = true),
    ExerciseDef("Squat", "Legs"),
    ExerciseDef("Front Squat", "Legs"),
    ExerciseDef("Leg Press", "Legs"),
    ExerciseDef("Romanian Deadlift", "Legs"),
    ExerciseDef("Leg Extension", "Legs"),
    ExerciseDef("Leg Curl", "Legs"),
    ExerciseDef("Calf Raise", "Legs"),
    ExerciseDef("Hip Thrust", "Glutes"),
    ExerciseDef("Glute Bridge", "Glutes", bodyweight = true),
    ExerciseDef("Plank", "Core", bodyweight = true),
    ExerciseDef("Crunch", "Core", bodyweight = true),
    ExerciseDef("Hanging Leg Raise", "Core", bodyweight = true)
)

fun defaultRoutines(): List<Routine> = listOf(
    Routine(
        "ppl-push", "PPL - Push", listOf(
            RoutineExercise("Bench Press", "Chest", 4, "6-8"),
            RoutineExercise("Overhead Press", "Shoulders", 3, "8-10"),
            RoutineExercise("Incline Bench Press", "Chest", 3, "8-12"),
            RoutineExercise("Lateral Raise", "Shoulders", 3, "12-15"),
            RoutineExercise("Triceps Pushdown", "Triceps", 3, "10-15")
        )
    ),
    Routine(
        "ppl-pull", "PPL - Pull", listOf(
            RoutineExercise("Deadlift", "Back", 3, "4-6"),
            RoutineExercise("Pull-ups", "Back", 3, "6-10"),
            RoutineExercise("Barbell Row", "Back", 3, "8-10"),
            RoutineExercise("Face Pull", "Shoulders", 3, "15"),
            RoutineExercise("Barbell Curl", "Biceps", 3, "8-12")
        )
    ),
    Routine(
        "ppl-legs", "PPL - Legs", listOf(
            RoutineExercise("Squat", "Legs", 4, "5-8"),
            RoutineExercise("Romanian Deadlift", "Legs", 3, "8-10"),
            RoutineExercise("Leg Press", "Legs", 3, "10-12"),
            RoutineExercise("Leg Curl", "Legs", 3, "10-15"),
            RoutineExercise("Calf Raise", "Legs", 4, "12-15")
        )
    ),
    Routine(
        "ul-upper", "Upper / Lower - Upper", listOf(
            RoutineExercise("Bench Press", "Chest", 4, "6-8"),
            RoutineExercise("Barbell Row", "Back", 4, "6-8"),
            RoutineExercise("Overhead Press", "Shoulders", 3, "8-10"),
            RoutineExercise("Lat Pulldown", "Back", 3, "10-12"),
            RoutineExercise("Dumbbell Curl", "Biceps", 3, "10-12"),
            RoutineExercise("Triceps Pushdown", "Triceps", 3, "10-12")
        )
    ),
    Routine(
        "ul-lower", "Upper / Lower - Lower", listOf(
            RoutineExercise("Squat", "Legs", 4, "5-8"),
            RoutineExercise("Romanian Deadlift", "Legs", 3, "8-10"),
            RoutineExercise("Leg Press", "Legs", 3, "10-12"),
            RoutineExercise("Leg Curl", "Legs", 3, "10-12"),
            RoutineExercise("Hip Thrust", "Glutes", 3, "8-12"),
            RoutineExercise("Calf Raise", "Legs", 4, "12-15")
        )
    ),
    Routine(
        "full-body", "Full Body", listOf(
            RoutineExercise("Squat", "Legs", 3, "6-8"),
            RoutineExercise("Bench Press", "Chest", 3, "6-8"),
            RoutineExercise("Barbell Row", "Back", 3, "8-10"),
            RoutineExercise("Overhead Press", "Shoulders", 3, "8-10"),
            RoutineExercise("Plank", "Core", 3, "45-60s")
        )
    )
)
