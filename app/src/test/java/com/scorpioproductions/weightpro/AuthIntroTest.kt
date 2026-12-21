package com.scorpioproductions.weightpro

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import com.scorpioproductions.weightpro.domain.AuthCrypto
import com.scorpioproductions.weightpro.viewmodel.MainViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36]) // Pinned to 36 for Robolectric 4.16.1 compatibility
class AuthIntroTest {

    private val testDispatcher = UnconfinedTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private fun awaitVmReady(vm: MainViewModel) {
        val deadline = System.currentTimeMillis() + 5_000L
        while (!vm.state.value.initialized && System.currentTimeMillis() < deadline) {
            testDispatcher.scheduler.runCurrent()
            Thread.sleep(20)
        }
        assertTrue(vm.state.value.initialized)
    }

    @Test
    fun `first-launch intro flag persists and Favorite hero security question hashes, verifies, and resets password`() = runTest {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val vm = MainViewModel(app)
        awaitVmReady(vm)
        vm.clearAllData()
        Thread.sleep(100)

        // First-launch intro starts unseen, then marks seen
        assertFalse(vm.state.value.data.hasSeenIntro)
        vm.markIntroSeen()
        assertTrue(vm.state.value.data.hasSeenIntro)

        // Signup rejects missing/too-short favorite hero
        assertNotNull(vm.signup("Karthik", "karthik@example.com", "Secret123", ""))
        assertNotNull(vm.signup("Karthik", "karthik@example.com", "Secret123", "A"))

        // Valid signup stores salted SHA-256 hash (never plaintext)
        assertNull(vm.signup("Karthik", "karthik@example.com", "Secret123", "  Iron Man "))
        val user = vm.state.value.data.user!!
        assertEquals(AuthCrypto.FAVORITE_HERO_QUESTION, user.securityQuestion)
        assertFalse("Security answer must NEVER be stored in plaintext", user.securityAnswer!!.contains("iron", ignoreCase = true))
        assertTrue(!user.securityAnswerSalt.isNullOrBlank())

        // Logout & verify login checks favorite hero case-insensitively
        vm.logout()
        assertFalse(vm.state.value.isAuthenticated)
        assertNotNull(vm.login("karthik@example.com", "Secret123", ""))
        assertNotNull(vm.login("karthik@example.com", "Secret123", "Batman"))
        assertNull(vm.login("karthik@example.com", "Secret123", "iron man"))
        assertTrue(vm.state.value.isAuthenticated)

        // Forgot password reset via Favorite hero
        vm.logout()
        assertNotNull(vm.resetPasswordWithSecurityQuestion("karthik@example.com", "Wrong Hero", "NewPass123"))
        assertNull(vm.resetPasswordWithSecurityQuestion("karthik@example.com", "IRON   MAN", "NewPass123"))
        assertNotNull(vm.login("karthik@example.com", "Secret123", "iron man"))
        assertNull(vm.login("karthik@example.com", "NewPass123", "iron man"))

        vm.clearAllData()
        Thread.sleep(100)
    }
}
