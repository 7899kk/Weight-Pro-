package com.scorpioproductions.weightpro.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.scorpioproductions.weightpro.data.ApiKeys
import com.scorpioproductions.weightpro.data.AppDataSnapshot
import com.scorpioproductions.weightpro.data.FirebaseAiTipsService
import com.scorpioproductions.weightpro.data.GymStoreData
import com.scorpioproductions.weightpro.data.NetworkServices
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

    fun generateTips(
        data: AppDataSnapshot,
        gym: GymStoreData,
        focusOverride: TipFocus? = null,
        savedKeys: ApiKeys = ApiKeys()
    ) {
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
                val result: Result<PersonalizedTipsResult> = if (savedKeys.hasAnyKey()) {
                    val userPrompt = FirebaseAiTipsService.buildUserLogsContext(data, gym, focus)
                    val sysPrompt = """
                        You are an evidence-based fitness and weight-management coach inside the Weight Pro Android app.
                        Analyze ONLY the provided user logs. Never fabricate data or give medical diagnoses.
                        Generate 3 to 5 concise, actionable tips. Return ONLY a valid JSON object matching:
                        {"headline":"short headline","summary":"1-2 sentence overview","tips":[{"title":"short title","body":"1-2 practical sentences","category":"nutrition|workout|weight|hydration|recovery","priority":"high|medium|low","metricHighlight":"exact stat from logs or empty","actionLabel":"short button text","actionRoute":"food_log|gym|activity|weight_tracker|hydration|sleep|vitals|ai_chat"}],"disclaimer":"For general wellness and fitness guidance only — not medical advice."}
                    """.trimIndent()
                    when (val keyRes = NetworkServices.generateJsonWithKeys(savedKeys, sysPrompt, userPrompt)) {
                        is NetworkServices.AiResult.Success -> {
                            FirebaseAiTipsService.parseTipsResponse(
                                rawJson = keyRes.data,
                                focus = focus,
                                modelUsed = keyRes.provider,
                                generatedAtLabel = timestamp
                            )
                        }
                        is NetworkServices.AiResult.Error -> {
                            if (NetworkServices.sanitizeApiKey(savedKeys.geminiApiKey).isNotEmpty()) {
                                Result.failure(IllegalStateException(keyRes.message))
                            } else {
                                val fbRes = kotlinx.coroutines.withTimeoutOrNull(12_000L) {
                                    FirebaseAiTipsService.generateTips(
                                        data = data,
                                        gym = gym,
                                        focus = focus,
                                        generatedAtLabel = timestamp
                                    )
                                } ?: Result.failure(IllegalStateException("Built-in Gemini timed out."))
                                if (fbRes.isSuccess) fbRes
                                else Result.failure(
                                    IllegalStateException("${keyRes.message} | Built-in Gemini: ${fbRes.exceptionOrNull()?.message.orEmpty()}")
                                )
                            }
                        }
                    }
                } else {
                    FirebaseAiTipsService.generateTips(
                        data = data,
                        gym = gym,
                        focus = focus,
                        generatedAtLabel = timestamp
                    )
                }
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
