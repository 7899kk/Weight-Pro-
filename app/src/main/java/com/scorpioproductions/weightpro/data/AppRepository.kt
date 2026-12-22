package com.scorpioproductions.weightpro.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import com.scorpioproductions.weightpro.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

class AppRepository(private val context: Context) {
    val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = false
        isLenient = true
    }

    private val prettyJson = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = true
    }

    private val snapshotMutex = Mutex()
    private val gymMutex = Mutex()
    private val dataFile: File get() = File(context.filesDir, "weight_pro_data.json")
    private val gymFile: File get() = File(context.filesDir, "wp_gym_v1.json")
    private val keysPrefs by lazy {
        context.getSharedPreferences("wp_secure_keys_local", Context.MODE_PRIVATE)
    }
    private val timerPrefs by lazy {
        context.getSharedPreferences("wp_gym_timer", Context.MODE_PRIVATE)
    }
    val photosDir: File get() = File(context.filesDir, "progress_photos").apply { mkdirs() }

    suspend fun loadFoodDatabase(): List<FoodItem> = withContext(Dispatchers.IO) {
        runCatching {
            val raw = context.assets.open("food_database.json").bufferedReader().use { it.readText() }
            json.decodeFromString<List<FoodItem>>(raw)
        }.getOrDefault(emptyList())
    }

    suspend fun loadSnapshot(): AppDataSnapshot = withContext(Dispatchers.IO) {
        if (!dataFile.exists()) return@withContext AppDataSnapshot()
        runCatching {
            val raw = dataFile.readText(Charsets.UTF_8)
            json.decodeFromString<AppDataSnapshot>(raw)
        }.getOrDefault(AppDataSnapshot())
    }

    suspend fun saveSnapshot(snapshot: AppDataSnapshot): Boolean = withContext(Dispatchers.IO) {
        snapshotMutex.withLock {
            runCatching {
                val tmp = File(context.filesDir, "weight_pro_data.tmp")
                tmp.writeText(json.encodeToString(snapshot), Charsets.UTF_8)
                if (!tmp.renameTo(dataFile)) {
                    tmp.copyTo(dataFile, overwrite = true)
                    tmp.delete()
                }
                true
            }.getOrDefault(false)
        }
    }

    suspend fun loadGymData(): GymStoreData = withContext(Dispatchers.IO) {
        if (!gymFile.exists()) return@withContext GymStoreData()
        runCatching {
            val parsed = json.decodeFromString<GymStoreData>(gymFile.readText(Charsets.UTF_8))
            parsed.copy(
                sets = parsed.sets.map { if (it.setType.isBlank()) it.copy(setType = "working") else it },
                restSeconds = if (parsed.restSeconds > 0) parsed.restSeconds else 90,
                routines = if (parsed.routines.isEmpty()) defaultRoutines() else parsed.routines
            )
        }.getOrDefault(GymStoreData())
    }

    suspend fun saveGymData(data: GymStoreData): Boolean = withContext(Dispatchers.IO) {
        gymMutex.withLock {
            runCatching {
                val tmp = File(context.filesDir, "wp_gym_v1.tmp")
                tmp.writeText(json.encodeToString(data), Charsets.UTF_8)
                if (!tmp.renameTo(gymFile)) {
                    tmp.copyTo(gymFile, overwrite = true)
                    tmp.delete()
                }
                true
            }.getOrDefault(false)
        }
    }

    // Keys stay strictly on-device and are NEVER included in JSON backups.
    fun loadApiKeys(): ApiKeys = ApiKeys(
        geminiApiKey = keysPrefs.getString("gemini", "") ?: "",
        groqApiKey = keysPrefs.getString("groq", "") ?: "",
        glmApiKey = keysPrefs.getString("glm", "") ?: "",
        openRouterApiKey = keysPrefs.getString("openrouter", "") ?: ""
    )

    fun saveApiKeys(keys: ApiKeys) {
        keysPrefs.edit()
            .putString("gemini", NetworkServices.sanitizeApiKey(keys.geminiApiKey))
            .putString("groq", NetworkServices.sanitizeApiKey(keys.groqApiKey))
            .putString("glm", NetworkServices.sanitizeApiKey(keys.glmApiKey))
            .putString("openrouter", NetworkServices.sanitizeApiKey(keys.openRouterApiKey))
            .apply()
    }

    private val quotaPrefs by lazy {
        context.getSharedPreferences("wp_image_quota", Context.MODE_PRIVATE)
    }

    fun loadDailyImageUsage(today: String): Map<String, Int> {
        val storedDate = quotaPrefs.getString("date", "") ?: ""
        if (storedDate != today) return emptyMap()
        return buildMap {
            listOf("firebase-ai", "gemini", "groq", "glm", "openrouter").forEach { p ->
                val count = quotaPrefs.getInt("used_$p", 0)
                if (count > 0) put(p, count)
            }
        }
    }

    fun incrementDailyImageUsage(today: String, provider: String): Map<String, Int> {
        val normalized = provider.trim().lowercase()
        val storedDate = quotaPrefs.getString("date", "") ?: ""
        val editor = quotaPrefs.edit()
        if (storedDate != today) {
            editor.clear()
            editor.putString("date", today)
        }
        val prev = if (storedDate == today) quotaPrefs.getInt("used_$normalized", 0) else 0
        editor.putInt("used_$normalized", prev + 1).apply()
        return loadDailyImageUsage(today)
    }

    fun getRestEndEpochMs(): Long = timerPrefs.getLong("rest_end_ms", 0L)
    fun setRestEndEpochMs(ms: Long) {
        timerPrefs.edit().putLong("rest_end_ms", ms).apply()
    }

    fun clearAll() {
        runCatching { dataFile.delete() }
        runCatching { gymFile.delete() }
        runCatching { photosDir.listFiles()?.forEach { it.delete() } }
        keysPrefs.edit().clear().apply()
        timerPrefs.edit().clear().apply()
        quotaPrefs.edit().clear().apply()
    }

    /** Export backup JSON (keys excluded). */
    fun encodeBackup(snapshot: AppDataSnapshot, gym: GymStoreData): String {
        val withGym = snapshot.copy(
            version = BuildConfig.VERSION_NAME,
            gym = gym
        )
        return prettyJson.encodeToString(withGym)
    }

    /** Validate and decode a backup JSON string before touching stored data. */
    fun decodeAndValidateBackup(raw: String): Result<AppDataSnapshot> = runCatching {
        val trimmed = raw.trim()
        require(trimmed.startsWith("{")) {
            "Invalid backup file: expected a JSON object exported from Weight Pro."
        }
        val parsed = json.decodeFromString<AppDataSnapshot>(trimmed)
        require(parsed.version.isNotBlank()) {
            "Invalid backup file: missing version string."
        }
        parsed
    }

    /** Compress a picked photo to max 1280px JPEG (EXIF-rotated) for crisp display on high-DPI screens. */
    suspend fun compressAndSavePhoto(uri: Uri): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val bitmap = decodeOrientedBitmap(uri, 1280)
                ?: error("Could not decode the selected image.")
            val file = File(photosDir, "progress_${System.currentTimeMillis()}.jpg")
            FileOutputStream(file).use { out ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 86, out)
            }
            bitmap.recycle()
            file.absolutePath
        }
    }

    /**
     * Compress an already-decoded EXIF-corrected bitmap to a crisp JPEG base64 data URL
     * without re-reading or re-decoding the source URI.
     */
    suspend fun compressBitmapToBase64DataUrl(bitmap: Bitmap): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val baos = ByteArrayOutputStream()
                var quality = 85
                bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
                // Keep payload under ~1.2 MB raw so vision APIs accept it quickly and reliably.
                while (baos.size() > 1_200_000 && quality > 55) {
                    baos.reset()
                    quality -= 10
                    bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
                }
                val encoded = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
                "data:image/jpeg;base64,$encoded"
            }
        }

    /**
     * Compress a picked food photo to a crisp EXIF-corrected JPEG base64 data URL
     * (1024px @ 85% preserves rice grain volume, oil sheen, and garnish details for accurate estimation).
     */
    suspend fun compressUriToBase64DataUrl(uri: Uri, maxDim: Int = 1024): Result<String> =
        withContext(Dispatchers.IO) {
            val bitmap = runCatching { decodeOrientedBitmap(uri, maxDim) }.getOrNull()
                ?: return@withContext Result.failure(IllegalStateException("Could not decode the selected image."))
            try {
                compressBitmapToBase64DataUrl(bitmap)
            } finally {
                if (!bitmap.isRecycled) bitmap.recycle()
            }
        }

    /** Decode a preview thumbnail for the food photo dialog on IO thread. */
    suspend fun decodePreviewBitmap(uri: Uri, maxDim: Int = 512): Bitmap? = withContext(Dispatchers.IO) {
        runCatching { decodeOrientedBitmap(uri, maxDim) }.getOrNull()
    }

    /** Decode a saved progress photo (local file path or backup base64 data URL) on IO thread. */
    suspend fun decodeStoredPhoto(path: String, maxDim: Int = 1024): Bitmap? = withContext(Dispatchers.IO) {
        runCatching {
            if (path.startsWith("data:image")) {
                val base64 = path.substringAfter("base64,", "")
                if (base64.isEmpty()) return@runCatching null
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return@runCatching null
                scaleDown(raw, maxDim)
            } else {
                val file = File(path)
                if (!isInsidePhotosDir(file) || !file.exists()) return@runCatching null
                val raw = BitmapFactory.decodeFile(file.canonicalPath) ?: return@runCatching null
                scaleDown(raw, maxDim)
            }
        }.getOrNull()
    }

    fun deletePhotoFile(path: String) {
        val file = File(path)
        if (isInsidePhotosDir(file)) {
            runCatching { file.delete() }
        }
    }

    private fun isInsidePhotosDir(file: File): Boolean = runCatching {
        val base = photosDir.canonicalPath + File.separator
        file.canonicalPath.startsWith(base)
    }.getOrDefault(false)

    private fun readExifRotation(uri: Uri): Float {
        return runCatching {
            context.contentResolver.openInputStream(uri)?.use { stream ->
                when (ExifInterface(stream).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                )) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        }.getOrDefault(0f)
    }

    private fun decodeOrientedBitmap(uri: Uri, maxDim: Int): Bitmap? {
        val rotation = readExifRotation(uri)
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, boundsOpts)
        }
        if (boundsOpts.outWidth <= 0 || boundsOpts.outHeight <= 0) return null
        val largest = max(boundsOpts.outWidth, boundsOpts.outHeight)
        var sample = 1
        while (largest / sample > maxDim * 2) sample *= 2
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
        val raw = context.contentResolver.openInputStream(uri)?.use { stream ->
            BitmapFactory.decodeStream(stream, null, decodeOpts)
        } ?: return null

        val rotated = if (rotation != 0f) {
            val matrix = Matrix().apply { postRotate(rotation) }
            val r = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
            if (r !== raw) raw.recycle()
            r
        } else raw

        return scaleDown(rotated, maxDim)
    }

    private fun scaleDown(raw: Bitmap, maxDim: Int): Bitmap {
        val scale = min(1f, maxDim.toFloat() / max(raw.width, raw.height).toFloat())
        if (scale >= 1f) return raw
        val w = max(1, (raw.width * scale).roundToInt())
        val h = max(1, (raw.height * scale).roundToInt())
        val scaled = Bitmap.createScaledBitmap(raw, w, h, true)
        if (scaled !== raw) raw.recycle()
        return scaled
    }
}
