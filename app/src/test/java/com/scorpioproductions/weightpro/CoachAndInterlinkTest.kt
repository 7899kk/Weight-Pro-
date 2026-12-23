package com.scorpioproductions.weightpro

import com.scorpioproductions.weightpro.data.DEFAULT_EXERCISES
import com.scorpioproductions.weightpro.domain.CoachActionParser
import com.scorpioproductions.weightpro.domain.HealthCalculations
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CoachAndInterlinkTest {

    @Test
    fun parseFoodAndGymAndWater_stripsTagsAndValidates() {
        val raw = """
            Great work! I logged your lunch, bench press, and water for today.
            <WP_LOGS>
            [
              {"type":"food","meal":"Lunch","name":"Dal Tadka","calories":260,"protein":12,"carbs":30,"fat":10,"quantity":1,"unit":"bowl"},
              {"type":"gym_set","exercise":"Bench Press","muscle":"Chest","setType":"working","weight":60,"reps":10,"sets":3,"bodyweight":false},
              {"type":"water","amountMl":500},
              {"type":"workout","activity":"Run","durationMinutes":30,"met":8.3},
              {"type":"sleep","totalHours":7.5},
              {"type":"weight","weightKg":74.2},
              {"type":"steps","steps":6500,"mode":"set"},
              {"type":"vitals","heartRateResting":64,"bpSystolic":120,"bpDiastolic":80,"spo2":98}
            ]
            </WP_LOGS>
        """.trimIndent()

        val parsed = CoachActionParser.parse(raw)
        assertFalse(parsed.visibleText.contains("WP_LOGS"))
        assertFalse(parsed.visibleText.contains("Dal Tadka"))
        assertTrue(parsed.visibleText.contains("Great work!"))
        assertEquals(8, parsed.actions.size)

        val food = parsed.actions[0] as CoachActionParser.CoachAction.LogFood
        assertEquals("Lunch", food.meal)
        assertEquals(260.0, food.calories, 0.01)

        val gym = parsed.actions[1] as CoachActionParser.CoachAction.LogGymSet
        assertEquals("Bench Press", gym.exercise)
        assertEquals(3, gym.sets)
        assertEquals(60.0, gym.weight, 0.01)
        assertEquals(10, gym.reps)

        val water = parsed.actions[2] as CoachActionParser.CoachAction.LogWater
        assertEquals(500, water.amountMl)

        val workout = parsed.actions[3] as CoachActionParser.CoachAction.LogWorkout
        assertEquals("Run", workout.activity)
        assertEquals(30, workout.durationMinutes)

        val sleep = parsed.actions[4] as CoachActionParser.CoachAction.LogSleep
        assertEquals(7.5, sleep.totalHours, 0.01)

        val weight = parsed.actions[5] as CoachActionParser.CoachAction.LogWeight
        assertEquals(74.2, weight.weightKg, 0.01)

        val steps = parsed.actions[6] as CoachActionParser.CoachAction.LogSteps
        assertEquals(6500, steps.steps)
        assertFalse(steps.addToCurrent)

        val vitals = parsed.actions[7] as CoachActionParser.CoachAction.LogVitals
        assertEquals(64, vitals.heartRateResting)
        assertEquals(120, vitals.bpSystolic)
        assertEquals(80, vitals.bpDiastolic)
        assertEquals(98, vitals.spo2)
    }

    @Test
    fun parseRejectsOutOfRangeAndMalformedUnclosedTags() {
        val raw = """
            Here is your advice.
            <WP_LOGS>
            [
              {"type":"water","amountMl":-200},
              {"type":"food","name":"Giant","calories":99999},
              {"type":"gym_set","exercise":"Curl","reps":0,"weight":10},
              {"type":"vitals","bpSystolic":80,"bpDiastolic":120}
            ]
            </WP_LOGS>
        """.trimIndent()
        val parsed = CoachActionParser.parse(raw)
        assertEquals("Here is your advice.", parsed.visibleText)
        assertTrue(parsed.actions.isEmpty())

        val unclosed = "Nice work!\n<WP_LOGS>[{\"type\":\"water\",\"amountMl\":500"
        val parsedUnclosed = CoachActionParser.parse(unclosed)
        assertEquals("Nice work!", parsedUnclosed.visibleText)
        assertTrue(parsedUnclosed.actions.isEmpty())
    }

    @Test
    fun isStrengthWorkoutType_matchesGymAndStrengthLabels() {
        assertTrue(HealthCalculations.isStrengthWorkoutType("Strength Training"))
        assertTrue(HealthCalculations.isStrengthWorkoutType("Gym/Weights"))
        assertTrue(HealthCalculations.isStrengthWorkoutType("gym"))
        assertTrue(HealthCalculations.isStrengthWorkoutType("Weightlifting"))
        assertFalse(HealthCalculations.isStrengthWorkoutType("Run"))
        assertFalse(HealthCalculations.isStrengthWorkoutType("Walk"))
        assertFalse(HealthCalculations.isStrengthWorkoutType("Yoga"))
    }

    @Test
    fun resolveExerciseMuscle_findsDefaultsAndFallbackKeywords() {
        assertEquals("Chest", CoachActionParser.resolveExerciseMuscle("Bench Press", DEFAULT_EXERCISES, "Other"))
        assertEquals("Biceps", CoachActionParser.resolveExerciseMuscle("Cable curl", DEFAULT_EXERCISES, "Other"))
        assertEquals("Legs", CoachActionParser.resolveExerciseMuscle("Goblet Squat", DEFAULT_EXERCISES, "Other"))
        assertEquals("Back", CoachActionParser.resolveExerciseMuscle("T-Bar Row", DEFAULT_EXERCISES, "Other"))
    }

    @Test
    fun strengthSetCalories_autoUpdatesWithBodyWeight() {
        val mins = HealthCalculations.estimateStrengthSetMinutes("working", 10, 8.0)
        val cal60 = HealthCalculations.calculateStrengthSetCalories(60.0, "Legs", "working", 10, 8.0, mins)
        val cal90 = HealthCalculations.calculateStrengthSetCalories(90.0, "Legs", "working", 10, 8.0, mins)
        assertTrue(cal90 > cal60)
        assertTrue(cal60 > 0)
    }
}
