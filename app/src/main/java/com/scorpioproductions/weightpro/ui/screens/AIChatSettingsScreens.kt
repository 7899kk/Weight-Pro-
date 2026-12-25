package com.scorpioproductions.weightpro.ui.screens

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.HealthAndSafety
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.PrivacyTip
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.Upload
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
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
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.BuildConfig
import com.scorpioproductions.weightpro.PermissionsRationaleActivity
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.domain.AuthCrypto
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.components.PlanRow
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlinx.coroutines.launch

// ---------------- AI COACH CHAT ----------------
@Composable
fun AIChatScreen(
    state: AppUiState,
    vm: MainViewModel,
    onBack: () -> Unit,
    onOpenSettings: () -> Unit,
    onOpenDiagnostics: () -> Unit = {}
) {
    var input by remember { mutableStateOf("") }
    val messages = state.data.chatMessages
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size, state.aiLoading) {
        val totalItems = messages.size + (if (state.aiLoading) 1 else 0)
        if (totalItems > 0) {
            listState.animateScrollToItem(totalItems - 1)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .navigationBarsPadding()
            .imePadding()
    ) {
        EdgeTopBar(
            title = "AI Coach",
            onBack = onBack,
            trailing = {
                IconButton(onClick = onOpenDiagnostics, modifier = Modifier.testTag("ai_chat_diagnostics_button")) {
                    Icon(Icons.Filled.VerifiedUser, contentDescription = "AI diagnostics", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onOpenSettings, modifier = Modifier.testTag("ai_chat_settings_button")) {
                    Icon(Icons.Filled.Key, contentDescription = "AI keys & status", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (messages.isNotEmpty()) {
                    IconButton(onClick = { vm.clearChat() }, modifier = Modifier.testTag("ai_chat_clear_button")) {
                        Icon(Icons.Filled.Delete, contentDescription = "Clear chat", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        )

        Box(
            modifier = Modifier
                .padding(horizontal = 16.dp, vertical = 4.dp)
                .clip(RoundedCornerShape(50))
                .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.10f))
                .border(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.22f), RoundedCornerShape(50))
                .padding(horizontal = 12.dp, vertical = 5.dp)
                .testTag("ai_chat_plan_badge")
        ) {
            val badgeLabel = when {
                NetworkServices.sanitizeApiKey(state.apiKeys.geminiApiKey).isNotEmpty() ->
                    "Direct Gemini Key Active · Chat & Gym Unlimited · Photos: 6/day"
                state.apiKeys.hasAnyKey() ->
                    "Saved API Key Active · Chat & Gym Unlimited · Photos: 6/day"
                else ->
                    "Free Group Plan · Built-in Gemini · Chat & Gym Unlimited · Photos: 6/day"
            }
            Text(
                badgeLabel,
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.primary
            )
        }

        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f).fillMaxWidth().padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (messages.isEmpty()) {
                item {
                    EdgeCard(modifier = Modifier.padding(top = 12.dp)) {
                        Text("Ask me about Indian meals, macros, or your gym plan — or tell me what you ate, lifted, or drank and I'll log it automatically to Home & Analytics.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(Modifier.height(10.dp))
                        listOf(
                            "I did 3 sets of 10 bench press at 60kg",
                            "I ate 2 boiled eggs and 1 masala dosa for breakfast",
                            "High-protein vegetarian dinner under 500 kcal",
                            "Review my gym & protein progress today"
                        ).forEach { prompt ->
                            OutlinedButton(
                                onClick = { vm.sendChatMessage(prompt) },
                                enabled = !state.aiLoading,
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
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = if (isUser) Alignment.End else Alignment.Start
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(18.dp))
                            .background(
                                when {
                                    isUser -> AuroraPrimary
                                    msg.isError -> StatusError.copy(alpha = 0.14f)
                                    else -> MaterialTheme.colorScheme.surface
                                }
                            )
                            .padding(horizontal = 14.dp, vertical = 10.dp)
                    ) {
                        Text(
                            msg.content,
                            color = when {
                                isUser -> Color.White
                                msg.isError -> StatusError
                                else -> MaterialTheme.colorScheme.onSurface
                            },
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                    if (!isUser && msg.loggedSummary.isNotEmpty()) {
                        Spacer(Modifier.height(4.dp))
                        Column(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(StatusSuccess.copy(alpha = 0.12f))
                                .border(1.dp, StatusSuccess.copy(alpha = 0.30f), RoundedCornerShape(12.dp))
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                "✓ Synced to Home & Analytics",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = StatusSuccess
                            )
                            msg.loggedSummary.forEach { item ->
                                Text("• $item", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurface)
                            }
                        }
                    }
                }
            }
            if (state.aiLoading) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(8.dp)) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text("Thinking...", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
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
                placeholder = { Text("Ask coach or log food, gym, water...") },
                singleLine = true,
                modifier = Modifier.weight(1f).testTag("ai_chat_input")
            )
            Spacer(Modifier.width(8.dp))
            IconButton(
                onClick = { if (input.isNotBlank()) { vm.sendChatMessage(input); input = "" } },
                enabled = !state.aiLoading && input.isNotBlank(),
                modifier = Modifier.testTag("ai_chat_send")
            ) {
                Icon(
                    Icons.AutoMirrored.Filled.Send,
                    contentDescription = "Send",
                    tint = if (!state.aiLoading && input.isNotBlank()) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

// ---------------- SETTINGS & PROFILE ----------------
@OptIn(ExperimentalLayoutApi::class)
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
                    val cal = calGoal.trim().toIntOrNull()
                    val steps = stepGoal.trim().toIntOrNull()
                    val water = waterGoal.trim().toIntOrNull()
                    val sleep = sleepGoal.trim().toDoubleOrNull()
                    val h = heightInput.trim().toDoubleOrNull()
                    val tw = targetWeight.trim().toDoubleOrNull()
                    val td = targetDate.trim()
                    val dateValid = td.isEmpty() || Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(td)
                    when {
                        cal == null || cal !in 1000..8000 -> vm.showMessage("Enter a calorie goal between 1000 and 8000.")
                        steps == null || steps !in 1000..50000 -> vm.showMessage("Enter a step goal between 1000 and 50000.")
                        water == null || water !in 1000..8000 -> vm.showMessage("Enter a water goal between 1000 and 8000 ml.")
                        sleep == null || sleep !in 4.0..14.0 -> vm.showMessage("Enter a sleep goal between 4 and 14 hours.")
                        h == null || h !in 40.0..275.0 -> vm.showMessage("Enter a height between 40 and 275 cm.")
                        tw == null || tw !in 2.0..500.0 -> vm.showMessage("Enter a target weight between 2 and 500 kg.")
                        !dateValid -> vm.showMessage("Target date must use YYYY-MM-DD format.")
                        else -> vm.updateGoalsAndTarget(
                            calorieGoal = cal,
                            stepGoal = steps,
                            waterGoalMl = water,
                            sleepGoalHours = sleep,
                            heightCm = h,
                            targetWeightKg = tw,
                            targetDate = td
                        )
                    }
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
                        Text("Dark Mode", style = MaterialTheme.typography.titleSmall)
                        Text("Switch between light and dark themes", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                    title = "AI Coach & Backup Keys",
                    subtitle = when {
                        NetworkServices.sanitizeApiKey(state.apiKeys.geminiApiKey).isNotEmpty() -> "Direct Gemini API key active (no Firebase needed)"
                        state.apiKeys.hasAnyKey() -> "Your saved key active + built-in Gemini fallback"
                        else -> "Built-in Gemini active or paste your own key"
                    },
                    rightLabel = "Manage",
                    onClick = { passInput = ""; passError = null; showPassDialog = true },
                    testTag = "settings_ai_keys_row"
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                PlanRow(
                    icon = Icons.Filled.VerifiedUser,
                    tintColors = listOf(StatusSuccess, AuroraPrimary),
                    title = "Firebase AI Diagnostics",
                    subtitle = "Verify zero-key Gemini & App Check live",
                    rightLabel = "Test",
                    onClick = { onNavigate("ai_diagnostics") },
                    testTag = "settings_ai_diagnostics_row"
                )
            }

            // Privacy, Backup & Restore
            EdgeCard(padding = 0.dp) {
                PlanRow(
                    icon = Icons.Filled.PrivacyTip,
                    tintColors = listOf(AuroraPrimary, AuroraSoftViolet),
                    title = "Privacy Policy & Health Info",
                    subtitle = "Data usage, deletion & medical disclaimer",
                    rightLabel = "View",
                    onClick = {
                        context.startActivity(Intent(context, PermissionsRationaleActivity::class.java))
                    },
                    testTag = "settings_privacy_row"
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
                    icon = Icons.Filled.SystemUpdate,
                    tintColors = listOf(AuroraPrimary, AuroraSoftViolet),
                    title = "App Updates",
                    subtitle = when {
                        state.updateChecking -> "Checking GitHub releases..."
                        state.availableUpdate != null -> "New version v${state.availableUpdate.versionLabel} available"
                        state.updateStatusMessage != null -> state.updateStatusMessage
                        BuildConfig.BUILD_NUMBER > 0 -> "v${BuildConfig.VERSION_NAME} (build ${BuildConfig.BUILD_NUMBER}) · GitHub releases"
                        else -> "v${BuildConfig.VERSION_NAME} · Check for newer release"
                    },
                    rightLabel = when {
                        state.updateChecking -> "..."
                        state.availableUpdate != null -> "Download"
                        else -> "Check"
                    },
                    onClick = {
                        if (state.availableUpdate != null) {
                            vm.openInAppUpdateDialog()
                        } else {
                            vm.checkForUpdates(manual = true)
                        }
                    },
                    testTag = "settings_check_updates_row"
                )
                if (state.availableUpdate != null && !state.updateChecking) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                        horizontalArrangement = Arrangement.End
                    ) {
                        TextButton(
                            onClick = { vm.checkForUpdates(manual = true) },
                            modifier = Modifier.testTag("settings_recheck_updates_button")
                        ) {
                            Text("Check again", fontSize = 12.sp)
                        }
                    }
                }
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

            val versionFooter = if (BuildConfig.BUILD_NUMBER > 0) {
                "WEIGHT PRO v${BuildConfig.VERSION_NAME} (build ${BuildConfig.BUILD_NUMBER}) · Made By Karthik · Scorpio Productions"
            } else {
                "WEIGHT PRO v${BuildConfig.VERSION_NAME} · Made By Karthik · Scorpio Productions"
            }
            Text(
                versionFooter,
                fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.align(Alignment.CenterHorizontally)
            )
            Spacer(Modifier.height(110.dp))
        }
    }

    if (showPassDialog) {
        var passVisible by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { showPassDialog = false },
            title = { Text("Enter AI Keys Passcode") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Privacy gate to view or change keys stored on this phone.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(
                        value = passInput, onValueChange = { passInput = it; passError = null },
                        label = { Text("Passcode") },
                        visualTransformation = if (passVisible) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            IconButton(
                                onClick = { passVisible = !passVisible },
                                modifier = Modifier.testTag("ai_passcode_visibility_toggle")
                            ) {
                                Icon(
                                    imageVector = if (passVisible) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                    contentDescription = if (passVisible) "Hide passcode" else "Show passcode"
                                )
                            }
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth().testTag("ai_passcode_input")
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
        var groq by remember(showKeysDialog) { mutableStateOf(state.apiKeys.groqApiKey) }
        var gemini by remember(showKeysDialog) { mutableStateOf(state.apiKeys.geminiApiKey) }
        var glm by remember(showKeysDialog) { mutableStateOf(state.apiKeys.glmApiKey) }
        var openRouter by remember(showKeysDialog) { mutableStateOf(state.apiKeys.openRouterApiKey) }
        var testStatus by remember(showKeysDialog) { mutableStateOf<String?>(null) }
        var testingProvider by remember(showKeysDialog) { mutableStateOf<String?>(null) }

        fun readClipboardText(): String {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            return cm?.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()
        }

        fun pasteIntoField(label: String, onReplace: (String) -> Unit) {
            val rawClip = readClipboardText()
            val cleaned = NetworkServices.sanitizeApiKey(rawClip)
            if (cleaned.isEmpty()) {
                testStatus = "Clipboard is empty. Copy your $label key first."
                return
            }
            onReplace(cleaned)
            val prefix = cleaned.take(4)
            testStatus = "Replaced $label with clipboard ($prefix… · ${cleaned.length} chars). Tap Test or Save."
        }

        fun runKeyTest(provider: String, label: String, rawKey: String) {
            if (testingProvider != null) return
            scope.launch {
                testingProvider = provider
                val sanitized = NetworkServices.sanitizeApiKey(rawKey)
                val prefix = sanitized.take(4)
                testStatus = "Testing $label ($prefix… · ${sanitized.length} chars)..."
                val res = vm.testApiKey(provider, sanitized)
                testingProvider = null
                testStatus = when (res) {
                    is NetworkServices.AiResult.Success -> {
                        val updated = when (provider) {
                            "groq" -> ApiKeys(
                                NetworkServices.sanitizeApiKey(gemini),
                                sanitized,
                                NetworkServices.sanitizeApiKey(glm),
                                NetworkServices.sanitizeApiKey(openRouter)
                            )
                            "gemini" -> ApiKeys(
                                sanitized,
                                NetworkServices.sanitizeApiKey(groq),
                                NetworkServices.sanitizeApiKey(glm),
                                NetworkServices.sanitizeApiKey(openRouter)
                            )
                            "glm" -> ApiKeys(
                                NetworkServices.sanitizeApiKey(gemini),
                                NetworkServices.sanitizeApiKey(groq),
                                sanitized,
                                NetworkServices.sanitizeApiKey(openRouter)
                            )
                            "openrouter" -> ApiKeys(
                                NetworkServices.sanitizeApiKey(gemini),
                                NetworkServices.sanitizeApiKey(groq),
                                NetworkServices.sanitizeApiKey(glm),
                                sanitized
                            )
                            else -> ApiKeys(
                                NetworkServices.sanitizeApiKey(gemini),
                                NetworkServices.sanitizeApiKey(groq),
                                NetworkServices.sanitizeApiKey(glm),
                                NetworkServices.sanitizeApiKey(openRouter)
                            )
                        }
                        when (provider) {
                            "groq" -> groq = sanitized
                            "gemini" -> gemini = sanitized
                            "glm" -> glm = sanitized
                            "openrouter" -> openRouter = sanitized
                        }
                        vm.saveApiKeys(updated, silent = true)
                        "✓ ${res.data} Saved automatically."
                    }
                    is NetworkServices.AiResult.Error -> "✗ $label: ${res.message}"
                }
            }
        }

        val draftKeys = remember(gemini, groq, glm, openRouter) {
            ApiKeys(
                geminiApiKey = NetworkServices.sanitizeApiKey(gemini),
                groqApiKey = NetworkServices.sanitizeApiKey(groq),
                glmApiKey = NetworkServices.sanitizeApiKey(glm),
                openRouterApiKey = NetworkServices.sanitizeApiKey(openRouter)
            )
        }
        val quota = remember(draftKeys, state.imageScansTodayByProvider, state.providerRemainingToday) {
            NetworkServices.estimateImageQuota(
                draftKeys,
                state.imageScansTodayByProvider,
                state.providerRemainingToday
            )
        }

        AlertDialog(
            onDismissRequest = { if (testingProvider == null) showKeysDialog = false },
            title = { Row(verticalAlignment = Alignment.CenterVertically) { Icon(Icons.Filled.Key, null, tint = MaterialTheme.colorScheme.primary); Spacer(Modifier.width(8.dp)); Text("AI Provider Keys") } },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.verticalScroll(rememberScrollState())) {
                    // Free 6-member group plan + live daily image scan quota summary
                    val memberColor = when {
                        quota.memberRemainingToday <= 0 -> StatusError
                        quota.memberRemainingToday <= 1 -> StatusWarning
                        else -> MaterialTheme.colorScheme.primary
                    }
                    val memberFraction = (quota.memberRemainingToday.toFloat() / quota.memberDailyLimit.coerceAtLeast(1)).coerceIn(0f, 1f)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(memberColor.copy(alpha = 0.09f))
                            .border(
                                1.dp,
                                memberColor.copy(alpha = 0.28f),
                                RoundedCornerShape(12.dp)
                            )
                            .padding(10.dp)
                            .testTag("settings_image_quota_card")
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Free Group Plan (${quota.groupMemberCount} members)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                                Text(
                                    "${quota.memberRemainingToday}/${quota.memberDailyLimit} left",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = memberColor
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
                                        .fillMaxWidth(memberFraction)
                                        .height(5.dp)
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(memberColor)
                                )
                            }
                            Text(
                                "${quota.memberDailyLimit} photo scans/day each (${quota.groupDailyBudget}/day group) · Resets midnight\nAI Coach chat, Key tests & Gym: Unlimited (free)",
                                fontSize = 10.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (quota.providers.isEmpty()) {
                                Text("Built-in Gemini is active with no API key needed. Add backup keys below only if desired.", fontSize = 10.sp, color = StatusSuccess)
                            } else {
                                val leftStr = if (quota.hasServerExactCount) "${quota.totalRemainingToday} left today" else "~${quota.totalRemainingToday} left today"
                                Text(
                                    "Backup key capacity: ~${quota.totalEstimatedLimit}/day · ${quota.totalUsedToday} used · $leftStr",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (quota.totalRemainingToday > 0) MaterialTheme.colorScheme.primary else StatusError
                                )
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    quota.providers.forEach { pq ->
                                        val prefix = if (pq.serverRemaining != null) "" else "~"
                                        val suffix = if (pq.serverRemaining != null) " live" else "/${pq.estimatedDailyLimit}"
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(50))
                                                .background(MaterialTheme.colorScheme.surface)
                                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(50))
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                "${pq.label}: $prefix${pq.remainingToday} left$suffix",
                                                fontSize = 10.sp,
                                                color = if (pq.remainingToday > 0) MaterialTheme.colorScheme.onSurface else StatusError
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Built-in Firebase AI Logic Gemini probe
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(StatusSuccess.copy(alpha = 0.10f))
                            .border(1.dp, StatusSuccess.copy(alpha = 0.30f), RoundedCornerShape(12.dp))
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Built-in Gemini AI (Free)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                            Text("No API key required · Protected by App Check", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Spacer(Modifier.width(8.dp))
                        FilledTonalButton(
                            onClick = {
                                if (testingProvider != null) return@FilledTonalButton
                                scope.launch {
                                    testingProvider = "firebase-ai"
                                    testStatus = "Testing built-in Gemini..."
                                    val res = vm.testBuiltInGemini()
                                    testingProvider = null
                                    testStatus = when (res) {
                                        is NetworkServices.AiResult.Success -> "✓ ${res.data}"
                                        is NetworkServices.AiResult.Error -> "✗ Built-in Gemini: ${res.message}"
                                    }
                                }
                            },
                            enabled = testingProvider == null,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.width(74.dp).height(48.dp).testTag("test_builtin_gemini_button")
                        ) {
                            if (testingProvider == "firebase-ai") {
                                CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                            } else {
                                Text("Test", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                            }
                        }
                    }

                    Text("Direct personal keys (Gemini works without Firebase App Check; stored encrypted on this phone only)", fontSize = 11.sp, fontWeight = FontWeight.Medium, color = MaterialTheme.colorScheme.onSurfaceVariant)

                    val geminiDupWarning = if (NetworkServices.hasDuplicateGeminiKey(gemini)) {
                        "Two Gemini keys look pasted together — tap Clear, then Paste."
                    } else null

                    KeyField(
                        label = "Gemini (AIza...)",
                        value = gemini,
                        onChange = { gemini = it },
                        isTesting = testingProvider == "gemini",
                        anyTesting = testingProvider != null,
                        warningText = geminiDupWarning,
                        onPaste = { pasteIntoField("Gemini") { gemini = it } },
                        onClear = { gemini = ""; testStatus = "Cleared Gemini field. Paste a new key or tap Save to remove." },
                        testTagPrefix = "key_gemini"
                    ) {
                        runKeyTest("gemini", "Gemini", gemini)
                    }
                    KeyField(
                        label = "Groq (gsk_...)",
                        value = groq,
                        onChange = { groq = it },
                        isTesting = testingProvider == "groq",
                        anyTesting = testingProvider != null,
                        onPaste = { pasteIntoField("Groq") { groq = it } },
                        onClear = { groq = ""; testStatus = "Cleared Groq field. Paste a new key or tap Save to remove." },
                        testTagPrefix = "key_groq"
                    ) {
                        runKeyTest("groq", "Groq", groq)
                    }
                    KeyField(
                        label = "GLM / Zhipu (id.secret)",
                        value = glm,
                        onChange = { glm = it },
                        isTesting = testingProvider == "glm",
                        anyTesting = testingProvider != null,
                        onPaste = { pasteIntoField("GLM") { glm = it } },
                        onClear = { glm = ""; testStatus = "Cleared GLM field. Paste a new key or tap Save to remove." },
                        testTagPrefix = "key_glm"
                    ) {
                        runKeyTest("glm", "GLM", glm)
                    }
                    KeyField(
                        label = "OpenRouter (sk-or-...)",
                        value = openRouter,
                        onChange = { openRouter = it },
                        isTesting = testingProvider == "openrouter",
                        anyTesting = testingProvider != null,
                        onPaste = { pasteIntoField("OpenRouter") { openRouter = it } },
                        onClear = { openRouter = ""; testStatus = "Cleared OpenRouter field. Paste a new key or tap Save to remove." },
                        testTagPrefix = "key_openrouter"
                    ) {
                        runKeyTest("openrouter", "OpenRouter", openRouter)
                    }
                    testStatus?.let {
                        Text(
                            it,
                            fontSize = 12.sp,
                            color = when {
                                it.startsWith("✓") -> StatusSuccess
                                it.startsWith("Testing") || it.startsWith("Replaced") || it.startsWith("Cleared") -> MaterialTheme.colorScheme.primary
                                else -> StatusError
                            }
                        )
                    }
                    Text("Test runs a real quick check and saves verified keys on this phone. Spaces, quotes & 'Bearer ' prefixes are cleaned automatically. Keys never appear in backups.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            },
            confirmButton = {
                TextButton(
                    enabled = testingProvider == null,
                    onClick = {
                        vm.saveApiKeys(draftKeys)
                        showKeysDialog = false
                    }
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(enabled = testingProvider == null, onClick = { showKeysDialog = false }) { Text("Close") }
            }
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
}

@Composable
private fun KeyField(
    label: String,
    value: String,
    onChange: (String) -> Unit,
    isTesting: Boolean,
    anyTesting: Boolean,
    warningText: String? = null,
    onPaste: () -> Unit = {},
    onClear: () -> Unit = {},
    testTagPrefix: String = "key_field",
    onTest: () -> Unit
) {
    var visible by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = value,
                onValueChange = onChange,
                label = { Text(label, fontSize = 11.sp, maxLines = 1) },
                visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(onClick = { visible = !visible }, modifier = Modifier.testTag("${testTagPrefix}_visibility")) {
                        Icon(
                            imageVector = if (visible) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                            contentDescription = if (visible) "Hide key" else "Show key",
                            modifier = Modifier.size(18.dp)
                        )
                    }
                },
                singleLine = true,
                modifier = Modifier.weight(1f).testTag("${testTagPrefix}_input")
            )
            FilledTonalButton(
                onClick = onTest,
                enabled = !anyTesting && value.isNotBlank(),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.width(74.dp).height(48.dp).testTag("${testTagPrefix}_test")
            ) {
                if (isTesting) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                } else {
                    Text("Test", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                }
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            TextButton(
                onClick = onPaste,
                enabled = !anyTesting,
                modifier = Modifier.testTag("${testTagPrefix}_paste")
            ) {
                Icon(Icons.Filled.ContentPaste, contentDescription = null, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(4.dp))
                Text("Paste & Replace", fontSize = 11.sp, maxLines = 1)
            }
            if (value.isNotEmpty()) {
                TextButton(
                    onClick = onClear,
                    enabled = !anyTesting,
                    modifier = Modifier.testTag("${testTagPrefix}_clear")
                ) {
                    Icon(Icons.Filled.Close, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Clear", fontSize = 11.sp, color = StatusError, maxLines = 1)
                }
            }
        }
        warningText?.let {
            Text(it, fontSize = 11.sp, color = StatusError)
        }
    }
}
