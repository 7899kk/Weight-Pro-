package com.scorpioproductions.weightpro.viewmodel

import android.app.Application
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.scorpioproductions.weightpro.data.Achievement
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.data.AppRepository
import com.scorpioproductions.weightpro.data.BarcodeProduct
import com.scorpioproductions.weightpro.data.BodyMeasurements
import com.scorpioproductions.weightpro.data.BodyStats
import com.scorpioproductions.weightpro.data.ChatMessage
import com.scorpioproductions.weightpro.data.CustomFood
import com.scorpioproductions.weightpro.data.DailyGoals
import com.scorpioproductions.weightpro.data.ExerciseDef
import com.scorpioproductions.weightpro.data.FoodItem
import com.scorpioproductions.weightpro.data.FoodLogEntry
import com.scorpioproductions.weightpro.data.FoodPhotoEstimate
import com.scorpioproductions.weightpro.data.GymStoreData
import com.scorpioproductions.weightpro.data.HealthConditions
import com.scorpioproductions.weightpro.data.HealthConnectManager
import com.scorpioproductions.weightpro.data.HealthConnectStatus
import com.scorpioproductions.weightpro.data.HydrationLog
import com.scorpioproductions.weightpro.data.Lifestyle
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.data.Preferences
import com.scorpioproductions.weightpro.data.ProgressPhoto
import com.scorpioproductions.weightpro.data.Routine
import com.scorpioproductions.weightpro.data.RoutineExercise
import com.scorpioproductions.weightpro.data.SleepLog
import com.scorpioproductions.weightpro.data.StreakData
import com.scorpioproductions.weightpro.data.StrengthSet
import com.scorpioproductions.weightpro.data.User
import com.scorpioproductions.weightpro.data.VitalsLog
import com.scorpioproductions.weightpro.data.WeightLog
import com.scorpioproductions.weightpro.data.WorkoutLog
import com.scorpioproductions.weightpro.domain.AuthCrypto
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.FoodPortions
import com.scorpioproductions.weightpro.domain.HealthCalculations
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import android.graphics.Bitmap
import java.util.UUID
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

data class AppUiState(
    val initialized: Boolean = false,
    val splashDone: Boolean = false,
    val data: AppDataSnapshot = AppDataSnapshot(),
    val gym: GymStoreData = GymStoreData(),
    val foodDatabase: List<FoodItem> = emptyList(),
    val apiKeys: ApiKeys = ApiKeys(),
    val toastMessage: String? = null,
    // Rest timer (clock-based, survives backgrounding)
    val restEndEpochMs: Long = 0L,
    val restSecondsLeft: Int = 0,
    // Transient AI / barcode states
    val aiLoading: Boolean = false,
    val barcodeLoading: Boolean = false,
    val barcodeError: String? = null,
    val barcodeResult: BarcodeProduct? = null,
    val photoLoading: Boolean = false,
    val photoError: String? = null,
    val photoResult: FoodPhotoEstimate? = null,
    val photoPreviewUri: Uri? = null,
    val photoPreviewBitmap: Bitmap? = null,
    val photoUserHint: String = "",
    // Health Connect live state
    val hcAvailability: HealthConnectManager.Availability = HealthConnectManager.Availability.UNAVAILABLE,
    val hcGrantedPermissions: Set<String> = emptySet(),
    val hcSyncing: Boolean = false,
    val hcLastSyncMessage: String? = null
) {
    val isAuthenticated: Boolean get() = data.user != null
    val onboardingComplete: Boolean get() = data.onboardingComplete
    val isDarkTheme: Boolean get() = data.theme == "dark"
    val bodyWeightKg: Double get() = data.bodyStats?.currentWeight?.takeIf { it > 0 } ?: 70.0
    val hcConnected: Boolean get() = hcGrantedPermissions.isNotEmpty()
}

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val repo = AppRepository(application.applicationContext)
    private val _state = MutableStateFlow(AppUiState())
    val state: StateFlow<AppUiState> = _state.asStateFlow()
    private var restTimerJob: Job? = null

    init {
        viewModelScope.launch {
            // Fast critical path: load only lightweight user snapshot, keys & timer first so the UI paints immediately.
            val snapshotDeferred = async(Dispatchers.IO) { repo.loadSnapshot() }
            val keysDeferred = async(Dispatchers.IO) { repo.loadApiKeys() }
            val restEndDeferred = async(Dispatchers.IO) { repo.getRestEndEpochMs() }
            val foodsDeferred = async(Dispatchers.IO) { repo.loadFoodDatabase() }
            val gymDeferred = async(Dispatchers.IO) { repo.loadGymData() }

            val snapshot = snapshotDeferred.await()
            val keys = keysDeferred.await()
            val restEnd = restEndDeferred.await()
            _state.update {
                it.copy(
                    initialized = true,
                    splashDone = true,
                    data = snapshot,
                    apiKeys = keys,
                    restEndEpochMs = if (restEnd > System.currentTimeMillis()) restEnd else 0L
                )
            }
            if (restEnd > System.currentTimeMillis()) {
                startTimerTickLoop()
            }

            // Populate food database and gym logs asynchronously without blocking startup frame 0.
            launch {
                val gym = gymDeferred.await()
                _state.update { it.copy(gym = gym) }
            }
            launch {
                val foods = foodsDeferred.await()
                _state.update { it.copy(foodDatabase = foods) }
            }
            // Defer Health Connect binder IPC until after initial screen draws smoothly.
            launch {
                delay(350)
                refreshHealthConnectStatus()
            }
        }
    }

    private fun uid(): String = UUID.randomUUID().toString().take(12)

    fun showMessage(msg: String) {
        _state.update { it.copy(toastMessage = msg) }
    }

    fun clearMessage() {
        _state.update { it.copy(toastMessage = null) }
    }

    private fun persist(transform: (AppDataSnapshot) -> AppDataSnapshot) {
        var nextSnapshot: AppDataSnapshot? = null
        _state.update { cur ->
            val updated = transform(cur.data)
            nextSnapshot = updated
            cur.copy(data = updated)
        }
        nextSnapshot?.let { snap ->
            viewModelScope.launch {
                val ok = repo.saveSnapshot(snap)
                if (!ok) showMessage("Could not save data. Storage may be full.")
            }
        }
    }

    private fun persistGym(transform: (GymStoreData) -> GymStoreData) {
        var nextGym: GymStoreData? = null
        _state.update { cur ->
            val updated = transform(cur.gym)
            nextGym = updated
            cur.copy(gym = updated)
        }
        nextGym?.let { g ->
            viewModelScope.launch { repo.saveGymData(g) }
        }
    }

    // ---- Auth ----
    fun login(email: String, password: String): String? {
        val cleanEmail = email.trim().lowercase()
        val stored = _state.value.data.user ?: _state.value.data.account
            ?: return "No account on this phone yet. Please sign up first."
        if (stored.email.trim().lowercase() != cleanEmail) {
            return "No account with this email on this phone."
        }
        if (stored.passwordHash != null) {
            val computed = AuthCrypto.hashPassword(password, stored.passwordSalt ?: "")
            if (computed != stored.passwordHash) return "Wrong password. Please try again."
        }
        persist { it.copy(user = stored, account = stored) }
        return null
    }

    fun signup(name: String, email: String, password: String): String? {
        val cleanName = name.trim()
        val cleanEmail = email.trim().lowercase()
        if (cleanName.isBlank()) return "Enter your name."
        if (!cleanEmail.contains("@") || !cleanEmail.contains(".")) return "Enter a valid email address."
        if (password.length < 6) return "Password must be at least 6 characters."
        val salt = AuthCrypto.randomSalt()
        val user = User(
            id = uid(),
            email = cleanEmail,
            passwordHash = AuthCrypto.hashPassword(password, salt),
            passwordSalt = salt,
            name = cleanName,
            createdAt = DateUtils.nowIso()
        )
        persist { it.copy(user = user, account = user, onboardingComplete = false) }
        return null
    }

    fun logout() {
        persist { cur -> cur.copy(account = cur.user ?: cur.account, user = null) }
    }

    fun updateUserProfile(name: String, age: Int?, gender: String) {
        persist { cur ->
            val u = cur.user ?: return@persist cur
            val updated = u.copy(name = name.trim().ifBlank { u.name }, age = age, gender = gender, updatedAt = DateUtils.nowIso())
            cur.copy(user = updated, account = updated)
        }
        showMessage("Profile saved.")
    }

    // ---- Onboarding ----
    fun completeOnboarding(
        age: Int,
        gender: String,
        heightCm: Double,
        currentWeightKg: Double,
        targetWeightKg: Double,
        targetDate: String,
        activityLevel: String,
        goal: String,
        dietaryPreference: String,
        conditions: HealthConditions
    ) {
        val bmr = HealthCalculations.calculateBMR(currentWeightKg, heightCm, age, gender)
        val tdee = HealthCalculations.calculateTDEE(bmr, activityLevel)
        val calorieGoal = HealthCalculations.adjustCalorieGoalForGoal(tdee, goal)
        val waterGoal = HealthCalculations.calculateWaterGoal(currentWeightKg, 0)
        val today = DateUtils.todayStr()

        persist { cur ->
            val updatedUser = cur.user?.copy(
                age = age, gender = gender, isOnboarded = true, updatedAt = DateUtils.nowIso()
            )
            val initialWeight = if (cur.weightLogs.isEmpty()) {
                listOf(WeightLog(id = uid(), date = today, weight = currentWeightKg, notes = "Starting weight"))
            } else cur.weightLogs
            cur.copy(
                user = updatedUser,
                account = updatedUser ?: cur.account,
                onboardingComplete = true,
                bodyStats = BodyStats(
                    height = heightCm,
                    currentWeight = currentWeightKg,
                    targetWeight = targetWeightKg,
                    targetDate = targetDate
                ),
                lifestyle = Lifestyle(
                    activityLevel = activityLevel,
                    goal = goal,
                    dietaryPreference = dietaryPreference
                ),
                healthConditions = conditions,
                dailyGoals = DailyGoals(
                    calorieGoal = calorieGoal,
                    stepGoal = 8000,
                    waterGoalMl = waterGoal,
                    sleepGoalHours = 8.0,
                    workoutDaysPerWeek = 4
                ),
                preferences = cur.preferences ?: Preferences(),
                weightLogs = initialWeight
            )
        }
        refreshAchievementsAndStreak()
    }

    fun updateGoalsAndTarget(
        calorieGoal: Int,
        stepGoal: Int,
        waterGoalMl: Int,
        sleepGoalHours: Double,
        heightCm: Double,
        targetWeightKg: Double,
        targetDate: String
    ) {
        persist { cur ->
            val bs = cur.bodyStats ?: BodyStats()
            cur.copy(
                dailyGoals = (cur.dailyGoals ?: DailyGoals()).copy(
                    calorieGoal = calorieGoal.coerceIn(1000, 8000),
                    stepGoal = stepGoal.coerceIn(1000, 50000),
                    waterGoalMl = waterGoalMl.coerceIn(1000, 8000),
                    sleepGoalHours = sleepGoalHours.coerceIn(4.0, 14.0)
                ),
                bodyStats = bs.copy(
                    height = heightCm.coerceIn(40.0, 275.0),
                    targetWeight = targetWeightKg.coerceIn(20.0, 400.0),
                    targetDate = targetDate
                )
            )
        }
        showMessage("Goals and target updated.")
    }

    fun setTheme(theme: String) {
        persist { it.copy(theme = theme) }
    }

    // ---- Food Logging ----
    fun logFoodItem(
        food: FoodItem,
        meal: String,
        quantity: Double,
        unit: String,
        pieceOverrideGrams: Double? = null,
        date: String = DateUtils.todayStr()
    ) {
        val nut = FoodPortions.calculateNutrition(food, quantity, unit, pieceOverrideGrams)
        val entry = FoodLogEntry(
            id = uid(),
            date = date,
            meal = meal,
            foodId = food.id,
            foodName = food.name,
            quantity = quantity,
            unit = unit,
            calories = nut.calories,
            protein = nut.protein,
            carbs = nut.carbs,
            fat = nut.fat,
            timestamp = DateUtils.nowIso()
        )
        persist { it.copy(foodLogs = it.foodLogs + entry) }
        refreshAchievementsAndStreak()
        showMessage("Added ${food.name} (${nut.calories.toInt()} kcal)")
    }

    fun logMultipleFoodItems(
        entries: List<FoodLogEntry>
    ) {
        if (entries.isEmpty()) return
        persist { it.copy(foodLogs = it.foodLogs + entries) }
        refreshAchievementsAndStreak()
        val total = entries.sumOf { it.calories }.roundToInt()
        showMessage("Logged ${entries.size} item${if (entries.size == 1) "" else "s"} ($total kcal)")
    }

    fun removeFoodLog(id: String) {
        persist { it.copy(foodLogs = it.foodLogs.filterNot { f -> f.id == id }) }
    }

    fun addCustomFood(name: String, category: String, cal: Double, p: Double, c: Double, f: Double): CustomFood? {
        if (name.isBlank() || cal < 0) return null
        val custom = CustomFood(
            id = "custom_${uid()}",
            name = name.trim(),
            category = category.ifBlank { "Custom" },
            caloriesPer100g = cal,
            proteinPer100g = p,
            carbsPer100g = c,
            fatPer100g = f,
            addedAt = DateUtils.nowIso()
        )
        persist { it.copy(customFoods = listOf(custom) + it.customFoods) }
        showMessage("Saved custom food: ${custom.name}")
        return custom
    }

    fun removeCustomFood(id: String) {
        persist { it.copy(customFoods = it.customFoods.filterNot { f -> f.id == id }) }
    }

    fun toggleFavoriteFood(foodId: String) {
        persist { cur ->
            val favs = if (foodId in cur.favoriteFoods) cur.favoriteFoods - foodId else cur.favoriteFoods + foodId
            cur.copy(favoriteFoods = favs)
        }
    }

    // ---- Barcode Lookup ----
    fun lookupBarcode(code: String) {
        viewModelScope.launch {
            _state.update { it.copy(barcodeLoading = true, barcodeError = null, barcodeResult = null) }
            when (val res = NetworkServices.lookupBarcode(code)) {
                is NetworkServices.AiResult.Success ->
                    _state.update { it.copy(barcodeLoading = false, barcodeResult = res.data) }
                is NetworkServices.AiResult.Error ->
                    _state.update { it.copy(barcodeLoading = false, barcodeError = res.message) }
            }
        }
    }

    fun clearBarcodeState() {
        _state.update { it.copy(barcodeError = null, barcodeResult = null, barcodeLoading = false) }
    }

    // ---- AI Food Photo Analysis ----
    fun analyzeFoodPhoto(uri: Uri, userHint: String = "") {
        viewModelScope.launch {
            _state.update {
                it.copy(
                    photoLoading = true,
                    photoError = null,
                    photoResult = null,
                    photoPreviewUri = uri,
                    photoUserHint = userHint
                )
            }
            val preview = repo.decodePreviewBitmap(uri, 512)
            _state.update { it.copy(photoPreviewBitmap = preview) }

            val dataUrl = repo.compressUriToBase64DataUrl(uri, 1024).getOrElse {
                _state.update { st -> st.copy(photoLoading = false, photoError = "Could not read that image.") }
                return@launch
            }
            when (val res = NetworkServices.analyzeFoodPhoto(_state.value.apiKeys, dataUrl, userHint)) {
                is NetworkServices.AiResult.Success ->
                    _state.update { it.copy(photoLoading = false, photoResult = res.data) }
                is NetworkServices.AiResult.Error ->
                    _state.update { it.copy(photoLoading = false, photoError = res.message) }
            }
        }
    }

    fun reanalyzeCurrentPhoto(userHint: String) {
        val uri = _state.value.photoPreviewUri ?: return
        analyzeFoodPhoto(uri, userHint)
    }

    fun clearPhotoState() {
        _state.update {
            it.copy(
                photoError = null,
                photoResult = null,
                photoLoading = false,
                photoPreviewUri = null,
                photoPreviewBitmap = null,
                photoUserHint = ""
            )
        }
    }

    suspend fun decodeStoredPhoto(path: String): Bitmap? = repo.decodeStoredPhoto(path)

    // ---- Weight & Measurements & Photos ----
    fun addWeightLog(weightKg: Double, bodyFat: Double? = null, notes: String? = null, date: String = DateUtils.todayStr()) {
        if (!weightKg.isFinite() || weightKg < 2 || weightKg > 500) return
        val log = WeightLog(id = uid(), date = date, weight = weightKg, bodyFat = bodyFat, notes = notes?.takeIf { it.isNotBlank() })
        persist { cur ->
            val bs = (cur.bodyStats ?: BodyStats()).copy(currentWeight = weightKg)
            cur.copy(weightLogs = cur.weightLogs + log, bodyStats = bs)
        }
        // Keep today's gym calories accurate with the updated body weight
        if (_state.value.gym.sets.any { it.date == DateUtils.todayStr() }) {
            syncDailyGymWorkout(_state.value.gym.sets, DateUtils.todayStr())
        }
        autoPushIfEnabled { ctx -> HealthConnectManager.pushWeight(ctx, log) }
        refreshAchievementsAndStreak()
        showMessage("Logged ${"%.1f".format(weightKg)} kg")
    }

    fun removeWeightLog(id: String) {
        persist { it.copy(weightLogs = it.weightLogs.filterNot { w -> w.id == id }) }
    }

    fun addBodyMeasurements(m: BodyMeasurements) {
        persist { it.copy(bodyMeasurements = it.bodyMeasurements + m.copy(id = uid())) }
        showMessage("Measurements saved.")
    }

    fun removeBodyMeasurements(id: String) {
        persist { it.copy(bodyMeasurements = it.bodyMeasurements.filterNot { x -> x.id == id }) }
    }

    fun addProgressPhotoFromUri(uri: Uri, notes: String) {
        viewModelScope.launch {
            repo.compressAndSavePhoto(uri).onSuccess { path ->
                val photo = ProgressPhoto(
                    id = uid(),
                    date = DateUtils.todayStr(),
                    photoPath = path,
                    weight = _state.value.data.bodyStats?.currentWeight,
                    notes = notes.takeIf { it.isNotBlank() }
                )
                persist { it.copy(progressPhotos = listOf(photo) + it.progressPhotos) }
                refreshAchievementsAndStreak()
                showMessage("Progress photo saved.")
            }.onFailure {
                showMessage("Could not save that photo.")
            }
        }
    }

    fun removeProgressPhoto(photo: ProgressPhoto) {
        repo.deletePhotoFile(photo.photoPath)
        persist { it.copy(progressPhotos = it.progressPhotos.filterNot { p -> p.id == photo.id }) }
    }

    // ---- Hydration ----
    fun addWater(amountMl: Int, date: String = DateUtils.todayStr()) {
        if (amountMl <= 0) return
        val log = HydrationLog(id = uid(), date = date, amountMl = amountMl, timestamp = DateUtils.nowTime())
        persist { it.copy(hydrationLogs = it.hydrationLogs + log) }
        autoPushIfEnabled { ctx -> HealthConnectManager.pushWater(ctx, log) }
        refreshAchievementsAndStreak()
        showMessage("Added $amountMl ml water")
    }

    fun removeWater(id: String) {
        persist { it.copy(hydrationLogs = it.hydrationLogs.filterNot { h -> h.id == id }) }
    }

    // ---- Sleep ----
    fun addSleepLog(
        totalHours: Double,
        deepHours: Double,
        remHours: Double,
        awakeHours: Double,
        bedtime: String,
        wakeTime: String,
        date: String = DateUtils.todayStr()
    ) {
        val light = max(0.0, totalHours - deepHours - remHours - awakeHours)
        val quality = HealthCalculations.calculateSleepQuality(totalHours, deepHours, remHours, awakeHours)
        val log = SleepLog(
            id = uid(), date = date, totalHours = totalHours, deepHours = deepHours,
            remHours = remHours, lightHours = light, awakeHours = awakeHours,
            quality = quality, bedtime = bedtime, wakeTime = wakeTime
        )
        persist { it.copy(sleepLogs = it.sleepLogs + log) }
        autoPushIfEnabled { ctx -> HealthConnectManager.pushSleep(ctx, log) }
        refreshAchievementsAndStreak()
        showMessage("Sleep logged (Score $quality/100)")
    }

    fun removeSleepLog(id: String) {
        persist { it.copy(sleepLogs = it.sleepLogs.filterNot { s -> s.id == id }) }
    }

    // ---- Activity & Steps ----
    fun setTodaySteps(steps: Int) {
        persist { it.copy(todaySteps = steps.coerceIn(0, 200_000)) }
        refreshAchievementsAndStreak()
    }

    fun addWorkoutLog(type: String, durationMinutes: Int, met: Double, notes: String? = null) {
        if (durationMinutes <= 0) return
        val calories = HealthCalculations.calculateCaloriesFromMET(met, _state.value.bodyWeightKg, durationMinutes)
        val log = WorkoutLog(
            id = uid(),
            date = DateUtils.todayStr(),
            type = type,
            durationMinutes = durationMinutes,
            caloriesBurned = calories,
            notes = notes?.takeIf { it.isNotBlank() }
        )
        persist { it.copy(workoutLogs = it.workoutLogs + log) }
        autoPushIfEnabled { ctx -> HealthConnectManager.pushWorkout(ctx, log) }
        refreshAchievementsAndStreak()
        showMessage("Logged $type ($calories kcal est.)")
    }

    fun removeWorkoutLog(id: String) {
        persist { it.copy(workoutLogs = it.workoutLogs.filterNot { w -> w.id == id }) }
    }

    // ---- Vitals ----
    fun addVitalsLog(log: VitalsLog) {
        persist { it.copy(vitalsLogs = it.vitalsLogs + log.copy(id = uid(), date = DateUtils.todayStr(), timestamp = DateUtils.nowIso())) }
        refreshAchievementsAndStreak()
        showMessage("Vitals saved.")
    }

    fun removeVitalsLog(id: String) {
        persist { it.copy(vitalsLogs = it.vitalsLogs.filterNot { v -> v.id == id }) }
    }

    // ---- Gym ----
    private fun syncDailyGymWorkout(sets: List<StrengthSet>, targetDate: String = DateUtils.todayStr()) {
        val daySets = sets.filter { it.date == targetDate }
        val working = daySets.filter { it.setType != "warmup" }
        val bodyWeight = _state.value.bodyWeightKg
        val totalMinutes = daySets.sumOf {
            if (it.minutes > 0) it.minutes else HealthCalculations.estimateStrengthSetMinutes(it.setType, it.reps, it.rpe)
        }
        val totalCals = daySets.sumOf {
            val mins = if (it.minutes > 0) it.minutes else HealthCalculations.estimateStrengthSetMinutes(it.setType, it.reps, it.rpe)
            HealthCalculations.calculateStrengthSetCalories(bodyWeight, it.muscle, it.setType, it.reps, it.rpe, mins)
        }
        val names = working.ifEmpty { daySets }.map { it.exercise }.distinct().joinToString(", ")

        var syncedWorkout: WorkoutLog? = null
        persist { cur ->
            val withoutOld = cur.workoutLogs.filterNot { it.id == "gym-$targetDate" || (it.date == targetDate && it.type == "Strength Training" && !it.id.startsWith("hc_")) }
            if (daySets.isEmpty()) cur.copy(workoutLogs = withoutOld)
            else {
                val gymWorkout = WorkoutLog(
                    id = "gym-$targetDate",
                    date = targetDate,
                    type = "Strength Training",
                    durationMinutes = totalMinutes.coerceAtLeast(1),
                    caloriesBurned = totalCals,
                    notes = "Gym: ${working.size} working · ${daySets.size} total sets — $names (MET est.)"
                )
                syncedWorkout = gymWorkout
                cur.copy(workoutLogs = withoutOld + gymWorkout)
            }
        }
        syncedWorkout?.let { w ->
            autoPushIfEnabled { ctx -> HealthConnectManager.pushWorkout(ctx, w) }
        }
    }

    fun saveGymSet(
        editId: String?,
        exercise: String,
        muscle: String,
        setType: String,
        weight: Double,
        reps: Int,
        rpe: Double?,
        rir: Int?,
        bodyweight: Boolean
    ): String {
        val today = DateUtils.todayStr()
        val existingSet = editId?.let { id -> _state.value.gym.sets.firstOrNull { it.id == id } }
        val targetDate = existingSet?.date ?: today
        val mins = HealthCalculations.estimateStrengthSetMinutes(setType, reps, rpe)
        val cals = HealthCalculations.calculateStrengthSetCalories(_state.value.bodyWeightKg, muscle, setType, reps, rpe, mins)
        val currentSets = _state.value.gym.sets
        val beforeBest = currentSets.filter { it.exercise == exercise && it.setType != "warmup" && it.id != editId }
            .maxOfOrNull { HealthCalculations.e1rm(it.weight, it.reps) } ?: 0.0

        val updated = if (editId != null) {
            currentSets.map { s ->
                if (s.id == editId) s.copy(
                    exercise = exercise, muscle = muscle, setType = setType,
                    weight = if (bodyweight) 0.0 else weight, reps = reps,
                    rpe = rpe, rir = rir, bodyweight = bodyweight, minutes = mins, calories = cals
                ) else s
            }
        } else {
            currentSets + StrengthSet(
                id = uid(), date = targetDate, exercise = exercise, muscle = muscle,
                setType = setType, weight = if (bodyweight) 0.0 else weight,
                reps = reps, rpe = rpe, rir = rir, bodyweight = bodyweight,
                minutes = mins, calories = cals, timestamp = DateUtils.nowIso()
            )
        }
        persistGym { it.copy(sets = updated) }
        syncDailyGymWorkout(updated, targetDate)
        refreshAchievementsAndStreak()
        if (editId == null && (setType == "working" || setType == "superset")) {
            startRestTimer(_state.value.gym.restSeconds)
        }
        val after = HealthCalculations.e1rm(if (bodyweight) 0.0 else weight, reps)
        val sessionBurn = updated.filter { it.date == targetDate }.sumOf { it.calories }
        return when {
            editId != null -> "Set updated · Session burn: $sessionBurn kcal est."
            setType != "warmup" && beforeBest > 0 && after > beforeBest ->
                "New PR for $exercise! e1RM $after kg · +$cals kcal"
            else -> "Set saved (+$cals kcal) · Session total: $sessionBurn kcal"
        }
    }

    fun repeatGymSet(set: StrengthSet) {
        val today = DateUtils.todayStr()
        val mins = HealthCalculations.estimateStrengthSetMinutes(set.setType, set.reps, set.rpe)
        val cals = HealthCalculations.calculateStrengthSetCalories(_state.value.bodyWeightKg, set.muscle, set.setType, set.reps, set.rpe, mins)
        val copy = set.copy(id = uid(), date = today, minutes = mins, calories = cals, timestamp = DateUtils.nowIso())
        val updated = _state.value.gym.sets + copy
        persistGym { it.copy(sets = updated) }
        syncDailyGymWorkout(updated, today)
        refreshAchievementsAndStreak()
        if (copy.setType == "working" || copy.setType == "superset") startRestTimer(_state.value.gym.restSeconds)
        showMessage("Set repeated (+$cals kcal est.)")
    }

    fun repeatLastWorkout(): String {
        val today = DateUtils.todayStr()
        val lastDate = _state.value.gym.sets.filter { it.date < today }.maxOfOrNull { it.date }
            ?: return "No previous gym workout found yet."
        val previousSets = _state.value.gym.sets.filter { it.date == lastDate }.sortedBy { it.timestamp }
        if (previousSets.isEmpty()) return "No sets found in previous workout."
        val bw = _state.value.bodyWeightKg
        val cloned = previousSets.mapIndexed { idx, s ->
            val mins = HealthCalculations.estimateStrengthSetMinutes(s.setType, s.reps, s.rpe)
            val cals = HealthCalculations.calculateStrengthSetCalories(bw, s.muscle, s.setType, s.reps, s.rpe, mins)
            s.copy(
                id = uid(),
                date = today,
                minutes = mins,
                calories = cals,
                timestamp = DateUtils.nowIso() + "_$idx"
            )
        }
        val updated = _state.value.gym.sets + cloned
        persistGym { it.copy(sets = updated) }
        syncDailyGymWorkout(updated, today)
        refreshAchievementsAndStreak()
        val totalBurn = cloned.sumOf { it.calories }
        val msg = "Copied ${cloned.size} sets from $lastDate (~$totalBurn kcal est.)"
        showMessage(msg)
        return msg
    }

    fun deleteGymSet(id: String) {
        val targetDate = _state.value.gym.sets.firstOrNull { it.id == id }?.date ?: DateUtils.todayStr()
        val updated = _state.value.gym.sets.filterNot { it.id == id }
        persistGym { it.copy(sets = updated) }
        syncDailyGymWorkout(updated, targetDate)
    }

    fun addCustomRoutine(name: String, exercises: List<RoutineExercise>) {
        if (name.isBlank() || exercises.isEmpty()) return
        persistGym { it.copy(routines = it.routines + Routine(uid(), name.trim(), exercises)) }
        showMessage("Routine saved.")
    }

    fun deleteRoutine(id: String) {
        persistGym { it.copy(routines = it.routines.filterNot { r -> r.id == id }) }
    }

    fun addCustomExercise(name: String, muscle: String) {
        if (name.isBlank()) return
        persistGym { it.copy(customExercises = it.customExercises + ExerciseDef(name.trim(), muscle)) }
        showMessage("Added $name ($muscle)")
    }

    fun setRestDuration(seconds: Int) {
        persistGym { it.copy(restSeconds = seconds.coerceIn(15, 600)) }
        startRestTimer(seconds)
    }

    fun startRestTimer(seconds: Int = _state.value.gym.restSeconds) {
        val end = System.currentTimeMillis() + (seconds.coerceAtLeast(10) * 1000L)
        repo.setRestEndEpochMs(end)
        _state.update { it.copy(restEndEpochMs = end, restSecondsLeft = seconds) }
        startTimerTickLoop()
    }

    fun stopRestTimer() {
        restTimerJob?.cancel()
        restTimerJob = null
        repo.setRestEndEpochMs(0L)
        _state.update { it.copy(restEndEpochMs = 0L, restSecondsLeft = 0) }
    }

    private fun startTimerTickLoop() {
        restTimerJob?.cancel()
        restTimerJob = viewModelScope.launch {
            while (true) {
                val end = _state.value.restEndEpochMs
                if (end <= 0L) break
                val remMs = end - System.currentTimeMillis()
                if (remMs <= 0L) {
                    repo.setRestEndEpochMs(0L)
                    _state.update { it.copy(restEndEpochMs = 0L, restSecondsLeft = 0) }
                    vibrateAlert()
                    showMessage("Rest timer finished!")
                    break
                }
                _state.update { it.copy(restSecondsLeft = ceil(remMs / 1000.0).toInt()) }
                delay(500)
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun vibrateAlert() {
        runCatching {
            val ctx = getApplication<Application>().applicationContext
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                ctx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 280, 140, 280), -1))
            } else {
                vibrator.vibrate(400)
            }
        }
    }

    // ---- AI Chat & Keys ----
    fun saveApiKeys(keys: ApiKeys) {
        repo.saveApiKeys(keys)
        _state.update { it.copy(apiKeys = keys) }
        showMessage("API keys saved locally on device.")
    }

    suspend fun testApiKey(provider: String, key: String): NetworkServices.AiResult<String> =
        NetworkServices.testKey(provider, key)

    fun sendChatMessage(text: String) {
        val clean = text.trim()
        if (clean.isEmpty() || _state.value.aiLoading) return
        val userMsg = ChatMessage(uid(), "user", clean, DateUtils.nowIso())
        val updatedHistory = _state.value.data.chatMessages + userMsg
        persist { it.copy(chatMessages = updatedHistory) }
        _state.update { it.copy(aiLoading = true) }

        val ctx = buildUserContextString()
        viewModelScope.launch {
            when (val res = NetworkServices.chat(_state.value.apiKeys, updatedHistory, ctx)) {
                is NetworkServices.AiResult.Success -> {
                    val reply = ChatMessage(uid(), "assistant", res.data, DateUtils.nowIso())
                    persist { it.copy(chatMessages = it.chatMessages + reply) }
                }
                is NetworkServices.AiResult.Error -> {
                    val reply = ChatMessage(uid(), "assistant", res.message, DateUtils.nowIso())
                    persist { it.copy(chatMessages = it.chatMessages + reply) }
                }
            }
            _state.update { it.copy(aiLoading = false) }
        }
    }

    fun clearChat() {
        persist { it.copy(chatMessages = emptyList()) }
    }

    private fun buildUserContextString(): String {
        val s = _state.value.data
        val today = DateUtils.todayStr()
        val eaten = s.foodLogs.filter { it.date == today }.sumOf { it.calories }.roundToInt()
        val water = s.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl }
        val sleep = s.sleepLogs.lastOrNull { it.date == today }?.totalHours ?: 0.0
        val workoutBurn = s.workoutLogs.filter { it.date == today }.sumOf { it.caloriesBurned }
        val stepBurn = HealthCalculations.stepsToCalories(s.todaySteps, _state.value.bodyWeightKg)
        val bs = s.bodyStats
        val bmi = if (bs != null) HealthCalculations.calculateBMI(bs.currentWeight, bs.height) else 0.0
        val conds = s.healthConditions?.summaryList()?.joinToString(", ").orEmpty().ifBlank { "None" }
        return """
            - Name: ${s.user?.name ?: "User"}
            - Age: ${s.user?.age ?: "N/A"}, Gender: ${s.user?.gender ?: "N/A"}
            - Height: ${bs?.height ?: "N/A"} cm, Weight: ${bs?.currentWeight ?: "N/A"} kg, Target: ${bs?.targetWeight ?: "N/A"} kg
            - BMI: $bmi (${HealthCalculations.getBMICategory(bmi)})
            - Activity: ${s.lifestyle?.activityLevel ?: "N/A"}, Goal: ${s.lifestyle?.goal ?: "N/A"}, Diet: ${s.lifestyle?.dietaryPreference ?: "N/A"}
            - Conditions: $conds
            - Daily Calorie Goal: ${s.dailyGoals?.calorieGoal ?: 2000} kcal, Eaten today: $eaten kcal
            - Active Energy Burned: ${workoutBurn + stepBurn} kcal (Workouts: $workoutBurn, Steps: $stepBurn)
            - Net Calories: ${eaten - workoutBurn - stepBurn} kcal
            - Water today: $water ml, Steps: ${s.todaySteps}, Sleep: $sleep h
        """.trimIndent()
    }

    // ---- Health Connect (real Jetpack SDK sync, never fabricates data) ----
    private fun autoPushIfEnabled(block: suspend (Context) -> Boolean) {
        val st = _state.value
        if (!st.hcConnected || !st.data.healthConnectStatus.syncEnabled) return
        viewModelScope.launch {
            runCatching { block(getApplication<Application>().applicationContext) }
        }
    }

    fun refreshHealthConnectStatus() {
        val ctx = getApplication<Application>().applicationContext
        viewModelScope.launch {
            val avail = withContext(Dispatchers.IO) { HealthConnectManager.getAvailability(ctx) }
            _state.update { it.copy(hcAvailability = avail) }
            if (avail == HealthConnectManager.Availability.AVAILABLE) {
                val granted = HealthConnectManager.getGrantedPermissions(ctx)
                _state.update { it.copy(hcGrantedPermissions = granted) }
                if (granted.isNotEmpty() && !_state.value.data.healthConnectStatus.connected) {
                    persist {
                        it.copy(
                            healthConnectStatus = it.healthConnectStatus.copy(
                                connected = true,
                                provider = "health_connect",
                                permissions = granted.toList()
                            )
                        )
                    }
                } else if (granted.isEmpty() && _state.value.data.healthConnectStatus.connected) {
                    persist {
                        it.copy(
                            healthConnectStatus = it.healthConnectStatus.copy(
                                connected = false,
                                permissions = emptyList()
                            )
                        )
                    }
                }
            }
        }
    }

    fun onHealthConnectPermissionsResult(granted: Set<String>) {
        _state.update { it.copy(hcGrantedPermissions = granted) }
        val connected = granted.isNotEmpty()
        persist {
            it.copy(
                healthConnectStatus = it.healthConnectStatus.copy(
                    connected = connected,
                    provider = if (connected) "health_connect" else "none",
                    syncEnabled = connected,
                    permissions = granted.toList()
                )
            )
        }
        if (connected) {
            showMessage("Health Connect connected (${granted.size} permissions). Syncing...")
            syncHealthConnect()
        } else {
            showMessage("Health Connect permissions were not granted.")
        }
    }

    fun setHealthConnectAutoSync(enabled: Boolean) {
        persist {
            it.copy(healthConnectStatus = it.healthConnectStatus.copy(syncEnabled = enabled))
        }
    }

    fun syncHealthConnect() {
        if (_state.value.hcSyncing) return
        val ctx = getApplication<Application>().applicationContext
        viewModelScope.launch {
            _state.update { it.copy(hcSyncing = true) }
            val result = HealthConnectManager.syncAll(ctx, _state.value.data, _state.value.gym)
            if (result.error != null) {
                _state.update { it.copy(hcSyncing = false, hcLastSyncMessage = result.error) }
                showMessage(result.error)
                return@launch
            }
            persist { cur ->
                val newSteps = max(cur.todaySteps, result.pulledSteps ?: 0)
                val newWeights = (cur.weightLogs + result.pulledWeights).distinctBy { it.date + "_" + it.id }
                val latestWt = newWeights.maxByOrNull { it.date }?.weight
                val newSleep = (cur.sleepLogs + result.pulledSleep).distinctBy { it.date + "_" + it.id }
                val newWorkouts = (cur.workoutLogs + result.pulledWorkouts).distinctBy { it.id }
                val newVitals = result.pulledVital?.let { v ->
                    cur.vitalsLogs.filterNot { it.id == v.id } + v
                } ?: cur.vitalsLogs
                cur.copy(
                    todaySteps = newSteps,
                    weightLogs = newWeights,
                    bodyStats = if (latestWt != null && cur.bodyStats != null) cur.bodyStats.copy(currentWeight = latestWt) else cur.bodyStats,
                    sleepLogs = newSleep,
                    workoutLogs = newWorkouts,
                    vitalsLogs = newVitals,
                    healthConnectStatus = cur.healthConnectStatus.copy(
                        connected = true,
                        provider = "health_connect",
                        lastSyncAt = result.syncedAtIso
                    )
                )
            }
            refreshAchievementsAndStreak()
            _state.update { it.copy(hcSyncing = false, hcLastSyncMessage = result.message) }
            showMessage(result.message)
        }
    }

    fun updateHealthConnectNote(status: HealthConnectStatus) {
        persist { it.copy(healthConnectStatus = status) }
    }

    // ---- Export / Import / Clear ----
    fun exportBackupJson(): String = repo.encodeBackup(_state.value.data, _state.value.gym)

    fun importBackupJson(raw: String): String? {
        val parsed = repo.decodeAndValidateBackup(raw).getOrElse {
            return it.message ?: "Invalid backup file."
        }
        persist {
            parsed.copy(
                user = parsed.user ?: it.user,
                account = parsed.user ?: parsed.account ?: it.account,
                onboardingComplete = (parsed.user != null) || parsed.onboardingComplete
            )
        }
        parsed.gym?.let { g ->
            persistGym { g }
        }
        refreshAchievementsAndStreak()
        showMessage("Backup restored successfully.")
        return null
    }

    fun clearAllData() {
        restTimerJob?.cancel()
        restTimerJob = null
        repo.clearAll()
        _state.update {
            AppUiState(
                initialized = true,
                splashDone = true,
                foodDatabase = it.foodDatabase
            )
        }
        showMessage("All local data cleared.")
    }

    // ---- Streaks & Achievements ----
    private fun refreshAchievementsAndStreak() {
        val s = _state.value.data
        val today = DateUtils.todayStr()
        val hasActivity = s.foodLogs.any { it.date == today } ||
            s.workoutLogs.any { it.date == today } ||
            s.hydrationLogs.any { it.date == today } ||
            s.sleepLogs.any { it.date == today }

        val updatedStreaks = if (!hasActivity || s.streaks.lastActiveDate == today) {
            s.streaks
        } else {
            val yesterday = DateUtils.addDays(today, -1)
            val newCurrent = if (s.streaks.lastActiveDate == yesterday) s.streaks.currentStreak + 1 else 1
            StreakData(
                currentStreak = newCurrent,
                longestStreak = max(s.streaks.longestStreak, newCurrent),
                lastActiveDate = today,
                startDate = s.streaks.startDate ?: today,
                totalActiveDays = s.streaks.totalActiveDays + 1
            )
        }

        val calToday = s.foodLogs.filter { it.date == today }.sumOf { it.calories }
        val waterToday = s.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl }
        val calGoal = s.dailyGoals?.calorieGoal ?: 2000
        val waterGoal = s.dailyGoals?.waterGoalMl ?: 2500

        val existingMap = s.achievements.associateBy { it.id }
        fun build(id: String, title: String, desc: String, icon: String, cat: String, target: Int, current: Int): Achievement {
            val pct = ((current.toDouble() / target.coerceAtLeast(1)) * 100.0).roundToInt().coerceIn(0, 100)
            val earned = existingMap[id]?.earnedAt ?: if (pct >= 100) DateUtils.nowIso() else null
            return Achievement(id, cat, title, desc, icon, earned, pct, target, cat)
        }

        val newAchievements = listOf(
            build("first_meal", "First Meal Logged", "Log your first meal", "🍽️", "food", 1, s.foodLogs.size),
            build("meals_10", "Consistent Tracker", "Log 10 meals", "📊", "food", 10, s.foodLogs.size),
            build("meals_50", "Dedicated Logger", "Log 50 meals", "🏆", "food", 50, s.foodLogs.size),
            build("meals_100", "Century Club", "Log 100 meals", "💎", "food", 100, s.foodLogs.size),
            build("calorie_goal", "Goal Hitter", "Hit within 10% of your calorie goal", "🎯", "food", 1, if (calToday in (calGoal * 0.9)..(calGoal * 1.1)) 1 else 0),
            build("first_workout", "First Workout", "Log your first workout", "💪", "exercise", 1, s.workoutLogs.size),
            build("workouts_10", "Fitness Enthusiast", "Log 10 workouts", "🏋️", "exercise", 10, s.workoutLogs.size),
            build("workouts_30", "Workout Warrior", "Log 30 workouts", "⚡", "exercise", 30, s.workoutLogs.size),
            build("water_goal", "Hydration Hero", "Hit your daily water goal", "💧", "hydration", 1, if (waterToday >= waterGoal) 1 else 0),
            build("sleep_logged", "Restful Night", "Log your sleep", "😴", "sleep", 1, s.sleepLogs.size),
            build("quality_sleep", "Quality Sleeper", "Log sleep with quality 50+", "🌟", "sleep", 1, s.sleepLogs.count { it.quality >= 50 }),
            build("first_weight", "First Weigh-In", "Log your weight", "⚖️", "weight", 1, s.weightLogs.size),
            build("weight_10", "Scale Regular", "Log weight 10 times", "📈", "weight", 10, s.weightLogs.size),
            build("first_vitals", "Health Monitor", "Log your first vitals", "❤️", "vitals", 1, s.vitalsLogs.size),
            build("streak_3", "3-Day Streak", "Maintain a 3-day streak", "🔥", "streak", 3, updatedStreaks.currentStreak),
            build("streak_7", "Week Warrior", "Maintain a 7-day streak", "🗓️", "streak", 7, updatedStreaks.currentStreak),
            build("streak_30", "Monthly Master", "Maintain a 30-day streak", "👑", "streak", 30, updatedStreaks.currentStreak),
            build("photo_progress", "Progress Snapped", "Save your first progress photo", "📸", "general", 1, s.progressPhotos.size)
        )

        persist { it.copy(streaks = updatedStreaks, achievements = newAchievements) }
    }
}
