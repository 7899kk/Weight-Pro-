package com.scorpioproductions.weightpro.ui.screens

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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.R
import com.scorpioproductions.weightpro.data.HealthConditions
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.EdgeBg
import com.scorpioproductions.weightpro.ui.theme.StatusError

@Composable
fun SplashScreen(darkTheme: Boolean = false) {
    val bgColors = if (darkTheme) {
        listOf(EdgeBg, Color(0xFF13152A), EdgeBg)
    } else {
        listOf(MaterialTheme.colorScheme.background, Color(0xFFEEF2FF), MaterialTheme.colorScheme.background)
    }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(bgColors)),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Image(
                painter = painterResource(R.drawable.ic_launcher_fg_img),
                contentDescription = "Weight Pro Logo",
                modifier = Modifier
                    .size(96.dp)
                    .clip(RoundedCornerShape(24.dp))
            )
            Spacer(Modifier.height(18.dp))
            Text(
                text = "WEIGHT PRO",
                style = MaterialTheme.typography.displayLarge.copy(fontSize = 28.sp, letterSpacing = 1.5.sp),
                color = MaterialTheme.colorScheme.onBackground
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Smart Calorie, Gym & Health Tracker",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.primary
            )
        }
    }
}

@Composable
fun AuthScreen(
    hasExistingAccount: Boolean,
    hasSecurityQuestionConfigured: Boolean = false,
    onLogin: (email: String, password: String, favoriteHero: String) -> String?,
    onSignup: (name: String, email: String, password: String, favoriteHero: String) -> String?,
    onResetPassword: (email: String, favoriteHero: String, newPassword: String) -> String? = { _, _, _ -> null }
) {
    var isSignUp by remember { mutableStateOf(!hasExistingAccount) }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    var favoriteHero by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var showForgotDialog by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(Modifier.height(24.dp))
        Image(
            painter = painterResource(R.drawable.ic_launcher_fg_img),
            contentDescription = "Weight Pro",
            modifier = Modifier.size(84.dp).clip(RoundedCornerShape(22.dp))
        )
        Spacer(Modifier.height(16.dp))
        Text(
            text = if (isSignUp) "Create your local profile" else "Welcome back",
            style = MaterialTheme.typography.headlineLarge,
            color = MaterialTheme.colorScheme.onBackground
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = "All data stays private on your phone. Salted SHA-256 protected.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(24.dp))

        EdgeCard(modifier = Modifier.widthIn(max = 520.dp), padding = 18.dp) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(bottom = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ModePill("Sign In", selected = !isSignUp, modifier = Modifier.weight(1f)) {
                    isSignUp = false; error = null
                }
                ModePill("Sign Up", selected = isSignUp, modifier = Modifier.weight(1f)) {
                    isSignUp = true; error = null
                }
            }
            if (isSignUp) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it; error = null },
                    label = { Text("Full Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().testTag("auth_name_input")
                )
                Spacer(Modifier.height(10.dp))
            }
            OutlinedTextField(
                value = email,
                onValueChange = { email = it; error = null },
                label = { Text("Email") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                modifier = Modifier.fillMaxWidth().testTag("auth_email_input")
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it; error = null },
                label = { Text("Password") },
                singleLine = true,
                visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(
                        onClick = { passwordVisible = !passwordVisible },
                        modifier = Modifier.testTag("auth_password_visibility_toggle")
                    ) {
                        Icon(
                            imageVector = if (passwordVisible) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                            contentDescription = if (passwordVisible) "Hide password" else "Show password"
                        )
                    }
                },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                modifier = Modifier.fillMaxWidth().testTag("auth_password_input")
            )
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    imageVector = Icons.Filled.Shield,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "Security Question: Favorite hero",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary
                )
            }
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = favoriteHero,
                onValueChange = { favoriteHero = it; error = null },
                label = { Text("Favorite hero") },
                placeholder = { Text("e.g. Iron Man, Spider-Man") },
                supportingText = {
                    if (!isSignUp && hasExistingAccount && !hasSecurityQuestionConfigured) {
                        Text("First-time setup: enter your answer to save it securely.")
                    }
                },
                singleLine = true,
                modifier = Modifier.fillMaxWidth().testTag("auth_security_answer_input")
            )
            error?.let {
                Spacer(Modifier.height(10.dp))
                Text(it, color = StatusError, style = MaterialTheme.typography.bodyMedium)
            }
            Spacer(Modifier.height(16.dp))
            AuroraPrimaryButton(
                text = if (isSignUp) "Create Account" else "Sign In",
                onClick = {
                    error = if (isSignUp) {
                        onSignup(name, email, password, favoriteHero)
                    } else {
                        onLogin(email, password, favoriteHero)
                    }
                },
                testTag = "auth_submit_button"
            )
            if (!isSignUp && hasExistingAccount && hasSecurityQuestionConfigured) {
                Spacer(Modifier.height(4.dp))
                Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    TextButton(
                        onClick = { showForgotDialog = true },
                        modifier = Modifier.testTag("auth_forgot_password_button")
                    ) {
                        Text("Forgot password? Reset with Favorite hero")
                    }
                }
            }
        }
        Spacer(Modifier.height(14.dp))
        Text(
            text = "AK Productions · Made By Karthik",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }

    if (showForgotDialog) {
        var resetEmail by remember { mutableStateOf(email) }
        var resetHero by remember { mutableStateOf("") }
        var resetNewPass by remember { mutableStateOf("") }
        var resetPassVisible by remember { mutableStateOf(false) }
        var resetErr by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { showForgotDialog = false },
            title = { Text("Reset Password") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Answer your security question (Favorite hero) to set a new password.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = resetEmail,
                        onValueChange = { resetEmail = it; resetErr = null },
                        label = { Text("Email") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                    )
                    OutlinedTextField(
                        value = resetHero,
                        onValueChange = { resetHero = it; resetErr = null },
                        label = { Text("Favorite hero") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = resetNewPass,
                        onValueChange = { resetNewPass = it; resetErr = null },
                        label = { Text("New password (6+ chars)") },
                        singleLine = true,
                        visualTransformation = if (resetPassVisible) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            IconButton(
                                onClick = { resetPassVisible = !resetPassVisible },
                                modifier = Modifier.testTag("reset_password_visibility_toggle")
                            ) {
                                Icon(
                                    imageVector = if (resetPassVisible) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                    contentDescription = if (resetPassVisible) "Hide password" else "Show password"
                                )
                            }
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        modifier = Modifier.fillMaxWidth().testTag("reset_password_new_input")
                    )
                    resetErr?.let { Text(it, color = StatusError, fontSize = 12.sp) }
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        val res = onResetPassword(resetEmail, resetHero, resetNewPass)
                        if (res == null) {
                            email = resetEmail
                            favoriteHero = resetHero
                            password = ""
                            showForgotDialog = false
                        } else {
                            resetErr = res
                        }
                    },
                    modifier = Modifier.testTag("reset_password_confirm_button")
                ) { Text("Reset") }
            },
            dismissButton = {
                TextButton(onClick = { showForgotDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun ModePill(label: String, selected: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier = modifier
            .height(48.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) MaterialTheme.colorScheme.primary.copy(alpha = 0.18f) else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.06f))
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Text(
            label,
            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
            fontWeight = FontWeight.SemiBold,
            style = MaterialTheme.typography.titleSmall
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OnboardingScreen(
    userName: String,
    onComplete: (
        age: Int, gender: String, heightCm: Double, currentWeightKg: Double,
        targetWeightKg: Double, targetDate: String, activityLevel: String,
        goal: String, dietaryPreference: String, conditions: HealthConditions
    ) -> Unit
) {
    var step by remember { mutableIntStateOf(0) }
    var age by remember { mutableStateOf("26") }
    var gender by remember { mutableStateOf("Male") }
    var height by remember { mutableStateOf("172") }
    var currentWeight by remember { mutableStateOf("75") }
    var targetWeight by remember { mutableStateOf("68") }
    var targetDate by remember { mutableStateOf("") }
    var activityLevel by remember { mutableStateOf("Moderate") }
    var goal by remember { mutableStateOf("Lose Weight") }
    var diet by remember { mutableStateOf("Non-Veg") }
    var conditions by remember { mutableStateOf(HealthConditions(none = true)) }

    var stepError by remember { mutableStateOf<String?>(null) }

    val ageInt = age.toIntOrNull() ?: 26
    val hCm = height.toDoubleOrNull() ?: 172.0
    val wKg = currentWeight.toDoubleOrNull() ?: 75.0
    val tKg = targetWeight.toDoubleOrNull() ?: 68.0
    val bmr = HealthCalculations.calculateBMR(wKg, hCm, ageInt, gender)
    val tdee = HealthCalculations.calculateTDEE(bmr, activityLevel)
    val estCalories = HealthCalculations.adjustCalorieGoalForGoal(tdee, goal)
    val estWater = HealthCalculations.calculateWaterGoal(wKg)
    val bmi = HealthCalculations.calculateBMI(wKg, hCm)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Column(modifier = Modifier.widthIn(max = 560.dp).fillMaxWidth()) {
        Text(
            text = "Hi ${userName.substringBefore(" ").ifBlank { "there" }}, let's personalize your plan",
            style = MaterialTheme.typography.headlineMedium,
            color = MaterialTheme.colorScheme.onBackground
        )
        Spacer(Modifier.height(6.dp))
        Text("Step ${step + 1} of 4", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(10.dp))
        LinearProgressIndicator(
            progress = { (step + 1) / 4f },
            modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(4.dp)),
            color = AuroraPrimary,
            trackColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.09f)
        )
        Spacer(Modifier.height(20.dp))

        when (step) {
            0 -> EdgeCard {
                Text("About you", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = age, onValueChange = { age = it },
                    label = { Text("Age (years)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true, modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(12.dp))
                Text("Gender", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Male", "Female", "Other").forEach { g ->
                        FilterChip(
                            selected = gender == g, onClick = { gender = g }, label = { Text(g) },
                            colors = FilterChipDefaults.filterChipColors(selectedContainerColor = AuroraPrimary.copy(alpha = 0.25f))
                        )
                    }
                }
            }

            1 -> EdgeCard {
                Text("Body stats", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = height, onValueChange = { height = it },
                    label = { Text("Height (cm)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true, modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = currentWeight, onValueChange = { currentWeight = it },
                    label = { Text("Current Weight (kg)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true, modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = targetWeight, onValueChange = { targetWeight = it },
                    label = { Text("Target Weight (kg)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true, modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = targetDate, onValueChange = { targetDate = it },
                    label = { Text("Target Date (YYYY-MM-DD, optional)") },
                    singleLine = true, modifier = Modifier.fillMaxWidth()
                )
                if (bmi > 0) {
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "BMI: $bmi (${HealthCalculations.getBMICategory(bmi)})",
                        color = MaterialTheme.colorScheme.primary,
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }

            2 -> EdgeCard {
                Text("Goal & lifestyle", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                Text("Primary goal", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Lose Weight", "Maintain", "Gain Muscle", "Improve Fitness", "Manage Health").forEach { g ->
                        FilterChip(selected = goal == g, onClick = { goal = g }, label = { Text(g) })
                    }
                }
                Spacer(Modifier.height(12.dp))
                Text("Activity level", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Sedentary", "Lightly Active", "Moderate", "Very Active", "Athlete").forEach { a ->
                        FilterChip(selected = activityLevel == a, onClick = { activityLevel = a }, label = { Text(a) })
                    }
                }
                Spacer(Modifier.height(12.dp))
                Text("Diet preference", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Vegetarian", "Vegan", "Non-Veg", "Eggetarian", "Keto", "Diabetic-friendly", "Low Sodium").forEach { d ->
                        FilterChip(selected = diet == d, onClick = { diet = d }, label = { Text(d) })
                    }
                }
            }

            3 -> EdgeCard {
                Text("Health conditions (optional)", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                Text("Helps personalize food warnings and AI tips.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(12.dp))
                fun toggleCondition(updated: HealthConditions) {
                    val hasAny = updated.diabetesType2 || updated.highBloodPressure || updated.pcos ||
                        updated.thyroidHypo || updated.highCholesterol || updated.heartCondition
                    conditions = updated.copy(none = !hasAny)
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = conditions.none,
                        onClick = { conditions = HealthConditions(none = true) },
                        label = { Text("None") }
                    )
                    FilterChip(
                        selected = conditions.diabetesType2,
                        onClick = { toggleCondition(conditions.copy(diabetesType2 = !conditions.diabetesType2)) },
                        label = { Text("Diabetes T2") }
                    )
                    FilterChip(
                        selected = conditions.highBloodPressure,
                        onClick = { toggleCondition(conditions.copy(highBloodPressure = !conditions.highBloodPressure)) },
                        label = { Text("High BP") }
                    )
                    FilterChip(
                        selected = conditions.pcos,
                        onClick = { toggleCondition(conditions.copy(pcos = !conditions.pcos)) },
                        label = { Text("PCOS") }
                    )
                    FilterChip(
                        selected = conditions.thyroidHypo,
                        onClick = { toggleCondition(conditions.copy(thyroidHypo = !conditions.thyroidHypo)) },
                        label = { Text("Hypothyroid") }
                    )
                    FilterChip(
                        selected = conditions.highCholesterol,
                        onClick = { toggleCondition(conditions.copy(highCholesterol = !conditions.highCholesterol)) },
                        label = { Text("High Cholesterol") }
                    )
                    FilterChip(
                        selected = conditions.heartCondition,
                        onClick = { toggleCondition(conditions.copy(heartCondition = !conditions.heartCondition)) },
                        label = { Text("Heart Condition") }
                    )
                }
                Spacer(Modifier.height(16.dp))
                Box(
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
                        .background(AuroraPrimary.copy(alpha = 0.14f)).padding(14.dp)
                ) {
                    Column {
                        Text("Your calculated daily targets", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.height(4.dp))
                        Text("Calories: $estCalories kcal · BMR: $bmr · TDEE: $tdee", style = MaterialTheme.typography.bodyMedium)
                        Text("Water: ${(estWater / 1000.0).let { "%.1f".format(it) }} L · Sleep: 8 h · Steps: 8,000", style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }

        stepError?.let {
            Spacer(Modifier.height(12.dp))
            Text(it, color = StatusError, style = MaterialTheme.typography.bodyMedium)
        }
        Spacer(Modifier.height(18.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (step > 0) {
                TextButton(onClick = { stepError = null; step -= 1 }, modifier = Modifier.height(52.dp)) {
                    Text("Back", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            AuroraPrimaryButton(
                text = if (step < 3) "Continue" else "Start Tracking",
                onClick = {
                    stepError = null
                    when (step) {
                        0 -> {
                            val a = age.toIntOrNull()
                            if (a == null || a !in 2..120) {
                                stepError = "Enter a valid age (2–120 years)."
                                return@AuroraPrimaryButton
                            }
                            step += 1
                        }
                        1 -> {
                            val h = height.toDoubleOrNull()
                            val w = currentWeight.toDoubleOrNull()
                            val tw = targetWeight.toDoubleOrNull()
                            val dateOk = targetDate.isBlank() || Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(targetDate.trim())
                            when {
                                h == null || h !in 40.0..275.0 -> stepError = "Enter a valid height (40–275 cm)."
                                w == null || w !in 2.0..500.0 -> stepError = "Enter a valid current weight (2–500 kg)."
                                tw == null || tw !in 2.0..500.0 -> stepError = "Enter a valid target weight (2–500 kg)."
                                !dateOk -> stepError = "Use YYYY-MM-DD format for target date, or leave blank."
                                else -> step += 1
                            }
                        }
                        2 -> step += 1
                        else -> onComplete(ageInt, gender, hCm, wKg, tKg, targetDate.trim(), activityLevel, goal, diet, conditions)
                    }
                },
                modifier = Modifier.weight(1f),
                testTag = "onboarding_next_button"
            )
        }
        }
    }
}
