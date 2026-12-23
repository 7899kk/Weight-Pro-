package com.scorpioproductions.weightpro.ui.screens

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.MonitorWeight
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.data.BodyMeasurements
import com.scorpioproductions.weightpro.data.WeightLog
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.components.SimpleLineChart
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.abs

private fun formatDisplayWeight(kg: Double, isLbs: Boolean): Double =
    if (isLbs) HealthCalculations.kgToLbs(kg) else kg

private fun formatWeightLabel(kg: Double, isLbs: Boolean): String =
    if (isLbs) "${"%.1f".format(HealthCalculations.kgToLbs(kg))} lbs" else "${"%.1f".format(kg)} kg"

private fun formatDeltaLabel(deltaKg: Double, isLbs: Boolean): String {
    val value = if (isLbs) HealthCalculations.kgToLbs(abs(deltaKg)) else abs(deltaKg)
    val sign = if (deltaKg > 0.05) "+" else if (deltaKg < -0.05) "−" else "±"
    val unit = if (isLbs) "lbs" else "kg"
    return "$sign${"%.1f".format(value)} $unit"
}

private fun utcMillisToDateStr(utcMillis: Long): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }
    return fmt.format(Date(utcMillis))
}

private fun dateStrToUtcMillis(dateStr: String): Long? = runCatching {
    SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }.parse(dateStr)?.time
}.getOrNull()

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun WeightTrackerScreen(
    state: AppUiState,
    vm: MainViewModel,
    onBack: () -> Unit
) {
    val today = DateUtils.todayStr()
    val yesterday = remember(today) { DateUtils.addDays(today, -1) }
    val isLbs = (state.data.bodyStats?.weightUnit ?: "kg").equals("lbs", ignoreCase = true)
    val unitLabel = if (isLbs) "lbs" else "kg"
    val sorted = remember(state.data.weightLogs) { state.data.weightLogs.sortedBy { it.date } }
    val latestWeightKg = sorted.lastOrNull()?.weight ?: state.data.bodyStats?.currentWeight ?: 0.0
    val startWeightKg = sorted.firstOrNull()?.weight ?: latestWeightKg
    val targetWeightKg = state.data.bodyStats?.targetWeight ?: 0.0
    val heightCm = state.data.bodyStats?.height ?: 170.0
    val gender = state.data.user?.gender ?: "Male"

    var editingEntry by remember { mutableStateOf<WeightLog?>(null) }
    var selectedDate by remember { mutableStateOf(today) }
    var showDatePicker by remember { mutableStateOf(false) }
    var pendingDelete by remember { mutableStateOf<WeightLog?>(null) }

    var weightInput by remember(latestWeightKg, isLbs, editingEntry?.id) {
        val seedKg = editingEntry?.weight ?: latestWeightKg.takeIf { it > 0.0 }
        mutableStateOf(seedKg?.let { "%.1f".format(Locale.US, formatDisplayWeight(it, isLbs)) } ?: "")
    }
    var bfInput by remember(editingEntry?.id) {
        mutableStateOf(editingEntry?.bodyFat?.let { "%.1f".format(Locale.US, it) } ?: "")
    }
    var notesInput by remember(editingEntry?.id) {
        mutableStateOf(editingEntry?.notes ?: "")
    }
    var chartRangeDays by remember { mutableIntStateOf(14) } // 7, 14, 30, 0 = All

    var waistInput by remember { mutableStateOf("") }
    var neckInput by remember { mutableStateOf("") }
    var hipInput by remember { mutableStateOf("") }
    var photoNotes by remember { mutableStateOf("") }
    var showHeightDialog by remember { mutableStateOf(false) }
    var showGoalDialog by remember { mutableStateOf(false) }
    val targetDate = state.data.bodyStats?.targetDate ?: ""

    val activeWeightKg = remember(weightInput, isLbs, latestWeightKg) {
        val entered = weightInput.toDoubleOrNull()
        val enteredKg = entered?.let { if (isLbs) HealthCalculations.lbsToKg(it) else it }
        when {
            enteredKg != null && enteredKg in 2.0..500.0 -> enteredKg
            latestWeightKg in 2.0..500.0 -> latestWeightKg
            else -> 0.0
        }
    }
    val liveBmi = remember(activeWeightKg, heightCm) {
        HealthCalculations.calculateBMI(activeWeightKg, heightCm)
    }
    val liveBmiCategory = remember(liveBmi) {
        HealthCalculations.getBMICategory(liveBmi)
    }
    val liveBmiColor = when {
        liveBmi <= 0.0 -> MaterialTheme.colorScheme.onSurfaceVariant
        liveBmi < 18.5 -> RingWater
        liveBmi < 25.0 -> StatusSuccess
        liveBmi < 30.0 -> StatusWarning
        else -> StatusError
    }
    val idealRangeKg = remember(heightCm) {
        HealthCalculations.getIdealWeightRange(heightCm)
    }
    val usingDraftWeight = remember(weightInput, isLbs) {
        val entered = weightInput.toDoubleOrNull()
        val enteredKg = entered?.let { if (isLbs) HealthCalculations.lbsToKg(it) else it }
        enteredKg != null && enteredKg in 2.0..500.0
    }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) {
            vm.addProgressPhotoFromUri(uri, photoNotes)
            photoNotes = ""
        }
    }

    val chartPoints = remember(sorted, chartRangeDays, today) {
        if (chartRangeDays == 0) sorted
        else {
            val cutoff = DateUtils.addDays(today, -(chartRangeDays - 1))
            sorted.filter { it.date >= cutoff }.ifEmpty { sorted.takeLast(chartRangeDays) }
        }
    }

    val progressFraction = remember(latestWeightKg, startWeightKg, targetWeightKg) {
        if (targetWeightKg > 0.0 && latestWeightKg > 0.0 && startWeightKg > 0.0) {
            HealthCalculations.calculateWeightProgress(latestWeightKg, startWeightKg, targetWeightKg)
        } else 0f
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        EdgeTopBar("Weight & Body", onBack = onBack)
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // 1. Hero Summary Card with Unit Toggle
            EdgeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "CURRENT WEIGHT",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = if (latestWeightKg > 0.0) formatWeightLabel(latestWeightKg, isLbs) else "Not logged",
                            style = MaterialTheme.typography.headlineMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilterChip(
                            selected = !isLbs,
                            onClick = { if (isLbs) vm.setWeightUnit("kg") },
                            label = { Text("kg") },
                            modifier = Modifier.testTag("unit_kg_chip")
                        )
                        FilterChip(
                            selected = isLbs,
                            onClick = { if (!isLbs) vm.setWeightUnit("lbs") },
                            label = { Text("lbs") },
                            modifier = Modifier.testTag("unit_lbs_chip")
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    SummaryStat(
                        label = "Target",
                        value = if (targetWeightKg > 0.0) formatWeightLabel(targetWeightKg, isLbs) else "—"
                    )
                    SummaryStat(
                        label = "To Goal",
                        value = if (targetWeightKg > 0.0 && latestWeightKg > 0.0) {
                            formatWeightLabel(abs(latestWeightKg - targetWeightKg), isLbs)
                        } else "—"
                    )
                    SummaryStat(
                        label = "Total Change",
                        value = if (sorted.size >= 2) formatDeltaLabel(latestWeightKg - startWeightKg, isLbs) else "—",
                        valueColor = if (sorted.size >= 2) {
                            val losing = targetWeightKg in 0.1..startWeightKg
                            val diff = latestWeightKg - startWeightKg
                            when {
                                abs(diff) < 0.05 -> MaterialTheme.colorScheme.onSurface
                                (losing && diff < 0) || (!losing && diff > 0) -> StatusSuccess
                                else -> MaterialTheme.colorScheme.onSurfaceVariant
                            }
                        } else MaterialTheme.colorScheme.onSurface
                    )
                }
                if (targetWeightKg > 0.0 && sorted.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    LinearProgressIndicator(
                        progress = { progressFraction.coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(3.dp)),
                        color = if (abs(latestWeightKg - targetWeightKg) <= 0.05) StatusSuccess else RingWeight,
                        trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)
                    )
                }
            }

            // 1b. Goal Weight Setting & Milestone Progress Card
            GoalWeightProgressCard(
                currentWeightKg = latestWeightKg,
                startWeightKg = startWeightKg,
                targetWeightKg = targetWeightKg,
                targetDate = targetDate,
                today = today,
                isLbs = isLbs,
                onEditGoal = { showGoalDialog = true }
            )

            // 2. Log / Edit Daily Weight Entry Card
            EdgeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (editingEntry != null) "Edit weight entry" else "Record daily weight",
                        style = MaterialTheme.typography.titleSmall,
                        color = if (editingEntry != null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                    )
                    if (editingEntry != null) {
                        TextButton(
                            onClick = {
                                editingEntry = null
                                selectedDate = today
                            },
                            modifier = Modifier.testTag("cancel_edit_weight_button")
                        ) {
                            Icon(Icons.Filled.Close, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Cancel")
                        }
                    }
                }
                Spacer(Modifier.height(6.dp))

                // Date chips: Today / Yesterday / Calendar picker
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    FilterChip(
                        selected = selectedDate == today,
                        onClick = { selectedDate = today },
                        label = { Text("Today") },
                        modifier = Modifier.testTag("weight_date_today")
                    )
                    FilterChip(
                        selected = selectedDate == yesterday,
                        onClick = { selectedDate = yesterday },
                        label = { Text("Yesterday") },
                        modifier = Modifier.testTag("weight_date_yesterday")
                    )
                    FilterChip(
                        selected = selectedDate != today && selectedDate != yesterday,
                        onClick = { showDatePicker = true },
                        leadingIcon = {
                            Icon(
                                Icons.Filled.CalendarToday,
                                contentDescription = "Pick date",
                                modifier = Modifier.size(16.dp)
                            )
                        },
                        label = {
                            Text(
                                if (selectedDate != today && selectedDate != yesterday) selectedDate else "Pick date",
                                maxLines = 1
                            )
                        },
                        modifier = Modifier.testTag("weight_date_pick")
                    )
                }

                Spacer(Modifier.height(8.dp))
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = {
                            val current = weightInput.toDoubleOrNull() ?: formatDisplayWeight(latestWeightKg.takeIf { it > 0 } ?: 70.0, isLbs)
                            val next = (current - 0.1).coerceAtLeast(if (isLbs) 4.4 else 2.0)
                            weightInput = "%.1f".format(Locale.US, next)
                        },
                        modifier = Modifier.testTag("weight_step_minus")
                    ) {
                        Icon(Icons.Filled.Remove, contentDescription = "Decrease weight by 0.1 $unitLabel")
                    }
                    OutlinedTextField(
                        value = weightInput,
                        onValueChange = { raw ->
                            if (raw.isEmpty() || raw.matches(Regex("""^\d{0,3}(\.\d{0,2})?$"""))) {
                                weightInput = raw
                            }
                        },
                        label = { Text("Weight ($unitLabel)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f).testTag("weight_input")
                    )
                    IconButton(
                        onClick = {
                            val current = weightInput.toDoubleOrNull() ?: formatDisplayWeight(latestWeightKg.takeIf { it > 0 } ?: 70.0, isLbs)
                            val next = (current + 0.1).coerceAtMost(if (isLbs) 1100.0 else 500.0)
                            weightInput = "%.1f".format(Locale.US, next)
                        },
                        modifier = Modifier.testTag("weight_step_plus")
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = "Increase weight by 0.1 $unitLabel")
                    }
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = bfInput,
                        onValueChange = { raw ->
                            if (raw.isEmpty() || raw.matches(Regex("""^\d{0,2}(\.\d{0,1})?$"""))) {
                                bfInput = raw
                            }
                        },
                        label = { Text("Body Fat % (opt)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f).testTag("weight_bf_input")
                    )
                    OutlinedTextField(
                        value = notesInput,
                        onValueChange = { notesInput = it },
                        label = { Text("Notes (opt)") },
                        singleLine = true,
                        modifier = Modifier.weight(1.2f).testTag("weight_notes_input")
                    )
                }
                if (liveBmi > 0.0) {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(liveBmiColor.copy(alpha = 0.12f))
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (usingDraftWeight) "Preview BMI" else "Current BMI",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            text = "${"%.1f".format(Locale.US, liveBmi)} · $liveBmiCategory",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = liveBmiColor,
                            modifier = Modifier.testTag("weight_preview_bmi")
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                AuroraPrimaryButton(
                    text = if (editingEntry != null) "Update Entry" else "Save Weight",
                    onClick = {
                        val entered = weightInput.toDoubleOrNull()
                        val weightKg = entered?.let { if (isLbs) HealthCalculations.lbsToKg(it) else it }
                        if (weightKg == null || weightKg !in 2.0..500.0) {
                            val rangeText = if (isLbs) "4.4–1100 lbs" else "2–500 kg"
                            vm.showMessage("Enter a valid weight ($rangeText).")
                            return@AuroraPrimaryButton
                        }
                        val bf = bfInput.toDoubleOrNull()
                        if (bfInput.isNotBlank() && (bf == null || bf !in 1.0..75.0)) {
                            vm.showMessage("Body fat % must be between 1 and 75.")
                            return@AuroraPrimaryButton
                        }
                        val currentEdit = editingEntry
                        if (currentEdit != null) {
                            vm.updateWeightLog(currentEdit.id, weightKg, bf, notesInput, selectedDate)
                            editingEntry = null
                            selectedDate = today
                        } else {
                            vm.addWeightLog(weightKg, bf, notesInput, selectedDate)
                        }
                        notesInput = ""
                        bfInput = ""
                    },
                    testTag = "save_weight_button"
                )
            }

            // 2b. Live BMI Calculation Card
            EdgeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("BMI Calculation", style = MaterialTheme.typography.titleSmall)
                        Text(
                            text = "Height: ${"%.1f".format(Locale.US, heightCm)} cm",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    TextButton(
                        onClick = { showHeightDialog = true },
                        modifier = Modifier.testTag("bmi_edit_height_button")
                    ) {
                        Icon(Icons.Filled.Edit, contentDescription = "Edit height", modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Height")
                    }
                }
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (liveBmi > 0.0) "%.1f".format(Locale.US, liveBmi) else "—",
                        style = MaterialTheme.typography.displayLarge,
                        color = liveBmiColor,
                        modifier = Modifier.testTag("bmi_value_text")
                    )
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(liveBmiColor.copy(alpha = 0.14f))
                            .padding(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(
                            text = liveBmiCategory,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = liveBmiColor,
                            modifier = Modifier.testTag("bmi_category_badge")
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                BmiSpectrumBar(bmi = liveBmi, markerColor = liveBmiColor)
                Spacer(Modifier.height(4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("15", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("18.5", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("25", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("30", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("40+", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (idealRangeKg.first > 0.0 && idealRangeKg.second > 0.0) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Healthy range: ${formatWeightLabel(idealRangeKg.first, isLbs)} – ${formatWeightLabel(idealRangeKg.second, isLbs)}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "BMI = weight (kg) ÷ height (m)². General estimate for adults, not a medical diagnosis.",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            // 3. Trend Chart Card with Range Selector
            EdgeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Weight trend", style = MaterialTheme.typography.titleSmall)
                    if (targetWeightKg > 0.0) {
                        Text(
                            "Goal: ${formatWeightLabel(targetWeightKg, isLbs)}",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(7 to "7D", 14 to "14D", 30 to "30D", 0 to "All").forEach { (days, label) ->
                        FilterChip(
                            selected = chartRangeDays == days,
                            onClick = { chartRangeDays = days },
                            label = { Text(label) }
                        )
                    }
                }
                if (chartPoints.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            "Log your first weigh-in to see your trend chart.",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                } else {
                    val chartDisplayVals = remember(chartPoints, isLbs) {
                        chartPoints.map { formatDisplayWeight(it.weight, isLbs) }
                    }
                    SimpleLineChart(
                        values = chartDisplayVals,
                        lineColor = RingWeight
                    )
                    val chartStats = remember(chartPoints) {
                        val vals = chartPoints.map { it.weight }
                        Triple(vals.minOrNull() ?: 0.0, vals.average(), vals.maxOrNull() ?: 0.0)
                    }
                    val (minKg, avgKg, maxKg) = chartStats
                    Spacer(Modifier.height(4.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Min: ${formatWeightLabel(minKg, isLbs)}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("Avg: ${formatWeightLabel(avgKg, isLbs)}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("Max: ${formatWeightLabel(maxKg, isLbs)}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }

            // 4. History List with Edit, Delete, and Delta vs Previous
            EdgeCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("History (${sorted.size})", style = MaterialTheme.typography.titleSmall)
                    if (sorted.isNotEmpty()) {
                        Text(
                            "Latest first",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Spacer(Modifier.height(6.dp))
                if (sorted.isEmpty()) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            Icons.Filled.MonitorWeight,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f),
                            modifier = Modifier.size(36.dp)
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            "No weight entries yet",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            "Record today's weight above to start tracking.",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                } else {
                    val newestFirst = remember(sorted) { sorted.reversed().take(40) }
                    newestFirst.forEachIndexed { idx, entry ->
                        if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                        val prevEntry = newestFirst.getOrNull(idx + 1)
                        val deltaKg = prevEntry?.let { entry.weight - it.weight }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        formatWeightLabel(entry.weight, isLbs),
                                        fontWeight = FontWeight.SemiBold,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    if (deltaKg != null && abs(deltaKg) >= 0.05) {
                                        val tint = if (deltaKg < 0) StatusSuccess else AuroraPrimary
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(tint.copy(alpha = 0.14f))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                formatDeltaLabel(deltaKg, isLbs),
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Medium,
                                                color = tint
                                            )
                                        }
                                    }
                                }
                                Text(
                                    listOfNotNull(
                                        entry.date,
                                        entry.bodyFat?.let { "BF ${"%.1f".format(it)}%" },
                                        entry.notes
                                    ).joinToString(" · "),
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            IconButton(
                                onClick = {
                                    editingEntry = entry
                                    selectedDate = entry.date
                                },
                                modifier = Modifier.testTag("edit_weight_${entry.id}")
                            ) {
                                Icon(
                                    Icons.Filled.Edit,
                                    contentDescription = "Edit weight log",
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            IconButton(
                                onClick = { pendingDelete = entry },
                                modifier = Modifier.testTag("delete_weight_${entry.id}")
                            ) {
                                Icon(
                                    Icons.Filled.Delete,
                                    contentDescription = "Delete weight log",
                                    tint = StatusError,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }
            }

            // 5. US Navy Body Fat Estimator
            EdgeCard {
                Text("Body Measurements & Navy BF%", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = waistInput,
                        onValueChange = { waistInput = it },
                        label = { Text("Waist cm") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = neckInput,
                        onValueChange = { neckInput = it },
                        label = { Text("Neck cm") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    if (gender.equals("Female", ignoreCase = true)) {
                        OutlinedTextField(
                            value = hipInput,
                            onValueChange = { hipInput = it },
                            label = { Text("Hip cm") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                val waist = waistInput.toDoubleOrNull() ?: 0.0
                val neck = neckInput.toDoubleOrNull() ?: 0.0
                val hip = hipInput.toDoubleOrNull() ?: 0.0
                val estBf = remember(waist, neck, hip, heightCm, gender) {
                    if (gender.equals("Female", ignoreCase = true)) {
                        HealthCalculations.calculateBodyFatFemale(waist, hip, neck, heightCm)
                    } else {
                        HealthCalculations.calculateBodyFatMale(waist, neck, heightCm)
                    }
                }
                if (estBf > 0) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "Estimated Body Fat (US Navy): $estBf%",
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                Spacer(Modifier.height(8.dp))
                OutlinedButton(
                    onClick = {
                        if (waist > 0 || neck > 0 || hip > 0) {
                            vm.addBodyMeasurements(
                                BodyMeasurements(
                                    id = "",
                                    date = today,
                                    waist = waist.takeIf { it > 0 },
                                    neck = neck.takeIf { it > 0 },
                                    hip = hip.takeIf { it > 0 }
                                )
                            )
                            waistInput = ""
                            neckInput = ""
                            hipInput = ""
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Save Measurements") }
            }

            // 6. Progress Photos (Zero-permission Android Photo Picker)
            EdgeCard {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Progress Photos (${state.data.progressPhotos.size})", style = MaterialTheme.typography.titleSmall)
                    Icon(Icons.Filled.PhotoCamera, contentDescription = null, tint = AuroraSoftViolet, modifier = Modifier.size(18.dp))
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = photoNotes,
                    onValueChange = { photoNotes = it },
                    label = { Text("Photo note (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(8.dp))
                OutlinedButton(
                    onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Pick Progress Photo") }
                if (state.data.progressPhotos.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    state.data.progressPhotos.chunked(2).forEach { pair ->
                        Row(
                            Modifier.fillMaxWidth().padding(bottom = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            pair.forEach { photo ->
                                var bmp by remember(photo.photoPath) { mutableStateOf<Bitmap?>(null) }
                                LaunchedEffect(photo.photoPath) {
                                    bmp = vm.decodeStoredPhoto(photo.photoPath)
                                }
                                Column(
                                    Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.05f))
                                ) {
                                    bmp?.let {
                                        Image(
                                            bitmap = it.asImageBitmap(),
                                            contentDescription = "Progress photo ${photo.date}",
                                            contentScale = ContentScale.Crop,
                                            filterQuality = FilterQuality.High,
                                            modifier = Modifier.fillMaxWidth().aspectRatio(1f)
                                        )
                                    } ?: Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .aspectRatio(1f)
                                            .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.06f)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(Icons.Filled.PhotoCamera, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Row(
                                        Modifier.fillMaxWidth().padding(start = 8.dp, top = 4.dp, bottom = 4.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(Modifier.weight(1f)) {
                                            Text(photo.date, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            photo.weight?.let {
                                                Text(formatWeightLabel(it, isLbs), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                            }
                                        }
                                        IconButton(onClick = { vm.removeProgressPhoto(photo) }) {
                                            Icon(Icons.Filled.Delete, contentDescription = "Delete photo", tint = StatusError, modifier = Modifier.size(16.dp))
                                        }
                                    }
                                }
                            }
                            if (pair.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }

    if (showDatePicker) {
        val todayUtcMillis = remember(today) { dateStrToUtcMillis(today) ?: Long.MAX_VALUE }
        val selectableDates = remember(todayUtcMillis) {
            object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean = utcTimeMillis <= todayUtcMillis
            }
        }
        val datePickerState = rememberDatePickerState(
            initialSelectedDateMillis = dateStrToUtcMillis(selectedDate)?.coerceAtMost(todayUtcMillis),
            selectableDates = selectableDates
        )
        DatePickerDialog(
            onDismissRequest = { showDatePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        datePickerState.selectedDateMillis?.let { millis ->
                            selectedDate = utcMillisToDateStr(millis)
                        }
                        showDatePicker = false
                    },
                    modifier = Modifier.testTag("weight_date_picker_confirm")
                ) { Text("OK") }
            },
            dismissButton = {
                TextButton(
                    onClick = { showDatePicker = false },
                    modifier = Modifier.testTag("weight_date_picker_cancel")
                ) { Text("Cancel") }
            },
            modifier = Modifier.testTag("weight_date_picker_dialog")
        ) {
            DatePicker(state = datePickerState)
        }
    }

    if (showHeightDialog) {
        var heightDraft by remember(heightCm) {
            mutableStateOf("%.1f".format(Locale.US, heightCm))
        }
        AlertDialog(
            onDismissRequest = { showHeightDialog = false },
            title = { Text("Update height") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Used to calculate BMI and your healthy weight range.",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = heightDraft,
                        onValueChange = { raw ->
                            if (raw.isEmpty() || raw.matches(Regex("""^\d{0,3}(\.\d{0,1})?$"""))) {
                                heightDraft = raw
                            }
                        },
                        label = { Text("Height (cm)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth().testTag("bmi_height_input")
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        val parsed = heightDraft.toDoubleOrNull()
                        if (parsed == null || parsed !in 40.0..275.0) {
                            vm.showMessage("Enter a valid height (40–275 cm).")
                        } else {
                            vm.updateHeightCm(parsed)
                            showHeightDialog = false
                        }
                    },
                    modifier = Modifier.testTag("bmi_height_save_button")
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showHeightDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showGoalDialog) {
        GoalWeightDialog(
            currentWeightKg = latestWeightKg,
            initialTargetKg = targetWeightKg,
            initialTargetDate = targetDate,
            heightCm = heightCm,
            today = today,
            isLbs = isLbs,
            onDismiss = { showGoalDialog = false },
            onSave = { newTargetKg, newTargetDate ->
                vm.updateWeightGoal(newTargetKg, newTargetDate)
                showGoalDialog = false
            },
            onError = { msg -> vm.showMessage(msg) }
        )
    }

    pendingDelete?.let { target ->
        AlertDialog(
            onDismissRequest = { pendingDelete = null },
            title = { Text("Delete weight entry?") },
            text = {
                Text(
                    "Remove ${formatWeightLabel(target.weight, isLbs)} from ${target.date}? Your current weight will update to the latest remaining entry."
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (editingEntry?.id == target.id) {
                            editingEntry = null
                            selectedDate = today
                        }
                        vm.removeWeightLog(target.id)
                        pendingDelete = null
                    },
                    modifier = Modifier.testTag("confirm_delete_weight_button")
                ) { Text("Delete", color = StatusError) }
            },
            dismissButton = {
                TextButton(onClick = { pendingDelete = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun BmiSpectrumBar(
    bmi: Double,
    markerColor: Color
) {
    val targetFraction = if (bmi > 0.0) {
        ((bmi - 15.0) / 25.0).toFloat().coerceIn(0f, 1f)
    } else 0f
    val animatedFraction by animateFloatAsState(
        targetValue = targetFraction,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "bmi_marker_fraction"
    )
    val surfaceColor = MaterialTheme.colorScheme.surface
    val trackBg = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)

    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(20.dp)
    ) {
        val barHeight = 8.dp.toPx()
        val barTop = (size.height - barHeight) / 2f
        val gap = 2.dp.toPx()
        val totalW = size.width

        // WHO segments mapped across BMI 15..40 (span = 25 units)
        val segments = listOf(
            ((18.5f - 15f) / 25f) to RingWater,      // Underweight
            ((25f - 18.5f) / 25f) to StatusSuccess,   // Normal
            ((30f - 25f) / 25f) to StatusWarning,     // Overweight
            ((40f - 30f) / 25f) to StatusError        // Obese
        )

        var x = 0f
        segments.forEachIndexed { idx, (frac, color) ->
            val rawW = totalW * frac
            val segW = (rawW - if (idx < segments.lastIndex) gap else 0f).coerceAtLeast(1f)
            drawRoundRect(
                color = if (bmi > 0.0) color.copy(alpha = 0.85f) else trackBg,
                topLeft = Offset(x, barTop),
                size = Size(segW, barHeight),
                cornerRadius = CornerRadius(barHeight / 2f, barHeight / 2f)
            )
            x += rawW
        }

        if (bmi > 0.0) {
            val radius = 7.dp.toPx()
            val cx = (totalW * animatedFraction).coerceIn(radius, (totalW - radius).coerceAtLeast(radius))
            val cy = size.height / 2f
            drawCircle(color = surfaceColor, radius = radius + 2.dp.toPx(), center = Offset(cx, cy))
            drawCircle(color = markerColor, radius = radius, center = Offset(cx, cy))
            drawCircle(color = Color.White, radius = 2.5.dp.toPx(), center = Offset(cx, cy))
        }
    }
}

@Composable
private fun SummaryStat(
    label: String,
    value: String,
    valueColor: Color = MaterialTheme.colorScheme.onSurface
) {
    Column {
        Text(
            label,
            fontSize = 11.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            value,
            style = MaterialTheme.typography.titleSmall,
            color = valueColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
