package com.zami.wellmind.health

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.response.ReadRecordsResponse
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import kotlin.reflect.KClass

/**
 * Testable boundary between WellMind and the health data provider.
 *
 * Production uses [HealthConnectRecordSource] (Android Health Connect). Unit tests use
 * `FakeHealthConnectClient` from `androidx.health.connect:connect-testing` (testImplementation only),
 * so synthetic records never exist in the app or on a user's device.
 *
 * Brand-independent by design: any app that writes these record types into Health Connect
 * (watch companion apps, phone step counters, manual entries) is a valid source.
 */
interface HealthRecordSource {
    /** Health Connect permissions currently granted to WellMind. */
    suspend fun grantedPermissions(): Set<String>

    /**
     * Reads records of [recordClass] in [startTime, endTime).
     *
     * NOTE (SW-02): this currently returns a single page only; `pageToken` is not followed.
     * Kept unchanged in this phase; covered by a characterization test.
     */
    suspend fun readData(
        recordClass: KClass<out Record>,
        startTime: Instant,
        endTime: Instant,
    ): ReadRecordsResponse<out Record>
}

class HealthConnectRecordSource(private val client: HealthConnectClient) : HealthRecordSource {
    override suspend fun grantedPermissions(): Set<String> =
        client.permissionController.getGrantedPermissions()

    override suspend fun readData(
        recordClass: KClass<out Record>,
        startTime: Instant,
        endTime: Instant,
    ): ReadRecordsResponse<out Record> =
        client.readRecords(
            ReadRecordsRequest(
                recordType = recordClass,
                timeRangeFilter = TimeRangeFilter.between(startTime, endTime),
            )
        )
}
