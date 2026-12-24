package com.scorpioproductions.weightpro.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import com.scorpioproductions.weightpro.data.FoodLogEntry
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.FoodPortions
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.MacroDistributionBar
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import java.util.UUID
import kotlin.math.roundToInt

private data class EditablePhotoItem(
    val name: String,
    val portionDescription: String,
    val baseGrams: Double,
    val gramsText: String,
    val calPer100g: Double,
    val pPer100g: Double,
    val cPer100g: Double,
    val fPer100g: Double,
    val included: Boolean = true
) {
    fun currentGrams(): Double = FoodPortions.parsePositiveDecimal(gramsText, 3000.0) ?: 0.0
    fun scaledCalories(): Double = (calPer100g * currentGrams() / 100.0).roundToInt().toDouble()
    fun scaledProtein(): Double = ((pPer100g * currentGrams() / 100.0) * 10.0).roundToInt() / 10.0
    fun scaledCarbs(): Double = ((cPer100g * currentGrams() / 100.0) * 10.0).roundToInt() / 10.0
    fun scaledFat(): Double = ((fPer100g * currentGrams() / 100.0) * 10.0).roundToInt() / 10.0
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FoodPhotoDialog(
    state: AppUiState,
    meal: String,
    onDismiss: () -> Unit,
    onReanalyze: (hint: String) -> Unit,
    onLogEntries: (List<FoodLogEntry>) -> Unit,
    onOpenSettings: (() -> Unit)? = null
) {
    val est = state.photoResult
    var hintText by remember(state.photoPreviewUri) { mutableStateOf(state.photoUserHint) }
    var selectedFraction by remember(est) { mutableStateOf<Double?>(1.0) }

    val editableItems = remember(est) {
        mutableStateListOf<EditablePhotoItem>().apply {
            est?.items?.forEach { item ->
                val g = item.estimatedGrams.coerceAtLeast(0.1)
                val f = 100.0 / g
                add(
                    EditablePhotoItem(
                        name = item.name,
                        portionDescription = item.portionDescription,
                        baseGrams = g,
                        gramsText = FoodPortions.formatPortionNumber(g),
                        calPer100g = item.calories * f,
                        pPer100g = item.protein * f,
                        cPer100g = item.carbs * f,
                        fPer100g = item.fat * f,
                        included = true
                    )
                )
            }
        }
    }

    val initialPlateGrams = remember(est) {
        val sum = est?.items?.sumOf { it.estimatedGrams.coerceAtLeast(0.1) } ?: 0.0
        if (sum > 0.0) FoodPortions.formatPortionNumber(sum) else ""
    }
    var exactPlateGramsText by remember(est) { mutableStateOf(initialPlateGrams) }

    val activeItems by remember(editableItems) {
        derivedStateOf { editableItems.filter { it.included && it.currentGrams() > 0.0 } }
    }
    val totalCal by remember(editableItems) {
        derivedStateOf { activeItems.sumOf { it.scaledCalories() }.roundToInt() }
    }
    val totalP by remember(editableItems) {
        derivedStateOf { ((activeItems.sumOf { it.scaledProtein() }) * 10.0).roundToInt() / 10.0 }
    }
    val totalC by remember(editableItems) {
        derivedStateOf { ((activeItems.sumOf { it.scaledCarbs() }) * 10.0).roundToInt() / 10.0 }
    }
    val totalF by remember(editableItems) {
        derivedStateOf { ((activeItems.sumOf { it.scaledFat() }) * 10.0).roundToInt() / 10.0 }
    }
    val totalG by remember(editableItems) {
        derivedStateOf { ((activeItems.sumOf { it.currentGrams() }) * 10.0).roundToInt() / 10.0 }
    }
    val plateBaseG by remember(editableItems) {
        derivedStateOf { editableItems.filter { it.included }.sumOf { it.baseGrams } }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
                Text("AI Meal Scan", maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 460.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Free 6-member group credit plan strip (6 photo scans/day per member, Chat & Gym unlimited)
                val quota = remember(state.apiKeys, state.imageScansTodayByProvider, state.providerRemainingToday) {
                    NetworkServices.estimateImageQuota(
                        state.apiKeys,
                        state.imageScansTodayByProvider,
                        state.providerRemainingToday
                    )
                }
                val creditFraction = (quota.memberRemainingToday.toFloat() / quota.memberDailyLimit.coerceAtLeast(1)).coerceIn(0f, 1f)
                val creditColor = when {
                    quota.memberRemainingToday <= 0 -> StatusError
                    quota.memberRemainingToday <= 1 -> StatusWarning
                    else -> MaterialTheme.colorScheme.primary
                }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(creditColor.copy(alpha = 0.09f))
                        .border(1.dp, creditColor.copy(alpha = 0.25f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 10.dp, vertical = 8.dp)
                        .testTag("photo_quota_banner")
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                "Photo Credits (Free Group Plan)",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                "${quota.memberRemainingToday}/${quota.memberDailyLimit} left today",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = creditColor
                            )
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(5.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.10f))
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(creditFraction)
                                    .height(5.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(creditColor)
                            )
                        }
                        Text(
                            "Resets at midnight · ${quota.groupMemberCount} friends (${quota.groupDailyBudget}/day group) · AI Coach & Gym: Unlimited",
                            fontSize = 9.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        if (quota.providers.isNotEmpty()) {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                quota.providers.forEach { pq ->
                                    val prefix = if (pq.serverRemaining != null) "" else "~"
                                    val liveTag = if (pq.serverRemaining != null) " (live)" else ""
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(50))
                                            .background(MaterialTheme.colorScheme.surface)
                                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(50))
                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            "${pq.label}: $prefix${pq.remainingToday} left$liveTag",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Medium,
                                            color = if (pq.remainingToday > 0) MaterialTheme.colorScheme.onSurface else StatusError
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = StatusSuccess, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            if (quota.providers.isEmpty()) "Built-in Gemini AI ready (no key needed)" else "Your saved key active · Built-in Gemini fallback",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = StatusSuccess
                        )
                    }
                    if (onOpenSettings != null) {
                        TextButton(
                            onClick = onOpenSettings,
                            modifier = Modifier.testTag("photo_open_settings_button")
                        ) {
                            Text("Keys", fontSize = 11.sp)
                        }
                    }
                }

                // Live EXIF-corrected preview thumbnail
                state.photoPreviewBitmap?.let { bmp ->
                    Image(
                        bitmap = bmp.asImageBitmap(),
                        contentDescription = "Selected meal photo",
                        contentScale = ContentScale.Crop,
                        filterQuality = FilterQuality.High,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(145.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp))
                    )
                }

                // Loading state
                if (state.photoLoading) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.10f))
                            .padding(14.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.primary)
                            Spacer(Modifier.width(12.dp))
                            Column {
                                Text("Analyzing plate items & hidden oil…", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                Text("Cross-checking macros against Atwater math", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }

                // Error state
                state.photoError?.let { err ->
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(StatusError.copy(alpha = 0.12f))
                            .padding(12.dp)
                    ) {
                        Text(err, color = StatusError, style = MaterialTheme.typography.bodyMedium)
                    }
                }

                // Non-food warning
                if (est != null && est.detectedNonFood) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(StatusWarning.copy(alpha = 0.14f))
                            .padding(12.dp)
                    ) {
                        Row(verticalAlignment = Alignment.Top) {
                            Icon(Icons.Filled.Warning, contentDescription = null, tint = StatusWarning, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Column {
                                Text("No food detected", fontWeight = FontWeight.SemiBold, color = StatusWarning, fontSize = 13.sp)
                                Text(est.confidenceReason, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }

                // Context hint & Re-analyze control (huge accuracy boost for Indian gravies & home vs restaurant)
                if (!state.photoLoading) {
                    OutlinedTextField(
                        value = hintText,
                        onValueChange = { hintText = it },
                        label = { Text("Add meal hint (optional)") },
                        placeholder = { Text("e.g. 2 rotis, homemade, 1 tsp ghee") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth().testTag("photo_hint_input")
                    )
                    if (state.photoPreviewUri != null) {
                        val hasCredits = quota.memberRemainingToday > 0
                        OutlinedButton(
                            onClick = { onReanalyze(hintText) },
                            enabled = hasCredits,
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("photo_reanalyze_button")
                        ) {
                            Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                when {
                                    !hasCredits -> "Daily 6/6 Limit Reached (Resets Midnight)"
                                    est == null -> "Retry Analysis"
                                    else -> "Re-analyze With Hint"
                                },
                                fontSize = 13.sp
                            )
                        }
                    }
                }

                // Result summary & itemized editor
                if (est != null && !est.detectedNonFood) {
                    val confColor = when (est.confidence) {
                        "high" -> StatusSuccess
                        "low" -> StatusError
                        else -> StatusWarning
                    }

                    // Dish title + confidence pill
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(est.name, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(
                                buildString {
                                    append(est.provider)
                                    if (est.cookingMethod.isNotBlank()) append(" · ${est.cookingMethod}")
                                    if (est.estimatedOilTbsp > 0) append(" · ~${est.estimatedOilTbsp} tbsp oil/ghee")
                                },
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Spacer(Modifier.width(6.dp))
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(confColor.copy(alpha = 0.16f))
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text(est.confidence.uppercase(), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = confColor)
                        }
                    }

                    if (est.confidenceReason.isNotBlank()) {
                        Text(est.confidenceReason, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }

                    // Live reconciled summary box
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f))
                            .padding(12.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.Bottom
                            ) {
                                Text(
                                    "$totalCal kcal",
                                    style = MaterialTheme.typography.headlineMedium,
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    "${FoodPortions.formatPortionNumber(totalG)} g total",
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            MacroDistributionBar(
                                proteinG = totalP,
                                carbsG = totalC,
                                fatG = totalF,
                                proteinColor = MaterialTheme.colorScheme.primary,
                                carbsColor = RingWater,
                                fatColor = RingWeight
                            )
                            Text(
                                "Protein ${totalP}g · Carbs ${totalC}g · Fat ${totalF}g",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }

                    if (est.macroAdjusted) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Info, contentDescription = null, tint = StatusSuccess, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                "Calories reconciled with 4P + 4C + 9F macro math for consistency.",
                                fontSize = 11.sp,
                                color = StatusSuccess
                            )
                        }
                    }

                    // Portion question: Quarter / Half / 3/4 / Full / 1.5x / 2x OR exact grams eaten
                    val parsedPlateG = FoodPortions.parsePositiveDecimal(exactPlateGramsText, 5000.0)
                    EatenPortionSelector(
                        prompt = "How much of this meal did you eat?",
                        unitLabel = "g",
                        selectedFraction = selectedFraction,
                        onSelectFraction = { m ->
                            selectedFraction = m
                            var sumScaled = 0.0
                            for (i in editableItems.indices) {
                                val it = editableItems[i]
                                val scaledG = ((it.baseGrams * m) * 10.0).roundToInt().coerceAtLeast(1) / 10.0
                                editableItems[i] = it.copy(gramsText = FoodPortions.formatPortionNumber(scaledG))
                                if (it.included) sumScaled += scaledG
                            }
                            exactPlateGramsText = if (sumScaled > 0.0) FoodPortions.formatPortionNumber(sumScaled) else ""
                        },
                        exactGramsText = exactPlateGramsText,
                        onExactGramsChange = { cleaned ->
                            exactPlateGramsText = cleaned
                            selectedFraction = null
                            val targetG = FoodPortions.parsePositiveDecimal(cleaned, 5000.0)
                            if (targetG != null) {
                                val includedIndices = editableItems.indices.filter { editableItems[it].included }
                                if (includedIndices.isNotEmpty()) {
                                    val scaledList = FoodPortions.scaleGramsProportionally(
                                        includedIndices.map { editableItems[it].baseGrams },
                                        targetG
                                    )
                                    includedIndices.forEachIndexed { pos, itemIdx ->
                                        val orig = editableItems[itemIdx]
                                        editableItems[itemIdx] = orig.copy(
                                            gramsText = FoodPortions.formatPortionNumber(scaledList[pos])
                                        )
                                    }
                                }
                            }
                        },
                        exactGramsError = exactPlateGramsText.isNotBlank() && parsedPlateG == null,
                        helperText = if (plateBaseG > 0.0) {
                            "Full plate estimate = ${FoodPortions.formatPortionNumber(plateBaseG)} g · scales all checked items proportionally"
                        } else null,
                        tagPrefix = "photo"
                    )

                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)

                    // Editable itemized breakdown
                    Text(
                        "Detected items (${editableItems.size}) — adjust grams or uncheck",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    editableItems.forEachIndexed { idx, item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(
                                    if (item.included) MaterialTheme.colorScheme.onSurface.copy(alpha = 0.04f)
                                    else Color.Transparent
                                )
                                .padding(horizontal = 4.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Checkbox(
                                checked = item.included,
                                onCheckedChange = { checked ->
                                    editableItems[idx] = item.copy(included = checked)
                                    val newSum = editableItems
                                        .filter { it.included }
                                        .sumOf { it.currentGrams() }
                                    exactPlateGramsText = if (newSum > 0.0) FoodPortions.formatPortionNumber(newSum) else ""
                                }
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    item.name,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    color = if (item.included) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    "${item.scaledCalories().roundToInt()} kcal · P ${item.scaledProtein()}g · C ${item.scaledCarbs()}g · F ${item.scaledFat()}g",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                if (item.portionDescription.isNotBlank()) {
                                    Text(item.portionDescription, fontSize = 10.sp, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                            Spacer(Modifier.width(6.dp))
                            OutlinedTextField(
                                value = item.gramsText,
                                onValueChange = { txt ->
                                    val cleaned = FoodPortions.sanitizeDecimalInput(txt, maxIntegerDigits = 4, maxFractionDigits = 1)
                                    editableItems[idx] = item.copy(gramsText = cleaned)
                                    selectedFraction = null
                                    val newSum = editableItems
                                        .filter { it.included }
                                        .sumOf { it.currentGrams() }
                                    exactPlateGramsText = if (newSum > 0.0) FoodPortions.formatPortionNumber(newSum) else ""
                                },
                                label = { Text("g", fontSize = 10.sp) },
                                isError = item.included && item.gramsText.isNotBlank() && FoodPortions.parsePositiveDecimal(item.gramsText, 3000.0) == null,
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.width(76.dp)
                            )
                        }
                    }

                    if (est.healthNotes.isNotBlank()) {
                        Row(verticalAlignment = Alignment.Top) {
                            Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = AuroraPrimary, modifier = Modifier.size(14.dp).padding(top = 2.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(est.healthNotes, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    Text(
                        "Photo estimates are approximate. Edit gram weights for best accuracy.",
                        fontSize = 10.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.8f)
                    )
                }
            }
        },
        confirmButton = {
            if (est != null && !est.detectedNonFood && activeItems.isNotEmpty()) {
                AuroraPrimaryButton(
                    text = "Log to $meal ($totalCal kcal)",
                    onClick = {
                        val today = DateUtils.todayStr()
                        val now = DateUtils.nowIso()
                        val entries = activeItems.map { item ->
                            FoodLogEntry(
                                id = UUID.randomUUID().toString().take(12),
                                date = today,
                                meal = meal,
                                foodId = "photo_${UUID.randomUUID().toString().take(8)}",
                                foodName = item.name,
                                quantity = (item.currentGrams() * 10.0).roundToInt() / 10.0,
                                unit = "g",
                                calories = item.scaledCalories(),
                                protein = item.scaledProtein(),
                                carbs = item.scaledCarbs(),
                                fat = item.scaledFat(),
                                timestamp = now
                            )
                        }
                        onLogEntries(entries)
                    },
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                    testTag = "photo_log_confirm_button"
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        }
    )
}
