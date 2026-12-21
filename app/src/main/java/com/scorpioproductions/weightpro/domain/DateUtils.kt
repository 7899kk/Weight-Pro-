package com.scorpioproductions.weightpro.domain

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Local-timezone calendar date helpers.
 * Always stores days as YYYY-MM-DD in the device's own timezone
 * (never UTC, which shifted midnight–05:30 IST entries to yesterday).
 */
object DateUtils {
    private fun dateFormat(): SimpleDateFormat =
        SimpleDateFormat("yyyy-MM-dd", Locale.US)

    private fun displayFormat(): SimpleDateFormat =
        SimpleDateFormat("EEEE, d MMMM", Locale.forLanguageTag("en-IN"))

    private fun isoFormat(): SimpleDateFormat =
        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)

    private fun timeFormat(): SimpleDateFormat =
        SimpleDateFormat("HH:mm", Locale.getDefault())

    fun todayStr(): String = dateFormat().format(Date())

    fun nowIso(): String = isoFormat().format(Date())

    fun nowTime(): String = timeFormat().format(Date())

    fun displayToday(): String = displayFormat().format(Date())

    fun addDays(dateStr: String, days: Int): String {
        val cal = Calendar.getInstance()
        val parsed = runCatching { dateFormat().parse(dateStr) }.getOrNull() ?: return dateStr
        cal.time = parsed
        cal.add(Calendar.DAY_OF_YEAR, days)
        return dateFormat().format(cal.time)
    }

    fun lastNDays(days: Int, endDate: String = todayStr()): List<String> {
        return (days - 1 downTo 0).map { offset -> addDays(endDate, -offset) }
    }

    fun shortWeekday(dateStr: String): String {
        val parsed = runCatching { dateFormat().parse(dateStr) }.getOrNull() ?: return dateStr.takeLast(2)
        return SimpleDateFormat("EEE", Locale.US).format(parsed)
    }

    fun greeting(): String {
        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return when {
            hour < 12 -> "Good morning"
            hour < 17 -> "Good afternoon"
            else -> "Good evening"
        }
    }

    fun mealByTime(): String {
        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return when {
            hour in 5..10 -> "Breakfast"
            hour in 11..15 -> "Lunch"
            hour in 16..18 -> "Snacks"
            else -> "Dinner"
        }
    }
}
