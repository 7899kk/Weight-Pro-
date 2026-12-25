package com.scorpioproductions.weightpro.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DataObject
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Stream
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.scorpioproductions.weightpro.AppCheckDiagnosticStatus
import com.scorpioproductions.weightpro.data.DiagnosticCheckState
import com.scorpioproductions.weightpro.data.FirebaseAiDiagnostics
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.StatusError
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.FirebaseAiDiagnosticsViewModel
import kotlinx.coroutines.delay

@Composable
fun FirebaseAiDiagnosticsScreen(
    onBack: () -> Unit,
    diagVm: FirebaseAiDiagnosticsViewModel = viewModel()
) {
    val uiState by diagVm.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var copiedBanner by remember { mutableStateOf(false) }

    val copyReport: () -> Unit = remember(context, diagVm) {
        {
            val report = diagVm.buildReportText()
            val clipboard = context.getSystemService(ClipboardManager::class.java)
            clipboard?.setPrimaryClip(ClipData.newPlainText("Firebase AI Diagnostic Report", report))
            copiedBanner = true
        }
    }

    LaunchedEffect(copiedBanner) {
        if (copiedBanner) {
            delay(2500L)
            copiedBanner = false
        }
    }

    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            diagVm.runPickedPhotoVision(uri)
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
            title = "AI Diagnostics",
            onBack = onBack,
            trailing = {
                IconButton(
                    onClick = { diagVm.refreshEnvironment() },
                    modifier = Modifier.testTag("diag_refresh_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = "Refresh environment status",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                IconButton(
                    onClick = copyReport,
                    modifier = Modifier.testTag("diag_copy_icon_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.ContentCopy,
                        contentDescription = "Copy diagnostic report",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        )

        AnimatedVisibility(visible = copiedBanner) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(StatusSuccess.copy(alpha = 0.14f))
                    .border(1.dp, StatusSuccess.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Filled.CheckCircle,
                    contentDescription = null,
                    tint = StatusSuccess,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "Diagnostic report copied (no secrets or keys included).",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }

        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item(key = "readiness") {
                ReadinessCard(
                    appCheck = uiState.appCheck,
                    isOnline = uiState.isOnline
                )
            }

            item(key = "actions") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AuroraPrimaryButton(
                        text = if (uiState.runningAll) "Running All Checks…" else "Run All Tests",
                        onClick = { diagVm.runAllChecks() },
                        enabled = !uiState.anyRunning,
                        testTag = "diag_run_all_button"
                    )
                    OutlinedButton(
                        onClick = copyReport,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .testTag("diag_copy_report_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.ContentCopy,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Copy Diagnostic Report")
                    }
                }
            }

            item(key = "ping") {
                DiagnosticCheckCard(
                    icon = Icons.Filled.Bolt,
                    title = "1. Basic Ping",
                    subtitle = "Sends \"Reply with exactly: OK\" over generateContentStream with zero API key.",
                    state = uiState.pingState,
                    onRun = { diagVm.runPing() },
                    runEnabled = !uiState.anyRunning,
                    runButtonLabel = "Run Ping",
                    runButtonTestTag = "diag_run_ping_button"
                )
            }

            item(key = "json") {
                DiagnosticCheckCard(
                    icon = Icons.Filled.DataObject,
                    title = "2. Structured JSON",
                    subtitle = "Tests Schema.obj nutrition output & validates Atwater calorie math directly.",
                    state = uiState.jsonState,
                    onRun = { diagVm.runStructuredJson() },
                    runEnabled = !uiState.anyRunning,
                    runButtonLabel = "Run JSON Check",
                    runButtonTestTag = "diag_run_json_button"
                )
            }

            item(key = "stream") {
                DiagnosticCheckCard(
                    icon = Icons.Filled.Stream,
                    title = "3. Live Streaming Prompt",
                    subtitle = "Streams real-time chunks and measures time-to-first-token (TTFT).",
                    state = uiState.streamState,
                    onRun = { diagVm.runStreamingPrompt() },
                    runEnabled = !uiState.anyRunning,
                    runButtonLabel = "Stream Response",
                    runButtonTestTag = "diag_run_stream_button",
                    extraContent = {
                        OutlinedTextField(
                            value = uiState.customPrompt,
                            onValueChange = { diagVm.updatePrompt(it) },
                            label = { Text("Test prompt") },
                            minLines = 2,
                            maxLines = 4,
                            enabled = !uiState.anyRunning,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("diag_prompt_input")
                        )
                    }
                )
            }

            item(key = "vision") {
                DiagnosticCheckCard(
                    icon = Icons.Filled.Image,
                    title = "4. Multimodal Vision",
                    subtitle = "Calls the production food-photo analyzer with a synthetic test card or your photo.",
                    state = uiState.visionState,
                    onRun = { diagVm.runSyntheticVision() },
                    runEnabled = !uiState.anyRunning,
                    runButtonLabel = "Test Card",
                    runButtonTestTag = "diag_run_synthetic_vision_button",
                    secondaryAction = {
                        OutlinedButton(
                            onClick = {
                                photoPickerLauncher.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                )
                            },
                            enabled = !uiState.anyRunning,
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("diag_pick_photo_vision_button")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Image,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("Pick Photo")
                        }
                    }
                )
            }
        }
    }
}

@Composable
private fun ReadinessCard(
    appCheck: AppCheckDiagnosticStatus?,
    isOnline: Boolean
) {
    val isReady = appCheck?.isReady == true && isOnline
    val statusColor = when {
        appCheck == null -> MaterialTheme.colorScheme.onSurfaceVariant
        appCheck.isPlaceholderConfig || !appCheck.firebaseInitialized -> StatusError
        !isOnline || (!appCheck.isDebugBuild && (!appCheck.recaptchaKeyPresent || appCheck.recaptchaKeyPendingPublish)) -> StatusWarning
        else -> StatusSuccess
    }
    val statusLabel = when {
        appCheck == null -> "Checking…"
        appCheck.isPlaceholderConfig -> "Placeholder Config"
        !appCheck.firebaseInitialized -> "Not Initialized"
        !isOnline -> "Offline"
        !appCheck.isDebugBuild && appCheck.recaptchaKeyPendingPublish -> "Key Pending"
        !appCheck.isDebugBuild && !appCheck.recaptchaKeyPresent -> "Key Missing"
        else -> "Ready"
    }

    EdgeCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(statusColor.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = if (isReady) Icons.Filled.VerifiedUser else Icons.Filled.WarningAmber,
                    contentDescription = statusLabel,
                    tint = statusColor,
                    modifier = Modifier.size(22.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Zero-API-Key Readiness",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "Firebase AI Logic (Gemini) · No GEMINI_API_KEY used",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            StatusPill(text = statusLabel, color = statusColor)
        }

        Spacer(Modifier.height(12.dp))
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)
        Spacer(Modifier.height(10.dp))

        if (appCheck != null) {
            InfoRow(
                label = "Project ID",
                value = if (appCheck.isPlaceholderConfig) "${appCheck.projectId} (placeholder)" else appCheck.projectId,
                valueColor = if (appCheck.isPlaceholderConfig) StatusError else MaterialTheme.colorScheme.onSurface
            )
            InfoRow(label = "Package", value = appCheck.packageName)
            InfoRow(
                label = "FirebaseApp",
                value = if (appCheck.firebaseInitialized) "Initialized" else "Failed",
                valueColor = if (appCheck.firebaseInitialized) StatusSuccess else StatusError
            )
            InfoRow(
                label = "Build / App Check",
                value = "${if (appCheck.isDebugBuild) "DEBUG" else "RELEASE"} · ${appCheck.providerLabel}"
            )
            InfoRow(
                label = "Provider Installed",
                value = if (appCheck.providerInstalled) "Yes" else "No",
                valueColor = if (appCheck.providerInstalled) StatusSuccess else StatusError
            )
            appCheck.initError?.takeIf { it.isNotBlank() }?.let { err ->
                InfoRow(
                    label = "App Check Init Error",
                    value = err,
                    valueColor = StatusError
                )
            }
            if (appCheck.isDebugBuild) {
                InfoRow(
                    label = "Debug Secret Stored",
                    value = if (appCheck.debugTokenStored) "Yes (hidden)" else "No (run in preview or register token)",
                    valueColor = if (appCheck.debugTokenStored) StatusSuccess else StatusWarning
                )
            } else {
                val recaptchaStatus = when {
                    !appCheck.recaptchaKeyPresent -> "Missing"
                    appCheck.recaptchaKeyPendingPublish -> "Pending publish"
                    else -> "Configured"
                }
                InfoRow(
                    label = "reCAPTCHA Key",
                    value = recaptchaStatus,
                    valueColor = if (appCheck.recaptchaKeyPresent && !appCheck.recaptchaKeyPendingPublish) StatusSuccess else StatusWarning
                )
            }
            if (appCheck.signingSha256.isNotBlank()) {
                val shortSha = appCheck.signingSha256.take(23) + "…" + appCheck.signingSha256.takeLast(11)
                InfoRow(
                    label = "Signing SHA-256",
                    value = shortSha
                )
            }
            InfoRow(
                label = "Network",
                value = if (isOnline) "Connected" else "Offline",
                valueColor = if (isOnline) StatusSuccess else StatusWarning
            )
            InfoRow(
                label = "Models",
                value = "${FirebaseAiDiagnostics.PRIMARY_MODEL} → ${FirebaseAiDiagnostics.FALLBACK_MODEL}"
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DiagnosticCheckCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    state: DiagnosticCheckState,
    onRun: () -> Unit,
    runEnabled: Boolean,
    runButtonLabel: String,
    runButtonTestTag: String,
    extraContent: (@Composable () -> Unit)? = null,
    secondaryAction: (@Composable () -> Unit)? = null
) {
    var showRawError by remember(state) { mutableStateOf(false) }

    EdgeCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(AuroraPrimary.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = AuroraPrimary,
                    modifier = Modifier.size(20.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            StateBadgeIcon(state)
        }

        if (extraContent != null) {
            Spacer(Modifier.height(10.dp))
            extraContent()
        }

        when (state) {
            DiagnosticCheckState.Idle -> Unit
            DiagnosticCheckState.Running -> {
                Spacer(Modifier.height(10.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Text(
                        text = "Contacting Firebase AI Logic…",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            is DiagnosticCheckState.Streaming -> {
                Spacer(Modifier.height(10.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    StatusPill(text = "Streaming", color = AuroraPrimary)
                    StatusPill(text = "${state.chunkCount} chunks", color = MaterialTheme.colorScheme.primary)
                    StatusPill(text = "${state.elapsedMs} ms", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Spacer(Modifier.height(8.dp))
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = state.partialText,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }
            is DiagnosticCheckState.Passed -> {
                Spacer(Modifier.height(10.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    StatusPill(text = "PASS", color = StatusSuccess)
                    StatusPill(text = state.modelUsed, color = AuroraPrimary)
                    StatusPill(text = "${state.latencyMs} ms", color = MaterialTheme.colorScheme.primary)
                    state.ttftMs?.let {
                        StatusPill(text = "TTFT ${it} ms", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (state.chunkCount > 0) {
                        StatusPill(
                            text = "${state.chunkCount} chunk${if (state.chunkCount == 1) "" else "s"}",
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Spacer(Modifier.height(8.dp))
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = StatusSuccess.copy(alpha = 0.10f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, StatusSuccess.copy(alpha = 0.28f), RoundedCornerShape(12.dp))
                ) {
                    Column(modifier = Modifier.padding(10.dp)) {
                        Text(
                            text = state.summary,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        if (state.detail.isNotBlank()) {
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = state.detail,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
            is DiagnosticCheckState.Failed -> {
                Spacer(Modifier.height(10.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    StatusPill(text = "FAIL", color = StatusError)
                    StatusPill(text = state.category.label, color = StatusWarning)
                    if (state.latencyMs > 0L) {
                        StatusPill(text = "${state.latencyMs} ms", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (state.modelAttempted.isNotBlank()) {
                        StatusPill(text = state.modelAttempted, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = StatusError.copy(alpha = 0.10f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, StatusError.copy(alpha = 0.28f), RoundedCornerShape(12.dp))
                ) {
                    Column(modifier = Modifier.padding(10.dp)) {
                        Text(
                            text = state.category.guidance,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Spacer(Modifier.height(6.dp))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { showRawError = !showRawError }
                                .padding(horizontal = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = if (showRawError) "Hide error details" else "Show error details",
                                style = MaterialTheme.typography.labelMedium,
                                color = StatusError,
                                fontWeight = FontWeight.Medium
                            )
                            Icon(
                                imageVector = if (showRawError) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                contentDescription = if (showRawError) "Collapse details" else "Expand details",
                                tint = StatusError,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                        AnimatedVisibility(visible = showRawError) {
                            Text(
                                text = state.message,
                                style = MaterialTheme.typography.bodySmall.copy(
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 11.sp
                                ),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(top = 4.dp)
                            )
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(12.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            FilledTonalButton(
                onClick = onRun,
                enabled = runEnabled,
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag(runButtonTestTag)
            ) {
                Icon(
                    imageVector = Icons.Filled.PlayArrow,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(4.dp))
                Text(runButtonLabel)
            }
            secondaryAction?.invoke()
        }
    }
}

@Composable
private fun StateBadgeIcon(state: DiagnosticCheckState) {
    when (state) {
        DiagnosticCheckState.Idle -> Icon(
            imageVector = Icons.Filled.RadioButtonUnchecked,
            contentDescription = "Not run",
            tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
            modifier = Modifier.size(22.dp)
        )
        DiagnosticCheckState.Running, is DiagnosticCheckState.Streaming -> CircularProgressIndicator(
            modifier = Modifier.size(20.dp),
            strokeWidth = 2.dp,
            color = MaterialTheme.colorScheme.primary
        )
        is DiagnosticCheckState.Passed -> Icon(
            imageVector = Icons.Filled.CheckCircle,
            contentDescription = "Passed",
            tint = StatusSuccess,
            modifier = Modifier.size(22.dp)
        )
        is DiagnosticCheckState.Failed -> Icon(
            imageVector = Icons.Filled.ErrorOutline,
            contentDescription = "Failed",
            tint = StatusError,
            modifier = Modifier.size(22.dp)
        )
    }
}

@Composable
private fun InfoRow(
    label: String,
    value: String,
    valueColor: Color = MaterialTheme.colorScheme.onSurface
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 3.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(end = 12.dp)
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.Medium,
            color = valueColor,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false)
        )
    }
}

@Composable
private fun StatusPill(text: String, color: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(color.copy(alpha = 0.14f))
            .border(1.dp, color.copy(alpha = 0.30f), RoundedCornerShape(50))
            .padding(horizontal = 8.dp, vertical = 3.dp)
    ) {
        Text(
            text = text,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            color = color,
            maxLines = 1
        )
    }
}
