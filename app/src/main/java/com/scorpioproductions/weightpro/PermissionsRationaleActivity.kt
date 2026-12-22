package com.scorpioproductions.weightpro

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.theme.WeightProTheme
import kotlinx.serialization.json.Json

/**
 * Required by Android Health Connect to explain how Weight Pro reads, writes,
 * and protects user health data. Shown from the Health Connect permissions screen.
 */
class PermissionsRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val isDark = runCatching {
            val file = java.io.File(filesDir, "weight_pro_data.json")
            if (!file.exists()) return@runCatching false
            val parser = Json { ignoreUnknownKeys = true; isLenient = true }
            val snapshot = parser.decodeFromString<AppDataSnapshot>(file.readText(Charsets.UTF_8))
            snapshot.theme.equals("dark", ignoreCase = true)
        }.getOrDefault(false)
        setContent {
            WeightProTheme(darkTheme = isDark) {
                PrivacyRationaleScreen(onClose = { finish() })
            }
        }
    }
}

@Composable
private fun PrivacyRationaleScreen(onClose: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .navigationBarsPadding()
    ) {
        EdgeTopBar(title = "Privacy & Health Info", onBack = onClose)
        Box(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(
                modifier = Modifier
                    .widthIn(max = 680.dp)
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                EdgeCard {
                    Text("How Weight Pro uses your data", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "Weight Pro stores your profile, food logs, workouts, progress photos, and vitals locally on your device. When you connect Health Connect, data syncs strictly between your phone's Health Connect vault and Weight Pro — never uploaded to our servers, sold, or used for advertising or analytics.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                EdgeCard {
                    Text("Health Connect data we read", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "• Steps & Active Calories Burned: to show your real daily activity and net energy balance.\n" +
                            "• Exercise Sessions: to avoid duplicate logs and keep cardio/gym totals accurate.\n" +
                            "• Weight, Sleep, Heart Rate, Blood Pressure & SpO2: to display trends and readiness scores.\n" +
                            "• Hydration: to keep daily water totals aligned across apps.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        lineHeight = 20.sp
                    )
                }
                EdgeCard {
                    Text("Health Connect data we write", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "• Strength & Cardio Workouts plus Active Calories Burned (using deterministic record IDs to prevent duplicates).\n" +
                            "• Weight, Hydration, Steps & Sleep logs that you enter in Weight Pro.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        lineHeight = 20.sp
                    )
                }
                EdgeCard {
                    Text("AI Coach, meal scans & barcode lookups", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "AI Coach and food-photo calorie scans use built-in Gemini (Firebase AI Logic protected by App Check) with no API key required. Optional backup keys (Gemini, Groq, OpenRouter, or GLM) send requests directly over HTTPS only if you choose to add them. Barcode scans query Open Food Facts over HTTPS. Optional backup keys stay strictly on this device and are excluded from backups.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                EdgeCard {
                    Text("Wellness & medical disclaimer", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Weight Pro is designed for general fitness and nutrition tracking only. It is not a medical device and does not diagnose, treat, cure, or prevent any medical condition. Calorie, macro, and AI estimates are approximate — always consult a qualified healthcare professional before making health or dietary changes.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                EdgeCard {
                    Text("Your control & data deletion", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Delete your local account and all stored logs, photos, and API keys anytime via Settings → Clear All Data. You can also revoke Health Connect permissions anytime from Android Settings → Security & Privacy → Health Connect.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                AuroraPrimaryButton(text = "Done", onClick = onClose)
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}
