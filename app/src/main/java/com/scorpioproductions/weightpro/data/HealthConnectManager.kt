package com.scorpioproductions.weightpro.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.BloodPressureRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HydrationRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.health.connect.client.units.Energy
import androidx.health.connect.client.units.Mass
import androidx.health.connect.client.units.Volume
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import kotlin.math.roundToInt

/**
 * Clean, safe wrapper around the official Android Health Connect Jetpack SDK (1.1.0).
 * Every API 26+ / java.time call is safely gated behind Build.VERSION.SDK_INT >= O.
 * All writes attach deterministic metadata.clientRecordId to prevent duplicates.
 */
object HealthConnectManager {

    const val HC_PACKAGE = "com.google.android.apps.healthdata"

    enum class Availability {
        AVAILABLE,
        NEEDS_INSTALL_OR_UPDATE,
        UNAVAILABLE
    }

    data class SyncSummary(
        val stepsRead: Int = 0,
        val activeCaloriesRead: Int = 0,
        val weightsAdded: Int = 0,
        val sleepAdded: Int = 0,
        val workoutsRead: Int = 0,
        val vitalsRead: Boolean = false,
        val recordsWritten: Int = 0,
        val message: String = "",
        val error: String? = null,
        val pulledSteps: Int? = null,
        val pulledWeights: List<WeightLog> = emptyList(),
        val pulledSleep: List<SleepLog> = emptyList(),
        val pulledWorkouts: List<WorkoutLog> = emptyList(),
        val pulledVital: VitalsLog? = null,
        val syncedAtIso: String = DateUtils.nowIso()
    )

    data class PermissionItem(
        val permission: String,
        val label: String,
        val isWrite: Boolean
    )

    fun permissionItems(): List<PermissionItem> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return emptyList()
        return Api26Impl.permissionItems()
    }

    fun allPermissions(): Set<String> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return emptySet()
        return Api26Impl.allPermissions
    }

    fun requestPermissionsContract() = PermissionController.createRequestPermissionResultContract()

    fun getAvailability(context: Context): Availability {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return Availability.UNAVAILABLE
        return Api26Impl.getAvailability(context)
    }

    suspend fun getGrantedPermissions(context: Context): Set<String> = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@withContext emptySet()
        Api26Impl.getGrantedPermissions(context)
    }

    suspend fun syncAll(
        context: Context,
        snapshot: AppDataSnapshot,
        gym: GymStoreData
    ): SyncSummary = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return@withContext SyncSummary(error = "Health Connect requires Android 8.0 or newer.")
        }
        Api26Impl.syncAll(context, snapshot, gym)
    }

    suspend fun pushWorkout(context: Context, workout: WorkoutLog): Boolean = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@withContext false
        Api26Impl.pushWorkout(context, workout)
    }

    suspend fun pushWeight(context: Context, log: WeightLog): Boolean = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@withContext false
        Api26Impl.pushWeight(context, log)
    }

    suspend fun pushWater(context: Context, log: HydrationLog): Boolean = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@withContext false
        Api26Impl.pushWater(context, log)
    }

    suspend fun pushSleep(context: Context, log: SleepLog): Boolean = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@withContext false
        Api26Impl.pushSleep(context, log)
    }

    fun openInstallOrUpdateIntent(): Intent {
        return Intent(Intent.ACTION_VIEW).apply {
            setPackage("com.android.vending")
            data = Uri.parse("market://details?id=$HC_PACKAGE&url=healthconnect%3A%2F%2Fonboarding")
            putExtra("overlay", true)
            putExtra("callerId", "com.aistudio.weightpro.wpkxmt")
        }
    }

    fun openHealthConnectSettingsIntent(context: Context): Intent {
        val action = if (Build.VERSION.SDK_INT >= 34) {
            "android.health.connect.action.HEALTH_HOME_SETTINGS"
        } else {
            HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS
        }
        val intent = Intent(action)
        return if (intent.resolveActivity(context.packageManager) != null) {
            intent
        } else {
            Intent(android.provider.Settings.ACTION_SETTINGS)
        }
    }

    @RequiresApi(Build.VERSION_CODES.O)
    private object Api26Impl {
        val allPermissions: Set<String> by lazy {
            setOf(
                HealthPermission.getReadPermission(StepsRecord::class),
                HealthPermission.getWritePermission(StepsRecord::class),
                HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
                HealthPermission.getWritePermission(ActiveCaloriesBurnedRecord::class),
                HealthPermission.getReadPermission(ExerciseSessionRecord::class),
                HealthPermission.getWritePermission(ExerciseSessionRecord::class),
                HealthPermission.getReadPermission(WeightRecord::class),
                HealthPermission.getWritePermission(WeightRecord::class),
                HealthPermission.getReadPermission(SleepSessionRecord::class),
                HealthPermission.getWritePermission(SleepSessionRecord::class),
                HealthPermission.getReadPermission(HydrationRecord::class),
                HealthPermission.getWritePermission(HydrationRecord::class),
                HealthPermission.getReadPermission(HeartRateRecord::class),
                HealthPermission.getReadPermission(BloodPressureRecord::class),
                HealthPermission.getReadPermission(OxygenSaturationRecord::class)
            )
        }

        fun permissionItems(): List<PermissionItem> = listOf(
            PermissionItem(HealthPermission.getReadPermission(StepsRecord::class), "Steps (Read)", false),
            PermissionItem(HealthPermission.getWritePermission(StepsRecord::class), "Steps (Write)", true),
            PermissionItem(HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class), "Active Calories (Read)", false),
            PermissionItem(HealthPermission.getWritePermission(ActiveCaloriesBurnedRecord::class), "Active Calories (Write)", true),
            PermissionItem(HealthPermission.getReadPermission(ExerciseSessionRecord::class), "Workouts (Read)", false),
            PermissionItem(HealthPermission.getWritePermission(ExerciseSessionRecord::class), "Workouts (Write)", true),
            PermissionItem(HealthPermission.getReadPermission(WeightRecord::class), "Weight (Read)", false),
            PermissionItem(HealthPermission.getWritePermission(WeightRecord::class), "Weight (Write)", true),
            PermissionItem(HealthPermission.getReadPermission(SleepSessionRecord::class), "Sleep (Read)", false),
            PermissionItem(HealthPermission.getWritePermission(SleepSessionRecord::class), "Sleep (Write)", true),
            PermissionItem(HealthPermission.getReadPermission(HydrationRecord::class), "Water (Read)", false),
            PermissionItem(HealthPermission.getWritePermission(HydrationRecord::class), "Water (Write)", true),
            PermissionItem(HealthPermission.getReadPermission(HeartRateRecord::class), "Heart Rate", false),
            PermissionItem(HealthPermission.getReadPermission(BloodPressureRecord::class), "Blood Pressure", false),
            PermissionItem(HealthPermission.getReadPermission(OxygenSaturationRecord::class), "SpO2", false)
        )

        fun getAvailability(context: Context): Availability {
            return when (HealthConnectClient.getSdkStatus(context, HC_PACKAGE)) {
                HealthConnectClient.SDK_AVAILABLE -> Availability.AVAILABLE
                HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> Availability.NEEDS_INSTALL_OR_UPDATE
                else -> Availability.UNAVAILABLE
            }
        }

        private fun client(context: Context): HealthConnectClient? {
            if (getAvailability(context) != Availability.AVAILABLE) return null
            return runCatching { HealthConnectClient.getOrCreate(context) }.getOrNull()
        }

        suspend fun getGrantedPermissions(context: Context): Set<String> {
            val c = client(context) ?: return emptySet()
            return runCatching { c.permissionController.getGrantedPermissions() }.getOrDefault(emptySet())
        }

        private fun zoneOffset(instant: Instant = Instant.now()): ZoneOffset =
            ZoneId.systemDefault().rules.getOffset(instant)

        private fun dayBounds(dateStr: String): Pair<Instant, Instant> {
            val ld = runCatching { LocalDate.parse(dateStr) }.getOrElse { LocalDate.now() }
            val zone = ZoneId.systemDefault()
            val start = ld.atStartOfDay(zone).toInstant()
            val end = ld.plusDays(1).atStartOfDay(zone).toInstant()
            return start to end
        }

        private fun workoutTypeToHc(type: String): Int = when (type.lowercase()) {
            "strength training", "gym/weights", "weights", "gym" -> ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING
            "run", "running" -> ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
            "walk", "walking" -> ExerciseSessionRecord.EXERCISE_TYPE_WALKING
            "cycle", "cycling" -> ExerciseSessionRecord.EXERCISE_TYPE_BIKING
            "swim", "swimming" -> ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL
            "yoga" -> ExerciseSessionRecord.EXERCISE_TYPE_YOGA
            "hiit" -> ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING
            "badminton" -> ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON
            "football" -> ExerciseSessionRecord.EXERCISE_TYPE_SOCCER
            "cricket" -> ExerciseSessionRecord.EXERCISE_TYPE_CRICKET
            "dance", "aerobics" -> ExerciseSessionRecord.EXERCISE_TYPE_DANCING
            else -> ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT
        }

        private fun hcTypeToName(type: Int): String = when (type) {
            ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "Strength Training"
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "Run"
            ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "Walk"
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "Cycle"
            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL,
            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "Swim"
            ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "Yoga"
            ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "HIIT"
            ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON -> "Badminton"
            ExerciseSessionRecord.EXERCISE_TYPE_SOCCER -> "Football"
            ExerciseSessionRecord.EXERCISE_TYPE_CRICKET -> "Cricket"
            ExerciseSessionRecord.EXERCISE_TYPE_DANCING -> "Dance"
            else -> "Workout"
        }

        private fun manualMeta(clientRecordId: String): Metadata =
            Metadata.manualEntry(clientRecordId = clientRecordId)

        suspend fun pushWorkout(context: Context, workout: WorkoutLog): Boolean {
            val c = client(context) ?: return false
            val granted = runCatching { c.permissionController.getGrantedPermissions() }.getOrDefault(emptySet())
            val writeEx = HealthPermission.getWritePermission(ExerciseSessionRecord::class)
            val writeCal = HealthPermission.getWritePermission(ActiveCaloriesBurnedRecord::class)
            if (writeEx !in granted && writeCal !in granted) return false

            val (dayStart, _) = dayBounds(workout.date)
            val mins = workout.durationMinutes.coerceIn(1, 600).toLong()
            val start = dayStart.plus(17, ChronoUnit.HOURS)
            val end = start.plus(mins, ChronoUnit.MINUTES)
            val offset = zoneOffset(start)
            val records = mutableListOf<androidx.health.connect.client.records.Record>()

            if (writeEx in granted) {
                records.add(
                    ExerciseSessionRecord(
                        startTime = start,
                        startZoneOffset = offset,
                        endTime = end,
                        endZoneOffset = offset,
                        exerciseType = workoutTypeToHc(workout.type),
                        title = workout.type,
                        notes = workout.notes ?: "Logged in Weight Pro",
                        metadata = manualMeta("wp_ex_${workout.id}")
                    )
                )
            }
            if (writeCal in granted && workout.caloriesBurned > 0) {
                records.add(
                    ActiveCaloriesBurnedRecord(
                        startTime = start,
                        startZoneOffset = offset,
                        endTime = end,
                        endZoneOffset = offset,
                        energy = Energy.kilocalories(workout.caloriesBurned.toDouble()),
                        metadata = manualMeta("wp_kcal_${workout.id}")
                    )
                )
            }
            if (records.isEmpty()) return false
            return runCatching { c.insertRecords(records); true }.getOrDefault(false)
        }

        suspend fun pushWeight(context: Context, log: WeightLog): Boolean {
            val c = client(context) ?: return false
            val granted = runCatching { c.permissionController.getGrantedPermissions() }.getOrDefault(emptySet())
            if (HealthPermission.getWritePermission(WeightRecord::class) !in granted) return false
            if (log.weight !in 2.0..500.0) return false
            val (dayStart, _) = dayBounds(log.date)
            val time = dayStart.plus(7, ChronoUnit.HOURS)
            val rec = WeightRecord(
                time = time,
                zoneOffset = zoneOffset(time),
                weight = Mass.kilograms(log.weight),
                metadata = manualMeta("wp_wt_${log.id}")
            )
            return runCatching { c.insertRecords(listOf(rec)); true }.getOrDefault(false)
        }

        suspend fun pushWater(context: Context, log: HydrationLog): Boolean {
            val c = client(context) ?: return false
            val granted = runCatching { c.permissionController.getGrantedPermissions() }.getOrDefault(emptySet())
            if (HealthPermission.getWritePermission(HydrationRecord::class) !in granted) return false
            if (log.amountMl <= 0) return false
            val (dayStart, _) = dayBounds(log.date)
            val parsedTime = runCatching { LocalTime.parse(log.timestamp) }.getOrElse { LocalTime.NOON }
            val start = dayStart.plus(parsedTime.hour.toLong(), ChronoUnit.HOURS)
                .plus(parsedTime.minute.toLong(), ChronoUnit.MINUTES)
            val end = start.plus(1, ChronoUnit.MINUTES)
            val offset = zoneOffset(start)
            val rec = HydrationRecord(
                startTime = start,
                startZoneOffset = offset,
                endTime = end,
                endZoneOffset = offset,
                volume = Volume.milliliters(log.amountMl.toDouble()),
                metadata = manualMeta("wp_water_${log.id}")
            )
            return runCatching { c.insertRecords(listOf(rec)); true }.getOrDefault(false)
        }

        suspend fun pushSleep(context: Context, log: SleepLog): Boolean {
            val c = client(context) ?: return false
            val granted = runCatching { c.permissionController.getGrantedPermissions() }.getOrDefault(emptySet())
            if (HealthPermission.getWritePermission(SleepSessionRecord::class) !in granted) return false
            if (log.totalHours <= 0.0 || log.totalHours > 24.0) return false
            val (dayStart, _) = dayBounds(log.date)
            val end = dayStart.plus(7, ChronoUnit.HOURS)
            val start = end.minus((log.totalHours * 60.0).roundToInt().toLong(), ChronoUnit.MINUTES)
            val offset = zoneOffset(end)
            val rec = SleepSessionRecord(
                startTime = start,
                startZoneOffset = offset,
                endTime = end,
                endZoneOffset = offset,
                title = "Sleep (Weight Pro)",
                metadata = manualMeta("wp_sleep_${log.id}")
            )
            return runCatching { c.insertRecords(listOf(rec)); true }.getOrDefault(false)
        }

        suspend fun syncAll(
            context: Context,
            snapshot: AppDataSnapshot,
            gym: GymStoreData
        ): SyncSummary {
            val c = client(context)
                ?: return SyncSummary(error = "Health Connect is not installed or unavailable on this device.")
            val granted = runCatching { c.permissionController.getGrantedPermissions() }
                .getOrElse { return SyncSummary(error = "Could not check Health Connect permissions: ${it.message}") }
            if (granted.isEmpty()) {
                return SyncSummary(error = "No Health Connect permissions granted yet. Tap Connect first.")
            }

            val today = DateUtils.todayStr()
            val (todayStart, todayEnd) = dayBounds(today)
            val now = Instant.now()
            val last14Start = now.minus(14, ChronoUnit.DAYS)
            val last7Start = now.minus(7, ChronoUnit.DAYS)
            val zone = ZoneId.systemDefault()

            var stepsRead = 0
            var pulledSteps: Int? = null
            var activeCalRead = 0
            val pulledWeights = mutableListOf<WeightLog>()
            val pulledSleep = mutableListOf<SleepLog>()
            val pulledWorkouts = mutableListOf<WorkoutLog>()
            var pulledVital: VitalsLog? = null
            var recordsWritten = 0

            // 1. Read today's aggregated steps (deduplicates across phone + watch!)
            if (HealthPermission.getReadPermission(StepsRecord::class) in granted) {
                runCatching {
                    val agg = c.aggregate(
                        AggregateRequest(
                            metrics = setOf(StepsRecord.COUNT_TOTAL),
                            timeRangeFilter = TimeRangeFilter.between(todayStart, now.coerceAtLeast(todayStart.plusSeconds(1)))
                        )
                    )
                    val total = agg[StepsRecord.COUNT_TOTAL]?.toInt()
                    if (total != null && total > 0) {
                        stepsRead = total
                        pulledSteps = total
                    }
                }
            }

            // 2. Read today's active calories burned
            if (HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class) in granted) {
                runCatching {
                    val agg = c.aggregate(
                        AggregateRequest(
                            metrics = setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL),
                            timeRangeFilter = TimeRangeFilter.between(todayStart, now.coerceAtLeast(todayStart.plusSeconds(1)))
                        )
                    )
                    activeCalRead = agg[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories?.roundToInt() ?: 0
                }
            }

            // 3. Read recent weight records (skip Weight Pro's own client IDs)
            if (HealthPermission.getReadPermission(WeightRecord::class) in granted) {
                runCatching {
                    val existingDates = snapshot.weightLogs.map { it.date }.toSet()
                    val res = c.readRecords(
                        ReadRecordsRequest(
                            WeightRecord::class,
                            timeRangeFilter = TimeRangeFilter.between(last14Start, now)
                        )
                    )
                    res.records.forEach { rec ->
                        val cid = rec.metadata.clientRecordId.orEmpty()
                        if (cid.startsWith("wp_")) return@forEach
                        val date = rec.time.atZone(zone).toLocalDate().toString()
                        val kg = (rec.weight.inKilograms * 10.0).roundToInt() / 10.0
                        if (date !in existingDates && kg in 2.0..500.0 && pulledWeights.none { it.date == date }) {
                            pulledWeights.add(
                                WeightLog(
                                    id = "hc_wt_${date}",
                                    date = date,
                                    weight = kg,
                                    notes = "Synced from Health Connect"
                                )
                            )
                        }
                    }
                }
            }

            // 4. Read sleep sessions with stages
            if (HealthPermission.getReadPermission(SleepSessionRecord::class) in granted) {
                runCatching {
                    val existingDates = snapshot.sleepLogs.map { it.date }.toSet()
                    val res = c.readRecords(
                        ReadRecordsRequest(
                            SleepSessionRecord::class,
                            timeRangeFilter = TimeRangeFilter.between(last7Start, now)
                        )
                    )
                    res.records.forEach { rec ->
                        if (rec.metadata.clientRecordId.orEmpty().startsWith("wp_")) return@forEach
                        val endLocal = rec.endTime.atZone(zone)
                        val startLocal = rec.startTime.atZone(zone)
                        val date = endLocal.toLocalDate().toString()
                        if (date in existingDates || pulledSleep.any { it.date == date }) return@forEach
                        val totalHrs = ChronoUnit.MINUTES.between(rec.startTime, rec.endTime) / 60.0
                        if (totalHrs !in 0.5..24.0) return@forEach
                        var deepMin = 0L
                        var remMin = 0L
                        var awakeMin = 0L
                        rec.stages.forEach { st ->
                            val m = ChronoUnit.MINUTES.between(st.startTime, st.endTime).coerceAtLeast(0L)
                            when (st.stage) {
                                SleepSessionRecord.STAGE_TYPE_DEEP -> deepMin += m
                                SleepSessionRecord.STAGE_TYPE_REM -> remMin += m
                                SleepSessionRecord.STAGE_TYPE_AWAKE,
                                SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> awakeMin += m
                            }
                        }
                        val deepH = (deepMin / 6.0).roundToInt() / 10.0
                        val remH = (remMin / 6.0).roundToInt() / 10.0
                        val awakeH = (awakeMin / 6.0).roundToInt() / 10.0
                        val lightH = (totalHrs - deepH - remH - awakeH).coerceAtLeast(0.0)
                        val score = HealthCalculations.calculateSleepQuality(totalHrs, deepH, remH, awakeH)
                        pulledSleep.add(
                            SleepLog(
                                id = "hc_sleep_$date",
                                date = date,
                                totalHours = (totalHrs * 10.0).roundToInt() / 10.0,
                                deepHours = deepH,
                                remHours = remH,
                                lightHours = (lightH * 10.0).roundToInt() / 10.0,
                                awakeHours = awakeH,
                                quality = score,
                                bedtime = "%02d:%02d".format(startLocal.hour, startLocal.minute),
                                wakeTime = "%02d:%02d".format(endLocal.hour, endLocal.minute)
                            )
                        )
                    }
                }
            }

            // 5. Read exercise sessions from other apps (watches, Google Fit, Samsung Health)
            if (HealthPermission.getReadPermission(ExerciseSessionRecord::class) in granted) {
                runCatching {
                    val existingIds = snapshot.workoutLogs.map { it.id }.toSet()
                    val bodyWeight = snapshot.bodyStats?.currentWeight?.takeIf { it > 0 } ?: 70.0
                    val res = c.readRecords(
                        ReadRecordsRequest(
                            ExerciseSessionRecord::class,
                            timeRangeFilter = TimeRangeFilter.between(last7Start, todayEnd)
                        )
                    )
                    res.records.forEach { rec ->
                        if (rec.metadata.clientRecordId.orEmpty().startsWith("wp_")) return@forEach
                        val id = "hc_ex_${rec.metadata.id}"
                        if (id in existingIds) return@forEach
                        val mins = ChronoUnit.MINUTES.between(rec.startTime, rec.endTime).toInt().coerceIn(1, 600)
                        val typeName = rec.title?.takeIf { it.isNotBlank() } ?: hcTypeToName(rec.exerciseType)
                        val date = rec.startTime.atZone(zone).toLocalDate().toString()
                        val met = when (rec.exerciseType) {
                            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> 8.3
                            ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> 6.8
                            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL,
                            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> 6.0
                            ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> 5.0
                            ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> 8.0
                            ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> 2.5
                            else -> 4.0
                        }
                        val estCal = HealthCalculations.calculateCaloriesFromMET(met, bodyWeight, mins)
                        pulledWorkouts.add(
                            WorkoutLog(
                                id = id,
                                date = date,
                                type = typeName,
                                durationMinutes = mins,
                                caloriesBurned = estCal,
                                notes = "Synced from Health Connect"
                            )
                        )
                    }
                }
            }

            // 6. Read latest Heart Rate / BP / SpO2
            var hrRest: Int? = null
            var hrMin: Int? = null
            var hrMax: Int? = null
            var bpSys: Int? = null
            var bpDia: Int? = null
            var spo2: Int? = null

            if (HealthPermission.getReadPermission(HeartRateRecord::class) in granted) {
                runCatching {
                    val res = c.readRecords(
                        ReadRecordsRequest(
                            HeartRateRecord::class,
                            timeRangeFilter = TimeRangeFilter.between(now.minus(24, ChronoUnit.HOURS), now)
                        )
                    )
                    val bpms = res.records.flatMap { it.samples }.map { it.beatsPerMinute.toInt() }.filter { it in 30..230 }
                    if (bpms.isNotEmpty()) {
                        hrMin = bpms.minOrNull()
                        hrMax = bpms.maxOrNull()
                        hrRest = bpms.sorted().take((bpms.size / 5).coerceAtLeast(1)).average().roundToInt()
                    }
                }
            }
            if (HealthPermission.getReadPermission(BloodPressureRecord::class) in granted) {
                runCatching {
                    val res = c.readRecords(
                        ReadRecordsRequest(
                            BloodPressureRecord::class,
                            timeRangeFilter = TimeRangeFilter.between(last7Start, now)
                        )
                    )
                    res.records.maxByOrNull { it.time }?.let { rec ->
                        bpSys = rec.systolic.inMillimetersOfMercury.roundToInt()
                        bpDia = rec.diastolic.inMillimetersOfMercury.roundToInt()
                    }
                }
            }
            if (HealthPermission.getReadPermission(OxygenSaturationRecord::class) in granted) {
                runCatching {
                    val res = c.readRecords(
                        ReadRecordsRequest(
                            OxygenSaturationRecord::class,
                            timeRangeFilter = TimeRangeFilter.between(last7Start, now)
                        )
                    )
                    res.records.maxByOrNull { it.time }?.let { rec ->
                        spo2 = rec.percentage.value.roundToInt().coerceIn(50, 100)
                    }
                }
            }
            if (hrRest != null || bpSys != null || spo2 != null) {
                pulledVital = VitalsLog(
                    id = "hc_vitals_$today",
                    date = today,
                    timestamp = DateUtils.nowIso(),
                    heartRateResting = hrRest,
                    heartRateMin = hrMin,
                    heartRateMax = hrMax,
                    bpSystolic = bpSys,
                    bpDiastolic = bpDia,
                    spo2 = spo2
                )
            }

            // 7. Push today's Weight Pro workouts, water, latest weight, sleep
            val toPush = mutableListOf<androidx.health.connect.client.records.Record>()
            val writeEx = HealthPermission.getWritePermission(ExerciseSessionRecord::class) in granted
            val writeCal = HealthPermission.getWritePermission(ActiveCaloriesBurnedRecord::class) in granted
            val writeSteps = HealthPermission.getWritePermission(StepsRecord::class) in granted
            val writeWt = HealthPermission.getWritePermission(WeightRecord::class) in granted
            val writeWater = HealthPermission.getWritePermission(HydrationRecord::class) in granted
            val writeSleep = HealthPermission.getWritePermission(SleepSessionRecord::class) in granted

            snapshot.workoutLogs.filter { it.date == today && !it.id.startsWith("hc_") }.forEach { w ->
                val mins = w.durationMinutes.coerceIn(1, 600).toLong()
                val start = todayStart.plus(17, ChronoUnit.HOURS)
                val end = start.plus(mins, ChronoUnit.MINUTES)
                val off = zoneOffset(start)
                if (writeEx) {
                    toPush.add(
                        ExerciseSessionRecord(
                            startTime = start, startZoneOffset = off,
                            endTime = end, endZoneOffset = off,
                            exerciseType = workoutTypeToHc(w.type),
                            title = w.type,
                            notes = w.notes ?: "Logged in Weight Pro",
                            metadata = manualMeta("wp_ex_${w.id}")
                        )
                    )
                }
                if (writeCal && w.caloriesBurned > 0) {
                    toPush.add(
                        ActiveCaloriesBurnedRecord(
                            startTime = start, startZoneOffset = off,
                            endTime = end, endZoneOffset = off,
                            energy = Energy.kilocalories(w.caloriesBurned.toDouble()),
                            metadata = manualMeta("wp_kcal_${w.id}")
                        )
                    )
                }
            }
            if (writeSteps && snapshot.todaySteps > 0 && (pulledSteps == null || snapshot.todaySteps > pulledSteps)) {
                val end = now.coerceAtLeast(todayStart.plusSeconds(60))
                val off = zoneOffset(todayStart)
                toPush.add(
                    StepsRecord(
                        count = snapshot.todaySteps.toLong(),
                        startTime = todayStart, startZoneOffset = off,
                        endTime = end, endZoneOffset = off,
                        metadata = manualMeta("wp_steps_$today")
                    )
                )
            }
            if (writeWt) {
                snapshot.weightLogs.filter { it.date == today && !it.id.startsWith("hc_") && it.weight in 2.0..500.0 }.forEach { w ->
                    val t = todayStart.plus(7, ChronoUnit.HOURS)
                    toPush.add(
                        WeightRecord(time = t, zoneOffset = zoneOffset(t), weight = Mass.kilograms(w.weight), metadata = manualMeta("wp_wt_${w.id}"))
                    )
                }
            }
            if (writeWater) {
                snapshot.hydrationLogs.filter { it.date == today && it.amountMl > 0 }.forEach { h ->
                    val lt = runCatching { LocalTime.parse(h.timestamp) }.getOrElse { LocalTime.NOON }
                    val st = todayStart.plus(lt.hour.toLong(), ChronoUnit.HOURS).plus(lt.minute.toLong(), ChronoUnit.MINUTES)
                    val en = st.plus(1, ChronoUnit.MINUTES)
                    val off = zoneOffset(st)
                    toPush.add(
                        HydrationRecord(startTime = st, startZoneOffset = off, endTime = en, endZoneOffset = off, volume = Volume.milliliters(h.amountMl.toDouble()), metadata = manualMeta("wp_water_${h.id}"))
                    )
                }
            }
            if (writeSleep) {
                snapshot.sleepLogs.filter { it.date == today && !it.id.startsWith("hc_") && it.totalHours in 0.5..24.0 }.forEach { sl ->
                    val en = todayStart.plus(7, ChronoUnit.HOURS)
                    val st = en.minus((sl.totalHours * 60.0).roundToInt().toLong(), ChronoUnit.MINUTES)
                    val off = zoneOffset(en)
                    toPush.add(
                        SleepSessionRecord(startTime = st, startZoneOffset = off, endTime = en, endZoneOffset = off, title = "Sleep (Weight Pro)", metadata = manualMeta("wp_sleep_${sl.id}"))
                    )
                }
            }

            if (toPush.isNotEmpty()) {
                runCatching {
                    toPush.chunked(500).forEach { chunk -> c.insertRecords(chunk) }
                    recordsWritten = toPush.size
                }
            }

            val parts = mutableListOf<String>()
            if (stepsRead > 0) parts.add("%,d steps".format(stepsRead))
            if (pulledWeights.isNotEmpty()) parts.add("${pulledWeights.size} weight")
            if (pulledSleep.isNotEmpty()) parts.add("${pulledSleep.size} sleep")
            if (pulledWorkouts.isNotEmpty()) parts.add("${pulledWorkouts.size} workouts")
            if (pulledVital != null) parts.add("vitals")
            if (recordsWritten > 0) parts.add("pushed $recordsWritten")

            val summaryMsg = if (parts.isEmpty()) "Connected · everything up to date" else "Synced: ${parts.joinToString(" · ")}"
            return SyncSummary(
                stepsRead = stepsRead,
                activeCaloriesRead = activeCalRead,
                weightsAdded = pulledWeights.size,
                sleepAdded = pulledSleep.size,
                workoutsRead = pulledWorkouts.size,
                vitalsRead = pulledVital != null,
                recordsWritten = recordsWritten,
                message = summaryMsg,
                pulledSteps = pulledSteps,
                pulledWeights = pulledWeights,
                pulledSleep = pulledSleep,
                pulledWorkouts = pulledWorkouts,
                pulledVital = pulledVital,
                syncedAtIso = DateUtils.nowIso()
            )
        }
    }
}
