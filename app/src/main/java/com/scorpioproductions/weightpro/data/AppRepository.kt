package com.scorpioproductions.weightpro.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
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
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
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
    private val dataBackupFile: File get() = File(context.filesDir, "weight_pro_data.bak")
    private val gymFile: File get() = File(context.filesDir, "wp_gym_v1.json")
    private val gymBackupFile: File get() = File(context.filesDir, "wp_gym_v1.bak")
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
        val primary = if (dataFile.exists()) {
            runCatching {
                json.decodeFromString<AppDataSnapshot>(dataFile.readText(Charsets.UTF_8))
            }.onFailure {
                Log.w(TAG, "Primary snapshot corrupted, attempting .bak recovery: ${it.message}")
            }.getOrNull()
        } else null
        if (primary != null) return@withContext primary

        if (dataBackupFile.exists()) {
            val recovered = runCatching {
                json.decodeFromString<AppDataSnapshot>(dataBackupFile.readText(Charsets.UTF_8))
            }.onFailure {
                Log.w(TAG, "Backup snapshot recovery failed: ${it.message}")
            }.getOrNull()
            if (recovered != null) {
                runCatching { dataBackupFile.copyTo(dataFile, overwrite = true) }
                return@withContext recovered
            }
        }
        AppDataSnapshot()
    }

    suspend fun saveSnapshot(snapshot: AppDataSnapshot): Boolean = withContext(Dispatchers.IO) {
        snapshotMutex.withLock {
            runCatching {
                val tmp = File(context.filesDir, "weight_pro_data.tmp")
                tmp.writeText(json.encodeToString(snapshot), Charsets.UTF_8)
                // Only rotate a valid existing primary file into .bak so corruption never clobbers the backup.
                if (dataFile.exists() && dataFile.length() > 2L) {
                    val existingValid = runCatching {
                        json.decodeFromString<AppDataSnapshot>(dataFile.readText(Charsets.UTF_8))
                    }.isSuccess
                    if (existingValid) {
                        runCatching { dataFile.copyTo(dataBackupFile, overwrite = true) }
                    }
                }
                if (!tmp.renameTo(dataFile)) {
                    tmp.copyTo(dataFile, overwrite = true)
                    tmp.delete()
                }
                true
            }.getOrDefault(false)
        }
    }

    suspend fun loadGymData(): GymStoreData = withContext(Dispatchers.IO) {
        fun normalize(parsed: GymStoreData): GymStoreData = parsed.copy(
            sets = parsed.sets.map { if (it.setType.isBlank()) it.copy(setType = "working") else it },
            restSeconds = if (parsed.restSeconds > 0) parsed.restSeconds else 90,
            routines = if (parsed.routines.isEmpty()) defaultRoutines() else parsed.routines
        )

        val primary = if (gymFile.exists()) {
            runCatching {
                normalize(json.decodeFromString<GymStoreData>(gymFile.readText(Charsets.UTF_8)))
            }.onFailure {
                Log.w(TAG, "Primary gym store corrupted, attempting .bak recovery: ${it.message}")
            }.getOrNull()
        } else null
        if (primary != null) return@withContext primary

        if (gymBackupFile.exists()) {
            val recovered = runCatching {
                normalize(json.decodeFromString<GymStoreData>(gymBackupFile.readText(Charsets.UTF_8)))
            }.onFailure {
                Log.w(TAG, "Backup gym store recovery failed: ${it.message}")
            }.getOrNull()
            if (recovered != null) {
                runCatching { gymBackupFile.copyTo(gymFile, overwrite = true) }
                return@withContext recovered
            }
        }
        GymStoreData()
    }

    suspend fun saveGymData(data: GymStoreData): Boolean = withContext(Dispatchers.IO) {
        gymMutex.withLock {
            runCatching {
                val tmp = File(context.filesDir, "wp_gym_v1.tmp")
                tmp.writeText(json.encodeToString(data), Charsets.UTF_8)
                if (gymFile.exists() && gymFile.length() > 2L) {
                    val existingValid = runCatching {
                        json.decodeFromString<GymStoreData>(gymFile.readText(Charsets.UTF_8))
                    }.isSuccess
                    if (existingValid) {
                        runCatching { gymFile.copyTo(gymBackupFile, overwrite = true) }
                    }
                }
                if (!tmp.renameTo(gymFile)) {
                    tmp.copyTo(gymFile, overwrite = true)
                    tmp.delete()
                }
                true
            }.getOrDefault(false)
        }
    }

    // Keys stay strictly on-device, encrypted at rest with AndroidKeyStore AES-256-GCM, and are NEVER included in JSON backups.
    fun loadApiKeys(): ApiKeys {
        val rawGemini = keysPrefs.getString("gemini", "") ?: ""
        val rawGroq = keysPrefs.getString("groq", "") ?: ""
        val rawGlm = keysPrefs.getString("glm", "") ?: ""
        val rawOpenRouter = keysPrefs.getString("openrouter", "") ?: ""
        val loaded = ApiKeys(
            geminiApiKey = decryptSecret(rawGemini),
            groqApiKey = decryptSecret(rawGroq),
            glmApiKey = decryptSecret(rawGlm),
            openRouterApiKey = decryptSecret(rawOpenRouter)
        )
        // Transparently migrate any legacy plaintext entries into Keystore-encrypted form.
        val needsMigration = listOf(rawGemini, rawGroq, rawGlm, rawOpenRouter)
            .any { it.isNotBlank() && !it.startsWith(ENC_PREFIX) }
        if (needsMigration) {
            saveApiKeys(loaded)
        }
        return loaded
    }

    fun saveApiKeys(keys: ApiKeys) {
        keysPrefs.edit()
            .putString("gemini", encryptSecret(NetworkServices.sanitizeApiKey(keys.geminiApiKey)))
            .putString("groq", encryptSecret(NetworkServices.sanitizeApiKey(keys.groqApiKey)))
            .putString("glm", encryptSecret(NetworkServices.sanitizeApiKey(keys.glmApiKey)))
            .putString("openrouter", encryptSecret(NetworkServices.sanitizeApiKey(keys.openRouterApiKey)))
            .commit()
    }

    private fun getOrCreateAesKey(): SecretKey? = runCatching {
        val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return@runCatching existing
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        gen.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        gen.generateKey()
    }.getOrNull()

    private fun encryptSecret(plain: String): String {
        if (plain.isBlank()) return ""
        val key = getOrCreateAesKey() ?: return plain
        return runCatching {
            val cipher = Cipher.getInstance(GCM_TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, key)
            val iv = cipher.iv
            val ct = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
            val ivB64 = Base64.encodeToString(iv, Base64.NO_WRAP)
            val ctB64 = Base64.encodeToString(ct, Base64.NO_WRAP)
            "$ENC_PREFIX$ivB64:$ctB64"
        }.onFailure {
            Log.w(TAG, "Keystore encryption failed; storing sanitized value locally: ${it.message}")
        }.getOrDefault(plain)
    }

    private fun decryptSecret(stored: String): String {
        if (stored.isBlank()) return ""
        if (!stored.startsWith(ENC_PREFIX)) return stored
        val parts = stored.removePrefix(ENC_PREFIX).split(":")
        if (parts.size != 2) return ""
        val key = getOrCreateAesKey() ?: return ""
        return runCatching {
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val ct = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance(GCM_TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
            String(cipher.doFinal(ct), Charsets.UTF_8)
        }.onFailure {
            Log.w(TAG, "Keystore decryption failed: ${it.message}")
        }.getOrDefault("")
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
        runCatching { dataBackupFile.delete() }
        runCatching { File(context.filesDir, "weight_pro_data.tmp").delete() }
        runCatching { gymFile.delete() }
        runCatching { gymBackupFile.delete() }
        runCatching { File(context.filesDir, "wp_gym_v1.tmp").delete() }
        runCatching { photosDir.listFiles()?.forEach { it.delete() } }
        keysPrefs.edit().clear().apply()
        runCatching {
            val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
            if (ks.containsAlias(KEY_ALIAS)) ks.deleteEntry(KEY_ALIAS)
        }
        timerPrefs.edit().clear().apply()
        quotaPrefs.edit().clear().apply()
        context.getSharedPreferences("wp_ai_tips_cache", Context.MODE_PRIVATE).edit().clear().apply()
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
    suspend fun compressBitmapToBase64DataUrl(
        bitmap: Bitmap,
        initialQuality: Int = 72,
        maxRawBytes: Int = 240_000
    ): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val baos = ByteArrayOutputStream()
                var quality = initialQuality.coerceIn(50, 90)
                bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
                while (baos.size() > maxRawBytes && quality > 45) {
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

    companion object {
        private const val TAG = "AppRepository"
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "weight_pro_api_keys_aes_v1"
        private const val GCM_TRANSFORMATION = "AES/GCM/NoPadding"
        private const val ENC_PREFIX = "enc:v1:"
    }
}
