package com.zami.wellmind.health

import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.testing.FakeHealthConnectClient
import androidx.health.connect.client.testing.FakePermissionController
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit

/**
 * Reader + data-source tests against Google's FakeHealthConnectClient (in-memory, test-only).
 */
class HealthSnapshotReaderTest {
    private val offset: ZoneOffset = ZoneId.systemDefault().rules.getOffset(Instant.now())

    private fun todaysStepRecords(n: Int): List<Record> {
        val startOfDay = java.time.LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant()
        val now = Instant.now()
        val spanSeconds = ChronoUnit.SECONDS.between(startOfDay, now).coerceAtLeast(n.toLong() * 2)
        val step = spanSeconds / n
        return (0 until n).map { i ->
            val start = startOfDay.plusSeconds(i * step)
            StepsRecord(start, offset, start.plusSeconds(1), offset, 1, Metadata.manualEntry())
        }.filter { it.endTime.isBefore(now) }
    }

    @Test
    fun emptyStore_returnsZeroSnapshot_notMockValues() = runTest {
        val source = HealthConnectRecordSource(FakeHealthConnectClient())
        val json = HealthSnapshotReader.readSnapshot(source, 1)
        assertEquals(0L, json.getLong("steps"))
        assertEquals(0, json.getInt("restingHr"))
        assertEquals("Unknown", json.getString("stressLevel"))
    }

    @Test
    fun recordsWrittenToFake_areReadBack() = runTest {
        val client = FakeHealthConnectClient()
        val records = todaysStepRecords(10)
        client.insertRecords(records)
        val json = HealthSnapshotReader.readSnapshot(HealthConnectRecordSource(client), 1)
        assertEquals(records.size.toLong(), json.getLong("steps"))
    }

    @Test
    fun knownBug_SW02_onlyFirstPageOfRecordsIsRead() = runTest {
        val client = FakeHealthConnectClient()
        val records = todaysStepRecords(1500)
        client.insertRecords(records)
        val json = HealthSnapshotReader.readSnapshot(HealthConnectRecordSource(client), 1)
        // Correct: every record counted (records.size). Current: capped at the default page size.
        assertTrue("expected truncation, got ${json.getLong("steps")}", json.getLong("steps") < records.size)
        assertEquals(1000L, json.getLong("steps"))
    }

    @Test
    fun partialPermissions_areVisibleToTheSource() = runTest {
        val permissions = FakePermissionController(grantAll = false)
        val client = FakeHealthConnectClient(permissionController = permissions)
        val stepsOnly = setOf(HealthPermission.getReadPermission(StepsRecord::class))
        permissions.replaceGrantedPermissions(stepsOnly)
        val granted = HealthConnectRecordSource(client).grantedPermissions()
        val required = readPermissionsFor { androidx.health.connect.client.HealthConnectFeatures.FEATURE_STATUS_AVAILABLE }
        assertEquals(stepsOnly, granted)
        assertEquals(5, required.size)
        // SW-03: the plugin requires ALL of `required`, so a steps-only user gets no data at all.
        assertFalse(granted.containsAll(required))
    }
}
