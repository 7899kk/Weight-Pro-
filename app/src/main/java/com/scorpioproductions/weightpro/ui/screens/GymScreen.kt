package com.scorpioproductions.weightpro.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.data.DEFAULT_EXERCISES
import com.scorpioproductions.weightpro.data.GYM_MUSCLES
import com.scorpioproductions.weightpro.data.Routine
import com.scorpioproductions.weightpro.data.RoutineExercise
import com.scorpioproductions.weightpro.data.StrengthSet
import com.scorpioproductions.weightpro.data.defaultRoutines
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlin.math.max
import kotlin.math.roundToInt

private data class SetPreviewMetrics(
    val mins: Int,
    val met: Double,
    val cals: Int,
    val volume: Int,
    val e1rm: Double
)

/**
 * Full native port of GymPage.tsx (v1.6.0):
 * Log, Routines, History & PRs (Epley e1RM, weekly volume, heatmap, 8-week calendar),
 * and Tools (Plate calculator, clock-based rest timer, custom exercise creator).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun GymScreen(
    state: AppUiState,
    vm: MainViewModel,
    onBack: () -> Unit
) {
    val today = DateUtils.todayStr()
    val gym = state.gym
    var tab by remember { mutableStateOf("log") }
    val allExercises = remember(gym.customExercises) { DEFAULT_EXERCISES + gym.customExercises }

    var exercise by remember { mutableStateOf("Bench Press") }
    var search by remember { mutableStateOf("") }
    var setType by remember { mutableStateOf("working") }
    var weightText by remember { mutableStateOf("") }
    var repsText by remember { mutableStateOf("") }
    var rpeText by remember { mutableStateOf("") }
    var rirText by remember { mutableStateOf("") }
    var bodyweight by remember { mutableStateOf(false) }
    var editId by remember { mutableStateOf<String?>(null) }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    var activeRoutine by remember { mutableStateOf<Routine?>(null) }

    val todaySets = remember(gym.sets, today) {
        gym.sets.filter { it.date == today }.sortedBy { it.timestamp }
    }
    val todayGymCalories = remember(todaySets, state.bodyWeightKg) {
        todaySets.sumOf { s ->
            val effRpe = s.rpe ?: s.rir?.let { (10 - it).coerceIn(1, 10).toDouble() }
            val mins = if (s.minutes > 0) s.minutes else HealthCalculations.estimateStrengthSetMinutes(s.setType, s.reps, effRpe)
            HealthCalculations.calculateStrengthSetCalories(state.bodyWeightKg, s.muscle, s.setType, s.reps, effRpe, mins)
        }
    }
    val todayGymMinutes = remember(todaySets) {
        todaySets.sumOf { s ->
            val effRpe = s.rpe ?: s.rir?.let { (10 - it).coerceIn(1, 10).toDouble() }
            if (s.minutes > 0) s.minutes else HealthCalculations.estimateStrengthSetMinutes(s.setType, s.reps, effRpe)
        }
    }
    val todayGymVolume = remember(todaySets, state.bodyWeightKg) {
        todaySets.filter { it.setType != "warmup" }
            .sumOf { (if (it.bodyweight) state.bodyWeightKg else it.weight) * it.reps }.roundToInt()
    }
    val hasPrevWorkout = remember(gym.sets, today) { gym.sets.any { it.date < today } }
    val currentDef = remember(allExercises, exercise) { allExercises.firstOrNull { it.name == exercise } }
    val prevSet = remember(gym.sets, exercise, today) {
        gym.sets.filter { it.exercise == exercise && it.date < today && it.setType != "warmup" }
            .maxByOrNull { it.timestamp }
    }

    val prs = remember(gym.sets) {
        val map = mutableMapOf<String, Pair<StrengthSet, Double>>()
        for (s in gym.sets) {
            if (s.setType == "warmup") continue
            val isBw = s.bodyweight || s.weight <= 0.0
            val score = if (isBw) s.reps.toDouble() else HealthCalculations.e1rm(s.weight, s.reps)
            val cur = map[s.exercise]
            if (cur == null || score > cur.second) map[s.exercise] = s to score
        }
        map
    }

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar(
            title = "Gym Tracker",
            onBack = onBack,
            trailing = {
                Text("Est. $todayGymCalories kcal", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(end = 12.dp))
            }
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Live rest timer banner if active
            if (state.restEndEpochMs > 0L) {
                EdgeCard(padding = 12.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Column {
                            Text("REST TIMER", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                            Text(
                                "${state.restSecondsLeft / 60}:${"%02d".format(state.restSecondsLeft % 60)}",
                                style = MaterialTheme.typography.headlineMedium, color = RingSleep
                            )
                        }
                        OutlinedButton(onClick = { vm.stopRestTimer() }) { Text("Stop") }
                    }
                }
            }

            // 4 tabs
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("log" to "Log", "routines" to "Routines", "history" to "PRs & Stats", "tools" to "Tools").forEach { (k, label) ->
                    val active = tab == k
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (active) AuroraPrimary else MaterialTheme.colorScheme.surface)
                            .border(1.dp, if (active) Color.Transparent else MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp))
                            .clickable { tab = k },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (active) Color.White else MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                    }
                }
            }

            statusMsg?.let {
                Box(modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)).padding(12.dp)) {
                    Text(it, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyMedium)
                }
            }

            when (tab) {
                "log" -> {
                    // Live Session Summary Banner (always synced with Activity & Home!)
                    EdgeCard(padding = 14.dp) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Today's Session", style = MaterialTheme.typography.titleSmall)
                            if (hasPrevWorkout) {
                                Text(
                                    "Repeat Last",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .clickable { statusMsg = vm.repeatLastWorkout() }
                                        .padding(horizontal = 8.dp, vertical = 6.dp)
                                        .testTag("gym_repeat_last")
                                )
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column {
                                Text("Burned", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("$todayGymCalories kcal", fontWeight = FontWeight.Bold, color = Color(0xFFFF8A4C), fontSize = 15.sp)
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Duration", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("$todayGymMinutes min", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, fontSize = 15.sp)
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Volume", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("%,d kg".format(todayGymVolume), fontWeight = FontWeight.Bold, color = RingSleep, fontSize = 15.sp)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("Sets", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("${todaySets.size}", fontWeight = FontWeight.Bold, color = RingWeight, fontSize = 15.sp)
                            }
                        }
                    }

                    activeRoutine?.let { r ->
                        EdgeCard(padding = 12.dp) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Routine: ${r.name}", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                Text(
                                    "Close",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontSize = 12.sp,
                                    modifier = Modifier.minimumInteractiveComponentSize().clickable { activeRoutine = null }.padding(12.dp)
                                )
                            }
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                r.exercises.forEach { re ->
                                    FilterChip(
                                        selected = exercise == re.name,
                                        onClick = {
                                            exercise = re.name
                                            bodyweight = allExercises.firstOrNull { it.name == re.name }?.bodyweight ?: false
                                        },
                                        label = { Text("${re.name} · ${re.sets}×${re.reps}", fontSize = 11.sp) }
                                    )
                                }
                            }
                        }
                    }

                    EdgeCard {
                        OutlinedTextField(
                            value = search, onValueChange = { search = it },
                            label = { Text("Filter exercises") }, singleLine = true, modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(8.dp))
                        val filtered = remember(allExercises, search) {
                            allExercises.filter {
                                search.isBlank() || it.name.contains(search, true) || it.muscle.contains(search, true)
                            }
                        }
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            filtered.take(18).forEach { def ->
                                FilterChip(
                                    selected = exercise == def.name,
                                    onClick = { exercise = def.name; bodyweight = def.bodyweight },
                                    label = { Text(def.name, fontSize = 11.sp) }
                                )
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Muscle: ${currentDef?.muscle ?: "Other"}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            prevSet?.let { Text("Last: ${if (it.bodyweight) "BW" else "${it.weight}kg"}×${it.reps}", fontSize = 11.sp, color = RingSleep) }
                            prs[exercise]?.let {
                                val isBw = it.first.bodyweight || it.first.weight <= 0.0
                                Text(
                                    if (isBw) "PR: ${it.first.reps} reps BW" else "PR: ${it.second} kg",
                                    fontSize = 11.sp,
                                    color = RingWeight
                                )
                            }
                        }
                    }

                    EdgeCard {
                        Text(if (editId != null) "Edit Set — $exercise" else "Add Set — $exercise", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("warmup", "working", "drop", "superset").forEach { t ->
                                val active = setType == t
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (active) AuroraPrimary else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f))
                                        .clickable { setType = t },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        t.replaceFirstChar { it.uppercase() },
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        color = if (active) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(horizontal = 2.dp)
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = weightText, onValueChange = { weightText = it },
                                label = { Text(if (bodyweight) "BW" else "Weight (kg)") },
                                enabled = !bodyweight,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                singleLine = true, modifier = Modifier.weight(1f).testTag("gym_weight_input")
                            )
                            OutlinedTextField(
                                value = repsText, onValueChange = { repsText = it },
                                label = { Text("Reps") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                singleLine = true, modifier = Modifier.weight(1f).testTag("gym_reps_input")
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = rpeText, onValueChange = { rpeText = it }, label = { Text("RPE (1-10)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = rirText, onValueChange = { rirText = it }, label = { Text("RIR") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = bodyweight, onCheckedChange = { bodyweight = it })
                            Text("Bodyweight exercise", style = MaterialTheme.typography.bodyMedium)
                        }
                        val previewMuscle = currentDef?.muscle ?: "Other"
                        val previewRpe = remember(rpeText) { rpeText.toDoubleOrNull()?.takeIf { it in 1.0..10.0 } }
                        val previewRir = remember(rirText) { rirText.toIntOrNull()?.takeIf { it in 0..10 } }
                        val effectiveRpe = remember(previewRpe, previewRir) {
                            previewRpe ?: previewRir?.let { (10 - it).coerceIn(1, 10).toDouble() }
                        }
                        val previewMetrics = remember(repsText, weightText, bodyweight, setType, previewMuscle, effectiveRpe, state.bodyWeightKg) {
                            val reps = repsText.toIntOrNull()?.coerceIn(1, 500) ?: 10
                            val mins = HealthCalculations.estimateStrengthSetMinutes(setType, reps, effectiveRpe)
                            val met = HealthCalculations.estimateStrengthSetMET(previewMuscle, setType, effectiveRpe)
                            val cals = HealthCalculations.calculateStrengthSetCalories(
                                state.bodyWeightKg, previewMuscle, setType, reps, effectiveRpe, mins
                            )
                            val loadKg = if (bodyweight) state.bodyWeightKg else (weightText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0)
                            val vol = (loadKg * reps).roundToInt()
                            val e1rm = if (!bodyweight && loadKg > 0.0) HealthCalculations.e1rm(loadKg, reps) else 0.0
                            SetPreviewMetrics(mins = mins, met = met, cals = cals, volume = vol, e1rm = e1rm)
                        }
                        val previewMins = previewMetrics.mins
                        val previewMet = previewMetrics.met
                        val previewCals = previewMetrics.cals
                        val previewVolume = previewMetrics.volume
                        val previewE1rm = previewMetrics.e1rm

                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.09f))
                                .border(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.22f), RoundedCornerShape(12.dp))
                                .padding(horizontal = 12.dp, vertical = 10.dp)
                                .testTag("gym_live_preview")
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("LIVE SET ESTIMATE", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    if (previewRpe == null && previewRir != null) {
                                        Text("RIR $previewRir → RPE ${effectiveRpe?.roundToInt()}", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Column {
                                        Text("Calories", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text("+$previewCals kcal", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFFFF8A4C))
                                    }
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text("Time / MET", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text("~${previewMins}m · ${"%.1f".format(previewMet)}", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = MaterialTheme.colorScheme.primary)
                                    }
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text("Volume", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text("%,d kg".format(previewVolume), fontWeight = FontWeight.Bold, fontSize = 14.sp, color = RingSleep)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(if (bodyweight) "Load" else "Est. 1RM", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text(
                                            if (bodyweight) "BW" else if (previewE1rm > 0.0) "$previewE1rm kg" else "—",
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp,
                                            color = RingWeight
                                        )
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        AuroraPrimaryButton(
                            text = if (editId != null) "Save Changes (~$previewCals kcal)" else "+ Add Set (~$previewCals kcal)",
                            onClick = {
                                val r = repsText.toIntOrNull()
                                if (r == null || r !in 1..500) { statusMsg = "Enter reps (1–500)."; return@AuroraPrimaryButton }
                                val w = if (bodyweight) 0.0 else weightText.toDoubleOrNull() ?: -1.0
                                if (!bodyweight && (w < 0 || w > 1000)) { statusMsg = "Enter weight (0–1000 kg)."; return@AuroraPrimaryButton }
                                val parsedRpe = if (rpeText.isBlank()) null else rpeText.toDoubleOrNull()
                                if (rpeText.isNotBlank() && (parsedRpe == null || parsedRpe !in 1.0..10.0)) {
                                    statusMsg = "RPE must be between 1 and 10."
                                    return@AuroraPrimaryButton
                                }
                                val parsedRir = if (rirText.isBlank()) null else rirText.toIntOrNull()
                                if (rirText.isNotBlank() && (parsedRir == null || parsedRir !in 0..10)) {
                                    statusMsg = "RIR must be between 0 and 10."
                                    return@AuroraPrimaryButton
                                }
                                val res = vm.saveGymSet(editId, exercise, currentDef?.muscle ?: "Other", setType, w, r, parsedRpe, parsedRir, bodyweight)
                                statusMsg = res
                                editId = null; repsText = ""; rpeText = ""; rirText = ""
                            },
                            testTag = "gym_add_set_button"
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            "Auto-calculated using ${state.bodyWeightKg.roundToInt()} kg body weight · Syncs live to Activity, Home & Analytics.",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    EdgeCard {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Today's sets (${todaySets.size})", style = MaterialTheme.typography.titleSmall)
                            Text("Volume: $todayGymVolume kg", fontSize = 12.sp, color = MaterialTheme.colorScheme.primary)
                        }
                        Spacer(Modifier.height(8.dp))
                        if (todaySets.isEmpty()) {
                            Text("No sets yet today.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                        } else {
                            todaySets.forEach { s ->
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(Modifier.weight(1f)) {
                                        Text("${s.exercise} · ${s.setType.uppercase()}", style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        val effRpe = s.rpe ?: s.rir?.let { (10 - it).coerceIn(1, 10).toDouble() }
                                        val setMins = if (s.minutes > 0) s.minutes else HealthCalculations.estimateStrengthSetMinutes(s.setType, s.reps, effRpe)
                                        val setCal = HealthCalculations.calculateStrengthSetCalories(state.bodyWeightKg, s.muscle, s.setType, s.reps, effRpe, setMins)
                                        Text(
                                            "${if (s.bodyweight) "BW" else "${s.weight} kg"} × ${s.reps}${s.rpe?.let { " · RPE $it" } ?: s.rir?.let { " · RIR $it" } ?: ""} · ~$setCal kcal (${setMins}m)",
                                            style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Text(
                                        "Rep", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.minimumInteractiveComponentSize().clickable {
                                            vm.repeatGymSet(s)
                                            statusMsg = "Repeated ${s.exercise} set."
                                        }.padding(10.dp)
                                    )
                                    Text(
                                        "Edit", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.minimumInteractiveComponentSize().clickable {
                                            editId = s.id; exercise = s.exercise; setType = s.setType
                                            weightText = if (s.weight > 0) s.weight.toString() else ""
                                            repsText = s.reps.toString(); bodyweight = s.bodyweight
                                            rpeText = s.rpe?.toString() ?: ""
                                            rirText = s.rir?.toString() ?: ""
                                        }.padding(10.dp)
                                    )
                                    Text(
                                        "Del", fontSize = 11.sp, color = StatusError,
                                        modifier = Modifier.minimumInteractiveComponentSize().clickable {
                                            if (editId == s.id) {
                                                editId = null
                                                repsText = ""
                                                rpeText = ""
                                                rirText = ""
                                            }
                                            vm.deleteGymSet(s.id)
                                            statusMsg = "Removed ${s.exercise} set · Activity & Analytics updated."
                                        }.padding(10.dp)
                                    )
                                }
                            }
                        }
                    }
                }

                "routines" -> {
                    var newName by remember { mutableStateOf("") }
                    var picked by remember { mutableStateOf(setOf<String>()) }
                    val defaultIds = remember { defaultRoutines().map { it.id }.toSet() }
                    gym.routines.forEach { r ->
                        EdgeCard {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(r.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(
                                        "Start", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.minimumInteractiveComponentSize().clickable {
                                            activeRoutine = r
                                            r.exercises.firstOrNull()?.name?.let { firstName ->
                                                exercise = firstName
                                                bodyweight = allExercises.firstOrNull { it.name == firstName }?.bodyweight ?: false
                                            }
                                            tab = "log"
                                            statusMsg = "Routine started: ${r.name}"
                                        }.padding(10.dp)
                                    )
                                    if (r.id !in defaultIds) {
                                        Text(
                                            "Delete", color = StatusError,
                                            modifier = Modifier.minimumInteractiveComponentSize().clickable { vm.deleteRoutine(r.id) }.padding(10.dp)
                                        )
                                    }
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                            r.exercises.forEach { e ->
                                Text("${e.name} — ${e.sets} × ${e.reps} (${e.muscle})", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    EdgeCard {
                        Text("Create custom routine", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = newName, onValueChange = { newName = it }, label = { Text("Routine name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(8.dp))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            allExercises.forEach { def ->
                                val on = def.name in picked
                                FilterChip(
                                    selected = on,
                                    onClick = { picked = if (on) picked - def.name else picked + def.name },
                                    label = { Text(def.name, fontSize = 11.sp) }
                                )
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        AuroraPrimaryButton("Save Routine", onClick = {
                            if (newName.isNotBlank() && picked.isNotEmpty()) {
                                val exs = picked.map { n -> RoutineExercise(n, allExercises.firstOrNull { it.name == n }?.muscle ?: "Other") }
                                vm.addCustomRoutine(newName, exs)
                                newName = ""; picked = emptySet()
                            }
                        })
                    }
                }

                "history" -> {
                    EdgeCard {
                        Text("Personal Records (Epley e1RM)", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(6.dp))
                        if (prs.isEmpty()) Text("Log a working set to see PRs.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                        prs.entries.sortedWith(
                            compareBy<Map.Entry<String, Pair<StrengthSet, Double>>> { it.value.first.bodyweight || it.value.first.weight <= 0.0 }
                                .thenByDescending { it.value.second }
                        ).forEach { (name, pair) ->
                            val isBw = pair.first.bodyweight || pair.first.weight <= 0.0
                            Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(name, fontSize = 13.sp)
                                Text(
                                    if (isBw) "${pair.first.reps} reps (BW PR)" else "${pair.second} kg (${pair.first.weight}×${pair.first.reps})",
                                    color = RingWeight,
                                    fontSize = 12.sp
                                )
                            }
                        }
                        Spacer(Modifier.height(4.dp))
                        Text("Weighted: Epley e1RM = weight × (1 + reps ÷ 30). Bodyweight: best reps.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }

                    val weekStart = DateUtils.addDays(today, -6)
                    val weeklyVol = remember(gym.sets, weekStart, today, state.bodyWeightKg) {
                        val map = mutableMapOf<String, Double>()
                        gym.sets.filter { it.date in weekStart..today && it.setType != "warmup" }.forEach { s ->
                            val load = if (s.bodyweight) state.bodyWeightKg else s.weight
                            map[s.muscle] = (map[s.muscle] ?: 0.0) + load * s.reps
                        }
                        map
                    }
                    val maxVol = max(1.0, weeklyVol.values.maxOrNull() ?: 1.0)

                    EdgeCard {
                        Text("Muscle Heatmap (last 7 days)", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        GYM_MUSCLES.chunked(3).forEach { row ->
                            Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                row.forEach { m ->
                                    val v = weeklyVol[m] ?: 0.0
                                    val alpha = if (v > 0) (0.22f + 0.65f * (v / maxVol).toFloat()).coerceAtMost(0.9f) else 0.06f
                                    Column(
                                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp))
                                            .background(AuroraPrimary.copy(alpha = alpha)).padding(8.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        val txtColor = if (alpha > 0.45f) Color.White else MaterialTheme.colorScheme.onSurface
                                        Text(m, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, color = txtColor)
                                        Text("${v.roundToInt()} kg", fontSize = 10.sp, color = txtColor.copy(alpha = 0.85f))
                                    }
                                }
                                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }

                    EdgeCard {
                        Text("Workout Calendar (last 8 weeks)", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        val counts = remember(gym.sets) { gym.sets.groupingBy { it.date }.eachCount() }
                        val days56 = remember(today) { DateUtils.lastNDays(56, today) }
                        days56.chunked(8).forEach { week ->
                            Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                week.forEach { ds ->
                                    val c = counts[ds] ?: 0
                                    Box(
                                        modifier = Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(6.dp))
                                            .background(if (c > 0) AuroraPrimary.copy(alpha = 0.8f) else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f))
                                            .then(if (ds == today) Modifier.border(1.5.dp, RingSleep, RoundedCornerShape(6.dp)) else Modifier),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (c > 0) Text("$c", fontSize = 10.sp, color = Color.White, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }

                "tools" -> {
                    var target by remember { mutableStateOf("100") }
                    var bar by remember { mutableStateOf("20") }
                    val plates = remember(target, bar) {
                        HealthCalculations.calculatePlates(target.toDoubleOrNull() ?: 0.0, bar.toDoubleOrNull() ?: 20.0)
                    }
                    EdgeCard {
                        Text("Plate Calculator", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = target, onValueChange = { target = it }, label = { Text("Target (kg)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = bar, onValueChange = { bar = it }, label = { Text("Bar (kg)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(8.dp))
                        if (plates != null) {
                            Text(
                                "Per side: " + plates.platesPerSide.joinToString(", ") { (p, n) -> "${n}×${p}kg" }.ifBlank { "No plates needed" },
                                color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold
                            )
                            if (plates.leftoverPerSide > 0.01) {
                                Text("Closest loadable: ${plates.loadableTotal} kg", fontSize = 12.sp, color = RingWeight)
                            }
                        }
                    }

                    EdgeCard {
                        Text("Rest Timer (survives backgrounding)", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        Text(
                            if (state.restEndEpochMs > 0) "${state.restSecondsLeft / 60}:${"%02d".format(state.restSecondsLeft % 60)}" else "Ready (${gym.restSeconds}s)",
                            style = MaterialTheme.typography.displayLarge,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.align(Alignment.CenterHorizontally)
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf(60, 90, 120, 180).forEach { s ->
                                FilterChip(selected = gym.restSeconds == s, onClick = { vm.setRestDuration(s) }, label = { Text("${s}s") })
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            AuroraPrimaryButton("Start Rest", onClick = { vm.startRestTimer() }, modifier = Modifier.weight(1f))
                            OutlinedButton(onClick = { vm.stopRestTimer() }, modifier = Modifier.height(52.dp)) { Text("Reset") }
                        }
                    }

                    var exName by remember { mutableStateOf("") }
                    var exMuscle by remember { mutableStateOf("Chest") }
                    var exBodyweight by remember { mutableStateOf(false) }
                    EdgeCard {
                        Text("Add Custom Exercise", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = exName, onValueChange = { exName = it }, label = { Text("Exercise name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(8.dp))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            GYM_MUSCLES.forEach { m ->
                                FilterChip(selected = exMuscle == m, onClick = { exMuscle = m }, label = { Text(m, fontSize = 11.sp) })
                            }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = exBodyweight, onCheckedChange = { exBodyweight = it })
                            Text("Bodyweight exercise", style = MaterialTheme.typography.bodyMedium)
                        }
                        Spacer(Modifier.height(4.dp))
                        AuroraPrimaryButton("Add Exercise", onClick = {
                            if (exName.isNotBlank()) {
                                vm.addCustomExercise(exName, exMuscle, exBodyweight)
                                exName = ""
                                exBodyweight = false
                            }
                        })
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}
