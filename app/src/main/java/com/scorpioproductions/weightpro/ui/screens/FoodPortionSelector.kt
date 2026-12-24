package com.scorpioproductions.weightpro.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.domain.FoodPortions
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import kotlin.math.abs

/**
 * Reusable portion selector prompted whenever logging a meal (database search,
 * barcode scan, or AI food photo): asks "How much did you eat?" with Quarter /
 * Half / 3/4 / Full / 1.5x / 2x quick chips plus an exact grams/ml input field.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EatenPortionSelector(
    prompt: String = "How much did you eat?",
    unitLabel: String = "g",
    selectedFraction: Double?,
    onSelectFraction: (Double) -> Unit,
    exactGramsText: String,
    onExactGramsChange: (String) -> Unit,
    exactGramsError: Boolean = false,
    helperText: String? = null,
    modifier: Modifier = Modifier,
    tagPrefix: String = "portion"
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = prompt,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface
        )
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            FoodPortions.EATEN_PORTION_FRACTIONS.forEach { frac ->
                val isSelected = selectedFraction != null && abs(selectedFraction - frac.factor) < 0.001
                val chipTag = "${tagPrefix}_frac_${frac.label.lowercase().replace("/", "_").replace(".", "_")}"
                FilterChip(
                    selected = isSelected,
                    onClick = { onSelectFraction(frac.factor) },
                    label = {
                        Text(
                            text = if (frac.factor in listOf(0.25, 0.5, 1.0)) "${frac.label} (${frac.shortLabel})" else frac.shortLabel,
                            fontSize = 12.sp,
                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium
                        )
                    },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = AuroraPrimary,
                        selectedLabelColor = Color.White
                    ),
                    modifier = Modifier.testTag(chipTag)
                )
            }
        }
        Spacer(Modifier.height(2.dp))
        OutlinedTextField(
            value = exactGramsText,
            onValueChange = { raw ->
                onExactGramsChange(FoodPortions.sanitizeDecimalInput(raw))
            },
            label = { Text("Or enter exact amount ($unitLabel)") },
            placeholder = { Text("e.g. 125") },
            suffix = { Text(unitLabel, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) },
            isError = exactGramsError,
            supportingText = if (exactGramsError) {
                { Text("Enter a valid amount greater than 0 $unitLabel (max 5000).") }
            } else if (!helperText.isNullOrBlank()) {
                { Text(helperText, fontSize = 11.sp) }
            } else null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            singleLine = true,
            modifier = Modifier
                .fillMaxWidth()
                .testTag("${tagPrefix}_exact_grams_input")
        )
    }
}
