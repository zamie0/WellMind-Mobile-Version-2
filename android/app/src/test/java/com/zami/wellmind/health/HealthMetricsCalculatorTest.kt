package com.zami.wellmind.health

import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Percentage
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.TimeZone

/**
 * Pure-JVM tests of the per-day metric calculations using synthetic Health Connect records.
 *
 * Tests named `knownBug_SWxx_*` are CHARACTERIZATION tests: they pin the current (incorrect)
 * behaviour documented in docs/SMARTWATCH_INTEGRATION_REVIEW.md so that a fix is a visible,
 * deliberate change. When a bug is fixed, update the test to the correct expectation.
 *
 * Synthetic records live only in this test source set.
 */
class HealthMetricsCalculatorTest {
    private val zone = ZoneId.of("Asia/Kuala_Lumpur")
    private val offset: ZoneOffset = ZoneOffset.ofHours(8)
    private val day: LocalDate = LocalDate.of(2026, 11, 20)
    private lateinit var originalZone: TimeZone

    @Before
    fun setUp() {
        originalZone = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone(zone))
    }

    @After
    fun tearDown() {
        TimeZone.setDefault(originalZone)
    }

    private fun at(date: LocalDate, hour: Int, minute: Int = 0): Instant =
        LocalDateTime.of(date, java.time.LocalTime.of(hour, minute)).atZone(zone).toInstant()

    private fun steps(start: Instant, end: Instant, count: Long) =
        StepsRecord(start, offset, end, offset, count, Metadata.manualEntry())

    private fun sleep(start: Instant, end: Instant) =
        SleepSessionRecord(start, offset, end, offset, metadata = Metadata.manualEntry())

    private fun heart(time: Instant, vararg bpm: Long) =
        HeartRateRecord(
            time, offset, time.plusSeconds(60L * bpm.size), offset,
            bpm.mapIndexed { i, v -> HeartRateRecord.Sample(time.plusSeconds(60L * i), v) },
            Metadata.manualEntry(),
        )

    private fun resting(time: Instant, bpm: Long) = RestingHeartRateRecord(time, offset, bpm, Metadata.manualEntry())

    private fun spo2(time: Instant, value: Double) = OxygenSaturationRecord(time, offset, Percentage(value), Metadata.manualEntry())

    // --- Missing data -------------------------------------------------------------------

    @Test
    fun missingData_allMetricsZero() {
        val m = HealthMetricsCalculator.buildDayMetrics(day, emptyList(), emptyList(), emptyList(), emptyList())
        assertEquals(0L, m.steps)
        assertEquals(0.0, m.sleepHours, 0.0)
        assertEquals(0, m.heartRate)
        assertEquals(0, m.spo2)
        assertEquals(0, m.sleepScore)
    }

    @Test
    fun partialMetrics_onlyStepsPresent() {
        val m = HealthMetricsCalculator.buildDayMetrics(
            day, listOf(steps(at(day, 9), at(day, 10), 1200)), emptyList(), emptyList(), emptyList(),
        )
        assertEquals(1200L, m.steps)
        assertEquals(0, m.heartRate)
        assertEquals(0, m.spo2)
    }

    // --- Steps ---------------------------------------------------------------------------

    @Test
    fun steps_sumsRecordsStartingOnTheDay_only() {
        val records = listOf(
            steps(at(day, 8), at(day, 9), 1000),
            steps(at(day, 18), at(day, 19), 500),
            steps(at(day.minusDays(1), 22), at(day.minusDays(1), 23), 9999),
        )
        assertEquals(1500L, HealthMetricsCalculator.stepsForDay(records, day))
    }

    @Test
    fun knownBug_SW01_overlappingRecordsFromTwoSourcesAreDoubleCounted() {
        // Same 08:00–09:00 walk written by a phone step counter AND a watch companion app.
        val phone = steps(at(day, 8), at(day, 9), 1000)
        val watch = steps(at(day, 8), at(day, 9), 1000)
        // Correct (Health Connect aggregate with source priority): 1000.
        assertEquals(2000L, HealthMetricsCalculator.stepsForDay(listOf(phone, watch), day))
    }

    // --- Sleep ---------------------------------------------------------------------------

    @Test
    fun knownBug_SW04_overnightSleepIsSplitAcrossCalendarDays() {
        val night = sleep(at(day.minusDays(1), 23), at(day, 7))
        // Correct ("last night" for `day`): 8 h. Current: 7 h today, 1 h yesterday.
        assertEquals(7.0, HealthMetricsCalculator.sleepHoursForDay(listOf(night), day), 0.001)
        assertEquals(1.0, HealthMetricsCalculator.sleepHoursForDay(listOf(night), day.minusDays(1)), 0.001)
    }

    @Test
    fun knownBug_SW01_overlappingSleepSessionsAreDoubleCounted() {
        val a = sleep(at(day, 1), at(day, 7))
        val b = sleep(at(day, 1), at(day, 7))
        assertEquals(12.0, HealthMetricsCalculator.sleepHoursForDay(listOf(a, b), day), 0.001)
    }

    @Test
    fun knownBug_SW06_periodAverageCountsDaysWithoutData() {
        val days = listOf(DayMetrics(day, sleepHours = 8.0)) + (1..6).map { DayMetrics(day.minusDays(it.toLong())) }
        val json = HealthMetricsCalculator.aggregatePeriodMetrics(days, 7)
        // Correct (average over nights with data): 8.0. Current: 8 / 7.
        assertEquals(8.0 / 7, json.getDouble("sleepHours"), 0.001)
    }

    // --- Heart rate ----------------------------------------------------------------------

    @Test
    fun restingHeartRate_isUsedWhenPresent() {
        val records = listOf(resting(at(day, 6), 58), heart(at(day, 17), 150, 160))
        assertEquals(58, HealthMetricsCalculator.heartRateForDay(records, day))
    }

    @Test
    fun knownBug_SW05_withoutRestingRecordExerciseSamplesAreReportedAsRestingHr() {
        val records = listOf(heart(at(day, 7), 60), heart(at(day, 17), 140))
        // Reported to the UI as `restingHr`, but it is the mean of all samples (incl. exercise).
        assertEquals(100, HealthMetricsCalculator.heartRateForDay(records, day))
    }

    @Test
    fun knownBug_SW14_averagesAreTruncatedNotRounded() {
        val records = listOf(heart(at(day, 7), 61, 62, 62, 62, 62, 62, 62, 62, 62, 62)) // mean 61.9
        assertEquals(61, HealthMetricsCalculator.heartRateForDay(records, day))
    }

    // --- SpO2 ----------------------------------------------------------------------------

    @Test
    fun spo2_isAveragedPerDay() {
        val records = listOf(spo2(at(day, 2), 96.0), spo2(at(day, 4), 98.0), spo2(at(day.minusDays(1), 4), 80.0))
        assertEquals(97, HealthMetricsCalculator.spo2ForDay(records, day))
    }
}
