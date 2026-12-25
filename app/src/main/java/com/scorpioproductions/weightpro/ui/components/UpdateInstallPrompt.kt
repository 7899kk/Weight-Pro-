package com.scorpioproductions.weightpro.ui.components

import android.widget.Toast
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.scorpioproductions.weightpro.BuildConfig
import com.scorpioproductions.weightpro.data.AppUpdater
import com.scorpioproductions.weightpro.data.NetworkServices
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlinx.coroutines.launch
import java.io.File

/**
 * In-app auto update host. Shown once the GitHub check finds a newer build.
 * The app downloads the release APK itself and opens the Android installer,
 * so the user never leaves the app to download an APK by hand.
 */
@Composable
fun AutoUpdateHost(vm: MainViewModel) {
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val update = state.availableUpdate
    val ready = state.initialized && state.isAuthenticated && state.onboardingComplete
    val shouldShow = ready && update != null && (state.showInAppUpdateDialog || !state.updateBannerDismissed)
    if (shouldShow && update != null) {
        UpdateInstallPrompt(
            update = update,
            onLater = { vm.dismissUpdateBanner() },
            onOpenInBrowser = { vm.openUpdateDownload(context, update) }
        )
    }
}

@Composable
fun UpdateInstallPrompt(
    update: NetworkServices.AppUpdateInfo?,
    onLater: () -> Unit = {},
    onOpenInBrowser: (() -> Unit)? = null
) {
    if (update == null) return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val tag = update.tagName
    var downloading by remember(tag) { mutableStateOf(false) }
    var progress by remember(tag) { mutableStateOf(0) }
    var readyApk by remember(tag) { mutableStateOf<File?>(null) }
    var error by remember(tag) { mutableStateOf<String?>(null) }

    fun install(file: File) {
        error = null
        when (val result = AppUpdater.install(context, file)) {
            is AppUpdater.InstallResult.Started -> Unit
            is AppUpdater.InstallResult.NeedsPermission -> {
                val msg = if (result.openedSettings) {
                    "Allow installs from Weight Pro in Settings, then tap Install again."
                } else {
                    "Allow installs for Weight Pro in Settings, then tap Install again."
                }
                Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
            }
            is AppUpdater.InstallResult.Failure -> error = result.message
        }
    }

    fun startDownload() {
        val url = update.apkAssetUrl
        if (url.isNullOrBlank()) {
            error = "The newest GitHub release has no APK file yet. Wait for the build to finish."
            return
        }
        error = null
        progress = 0
        downloading = true
        scope.launch {
            val result = AppUpdater.download(context, url) { percent -> progress = percent }
            downloading = false
            when (result) {
                is AppUpdater.DownloadResult.Success -> {
                    readyApk = result.file
                    install(result.file)
                }
                is AppUpdater.DownloadResult.Failure -> error = result.message
            }
        }
    }

    val currentLabel = if (BuildConfig.BUILD_NUMBER > 0) {
        "v${BuildConfig.VERSION_NAME} (build ${BuildConfig.BUILD_NUMBER})"
    } else {
        "v${BuildConfig.VERSION_NAME}"
    }

    AlertDialog(
        onDismissRequest = { if (!downloading) onLater() },
        modifier = Modifier.testTag("update_install_dialog"),
        title = { Text("Update to v${update.versionLabel}") },
        text = {
            Column {
                Text(
                    text = if (readyApk != null) {
                        "Update downloaded. Tap Install and Android will update the app in place."
                    } else {
                        "A newer build is on GitHub. Install it here, in the app. Your data stays on this phone."
                    },
                    style = MaterialTheme.typography.bodyMedium
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Installed now: $currentLabel",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (downloading) {
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Downloading... $progress%",
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { progress / 100f },
                        modifier = Modifier.fillMaxWidth().testTag("update_install_progress")
                    )
                }
                val message = error
                if (message != null) {
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = message,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                    if (onOpenInBrowser != null) {
                        TextButton(
                            onClick = onOpenInBrowser,
                            modifier = Modifier.testTag("update_install_browser")
                        ) {
                            Text("Open in browser")
                        }
                    }
                }
            }
        },
        confirmButton = {
            val file = readyApk
            when {
                downloading -> TextButton(onClick = {}, enabled = false, modifier = Modifier.testTag("update_install_confirm")) { Text("Downloading...") }
                file != null -> TextButton(onClick = { install(file) }, modifier = Modifier.testTag("update_install_confirm")) { Text("Install") }
                error != null -> TextButton(onClick = { startDownload() }, modifier = Modifier.testTag("update_install_confirm")) { Text("Retry download") }
                else -> TextButton(onClick = { startDownload() }, modifier = Modifier.testTag("update_install_confirm")) { Text("Download & install") }
            }
        },
        dismissButton = {
            TextButton(
                onClick = { if (!downloading) onLater() },
                enabled = !downloading,
                modifier = Modifier.testTag("update_install_later")
            ) {
                Text("Later")
            }
        }
    )
}
