package com.scorpioproductions.weightpro.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.HealthAndSafety
import androidx.compose.material.icons.filled.Info
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.domain.DateUtils
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.components.PlanRow
import com.scorpioproductions.weightpro.ui.components.SimpleBarChart
import com.scorpioproductions.weightpro.ui.components.SimpleLineChart
import com.scorpioproductions.weightpro.ui.components.WeeklyBurnFrequencyLineChart
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.AuroraViolet
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.RingWater
import com.scorpioproductions.weightpro.ui.theme.RingWeight
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import kotlin.math.roundToInt

@Composable
fun AnalyticsScreen(
    state: AppUiState,
    onNavigate: (String) -> Unit
) {
    val days7 = DateUtils.lastNDays(7)
    val calBars = days7.map { d ->
        d.takeLast(2) to state.data.foodLogs.filter { it.date == d }.sumOf { it.calories }
    }
    val waterBars = days7.map { d ->
        d.takeLast(2) to state.data.hydrationLogs.filter { it.date == d }.sumOf { it.amountMl }.toDouble()
    }
    val weightVals = state.data.weightLogs.sortedBy { it.date }.takeLast(14).map { it.weight }

    val proteinBars = days7.map { d ->
        d.takeLast(2) to state.data.foodLogs.filter { it.date == d }.sumOf { it.protein }
    }
    val burnBars = days7.map { d ->
        d.takeLast(2) to state.data.workoutLogs.filter { it.date == d }.sumOf { it.caloriesBurned }.toDouble()
    }
    val volumeBars = days7.map { d ->
        val vol = state.gym.sets.filter { it.date == d && it.setType != "warmup" }
            .sumOf { (if (it.bodyweight) state.bodyWeightKg else it.weight) * it.reps }
        d.takeLast(2) to vol
    }
    val burnByDate = days7.associateWith { d ->
        val loggedBurn = state.data.workoutLogs.filter { it.date == d }.sumOf { it.caloriesBurned }
        if (loggedBurn > 0) loggedBurn
        else state.gym.sets.filter { it.date == d }.sumOf { it.calories }
    }
    val workoutCountByDate = days7.associateWith { d ->
        val loggedCount = state.data.workoutLogs.count { it.date == d }
        if (loggedCount > 0) loggedCount
        else if (state.gym.sets.any { it.date == d }) 1 else 0
    }
    val weeklyBurnFrequency = HealthCalculations.calculateWeeklyBurnFrequency(
        dates = days7,
        workoutCaloriesByDate = burnByDate,
        workoutCountByDate = workoutCountByDate,
        today = DateUtils.todayStr()
    )
    val avgCal = calBars.map { it.second }.filter { it > 0 }.average().takeIf { !it.isNaN() }?.roundToInt() ?: 0
    val avgProtein = proteinBars.map { it.second }.filter { it > 0 }.average().takeIf { !it.isNaN() }?.roundToInt() ?: 0
    val avgWater = waterBars.map { it.second }.filter { it > 0 }.average().takeIf { !it.isNaN() }?.roundToInt() ?: 0
    val totalBurn7 = weeklyBurnFrequency.sumOf { it.caloriesBurned }
    val totalVol7 = volumeBars.sumOf { it.second }.roundToInt()

    val today = DateUtils.todayStr()
    val eatenToday = state.data.foodLogs.filter { it.date == today }.sumOf { it.calories }.roundToInt()
    val gymBurnToday = state.data.workoutLogs.filter { it.date == today && it.type == "Strength Training" }.sumOf { it.caloriesBurned }
    val cardioBurnToday = state.data.workoutLogs.filter { it.date == today && it.type != "Strength Training" }.sumOf { it.caloriesBurned }
    val stepBurnToday = HealthCalculations.stepsToCalories(state.data.todaySteps, state.bodyWeightKg)
    val balance = HealthCalculations.calculateDailyEnergyBalance(
        eatenToday, state.data.dailyGoals?.calorieGoal ?: 2000, gymBurnToday, cardioBurnToday, stepBurnToday
    )

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Stats & Insights")
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            EdgeCard {
                Text("Today's Energy Balance", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column {
                        Text("Eaten", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("%,d kcal".format(balance.eatenKcal), fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Active Burn", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("%,d kcal".format(balance.totalActiveBurnKcal), fontWeight = FontWeight.SemiBold, color = RingSleep)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("Net", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("%,d kcal".format(balance.netKcal), fontWeight = FontWeight.SemiBold, color = RingWeight)
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    "Gym: ${balance.gymBurnKcal} · Cardio: ${balance.cardioBurnKcal} · Steps: ${balance.stepBurnKcal} kcal",
                    fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            EdgeCard {
                Text("Weekly Burn & Workout Frequency", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(10.dp))
                WeeklyBurnFrequencyLineChart(
                    points = weeklyBurnFrequency,
                    burnColor = Color(0xFFFF8A4C),
                    frequencyColor = AuroraPrimary
                )
            }
            EdgeCard {
                Text("7-Day Calories Burned (total %,d kcal)".format(totalBurn7), style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                SimpleBarChart(values = burnBars, barColor = Color(0xFFFF8A4C))
            }
            EdgeCard {
                Text("7-Day Gym Volume (total %,d kg)".format(totalVol7), style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                SimpleBarChart(values = volumeBars, barColor = AuroraSoftViolet)
            }
            EdgeCard {
                Text("7-Day Calories Eaten (avg %,d kcal)".format(avgCal), style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                SimpleBarChart(values = calBars, barColor = AuroraPrimary)
            }
            EdgeCard {
                Text("7-Day Protein (avg ${avgProtein}g)", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                SimpleBarChart(values = proteinBars, barColor = RingSleep)
            }
            EdgeCard {
                Text("7-Day Water (avg %,d ml)".format(avgWater), style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                SimpleBarChart(values = waterBars, barColor = RingWater)
            }
            EdgeCard {
                Text("Weight Trend (last 14 entries)", style = MaterialTheme.typography.titleSmall)
                SimpleLineChart(values = weightVals, lineColor = RingWeight)
            }
            EdgeCard(padding = 0.dp) {
                PlanRow(Icons.Filled.Info, listOf(AuroraViolet, AuroraSoftViolet), "BMI & BMR Calculator", "Ideal range, TDEE & projections", "Open", { onNavigate("bmi") })
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(Icons.Filled.EmojiEvents, listOf(Color(0xFFEAB308), RingWeight), "Achievements & Streaks", "${state.data.achievements.count { it.earnedAt != null }} unlocked", "Open", { onNavigate("achievements") })
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    Icons.Filled.HealthAndSafety,
                    listOf(Color(0xFF10B981), RingSleep),
                    "Health Connect",
                    if (state.hcConnected) "Connected · ${state.hcGrantedPermissions.size} permissions" else "Tap to connect steps, workouts & sleep",
                    if (state.hcConnected) "Sync" else "Connect",
                    { onNavigate("health_connect") }
                )
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}

@Composable
fun BMIScreen(state: AppUiState, onBack: () -> Unit) {
    val bs = state.data.bodyStats
    val w = bs?.currentWeight ?: 70.0
    val h = bs?.height ?: 170.0
    val age = state.data.user?.age ?: 26
    val gender = state.data.user?.gender ?: "Male"
    val activity = state.data.lifestyle?.activityLevel ?: "Moderate"
    val bmi = HealthCalculations.calculateBMI(w, h)
    val cat = HealthCalculations.getBMICategory(bmi)
    val ideal = HealthCalculations.getIdealWeightRange(h)
    val bmr = HealthCalculations.calculateBMR(w, h, age, gender)
    val tdee = HealthCalculations.calculateTDEE(bmr, activity)
    val projLoss = HealthCalculations.calculateWeightProjection(w, -500.0, 30)
    val projGain = HealthCalculations.calculateWeightProjection(w, 300.0, 30)

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("BMI & Metabolism", onBack = onBack)
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            EdgeCard {
                Text("Body Mass Index", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
                Text(if (bmi > 0) "$bmi" else "—", style = MaterialTheme.typography.displayLarge, color = MaterialTheme.colorScheme.primary)
                Text(cat, style = MaterialTheme.typography.titleMedium, color = RingSleep)
                Spacer(Modifier.height(8.dp))
                Text("Ideal healthy range for ${h.roundToInt()} cm: ${ideal.first}–${ideal.second} kg", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
            }
            EdgeCard {
                Text("Energy Estimates (Mifflin-St Jeor)", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                InfoRow("BMR (resting)", "$bmr kcal/day")
                InfoRow("TDEE ($activity)", "$tdee kcal/day")
                InfoRow("30-day proj. (-500 kcal/day)", "$projLoss kg")
                InfoRow("30-day proj. (+300 kcal/day)", "$projGain kg")
                Spacer(Modifier.height(6.dp))
                Text("These are statistical estimates for adults, not medical measurements.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}

@Composable
private fun InfoRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
        Text(value, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
    }
}

@Composable
fun AchievementsScreen(state: AppUiState, onBack: () -> Unit) {
    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Achievements", onBack = onBack)
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            EdgeCard {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceAround) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${state.data.streaks.currentStreak}", style = MaterialTheme.typography.headlineMedium, color = RingWeight)
                        Text("Current Streak", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${state.data.streaks.longestStreak}", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.primary)
                        Text("Best Streak", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("${state.data.streaks.totalActiveDays}", style = MaterialTheme.typography.headlineMedium, color = RingSleep)
                        Text("Active Days", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            if (state.data.achievements.isEmpty()) {
                EdgeCard { Text("Start logging meals, water, sleep, or workouts to unlock achievements.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            state.data.achievements.forEach { a ->
                EdgeCard(padding = 12.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(a.icon, fontSize = 24.sp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(a.title, style = MaterialTheme.typography.titleSmall, color = if (a.earnedAt != null) RingWeight else MaterialTheme.colorScheme.onSurface)
                            Text(a.description, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Spacer(Modifier.height(6.dp))
                            LinearProgressIndicator(
                                progress = { (a.progress / 100f).coerceIn(0f, 1f) },
                                modifier = Modifier.fillMaxWidth().height(5.dp).clip(RoundedCornerShape(4.dp)),
                                color = if (a.earnedAt != null) RingSleep else AuroraPrimary,
                                trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.09f)
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Text("${a.progress}%", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}
