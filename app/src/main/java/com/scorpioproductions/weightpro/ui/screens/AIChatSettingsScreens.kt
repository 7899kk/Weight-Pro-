package com.scorpioproductions.weightpro.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.HealthAndSafety
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.filled.Upload
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.domain.AuthCrypto
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.components.PlanRow
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.EdgeTextMuted
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlinx.coroutines.launch

// ---------------- AI COACH CHAT ----------------
@Composable
fun AIChatScreen(
    state: AppUiState,
    vm: MainViewModel,
    onBack: () -> Unit,
    onOpenSettings: () -> Unit
) {
    var input by remember { mutableStateOf("") }
    val messages = state.data.chatMessages

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .imePadding()
    ) {
        EdgeTopBar(
            title = "AI Coach",
            onBack = onBack,
            trailing = {
                if (messages.isNotEmpty()) {
                    IconButton(onClick = { vm.clearChat() }) {
                        Icon(Icons.Filled.Delete, contentDescription = "Clear chat", tint = EdgeTextMuted)
                    }
                }
            }
        )

        if (!state.apiKeys.hasAnyKey()) {
            EdgeCard(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp), padding = 14.dp) {
                Text("Add your free AI key to chat", style = MaterialTheme.typography.titleSmall, color = AuroraSoftViolet)
                Spacer(Modifier.height(4.dp))
                Text(
                    "No API key is baked into the APK. Paste a Groq, Gemini, OpenRouter, or GLM key in Settings → AI Keys. It stays strictly on this phone.",
                    fontSize = 12.sp, color = EdgeTextMuted
                )
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = onOpenSettings) { Text("Open Settings → AI Keys") }
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth().padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (messages.isEmpty()) {
                item {
                    EdgeCard(modifier = Modifier.padding(top = 12.dp)) {
                        Text("Ask me about Indian meals, macros, calorie goals, or your gym plan.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.height(10.dp))
                        listOf(
                            "High-protein vegetarian dinner under 500 kcal",
                            "How can I hit my daily protein goal with Indian food?",
                            "Suggest a 4-day muscle gain split"
                        ).forEach { prompt ->
                            OutlinedButton(
                                onClick = { vm.sendChatMessage(prompt) },
                                enabled = !state.aiLoading && state.apiKeys.hasAnyKey(),
                                modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)
                            ) {
                                Text(prompt, fontSize = 12.sp, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                }
            }
            items(messages, key = { it.id }) { msg ->
                val isUser = msg.role == "user"
                Box(
                    modifier = Modifier.fillMaxWidth(),
                    contentAlignment = if (isUser) Alignment.CenterEnd else Alignment.CenterStart
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(18.dp))
                            .background(if (isUser) AuroraPrimary else MaterialTheme.colorScheme.surface)
                            .padding(horizontal = 14.dp, vertical = 10.dp)
                    ) {
                        Text(msg.content, color = if (isUser) Color.White else MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
            if (state.aiLoading) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(8.dp)) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = AuroraSoftViolet)
                        Spacer(Modifier.width(8.dp))
                        Text("Thinking...", color = EdgeTextMuted, fontSize = 12.sp)
                    }
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surface)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedTextField(
                value = input, onValueChange = { input = it },
                placeholder = { Text("Ask your nutrition coach...") },
                singleLine = true,
                modifier = Modifier.weight(1f).testTag("ai_chat_input")
            )
            Spacer(Modifier.width(8.dp))
            IconButton(
                onClick = { if (input.isNotBlank()) { vm.sendChatMessage(input); input = "" } },
                enabled = !state.aiLoading,
                modifier = Modifier.testTag("ai_chat_send")
            ) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = AuroraSoftViolet)
            }
        }
    }
}

// ---------------- SETTINGS & PROFILE ----------------
@Composable
fun SettingsScreen(
    state: AppUiState,
    vm: MainViewModel,
    onNavigate: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var nameInput by remember(state.data.user?.name) { mutableStateOf(state.data.user?.name ?: "") }
    var ageInput by remember(state.data.user?.age) { mutableStateOf(state.data.user?.age?.toString() ?: "") }
    var genderInput by remember(state.data.user?.gender) { mutableStateOf(state.data.user?.gender ?: "Male") }
    var calGoal by remember(state.data.dailyGoals?.calorieGoal) { mutableStateOf((state.data.dailyGoals?.calorieGoal ?: 2000).toString()) }
    var stepGoal by remember(state.data.dailyGoals?.stepGoal) { mutableStateOf((state.data.dailyGoals?.stepGoal ?: 8000).toString()) }
    var waterGoal by remember(state.data.dailyGoals?.waterGoalMl) { mutableStateOf((state.data.dailyGoals?.waterGoalMl ?: 2500).toString()) }
    var sleepGoal by remember(state.data.dailyGoals?.sleepGoalHours) { mutableStateOf((state.data.dailyGoals?.sleepGoalHours ?: 8.0).toString()) }
    var targetWeight by remember(state.data.bodyStats?.targetWeight) { mutableStateOf((state.data.bodyStats?.targetWeight ?: 70.0).toString()) }
    var heightInput by remember(state.data.bodyStats?.height) { mutableStateOf((state.data.bodyStats?.height ?: 170.0).toString()) }
    var targetDate by remember(state.data.bodyStats?.targetDate) { mutableStateOf(state.data.bodyStats?.targetDate ?: "") }

    // Passcode gate for AI keys (matching SettingsPage.tsx privacy gate)
    var showPassDialog by remember { mutableStateOf(false) }
    var showKeysDialog by remember { mutableStateOf(false) }
    var passInput by remember { mutableStateOf("") }
    var passError by remember { mutableStateOf<String?>(null) }
    var showClearConfirm by remember { mutableStateOf(false) }
    var showDemoConfirm by remember { mutableStateOf(false) }

    val exportLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) {
            scope.launch {
                val payload = vm.exportBackupJson()
                val ok = withContext(Dispatchers.IO) {
                    runCatching {
                        context.contentResolver.openOutputStream(uri)?.use { out ->
                            out.write(payload.toByteArray(Charsets.UTF_8))
                        } != null
                    }.getOrDefault(false)
                }
                vm.showMessage(if (ok) "Backup JSON exported (API keys excluded)." else "Could not export backup file.")
            }
        }
    }

    val importLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                val raw = withContext(Dispatchers.IO) {
                    runCatching {
                        context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                    }.getOrNull()
                }
                if (raw == null) {
                    vm.showMessage("Could not read selected backup file.")
                } else {
                    val err = vm.importBackupJson(raw)
                    if (err != null) vm.showMessage(err)
                }
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        EdgeTopBar("Profile & Settings")
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Profile card
            EdgeCard {
                Text("Profile", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = nameInput, onValueChange = { nameInput = it }, label = { Text("Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = ageInput, onValueChange = { ageInput = it }, label = { Text("Age") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Male", "Female", "Other").forEach { g ->
                        FilterChip(selected = genderInput.equals(g, ignoreCase = true), onClick = { genderInput = g }, label = { Text(g) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = { vm.updateUserProfile(nameInput, ageInput.toIntOrNull(), genderInput) }, modifier = Modifier.fillMaxWidth()) {
                    Text("Save Profile")
                }
            }

            // Daily Goals
            EdgeCard {
                Text("Daily Goals & Target", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = calGoal, onValueChange = { calGoal = it }, label = { Text("Calories") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = stepGoal, onValueChange = { stepGoal = it }, label = { Text("Steps") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = waterGoal, onValueChange = { waterGoal = it }, label = { Text("Water ml") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = sleepGoal, onValueChange = { sleepGoal = it }, label = { Text("Sleep hrs") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = heightInput, onValueChange = { heightInput = it }, label = { Text("Height cm") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = targetWeight, onValueChange = { targetWeight = it }, label = { Text("Target kg") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), singleLine = true, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = targetDate, onValueChange = { targetDate = it }, label = { Text("Target Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                AuroraPrimaryButton("Save Goals", onClick = {
                    vm.updateGoalsAndTarget(
                        calorieGoal = calGoal.toIntOrNull() ?: 2000,
                        stepGoal = stepGoal.toIntOrNull() ?: 8000,
                        waterGoalMl = waterGoal.toIntOrNull() ?: 2500,
                        sleepGoalHours = sleepGoal.toDoubleOrNull() ?: 8.0,
                        heightCm = heightInput.toDoubleOrNull() ?: 170.0,
                        targetWeightKg = targetWeight.toDoubleOrNull() ?: 70.0,
                        targetDate = targetDate.trim()
                    )
                })
            }

            // Appearance & AI Keys
            EdgeCard(padding = 0.dp) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text("Dark Edge Theme", style = MaterialTheme.typography.titleSmall)
                        Text("Aurora v3 indigo/violet accent", fontSize = 12.sp, color = EdgeTextMuted)
                    }
                    Switch(
                        checked = state.isDarkTheme,
                        onCheckedChange = { vm.setTheme(if (it) "dark" else "light") }
                    )
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    icon = Icons.Filled.HealthAndSafety,
                    tintColors = listOf(Color(0xFF10B981), RingSleep),
                    title = "Health Connect",
                    subtitle = if (state.hcConnected) "Connected · ${state.hcGrantedPermissions.size} permissions" else "Sync steps, gym workouts, sleep & vitals",
                    rightLabel = if (state.hcConnected) "Sync" else "Connect",
                    onClick = { onNavigate("health_connect") },
                    testTag = "settings_hc_row"
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    icon = Icons.Filled.Lock,
                    tintColors = listOf(AuroraPrimary, AuroraSoftViolet),
                    title = "AI Keys",
                    subtitle = if (state.apiKeys.hasAnyKey()) "Configured locally on device" else "Protected with passcode",
                    rightLabel = "Unlock",
                    onClick = { passInput = ""; passError = null; showPassDialog = true },
                    testTag = "settings_ai_keys_row"
                )
            }

            // Backup, Demo Data & Restore
            EdgeCard(padding = 0.dp) {
                PlanRow(
                    icon = Icons.Filled.Science,
                    tintColors = listOf(AuroraPrimary, AuroraSoftViolet),
                    title = "Load 14-Day Demo Data",
                    subtitle = "Populates meals, gym PRs, calories, sleep & vitals",
                    rightLabel = "Load",
                    onClick = { showDemoConfirm = true },
                    testTag = "settings_load_demo_row"
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    icon = Icons.Filled.Download,
                    tintColors = listOf(Color(0xFF10B981), RingSleep),
                    title = "Export JSON Backup",
                    subtitle = "Includes Gym data · excludes API keys",
                    rightLabel = "Save",
                    onClick = { exportLauncher.launch("weight-pro-backup.json") },
                    testTag = "export_backup_button"
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    icon = Icons.Filled.Upload,
                    tintColors = listOf(Color(0xFF3B82F6), Color(0xFF60A5FA)),
                    title = "Restore JSON Backup",
                    subtitle = "Validates file before replacing data",
                    rightLabel = "Import",
                    onClick = { importLauncher.launch(arrayOf("application/json", "*/*")) },
                    testTag = "import_backup_button"
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    icon = Icons.Filled.Delete,
                    tintColors = listOf(Color(0xFFDC2626), StatusError),
                    title = "Clear All Data",
                    subtitle = "Deletes logs, gym sets, photos & keys",
                    rightLabel = "Reset",
                    onClick = { showClearConfirm = true }
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    icon = Icons.AutoMirrored.Filled.Logout,
                    tintColors = listOf(Color(0xFF475569), Color(0xFF64748B)),
                    title = "Sign Out",
                    subtitle = "Account stays on this phone",
                    rightLabel = "Exit",
                    onClick = { vm.logout() }
                )
            }

            Text(
                "WEIGHT PRO v1.6.0 · Made by Karthik · Scorpio Productions",
                fontSize = 11.sp, color = EdgeTextMuted, modifier = Modifier.align(Alignment.CenterHorizontally)
            )
            Spacer(Modifier.height(110.dp))
        }
    }

    if (showPassDialog) {
        AlertDialog(
            onDismissRequest = { showPassDialog = false },
            title = { Text("Enter AI Keys Passcode") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Privacy gate to view or change keys stored on this phone.", fontSize = 12.sp, color = EdgeTextMuted)
                    OutlinedTextField(
                        value = passInput, onValueChange = { passInput = it; passError = null },
                        label = { Text("Passcode") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true
                    )
                    passError?.let { Text(it, color = StatusError, fontSize = 12.sp) }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    if (AuthCrypto.djb2Hash(passInput) == AuthCrypto.AI_PASS_HASH) {
                        showPassDialog = false; showKeysDialog = true
                    } else {
                        passError = "Wrong passcode"
                    }
                }) { Text("Unlock") }
            },
            dismissButton = { TextButton(onClick = { showPassDialog = false }) { Text("Cancel") } }
        )
    }

    if (showKeysDialog) {
        var groq by remember { mutableStateOf(state.apiKeys.groqApiKey) }
        var gemini by remember { mutableStateOf(state.apiKeys.geminiApiKey) }
        var glm by remember { mutableStateOf(state.apiKeys.glmApiKey) }
        var openRouter by remember { mutableStateOf(state.apiKeys.openRouterApiKey) }
        var testStatus by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { showKeysDialog = false },
            title = { Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Filled.Key, null, tint = AuroraSoftViolet); Spacer(Modifier.width(8.dp)); Text("AI Provider Keys") } },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.verticalScroll(rememberScrollState())) {
                    KeyField("Groq (gsk_...)", groq, { groq = it }) {
                        scope.launch {
                            testStatus = "Testing Groq..."
                            testStatus = when (val r = vm.testApiKey("groq", groq)) {
                                is NetworkServices.AiResult.Success -> "✓ ${r.data}"
                                is NetworkServices.AiResult.Error -> "✗ Groq: ${r.message}"
                            }
                        }
                    }
                    KeyField("Gemini (AIza...)", gemini, { gemini = it }) {
                        scope.launch {
                            testStatus = "Testing Gemini..."
                            testStatus = when (val r = vm.testApiKey("gemini", gemini)) {
                                is NetworkServices.AiResult.Success -> "✓ ${r.data}"
                                is NetworkServices.AiResult.Error -> "✗ Gemini: ${r.message}"
                            }
                        }
                    }
                    KeyField("GLM / Zhipu (id.secret)", glm, { glm = it }) {
                        scope.launch {
                            testStatus = "Testing GLM..."
                            testStatus = when (val r = vm.testApiKey("glm", glm)) {
                                is NetworkServices.AiResult.Success -> "✓ ${r.data}"
                                is NetworkServices.AiResult.Error -> "✗ GLM: ${r.message}"
                            }
                        }
                    }
                    KeyField("OpenRouter (sk-or-...)", openRouter, { openRouter = it }) {
                        scope.launch {
                            testStatus = "Testing OpenRouter..."
                            testStatus = when (val r = vm.testApiKey("openrouter", openRouter)) {
                                is NetworkServices.AiResult.Success -> "✓ ${r.data}"
                                is NetworkServices.AiResult.Error -> "✗ OpenRouter: ${r.message}"
                            }
                        }
                    }
                    testStatus?.let {
                        Text(it, fontSize = 12.sp, color = if (it.startsWith("✓")) StatusSuccess else StatusError)
                    }
                    Text("Keys never leave your phone or appear in backups.", fontSize = 11.sp, color = EdgeTextMuted)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    vm.saveApiKeys(ApiKeys(gemini.trim(), groq.trim(), glm.trim(), openRouter.trim()))
                    showKeysDialog = false
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showKeysDialog = false }) { Text("Close") } }
        )
    }

    if (showClearConfirm) {
        AlertDialog(
            onDismissRequest = { showClearConfirm = false },
            title = { Text("Clear all data?") },
            text = { Text("This deletes your local account, food logs, workouts, gym sets, progress photos, and saved API keys.") },
            confirmButton = {
                TextButton(onClick = { showClearConfirm = false; vm.clearAllData() }) {
                    Text("Delete Everything", color = StatusError)
                }
            },
            dismissButton = { TextButton(onClick = { showClearConfirm = false }) { Text("Cancel") } }
        )
    }

    if (showDemoConfirm) {
        AlertDialog(
            onDismissRequest = { showDemoConfirm = false },
            title = { Text("Load 14-day demo data?") },
            text = { Text("This replaces your current local logs with 14 days of realistic sample meals, weights, hydration, sleep, progressive gym workouts, cardio, and vitals so you can test every chart, calorie total, and PR.") },
            confirmButton = {
                TextButton(onClick = { showDemoConfirm = false; vm.loadDemoData() }) {
                    Text("Load Demo Data")
                }
            },
            dismissButton = { TextButton(onClick = { showDemoConfirm = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun KeyField(label: String, value: String, onChange: (String) -> Unit, onTest: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        OutlinedTextField(
            value = value, onValueChange = onChange,
            label = { Text(label, fontSize = 11.sp) },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true, modifier = Modifier.weight(1f)
        )
        Text(
            "Test",
            color = MaterialTheme.colorScheme.primary,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp,
            modifier = Modifier.minimumInteractiveComponentSize().clickable(onClick = onTest).padding(10.dp)
        )
    }
}
