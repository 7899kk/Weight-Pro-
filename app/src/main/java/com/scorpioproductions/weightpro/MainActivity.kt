package com.scorpioproductions.weightpro

import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.Display
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.scorpioproductions.weightpro.ui.components.AIChatFab
import com.scorpioproductions.weightpro.ui.components.FloatingBottomNav
import com.scorpioproductions.weightpro.ui.screens.AIChatScreen
import com.scorpioproductions.weightpro.ui.screens.AchievementsScreen
import com.scorpioproductions.weightpro.ui.screens.ActivityScreen
import com.scorpioproductions.weightpro.ui.screens.AnalyticsScreen
import com.scorpioproductions.weightpro.ui.screens.AuthScreen
import com.scorpioproductions.weightpro.ui.screens.BMIScreen
import com.scorpioproductions.weightpro.ui.screens.EdgeHomeScreen
import com.scorpioproductions.weightpro.ui.screens.FirebaseAiDiagnosticsScreen
import com.scorpioproductions.weightpro.ui.screens.FoodLogScreen
import com.scorpioproductions.weightpro.ui.screens.IntroWritingScreen
import com.scorpioproductions.weightpro.ui.screens.GymScreen
import com.scorpioproductions.weightpro.ui.screens.HealthConnectScreen
import com.scorpioproductions.weightpro.ui.screens.HydrationScreen
import com.scorpioproductions.weightpro.ui.screens.OnboardingScreen
import com.scorpioproductions.weightpro.ui.screens.PersonalizedTipsScreen
import com.scorpioproductions.weightpro.ui.screens.SettingsScreen
import com.scorpioproductions.weightpro.ui.screens.SleepScreen
import com.scorpioproductions.weightpro.ui.screens.SplashScreen
import com.scorpioproductions.weightpro.ui.screens.VitalsScreen
import com.scorpioproductions.weightpro.ui.screens.WeightTrackerScreen
import com.scorpioproductions.weightpro.ui.theme.WeightProTheme
import com.scorpioproductions.weightpro.viewmodel.MainViewModel

internal data class DisplayModeSpec(
    val modeId: Int,
    val physicalWidth: Int,
    val physicalHeight: Int,
    val refreshRate: Float
)

/**
 * Selects the display mode that preserves maximum physical pixel resolution (for 4K/8K crispness)
 * and picks the highest supported refresh rate at that resolution for lag-free motion.
 */
internal fun selectBestDisplayMode(modes: List<DisplayModeSpec>): Int? {
    if (modes.isEmpty()) return null
    val best = modes.maxWithOrNull(
        compareBy<DisplayModeSpec> { it.physicalWidth.toLong() * it.physicalHeight.toLong() }
            .thenBy { it.refreshRate }
    )
    return best?.modeId
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)
        enableMaxDisplayRefreshRate()
        // Must run before setContent, ViewModels, or any Firebase AI Logic call.
        configureAppCheck(this, intent)
        setContent {
            WeightProApp(
                onThemeChanged = { dark ->
                    enableEdgeToEdge(
                        statusBarStyle = if (dark) {
                            SystemBarStyle.dark(Color.TRANSPARENT)
                        } else {
                            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                        },
                        navigationBarStyle = if (dark) {
                            SystemBarStyle.dark(Color.TRANSPARENT)
                        } else {
                            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                        }
                    )
                }
            )
        }
    }

    @Suppress("DEPRECATION")
    private fun enableMaxDisplayRefreshRate() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        runCatching {
            val activeDisplay: Display? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display
            } else {
                windowManager.defaultDisplay
            }
            val modes = activeDisplay?.supportedModes?.map {
                DisplayModeSpec(
                    modeId = it.modeId,
                    physicalWidth = it.physicalWidth,
                    physicalHeight = it.physicalHeight,
                    refreshRate = it.refreshRate
                )
            }.orEmpty()
            val bestModeId = selectBestDisplayMode(modes) ?: return
            val params = window.attributes
            if (params.preferredDisplayModeId != bestModeId) {
                params.preferredDisplayModeId = bestModeId
                window.attributes = params
            }
        }
    }
}

@Composable
fun WeightProApp(
    vm: MainViewModel = viewModel(),
    onThemeChanged: (Boolean) -> Unit = {}
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    val view = LocalView.current

    DisposableEffect(state.isDarkTheme, view) {
        onThemeChanged(state.isDarkTheme)
        onDispose {}
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, vm) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                vm.checkForUpdates(manual = false, minIntervalMs = 5 * 60_000L)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(state.toastMessage) {
        val msg = state.toastMessage
        if (msg != null) {
            snackbarHostState.showSnackbar(msg)
            vm.clearMessage()
        }
    }

    WeightProTheme(darkTheme = state.isDarkTheme) {
        if (!state.initialized) {
            SplashScreen(darkTheme = state.isDarkTheme)
            return@WeightProTheme
        }

        if (!state.introDoneThisSession) {
            IntroWritingScreen(
                darkTheme = state.isDarkTheme,
                onFinished = { vm.markIntroSeen() }
            )
            return@WeightProTheme
        }

        if (!state.isAuthenticated) {
            AuthScreen(
                hasExistingAccount = state.data.account != null,
                hasSecurityQuestionConfigured = !state.data.account?.securityAnswer.isNullOrBlank(),
                onLogin = { e, p, hero -> vm.login(e, p, hero) },
                onSignup = { n, e, p, hero -> vm.signup(n, e, p, hero) },
                onResetPassword = { e, hero, np -> vm.resetPasswordWithSecurityQuestion(e, hero, np) }
            )
            return@WeightProTheme
        }

        if (!state.onboardingComplete) {
            OnboardingScreen(
                userName = state.data.user?.name ?: "",
                onComplete = { age, gender, h, w, tw, td, act, goal, diet, conds ->
                    vm.completeOnboarding(age, gender, h, w, tw, td, act, goal, diet, conds)
                }
            )
            return@WeightProTheme
        }

        val navController = rememberNavController()
        val backStackEntry by navController.currentBackStackEntryAsState()
        val currentRoute = backStackEntry?.destination?.route ?: "dashboard"
        val hideChrome = currentRoute == "ai_chat" || currentRoute == "ai_diagnostics" || currentRoute == "ai_tips"

        val navigateTop: (String) -> Unit = remember(navController, vm) {
            { route: String ->
                if (route == "food_log_scan") {
                    vm.requestPhotoScan()
                    navController.navigate("food_log") {
                        popUpTo("dashboard") { inclusive = false }
                        launchSingleTop = true
                    }
                } else {
                    navController.navigate(route) {
                        launchSingleTop = true
                    }
                }
            }
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background),
            contentAlignment = Alignment.TopCenter
        ) {
            Box(
                modifier = Modifier
                    .fillMaxHeight()
                    .widthIn(max = 840.dp)
                    .fillMaxWidth()
            ) {
                NavHost(
                    navController = navController,
                    startDestination = "dashboard",
                    enterTransition = { fadeIn(animationSpec = tween(140)) },
                    exitTransition = { fadeOut(animationSpec = tween(100)) },
                    popEnterTransition = { fadeIn(animationSpec = tween(140)) },
                    popExitTransition = { fadeOut(animationSpec = tween(100)) }
                ) {
                composable("dashboard") {
                    EdgeHomeScreen(
                        state = state,
                        onNavigate = navigateTop,
                        onDismissUpdate = { vm.dismissUpdateBanner() },
                        onOpenUpdate = { vm.openInAppUpdateDialog() }
                    )
                }
                composable("food_log") { FoodLogScreen(state, vm, onOpenSettings = { navigateTop("settings") }) }
                composable("food_log_scan") { FoodLogScreen(state, vm, autoLaunchPhoto = true, onOpenSettings = { navigateTop("settings") }) }
                composable("activity") { ActivityScreen(state, vm, onOpenGym = { navigateTop("gym") }) }
                composable("gym") { GymScreen(state, vm, onBack = { navController.popBackStack() }) }
                composable("weight_tracker") { WeightTrackerScreen(state, vm, onBack = { navController.popBackStack() }) }
                composable("hydration") { HydrationScreen(state, vm, onBack = { navController.popBackStack() }) }
                composable("sleep") { SleepScreen(state, vm, onBack = { navController.popBackStack() }) }
                composable("vitals") { VitalsScreen(state, vm, onBack = { navController.popBackStack() }) }
                composable("analytics") { AnalyticsScreen(state, navigateTop) }
                composable("bmi") { BMIScreen(state, onBack = { navController.popBackStack() }) }
                composable("achievements") { AchievementsScreen(state, onBack = { navController.popBackStack() }) }
                composable("health_connect") { HealthConnectScreen(state, vm, onBack = { navController.popBackStack() }) }
                composable("ai_chat") {
                    AIChatScreen(
                        state = state, vm = vm,
                        onBack = { navController.popBackStack() },
                        onOpenSettings = { navigateTop("settings") },
                        onOpenDiagnostics = { navigateTop("ai_diagnostics") }
                    )
                }
                composable("ai_diagnostics") {
                    FirebaseAiDiagnosticsScreen(onBack = { navController.popBackStack() })
                }
                composable("ai_tips") {
                    PersonalizedTipsScreen(
                        state = state,
                        onBack = { navController.popBackStack() },
                        onNavigate = navigateTop
                    )
                }
                composable("settings") { SettingsScreen(state, vm, navigateTop) }
            }

            if (!hideChrome) {
                AIChatFab(
                    onClick = { navigateTop("ai_chat") },
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .windowInsetsPadding(WindowInsets.navigationBars)
                        .padding(end = 18.dp, bottom = 84.dp)
                )
                FloatingBottomNav(
                    currentRoute = if (currentRoute == "food_log_scan") "food_log" else currentRoute,
                    onNavigate = { route ->
                        val active = if (currentRoute == "food_log_scan") "food_log" else currentRoute
                        if (active == route) return@FloatingBottomNav
                        if (route == "dashboard") {
                            navController.popBackStack("dashboard", inclusive = false)
                        } else {
                            navController.navigate(route) {
                                popUpTo("dashboard") { inclusive = false }
                                launchSingleTop = true
                            }
                        }
                    },
                    modifier = Modifier.align(Alignment.BottomCenter)
                )
            }

            SnackbarHost(
                hostState = snackbarHostState,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .windowInsetsPadding(WindowInsets.navigationBars)
                    .imePadding()
                    .padding(bottom = if (hideChrome) 76.dp else 90.dp)
            )
            com.scorpioproductions.weightpro.ui.components.AutoUpdateHost(vm = vm)
            }
        }
    }
}
