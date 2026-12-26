package com.scorpioproductions.weightpro.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.data.BarcodeProduct
import com.scorpioproductions.weightpro.data.FoodItem
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.FoodPortions
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.components.EmptyStateCard
import com.scorpioproductions.weightpro.ui.components.MacroDistributionBar
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlin.math.max
import kotlin.math.roundToInt

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FoodLogScreen(
    state: AppUiState,
    vm: MainViewModel,
    autoLaunchPhoto: Boolean = false,
    onOpenSettings: (() -> Unit)? = null
) {
    val today = DateUtils.todayStr()
    val meals = listOf("Breakfast", "Lunch", "Dinner", "Snacks")
    var selectedMeal by remember { mutableStateOf(DateUtils.mealByTime()) }
    var search by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf("All") }
    var foodToLog by remember { mutableStateOf<FoodItem?>(null) }
    var showCustomDialog by remember { mutableStateOf(false) }
    var showBarcodeDialog by remember { mutableStateOf(false) }
    var showPhotoDialog by remember { mutableStateOf(false) }
    var launchedAutoPhoto by remember { mutableStateOf(false) }

    val photoPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri: Uri? ->
        if (uri != null) {
            showPhotoDialog = true
            vm.analyzeFoodPhoto(uri)
        }
    }

    LaunchedEffect(autoLaunchPhoto, state.pendingAutoLaunchPhoto) {
        if (state.pendingAutoLaunchPhoto) {
            vm.consumePhotoScanRequest()
            photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        } else if (autoLaunchPhoto && !launchedAutoPhoto) {
            launchedAutoPhoto = true
            photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        }
    }

    val todaysLogs = remember(state.data.foodLogs, today) {
        state.data.foodLogs.filter { it.date == today }
    }
    val mealLogs = remember(todaysLogs, selectedMeal) {
        todaysLogs.filter { it.meal == selectedMeal }
    }
    val totalCal = remember(todaysLogs) { todaysLogs.sumOf { it.calories }.roundToInt() }
    val calGoal = state.data.dailyGoals?.calorieGoal ?: 2000
    val remaining = max(0, calGoal - totalCal)
    val over = max(0, totalCal - calGoal)
    val totalP = remember(todaysLogs) { todaysLogs.sumOf { it.protein } }
    val totalC = remember(todaysLogs) { todaysLogs.sumOf { it.carbs } }
    val totalF = remember(todaysLogs) { todaysLogs.sumOf { it.fat } }

    val favoriteSet = remember(state.data.favoriteFoods) { state.data.favoriteFoods.toSet() }
    val allFoods = remember(state.foodDatabase, state.data.customFoods) {
        state.data.customFoods.map { it.toFoodItem() } + state.foodDatabase
    }
    val categories = remember(allFoods) {
        listOf("All", "Favorites") + allFoods.map { it.category }.distinct()
    }
    val matchingFoods = remember(allFoods, search, selectedCategory, favoriteSet) {
        val q = search.trim().lowercase()
        allFoods.filter { item ->
            val catOk = when (selectedCategory) {
                "All" -> true
                "Favorites" -> item.id in favoriteSet
                else -> item.category == selectedCategory
            }
            val searchOk = q.isEmpty() || item.name.lowercase().contains(q) || item.category.lowercase().contains(q)
            catOk && searchOk
        }
    }
    val filteredFoods = remember(matchingFoods) { matchingFoods.take(60) }
    val mutedColor = MaterialTheme.colorScheme.onSurfaceVariant

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar(
            title = "Food Log",
            trailing = {
                IconButton(onClick = { showBarcodeDialog = true }, modifier = Modifier.testTag("food_barcode_button")) {
                    Icon(Icons.Filled.QrCodeScanner, contentDescription = "Barcode Lookup", tint = MaterialTheme.colorScheme.primary)
                }
                IconButton(
                    onClick = { photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    modifier = Modifier.testTag("food_photo_button")
                ) {
                    Icon(Icons.Filled.CameraAlt, contentDescription = "Analyze Food Photo", tint = MaterialTheme.colorScheme.primary)
                }
                IconButton(onClick = { showCustomDialog = true }, modifier = Modifier.testTag("food_custom_button")) {
                    Icon(Icons.Filled.Add, contentDescription = "Add Custom Food", tint = MaterialTheme.colorScheme.primary)
                }
            }
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                EdgeCard(padding = 16.dp) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column {
                            Text("%,d / %,d kcal".format(totalCal, calGoal), style = MaterialTheme.typography.titleMedium)
                            Text(
                                if (over > 0) "%,d kcal over daily goal".format(over) else "%,d kcal remaining today".format(remaining),
                                style = MaterialTheme.typography.labelMedium,
                                color = if (over > 0) StatusWarning else mutedColor
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            MacroBadge("P", "${totalP.roundToInt()}g", MaterialTheme.colorScheme.primary)
                            MacroBadge("C", "${totalC.roundToInt()}g", RingWater)
                            MacroBadge("F", "${totalF.roundToInt()}g", RingWeight)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.09f))
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth((totalCal.toFloat() / calGoal.coerceAtLeast(1)).coerceIn(0f, 1f))
                                .height(6.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(if (over > 0) StatusWarning else AuroraPrimary)
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    MacroDistributionBar(
                        proteinG = totalP,
                        carbsG = totalC,
                        fatG = totalF,
                        proteinColor = MaterialTheme.colorScheme.primary,
                        carbsColor = RingWater,
                        fatColor = RingWeight
                    )
                }
            }

            item {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    meals.forEach { m ->
                        val active = selectedMeal == m
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (active) AuroraPrimary else MaterialTheme.colorScheme.surface)
                                .border(1.dp, if (active) Color.Transparent else MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp))
                                .clickable { selectedMeal = m },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                m, fontSize = 12.sp,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                color = if (active) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(horizontal = 4.dp)
                            )
                        }
                    }
                }
            }

            if (mealLogs.isNotEmpty()) {
                item {
                    EdgeCard(padding = 12.dp) {
                        Text("$selectedMeal logged (${mealLogs.sumOf { it.calories }.roundToInt()} kcal)", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(6.dp))
                        mealLogs.forEachIndexed { idx, log ->
                            if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(log.foodName, style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        "${FoodPortions.formatPortionNumber(log.quantity)} ${log.unit} · P ${log.protein}g · C ${log.carbs}g · F ${log.fat}g",
                                        style = MaterialTheme.typography.labelMedium, color = mutedColor
                                    )
                                }
                                Text("${log.calories.roundToInt()} kcal", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                IconButton(onClick = { vm.removeFoodLog(log.id) }) {
                                    Icon(Icons.Filled.Delete, contentDescription = "Delete entry", tint = StatusError, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }
                }
            }

            item {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search ${allFoods.size} Indian & everyday foods...") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    trailingIcon = {
                        if (search.isNotEmpty()) {
                            IconButton(onClick = { search = "" }) {
                                Icon(Icons.Filled.Close, contentDescription = "Clear search")
                            }
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().testTag("food_search_input")
                )
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    categories.forEach { cat ->
                        FilterChip(
                            selected = selectedCategory == cat,
                            onClick = { selectedCategory = cat },
                            label = { Text(cat, fontSize = 12.sp) }
                        )
                    }
                }
            }

            if (filteredFoods.isEmpty()) {
                item {
                    EdgeCard {
                        EmptyStateCard(
                            icon = Icons.Filled.Restaurant,
                            title = if (selectedCategory == "Favorites") "No favorites yet" else "No matching foods",
                            subtitle = if (selectedCategory == "Favorites") "Tap the star on any food to pin it here."
                            else "Try another name, scan a barcode, or add a custom food."
                        )
                    }
                }
            }

            items(filteredFoods, key = { it.id }) { food ->
                val isFav = food.id in favoriteSet
                EdgeCard(onClick = { foodToLog = food }, padding = 12.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(food.name, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(
                                "${food.caloriesPer100g.roundToInt()} kcal / 100${if (food.isPer100ml) "ml" else "g"} · P ${food.proteinPer100g}g · C ${food.carbsPer100g}g · F ${food.fatPer100g}g",
                                style = MaterialTheme.typography.labelMedium, color = mutedColor
                            )
                            if (food.healthWarnings.isNotEmpty()) {
                                Text(food.healthWarnings.first(), fontSize = 11.sp, color = StatusWarning)
                            }
                        }
                        IconButton(onClick = { vm.toggleFavoriteFood(food.id) }) {
                            Icon(
                                if (isFav) Icons.Filled.Star else Icons.Outlined.StarBorder,
                                contentDescription = "Toggle Favorite",
                                tint = if (isFav) RingWeight else mutedColor,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }
            if (matchingFoods.size > filteredFoods.size) {
                item {
                    Text(
                        "Showing 60 of ${matchingFoods.size} foods — refine search to see more.",
                        fontSize = 11.sp,
                        color = mutedColor,
                        modifier = Modifier.padding(vertical = 4.dp)
                    )
                }
            }
            item { Spacer(Modifier.height(116.dp)) }
        }
    }

    foodToLog?.let { item ->
        AddFoodPortionDialog(
            food = item,
            meal = selectedMeal,
            onDismiss = { foodToLog = null },
            onConfirm = { qty, unit, pieceOverride ->
                vm.logFoodItem(item, selectedMeal, qty, unit, pieceOverride)
                foodToLog = null
            }
        )
    }

    if (showCustomDialog) {
        CustomFoodDialog(
            onDismiss = { showCustomDialog = false },
            onSave = { name, cal, p, c, f ->
                vm.addCustomFood(name, "Custom", cal, p, c, f)
                showCustomDialog = false
            }
        )
    }

    if (showBarcodeDialog) {
        BarcodeDialog(
            state = state,
            onLookup = { vm.lookupBarcode(it) },
            onClearState = { vm.clearBarcodeState() },
            onScanWrapperPhoto = {
                vm.clearBarcodeState()
                showBarcodeDialog = false
                photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            },
            onDismiss = { vm.clearBarcodeState(); showBarcodeDialog = false },
            onAddProduct = { prod, qty, unit ->
                val item = FoodItem(
                    id = "bc_${prod.barcode}",
                    name = if (prod.brand.isNotBlank()) "${prod.name} (${prod.brand})" else prod.name,
                    category = "Packaged",
                    caloriesPer100g = prod.caloriesPer100g,
                    proteinPer100g = prod.proteinPer100g,
                    carbsPer100g = prod.carbsPer100g,
                    fatPer100g = prod.fatPer100g
                )
                vm.logFoodItem(item, selectedMeal, qty, unit)
                vm.clearBarcodeState()
                showBarcodeDialog = false
            }
        )
    }

    if (showPhotoDialog) {
        FoodPhotoDialog(
            state = state,
            meal = selectedMeal,
            onDismiss = { vm.clearPhotoState(); showPhotoDialog = false },
            onReanalyze = { hint -> vm.reanalyzeCurrentPhoto(hint) },
            onLogEntries = { entries ->
                vm.logMultipleFoodItems(entries)
                vm.clearPhotoState()
                showPhotoDialog = false
            },
            onOpenSettings = onOpenSettings?.let { open ->
                {
                    vm.clearPhotoState()
                    showPhotoDialog = false
                    open()
                }
            }
        )
    }
}

@Composable
private fun MacroBadge(label: String, value: String, color: Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = color)
        Text(label, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AddFoodPortionDialog(
    food: FoodItem,
    meal: String,
    onDismiss: () -> Unit,
    onConfirm: (Double, String, Double?) -> Unit
) {
    val defaultPiece = remember(food) { FoodPortions.pieceGrams(food) }
    val initialUnit = remember(food) { if (food.isPer100ml) "ml" else if (defaultPiece != null) "pieces" else "g" }
    val initialBaseQty = remember(initialUnit) { if (initialUnit == "g" || initialUnit == "ml") 100.0 else 1.0 }
    val defaultPieceStr = remember(defaultPiece) { FoodPortions.formatPortionNumber(defaultPiece ?: 100.0) }

    var unit by remember(food) { mutableStateOf(initialUnit) }
    var baseServingQty by remember(food) { mutableStateOf(initialBaseQty) }
    var qtyText by remember(food) { mutableStateOf(FoodPortions.formatPortionNumber(initialBaseQty)) }
    var pieceWeightText by remember(food) { mutableStateOf(defaultPieceStr) }
    var selectedFraction by remember(food) { mutableStateOf<Double?>(1.0) }
    var usingExactGrams by remember(food) { mutableStateOf(false) }

    val exactUnitLabel = if (food.isPer100ml && unit == "ml") "ml" else "g"
    val initialExactGrams = remember(food) {
        val g = FoodPortions.gramsFor(food, initialBaseQty, initialUnit, defaultPiece)
        FoodPortions.formatPortionNumber(g)
    }
    var exactGramsText by remember(food) { mutableStateOf(initialExactGrams) }

    val pieceOverride = FoodPortions.parsePositiveDecimal(pieceWeightText, 2000.0)
    val parsedQty = FoodPortions.parsePositiveDecimal(qtyText, 5000.0) ?: 0.0
    val parsedExact = FoodPortions.parsePositiveDecimal(exactGramsText, 5000.0)

    val effectiveQty = if (usingExactGrams) (parsedExact ?: 0.0) else parsedQty
    val effectiveUnit = if (usingExactGrams) exactUnitLabel else unit
    val effectivePieceOverride = if (usingExactGrams) null else pieceOverride
    val nut = FoodPortions.calculateNutrition(food, effectiveQty, effectiveUnit, effectivePieceOverride)
    val exactError = usingExactGrams && exactGramsText.isNotBlank() && parsedExact == null
    val canConfirm = if (usingExactGrams) parsedExact != null else parsedQty > 0.0

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add to $meal: ${food.name}", maxLines = 2, overflow = TextOverflow.Ellipsis) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 460.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("g", "ml", "pieces", "cups", "tbsp").forEach { u ->
                        FilterChip(
                            selected = !usingExactGrams && unit == u,
                            onClick = {
                                unit = u
                                val newBase = if (u == "g" || u == "ml") 100.0 else 1.0
                                baseServingQty = newBase
                                selectedFraction = 1.0
                                usingExactGrams = false
                                qtyText = FoodPortions.formatPortionNumber(newBase)
                                val g = FoodPortions.gramsFor(food, newBase, u, pieceOverride)
                                exactGramsText = FoodPortions.formatPortionNumber(g)
                            },
                            label = { Text(u) }
                        )
                    }
                }
                OutlinedTextField(
                    value = qtyText,
                    onValueChange = { raw ->
                        val cleaned = FoodPortions.sanitizeDecimalInput(raw)
                        qtyText = cleaned
                        usingExactGrams = false
                        selectedFraction = 1.0
                        val q = FoodPortions.parsePositiveDecimal(cleaned, 5000.0)
                        if (q != null) {
                            baseServingQty = q
                            val g = FoodPortions.gramsFor(food, q, unit, pieceOverride)
                            exactGramsText = FoodPortions.formatPortionNumber(g)
                        } else {
                            exactGramsText = ""
                        }
                    },
                    label = { Text("Serving size ($unit)") },
                    isError = !usingExactGrams && qtyText.isNotBlank() && parsedQty <= 0.0,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("food_qty_input")
                )
                if (unit == "pieces") {
                    OutlinedTextField(
                        value = pieceWeightText,
                        onValueChange = { raw ->
                            val cleaned = FoodPortions.sanitizeDecimalInput(raw)
                            pieceWeightText = cleaned
                            val newPw = FoodPortions.parsePositiveDecimal(cleaned, 2000.0)
                            if (!usingExactGrams && newPw != null && parsedQty > 0.0) {
                                exactGramsText = FoodPortions.formatPortionNumber(
                                    FoodPortions.gramsFor(food, parsedQty, unit, newPw)
                                )
                            }
                        },
                        label = { Text("Grams per piece (editable)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline)

                val servingHint = if (!usingExactGrams && baseServingQty > 0.0) {
                    val baseGrams = FoodPortions.gramsFor(food, baseServingQty, unit, pieceOverride)
                    "Full serving = ${FoodPortions.formatPortionNumber(baseServingQty)} $unit (${FoodPortions.formatPortionNumber(baseGrams)} $exactUnitLabel)"
                } else {
                    "Calculating directly from exact $exactUnitLabel entered"
                }

                EatenPortionSelector(
                    prompt = "How much did you eat?",
                    unitLabel = exactUnitLabel,
                    selectedFraction = if (usingExactGrams) null else selectedFraction,
                    onSelectFraction = { factor ->
                        selectedFraction = factor
                        usingExactGrams = false
                        val nextQty = (baseServingQty * factor * 100.0).roundToInt() / 100.0
                        qtyText = FoodPortions.formatPortionNumber(nextQty)
                        val grams = FoodPortions.gramsFor(food, nextQty, unit, pieceOverride)
                        exactGramsText = FoodPortions.formatPortionNumber(grams)
                    },
                    exactGramsText = exactGramsText,
                    onExactGramsChange = { cleaned ->
                        exactGramsText = cleaned
                        usingExactGrams = true
                        selectedFraction = null
                    },
                    exactGramsError = exactError,
                    helperText = servingHint,
                    tagPrefix = "add_food"
                )

                Box(
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)).padding(12.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            "${nut.calories.roundToInt()} kcal  (${FoodPortions.formatPortionNumber(nut.grams)} g)",
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.testTag("add_food_calc_summary")
                        )
                        MacroDistributionBar(
                            proteinG = nut.protein,
                            carbsG = nut.carbs,
                            fatG = nut.fat,
                            proteinColor = MaterialTheme.colorScheme.primary,
                            carbsColor = RingWater,
                            fatColor = RingWeight
                        )
                        Text("Protein ${nut.protein}g · Carbs ${nut.carbs}g · Fat ${nut.fat}g", style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { onConfirm(effectiveQty, effectiveUnit, effectivePieceOverride) },
                enabled = canConfirm,
                modifier = Modifier.testTag("add_food_confirm_button")
            ) { Text("Add (${nut.calories.roundToInt()} kcal)") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}

@Composable
private fun CustomFoodDialog(onDismiss: () -> Unit, onSave: (String, Double, Double, Double, Double) -> Unit) {
    var name by remember { mutableStateOf("") }
    var cal by remember { mutableStateOf("") }
    var p by remember { mutableStateOf("") }
    var c by remember { mutableStateOf("") }
    var f by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Custom Food (per 100g)") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it; err = null }, label = { Text("Food Name") }, singleLine = true)
                OutlinedTextField(value = cal, onValueChange = { cal = it; err = null }, label = { Text("Calories (kcal)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true)
                OutlinedTextField(value = p, onValueChange = { p = it }, label = { Text("Protein (g)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true)
                OutlinedTextField(value = c, onValueChange = { c = it }, label = { Text("Carbs (g)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true)
                OutlinedTextField(value = f, onValueChange = { f = it }, label = { Text("Fat (g)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true)
                err?.let { Text(it, color = StatusError, fontSize = 12.sp) }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                val kcal = cal.toDoubleOrNull()
                val pv = p.toDoubleOrNull() ?: 0.0
                val cv = c.toDoubleOrNull() ?: 0.0
                val fv = f.toDoubleOrNull() ?: 0.0
                when {
                    name.isBlank() -> err = "Enter a food name."
                    kcal == null || kcal < 0.0 || kcal > 1200.0 -> err = "Enter valid calories (0–1200 per 100g)."
                    pv < 0 || cv < 0 || fv < 0 -> err = "Macros cannot be negative."
                    else -> onSave(name.trim(), kcal, pv, cv, fv)
                }
            }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}

@Composable
private fun BarcodeDialog(
    state: AppUiState,
    onLookup: (String) -> Unit,
    onClearState: () -> Unit,
    onScanWrapperPhoto: () -> Unit,
    onDismiss: () -> Unit,
    onAddProduct: (BarcodeProduct, Double, String) -> Unit
) {
    var code by remember { mutableStateOf("") }
    val prod = state.barcodeResult
    val parsedServing = remember(prod) { FoodPortions.parseServingGrams(prod?.servingQuantity) }
    val baseServing = (parsedServing?.first ?: 100).toDouble()
    val servingUnit = parsedServing?.second ?: "g"
    var servingText by remember(prod) { mutableStateOf(FoodPortions.formatPortionNumber(baseServing)) }
    var selectedFraction by remember(prod) { mutableStateOf<Double?>(1.0) }
    val cleanedCode = remember(code) { code.replace(Regex("[\\s-]"), "") }
    val canSearch = cleanedCode.isNotBlank() && !state.barcodeLoading

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Barcode Lookup (Open Food Facts)") },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 460.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = code,
                    onValueChange = {
                        code = it
                        if (state.barcodeError != null || state.barcodeResult != null) {
                            onClearState()
                        }
                    },
                    label = { Text("6–14 digit barcode") },
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Number,
                        imeAction = ImeAction.Search
                    ),
                    keyboardActions = KeyboardActions(
                        onSearch = { if (canSearch) onLookup(cleanedCode) }
                    ),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("barcode_input")
                )
                OutlinedButton(
                    onClick = { onLookup(cleanedCode) },
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("barcode_search_button"),
                    enabled = canSearch
                ) {
                    if (state.barcodeLoading) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                    else Text("Search Open Food Facts")
                }
                OutlinedButton(
                    onClick = onScanWrapperPhoto,
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("barcode_scan_photo_button"),
                    enabled = !state.barcodeLoading
                ) {
                    Icon(
                        Icons.Filled.CameraAlt,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("Scan wrapper with AI")
                }
                state.barcodeError?.let { Text(it, color = StatusError, style = MaterialTheme.typography.bodyMedium) }
                if (prod != null) {
                    val parsedQty = FoodPortions.parsePositiveDecimal(servingText, 5000.0)
                    val qty = parsedQty ?: 0.0
                    val factor = qty / 100.0
                    val scaledKcal = (prod.caloriesPer100g * factor).roundToInt()
                    val scaledP = ((prod.proteinPer100g * factor) * 10.0).roundToInt() / 10.0
                    val scaledC = ((prod.carbsPer100g * factor) * 10.0).roundToInt() / 10.0
                    val scaledF = ((prod.fatPer100g * factor) * 10.0).roundToInt() / 10.0
                    EdgeCard(
                        padding = 12.dp,
                        modifier = Modifier.testTag("barcode_result_card")
                    ) {
                        Text(prod.name, fontWeight = FontWeight.SemiBold)
                        if (prod.brand.isNotBlank()) Text(prod.brand, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                        Text("${prod.caloriesPer100g.roundToInt()} kcal / 100g · P ${prod.proteinPer100g}g · C ${prod.carbsPer100g}g · F ${prod.fatPer100g}g", fontSize = 12.sp)
                        if (prod.servingQuantity.isNotBlank()) Text("Packet label: ${prod.servingQuantity}", color = RingSleep, fontSize = 11.sp)
                        Spacer(Modifier.height(8.dp))
                        EatenPortionSelector(
                            prompt = "How much did you eat?",
                            unitLabel = servingUnit,
                            selectedFraction = selectedFraction,
                            onSelectFraction = { f ->
                                selectedFraction = f
                                val scaled = (baseServing * f * 10.0).roundToInt() / 10.0
                                servingText = FoodPortions.formatPortionNumber(scaled)
                            },
                            exactGramsText = servingText,
                            onExactGramsChange = { cleaned ->
                                servingText = cleaned
                                selectedFraction = null
                            },
                            exactGramsError = servingText.isNotBlank() && parsedQty == null,
                            helperText = "Full serving = ${FoodPortions.formatPortionNumber(baseServing)} $servingUnit",
                            tagPrefix = "barcode"
                        )
                        if (qty > 0.0) {
                            Spacer(Modifier.height(6.dp))
                            Text("P ${scaledP}g · C ${scaledC}g · F ${scaledF}g", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Spacer(Modifier.height(8.dp))
                        AuroraPrimaryButton(
                            "Log $scaledKcal kcal",
                            enabled = parsedQty != null,
                            onClick = { onAddProduct(prod, qty, servingUnit) }
                        )
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}
