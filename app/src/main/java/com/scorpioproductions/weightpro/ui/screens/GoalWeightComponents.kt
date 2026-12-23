package com.scorpioproductions.weightpro.ui.screens

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.AuroraRing
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraViolet
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.abs
import kotlin.math.roundToInt

private fun goalFormatWeight(kg: Double, isLbs: Boolean): String =
    if (isLbs) "${"%.1f".format(Locale.US, HealthCalculations.kgToLbs(kg))} lbs"
    else "${"%.1f".format(Locale.US, kg)} kg"

private fun goalDisplayVal(kg: Double, isLbs: Boolean): Double =
    if (isLbs) HealthCalculations.kgToLbs(kg) else kg

private fun goalDateToUtcMillis(dateStr: String): Long? = runCatching {
    SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }.parse(dateStr)?.time
}.getOrNull()

private fun goalUtcMillisToDate(utcMillis: Long): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }
    return fmt.format(Date(utcMillis))
}

private fun daysBetweenDates(fromDate: String, toDate: String): Int? {
    val a = goalDateToUtcMillis(fromDate) ?: return null
    val b = goalDateToUtcMillis(toDate) ?: return null
    return ((b - a) / 86_400_000L).toInt()
}

@Composable
fun GoalWeightProgressCard(
    currentWeightKg: Double,
    startWeightKg: Double,
    targetWeightKg: Double,
    targetDate: String,
    today: String,
    isLbs: Boolean,
    onEditGoal: () -> Unit
) {
    val hasGoal = targetWeightKg in 2.0..500.0
    val hasCurrent = currentWeightKg in 2.0..500.0
    val rawProgress = remember(currentWeightKg, startWeightKg, targetWeightKg) {
        if (hasGoal && hasCurrent && startWeightKg in 2.0..500.0) {
            HealthCalculations.calculateWeightProgress(currentWeightKg, startWeightKg, targetWeightKg)
        } else 0f
    }
    val animatedProgress by animateFloatAsState(
        targetValue = rawProgress.coerceIn(0f, 1f),
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "goal_weight_progress"
    )
    val pctInt = (rawProgress * 100f).roundToInt().coerceIn(0, 100)
    val remainingKg = if (hasGoal && hasCurrent) abs(currentWeightKg - targetWeightKg) else 0.0
    val goalReached = hasGoal && hasCurrent && remainingKg <= 0.05
    val isLosingGoal = hasGoal && startWeightKg > targetWeightKg + 0.05
    val isGainingGoal = hasGoal && startWeightKg < targetWeightKg - 0.05

    val statusColor = when {
        !hasGoal -> MaterialTheme.colorScheme.onSurfaceVariant
        goalReached -> StatusSuccess
        pctInt >= 50 -> RingWeight
        else -> AuroraPrimary
    }
    val statusText = when {
        !hasGoal -> "No goal set"
        goalReached -> "Goal reached!"
        isLosingGoal -> "Losing · $pctInt%"
        isGainingGoal -> "Gaining · $pctInt%"
        else -> "Maintaining · $pctInt%"
    }

    val daysRemaining = remember(today, targetDate) {
        if (targetDate.isNotBlank()) daysBetweenDates(today, targetDate) else null
    }
    val weeklyPaceKg = remember(remainingKg, daysRemaining, goalReached) {
        if (!goalReached && daysRemaining != null && daysRemaining > 0 && remainingKg > 0.05) {
            remainingKg / (daysRemaining / 7.0)
        } else null
    }
    val aggressivePace = weeklyPaceKg != null && (
        (isLosingGoal && weeklyPaceKg > 1.0) || (!isLosingGoal && weeklyPaceKg > 0.75)
    )

    EdgeCard(modifier = Modifier.testTag("goal_weight_progress_card")) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                Icon(
                    imageVector = if (goalReached) Icons.Filled.CheckCircle else Icons.Filled.Flag,
                    contentDescription = null,
                    tint = statusColor,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text("Goal Weight Progress", style = MaterialTheme.typography.titleSmall)
            }
            TextButton(
                onClick = onEditGoal,
                modifier = Modifier.testTag("edit_goal_weight_button")
            ) {
                Icon(
                    imageVector = if (hasGoal) Icons.Filled.Edit else Icons.Filled.Add,
                    contentDescription = if (hasGoal) "Edit goal weight" else "Set goal weight",
                    modifier = Modifier.size(16.dp)
                )
                Spacer(Modifier.width(4.dp))
                Text(if (hasGoal) "Edit" else "Set Goal")
            }
        }

        if (!hasGoal) {
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Set a target weight and optional deadline to track milestones and weekly pace.",
                fontSize = 12.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(10.dp))
            AuroraPrimaryButton(
                text = "Set Goal Weight",
                onClick = onEditGoal,
                testTag = "set_goal_weight_cta"
            )
            return@EdgeCard
        }

        Spacer(Modifier.height(6.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            AuroraRing(
                value = animatedProgress,
                max = 1f,
                color = if (goalReached) StatusSuccess else RingWeight,
                size = 76.dp,
                strokeWidth = 8.dp
            ) {
                if (goalReached) {
                    Icon(
                        imageVector = Icons.Filled.CheckCircle,
                        contentDescription = "Goal reached",
                        tint = StatusSuccess,
                        modifier = Modifier.size(26.dp)
                    )
                } else {
                    Text(
                        text = "$pctInt%",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.testTag("goal_progress_percent")
                    )
                }
            }
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(statusColor.copy(alpha = 0.14f))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = statusText,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = statusColor,
                        modifier = Modifier.testTag("goal_status_badge")
                    )
                }
                Text(
                    text = if (goalReached) {
                        "Reached target of ${goalFormatWeight(targetWeightKg, isLbs)}"
                    } else if (hasCurrent) {
                        "${goalFormatWeight(remainingKg, isLbs)} remaining to ${goalFormatWeight(targetWeightKg, isLbs)}"
                    } else {
                        "Target: ${goalFormatWeight(targetWeightKg, isLbs)}"
                    },
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (targetDate.isNotBlank()) {
                    val dateInfo = when {
                        goalReached -> "Target date: $targetDate"
                        daysRemaining == null -> "By $targetDate"
                        daysRemaining < 0 -> "Past target date ($targetDate)"
                        daysRemaining == 0 -> "Target date is today"
                        weeklyPaceKg != null -> {
                            val paceVal = if (isLbs) HealthCalculations.kgToLbs(weeklyPaceKg) else weeklyPaceKg
                            val unit = if (isLbs) "lbs/wk" else "kg/wk"
                            val sign = if (isLosingGoal) "−" else if (isGainingGoal) "+" else ""
                            "$daysRemaining days left · $sign${"%.2f".format(Locale.US, paceVal)} $unit"
                        }
                        else -> "$daysRemaining days left · By $targetDate"
                    }
                    Text(
                        text = dateInfo,
                        fontSize = 11.sp,
                        color = if (aggressivePace || (daysRemaining != null && daysRemaining < 0 && !goalReached)) {
                            StatusWarning
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        }
                    )
                }
            }
        }

        Spacer(Modifier.height(12.dp))
        MilestoneProgressBar(
            progress = animatedProgress,
            goalReached = goalReached
        )
        Spacer(Modifier.height(4.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = if (startWeightKg in 2.0..500.0) "Start ${goalFormatWeight(startWeightKg, isLbs)}" else "0%",
                fontSize = 10.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Text(
                text = "50%",
                fontSize = 10.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Text(
                text = "Goal ${goalFormatWeight(targetWeightKg, isLbs)}",
                fontSize = 10.sp,
                fontWeight = FontWeight.Medium,
                color = if (goalReached) StatusSuccess else RingWeight
            )
        }

        if (aggressivePace) {
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Consider extending your target date for a steadier, sustainable weekly pace.",
                fontSize = 11.sp,
                color = StatusWarning
            )
        }
    }
}

@Composable
private fun MilestoneProgressBar(
    progress: Float,
    goalReached: Boolean
) {
    val trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.09f)
    val surfaceColor = MaterialTheme.colorScheme.surface
    val fillBrush = remember(goalReached) {
        if (goalReached) {
            Brush.horizontalGradient(listOf(AuroraPrimary, StatusSuccess))
        } else {
            Brush.horizontalGradient(listOf(AuroraViolet, RingWeight))
        }
    }

    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(16.dp)
    ) {
        val barH = 8.dp.toPx()
        val barTop = (size.height - barH) / 2f
        val radius = CornerRadius(barH / 2f, barH / 2f)

        drawRoundRect(
            color = trackColor,
            topLeft = Offset(0f, barTop),
            size = Size(size.width, barH),
            cornerRadius = radius
        )
        val fillW = (size.width * progress.coerceIn(0f, 1f))
        if (fillW > 2f) {
            drawRoundRect(
                brush = fillBrush,
                topLeft = Offset(0f, barTop),
                size = Size(fillW, barH),
                cornerRadius = radius
            )
        }
        // Subtle 25 / 50 / 75% milestone ticks
        listOf(0.25f, 0.50f, 0.75f).forEach { frac ->
            val tx = size.width * frac
            drawCircle(
                color = surfaceColor,
                radius = 2.5.dp.toPx(),
                center = Offset(tx, size.height / 2f)
            )
        }
        // Current marker knob
        val knobR = 5.5.dp.toPx()
        val knobX = fillW.coerceIn(knobR, (size.width - knobR).coerceAtLeast(knobR))
        drawCircle(color = surfaceColor, radius = knobR + 1.5.dp.toPx(), center = Offset(knobX, size.height / 2f))
        drawCircle(color = if (goalReached) StatusSuccess else RingWeight, radius = knobR, center = Offset(knobX, size.height / 2f))
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun GoalWeightDialog(
    currentWeightKg: Double,
    initialTargetKg: Double,
    initialTargetDate: String,
    heightCm: Double,
    today: String,
    isLbs: Boolean,
    onDismiss: () -> Unit,
    onSave: (targetWeightKg: Double, targetDate: String) -> Unit,
    onError: (String) -> Unit
) {
    val unitLabel = if (isLbs) "lbs" else "kg"
    val seedKg = when {
        initialTargetKg in 2.0..500.0 -> initialTargetKg
        currentWeightKg in 2.0..500.0 -> (currentWeightKg - 5.0).coerceAtLeast(2.0)
        else -> 70.0
    }
    var targetInput by remember {
        mutableStateOf("%.1f".format(Locale.US, goalDisplayVal(seedKg, isLbs)))
    }
    var targetDate by remember { mutableStateOf(initialTargetDate) }
    var showTargetDatePicker by remember { mutableStateOf(false) }

    val parsedKg = targetInput.toDoubleOrNull()?.let { if (isLbs) HealthCalculations.lbsToKg(it) else it }
    val validTargetKg = parsedKg?.takeIf { it in 2.0..500.0 }
    val projectedBmi = remember(validTargetKg, heightCm) {
        if (validTargetKg != null) HealthCalculations.calculateBMI(validTargetKg, heightCm) else 0.0
    }
    val projectedCategory = remember(projectedBmi) {
        HealthCalculations.getBMICategory(projectedBmi)
    }
    val bmiColor = when {
        projectedBmi <= 0.0 -> MaterialTheme.colorScheme.onSurfaceVariant
        projectedBmi < 18.5 -> RingWater
        projectedBmi < 25.0 -> StatusSuccess
        projectedBmi < 30.0 -> StatusWarning
        else -> StatusError
    }
    val idealRangeKg = remember(heightCm) { HealthCalculations.getIdealWeightRange(heightCm) }
    val healthyMidKg = if (idealRangeKg.first > 0.0 && idealRangeKg.second > 0.0) {
        (idealRangeKg.first + idealRangeKg.second) / 2.0
    } else 0.0

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Set goal weight") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (currentWeightKg in 2.0..500.0) {
                    Text(
                        text = "Current weight: ${goalFormatWeight(currentWeightKg, isLbs)}",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    IconButton(
                        onClick = {
                            val cur = targetInput.toDoubleOrNull() ?: goalDisplayVal(seedKg, isLbs)
                            val next = (cur - 0.5).coerceAtLeast(if (isLbs) 4.4 else 2.0)
                            targetInput = "%.1f".format(Locale.US, next)
                        },
                        modifier = Modifier.testTag("goal_step_minus")
                    ) {
                        Icon(Icons.Filled.Remove, contentDescription = "Decrease goal weight")
                    }
                    OutlinedTextField(
                        value = targetInput,
                        onValueChange = { raw ->
                            if (raw.isEmpty() || raw.matches(Regex("""^\d{0,3}(\.\d{0,1})?$"""))) {
                                targetInput = raw
                            }
                        },
                        label = { Text("Goal ($unitLabel)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f).testTag("goal_weight_input")
                    )
                    IconButton(
                        onClick = {
                            val cur = targetInput.toDoubleOrNull() ?: goalDisplayVal(seedKg, isLbs)
                            val next = (cur + 0.5).coerceAtMost(if (isLbs) 1100.0 else 500.0)
                            targetInput = "%.1f".format(Locale.US, next)
                        },
                        modifier = Modifier.testTag("goal_step_plus")
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = "Increase goal weight")
                    }
                }

                // Quick target presets
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    if (currentWeightKg in 2.0..500.0) {
                        listOf(-5.0 to "−5 kg", -2.0 to "−2 kg", 5.0 to "+5 kg").forEach { (deltaKg, label) ->
                            val candidateKg = (currentWeightKg + deltaKg).coerceIn(2.0, 500.0)
                            FilterChip(
                                selected = validTargetKg != null && abs(validTargetKg - candidateKg) < 0.2,
                                onClick = {
                                    targetInput = "%.1f".format(Locale.US, goalDisplayVal(candidateKg, isLbs))
                                },
                                label = { Text(label, fontSize = 11.sp) }
                            )
                        }
                    }
                    if (healthyMidKg in 2.0..500.0) {
                        FilterChip(
                            selected = validTargetKg != null && abs(validTargetKg - healthyMidKg) < 0.2,
                            onClick = {
                                targetInput = "%.1f".format(Locale.US, goalDisplayVal(healthyMidKg, isLbs))
                            },
                            label = { Text("Healthy mid", fontSize = 11.sp) }
                        )
                    }
                }

                // Live target BMI & delta preview
                if (validTargetKg != null) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(bmiColor.copy(alpha = 0.12f))
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        val deltaStr = if (currentWeightKg in 2.0..500.0) {
                            val diff = validTargetKg - currentWeightKg
                            val valDisp = if (isLbs) HealthCalculations.kgToLbs(abs(diff)) else abs(diff)
                            val sign = if (diff > 0.05) "+" else if (diff < -0.05) "−" else "±"
                            "$sign${"%.1f".format(Locale.US, valDisp)} $unitLabel"
                        } else "Target"
                        Text(deltaStr, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                        if (projectedBmi > 0.0) {
                            Text(
                                text = "BMI ${"%.1f".format(Locale.US, projectedBmi)} · $projectedCategory",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = bmiColor
                            )
                        }
                    }
                }

                // Optional target date
                Text(
                    text = "Target date (optional)",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    FilterChip(
                        selected = targetDate.isBlank(),
                        onClick = { targetDate = "" },
                        label = { Text("No date") }
                    )
                    FilterChip(
                        selected = targetDate.isNotBlank(),
                        onClick = { showTargetDatePicker = true },
                        leadingIcon = {
                            Icon(
                                Icons.Filled.CalendarToday,
                                contentDescription = "Pick target date",
                                modifier = Modifier.size(16.dp)
                            )
                        },
                        label = { Text(targetDate.ifBlank { "Pick date" }) },
                        modifier = Modifier.testTag("goal_date_pick_button")
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    if (validTargetKg == null) {
                        val rangeText = if (isLbs) "4.4–1100 lbs" else "2–500 kg"
                        onError("Enter a valid goal weight ($rangeText).")
                    } else {
                        onSave(validTargetKg, targetDate)
                    }
                },
                modifier = Modifier.testTag("save_goal_weight_button")
            ) { Text("Save Goal") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )

    if (showTargetDatePicker) {
        val todayUtcMillis = remember(today) { goalDateToUtcMillis(today) ?: 0L }
        val selectableDates = remember(todayUtcMillis) {
            object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean = utcTimeMillis >= todayUtcMillis
            }
        }
        val initialMillis = (goalDateToUtcMillis(targetDate) ?: (todayUtcMillis + 30L * 86_400_000L))
            .coerceAtLeast(todayUtcMillis)
        val pickerState = rememberDatePickerState(
            initialSelectedDateMillis = initialMillis,
            selectableDates = selectableDates
        )
        DatePickerDialog(
            onDismissRequest = { showTargetDatePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        pickerState.selectedDateMillis?.let { millis ->
                            targetDate = goalUtcMillisToDate(millis)
                        }
                        showTargetDatePicker = false
                    }
                ) { Text("OK") }
            },
            dismissButton = {
                TextButton(onClick = { showTargetDatePicker = false }) { Text("Cancel") }
            }
        ) {
            DatePicker(state = pickerState)
        }
    }
}
