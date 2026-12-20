package com.scorpioproductions.weightpro.data

import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import kotlin.math.roundToInt

/**
 * Generates a realistic, internally consistent 14-day demo dataset using
 * Weight Pro's exact HealthCalculations formulas so every ring, chart, PR,
 * muscle heatmap, calorie burn total, streak, and readiness score works end-to-end.
 *
 * Only invoked when the user explicitly taps "Try Demo Data" or "Load Demo Data".
 */
object DemoDataGenerator {

    data class DemoBundle(
        val snapshot: AppDataSnapshot,
        val gym: GymStoreData
    )

    fun create(today: String = DateUtils.todayStr()): DemoBundle {
        val bodyWeightStart = 78.4
        val bodyWeightNow = 76.2
        val targetWeight = 71.0
        val heightCm = 176.0
        val age = 27
        val gender = "Male"
        val activity = "Moderate"
        val bmr = HealthCalculations.calculateBMR(bodyWeightNow, heightCm, age, gender)
        val tdee = HealthCalculations.calculateTDEE(bmr, activity)
        val calGoal = HealthCalculations.adjustCalorieGoalForGoal(tdee, "Lose Weight")
        val waterGoal = HealthCalculations.calculateWaterGoal(bodyWeightNow, 45)

        val user = User(
            id = "demo_user_01",
            email = "demo@weightpro.app",
            name = "Aarav Sharma",
            age = age,
            gender = gender,
            createdAt = "${DateUtils.addDays(today, -20)}T08:00:00.000Z",
            updatedAt = DateUtils.nowIso(),
            isOnboarded = true
        )

        val days14 = DateUtils.lastNDays(14, today)

        // 1. Weight logs trending smoothly from 78.4 -> 76.2 kg
        val weightOffsets = listOf(0.0, -0.1, -0.3, -0.2, -0.5, -0.6, -0.9, -1.0, -1.2, -1.1, -1.5, -1.7, -2.0, -2.2)
        val weightLogs = days14.mapIndexed { i, d ->
            val w = ((bodyWeightStart + weightOffsets[i]) * 10.0).roundToInt() / 10.0
            val bf = (21.6 - i * 0.12).let { (it * 10.0).roundToInt() / 10.0 }
            WeightLog(
                id = "demo_wt_$i",
                date = d,
                weight = w,
                bodyFat = if (i % 3 == 0 || i == 13) bf else null,
                notes = when (i) {
                    0 -> "Demo starting weigh-in"
                    6 -> "Down ~1 kg!"
                    13 -> "Feeling leaner"
                    else -> null
                }
            )
        }

        val measurements = listOf(
            BodyMeasurements("demo_meas_0", days14[0], waist = 88.0, chest = 100.0, arms = 35.5, thighs = 56.0, neck = 38.0),
            BodyMeasurements("demo_meas_1", days14[13], waist = 85.5, chest = 101.0, arms = 36.2, thighs = 56.5, neck = 38.0)
        )

        // 2. Hydration logs (varying around 2.1L–3.2L)
        val hydrationLogs = mutableListOf<HydrationLog>()
        val waterSchedules = listOf(
            listOf(500 to "07:30", 500 to "10:15", 500 to "13:30", 500 to "17:15", 500 to "20:00"),
            listOf(400 to "08:00", 500 to "11:00", 500 to "14:00", 750 to "18:00", 400 to "21:00")
        )
        days14.forEachIndexed { i, d ->
            val sched = waterSchedules[i % waterSchedules.size]
            val items = if (i == 13) sched.take(5) else sched.take(if (i % 4 == 0) 4 else 5)
            items.forEachIndexed { j, (ml, time) ->
                hydrationLogs.add(HydrationLog("demo_h_${i}_$j", d, ml, time))
            }
        }

        // 3. Sleep logs with realistic stages & calculated quality scores
        val sleepData = listOf(
            Triple(7.2, 1.4, 1.6), Triple(6.8, 1.1, 1.4), Triple(7.8, 1.6, 1.9), Triple(7.5, 1.5, 1.7),
            Triple(6.4, 1.0, 1.3), Triple(8.1, 1.8, 2.0), Triple(7.9, 1.6, 1.8), Triple(7.0, 1.3, 1.5),
            Triple(7.6, 1.5, 1.8), Triple(6.9, 1.2, 1.5), Triple(7.4, 1.5, 1.7), Triple(8.0, 1.7, 1.9),
            Triple(7.3, 1.4, 1.6), Triple(7.7, 1.6, 1.9)
        )
        val sleepLogs = days14.mapIndexed { i, d ->
            val (tot, deep, rem) = sleepData[i]
            val awake = if (i % 3 == 0) 0.2 else 0.4
            val light = ((tot - deep - rem - awake).coerceAtLeast(0.0) * 10.0).roundToInt() / 10.0
            SleepLog(
                id = "demo_sl_$i",
                date = d,
                totalHours = tot,
                deepHours = deep,
                remHours = rem,
                lightHours = light,
                awakeHours = awake,
                quality = HealthCalculations.calculateSleepQuality(tot, deep, rem, awake),
                bedtime = if (tot >= 7.8) "22:45" else "23:15",
                wakeTime = "06:30"
            )
        }

        // 4. Food logs (14 days of realistic Indian meals)
        val foodLogs = mutableListOf<FoodLogEntry>()
        data class DemoMeal(val meal: String, val name: String, val qty: Double, val unit: String, val cal: Double, val p: Double, val c: Double, val f: Double)
        val dayTemplates = listOf(
            listOf(
                DemoMeal("Breakfast", "Poha with Peanuts & Boiled Eggs", 280.0, "g", 430.0, 21.0, 52.0, 14.0),
                DemoMeal("Lunch", "Dal Tadka, 2 Chapati & Chicken Curry", 420.0, "g", 660.0, 44.0, 68.0, 22.0),
                DemoMeal("Snacks", "Whey Protein Shake & Banana", 1.0, "pieces", 240.0, 26.0, 27.0, 2.5),
                DemoMeal("Dinner", "Paneer Bhurji & 2 Multigrain Roti", 320.0, "g", 540.0, 29.0, 46.0, 26.0)
            ),
            listOf(
                DemoMeal("Breakfast", "3 Idli, Sambar & 2 Egg Whites", 310.0, "g", 390.0, 20.0, 64.0, 5.5),
                DemoMeal("Lunch", "Rajma Chawal & Cucumber Salad", 440.0, "g", 610.0, 22.0, 96.0, 13.0),
                DemoMeal("Snacks", "Greek Yogurt & Roasted Almonds", 180.0, "g", 265.0, 19.0, 14.0, 14.0),
                DemoMeal("Dinner", "Grilled Chicken Breast, Dal & Roti", 360.0, "g", 590.0, 52.0, 48.0, 18.0)
            ),
            listOf(
                DemoMeal("Breakfast", "Oats with Milk, Chia & Whey", 320.0, "g", 460.0, 34.0, 54.0, 10.5),
                DemoMeal("Lunch", "Fish Curry, Steamed Rice & Greens", 400.0, "g", 620.0, 38.0, 70.0, 20.0),
                DemoMeal("Snacks", "Sprouts Chaat with Lemon", 160.0, "g", 185.0, 12.0, 28.0, 2.0),
                DemoMeal("Dinner", "Egg Curry (3 eggs) & 2 Jowar Roti", 340.0, "g", 525.0, 28.0, 48.0, 24.0)
            )
        )
        days14.forEachIndexed { i, d ->
            val meals = dayTemplates[i % dayTemplates.size]
            val items = if (i == 13) meals.take(3) else meals
            items.forEachIndexed { j, m ->
                foodLogs.add(
                    FoodLogEntry(
                        id = "demo_food_${i}_$j",
                        date = d,
                        meal = m.meal,
                        foodId = "demo_${m.meal.lowercase()}_$j",
                        foodName = m.name,
                        quantity = m.qty,
                        unit = m.unit,
                        calories = m.cal,
                        protein = m.p,
                        carbs = m.c,
                        fat = m.f,
                        timestamp = "${d}T12:00:00.000Z"
                    )
                )
            }
        }

        // 5. Realistic Gym workouts over last 14 days (including TODAY!) with progressive overload & exact calories
        val gymSets = mutableListOf<StrengthSet>()
        var setCounter = 0
        fun addSet(date: String, ex: String, muscle: String, type: String, w: Double, reps: Int, rpe: Double?, bw: Boolean = false) {
            val mins = HealthCalculations.estimateStrengthSetMinutes(type, reps, rpe)
            val cals = HealthCalculations.calculateStrengthSetCalories(bodyWeightNow, muscle, type, reps, rpe, mins)
            val hh = 17 + (setCounter / 15) % 2
            val mm = (setCounter * 3) % 60
            gymSets.add(
                StrengthSet(
                    id = "demo_set_${setCounter++}",
                    date = date,
                    exercise = ex,
                    muscle = muscle,
                    setType = type,
                    weight = if (bw) 0.0 else w,
                    reps = reps,
                    rpe = rpe,
                    rir = rpe?.let { (10.0 - it).roundToInt().coerceAtLeast(0) },
                    bodyweight = bw,
                    minutes = mins,
                    calories = cals,
                    timestamp = "${date}T${"%02d".format(hh)}:${"%02d".format(mm)}:00.000Z"
                )
            )
        }

        // Push Day 1 (day 1)
        val p1 = days14[1]
        addSet(p1, "Bench Press", "Chest", "warmup", 40.0, 12, null)
        addSet(p1, "Bench Press", "Chest", "working", 65.0, 8, 8.0)
        addSet(p1, "Bench Press", "Chest", "working", 67.5, 8, 8.5)
        addSet(p1, "Overhead Press", "Shoulders", "working", 40.0, 8, 8.0)
        addSet(p1, "Overhead Press", "Shoulders", "working", 42.5, 7, 8.5)
        addSet(p1, "Lateral Raise", "Shoulders", "drop", 10.0, 15, 9.0)
        addSet(p1, "Triceps Pushdown", "Triceps", "working", 25.0, 12, 8.0)

        // Pull Day 1 (day 3)
        val pl1 = days14[3]
        addSet(pl1, "Deadlift", "Back", "warmup", 60.0, 8, null)
        addSet(pl1, "Deadlift", "Back", "working", 100.0, 5, 8.0)
        addSet(pl1, "Deadlift", "Back", "working", 105.0, 5, 8.5)
        addSet(pl1, "Pull-ups", "Back", "working", 0.0, 9, 8.0, bw = true)
        addSet(pl1, "Barbell Row", "Back", "working", 60.0, 10, 8.0)
        addSet(pl1, "Barbell Curl", "Biceps", "working", 25.0, 12, 8.5)

        // Legs Day 1 (day 5)
        val l1 = days14[5]
        addSet(l1, "Squat", "Legs", "warmup", 50.0, 10, null)
        addSet(l1, "Squat", "Legs", "working", 85.0, 8, 8.0)
        addSet(l1, "Squat", "Legs", "working", 90.0, 6, 9.0)
        addSet(l1, "Romanian Deadlift", "Legs", "working", 70.0, 10, 8.0)
        addSet(l1, "Leg Press", "Legs", "working", 140.0, 12, 8.5)
        addSet(l1, "Calf Raise", "Legs", "working", 45.0, 15, 8.0)

        // Push Day 2 (day 7) — PR bump!
        val p2 = days14[7]
        addSet(p2, "Bench Press", "Chest", "warmup", 45.0, 10, null)
        addSet(p2, "Bench Press", "Chest", "working", 70.0, 8, 8.5)
        addSet(p2, "Bench Press", "Chest", "working", 72.5, 6, 9.0)
        addSet(p2, "Incline Bench Press", "Chest", "working", 55.0, 10, 8.0)
        addSet(p2, "Overhead Press", "Shoulders", "working", 45.0, 8, 8.5)
        addSet(p2, "Triceps Pushdown", "Triceps", "superset", 27.5, 12, 8.5)

        // Pull Day 2 (day 9)
        val pl2 = days14[9]
        addSet(pl2, "Deadlift", "Back", "warmup", 70.0, 6, null)
        addSet(pl2, "Deadlift", "Back", "working", 110.0, 5, 9.0)
        addSet(pl2, "Pull-ups", "Back", "working", 0.0, 11, 8.5, bw = true)
        addSet(pl2, "Lat Pulldown", "Back", "working", 55.0, 10, 8.0)
        addSet(pl2, "Seated Cable Row", "Back", "working", 55.0, 12, 8.0)
        addSet(pl2, "Hammer Curl", "Biceps", "working", 14.0, 12, 8.5)

        // Legs Day 2 (day 11)
        val l2 = days14[11]
        addSet(l2, "Squat", "Legs", "warmup", 60.0, 8, null)
        addSet(l2, "Squat", "Legs", "working", 95.0, 6, 8.5)
        addSet(l2, "Hip Thrust", "Glutes", "working", 90.0, 10, 8.0)
        addSet(l2, "Leg Extension", "Legs", "drop", 50.0, 14, 9.0)
        addSet(l2, "Leg Curl", "Legs", "working", 40.0, 12, 8.0)
        addSet(l2, "Plank", "Core", "working", 0.0, 60, 8.0, bw = true)

        // Today's Push/Upper Session (day 13 = today!)
        val pt = days14[13]
        addSet(pt, "Bench Press", "Chest", "warmup", 45.0, 10, null)
        addSet(pt, "Bench Press", "Chest", "working", 72.5, 8, 8.5)
        addSet(pt, "Bench Press", "Chest", "working", 75.0, 5, 9.0)
        addSet(pt, "Incline Bench Press", "Chest", "working", 57.5, 10, 8.0)
        addSet(pt, "Barbell Row", "Back", "working", 65.0, 10, 8.0)
        addSet(pt, "Lateral Raise", "Shoulders", "superset", 12.0, 14, 8.5)
        addSet(pt, "Triceps Pushdown", "Triceps", "working", 30.0, 12, 8.5)

        // Sync every gym date into WorkoutLog automatically (matches MainViewModel.syncDailyGymWorkout)
        val workoutLogs = mutableListOf<WorkoutLog>()
        gymSets.groupBy { it.date }.forEach { (date, setsOnDay) ->
            val working = setsOnDay.filter { it.setType != "warmup" }
            if (setsOnDay.isNotEmpty()) {
                val mins = setsOnDay.sumOf { it.minutes }
                val cals = setsOnDay.sumOf { it.calories }
                val names = working.ifEmpty { setsOnDay }.map { it.exercise }.distinct().joinToString(", ")
                workoutLogs.add(
                    WorkoutLog(
                        id = "gym-$date",
                        date = date,
                        type = "Strength Training",
                        durationMinutes = mins,
                        caloriesBurned = cals,
                        notes = "Gym: ${working.size} working · ${setsOnDay.size} total sets — $names (MET est.)"
                    )
                )
            }
        }

        // Add realistic Cardio workouts on non-gym days + a short warm-up walk today
        listOf(
            Triple(days14[0], "Run", 30 to 8.3),
            Triple(days14[2], "Walk", 45 to 3.5),
            Triple(days14[4], "Cycle", 35 to 6.8),
            Triple(days14[6], "Badminton", 40 to 5.5),
            Triple(days14[8], "HIIT", 20 to 8.0),
            Triple(days14[10], "Walk", 40 to 3.5),
            Triple(days14[12], "Run", 25 to 8.3),
            Triple(days14[13], "Walk", 20 to 3.5)
        ).forEachIndexed { i, (d, type, durMet) ->
            val (dur, met) = durMet
            workoutLogs.add(
                WorkoutLog(
                    id = "demo_cardio_$i",
                    date = d,
                    type = type,
                    durationMinutes = dur,
                    caloriesBurned = HealthCalculations.calculateCaloriesFromMET(met, bodyWeightNow, dur),
                    notes = if (type == "Walk") "Morning outdoor walk" else "Demo cardio session"
                )
            )
        }

        // 6. Vitals logs (last 7 days)
        val vitalsLogs = DateUtils.lastNDays(7, today).mapIndexed { i, d ->
            VitalsLog(
                id = "demo_vit_$i",
                date = d,
                timestamp = "${d}T07:15:00.000Z",
                heartRateResting = 61 - (i % 3),
                spo2 = 98 + if (i % 2 == 0) 1 else 0,
                bpSystolic = 118 + (i % 4) - 1,
                bpDiastolic = 76 + (i % 3) - 1,
                bloodGlucose = 88.0 + (i % 5),
                bloodGlucoseType = "Fasting",
                respiratoryRate = 14 + (i % 2),
                vo2Max = 43.5 + i * 0.1
            )
        }

        val gym = GymStoreData(
            sets = gymSets,
            restSeconds = 90,
            routines = defaultRoutines()
        )

        val snapshot = AppDataSnapshot(
            version = "1.6.0",
            user = user,
            account = user,
            onboardingComplete = true,
            bodyStats = BodyStats(
                height = heightCm,
                currentWeight = bodyWeightNow,
                targetWeight = targetWeight,
                targetDate = DateUtils.addDays(today, 45),
                bodyType = "Mesomorph"
            ),
            healthConditions = HealthConditions(none = true),
            lifestyle = Lifestyle(
                activityLevel = activity,
                goal = "Lose Weight",
                dietaryPreference = "Non-Veg"
            ),
            dailyGoals = DailyGoals(
                calorieGoal = calGoal,
                stepGoal = 10000,
                waterGoalMl = waterGoal,
                sleepGoalHours = 8.0,
                workoutDaysPerWeek = 5
            ),
            preferences = Preferences(),
            foodLogs = foodLogs,
            weightLogs = weightLogs,
            bodyMeasurements = measurements,
            sleepLogs = sleepLogs,
            hydrationLogs = hydrationLogs,
            workoutLogs = workoutLogs.sortedBy { it.date },
            vitalsLogs = vitalsLogs,
            streaks = StreakData(
                currentStreak = 14,
                longestStreak = 14,
                lastActiveDate = today,
                startDate = days14.first(),
                totalActiveDays = 14
            ),
            todaySteps = 8420,
            theme = "dark",
            gym = gym,
            isDemoData = true
        )

        return DemoBundle(snapshot, gym)
    }
}
