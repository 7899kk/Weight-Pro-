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
import com.scorpioproductions.weightpro.BuildConfig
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
import com.scorpioproductions.weightpro.data.FirebaseAiService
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
import com.scorpioproductions.weightpro.data.defaultRoutines
import com.scorpioproductions.weightpro.domain.AuthCrypto
import com.scorpioproductions.weightpro.domain.CoachActionParser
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
import java.util.Locale
import java.util.UUID
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

data class AppUiState(
    val initialized: Boolean = false,
    val splashDone: Boolean = false,
    val introDoneThisSession: Boolean = false,
    val data: AppDataSnapshot = AppDataSnapshot(),
    val gym: GymStoreData = GymStoreData(),
    val foodDatabase: List<FoodItem> = emptyList(),
    val apiKeys: ApiKeys = ApiKeys(),
    val imageScansTodayByProvider: Map<String, Int> = emptyMap(),
    val providerRemainingToday: Map<String, Int> = emptyMap(),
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
    val pendingAutoLaunchPhoto: Boolean = false,
    // Health Connect live state
    val hcAvailability: HealthConnectManager.Availability = HealthConnectManager.Availability.UNAVAILABLE,
    val hcGrantedPermissions: Set<String> = emptySet(),
    val hcSyncing: Boolean = false,
    val hcLastSyncMessage: String? = null,
    // In-app GitHub release updater (downloads APK via FileProvider, with browser fallback)
    val availableUpdate: NetworkServices.AppUpdateInfo? = null,
    val updateChecking: Boolean = false,
    val updateStatusMessage: String? = null,
    val updateBannerDismissed: Boolean = false,
    val showInAppUpdateDialog: Boolean = false
) {
    val isAuthenticated: Boolean get() = data.user != null
    val onboardingComplete: Boolean get() = data.onboardingComplete
    val isDarkTheme: Boolean get() = data.theme.equals("dark", ignoreCase = true)
    val bodyWeightKg: Double get() = data.bodyStats?.currentWeight?.takeIf { it > 0 } ?: 70.0
    val hcConnected: Boolean get() = hcGrantedPermissions.isNotEmpty()
}

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val repo = AppRepository(application.applicationContext)
    private val _state = MutableStateFlow(AppUiState())
    val state: StateFlow<AppUiState> = _state.asStateFlow()
    private var restTimerJob: Job? = null
    @Volatile private var latestSnapshot: AppDataSnapshot? = null
    @Volatile private var latestGym: GymStoreData? = null
    private var snapshotSaveJob: Job? = null
    private var gymSaveJob: Job? = null
    private var lastUpdateCheckMs: Long = 0L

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
            val scansToday = withContext(Dispatchers.IO) { repo.loadDailyImageUsage(DateUtils.todayStr()) }
            _state.update {
                it.copy(
                    initialized = true,
                    splashDone = true,
                    data = snapshot,
                    apiKeys = keys,
                    imageScansTodayByProvider = scansToday,
                    providerRemainingToday = NetworkServices.getAllLiveRemaining(),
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
            // Silent, deferred release check on GitHub (never blocks startup or shows errors offline).
            launch {
                delay(1200)
                checkForUpdates(manual = false)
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
        _state.update { cur ->
            val updated = transform(cur.data)
            latestSnapshot = updated
            cur.copy(data = updated)
        }
        if (snapshotSaveJob?.isActive != true) {
            snapshotSaveJob = viewModelScope.launch {
                while (true) {
                    val toWrite = latestSnapshot ?: break
                    latestSnapshot = null
                    val ok = repo.saveSnapshot(toWrite)
                    if (!ok) showMessage("Could not save data. Storage may be full.")
                    if (latestSnapshot == null) break
                }
            }
        }
    }

    private fun persistGym(transform: (GymStoreData) -> GymStoreData) {
        _state.update { cur ->
            val updated = transform(cur.gym)
            latestGym = updated
            cur.copy(gym = updated)
        }
        if (gymSaveJob?.isActive != true) {
            gymSaveJob = viewModelScope.launch {
                while (true) {
                    val toWrite = latestGym ?: break
                    latestGym = null
                    repo.saveGymData(toWrite)
                    if (latestGym == null) break
                }
            }
        }
    }

    fun requestPhotoScan() {
        _state.update { it.copy(pendingAutoLaunchPhoto = true) }
    }

    fun consumePhotoScanRequest() {
        _state.update { it.copy(pendingAutoLaunchPhoto = false) }
    }

    // ---- GitHub Release Update Check ----
    fun checkForUpdates(manual: Boolean = true, minIntervalMs: Long = 0L) {
        if (_state.value.updateChecking) return
        val now = System.currentTimeMillis()
        if (!manual && minIntervalMs > 0L && lastUpdateCheckMs > 0L && (now - lastUpdateCheckMs) < minIntervalMs) {
            return
        }
        lastUpdateCheckMs = now
        viewModelScope.launch {
            _state.update {
                it.copy(
                    updateChecking = true,
                    updateStatusMessage = if (manual) "Checking GitHub releases..." else it.updateStatusMessage
                )
            }
            val result = NetworkServices.checkLatestGitHubRelease()
            _state.update { cur ->
                when (result) {
                    is NetworkServices.AiResult.Success -> {
                        val update = result.data
                        if (update != null) {
                            val keepDismissed = !manual &&
                                cur.updateBannerDismissed &&
                                cur.availableUpdate?.tagName == update.tagName
                            cur.copy(
                                updateChecking = false,
                                availableUpdate = update,
                                updateBannerDismissed = keepDismissed,
                                updateStatusMessage = "Update available: v${update.versionLabel}"
                            )
                        } else {
                            val currentLabel = if (BuildConfig.BUILD_NUMBER > 0) {
                                "v${BuildConfig.VERSION_NAME} (build ${BuildConfig.BUILD_NUMBER})"
                            } else {
                                "v${BuildConfig.VERSION_NAME}"
                            }
                            cur.copy(
                                updateChecking = false,
                                availableUpdate = null,
                                updateStatusMessage = if (manual) "You're on the latest version ($currentLabel)." else null
                            )
                        }
                    }
                    is NetworkServices.AiResult.Error -> {
                        cur.copy(
                            updateChecking = false,
                            updateStatusMessage = if (manual) result.message else null
                        )
                    }
                }
            }
            if (manual) {
                _state.value.updateStatusMessage?.let { showMessage(it) }
            }
        }
    }

    fun openInAppUpdateDialog() {
        if (_state.value.availableUpdate != null) {
            _state.update { it.copy(showInAppUpdateDialog = true) }
        }
    }

    fun dismissUpdateBanner() {
        _state.update { it.copy(updateBannerDismissed = true, showInAppUpdateDialog = false) }
    }

    fun openUpdateDownload(context: android.content.Context, update: NetworkServices.AppUpdateInfo) {
        val primaryUrl = NetworkServices.sanitizeGitHubReleaseUrl(update.apkAssetUrl ?: update.downloadUrl)
        val fallbackUrl = NetworkServices.sanitizeGitHubReleaseUrl(update.downloadUrl)
        val openedPrimary = runCatching {
            val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(primaryUrl))
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }.isSuccess
        if (openedPrimary) {
            val msg = if (update.apkAssetUrl != null) {
                "Opening v${update.versionLabel} APK download in browser..."
            } else {
                "Opening v${update.versionLabel} release page in browser..."
            }
            showMessage(msg)
            return
        }
        val openedFallback = primaryUrl != fallbackUrl && runCatching {
            val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(fallbackUrl))
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        }.isSuccess
        if (openedFallback) {
            showMessage("Opening v${update.versionLabel} release page in browser...")
        } else {
            showMessage("Could not open browser. Visit github.com/7899kk/Weight-Pro-/releases")
        }
    }

    fun markIntroSeen() {
        _state.update { it.copy(introDoneThisSession = true) }
        if (!_state.value.data.hasSeenIntro) {
            persist { it.copy(hasSeenIntro = true) }
        }
    }

    // ---- Auth ----
    private fun normalizeSecurityAnswer(answer: String): String =
        answer.trim().lowercase().replace(Regex("""\s+"""), " ")

    fun login(email: String, password: String, favoriteHero: String = ""): String? {
        val cleanEmail = email.trim().lowercase()
        val stored = _state.value.data.user ?: _state.value.data.account
            ?: return "No account on this phone yet. Please sign up first."
        if (stored.email.trim().lowercase() != cleanEmail) {
            return "Invalid email, password, or security answer."
        }
        if (stored.passwordHash != null) {
            val ok = AuthCrypto.verifyHash(password, stored.passwordSalt ?: "", stored.passwordHash)
            if (!ok) return "Invalid email, password, or security answer."
        }
        val cleanAnswer = normalizeSecurityAnswer(favoriteHero)
        if (cleanAnswer.isBlank()) {
            return "Please answer the security question (Favorite hero)."
        }
        val updatedUser = if (!stored.securityAnswer.isNullOrBlank()) {
            val answerOk = if (!stored.securityAnswerSalt.isNullOrBlank()) {
                AuthCrypto.verifyHash(cleanAnswer, stored.securityAnswerSalt, stored.securityAnswer)
            } else {
                // Legacy plaintext fallback upgrades to salted hash on successful match
                normalizeSecurityAnswer(stored.securityAnswer) == cleanAnswer
            }
            if (!answerOk) return "Invalid email, password, or security answer."
            if (stored.securityAnswerSalt.isNullOrBlank()) {
                val answerSalt = AuthCrypto.randomSalt()
                stored.copy(
                    securityQuestion = AuthCrypto.FAVORITE_HERO_QUESTION,
                    securityAnswer = AuthCrypto.hashPassword(cleanAnswer, answerSalt),
                    securityAnswerSalt = answerSalt,
                    updatedAt = DateUtils.nowIso()
                )
            } else stored
        } else {
            // Existing account without a security question yet: enroll it securely on sign in
            val answerSalt = AuthCrypto.randomSalt()
            stored.copy(
                securityQuestion = AuthCrypto.FAVORITE_HERO_QUESTION,
                securityAnswer = AuthCrypto.hashPassword(cleanAnswer, answerSalt),
                securityAnswerSalt = answerSalt,
                updatedAt = DateUtils.nowIso()
            )
        }
        persist { it.copy(user = updatedUser, account = updatedUser) }
        return null
    }

    fun signup(name: String, email: String, password: String, favoriteHero: String = ""): String? {
        val cleanName = name.trim()
        val cleanEmail = email.trim().lowercase()
        val cleanAnswer = normalizeSecurityAnswer(favoriteHero)
        if (cleanName.isBlank()) return "Enter your name."
        if (!cleanEmail.contains("@") || !cleanEmail.contains(".")) return "Enter a valid email address."
        if (password.length < 6) return "Password must be at least 6 characters."
        if (cleanAnswer.length < 2) return "Enter your favorite hero (at least 2 characters)."
        val passSalt = AuthCrypto.randomSalt()
        val answerSalt = AuthCrypto.randomSalt()
        val user = User(
            id = uid(),
            email = cleanEmail,
            passwordHash = AuthCrypto.hashPassword(password, passSalt),
            passwordSalt = passSalt,
            name = cleanName,
            securityQuestion = AuthCrypto.FAVORITE_HERO_QUESTION,
            securityAnswer = AuthCrypto.hashPassword(cleanAnswer, answerSalt),
            securityAnswerSalt = answerSalt,
            createdAt = DateUtils.nowIso()
        )
        persist { it.copy(user = user, account = user, onboardingComplete = false) }
        return null
    }

    fun resetPasswordWithSecurityQuestion(
        email: String,
        favoriteHero: String,
        newPassword: String
    ): String? {
        val cleanEmail = email.trim().lowercase()
        val cleanAnswer = normalizeSecurityAnswer(favoriteHero)
        val stored = _state.value.data.user ?: _state.value.data.account
            ?: return "No account on this phone yet. Please sign up first."
        if (stored.email.trim().lowercase() != cleanEmail) {
            return "Email or favorite hero answer did not match."
        }
        if (stored.securityAnswer.isNullOrBlank()) {
            return "No security answer is saved for this account yet. Sign in with your password first."
        }
        val answerOk = if (!stored.securityAnswerSalt.isNullOrBlank()) {
            AuthCrypto.verifyHash(cleanAnswer, stored.securityAnswerSalt, stored.securityAnswer)
        } else {
            normalizeSecurityAnswer(stored.securityAnswer) == cleanAnswer
        }
        if (!answerOk) return "Email or favorite hero answer did not match."
        if (newPassword.length < 6) return "New password must be at least 6 characters."

        val newPassSalt = AuthCrypto.randomSalt()
        val newAnswerSalt = AuthCrypto.randomSalt()
        val updated = stored.copy(
            passwordHash = AuthCrypto.hashPassword(newPassword, newPassSalt),
            passwordSalt = newPassSalt,
            securityQuestion = AuthCrypto.FAVORITE_HERO_QUESTION,
            securityAnswer = AuthCrypto.hashPassword(cleanAnswer, newAnswerSalt),
            securityAnswerSalt = newAnswerSalt,
            updatedAt = DateUtils.nowIso()
        )
        persist { it.copy(user = updated, account = updated) }
        showMessage("Password reset successfully.")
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
                    targetWeight = targetWeightKg.coerceIn(2.0, 500.0),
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
        refreshAchievementsAndStreak()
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

    private var photoScanJob: kotlinx.coroutines.Job? = null

    // ---- AI Food Photo Analysis (Free Group Plan: 6 photo credits/day per member) ----
    fun analyzeFoodPhoto(uri: Uri, userHint: String = "") {
        photoScanJob?.cancel()
        photoScanJob = viewModelScope.launch {
            val today = DateUtils.todayStr()
            // Always reload today's counter so leaving the app open past midnight resets credits cleanly.
            val currentUsage = withContext(Dispatchers.IO) { repo.loadDailyImageUsage(today) }
            val usedTodayCount = currentUsage.values.sum()
            // Single 768px decode reused for both preview & AI upload — cuts local decode & mobile upload latency dramatically.
            val scanBitmap = repo.decodePreviewBitmap(uri, 768)
            _state.update {
                it.copy(
                    photoPreviewUri = uri,
                    photoPreviewBitmap = scanBitmap,
                    photoUserHint = userHint,
                    imageScansTodayByProvider = currentUsage,
                    providerRemainingToday = NetworkServices.getAllLiveRemaining()
                )
            }
            if (usedTodayCount >= NetworkServices.DAILY_IMAGE_CREDITS_PER_MEMBER) {
                _state.update {
                    it.copy(
                        photoLoading = false,
                        photoResult = null,
                        photoError = "Daily limit reached (${NetworkServices.DAILY_IMAGE_CREDITS_PER_MEMBER}/${NetworkServices.DAILY_IMAGE_CREDITS_PER_MEMBER} photo scans used today). Resets at midnight · AI Coach & Gym remain unlimited!"
                    )
                }
                return@launch
            }

            if (scanBitmap == null) {
                _state.update { st -> st.copy(photoLoading = false, photoError = "Could not read that image.") }
                return@launch
            }

            _state.update {
                it.copy(
                    photoLoading = true,
                    photoError = null,
                    photoResult = null
                )
            }

            val res = try {
                val savedKeys = _state.value.apiKeys
                if (savedKeys.hasAnyKey()) {
                    val dataUrl = repo.compressBitmapToBase64DataUrl(scanBitmap).getOrNull()
                    val keyRes = if (dataUrl != null) {
                        NetworkServices.analyzeFoodPhoto(savedKeys, dataUrl, userHint)
                    } else {
                        NetworkServices.AiResult.Error("Could not compress this image for upload.")
                    }
                    // When the user explicitly added their own Gemini API key, don't stall for 60s on Firebase App Check.
                    if (keyRes is NetworkServices.AiResult.Success || NetworkServices.sanitizeApiKey(savedKeys.geminiApiKey).isNotEmpty()) {
                        keyRes
                    } else {
                        val fbRes = kotlinx.coroutines.withTimeoutOrNull(12_000L) {
                            FirebaseAiService.analyzeFoodPhoto(scanBitmap, userHint)
                        } ?: NetworkServices.AiResult.Error("Built-in Gemini timed out.")
                        when {
                            fbRes is NetworkServices.AiResult.Success -> fbRes
                            keyRes is NetworkServices.AiResult.Error && fbRes is NetworkServices.AiResult.Error ->
                                NetworkServices.AiResult.Error("${keyRes.message} | Built-in Gemini: ${fbRes.message}")
                            else -> keyRes
                        }
                    }
                } else {
                    FirebaseAiService.analyzeFoodPhoto(scanBitmap, userHint)
                }
            } catch (ce: kotlinx.coroutines.CancellationException) {
                throw ce
            } catch (e: Exception) {
                NetworkServices.AiResult.Error(e.message ?: "Photo scan failed. Please try again.")
            }
            when (res) {
                is NetworkServices.AiResult.Success -> {
                    val chargeCredit = !res.data.detectedNonFood && res.provider.isNotBlank()
                    val usedToday = if (chargeCredit) {
                        withContext(Dispatchers.IO) {
                            repo.incrementDailyImageUsage(today, res.provider)
                        }
                    } else currentUsage
                    _state.update {
                        it.copy(
                            photoLoading = false,
                            photoResult = res.data,
                            imageScansTodayByProvider = usedToday,
                            providerRemainingToday = NetworkServices.getAllLiveRemaining()
                        )
                    }
                }
                is NetworkServices.AiResult.Error ->
                    _state.update {
                        it.copy(
                            photoLoading = false,
                            photoError = res.message,
                            providerRemainingToday = NetworkServices.getAllLiveRemaining()
                        )
                    }
            }
        }
    }

    fun reanalyzeCurrentPhoto(userHint: String) {
        val uri = _state.value.photoPreviewUri ?: return
        analyzeFoodPhoto(uri, userHint)
    }

    fun clearPhotoState() {
        photoScanJob?.cancel()
        photoScanJob = null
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
    private fun latestWeightKg(logs: List<WeightLog>, fallback: Double): Double {
        if (logs.isEmpty()) return fallback
        return logs.sortedBy { it.date }.last().weight
    }

    fun setWeightUnit(unit: String) {
        val normalized = if (unit.equals("lbs", ignoreCase = true)) "lbs" else "kg"
        persist { cur ->
            val bs = (cur.bodyStats ?: BodyStats()).copy(weightUnit = normalized)
            cur.copy(bodyStats = bs)
        }
    }

    fun updateHeightCm(heightCm: Double) {
        if (!heightCm.isFinite() || heightCm !in 40.0..275.0) return
        val rounded = (heightCm * 10.0).roundToInt() / 10.0
        persist { cur ->
            val bs = (cur.bodyStats ?: BodyStats()).copy(height = rounded)
            cur.copy(bodyStats = bs)
        }
        showMessage("Height updated to ${"%.1f".format(Locale.US, rounded)} cm.")
    }

    fun updateWeightGoal(targetWeightKg: Double, targetDate: String) {
        if (!targetWeightKg.isFinite() || targetWeightKg !in 2.0..500.0) return
        val cleanDate = targetDate.trim()
        if (cleanDate.isNotEmpty() && !Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(cleanDate)) return
        val rounded = (targetWeightKg * 10.0).roundToInt() / 10.0
        persist { cur ->
            val bs = (cur.bodyStats ?: BodyStats()).copy(
                targetWeight = rounded,
                targetDate = cleanDate
            )
            cur.copy(bodyStats = bs)
        }
        val unit = _state.value.data.bodyStats?.weightUnit ?: "kg"
        val display = if (unit.equals("lbs", ignoreCase = true)) {
            "${"%.1f".format(Locale.US, HealthCalculations.kgToLbs(rounded))} lbs"
        } else {
            "${"%.1f".format(Locale.US, rounded)} kg"
        }
        showMessage("Goal weight set to $display")
    }

    fun addWeightLog(weightKg: Double, bodyFat: Double? = null, notes: String? = null, date: String = DateUtils.todayStr()) {
        if (!weightKg.isFinite() || weightKg < 2.0 || weightKg > 500.0) return
        val cleanBf = bodyFat?.takeIf { it.isFinite() && it in 1.0..75.0 }
        val cleanDate = date.trim().ifBlank { DateUtils.todayStr() }
        val previousCurrent = _state.value.bodyWeightKg
        val log = WeightLog(
            id = uid(),
            date = cleanDate,
            weight = (weightKg * 10.0).roundToInt() / 10.0,
            bodyFat = cleanBf?.let { (it * 10.0).roundToInt() / 10.0 },
            notes = notes?.trim()?.takeIf { it.isNotBlank() }
        )
        var updatedCurrent = previousCurrent
        persist { cur ->
            val updatedLogs = (cur.weightLogs + log).sortedBy { it.date }
            updatedCurrent = latestWeightKg(updatedLogs, log.weight)
            val bs = (cur.bodyStats ?: BodyStats()).copy(currentWeight = updatedCurrent)
            cur.copy(weightLogs = updatedLogs, bodyStats = bs)
        }
        if (updatedCurrent != previousCurrent && _state.value.gym.sets.any { it.date == DateUtils.todayStr() }) {
            recalculateGymSetsForDate(DateUtils.todayStr(), updatedCurrent)
        }
        autoPushIfEnabled { ctx -> HealthConnectManager.pushWeight(ctx, log) }
        refreshAchievementsAndStreak()
        val unit = _state.value.data.bodyStats?.weightUnit ?: "kg"
        val display = if (unit == "lbs") "${"%.1f".format(HealthCalculations.kgToLbs(log.weight))} lbs" else "${"%.1f".format(log.weight)} kg"
        showMessage("Logged $display")
    }

    fun updateWeightLog(
        id: String,
        weightKg: Double,
        bodyFat: Double? = null,
        notes: String? = null,
        date: String = DateUtils.todayStr()
    ) {
        if (!weightKg.isFinite() || weightKg < 2.0 || weightKg > 500.0) return
        val cleanBf = bodyFat?.takeIf { it.isFinite() && it in 1.0..75.0 }
        val cleanDate = date.trim().ifBlank { DateUtils.todayStr() }
        val previousCurrent = _state.value.bodyWeightKg
        var editedLog: WeightLog? = null
        var updatedCurrent = previousCurrent
        persist { cur ->
            val updatedLogs = cur.weightLogs.map { entry ->
                if (entry.id == id) {
                    val updated = entry.copy(
                        date = cleanDate,
                        weight = (weightKg * 10.0).roundToInt() / 10.0,
                        bodyFat = cleanBf?.let { (it * 10.0).roundToInt() / 10.0 },
                        notes = notes?.trim()?.takeIf { it.isNotBlank() }
                    )
                    editedLog = updated
                    updated
                } else entry
            }.sortedBy { it.date }
            updatedCurrent = latestWeightKg(updatedLogs, previousCurrent)
            val bs = (cur.bodyStats ?: BodyStats()).copy(currentWeight = updatedCurrent)
            cur.copy(weightLogs = updatedLogs, bodyStats = bs)
        }
        if (updatedCurrent != previousCurrent && _state.value.gym.sets.any { it.date == DateUtils.todayStr() }) {
            recalculateGymSetsForDate(DateUtils.todayStr(), updatedCurrent)
        }
        editedLog?.let { log ->
            autoPushIfEnabled { ctx -> HealthConnectManager.pushWeight(ctx, log) }
            showMessage("Weight entry updated.")
        }
    }

    fun removeWeightLog(id: String) {
        val previousCurrent = _state.value.bodyWeightKg
        var updatedCurrent = previousCurrent
        persist { cur ->
            val remaining = cur.weightLogs.filterNot { w -> w.id == id }
            updatedCurrent = latestWeightKg(remaining, cur.bodyStats?.currentWeight ?: 70.0)
            val bs = (cur.bodyStats ?: BodyStats()).copy(currentWeight = updatedCurrent)
            cur.copy(weightLogs = remaining, bodyStats = bs)
        }
        if (updatedCurrent != previousCurrent && _state.value.gym.sets.any { it.date == DateUtils.todayStr() }) {
            recalculateGymSetsForDate(DateUtils.todayStr(), updatedCurrent)
        }
        refreshAchievementsAndStreak()
        showMessage("Weight entry removed.")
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
        refreshAchievementsAndStreak()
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
        refreshAchievementsAndStreak()
    }

    // ---- Activity & Steps ----
    fun setTodaySteps(steps: Int) {
        val clamped = steps.coerceIn(0, 200_000)
        persist { it.copy(todaySteps = clamped) }
        if (clamped > 0) {
            autoPushIfEnabled { ctx -> HealthConnectManager.pushSteps(ctx, clamped, DateUtils.todayStr()) }
        }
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
        refreshAchievementsAndStreak()
    }

    // ---- Vitals ----
    fun addVitalsLog(log: VitalsLog) {
        persist { it.copy(vitalsLogs = it.vitalsLogs + log.copy(id = uid(), date = DateUtils.todayStr(), timestamp = DateUtils.nowIso())) }
        refreshAchievementsAndStreak()
        showMessage("Vitals saved.")
    }

    fun removeVitalsLog(id: String) {
        persist { it.copy(vitalsLogs = it.vitalsLogs.filterNot { v -> v.id == id }) }
        refreshAchievementsAndStreak()
    }

    // ---- Gym ----
    private fun effectiveRpe(rpe: Double?, rir: Int?): Double? =
        rpe ?: rir?.let { (10 - it).coerceIn(1, 10).toDouble() }

    private fun recalculateGymSetsForDate(targetDate: String, bodyWeightKg: Double) {
        val currentSets = _state.value.gym.sets
        if (currentSets.none { it.date == targetDate }) return
        val updated = currentSets.map { s ->
            if (s.date == targetDate) {
                val effRpe = effectiveRpe(s.rpe, s.rir)
                val mins = if (s.minutes > 0) s.minutes else HealthCalculations.estimateStrengthSetMinutes(s.setType, s.reps, effRpe)
                val cals = HealthCalculations.calculateStrengthSetCalories(bodyWeightKg, s.muscle, s.setType, s.reps, effRpe, mins)
                s.copy(minutes = mins, calories = cals)
            } else s
        }
        persistGym { it.copy(sets = updated) }
        syncDailyGymWorkout(updated, targetDate, bodyWeightKg)
    }

    private fun syncDailyGymWorkout(
        sets: List<StrengthSet>,
        targetDate: String = DateUtils.todayStr(),
        bodyWeight: Double = _state.value.bodyWeightKg
    ) {
        val daySets = sets.filter { it.date == targetDate }
        val working = daySets.filter { it.setType != "warmup" }
        val totalMinutes = daySets.sumOf {
            val effRpe = effectiveRpe(it.rpe, it.rir)
            if (it.minutes > 0) it.minutes else HealthCalculations.estimateStrengthSetMinutes(it.setType, it.reps, effRpe)
        }
        val totalCals = daySets.sumOf {
            val effRpe = effectiveRpe(it.rpe, it.rir)
            val mins = if (it.minutes > 0) it.minutes else HealthCalculations.estimateStrengthSetMinutes(it.setType, it.reps, effRpe)
            HealthCalculations.calculateStrengthSetCalories(bodyWeight, it.muscle, it.setType, it.reps, effRpe, mins)
        }
        val names = working.ifEmpty { daySets }.map { it.exercise }.distinct().joinToString(", ")

        var syncedWorkout: WorkoutLog? = null
        persist { cur ->
            // Only replace the auto-synced gym entry (or legacy "Gym: " synced entries).
            // Never delete manual Activity workouts or AI-Coach logged strength workouts!
            val withoutOld = cur.workoutLogs.filterNot {
                it.id == "gym-$targetDate" ||
                    (it.date == targetDate && it.type == "Strength Training" && !it.id.startsWith("hc_") && it.notes?.startsWith("Gym: ") == true)
            }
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
        val cleanReps = reps.coerceIn(1, 500)
        val cleanRpe = rpe?.takeIf { it.isFinite() && it in 1.0..10.0 }
        val cleanRir = rir?.takeIf { it in 0..10 }
        val isBw = bodyweight || weight <= 0.0
        val cleanWeight = if (bodyweight) 0.0 else weight.coerceIn(0.0, 1000.0)
        val today = DateUtils.todayStr()
        val existingSet = editId?.let { id -> _state.value.gym.sets.firstOrNull { it.id == id } }
        val targetDate = existingSet?.date ?: today
        val effRpe = effectiveRpe(cleanRpe, cleanRir)
        val mins = HealthCalculations.estimateStrengthSetMinutes(setType, cleanReps, effRpe)
        val cals = HealthCalculations.calculateStrengthSetCalories(_state.value.bodyWeightKg, muscle, setType, cleanReps, effRpe, mins)
        val currentSets = _state.value.gym.sets
        val previousForEx = currentSets.filter { it.exercise == exercise && it.setType != "warmup" && it.id != editId }
        val beforeBest = if (isBw) {
            previousForEx.maxOfOrNull { it.reps.toDouble() } ?: 0.0
        } else {
            previousForEx.maxOfOrNull { HealthCalculations.e1rm(it.weight, it.reps) } ?: 0.0
        }

        val updated = if (editId != null) {
            currentSets.map { s ->
                if (s.id == editId) s.copy(
                    exercise = exercise, muscle = muscle, setType = setType,
                    weight = cleanWeight, reps = cleanReps,
                    rpe = cleanRpe, rir = cleanRir, bodyweight = bodyweight, minutes = mins, calories = cals
                ) else s
            }
        } else {
            currentSets + StrengthSet(
                id = uid(), date = targetDate, exercise = exercise, muscle = muscle,
                setType = setType, weight = cleanWeight,
                reps = cleanReps, rpe = cleanRpe, rir = cleanRir, bodyweight = bodyweight,
                minutes = mins, calories = cals, timestamp = DateUtils.nowIso()
            )
        }
        persistGym { it.copy(sets = updated) }
        syncDailyGymWorkout(updated, targetDate)
        refreshAchievementsAndStreak()
        if (editId == null && (setType == "working" || setType == "superset")) {
            startRestTimer(_state.value.gym.restSeconds)
        }
        val after = if (isBw) cleanReps.toDouble() else HealthCalculations.e1rm(cleanWeight, cleanReps)
        val sessionBurn = updated.filter { it.date == targetDate }.sumOf { it.calories }
        return when {
            editId != null -> "Set updated · Session burn: $sessionBurn kcal est."
            setType != "warmup" && beforeBest > 0 && after > beforeBest && isBw ->
                "New PR for $exercise! $cleanReps reps BW · +$cals kcal"
            setType != "warmup" && beforeBest > 0 && after > beforeBest ->
                "New PR for $exercise! e1RM $after kg · +$cals kcal"
            else -> "Set saved (+$cals kcal) · Session total: $sessionBurn kcal"
        }
    }

    fun repeatGymSet(set: StrengthSet) {
        val today = DateUtils.todayStr()
        val effRpe = effectiveRpe(set.rpe, set.rir)
        val mins = HealthCalculations.estimateStrengthSetMinutes(set.setType, set.reps, effRpe)
        val cals = HealthCalculations.calculateStrengthSetCalories(_state.value.bodyWeightKg, set.muscle, set.setType, set.reps, effRpe, mins)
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
            val effRpe = effectiveRpe(s.rpe, s.rir)
            val mins = HealthCalculations.estimateStrengthSetMinutes(s.setType, s.reps, effRpe)
            val cals = HealthCalculations.calculateStrengthSetCalories(bw, s.muscle, s.setType, s.reps, effRpe, mins)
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
        refreshAchievementsAndStreak()
    }

    fun addCustomRoutine(name: String, exercises: List<RoutineExercise>) {
        if (name.isBlank() || exercises.isEmpty()) return
        persistGym { it.copy(routines = it.routines + Routine(uid(), name.trim(), exercises)) }
        showMessage("Routine saved.")
    }

    fun deleteRoutine(id: String) {
        persistGym { it.copy(routines = it.routines.filterNot { r -> r.id == id }) }
    }

    fun addCustomExercise(name: String, muscle: String, bodyweight: Boolean = false) {
        if (name.isBlank()) return
        persistGym { it.copy(customExercises = it.customExercises + ExerciseDef(name.trim(), muscle, bodyweight)) }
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
    fun saveApiKeys(keys: ApiKeys, silent: Boolean = false) {
        val clean = ApiKeys(
            geminiApiKey = NetworkServices.sanitizeApiKey(keys.geminiApiKey),
            groqApiKey = NetworkServices.sanitizeApiKey(keys.groqApiKey),
            glmApiKey = NetworkServices.sanitizeApiKey(keys.glmApiKey),
            openRouterApiKey = NetworkServices.sanitizeApiKey(keys.openRouterApiKey)
        )
        repo.saveApiKeys(clean)
        _state.update { it.copy(apiKeys = clean) }
        if (!silent) showMessage("API keys saved locally on device.")
    }

    suspend fun testBuiltInGemini(): NetworkServices.AiResult<String> =
        FirebaseAiService.testConnection()

    suspend fun testApiKey(provider: String, key: String): NetworkServices.AiResult<String> {
        val res = NetworkServices.testKey(provider, NetworkServices.sanitizeApiKey(key))
        _state.update { it.copy(providerRemainingToday = NetworkServices.getAllLiveRemaining()) }
        return res
    }

    fun sendChatMessage(text: String) {
        val clean = text.trim()
        if (clean.isEmpty() || _state.value.aiLoading) return
        val userMsg = ChatMessage(uid(), "user", clean, DateUtils.nowIso(), isError = false)
        val updatedHistory = _state.value.data.chatMessages + userMsg
        persist { it.copy(chatMessages = updatedHistory) }
        _state.update { it.copy(aiLoading = true) }

        val ctx = buildUserContextString()
        val apiHistory = updatedHistory.filterNot { it.isError }
        viewModelScope.launch {
            val savedKeys = _state.value.apiKeys
            val res = if (savedKeys.hasAnyKey()) {
                val keyRes = NetworkServices.chat(savedKeys, apiHistory, ctx)
                if (keyRes is NetworkServices.AiResult.Success || NetworkServices.sanitizeApiKey(savedKeys.geminiApiKey).isNotEmpty()) {
                    keyRes
                } else {
                    val fbRes = kotlinx.coroutines.withTimeoutOrNull(12_000L) {
                        FirebaseAiService.chat(apiHistory, ctx)
                    } ?: NetworkServices.AiResult.Error("Built-in Gemini timed out.")
                    when {
                        fbRes is NetworkServices.AiResult.Success -> fbRes
                        keyRes is NetworkServices.AiResult.Error && fbRes is NetworkServices.AiResult.Error ->
                            NetworkServices.AiResult.Error("${keyRes.message} | Built-in Gemini: ${fbRes.message}")
                        else -> keyRes
                    }
                }
            } else {
                FirebaseAiService.chat(apiHistory, ctx)
            }
            when (res) {
                is NetworkServices.AiResult.Success -> {
                    val parsed = CoachActionParser.parse(res.data)
                    val summary = if (parsed.actions.isNotEmpty()) {
                        applyCoachActions(parsed.actions)
                    } else emptyList()
                    val reply = ChatMessage(
                        id = uid(),
                        role = "assistant",
                        content = parsed.visibleText,
                        timestamp = DateUtils.nowIso(),
                        isError = false,
                        loggedSummary = summary
                    )
                    persist { it.copy(chatMessages = it.chatMessages + reply) }
                    if (summary.isNotEmpty()) {
                        showMessage("Synced ${summary.size} update${if (summary.size == 1) "" else "s"} to Home & Analytics!")
                    }
                }
                is NetworkServices.AiResult.Error -> {
                    val reply = ChatMessage(uid(), "assistant", res.message, DateUtils.nowIso(), isError = true)
                    persist { it.copy(chatMessages = it.chatMessages + reply) }
                }
            }
            _state.update { it.copy(aiLoading = false) }
        }
    }

    internal fun applyCoachActions(actions: List<CoachActionParser.CoachAction>): List<String> {
        val today = DateUtils.todayStr()
        val nowIso = DateUtils.nowIso()
        val nowTime = DateUtils.nowTime()
        val summary = mutableListOf<String>()
        val bw = _state.value.bodyWeightKg
        val allExercises = com.scorpioproductions.weightpro.data.DEFAULT_EXERCISES + _state.value.gym.customExercises

        val newFoods = mutableListOf<FoodLogEntry>()
        val newGymSets = mutableListOf<StrengthSet>()
        val newWorkouts = mutableListOf<WorkoutLog>()
        val newWater = mutableListOf<HydrationLog>()
        val newSleep = mutableListOf<SleepLog>()
        val newWeights = mutableListOf<WeightLog>()
        val newVitals = mutableListOf<VitalsLog>()
        var updatedSteps: Int? = null
        var latestWeightLogged: Double? = null

        for (action in actions) {
            when (action) {
                is CoachActionParser.CoachAction.LogFood -> {
                    newFoods += FoodLogEntry(
                        id = uid(),
                        date = today,
                        meal = action.meal,
                        foodId = "coach_${uid()}",
                        foodName = action.name,
                        quantity = action.quantity,
                        unit = action.unit,
                        calories = action.calories,
                        protein = action.protein,
                        carbs = action.carbs,
                        fat = action.fat,
                        timestamp = nowIso
                    )
                    summary += "${action.name} · ${action.calories.roundToInt()} kcal (${action.meal})"
                }
                is CoachActionParser.CoachAction.LogGymSet -> {
                    val resolvedMuscle = CoachActionParser.resolveExerciseMuscle(action.exercise, allExercises, action.muscle)
                    val effRpe = effectiveRpe(action.rpe, action.rir)
                    val mins = HealthCalculations.estimateStrengthSetMinutes(action.setType, action.reps, effRpe)
                    val cals = HealthCalculations.calculateStrengthSetCalories(bw, resolvedMuscle, action.setType, action.reps, effRpe, mins)
                    repeat(action.sets) { idx ->
                        newGymSets += StrengthSet(
                            id = uid(),
                            date = today,
                            exercise = action.exercise,
                            muscle = resolvedMuscle,
                            setType = action.setType,
                            weight = if (action.bodyweight) 0.0 else action.weight,
                            reps = action.reps,
                            rpe = action.rpe,
                            rir = action.rir,
                            bodyweight = action.bodyweight,
                            minutes = mins,
                            calories = cals,
                            timestamp = "${nowIso}_c$idx"
                        )
                    }
                    val totalCals = cals * action.sets
                    val loadLabel = if (action.bodyweight) "BW" else "${action.weight}kg"
                    summary += "${action.exercise} ${action.sets}×${action.reps} @ $loadLabel (+$totalCals kcal)"
                }
                is CoachActionParser.CoachAction.LogWorkout -> {
                    val cals = HealthCalculations.calculateCaloriesFromMET(action.met, bw, action.durationMinutes)
                    newWorkouts += WorkoutLog(
                        id = uid(),
                        date = today,
                        type = action.activity,
                        durationMinutes = action.durationMinutes,
                        caloriesBurned = cals,
                        notes = action.notes ?: "Logged via AI Coach"
                    )
                    summary += "${action.activity} ${action.durationMinutes} min (+$cals kcal)"
                }
                is CoachActionParser.CoachAction.LogWater -> {
                    newWater += HydrationLog(id = uid(), date = today, amountMl = action.amountMl, timestamp = nowTime)
                    summary += "Water +${action.amountMl} ml"
                }
                is CoachActionParser.CoachAction.LogSleep -> {
                    val light = max(0.0, action.totalHours - action.deepHours - action.remHours - action.awakeHours)
                    val quality = HealthCalculations.calculateSleepQuality(action.totalHours, action.deepHours, action.remHours, action.awakeHours)
                    newSleep += SleepLog(
                        id = uid(),
                        date = today,
                        totalHours = action.totalHours,
                        deepHours = action.deepHours,
                        remHours = action.remHours,
                        lightHours = light,
                        awakeHours = action.awakeHours,
                        quality = quality,
                        bedtime = action.bedtime,
                        wakeTime = action.wakeTime
                    )
                    summary += "Sleep ${"%.1f".format(action.totalHours)} h (Score $quality)"
                }
                is CoachActionParser.CoachAction.LogWeight -> {
                    newWeights += WeightLog(
                        id = uid(),
                        date = today,
                        weight = action.weightKg,
                        bodyFat = action.bodyFat,
                        notes = action.notes ?: "Logged via AI Coach"
                    )
                    latestWeightLogged = action.weightKg
                    summary += "Weight ${"%.1f".format(action.weightKg)} kg"
                }
                is CoachActionParser.CoachAction.LogSteps -> {
                    val cur = updatedSteps ?: _state.value.data.todaySteps
                    updatedSteps = (if (action.addToCurrent) cur + action.steps else action.steps).coerceIn(0, 200_000)
                    summary += "Steps ${"%,d".format(updatedSteps)}"
                }
                is CoachActionParser.CoachAction.LogVitals -> {
                    newVitals += VitalsLog(
                        id = uid(),
                        date = today,
                        timestamp = nowIso,
                        heartRateResting = action.heartRateResting,
                        spo2 = action.spo2,
                        bpSystolic = action.bpSystolic,
                        bpDiastolic = action.bpDiastolic,
                        bloodGlucose = action.bloodGlucose,
                        bloodGlucoseType = action.bloodGlucoseType
                    )
                    val parts = buildList {
                        action.heartRateResting?.let { add("HR $it") }
                        if (action.bpSystolic != null && action.bpDiastolic != null) add("BP ${action.bpSystolic}/${action.bpDiastolic}")
                        action.spo2?.let { add("SpO2 $it%") }
                        action.bloodGlucose?.let { add("Glucose $it") }
                    }.joinToString(" · ")
                    summary += "Vitals: $parts"
                }
            }
        }

        if (summary.isEmpty()) return emptyList()

        persist { cur ->
            val mergedWeights = if (newWeights.isNotEmpty()) (cur.weightLogs + newWeights).sortedBy { it.date } else cur.weightLogs
            val nextBodyStats = if (latestWeightLogged != null) {
                (cur.bodyStats ?: BodyStats()).copy(currentWeight = latestWeightKg(mergedWeights, latestWeightLogged))
            } else cur.bodyStats
            cur.copy(
                foodLogs = cur.foodLogs + newFoods,
                workoutLogs = cur.workoutLogs + newWorkouts,
                hydrationLogs = cur.hydrationLogs + newWater,
                sleepLogs = cur.sleepLogs + newSleep,
                weightLogs = mergedWeights,
                bodyStats = nextBodyStats,
                todaySteps = updatedSteps ?: cur.todaySteps,
                vitalsLogs = cur.vitalsLogs + newVitals
            )
        }

        if (newGymSets.isNotEmpty()) {
            val updatedSets = _state.value.gym.sets + newGymSets
            persistGym { it.copy(sets = updatedSets) }
            syncDailyGymWorkout(updatedSets, today, latestWeightLogged ?: bw)
        } else if (latestWeightLogged != null && _state.value.gym.sets.any { it.date == today }) {
            recalculateGymSetsForDate(today, latestWeightLogged)
        }

        newWater.forEach { w -> autoPushIfEnabled { ctx -> HealthConnectManager.pushWater(ctx, w) } }
        newSleep.forEach { s -> autoPushIfEnabled { ctx -> HealthConnectManager.pushSleep(ctx, s) } }
        newWeights.forEach { w -> autoPushIfEnabled { ctx -> HealthConnectManager.pushWeight(ctx, w) } }
        newWorkouts.forEach { w -> autoPushIfEnabled { ctx -> HealthConnectManager.pushWorkout(ctx, w) } }
        updatedSteps?.let { st ->
            if (st > 0) autoPushIfEnabled { ctx -> HealthConnectManager.pushSteps(ctx, st, today) }
        }
        refreshAchievementsAndStreak()
        return summary
    }

    fun clearChat() {
        persist { it.copy(chatMessages = emptyList()) }
    }

    private fun buildUserContextString(): String {
        val s = _state.value.data
        val today = DateUtils.todayStr()
        val days7 = DateUtils.lastNDays(7, today)
        val todayFoods = s.foodLogs.filter { it.date == today }
        val eaten = todayFoods.sumOf { it.calories }.roundToInt()
        val protein = todayFoods.sumOf { it.protein }.roundToInt()
        val carbs = todayFoods.sumOf { it.carbs }.roundToInt()
        val fat = todayFoods.sumOf { it.fat }.roundToInt()
        val mealList = todayFoods.takeLast(8).joinToString(", ") { "${it.foodName} (${it.calories.roundToInt()} kcal)" }
            .ifBlank { "None logged yet" }
        val water = s.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl }
        val sleep = s.sleepLogs.lastOrNull { it.date == today }
        val todayWorkouts = s.workoutLogs.filter { it.date == today }
        val gymBurn = todayWorkouts.filter { HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
        val cardioBurn = todayWorkouts.filterNot { HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
        val workoutBurn = gymBurn + cardioBurn
        val stepBurn = HealthCalculations.stepsToCalories(s.todaySteps, _state.value.bodyWeightKg)
        val burn7 = s.workoutLogs.filter { it.date in days7 }.sumOf { it.caloriesBurned }
        val workoutCount7 = s.workoutLogs.count { it.date in days7 }
        val bs = s.bodyStats
        val bmi = if (bs != null) HealthCalculations.calculateBMI(bs.currentWeight, bs.height) else 0.0
        val conds = s.healthConditions?.summaryList()?.joinToString(", ").orEmpty().ifBlank { "None" }
        val favIds = s.favoriteFoods.toSet()
        val favNames = if (favIds.isNotEmpty()) {
            val allFoods = s.customFoods.map { it.id to it.name } + _state.value.foodDatabase.map { it.id to it.name }
            allFoods.filter { it.first in favIds }.map { it.second }.distinct().take(10).joinToString(", ")
        } else ""
        val gymTodaySets = _state.value.gym.sets.filter { it.date == today }
        val gymSummary = if (gymTodaySets.isNotEmpty()) {
            val working = gymTodaySets.count { it.setType != "warmup" }
            val muscles = gymTodaySets.map { it.muscle }.distinct().joinToString(", ")
            val burn = gymTodaySets.sumOf { it.calories }
            val lifts = gymTodaySets.groupBy { it.exercise }.entries.take(6).joinToString("; ") { (ex, list) ->
                val sample = list.last()
                val load = if (sample.bodyweight) "BW" else "${sample.weight}kg"
                "$ex ${list.size}×${sample.reps} @$load"
            }
            "$working working sets (${gymTodaySets.size} total) · $muscles · ~$burn kcal est. [$lifts]"
        } else "None logged yet"
        val latestVital = s.vitalsLogs.lastOrNull()
        val vitalSummary = latestVital?.let { v ->
            buildList {
                v.heartRateResting?.let { add("HR $it bpm") }
                if (v.bpSystolic != null && v.bpDiastolic != null) add("BP ${v.bpSystolic}/${v.bpDiastolic}")
                v.spo2?.let { add("SpO2 $it%") }
                v.bloodGlucose?.let { add("Glucose $it mg/dL") }
            }.joinToString(", ").ifBlank { "None" }
        } ?: "None"
        return """
            - Today's Date: $today
            - Name: ${s.user?.name ?: "User"}
            - Age: ${s.user?.age ?: "N/A"}, Gender: ${s.user?.gender ?: "N/A"}
            - Height: ${bs?.height ?: "N/A"} cm, Weight: ${bs?.currentWeight ?: "N/A"} kg, Target: ${bs?.targetWeight ?: "N/A"} kg
            - BMI: $bmi (${HealthCalculations.getBMICategory(bmi)})
            - Activity: ${s.lifestyle?.activityLevel ?: "N/A"}, Goal: ${s.lifestyle?.goal ?: "N/A"}, Diet: ${s.lifestyle?.dietaryPreference ?: "N/A"}
            - Conditions: $conds
            - Favorite Foods: ${favNames.ifBlank { "None saved yet" }}
            - Today's Gym Session: $gymSummary
            - Daily Calorie Goal: ${s.dailyGoals?.calorieGoal ?: 2000} kcal, Eaten today: $eaten kcal (Protein ${protein}g, Carbs ${carbs}g, Fat ${fat}g)
            - Today's Logged Foods: $mealList
            - Active Energy Burned Today: ${workoutBurn + stepBurn} kcal (Gym: $gymBurn, Cardio: $cardioBurn, Steps: $stepBurn)
            - Net Calories: ${eaten - workoutBurn - stepBurn} kcal
            - Last 7 Days: $workoutCount7 workouts, $burn7 kcal burned
            - Water today: $water ml (goal ${s.dailyGoals?.waterGoalMl ?: 2500} ml), Steps: ${s.todaySteps}
            - Sleep today: ${sleep?.totalHours ?: 0.0} h${sleep?.let { " (Score ${it.quality}/100)" } ?: ""}
            - Latest Vitals: $vitalSummary
            - Current Streak: ${s.streaks.currentStreak} days

            ${CoachActionParser.AUTO_LOG_PROTOCOL}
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
                val curStatus = _state.value.data.healthConnectStatus
                val isConnectedNow = granted.isNotEmpty()
                val permsChanged = granted != curStatus.permissions.toSet()
                if (isConnectedNow != curStatus.connected || permsChanged) {
                    persist {
                        it.copy(
                            healthConnectStatus = it.healthConnectStatus.copy(
                                connected = isConnectedNow,
                                provider = if (isConnectedNow) "health_connect" else "none",
                                permissions = granted.toList()
                            )
                        )
                    }
                }
            } else {
                _state.update { it.copy(hcGrantedPermissions = emptySet()) }
                if (_state.value.data.healthConnectStatus.connected) {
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
        val cleanWeights = parsed.weightLogs
            .filter { it.date.isNotBlank() && it.weight.isFinite() && it.weight in 2.0..500.0 }
            .distinctBy { it.id.ifBlank { "${it.date}_${it.weight}" } }
            .sortedBy { it.date }
        val cleanFoods = parsed.foodLogs
            .filter {
                it.date.isNotBlank() &&
                    it.calories.isFinite() && it.calories >= 0.0 &&
                    it.protein.isFinite() && it.protein >= 0.0 &&
                    it.carbs.isFinite() && it.carbs >= 0.0 &&
                    it.fat.isFinite() && it.fat >= 0.0 &&
                    it.quantity.isFinite() && it.quantity > 0.0
            }
            .distinctBy { it.id.ifBlank { "${it.date}_${it.foodName}_${it.timestamp}" } }
        val cleanMeasurements = parsed.bodyMeasurements
            .filter { it.date.isNotBlank() }
            .distinctBy { it.id.ifBlank { it.date } }
        val cleanSleep = parsed.sleepLogs
            .filter { it.date.isNotBlank() && it.totalHours.isFinite() && it.totalHours in 0.1..24.0 }
            .distinctBy { it.id.ifBlank { "${it.date}_${it.bedtime}_${it.wakeTime}" } }
        val cleanHydration = parsed.hydrationLogs
            .filter { it.date.isNotBlank() && it.amountMl in 1..10_000 }
            .distinctBy { it.id.ifBlank { "${it.date}_${it.timestamp}_${it.amountMl}" } }
        val cleanWorkouts = parsed.workoutLogs
            .filter { it.date.isNotBlank() && it.durationMinutes in 1..1440 && it.caloriesBurned >= 0 }
            .distinctBy { it.id.ifBlank { "${it.date}_${it.type}_${it.durationMinutes}" } }
        val cleanVitals = parsed.vitalsLogs
            .filter { it.date.isNotBlank() }
            .distinctBy { it.id.ifBlank { "${it.date}_${it.timestamp}" } }
        val cleanPhotos = parsed.progressPhotos
            .filter { it.date.isNotBlank() && it.photoPath.isNotBlank() }
            .distinctBy { it.id.ifBlank { "${it.date}_${it.photoPath}" } }
        val cleanCustomFoods = parsed.customFoods
            .filter { it.name.isNotBlank() && it.caloriesPer100g.isFinite() && it.caloriesPer100g >= 0.0 }
            .distinctBy { it.id.ifBlank { it.name.lowercase() } }
        val cleanFavorites = parsed.favoriteFoods
            .filter { it.isNotBlank() }
            .distinctBy { it.lowercase() }
        val latestWeight = cleanWeights.lastOrNull()?.weight

        persist { cur ->
            val mergedStats = parsed.bodyStats?.let { bs ->
                if (latestWeight != null) bs.copy(currentWeight = latestWeight) else bs
            } ?: cur.bodyStats?.let { bs ->
                if (latestWeight != null) bs.copy(currentWeight = latestWeight) else bs
            }
            parsed.copy(
                user = parsed.user ?: cur.user,
                account = parsed.user ?: parsed.account ?: cur.account,
                onboardingComplete = (parsed.user != null) || parsed.onboardingComplete,
                bodyStats = mergedStats,
                foodLogs = cleanFoods,
                weightLogs = cleanWeights,
                bodyMeasurements = cleanMeasurements,
                sleepLogs = cleanSleep,
                hydrationLogs = cleanHydration,
                workoutLogs = cleanWorkouts,
                vitalsLogs = cleanVitals,
                progressPhotos = cleanPhotos,
                customFoods = cleanCustomFoods,
                favoriteFoods = cleanFavorites,
                todaySteps = parsed.todaySteps.coerceAtLeast(0),
                gym = null
            )
        }
        parsed.gym?.let { g ->
            val cleanSets = g.sets
                .filter { it.date.isNotBlank() && it.exercise.isNotBlank() && it.reps in 1..1000 && it.weight.isFinite() && it.weight in 0.0..2000.0 && it.calories >= 0 }
                .distinctBy { it.id.ifBlank { "${it.date}_${it.exercise}_${it.timestamp}_${it.reps}" } }
                .map { if (it.setType.isBlank()) it.copy(setType = "working") else it }
            val cleanGym = g.copy(
                sets = cleanSets,
                restSeconds = if (g.restSeconds > 0) g.restSeconds else 90,
                customExercises = g.customExercises.filter { it.name.isNotBlank() }.distinctBy { it.name.lowercase() },
                routines = if (g.routines.isEmpty()) defaultRoutines() else g.routines.distinctBy { it.id }
            )
            persistGym { cleanGym }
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
                introDoneThisSession = true,
                foodDatabase = it.foodDatabase
            )
        }
        showMessage("All local data cleared.")
    }

    // ---- Streaks & Achievements ----
    internal fun computeStreaksFromSnapshot(s: AppDataSnapshot, today: String): StreakData {
        val activeDates = buildSet {
            s.foodLogs.forEach { if (it.date.isNotBlank()) add(it.date) }
            s.workoutLogs.forEach { if (it.date.isNotBlank()) add(it.date) }
            s.hydrationLogs.forEach { if (it.date.isNotBlank()) add(it.date) }
            s.sleepLogs.forEach { if (it.date.isNotBlank()) add(it.date) }
        }
        if (activeDates.isEmpty()) return StreakData()

        val sorted = activeDates.sorted()
        var longest = 1
        var run = 1
        for (i in 1 until sorted.size) {
            if (DateUtils.addDays(sorted[i - 1], 1) == sorted[i]) {
                run += 1
                if (run > longest) longest = run
            } else {
                run = 1
            }
        }

        val anchor = when {
            today in activeDates -> today
            DateUtils.addDays(today, -1) in activeDates -> DateUtils.addDays(today, -1)
            else -> null
        }
        var current = 0
        if (anchor != null) {
            var cursor: String = anchor
            while (cursor in activeDates) {
                current += 1
                cursor = DateUtils.addDays(cursor, -1)
            }
        }

        return StreakData(
            currentStreak = current,
            longestStreak = max(longest, current),
            lastActiveDate = sorted.last(),
            startDate = sorted.first(),
            totalActiveDays = activeDates.size
        )
    }

    private fun refreshAchievementsAndStreak() {
        val s = _state.value.data
        val today = DateUtils.todayStr()
        val updatedStreaks = computeStreaksFromSnapshot(s, today)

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

        if (updatedStreaks != s.streaks || newAchievements != s.achievements) {
            persist { it.copy(streaks = updatedStreaks, achievements = newAchievements) }
        }
    }
}
