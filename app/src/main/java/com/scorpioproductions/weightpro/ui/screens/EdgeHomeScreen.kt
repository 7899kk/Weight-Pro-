package com.scorpioproductions.weightpro.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsWalk
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.HealthAndSafety
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.MonitorWeight
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.WaterDrop
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.components.AuroraRing
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.MacroDistributionBar
import com.scorpioproductions.weightpro.ui.components.PlanRow
import com.scorpioproductions.weightpro.ui.components.StatTile
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.AuroraViolet
import com.scorpioproductions.weightpro.ui.theme.RingCalories
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.TileOrange
import com.scorpioproductions.weightpro.ui.theme.TilePink
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Polished Edge Dark + Aurora v3 home dashboard (also sharp in Light Porcelain mode).
 * Three hero rings, macro balance bar, quick actions, weight target card,
 * 2x2 At a Glance tiles, and Today's Plan checklist.
 */
@Composable
fun EdgeHomeScreen(
    state: AppUiState,
    onNavigate: (String) -> Unit,
    onDismissUpdate: () -> Unit = {}
) {
    val context = LocalContext.current
    val data = state.data
    val today = DateUtils.todayStr()
    val firstName = remember(data.user?.name) {
        (data.user?.name ?: "there").substringBefore(" ").ifBlank { "there" }
    }

    val todaysFood = remember(data.foodLogs, today) { data.foodLogs.filter { it.date == today } }
    val eaten = remember(todaysFood) { todaysFood.sumOf { it.calories }.roundToInt() }
    val protein = remember(todaysFood) { todaysFood.sumOf { it.protein } }
    val carbs = remember(todaysFood) { todaysFood.sumOf { it.carbs } }
    val fat = remember(todaysFood) { todaysFood.sumOf { it.fat } }

    val calorieGoal = data.dailyGoals?.calorieGoal ?: 2000
    val stepGoal = data.dailyGoals?.stepGoal ?: 8000
    val waterGoal = data.dailyGoals?.waterGoalMl ?: 2500
    val sleepGoal = data.dailyGoals?.sleepGoalHours ?: 8.0

    val water = remember(data.hydrationLogs, today) { data.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl } }
    val latestSleepToday = remember(data.sleepLogs, today) { data.sleepLogs.lastOrNull { it.date == today } }
    val sleepHours = latestSleepToday?.totalHours ?: 0.0
    val latestSleepAny = data.sleepLogs.lastOrNull()
    val gymBurn = remember(data.workoutLogs, state.gym.sets, today) {
        val logged = data.workoutLogs.filter { it.date == today && HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
        if (logged > 0) logged else state.gym.sets.filter { it.date == today }.sumOf { it.calories }
    }
    val cardioBurn = remember(data.workoutLogs, today) {
        data.workoutLogs.filter { it.date == today && !HealthCalculations.isStrengthWorkoutType(it.type) }.sumOf { it.caloriesBurned }
    }
    val stepBurn = remember(data.todaySteps, state.bodyWeightKg) {
        HealthCalculations.stepsToCalories(data.todaySteps, state.bodyWeightKg)
    }
    val balance = remember(eaten, calorieGoal, gymBurn, cardioBurn, stepBurn) {
        HealthCalculations.calculateDailyEnergyBalance(eaten, calorieGoal, gymBurn, cardioBurn, stepBurn)
    }
    val todayGymSets = remember(state.gym.sets, today) { state.gym.sets.filter { it.date == today } }
    val todayGymMins = remember(todayGymSets) {
        todayGymSets.sumOf { s ->
            val effRpe = s.rpe ?: s.rir?.let { (10 - it).coerceIn(1, 10).toDouble() }
            if (s.minutes > 0) s.minutes else HealthCalculations.estimateStrengthSetMinutes(s.setType, s.reps, effRpe)
        }
    }
    val restingHr = data.vitalsLogs.lastOrNull()?.heartRateResting
    val workoutsLast3 = remember(data.workoutLogs, today) {
        val last3Days = DateUtils.lastNDays(3, today).toSet()
        data.workoutLogs.count { it.date in last3Days }
    }
    val waterPct = if (waterGoal > 0) water.toFloat() / waterGoal.toFloat() else 0f
    val readiness = remember(latestSleepAny?.quality, latestSleepAny?.totalHours, waterPct, restingHr, workoutsLast3) {
        HealthCalculations.calculateReadinessScore(
            sleepQuality = latestSleepAny?.quality,
            sleepHours = latestSleepAny?.totalHours,
            waterPct = waterPct,
            restingHr = restingHr,
            workoutsLast3Days = workoutsLast3
        )
    }

    val isLbs = (data.bodyStats?.weightUnit ?: "kg").equals("lbs", ignoreCase = true)
    val unitLabel = if (isLbs) "lbs" else "kg"
    val sortedWeights = remember(data.weightLogs) { data.weightLogs.sortedBy { it.date } }
    val lastWeight = sortedWeights.lastOrNull()?.weight ?: data.bodyStats?.currentWeight ?: 0.0
    val startWeight = sortedWeights.firstOrNull()?.weight ?: lastWeight
    val targetWeight = data.bodyStats?.targetWeight ?: 0.0
    val weightProgress = remember(lastWeight, startWeight, targetWeight) {
        HealthCalculations.calculateWeightProgress(lastWeight, startWeight, targetWeight)
    }
    val kgToGo = max(0.0, abs(lastWeight - targetWeight))
    val displayLastWeight = if (isLbs) HealthCalculations.kgToLbs(lastWeight) else lastWeight
    val displayTargetWeight = if (isLbs) HealthCalculations.kgToLbs(targetWeight) else targetWeight
    val displayToGo = if (isLbs) HealthCalculations.kgToLbs(kgToGo) else kgToGo
    val weightPctInt = (weightProgress * 100f).roundToInt().coerceIn(0, 100)

    val stepsPct = if (stepGoal > 0) ((data.todaySteps.toDouble() / stepGoal) * 100.0).roundToInt().coerceAtMost(100) else 0
    val kcalLeft = balance.remainingVsGoalKcal
    val streak = data.streaks.currentStreak

    val glowAlpha = if (state.isDarkTheme) 0.14f else 0.06f
    val topGlowBrush = remember(glowAlpha) {
        Brush.verticalGradient(listOf(AuroraPrimary.copy(alpha = glowAlpha), Color.Transparent))
    }
    val weightProgressBrush = remember {
        Brush.horizontalGradient(listOf(AuroraViolet, RingWeight))
    }
    val mutedColor = MaterialTheme.colorScheme.onSurfaceVariant

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        // Lightweight non-scrolling top accent wash avoids per-frame full-screen radial gradient overdraw.
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(180.dp)
                .background(topGlowBrush)
        )
        Column(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.statusBars)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
        ) {
            Spacer(Modifier.height(14.dp))

        // Header: greeting + AI + Settings
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "${DateUtils.greeting()}, $firstName",
                    style = MaterialTheme.typography.headlineLarge,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = DateUtils.displayToday(),
                    style = MaterialTheme.typography.bodyMedium,
                    color = mutedColor
                )
            }
            EdgeRoundIconButton(
                icon = Icons.Filled.AutoAwesome,
                contentDescription = "Ask AI Coach",
                onClick = { onNavigate("ai_chat") },
                testTag = "home_ai_button"
            )
            Spacer(Modifier.width(4.dp))
            EdgeRoundIconButton(
                icon = Icons.Filled.Settings,
                contentDescription = "Settings",
                onClick = { onNavigate("settings") },
                testTag = "home_settings_button"
            )
        }

        // Non-intrusive GitHub release update banner (Play-Store-safe: opens verified browser link).
        val availableUpdate = state.availableUpdate
        if (availableUpdate != null && !state.updateBannerDismissed) {
            Spacer(Modifier.height(10.dp))
            EdgeCard(padding = 12.dp) {
                Row(
                    modifier = Modifier.fillMaxWidth().testTag("home_update_banner"),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(AuroraPrimary.copy(alpha = 0.14f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.SystemUpdate,
                            contentDescription = "Update available",
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Update v${availableUpdate.versionLabel} ready",
                            style = MaterialTheme.typography.titleSmall,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "Tap Update to download & install over current app",
                            fontSize = 11.sp,
                            color = mutedColor,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    TextButton(
                        onClick = {
                            val target = availableUpdate.apkAssetUrl ?: availableUpdate.downloadUrl
                            val safeUrl = NetworkServices.sanitizeGitHubReleaseUrl(target)
                            runCatching {
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl)))
                            }
                        },
                        modifier = Modifier.testTag("home_update_button")
                    ) {
                        Text("Update", fontWeight = FontWeight.SemiBold)
                    }
                    IconButton(
                        onClick = onDismissUpdate,
                        modifier = Modifier.testTag("home_update_dismiss")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Dismiss update notice",
                            tint = mutedColor,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }

        // Status chip: 1-tap Health Connect pill
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(
                        if (state.hcConnected) RingSleep.copy(alpha = 0.14f)
                        else MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                    )
                    .clickable { onNavigate("health_connect") }
                    .padding(horizontal = 12.dp, vertical = 7.dp)
                    .testTag("home_hc_pill"),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    Icons.Filled.HealthAndSafety,
                    contentDescription = "Health Connect",
                    tint = if (state.hcConnected) RingSleep else MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(14.dp)
                )
                Spacer(Modifier.width(5.dp))
                Text(
                    text = if (state.hcConnected) "Health Connect · Synced" else "Connect Health Connect",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (state.hcConnected) RingSleep else MaterialTheme.colorScheme.primary
                )
            }
        }

        // Three hero rings card + macro balance strip
        Spacer(Modifier.height(14.dp))
        EdgeCard(padding = 18.dp) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                HeroRingColumn(
                    value = eaten.toFloat(),
                    max = calorieGoal.toFloat(),
                    color = RingCalories,
                    icon = Icons.Filled.LocalFireDepartment,
                    label = "CALORIES",
                    mainText = "%,d".format(eaten),
                    subText = "of %,d".format(calorieGoal),
                    onClick = { onNavigate("food_log") }
                )
                HeroRingColumn(
                    value = water / 1000f,
                    max = waterGoal / 1000f,
                    color = RingWater,
                    icon = Icons.Filled.WaterDrop,
                    label = "WATER",
                    mainText = "${"%.1f".format(water / 1000.0)}L",
                    subText = "of ${"%.1f".format(waterGoal / 1000.0)}L",
                    onClick = { onNavigate("hydration") }
                )
                val sleepMain = if (sleepHours > 0) {
                    "${sleepHours.toInt()}h ${((sleepHours % 1.0) * 60).roundToInt()}m"
                } else "—"
                HeroRingColumn(
                    value = sleepHours.toFloat(),
                    max = sleepGoal.toFloat(),
                    color = RingSleep,
                    icon = Icons.Filled.Bedtime,
                    label = "SLEEP",
                    mainText = sleepMain,
                    subText = "of ${sleepGoal.toInt()}h",
                    onClick = { onNavigate("sleep") }
                )
            }
            Spacer(Modifier.height(16.dp))
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            Spacer(Modifier.height(12.dp))
            MacroDistributionBar(
                proteinG = protein,
                carbsG = carbs,
                fatG = fat,
                proteinColor = MaterialTheme.colorScheme.primary,
                carbsColor = RingWater,
                fatColor = RingWeight
            )
            Spacer(Modifier.height(8.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MacroDot("Protein", "${protein.roundToInt()}g", MaterialTheme.colorScheme.primary)
                MacroDot("Carbs", "${carbs.roundToInt()}g", RingWater)
                MacroDot("Fat", "${fat.roundToInt()}g", RingWeight)
            }
        }

        // Quick action pills
        Spacer(Modifier.height(12.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuickActionChip(
                icon = Icons.Filled.Restaurant,
                label = "Log Meal",
                tint = MaterialTheme.colorScheme.primary,
                onClick = { onNavigate("food_log") },
                modifier = Modifier.weight(1f),
                testTag = "quick_log_meal"
            )
            QuickActionChip(
                icon = Icons.Filled.CameraAlt,
                label = "Scan Food",
                tint = AuroraSoftViolet,
                onClick = { onNavigate("food_log_scan") },
                modifier = Modifier.weight(1f),
                testTag = "quick_scan_food"
            )
            QuickActionChip(
                icon = Icons.Filled.WaterDrop,
                label = "Water",
                tint = RingWater,
                onClick = { onNavigate("hydration") },
                modifier = Modifier.weight(1f),
                testTag = "quick_water"
            )
            QuickActionChip(
                icon = Icons.Filled.FitnessCenter,
                label = "Gym",
                tint = RingSleep,
                onClick = { onNavigate("gym") },
                modifier = Modifier.weight(1f),
                testTag = "quick_gym"
            )
        }

        // Daily Energy Balance & Readiness Card
        Spacer(Modifier.height(12.dp))
        EdgeCard(onClick = { onNavigate("analytics") }, padding = 14.dp) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("ENERGY BALANCE", style = MaterialTheme.typography.labelSmall, color = mutedColor)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Net %,d kcal".format(balance.netKcal),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "Burned %,d · Gym %d · Cardio %d · Steps %d".format(
                            balance.totalActiveBurnKcal, balance.gymBurnKcal, balance.cardioBurnKcal, balance.stepBurnKcal
                        ),
                        fontSize = 11.sp,
                        color = mutedColor,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Spacer(Modifier.width(10.dp))
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    val rColor = when {
                        readiness.score >= 82 -> RingSleep
                        readiness.score >= 64 -> MaterialTheme.colorScheme.primary
                        else -> RingWeight
                    }
                    AuroraRing(
                        value = readiness.score.toFloat(),
                        max = 100f,
                        color = rColor,
                        size = 54.dp,
                        strokeWidth = 6.dp
                    ) {
                        Text("${readiness.score}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = rColor)
                    }
                    Spacer(Modifier.height(2.dp))
                    Text("Readiness", fontSize = 10.sp, color = mutedColor)
                }
            }
        }

        // Weight card
        Spacer(Modifier.height(12.dp))
        EdgeCard(onClick = { onNavigate("weight_tracker") }, padding = 16.dp, modifier = Modifier.testTag("home_weight_card")) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Weight", style = MaterialTheme.typography.labelMedium, color = mutedColor)
                    Spacer(Modifier.height(4.dp))
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(
                            text = if (lastWeight > 0) "%.1f".format(displayLastWeight) else "—",
                            style = MaterialTheme.typography.displayLarge.copy(fontSize = 31.sp),
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Spacer(Modifier.width(4.dp))
                        Text(unitLabel, color = mutedColor, modifier = Modifier.padding(bottom = 5.dp))
                    }
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = buildString {
                            if (targetWeight > 0) append("Target ${"%.1f".format(displayTargetWeight)} $unitLabel") else append("Tap to set goal weight")
                            data.bodyStats?.targetDate?.takeIf { it.isNotBlank() }?.let { append(" by $it") }
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = mutedColor
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    AuroraRing(
                        value = weightProgress,
                        max = 1f,
                        color = if (targetWeight > 0 && kgToGo <= 0.05) RingSleep else RingWeight,
                        size = 62.dp,
                        strokeWidth = 7.dp
                    ) {
                        if (targetWeight > 0) {
                            Text(
                                text = "$weightPctInt%",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        } else {
                            Icon(Icons.Filled.MonitorWeight, contentDescription = null, tint = RingWeight, modifier = Modifier.size(18.dp))
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = when {
                            targetWeight <= 0 -> "No target set"
                            kgToGo > 0.05 -> "${"%.1f".format(displayToGo)} $unitLabel to go"
                            else -> "Target reached"
                        },
                        style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.sp),
                        color = if (targetWeight > 0 && kgToGo <= 0.05) RingSleep else mutedColor
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RoundedCornerShape(4.dp))
                    .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.09f))
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(weightProgress.coerceIn(0f, 1f))
                        .height(6.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(weightProgressBrush)
                )
            }
        }

        // Personalized AI Tips card (zero-key Firebase AI Logic)
        Spacer(Modifier.height(12.dp))
        EdgeCard(
            onClick = { onNavigate("ai_tips") },
            padding = 14.dp,
            modifier = Modifier.testTag("home_ai_tips_card")
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(
                            Brush.linearGradient(
                                listOf(AuroraPrimary.copy(alpha = 0.22f), AuroraSoftViolet.copy(alpha = 0.16f))
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.AutoAwesome,
                        contentDescription = "Personalized AI Tips",
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Personalized AI Tips",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "Fitness & weight advice from your real logs",
                        style = MaterialTheme.typography.bodySmall,
                        color = mutedColor,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.14f))
                        .padding(horizontal = 10.dp, vertical = 5.dp)
                ) {
                    Text(
                        text = "View",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }

        // At a glance 2x2 grid
        Spacer(Modifier.height(20.dp))
        Text("At a glance", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground)
        Spacer(Modifier.height(10.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(
                icon = Icons.AutoMirrored.Filled.DirectionsWalk,
                iconBg = RingSleep.copy(alpha = 0.16f),
                iconColor = RingSleep,
                title = "Steps",
                value = "%,d".format(data.todaySteps),
                foot = "$stepsPct% of ${"%,d".format(stepGoal)}",
                onClick = { onNavigate("activity") },
                modifier = Modifier.weight(1f),
                testTag = "tile_steps"
            )
            StatTile(
                icon = Icons.Filled.LocalFireDepartment,
                iconBg = TileOrange.copy(alpha = 0.16f),
                iconColor = TileOrange,
                title = "Active energy",
                value = "%,d".format(balance.totalActiveBurnKcal),
                unit = "kcal",
                foot = "Gym ${balance.gymBurnKcal} · Steps ${balance.stepBurnKcal}",
                onClick = { onNavigate("activity") },
                modifier = Modifier.weight(1f),
                testTag = "tile_energy"
            )
        }
        Spacer(Modifier.height(10.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatTile(
                icon = Icons.Filled.Favorite,
                iconBg = TilePink.copy(alpha = 0.16f),
                iconColor = TilePink,
                title = "Resting HR",
                value = restingHr?.toString() ?: "—",
                unit = if (restingHr != null) "bpm" else null,
                foot = if (restingHr != null) "Last reading" else "Add in Vitals",
                onClick = { onNavigate("vitals") },
                modifier = Modifier.weight(1f),
                testTag = "tile_hr"
            )
            StatTile(
                icon = Icons.Filled.Restaurant,
                iconBg = AuroraPrimary.copy(alpha = 0.16f),
                iconColor = MaterialTheme.colorScheme.primary,
                title = "Protein",
                value = "${protein.roundToInt()}",
                unit = "g",
                foot = "${todaysFood.size} item${if (todaysFood.size == 1) "" else "s"} logged today",
                onClick = { onNavigate("food_log") },
                modifier = Modifier.weight(1f),
                testTag = "tile_protein"
            )
        }

        // Today's plan
        Spacer(Modifier.height(20.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text("Today's plan", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground)
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(50))
                    .clickable { onNavigate("achievements") }
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Filled.EmojiEvents, contentDescription = null, tint = RingWeight, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(5.dp))
                Text("$streak day streak", fontSize = 11.sp, fontWeight = FontWeight.Medium, color = mutedColor)
            }
        }
        Spacer(Modifier.height(10.dp))
        EdgeCard(padding = 0.dp) {
            PlanRow(
                icon = Icons.Filled.Restaurant,
                tintColors = listOf(AuroraViolet, AuroraSoftViolet),
                title = "Log your next meal",
                subtitle = if (eaten > 0) "$eaten kcal eaten, $kcalLeft left" else "Start with breakfast",
                rightLabel = "Food",
                onClick = { onNavigate("food_log") },
                testTag = "plan_food"
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            PlanRow(
                icon = Icons.Filled.Add,
                tintColors = listOf(Color(0xFF3B82F6), RingWater),
                title = "Drink water",
                subtitle = "${"%.1f".format(water / 1000.0)} L of ${"%.1f".format(waterGoal / 1000.0)} L",
                rightLabel = "Water",
                onClick = { onNavigate("hydration") },
                testTag = "plan_water"
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            PlanRow(
                icon = Icons.Filled.MonitorWeight,
                tintColors = listOf(Color(0xFFEAB308), RingWeight),
                title = "Daily weigh-in",
                subtitle = when {
                    targetWeight > 0 && kgToGo > 0.05 -> "${"%.1f".format(displayToGo)} $unitLabel to target · $weightPctInt%"
                    targetWeight > 0 -> "Target reached!"
                    else -> "Tap to set goal weight"
                },
                rightLabel = "Weigh",
                onClick = { onNavigate("weight_tracker") },
                testTag = "plan_weigh"
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            PlanRow(
                icon = Icons.Filled.FitnessCenter,
                tintColors = listOf(Color(0xFF10B981), RingSleep),
                title = "Train today",
                subtitle = when {
                    todayGymSets.isNotEmpty() -> "${todayGymSets.size} sets · $todayGymMins min · $gymBurn kcal est."
                    balance.totalActiveBurnKcal > 0 -> "${balance.totalActiveBurnKcal} kcal burned today"
                    else -> "No workout logged yet"
                },
                rightLabel = "Gym",
                onClick = { onNavigate("gym") },
                testTag = "plan_gym"
            )
        }
        Spacer(Modifier.height(116.dp))
        }
    }
}

@Composable
private fun MacroDot(label: String, value: String, color: Color) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(modifier = Modifier.size(7.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(5.dp))
        Text(
            "$label ",
            fontSize = 11.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            value,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}

@Composable
private fun QuickActionChip(
    icon: ImageVector,
    label: String,
    tint: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    testTag: String
) {
    Column(
        modifier = modifier
            .height(62.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .testTag(testTag),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(icon, contentDescription = label, tint = tint, modifier = Modifier.size(19.dp))
        Spacer(Modifier.height(4.dp))
        Text(
            label,
            fontSize = 10.sp,
            fontWeight = FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1
        )
    }
}

@Composable
private fun EdgeRoundIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    testTag: String
) {
    Box(
        modifier = Modifier
            .size(48.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick)
            .testTag(testTag),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(42.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surface)
                .border(1.dp, MaterialTheme.colorScheme.outline, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = contentDescription, tint = MaterialTheme.colorScheme.onSurface, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun HeroRingColumn(
    value: Float,
    max: Float,
    color: Color,
    icon: ImageVector,
    label: String,
    mainText: String,
    subText: String,
    onClick: () -> Unit
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 4.dp)
    ) {
        AuroraRing(value = value, max = max, color = color, size = 84.dp, strokeWidth = 8.dp) {
            Icon(icon, contentDescription = label, tint = color, modifier = Modifier.size(22.dp))
        }
        Spacer(Modifier.height(8.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        Spacer(Modifier.height(2.dp))
        Text(mainText, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface, maxLines = 1)
        Text(subText, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
    }
}
