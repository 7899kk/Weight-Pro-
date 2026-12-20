package com.scorpioproductions.weightpro.ui.screens

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.automirrored.filled.DirectionsWalk
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.WaterDrop
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import android.graphics.Bitmap
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.data.BodyMeasurements
import com.scorpioproductions.weightpro.data.VitalsLog
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.AuroraRing
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.components.SimpleLineChart
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import java.io.File
import kotlin.math.roundToInt

// ---------------- WEIGHT TRACKER ----------------
@Composable
fun WeightTrackerScreen(
    state: AppUiState,
    vm: MainViewModel,
    onBack: () -> Unit
) {
    var weightInput by remember { mutableStateOf(state.data.bodyStats?.currentWeight?.toString() ?: "") }
    var bfInput by remember { mutableStateOf("") }
    var notesInput by remember { mutableStateOf("") }
    var waistInput by remember { mutableStateOf("") }
    var neckInput by remember { mutableStateOf("") }
    var hipInput by remember { mutableStateOf("") }
    var photoNotes by remember { mutableStateOf("") }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) { vm.addProgressPhotoFromUri(uri, photoNotes); photoNotes = "" }
    }

    val sorted = state.data.weightLogs.sortedBy { it.date }
    val heightCm = state.data.bodyStats?.height ?: 170.0
    val gender = state.data.user?.gender ?: "Male"

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Weight & Body", onBack = onBack)
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            EdgeCard {
                Text("Log today's weight", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = weightInput, onValueChange = { weightInput = it },
                        label = { Text("Weight (kg)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true, modifier = Modifier.weight(1f).testTag("weight_input")
                    )
                    OutlinedTextField(
                        value = bfInput, onValueChange = { bfInput = it },
                        label = { Text("Body Fat % (opt)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true, modifier = Modifier.weight(1f)
                    )
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = notesInput, onValueChange = { notesInput = it }, label = { Text("Notes (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                AuroraPrimaryButton("Save Weight", onClick = {
                    val w = weightInput.toDoubleOrNull()
                    if (w == null || w !in 2.0..500.0) {
                        vm.showMessage("Enter a valid weight (2–500 kg).")
                        return@AuroraPrimaryButton
                    }
                    val bf = bfInput.toDoubleOrNull()
                    if (bfInput.isNotBlank() && (bf == null || bf !in 1.0..75.0)) {
                        vm.showMessage("Body fat % must be between 1 and 75.")
                        return@AuroraPrimaryButton
                    }
                    vm.addWeightLog(w, bf, notesInput)
                    notesInput = ""; bfInput = ""
                }, testTag = "save_weight_button")
            }

            EdgeCard {
                Text("Weight trend", style = MaterialTheme.typography.titleSmall)
                SimpleLineChart(values = sorted.takeLast(14).map { it.weight }, lineColor = RingWeight)
                val target = state.data.bodyStats?.targetWeight ?: 0.0
                if (target > 0) Text("Target: ${"%.1f".format(target)} kg", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            // US Navy Body Fat Estimator
            EdgeCard {
                Text("Body Measurements & Navy BF%", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = waistInput, onValueChange = { waistInput = it }, label = { Text("Waist cm") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = neckInput, onValueChange = { neckInput = it }, label = { Text("Neck cm") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                    if (gender == "Female") {
                        OutlinedTextField(value = hipInput, onValueChange = { hipInput = it }, label = { Text("Hip cm") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                    }
                }
                val waist = waistInput.toDoubleOrNull() ?: 0.0
                val neck = neckInput.toDoubleOrNull() ?: 0.0
                val hip = hipInput.toDoubleOrNull() ?: 0.0
                val bf = if (gender == "Female") HealthCalculations.calculateBodyFatFemale(waist, hip, neck, heightCm)
                else HealthCalculations.calculateBodyFatMale(waist, neck, heightCm)
                if (bf > 0) {
                    Spacer(Modifier.height(8.dp))
                    Text("Estimated Body Fat (US Navy): $bf%", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                }
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = {
                    if (waist > 0 || neck > 0 || hip > 0) {
                        vm.addBodyMeasurements(BodyMeasurements("", DateUtils.todayStr(), waist = waist.takeIf { it > 0 }, neck = neck.takeIf { it > 0 }, hip = hip.takeIf { it > 0 }))
                    }
                }, modifier = Modifier.fillMaxWidth()) { Text("Save Measurements") }
            }

            // Progress Photos
            EdgeCard {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Progress Photos (${state.data.progressPhotos.size})", style = MaterialTheme.typography.titleSmall)
                    Icon(Icons.Filled.PhotoCamera, contentDescription = null, tint = AuroraSoftViolet, modifier = Modifier.size(18.dp))
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = photoNotes, onValueChange = { photoNotes = it }, label = { Text("Photo note (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedButton(
                    onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Pick Progress Photo") }
                if (state.data.progressPhotos.isNotEmpty()) {
                    Spacer(Modifier.height(10.dp))
                    state.data.progressPhotos.chunked(2).forEach { pair ->
                        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            pair.forEach { photo ->
                                var bmp by remember(photo.photoPath) { mutableStateOf<Bitmap?>(null) }
                                LaunchedEffect(photo.photoPath) {
                                    bmp = vm.decodeStoredPhoto(photo.photoPath)
                                }
                                Column(
                                    Modifier.weight(1f)
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.05f))
                                ) {
                                    bmp?.let {
                                        Image(
                                            bitmap = it.asImageBitmap(),
                                            contentDescription = "Progress photo ${photo.date}",
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxWidth().aspectRatio(1f)
                                        )
                                    } ?: Box(
                                        modifier = Modifier.fillMaxWidth().aspectRatio(1f)
                                            .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.06f)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(Icons.Filled.PhotoCamera, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Row(Modifier.fillMaxWidth().padding(8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(photo.date, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            photo.weight?.let { Text("${"%.1f".format(it)} kg", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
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

            if (sorted.isNotEmpty()) {
                EdgeCard {
                    Text("History", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    sorted.reversed().take(20).forEachIndexed { idx, w ->
                        if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                        Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("${"%.1f".format(w.weight)} kg", fontWeight = FontWeight.SemiBold)
                                Text(listOfNotNull(w.date, w.bodyFat?.let { "BF $it%" }, w.notes).joinToString(" · "), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            IconButton(onClick = { vm.removeWeightLog(w.id) }) {
                                Icon(Icons.Filled.Delete, contentDescription = "Delete weight log", tint = StatusError, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}

// ---------------- HYDRATION ----------------
@Composable
fun HydrationScreen(state: AppUiState, vm: MainViewModel, onBack: () -> Unit) {
    val today = DateUtils.todayStr()
    val logs = state.data.hydrationLogs.filter { it.date == today }
    val total = logs.sumOf { it.amountMl }
    val goal = state.data.dailyGoals?.waterGoalMl ?: 2500
    var customMl by remember { mutableStateOf("") }

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Hydration", onBack = onBack)
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            EdgeCard(padding = 24.dp) {
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    AuroraRing(value = total.toFloat(), max = goal.toFloat(), color = RingWater, size = 156.dp, strokeWidth = 14.dp) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(Icons.Filled.WaterDrop, contentDescription = null, tint = RingWater, modifier = Modifier.size(28.dp))
                            Text("${"%.2f".format(total / 1000.0)} L", style = MaterialTheme.typography.headlineMedium)
                            Text("of ${"%.1f".format(goal / 1000.0)} L", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                val activeMinsToday = state.data.workoutLogs.filter { it.date == today }.sumOf { it.durationMinutes }
                if (activeMinsToday > 0) {
                    val recMl = HealthCalculations.calculateWaterGoal(state.bodyWeightKg, activeMinsToday)
                    Spacer(Modifier.height(10.dp))
                    Box(
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                            .background(RingWater.copy(alpha = 0.12f)).padding(10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            "Workout boost: aim for ${"%.1f".format(recMl / 1000.0)} L today ($activeMinsToday active min)",
                            fontSize = 12.sp,
                            color = RingWater
                        )
                    }
                }
            }

            EdgeCard {
                Text("Quick Add", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(10.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(200, 250, 500, 750).forEach { ml ->
                        OutlinedButton(
                            onClick = { vm.addWater(ml) },
                            modifier = Modifier.weight(1f).testTag("water_add_$ml"),
                            shape = RoundedCornerShape(14.dp)
                        ) { Text("${ml}ml", fontSize = 11.sp, maxLines = 1) }
                    }
                }
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = customMl, onValueChange = { customMl = it },
                        label = { Text("Custom (ml)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true, modifier = Modifier.weight(1f)
                    )
                    OutlinedButton(
                        onClick = {
                            customMl.toIntOrNull()?.takeIf { it in 1..5000 }?.let { vm.addWater(it); customMl = "" }
                        },
                        modifier = Modifier.height(52.dp)
                    ) { Icon(Icons.Filled.Add, contentDescription = "Add") }
                }
            }

            EdgeCard {
                Text("Today's drinks (${logs.size})", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
                if (logs.isEmpty()) Text("No water logged yet today.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                logs.reversed().forEachIndexed { idx, log ->
                    if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${log.amountMl} ml", fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        Text(log.timestamp, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        IconButton(onClick = { vm.removeWater(log.id) }) {
                            Icon(Icons.Filled.Delete, contentDescription = "Delete", tint = StatusError, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}

// ---------------- SLEEP ----------------
@Composable
fun SleepScreen(state: AppUiState, vm: MainViewModel, onBack: () -> Unit) {
    var total by remember { mutableStateOf("7.5") }
    var deep by remember { mutableStateOf("1.5") }
    var rem by remember { mutableStateOf("1.8") }
    var awake by remember { mutableStateOf("0.3") }
    var bedtime by remember { mutableStateOf("23:00") }
    var wakeTime by remember { mutableStateOf("06:30") }

    val previewScore = HealthCalculations.calculateSleepQuality(
        total.toDoubleOrNull() ?: 0.0, deep.toDoubleOrNull() ?: 0.0,
        rem.toDoubleOrNull() ?: 0.0, awake.toDoubleOrNull() ?: 0.0
    )

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Sleep", onBack = onBack)
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            EdgeCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Bedtime, contentDescription = null, tint = RingSleep)
                    Spacer(Modifier.width(8.dp))
                    Text("Log Sleep · Score Preview: $previewScore/100", style = MaterialTheme.typography.titleSmall)
                }
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = total, onValueChange = { total = it }, label = { Text("Total (hrs)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = deep, onValueChange = { deep = it }, label = { Text("Deep (hrs)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = rem, onValueChange = { rem = it }, label = { Text("REM (hrs)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = awake, onValueChange = { awake = it }, label = { Text("Awake (hrs)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = bedtime, onValueChange = { bedtime = it }, label = { Text("Bedtime") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = wakeTime, onValueChange = { wakeTime = it }, label = { Text("Wake Time") }, singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(12.dp))
                AuroraPrimaryButton("Save Sleep Log", onClick = {
                    val t = total.toDoubleOrNull()?.takeIf { it in 0.5..24.0 }
                    if (t == null) {
                        vm.showMessage("Enter total sleep between 0.5 and 24 hours.")
                        return@AuroraPrimaryButton
                    }
                    val d = deep.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                    val r = rem.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                    val a = awake.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                    if (d + r + a > t + 0.01) {
                        vm.showMessage("Deep + REM + Awake cannot exceed total sleep.")
                        return@AuroraPrimaryButton
                    }
                    vm.addSleepLog(t, d, r, a, bedtime.trim(), wakeTime.trim())
                })
            }

            EdgeCard {
                Text("Recent Sleep Logs", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
                if (state.data.sleepLogs.isEmpty()) Text("No sleep logs yet.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                state.data.sleepLogs.reversed().take(14).forEachIndexed { idx, s ->
                    if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("${"%.1f".format(s.totalHours)} hrs · Score ${s.quality}/100", fontWeight = FontWeight.SemiBold, color = RingSleep)
                            Text("${s.date} · Deep ${s.deepHours}h · REM ${s.remHours}h (${s.bedtime}–${s.wakeTime})", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        IconButton(onClick = { vm.removeSleepLog(s.id) }) {
                            Icon(Icons.Filled.Delete, contentDescription = "Delete", tint = StatusError, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}

// ---------------- VITALS ----------------
@Composable
fun VitalsScreen(state: AppUiState, vm: MainViewModel, onBack: () -> Unit) {
    var hrRest by remember { mutableStateOf("") }
    var spo2 by remember { mutableStateOf("") }
    var sys by remember { mutableStateOf("") }
    var dia by remember { mutableStateOf("") }
    var glucose by remember { mutableStateOf("") }
    var glucoseType by remember { mutableStateOf("Fasting") }
    var resp by remember { mutableStateOf("") }
    var vo2 by remember { mutableStateOf("") }

    val age = state.data.user?.age ?: 26
    val maxHr = HealthCalculations.estimateMaxHR(age)
    val gender = state.data.user?.gender ?: "Male"

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Vitals", onBack = onBack)
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            EdgeCard {
                Text("Log Vitals (ACC/AHA 2017 BP categories)", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = hrRest, onValueChange = { hrRest = it }, label = { Text("Resting HR") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = spo2, onValueChange = { spo2 = it }, label = { Text("SpO2 %") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = sys, onValueChange = { sys = it }, label = { Text("BP Systolic") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = dia, onValueChange = { dia = it }, label = { Text("BP Diastolic") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = glucose, onValueChange = { glucose = it }, label = { Text("Glucose mg/dL") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = resp, onValueChange = { resp = it }, label = { Text("Resp. rate") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    FilterChip(selected = glucoseType == "Fasting", onClick = { glucoseType = "Fasting" }, label = { Text("Fasting") })
                    FilterChip(selected = glucoseType == "Post-meal", onClick = { glucoseType = "Post-meal" }, label = { Text("Post-meal") })
                }
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = vo2, onValueChange = { vo2 = it }, label = { Text("VO2 Max (optional)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                AuroraPrimaryButton("Save Vitals", onClick = {
                    val hrVal = hrRest.toIntOrNull()
                    val spVal = spo2.toIntOrNull()
                    val sysVal = sys.toIntOrNull()
                    val diaVal = dia.toIntOrNull()
                    val gluVal = glucose.toDoubleOrNull()
                    val respVal = resp.toIntOrNull()
                    val vo2Val = vo2.toDoubleOrNull()
                    when {
                        hrRest.isNotBlank() && (hrVal == null || hrVal !in 25..250) -> { vm.showMessage("Enter resting HR (25–250 bpm)."); return@AuroraPrimaryButton }
                        spo2.isNotBlank() && (spVal == null || spVal !in 50..100) -> { vm.showMessage("SpO2 must be 50–100%."); return@AuroraPrimaryButton }
                        (sys.isNotBlank() || dia.isNotBlank()) && (sysVal == null || diaVal == null || sysVal !in 50..300 || diaVal !in 30..200 || sysVal <= diaVal) -> {
                            vm.showMessage("Enter valid BP (both systolic & diastolic, systolic > diastolic).")
                            return@AuroraPrimaryButton
                        }
                        glucose.isNotBlank() && (gluVal == null || gluVal !in 20.0..800.0) -> { vm.showMessage("Enter glucose (20–800 mg/dL)."); return@AuroraPrimaryButton }
                        resp.isNotBlank() && (respVal == null || respVal !in 4..80) -> { vm.showMessage("Enter respiratory rate (4–80)."); return@AuroraPrimaryButton }
                        vo2.isNotBlank() && (vo2Val == null || vo2Val !in 10.0..100.0) -> { vm.showMessage("Enter VO2 Max (10–100)."); return@AuroraPrimaryButton }
                    }
                    val v = VitalsLog(
                        id = "", date = "", timestamp = "",
                        heartRateResting = hrVal,
                        spo2 = spVal,
                        bpSystolic = sysVal,
                        bpDiastolic = diaVal,
                        bloodGlucose = gluVal,
                        bloodGlucoseType = glucoseType,
                        respiratoryRate = respVal,
                        vo2Max = vo2Val
                    )
                    if (v.heartRateResting != null || v.spo2 != null || v.bpSystolic != null || v.bloodGlucose != null || v.respiratoryRate != null || v.vo2Max != null) {
                        vm.addVitalsLog(v)
                        hrRest = ""; spo2 = ""; sys = ""; dia = ""; glucose = ""; resp = ""; vo2 = ""
                    } else {
                        vm.showMessage("Enter at least one vital reading.")
                    }
                })
                Text("Estimates are for general information only, not medical diagnoses.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
            }

            state.data.vitalsLogs.reversed().take(15).forEach { v ->
                EdgeCard(padding = 12.dp) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(v.date, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            v.heartRateResting?.let { Text("HR: $it bpm (${HealthCalculations.getHeartRateZone(it, maxHr)})") }
                            if (v.bpSystolic != null && v.bpDiastolic != null) {
                                val cat = HealthCalculations.getBPCategory(v.bpSystolic, v.bpDiastolic)
                                Text("BP: ${v.bpSystolic}/${v.bpDiastolic} mmHg — $cat", color = if (cat == "Normal") StatusSuccess else StatusWarning)
                            }
                            v.spo2?.let { Text("SpO2: $it% (${HealthCalculations.getSpO2Status(it)})") }
                            v.bloodGlucose?.let { Text("Glucose: $it mg/dL ${v.bloodGlucoseType} (${HealthCalculations.getGlucoseStatus(it, v.bloodGlucoseType ?: "Fasting")})") }
                            v.respiratoryRate?.let { Text("Resp: $it br/min (${HealthCalculations.getRespiratoryRateStatus(it)})") }
                            v.vo2Max?.let { Text("VO2 Max: $it (${HealthCalculations.getVO2MaxLevel(it, gender)})") }
                        }
                        IconButton(onClick = { vm.removeVitalsLog(v.id) }) {
                            Icon(Icons.Filled.Delete, contentDescription = "Delete", tint = StatusError, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}

// ---------------- ACTIVITY & WORKOUT LOGGER ----------------
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ActivityScreen(
    state: AppUiState,
    vm: MainViewModel,
    onOpenGym: () -> Unit
) {
    val today = DateUtils.todayStr()
    val exercises = remember {
        listOf(
            "Walk" to 3.5, "Run" to 8.3, "Cycle" to 6.8, "Swim" to 6.0,
            "Yoga" to 2.5, "Gym/Weights" to 5.0, "Dance" to 4.5,
            "Football" to 7.0, "Badminton" to 5.5, "Cricket" to 4.8,
            "HIIT" to 8.0, "Aerobics" to 6.0
        )
    }
    var selectedType by remember { mutableStateOf("Walk") }
    var durationText by remember { mutableStateOf("30") }
    var notes by remember { mutableStateOf("") }
    var stepsText by remember { mutableStateOf(state.data.todaySteps.toString()) }

    val selectedMet = exercises.firstOrNull { it.first == selectedType }?.second ?: 3.5
    val mins = durationText.toIntOrNull() ?: 0
    val estBurn = HealthCalculations.calculateCaloriesFromMET(selectedMet, state.bodyWeightKg, mins)
    val todaysWorkouts = state.data.workoutLogs.filter { it.date == today }
    val stepCalories = HealthCalculations.stepsToCalories(state.data.todaySteps, state.bodyWeightKg)
    val stepDistM = HealthCalculations.stepsToDistance(state.data.todaySteps, state.data.bodyStats?.height ?: 170.0)
    val gymBurnToday = todaysWorkouts.filter { it.type == "Strength Training" }.sumOf { it.caloriesBurned }
    val cardioBurnToday = todaysWorkouts.filter { it.type != "Strength Training" }.sumOf { it.caloriesBurned }
    val totalActiveBurn = gymBurnToday + cardioBurnToday + stepCalories

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Activity")
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Unified Active Energy Summary Card
            EdgeCard(padding = 16.dp) {
                Text("TOTAL ACTIVE ENERGY TODAY", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(4.dp))
                Text("%,d kcal burned".format(totalActiveBurn), style = MaterialTheme.typography.headlineMedium, color = Color(0xFFFF8A4C))
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column {
                        Text("Gym", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("$gymBurnToday kcal", fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Cardio", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("$cardioBurnToday kcal", fontWeight = FontWeight.SemiBold, color = RingSleep)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("Steps", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("$stepCalories kcal", fontWeight = FontWeight.SemiBold, color = RingWeight)
                    }
                }
            }

            // Open Gym banner
            EdgeCard(onClick = onOpenGym, padding = 16.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).background(AuroraPrimary.copy(alpha = 0.22f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Filled.FitnessCenter, contentDescription = null, tint = AuroraSoftViolet)
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Open Gym Tracker", style = MaterialTheme.typography.titleSmall)
                        Text("Sets auto-calculate calories & sync right here", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Text("Open →", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                }
            }

            // Steps card
            EdgeCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.AutoMirrored.Filled.DirectionsWalk, contentDescription = null, tint = RingSleep)
                    Spacer(Modifier.width(8.dp))
                    Text("Daily Steps", style = MaterialTheme.typography.titleSmall)
                }
                Spacer(Modifier.height(6.dp))
                Text("${"%,d".format(state.data.todaySteps)} steps · $stepCalories kcal · ${"%.2f".format(stepDistM / 1000.0)} km", color = RingSleep, fontSize = 13.sp)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = stepsText, onValueChange = { stepsText = it },
                        label = { Text("Today's steps") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true, modifier = Modifier.weight(1f)
                    )
                    OutlinedButton(onClick = {
                        stepsText.toIntOrNull()?.let { vm.setTodaySteps(it) }
                    }, modifier = Modifier.height(52.dp)) { Text("Update") }
                }
            }

            // Cardio / workout logger
            EdgeCard {
                Text("Log Cardio / Activity", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    exercises.forEach { (name, _) ->
                        FilterChip(selected = selectedType == name, onClick = { selectedType = name }, label = { Text(name, fontSize = 12.sp) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = durationText, onValueChange = { durationText = it },
                    label = { Text("Duration (minutes)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true, modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Notes (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                Text("Estimated burn: $estBurn kcal ($selectedMet MET × ${state.bodyWeightKg.roundToInt()} kg × $mins min)", color = MaterialTheme.colorScheme.primary, fontSize = 12.sp)
                Spacer(Modifier.height(10.dp))
                AuroraPrimaryButton("Log Workout", onClick = {
                    if (mins > 0) { vm.addWorkoutLog(selectedType, mins, selectedMet, notes); notes = "" }
                }, testTag = "log_workout_button")
            }

            EdgeCard {
                Text("Today's Workouts (${todaysWorkouts.size})", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
                if (todaysWorkouts.isEmpty()) Text("No workouts logged yet today.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                todaysWorkouts.forEachIndexed { idx, w ->
                    if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("${w.type} · ${w.durationMinutes} min", fontWeight = FontWeight.SemiBold)
                            Text("${w.caloriesBurned} kcal est.${w.notes?.let { " · $it" } ?: ""}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        IconButton(onClick = { vm.removeWorkoutLog(w.id) }) {
                            Icon(Icons.Filled.Delete, contentDescription = "Delete", tint = StatusError, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}
