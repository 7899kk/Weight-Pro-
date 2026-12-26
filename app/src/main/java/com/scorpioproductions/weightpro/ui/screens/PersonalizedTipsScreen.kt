package com.scorpioproductions.weightpro.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.MonitorWeight
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.filled.WaterDrop
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.scorpioproductions.weightpro.data.PersonalizedTip
import com.scorpioproductions.weightpro.data.PersonalizedTipsResult
import com.scorpioproductions.weightpro.data.TipCategory
import com.scorpioproductions.weightpro.data.TipFocus
import com.scorpioproductions.weightpro.data.TipPriority
import com.scorpioproductions.weightpro.data.TipsUiState
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.RingCalories
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.PersonalizedTipsViewModel
import kotlin.math.roundToInt

@Composable
fun PersonalizedTipsScreen(
    state: AppUiState,
    onBack: () -> Unit,
    onNavigate: (String) -> Unit,
    tipsVm: PersonalizedTipsViewModel = viewModel()
) {
    val screenState by tipsVm.screenState.collectAsStateWithLifecycle()
    val uiState = screenState.uiState
    val isLoading = uiState is TipsUiState.Loading

    val today = remember { DateUtils.todayStr() }
    val days7 = remember(today) { DateUtils.lastNDays(7, today).toSet() }
    val todayCalories = remember(state.data.foodLogs, today) {
        state.data.foodLogs.filter { it.date == today }.sumOf { it.calories }.roundToInt()
    }
    val todayProtein = remember(state.data.foodLogs, today) {
        state.data.foodLogs.filter { it.date == today }.sumOf { it.protein }.roundToInt()
    }
    val todayWaterL = remember(state.data.hydrationLogs, today) {
        state.data.hydrationLogs.filter { it.date == today }.sumOf { it.amountMl } / 1000.0
    }
    val workouts7Count = remember(state.data.workoutLogs, state.gym.sets, days7) {
        val logCount = state.data.workoutLogs.count { it.date in days7 }
        val gymDays = state.gym.sets.filter { it.date in days7 }.map { it.date }.distinct().size
        maxOf(logCount, gymDays)
    }
    val weighInCount = state.data.weightLogs.size
    val sleepHoursToday = remember(state.data.sleepLogs, today) {
        state.data.sleepLogs.lastOrNull { it.date == today }?.totalHours ?: 0.0
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .navigationBarsPadding()
    ) {
        EdgeTopBar(
            title = "AI Fitness Tips",
            onBack = onBack,
            trailing = {
                IconButton(
                    onClick = { onNavigate("ai_diagnostics") },
                    modifier = Modifier.testTag("tips_diagnostics_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.VerifiedUser,
                        contentDescription = "AI diagnostics",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                IconButton(
                    onClick = { tipsVm.generateTips(state.data, state.gym, savedKeys = state.apiKeys) },
                    enabled = !isLoading,
                    modifier = Modifier.testTag("tips_refresh_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = "Regenerate tips",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        )

        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item(key = "intro_and_snapshot") {
                SnapshotCard(
                    weighIns = weighInCount,
                    todayCalories = todayCalories,
                    todayProtein = todayProtein,
                    steps = state.data.todaySteps,
                    waterL = todayWaterL,
                    sleepHours = sleepHoursToday,
                    workouts7 = workouts7Count
                )
            }

            item(key = "focus_chips") {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "Tip focus",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 2.dp)
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        TipFocus.entries.forEach { focus ->
                            FilterChip(
                                selected = screenState.selectedFocus == focus,
                                onClick = { tipsVm.selectFocus(focus) },
                                enabled = !isLoading,
                                label = { Text(focus.label) },
                                modifier = Modifier
                                    .heightIn(min = 48.dp)
                                    .testTag("tips_focus_${focus.name.lowercase()}")
                            )
                        }
                    }
                }
            }

            item(key = "generate_button") {
                AuroraPrimaryButton(
                    text = when {
                        isLoading -> "Analyzing Your Logs…"
                        uiState is TipsUiState.Success -> "Regenerate ${screenState.selectedFocus.label} Tips"
                        else -> "Generate Personalized Tips"
                    },
                    onClick = { tipsVm.generateTips(state.data, state.gym, savedKeys = state.apiKeys) },
                    enabled = !isLoading,
                    testTag = "tips_generate_button"
                )
            }

            when (uiState) {
                TipsUiState.Idle -> {
                    item(key = "idle_state") {
                        IdleTipsCard(
                            hasAnyLogs = weighInCount > 0 || todayCalories > 0 || workouts7Count > 0 || state.data.todaySteps > 0
                        )
                    }
                }
                TipsUiState.Loading -> {
                    item(key = "loading_state") {
                        EdgeCard(padding = 20.dp) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(28.dp),
                                    strokeWidth = 3.dp,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Building your personalized plan…",
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Spacer(Modifier.height(2.dp))
                                    Text(
                                        text = if (state.apiKeys.geminiApiKey.isNotBlank()) {
                                            "Reviewing your weight trend, meals, macros, workouts, water, and sleep with your Gemini API key."
                                        } else {
                                            "Reviewing your weight trend, meals, macros, workouts, water, and sleep with built-in Gemini."
                                        },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
                is TipsUiState.Error -> {
                    item(key = "error_state") {
                        ErrorTipsCard(
                            message = uiState.message,
                            onRetry = { tipsVm.generateTips(state.data, state.gym, savedKeys = state.apiKeys) },
                            onOpenDiagnostics = { onNavigate("ai_diagnostics") },
                            onOpenSettings = { onNavigate("settings") }
                        )
                    }
                }
                is TipsUiState.Success -> {
                    item(key = "result_header") {
                        TipsSummaryCard(result = uiState.result)
                    }
                    itemsIndexed(
                        items = uiState.result.tips,
                        key = { index, tip -> "${index}_${tip.title}" }
                    ) { _, tip ->
                        TipItemCard(
                            tip = tip,
                            onAction = { route -> onNavigate(route) }
                        )
                    }
                    item(key = "disclaimer") {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Info,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(16.dp).padding(top = 1.dp)
                            )
                            Text(
                                text = uiState.result.disclaimer,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SnapshotCard(
    weighIns: Int,
    todayCalories: Int,
    todayProtein: Int,
    steps: Int,
    waterL: Double,
    sleepHours: Double,
    workouts7: Int
) {
    EdgeCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(AuroraPrimary.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Filled.AutoAwesome,
                    contentDescription = null,
                    tint = AuroraPrimary,
                    modifier = Modifier.size(22.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Based on your real logs",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "Powered by Firebase AI Logic · Zero API key required",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        Spacer(Modifier.height(10.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            MetricChip("$weighIns weigh-ins", RingWeight)
            MetricChip("$todayCalories kcal today", RingCalories)
            MetricChip("${todayProtein}g protein", AuroraPrimary)
            MetricChip("%,d steps".format(steps), RingSleep)
            MetricChip("${"%.1f".format(waterL)}L water", RingWater)
            MetricChip(
                if (sleepHours > 0) "${"%.1f".format(sleepHours)}h sleep" else "No sleep today",
                RingSleep
            )
            MetricChip("$workouts7 workouts (7d)", AuroraSoftViolet)
        }
    }
}

@Composable
private fun IdleTipsCard(hasAnyLogs: Boolean) {
    EdgeCard {
        Text(
            text = if (hasAnyLogs) "Ready to analyze your progress" else "Start with a quick check-in",
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = if (hasAnyLogs) {
                "Tap Generate Personalized Tips to get 3–5 specific, prioritized actions grounded in your actual weight trend, calorie balance, workouts, water, and sleep."
            } else {
                "You have only a few logs so far, and you can still generate starter tips tailored to your profile and target weight — or log a meal and weigh-in first for sharper advice."
            },
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ErrorTipsCard(
    message: String,
    onRetry: () -> Unit,
    onOpenDiagnostics: () -> Unit,
    onOpenSettings: () -> Unit
) {
    EdgeCard {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = Icons.Filled.ErrorOutline,
                contentDescription = "Error",
                tint = StatusError,
                modifier = Modifier.size(22.dp)
            )
            Text(
                text = "Could not generate tips",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = StatusError
            )
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = message,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(12.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            FilledTonalButton(
                onClick = onRetry,
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("tips_retry_button")
            ) {
                Text("Retry")
            }
            OutlinedButton(
                onClick = onOpenDiagnostics,
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("tips_open_diagnostics_button")
            ) {
                Text("AI Diagnostics")
            }
            OutlinedButton(
                onClick = onOpenSettings,
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("tips_open_settings_button")
            ) {
                Text("Backup Keys")
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TipsSummaryCard(result: PersonalizedTipsResult) {
    EdgeCard {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            MetricChip("${result.focus.label} Focus", AuroraPrimary)
            if (result.modelUsed.isNotBlank()) {
                MetricChip(result.modelUsed, StatusSuccess)
            }
            if (result.generatedAtLabel.isNotBlank()) {
                MetricChip(result.generatedAtLabel, MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Spacer(Modifier.height(10.dp))
        Text(
            text = result.headline,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface
        )
        if (result.summary.isNotBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = result.summary,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun TipItemCard(
    tip: PersonalizedTip,
    onAction: (String) -> Unit
) {
    val (icon, tint, catLabel) = when (tip.category) {
        TipCategory.NUTRITION -> Triple(Icons.Filled.Restaurant, RingCalories, "Nutrition")
        TipCategory.WORKOUT -> Triple(Icons.Filled.FitnessCenter, RingSleep, "Workout")
        TipCategory.WEIGHT -> Triple(Icons.Filled.MonitorWeight, RingWeight, "Weight")
        TipCategory.HYDRATION -> Triple(Icons.Filled.WaterDrop, RingWater, "Hydration")
        TipCategory.RECOVERY -> Triple(Icons.Filled.Bedtime, AuroraSoftViolet, "Recovery")
    }
    val (priorityLabel, priorityColor) = when (tip.priority) {
        TipPriority.HIGH -> "High focus" to StatusWarning
        TipPriority.MEDIUM -> "Recommended" to AuroraPrimary
        TipPriority.LOW -> "Bonus" to StatusSuccess
    }

    EdgeCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(tint.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = catLabel,
                    tint = tint,
                    modifier = Modifier.size(20.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = tip.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = catLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = tint
                )
            }
            MetricChip(priorityLabel, priorityColor)
        }

        if (tip.metricHighlight.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
            ) {
                Text(
                    text = tip.metricHighlight,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Medium,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                )
            }
        }

        Spacer(Modifier.height(8.dp))
        Text(
            text = tip.body,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        if (tip.actionRoute.isNotBlank() && tip.actionLabel.isNotBlank()) {
            Spacer(Modifier.height(10.dp))
            OutlinedButton(
                onClick = { onAction(tip.actionRoute) },
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("tip_action_${tip.actionRoute}")
            ) {
                Text(
                    text = tip.actionLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.width(6.dp))
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp)
                )
            }
        }
    }
}

@Composable
private fun MetricChip(text: String, color: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(color.copy(alpha = 0.13f))
            .border(1.dp, color.copy(alpha = 0.28f), RoundedCornerShape(50))
            .padding(horizontal = 9.dp, vertical = 4.dp)
    ) {
        Text(
            text = text,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            color = color,
            maxLines = 1
        )
    }
}
