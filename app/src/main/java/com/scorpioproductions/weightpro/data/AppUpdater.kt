package com.scorpioproductions.weightpro.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.scorpioproductions.weightpro.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipFile

/**
 * Downloads the newest GitHub release APK and hands it to the Android package installer.
 *
 * The APK is written to cacheDir/updates and shared through the FileProvider declared in
 * AndroidManifest.xml (authority "${applicationId}.fileprovider" + @xml/update_paths).
 * Android upgrades the app in place because every CI build is signed with the same release key.
 */
object AppUpdater {

    const val FILE_PROVIDER_AUTHORITY_SUFFIX = ".fileprovider"
    private const val MIN_APK_BYTES = 1_000_000L
    private const val MAX_REDIRECTS = 5

    sealed interface DownloadResult {
        data class Success(val file: File) : DownloadResult
        data class Failure(val message: String) : DownloadResult
    }

    sealed interface InstallResult {
        object Started : InstallResult
        data class NeedsPermission(val openedSettings: Boolean) : InstallResult
        data class Failure(val message: String) : InstallResult
    }

    private fun updatesDir(context: Context): File = File(context.cacheDir, "updates")

    fun clearCache(context: Context) {
        runCatching { updatesDir(context).deleteRecursively() }
    }

    internal fun isTrustedInitialUrl(url: String): Boolean {
        val parsed = runCatching { URL(url) }.getOrNull() ?: return false
        return parsed.protocol.equals("https", ignoreCase = true) &&
            parsed.host.equals("github.com", ignoreCase = true) &&
            parsed.path.startsWith("/7899kk/Weight-Pro-/releases/download/")
    }

    internal fun isTrustedRedirectUrl(url: URL): Boolean {
        if (!url.protocol.equals("https", ignoreCase = true)) return false
        val host = url.host.lowercase()
        return host == "github.com" || host.endsWith(".githubusercontent.com")
    }

    suspend fun download(
        context: Context,
        url: String,
        onProgress: (Int) -> Unit = {}
    ): DownloadResult = withContext(Dispatchers.IO) {
        if (!isTrustedInitialUrl(url)) {
            return@withContext DownloadResult.Failure("Blocked untrusted update URL.")
        }
        val dir = updatesDir(context)
        if (!dir.exists() && !dir.mkdirs()) {
            return@withContext DownloadResult.Failure("No free space to save the update.")
        }
        val target = File(dir, "weightpro-update.apk")
        try {
            if (target.exists() && !target.delete()) {
                return@withContext DownloadResult.Failure("Cannot replace the old update file. Free some storage and retry.")
            }
            val conn = openFollowingRedirects(url)
                ?: return@withContext DownloadResult.Failure("Download failed or redirected to an untrusted host. Try again.")
            val code = conn.responseCode
            if (code !in 200..299) {
                conn.disconnect()
                return@withContext DownloadResult.Failure("Download failed (HTTP $code). Try again in a minute.")
            }
            val total = conn.contentLengthLong
            var written = 0L
            var lastPercent = -1
            conn.inputStream.use { input ->
                target.outputStream().use { output ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        output.write(buffer, 0, read)
                        written += read
                        if (total > 0) {
                            val percent = ((written * 100) / total).toInt().coerceIn(0, 100)
                            if (percent != lastPercent) {
                                lastPercent = percent
                                withContext(Dispatchers.Main) { onProgress(percent) }
                            }
                        }
                    }
                    output.flush()
                }
            }
            conn.disconnect()
            if (target.length() < MIN_APK_BYTES) {
                target.delete()
                return@withContext DownloadResult.Failure("Downloaded file is too small to be the app. Try again.")
            }
            if (!isApkZip(target)) {
                target.delete()
                return@withContext DownloadResult.Failure("Downloaded file is not a valid APK. Try again.")
            }
            withContext(Dispatchers.Main) { onProgress(100) }
            DownloadResult.Success(target)
        } catch (t: Throwable) {
            runCatching { target.delete() }
            DownloadResult.Failure(t.message ?: "Download failed. Check your internet and retry.")
        }
    }

    private fun openFollowingRedirects(url: String): HttpURLConnection? {
        var current = URL(url)
        var redirects = 0
        while (redirects <= MAX_REDIRECTS) {
            if (!isTrustedRedirectUrl(current)) return null
            val conn = (current.openConnection() as HttpURLConnection).apply {
                connectTimeout = 20_000
                readTimeout = 30_000
                instanceFollowRedirects = false
                requestMethod = "GET"
                setRequestProperty("User-Agent", "WeightPro-Android/${BuildConfig.VERSION_NAME}")
                setRequestProperty("Accept", "application/octet-stream")
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) return null
                val next = runCatching { URL(current, location) }.getOrNull() ?: return null
                if (!isTrustedRedirectUrl(next)) return null
                current = next
                redirects++
                continue
            }
            return conn
        }
        return null
    }

    private fun isApkZip(file: File): Boolean = runCatching {
        ZipFile(file).use { zip -> zip.getEntry("AndroidManifest.xml") != null }
    }.getOrDefault(false)

    fun canInstall(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
        return context.packageManager.canRequestPackageInstalls()
    }

    /** Opens the "install unknown apps" page for this app. Returns true when the page opened. */
    fun openInstallPermissionSettings(context: Context): Boolean = runCatching {
        context.startActivity(
            Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        true
    }.getOrDefault(false)

    fun install(context: Context, apk: File): InstallResult {
        if (!apk.exists()) return InstallResult.Failure("Update file is missing. Download it again.")
        if (!canInstall(context)) {
            return InstallResult.NeedsPermission(openInstallPermissionSettings(context))
        }
        return runCatching {
            val authority = context.packageName + FILE_PROVIDER_AUTHORITY_SUFFIX
            val uri = FileProvider.getUriForFile(context, authority, apk)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            InstallResult.Started
        }.getOrElse { e ->
            InstallResult.Failure(e.message ?: "Could not open the Android installer.")
        }
    }
}
