package com.scorpioproductions.weightpro.viewmodel

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.scorpioproductions.weightpro.AppCheckDiagnosticStatus
import com.scorpioproductions.weightpro.data.AppRepository
import com.scorpioproductions.weightpro.data.DiagnosticCheckState
import com.scorpioproductions.weightpro.data.DiagnosticErrorCategory
import com.scorpioproductions.weightpro.data.FirebaseAiDiagnostics
import com.scorpioproductions.weightpro.inspectAppCheckStatus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class DiagnosticsUiState(
    val appCheck: AppCheckDiagnosticStatus? = null,
    val isOnline: Boolean = true,
    val customPrompt: String = "Give one practical 10-word hydration tip for Indian summers.",
    val pingState: DiagnosticCheckState = DiagnosticCheckState.Idle,
    val jsonState: DiagnosticCheckState = DiagnosticCheckState.Idle,
    val streamState: DiagnosticCheckState = DiagnosticCheckState.Idle,
    val visionState: DiagnosticCheckState = DiagnosticCheckState.Idle,
    val runningAll: Boolean = false
) {
    val anyRunning: Boolean
        get() = runningAll ||
            pingState is DiagnosticCheckState.Running || pingState is DiagnosticCheckState.Streaming ||
            jsonState is DiagnosticCheckState.Running || jsonState is DiagnosticCheckState.Streaming ||
            streamState is DiagnosticCheckState.Running || streamState is DiagnosticCheckState.Streaming ||
            visionState is DiagnosticCheckState.Running || visionState is DiagnosticCheckState.Streaming
}

class FirebaseAiDiagnosticsViewModel(application: Application) : AndroidViewModel(application) {
    private val repo = AppRepository(application.applicationContext)
    private val _uiState = MutableStateFlow(DiagnosticsUiState())
    val uiState: StateFlow<DiagnosticsUiState> = _uiState.asStateFlow()

    init {
        refreshEnvironment()
    }

    fun refreshEnvironment() {
        val ctx = getApplication<Application>().applicationContext
        _uiState.update {
            it.copy(
                appCheck = inspectAppCheckStatus(ctx),
                isOnline = FirebaseAiDiagnostics.isNetworkConnected(ctx)
            )
        }
    }

    fun updatePrompt(value: String) {
        _uiState.update { it.copy(customPrompt = value) }
    }

    private fun preflightFailure(): DiagnosticCheckState.Failed? {
        val st = _uiState.value
        val env = st.appCheck
        return when {
            env != null && env.isPlaceholderConfig -> DiagnosticCheckState.Failed(
                category = DiagnosticErrorCategory.PLACEHOLDER_CONFIG,
                message = "Loaded project '${env.projectId}' is a placeholder. Add the real app/google-services.json and rebuild.",
                latencyMs = 0L
            )
            !st.isOnline -> DiagnosticCheckState.Failed(
                category = DiagnosticErrorCategory.OFFLINE,
                message = "No active internet connection detected.",
                latencyMs = 0L
            )
            else -> null
        }
    }

    fun runPing() {
        if (_uiState.value.anyRunning) return
        viewModelScope.launch {
            refreshEnvironment()
            preflightFailure()?.let { err ->
                _uiState.update { it.copy(pingState = err) }
                return@launch
            }
            _uiState.update { it.copy(pingState = DiagnosticCheckState.Running) }
            val result = FirebaseAiDiagnostics.runPingCheck()
            _uiState.update { it.copy(pingState = result) }
        }
    }

    fun runStructuredJson() {
        if (_uiState.value.anyRunning) return
        viewModelScope.launch {
            refreshEnvironment()
            preflightFailure()?.let { err ->
                _uiState.update { it.copy(jsonState = err) }
                return@launch
            }
            _uiState.update { it.copy(jsonState = DiagnosticCheckState.Running) }
            val result = FirebaseAiDiagnostics.runStructuredJsonCheck()
            _uiState.update { it.copy(jsonState = result) }
        }
    }

    fun runStreamingPrompt() {
        if (_uiState.value.anyRunning) return
        viewModelScope.launch {
            refreshEnvironment()
            preflightFailure()?.let { err ->
                _uiState.update { it.copy(streamState = err) }
                return@launch
            }
            _uiState.update { it.copy(streamState = DiagnosticCheckState.Running) }
            val result = FirebaseAiDiagnostics.runStreamingPromptCheck(_uiState.value.customPrompt) { partial ->
                _uiState.update { it.copy(streamState = partial) }
            }
            _uiState.update { it.copy(streamState = result) }
        }
    }

    fun runSyntheticVision() {
        if (_uiState.value.anyRunning) return
        viewModelScope.launch {
            refreshEnvironment()
            preflightFailure()?.let { err ->
                _uiState.update { it.copy(visionState = err) }
                return@launch
            }
            _uiState.update { it.copy(visionState = DiagnosticCheckState.Running) }
            val bmp = FirebaseAiDiagnostics.createSyntheticTestBitmap()
            val result = try {
                FirebaseAiDiagnostics.runVisionCheck(bmp, isSyntheticNonFood = true)
            } finally {
                if (!bmp.isRecycled) bmp.recycle()
            }
            _uiState.update { it.copy(visionState = result) }
        }
    }

    fun runPickedPhotoVision(uri: Uri) {
        if (_uiState.value.anyRunning) return
        viewModelScope.launch {
            refreshEnvironment()
            preflightFailure()?.let { err ->
                _uiState.update { it.copy(visionState = err) }
                return@launch
            }
            _uiState.update { it.copy(visionState = DiagnosticCheckState.Running) }
            val bmp = repo.decodePreviewBitmap(uri, 1024)
            if (bmp == null) {
                _uiState.update {
                    it.copy(
                        visionState = DiagnosticCheckState.Failed(
                            DiagnosticErrorCategory.OTHER,
                            "Could not decode the selected image.",
                            0L
                        )
                    )
                }
                return@launch
            }
            val result = try {
                FirebaseAiDiagnostics.runVisionCheck(bmp, isSyntheticNonFood = false)
            } finally {
                if (!bmp.isRecycled) bmp.recycle()
            }
            _uiState.update { it.copy(visionState = result) }
        }
    }

    fun runAllChecks() {
        if (_uiState.value.anyRunning) return
        viewModelScope.launch {
            refreshEnvironment()
            preflightFailure()?.let { err ->
                _uiState.update {
                    it.copy(
                        pingState = err,
                        jsonState = err,
                        streamState = err,
                        visionState = err
                    )
                }
                return@launch
            }
            _uiState.update {
                it.copy(
                    runningAll = true,
                    pingState = DiagnosticCheckState.Running,
                    jsonState = DiagnosticCheckState.Idle,
                    streamState = DiagnosticCheckState.Idle,
                    visionState = DiagnosticCheckState.Idle
                )
            }
            try {
                val pingRes = FirebaseAiDiagnostics.runPingCheck()
                _uiState.update { it.copy(pingState = pingRes, jsonState = DiagnosticCheckState.Running) }

                val jsonRes = FirebaseAiDiagnostics.runStructuredJsonCheck()
                _uiState.update { it.copy(jsonState = jsonRes, streamState = DiagnosticCheckState.Running) }

                val streamRes = FirebaseAiDiagnostics.runStreamingPromptCheck(_uiState.value.customPrompt) { partial ->
                    _uiState.update { it.copy(streamState = partial) }
                }
                _uiState.update { it.copy(streamState = streamRes, visionState = DiagnosticCheckState.Running) }

                val bmp = FirebaseAiDiagnostics.createSyntheticTestBitmap()
                val visionRes = try {
                    FirebaseAiDiagnostics.runVisionCheck(bmp, isSyntheticNonFood = true)
                } finally {
                    if (!bmp.isRecycled) bmp.recycle()
                }
                _uiState.update { it.copy(visionState = visionRes) }
            } catch (e: CancellationException) {
                throw e
            } finally {
                _uiState.update { it.copy(runningAll = false) }
            }
        }
    }

    fun buildReportText(): String {
        val st = _uiState.value
        val appCheck = st.appCheck ?: inspectAppCheckStatus(getApplication<Application>().applicationContext)
        return FirebaseAiDiagnostics.formatDiagnosticReport(
            appCheck = appCheck,
            online = st.isOnline,
            ping = st.pingState,
            json = st.jsonState,
            stream = st.streamState,
            vision = st.visionState
        )
    }
}
