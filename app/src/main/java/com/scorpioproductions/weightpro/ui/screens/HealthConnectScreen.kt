package com.scorpioproductions.weightpro.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.HealthAndSafety
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.scorpioproductions.weightpro.data.HealthConnectManager
import com.scorpioproductions.weightpro.ui.components.AuroraPrimaryButton
import com.scorpioproductions.weightpro.ui.components.EdgeCard
import com.scorpioproductions.weightpro.ui.components.EdgeTopBar
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.RingSleep
import com.scorpioproductions.weightpro.ui.theme.StatusSuccess
import com.scorpioproductions.weightpro.ui.theme.StatusWarning
import com.scorpioproductions.weightpro.viewmodel.AppUiState
import com.scorpioproductions.weightpro.viewmodel.MainViewModel

/**
 * Easy 1-tap Android Health Connect setup, permission overview, auto-sync toggle,
 * and live two-way sync screen.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HealthConnectScreen(
    state: AppUiState,
    vm: MainViewModel,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val permissions = remember { HealthConnectManager.allPermissions() }
    val permissionItems = remember { HealthConnectManager.permissionItems() }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = HealthConnectManager.requestPermissionsContract()
    ) { granted ->
        vm.onHealthConnectPermissionsResult(granted)
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    LaunchedEffect(Unit) {
        vm.refreshHealthConnectStatus()
    }
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                vm.refreshHealthConnectStatus()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val avail = state.hcAvailability
    val connected = state.hcConnected
    val grantedCount = state.hcGrantedPermissions.size
    val totalCount = permissions.size.coerceAtLeast(1)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        EdgeTopBar("Health Connect", onBack = onBack)
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Hero connection status card
            EdgeCard(padding = 18.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val badgeColor = when {
                        connected -> StatusSuccess
                        avail == HealthConnectManager.Availability.AVAILABLE -> AuroraSoftViolet
                        else -> StatusWarning
                    }
                    Box(
                        modifier = Modifier
                            .size(50.dp)
                            .clip(CircleShape)
                            .background(badgeColor.copy(alpha = 0.16f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = if (connected) Icons.Filled.CheckCircle else Icons.Filled.HealthAndSafety,
                            contentDescription = null,
                            tint = badgeColor,
                            modifier = Modifier.size(28.dp)
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(
                            text = when {
                                connected -> "Connected to Health Connect"
                                avail == HealthConnectManager.Availability.AVAILABLE -> "Ready to Connect"
                                avail == HealthConnectManager.Availability.NEEDS_INSTALL_OR_UPDATE -> "Update / Install Required"
                                else -> "Not Available on Device"
                            },
                            style = MaterialTheme.typography.titleMedium
                        )
                        Text(
                            text = when {
                                connected -> "$grantedCount of $totalCount permissions granted"
                                avail == HealthConnectManager.Availability.AVAILABLE -> "Tap once to link steps, workouts, sleep & vitals"
                                avail == HealthConnectManager.Availability.NEEDS_INSTALL_OR_UPDATE -> "Install Health Connect from Google Play"
                                else -> "Requires Android 9+ with Health Connect support"
                            },
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                Spacer(Modifier.height(14.dp))

                when (avail) {
                    HealthConnectManager.Availability.AVAILABLE -> {
                        if (!connected) {
                            AuroraPrimaryButton(
                                text = "Connect Health Connect",
                                onClick = {
                                    if (permissions.isNotEmpty()) {
                                        permissionLauncher.launch(permissions)
                                    }
                                },
                                testTag = "hc_connect_button"
                            )
                        } else {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                AuroraPrimaryButton(
                                    text = if (state.hcSyncing) "Syncing..." else "Sync Now",
                                    enabled = !state.hcSyncing,
                                    onClick = { vm.syncHealthConnect() },
                                    modifier = Modifier.weight(1f),
                                    testTag = "hc_sync_button"
                                )
                                OutlinedButton(
                                    onClick = {
                                        if (permissions.isNotEmpty()) {
                                            permissionLauncher.launch(permissions)
                                        }
                                    },
                                    modifier = Modifier
                                        .height(52.dp)
                                        .testTag("hc_permissions_button"),
                                    shape = RoundedCornerShape(16.dp)
                                ) {
                                    Text("Permissions", fontSize = 12.sp)
                                }
                            }
                        }
                    }

                    HealthConnectManager.Availability.NEEDS_INSTALL_OR_UPDATE -> {
                        AuroraPrimaryButton(
                            text = "Install / Update Health Connect",
                            onClick = {
                                runCatching { context.startActivity(HealthConnectManager.openInstallOrUpdateIntent(context)) }
                                    .onFailure { vm.showMessage("Open Google Play Store and search for Health Connect.") }
                            },
                            testTag = "hc_install_button"
                        )
                    }

                    HealthConnectManager.Availability.UNAVAILABLE -> {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(StatusWarning.copy(alpha = 0.12f))
                                .padding(12.dp)
                        ) {
                            Text(
                                "This device doesn't currently expose Health Connect (common on older Android versions or emulators without Play Services). All manual logs, gym calories, and charts still work offline.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = StatusWarning
                            )
                        }
                    }
                }

                if (state.hcSyncing) {
                    Spacer(Modifier.height(10.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp, color = AuroraPrimary)
                        Spacer(Modifier.width(8.dp))
                        Text("Syncing steps, workouts, sleep & vitals...", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }

                val lastMsg = state.hcLastSyncMessage
                val lastAt = state.data.healthConnectStatus.lastSyncAt
                if (!lastMsg.isNullOrBlank() || !lastAt.isNullOrBlank()) {
                    val lowerMsg = lastMsg.orEmpty().lowercase()
                    val isWarningOrError = listOf("could not", "no health connect", "not installed", "unavailable", "warning:", "failed", "requires android")
                        .any { it in lowerMsg }
                    val bannerBg = if (isWarningOrError) StatusWarning.copy(alpha = 0.14f) else MaterialTheme.colorScheme.primary.copy(alpha = 0.10f)
                    val bannerTint = if (isWarningOrError) StatusWarning else MaterialTheme.colorScheme.primary
                    Spacer(Modifier.height(10.dp))
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(bannerBg)
                            .padding(10.dp)
                    ) {
                        Column {
                            lastMsg?.let {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Filled.Sync, null, tint = bannerTint, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text(it, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface)
                                }
                            }
                            lastAt?.let {
                                Text("Last sync: ${it.take(16).replace('T', ' ')}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }

            // Auto-sync toggle
            EdgeCard(padding = 14.dp) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("Auto-sync workouts & logs", style = MaterialTheme.typography.titleSmall)
                        Text(
                            "Automatically pushes gym sessions, calories burned, cardio, water & weight to Health Connect.",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    Switch(
                        checked = state.data.healthConnectStatus.syncEnabled,
                        enabled = connected,
                        onCheckedChange = { vm.setHealthConnectAutoSync(it) },
                        modifier = Modifier.testTag("hc_autosync_switch")
                    )
                }
                Spacer(Modifier.height(10.dp))
                HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                Spacer(Modifier.height(10.dp))
                OutlinedButton(
                    onClick = {
                        runCatching { context.startActivity(HealthConnectManager.openHealthConnectSettingsIntent(context)) }
                            .onFailure { vm.showMessage("Open Android Settings → Security & Privacy → Health Connect.") }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .testTag("hc_manage_settings_button"),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Icon(Icons.AutoMirrored.Filled.OpenInNew, null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Manage in Health Connect Settings", fontSize = 12.sp)
                }
            }

            // Permissions checklist
            if (permissionItems.isNotEmpty()) {
                EdgeCard(padding = 14.dp) {
                    Text("Data Types ($grantedCount/$totalCount granted)", style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(8.dp))
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        permissionItems.forEach { item ->
                            val isGranted = item.permission in state.hcGrantedPermissions
                            val bg = if (isGranted) StatusSuccess.copy(alpha = 0.14f) else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.06f)
                            val fg = if (isGranted) RingSleep else MaterialTheme.colorScheme.onSurfaceVariant
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(bg)
                                    .border(1.dp, if (isGranted) StatusSuccess.copy(alpha = 0.3f) else Color.Transparent, RoundedCornerShape(50))
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (isGranted) {
                                    Icon(Icons.Filled.CheckCircle, null, tint = fg, modifier = Modifier.size(12.dp))
                                    Spacer(Modifier.width(4.dp))
                                }
                                Text(item.label, fontSize = 11.sp, color = fg, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                }
            }

            // Zero fabrication / privacy note
            EdgeCard(padding = 14.dp) {
                Text("Privacy & Deduplication", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
                Text(
                    "Weight Pro uses deterministic record IDs with increasing versions when writing workouts, steps, sleep, water, and weight so syncing twice updates records cleanly without creating duplicates. Steps are aggregated across your phone and watch automatically, and health records stay on your device unless you export a backup or ask the built-in AI Coach / Food Scanner (powered by Gemini via Firebase AI Logic with optional backup keys in Settings).",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Spacer(Modifier.height(110.dp))
        }
    }
}
