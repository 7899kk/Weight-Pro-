package com.scorpioproductions.weightpro.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.data.FirebaseAiTipsService
import com.scorpioproductions.weightpro.data.GymStoreData
import com.scorpioproductions.weightpro.data.PersonalizedTipsResult
import com.scorpioproductions.weightpro.data.TipFocus
import com.scorpioproductions.weightpro.data.TipsUiState
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class PersonalizedTipsScreenState(
    val selectedFocus: TipFocus = TipFocus.BALANCED,
    val uiState: TipsUiState = TipsUiState.Idle
)

class PersonalizedTipsViewModel(application: Application) : AndroidViewModel(application) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val prefs by lazy {
        application.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    private val _screenState = MutableStateFlow(PersonalizedTipsScreenState())
    val screenState: StateFlow<PersonalizedTipsScreenState> = _screenState.asStateFlow()

    init {
        loadCachedTips()
    }

    private fun loadCachedTips() {
        viewModelScope.launch {
            val cached = withContext(Dispatchers.IO) {
                val raw = prefs.getString(KEY_LAST_TIPS_JSON, null).orEmpty()
                if (raw.isBlank()) return@withContext null
                runCatching { json.decodeFromString<PersonalizedTipsResult>(raw) }.getOrNull()
            }
            if (cached != null) {
                _screenState.update {
                    it.copy(
                        selectedFocus = cached.focus,
                        uiState = TipsUiState.Success(cached)
                    )
                }
            }
        }
    }

    fun selectFocus(focus: TipFocus) {
        _screenState.update { it.copy(selectedFocus = focus) }
    }

    fun generateTips(data: AppDataSnapshot, gym: GymStoreData, focusOverride: TipFocus? = null) {
        if (_screenState.value.uiState is TipsUiState.Loading) return
        val focus = focusOverride ?: _screenState.value.selectedFocus
        _screenState.update {
            it.copy(
                selectedFocus = focus,
                uiState = TipsUiState.Loading
            )
        }
        viewModelScope.launch {
            try {
                val timestamp = SimpleDateFormat("MMM d, h:mm a", Locale.getDefault()).format(Date())
                val result = FirebaseAiTipsService.generateTips(
                    data = data,
                    gym = gym,
                    focus = focus,
                    generatedAtLabel = timestamp
                )
                result.fold(
                    onSuccess = { tipsBundle ->
                        withContext(Dispatchers.IO) {
                            runCatching {
                                prefs.edit()
                                    .putString(KEY_LAST_TIPS_JSON, json.encodeToString(tipsBundle))
                                    .apply()
                            }
                        }
                        _screenState.update { it.copy(uiState = TipsUiState.Success(tipsBundle)) }
                    },
                    onFailure = { err ->
                        _screenState.update {
                            it.copy(
                                uiState = TipsUiState.Error(
                                    err.message?.takeIf { m -> m.isNotBlank() }
                                        ?: "Could not generate personalized tips."
                                )
                            )
                        }
                    }
                )
            } catch (e: CancellationException) {
                throw e
            }
        }
    }

    companion object {
        const val PREFS_NAME = "wp_ai_tips_cache"
        private const val KEY_LAST_TIPS_JSON = "last_tips_json"
    }
}
