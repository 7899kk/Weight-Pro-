package com.scorpioproductions.weightpro

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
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
import com.scorpioproductions.weightpro.ui.screens.FoodLogScreen
import com.scorpioproductions.weightpro.ui.screens.GymScreen
import com.scorpioproductions.weightpro.ui.screens.HealthConnectScreen
import com.scorpioproductions.weightpro.ui.screens.HydrationScreen
import com.scorpioproductions.weightpro.ui.screens.OnboardingScreen
import com.scorpioproductions.weightpro.ui.screens.SettingsScreen
import com.scorpioproductions.weightpro.ui.screens.SleepScreen
import com.scorpioproductions.weightpro.ui.screens.SplashScreen
import com.scorpioproductions.weightpro.ui.screens.VitalsScreen
import com.scorpioproductions.weightpro.ui.screens.WeightTrackerScreen
import com.scorpioproductions.weightpro.ui.theme.WeightProTheme
import com.scorpioproductions.weightpro.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent {
            WeightProApp()
        }
    }
}

@Composable
fun WeightProApp(vm: MainViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(state.toastMessage) {
        val msg = state.toastMessage
        if (msg != null) {
            snackbarHostState.showSnackbar(msg)
            vm.clearMessage()
        }
    }

    WeightProTheme(darkTheme = state.isDarkTheme) {
        if (!state.initialized || !state.splashDone) {
            SplashScreen()
            return@WeightProTheme
        }

        if (!state.isAuthenticated) {
            AuthScreen(
                hasExistingAccount = state.data.account != null,
                onLogin = { e, p -> vm.login(e, p) },
                onSignup = { n, e, p -> vm.signup(n, e, p) },
                onTryDemo = { vm.loadDemoData() }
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
        val hideChrome = currentRoute == "ai_chat"

        val navigateTop: (String) -> Unit = { route ->
            navController.navigate(route) {
                launchSingleTop = true
            }
        }

        Box(modifier = Modifier.fillMaxSize()) {
            NavHost(navController = navController, startDestination = "dashboard") {
                composable("dashboard") { EdgeHomeScreen(state, navigateTop) }
                composable("food_log") { FoodLogScreen(state, vm) }
                composable("food_log_scan") { FoodLogScreen(state, vm, autoLaunchPhoto = true) }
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
                        onOpenSettings = { navigateTop("settings") }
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
                        navController.navigate(route) {
                            popUpTo("dashboard") { saveState = true }
                            launchSingleTop = true
                            restoreState = true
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
        }
    }
}
