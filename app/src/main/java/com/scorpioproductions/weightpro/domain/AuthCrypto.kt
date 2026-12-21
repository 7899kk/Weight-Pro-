package com.scorpioproductions.weightpro.domain

import java.security.MessageDigest
import java.security.SecureRandom

object AuthCrypto {
    fun randomSalt(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    fun hashPassword(password: String, salt: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val hash = digest.digest("$salt:$password".toByteArray(Charsets.UTF_8))
        return hash.joinToString("") { "%02x".format(it) }
    }

    fun verifyHash(value: String, salt: String, expectedHexHash: String): Boolean {
        val computed = hashPassword(value, salt).toByteArray(Charsets.UTF_8)
        val expected = expectedHexHash.toByteArray(Charsets.UTF_8)
        return MessageDigest.isEqual(computed, expected)
    }

    /**
     * Exact djb2 hash used by Weight Pro Settings AI passcode privacy gate
     * (unsigned 32-bit integer matching JS `((h * 33) + c) >>> 0`).
     */
    fun djb2Hash(value: String): Long {
        var h = 5381L
        for (ch in value) {
            h = ((h * 33L) + ch.code.toLong()) and 0xFFFFFFFFL
        }
        return h
    }

    // Same hash constant as SettingsPage.tsx (privacy gate, not real authentication).
    const val AI_PASS_HASH: Long = 2088255787L
    const val FAVORITE_HERO_QUESTION = "Favorite hero"
}
