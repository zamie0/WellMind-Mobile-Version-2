# Smartwatch / Health Connect Integration Review

**Last updated:** 2026-11-28 (Phase 1: Android build and baseline verification)
**Scope:** current source (`HealthBridgePlugin.kt`, `health/*.kt`, `src/features/smartwatch/*`, `src/native/health-connect/*`).

**Evidence levels used below:**
- **CODE**: follows directly from the source.
- **JVM TEST**: reproduced with synthetic Health Connect records in a unit test (`FakeHealthConnectClient`).
- **HOOK TEST**: reproduced in a Vitest hook test with a synthetic provider.
- **EMULATOR**: reproduced on the Android 16 (API 36) emulator against the real, built-in Health Connect.
- **NEEDS DEVICE**: requires a physical phone and/or wearable plus real data.

> **Bottom line**
> - The integration reads **real Health Connect records** through the custom `HealthBridge` Capacitor plugin.
>   - On the emulator, with all permissions granted and no data, every metric is 0, and the UI shows "No data".
>   - No mock values exist anywhere in the app.
> - It is **brand-independent**: it reads whatever any app writes into Health Connect. No vendor SDKs, Bluetooth or cloud APIs are used.
> - The confirmed accuracy bugs from the previous review **still hold**. They are now pinned by automated tests (§3), and SW-03 was reproduced on the emulator.
> - No smartwatch behaviour was changed in Phase 1. Only a testable data-source boundary, tests and brand-neutral tutorial text were added.

---

## 1. Architecture and data flow

```mermaid
flowchart LR
  A["Any Health Connect writer<br/>(watch companion app, phone step counter,<br/>fitness app, manual entry)"] --> HC[(Android Health Connect<br/>built into Android 14+,<br/>Play Store app on 9–13)]
  subgraph APK[WellMind APK]
    MA["MainActivity<br/>registerPlugin(HealthBridgePlugin)"] --> PL["HealthBridgePlugin.kt<br/>status · permissions · snapshot · history"]
    PL --> REPO["HealthConnectRepository<br/>(SDK status, intents)"]
    REPO --> SRC["HealthRecordSource (interface)<br/>HealthConnectRecordSource"]
    PL --> SR["HealthSnapshotReader"] --> SRC
    SR --> MC["HealthMetricsCalculator<br/>per-day metrics + heuristics"]
  end
  SRC --> HC
  subgraph Web[WebView]
    P["native/health-connect/provider.ts<br/>getHealthProvider()"] --> CL["healthConnectClient (HealthDataProvider)"] --> PL
    H["features/smartwatch hooks"] --> P
  end
  T["Tests only:<br/>FakeHealthConnectClient (JVM)<br/>createFakeHealthProvider (Vitest)"] -.-> SRC
  T -.-> P
```

### Four separate concepts the app must not conflate

| Concept | How it is known today | Where |
|---|---|---|
| **Health Connect availability** | `HealthConnectClient.getSdkStatus` → `isAvailable` / `sdkStatus` (3 = available) | `HealthBridgePlugin.getHealthStatus` |
| **Permission status** | `getGrantedPermissions()`. Currently collapsed to a single all-or-nothing boolean (SW-03). | `HealthConnectRepository.hasPermissions` |
| **Data availability** | Values in the snapshot. 0 means no records in the period. | `HealthMetricsCalculator` |
| **Physical smartwatch connectivity** | **Not observable** through Health Connect. Only inferable from the recency and data origin of records, which are not exposed yet (SW-15). | — |

UI wording such as "Smartwatch sync connected" really means "Health Connect permissions granted". It does not mean a watch is paired or syncing.

## 2. Supported metrics

| Metric | Record type | Permission | Computation | Nature |
|---|---|---|---|---|
| Steps | `StepsRecord` | `READ_STEPS` | Sum of records starting that day | Device data (see SW-01/02) |
| Sleep hours | `SleepSessionRecord` | `READ_SLEEP` | Session overlap with the calendar day | Device data (see SW-01/04/06) |
| Heart rate | `RestingHeartRateRecord`, else `HeartRateRecord` samples | `READ_RESTING_HEART_RATE`, `READ_HEART_RATE` | Mean resting HR, else mean of all samples | Mixed (SW-05) |
| SpO₂ | `OxygenSaturationRecord` | `READ_OXYGEN_SATURATION` | Mean | Device data |
| Sleep score, stress, recovery | — | — | Fixed thresholds on hours / HR | **App heuristics** |

Not every device or app writes every type. Many write no resting HR or SpO₂. A brand-independent design must treat every metric as optional (SW-03).

## 3. Confirmed bugs, re-verified against current source (smartwatch-first ranking)

| ID | Pri | Finding | Current location | Evidence |
|---|---|---|---|---|
| SW-01 | **P0** | Records from several sources are summed: overlapping steps and sleep are double-counted. The aggregate API, which de-duplicates by source priority, is unused. | `HealthMetricsCalculator.kt` `stepsForDay` (l.59-62), `sleepHoursForDay` (l.64-76); `HealthConnectRepository.readAggregatedData` unused | CODE · JVM TEST `knownBug_SW01_*` (1000+1000 → 2000 steps; 6 h+6 h → 12 h) |
| SW-02 | **P0** | Only the first page of records is read; `pageToken` is ignored. | `HealthConnectRecordSource.readData` (`HealthRecordSource.kt`) | CODE · JVM TEST `knownBug_SW02_onlyFirstPageOfRecordsIsRead` (1500 records → 1000) |
| SW-03 | **P0** | All 5 permissions are required. Granting only some yields no data at all. | `HealthConnectRepository.hasPermissions` (`containsAll`), `HealthBridgePlugin.kt` l.39/73/92/188/217 | CODE · JVM TEST · **EMULATOR**: Steps-only grant → "Health Connect permissions are required before syncing data." |
| SW-04 | P1 | An overnight sleep is split at midnight; awake stages count as sleep; the UI says "last night". | `sleepHoursForDay` | CODE · JVM TEST (23:00–07:00 → 7 h today, 1 h yesterday) |
| SW-05 | P1 | `restingHr` falls back to the mean of all HR samples, including exercise. | `heartRateForDay` | CODE · JVM TEST (60 & 140 bpm → "resting" 100) |
| SW-06 | P1 | The period sleep average divides by all days, including days without data. | `aggregatePeriodMetrics` (l.163) | CODE · JVM TEST (8 h + six empty nights → 1.14 h) |
| SW-07 | P1 | A failed refresh keeps the state "connected" with old values. `lastSyncAt` holds a time without a date. | `useSmartwatchHealth.ts` l.50-73, `healthConnectClient.ts` l.65 | CODE · HOOK TEST `knownBug_SW07` |
| SW-08 | P2 | The rationale intent filter is on both `MainActivity` and `PermissionsRationaleActivity`. | `AndroidManifest.xml` | CODE · **verified in the built APK's merged manifest** |
| SW-09 | P2 | For an unsupported device (`SDK_UNAVAILABLE`), the plugin still opens the Play Store. | `HealthBridgePlugin.kt` l.126-137 | CODE |
| SW-10 | P2 | A concurrent permission request overwrites `pendingCall`, so the first promise never resolves. | `HealthBridgePlugin.kt` l.104 | CODE |
| SW-11 | P2 | Insights reads the day snapshot twice (two hooks). | `Insights.tsx` + `InsightsHealthPanels.tsx` | CODE · HOOK TEST `knownBug_SW11` |
| SW-12 | P2 | "Readiness" falls back to the mood stress index, mixing data sources. | `SmartwatchMetricsDashboard.tsx` l.60 | CODE |
| SW-13 | P3 | Unscoped `CoroutineScope(Dispatchers.IO)` per call. | `HealthBridgePlugin.kt` | CODE |
| SW-14 | P3 | Averages are truncated, not rounded; record `zoneOffset` is ignored. | `HealthMetricsCalculator.kt` | CODE · JVM TEST (61.9 → 61) |
| SW-15 | P3 | No data origin or recency is exposed; a Bluetooth icon is used although no Bluetooth is involved. | `ConnectSmartwatchCard.tsx` | CODE |

**Fixed in Phase 1 (copy only):** the tutorial no longer names specific brands ("Samsung, Wear OS"). It now reads "Pair your watch or fitness tracker with its own app first. Any app that supports Android Health Connect works."

### Revised understanding of revocation (from emulator testing)
- Revoking a Health Connect permission (via `pm revoke` or system settings) **kills the app process**.
- On the next launch `getHealthStatus` reports `permissionsGranted: false`, and the hook shows "disconnected".
- So **stale "connected" state (SW-07) arises mainly from read errors, not from revocation**.

## 4. Emulator verification (Android 16 / API 36, built-in Health Connect, airplane mode)

Run with `npm run e2e:android` (16/16 PASS on 2026-11-28):

| Check | Result |
|---|---|
| `HealthBridge` plugin registered in the native bridge (alongside `App`, `LocalNotifications`) | PASS |
| `getHealthStatus` before permission → `isAvailable: true, permissionsGranted: false, sdkStatus: 3` | PASS |
| Insights shows "Link Smartwatch" → tutorial → "Continue to Health Connect" opens the system permission UI (`com.google.android.permissioncontroller`) | PASS |
| Cancelling the permission UI → app stays disconnected, returns to WellMind | PASS |
| Steps-only grant → snapshot refused (**SW-03 reproduced**) | PASS (bug confirmed) |
| All 5 permissions → day, month snapshot and 14-day history read successfully from Health Connect, all values 0 (no data on emulator; **no mock values**) | PASS |
| Dashboard connects and shows "No data" for empty metrics | PASS |

**Not verified:** behaviour with real records, any wearable, Android 9–13 (Play Store Health Connect), and the 30-day historical read limit.

## 5. Testing foundation (added in Phase 1)

### 5.1 Native (JVM unit tests, `npm run android:build` runs them via `testDebugUnitTest`)
- `HealthRecordSource` interface (`health/HealthRecordSource.kt`): the testable boundary.
  - Production uses `HealthConnectRecordSource(HealthConnectClient)`.
  - The repository delegates to it, with behaviour unchanged.
- Test dependencies (**`testImplementation` only**, never in the APK):
  - `androidx.health.connect:connect-testing:1.0.0-alpha04` (`FakeHealthConnectClient`, `FakePermissionController`)
  - `kotlinx-coroutines-test`
  - `org.json`
- `HealthMetricsCalculatorTest` (11 tests): missing data, partial metrics, step bucketing, SW-01 (steps & sleep), SW-04, SW-05, SW-06, SW-14, resting HR, SpO₂.
- `HealthSnapshotReaderTest` (4 tests): empty store → zeros (no mock values), round trip through the fake, SW-02 pagination, partial permissions (SW-03).
- `knownBug_SW*` tests are **characterization tests**. They assert today's incorrect output so that fixes are deliberate. When fixing a bug, change the test to the correct expectation.
- **Version caveat:** `connect-testing` pulls `connect-client 1.2.0-alpha05` onto the *test* classpath, while the app ships `1.2.0-alpha02`. Align both when upgrading (see roadmap).

### 5.2 Web (Vitest)
- `src/native/health-connect/provider.ts`: `getHealthProvider()` returns the real bridge.
  - `setHealthProviderForTests()` works only when Vite runs in `test` mode and throws otherwise.
  - It is tree-shaken out of production builds (verified: absent from `dist/`).
- `src/test/fixtures/fakeHealthProvider.ts`: the synthetic provider, under `src/test/` and never bundled.
- `src/features/smartwatch/smartwatch.test.ts` (11 tests):
  - availability vs permission vs data states;
  - connect flow; denied permission; stale data (SW-07); revocation; duplicate reads (SW-11);
  - per-profile connected flag;
  - browser fallback (no fake data on web).

### 5.3 Synthetic data on a device: Health Connect Toolbox
- **Source:** Google's official developer tool, distributed as a ZIP containing an APK from `https://goo.gle/health-connect-toolbox` (linked from developer.android.com).
- **Install:** `adb install HealthConnectToolbox-<version>.apk`.
- **Use:** inserts and reads any Health Connect record type on an emulator or test phone. Use it for manual accuracy checks: duplicates from two sources, overnight sleep, resting vs exercise HR, large record counts.
- **Rules:**
  - Use only on emulators or dedicated test devices, never on a personal phone with real health data.
  - Delete the inserted records afterwards.
  - It was not installed in this phase.

### 5.4 What can be verified without a physical smartwatch

| Without a watch (emulator + fakes/Toolbox) | Needs a real phone + wearable |
|---|---|
| Availability states, permission UI, partial/denied/revoked permissions | Whether a specific vendor app writes each record type, and how often |
| Read path, pagination, duplicates, overnight sleep, HR fallback, time zones (synthetic records) | Real-world duplicate patterns (phone + watch both counting) |
| UI states: disconnected, connected, no data, error | Sync latency watch → companion app → Health Connect |
| Offline behaviour (Health Connect is on-device) | Battery/background behaviour; Android 9–13 Play-Store Health Connect |
| | Accuracy against the vendor app's own numbers |

## 6. Compatibility

| Item | Status |
|---|---|
| Platform | Android only. Web/iOS show the "Android app only" fallback; no HealthKit. |
| minSdk / target | 26 / 36. Built and verified on API 36 emulator only. |
| Health Connect | Built in on Android 14+ (verified on 16). Play Store app on 9–13 (not verified). |
| Library | `connect-client:1.2.0-alpha02` (**alpha**). Latest stable is **1.1.0**; latest alpha **1.2.0-alpha06** (per developer.android.com, Aug 2026; 1.2.0-alpha05+ lowers minSdk to 24). |
| Toolchain | JDK 21, Gradle 8.14.3, AGP 8.13.0, Kotlin 2.0.21. **Gradle 8.14 does not run on JDK 25** (Android Studio's bundled JBR). |
| Vendors | No vendor SDKs, Bluetooth or cloud APIs. Any Health Connect writer works. Do not assume every metric exists. |

## 7. Recommended fixes (next phase; ranked)

| Pri | Fix | Addresses |
|---|---|---|
| **P0** | Per-permission model: expose `grantedPermissions` to JS, read only granted types, and show "not shared" per metric. Request steps + sleep as core and HR/SpO₂ as optional. | SW-03 |
| **P0** | Aggregate API per local day (`StepsRecord.COUNT_TOTAL`, `SleepSessionRecord.SLEEP_DURATION_TOTAL`) via `aggregateGroupByPeriod`, so Health Connect de-duplicates by source priority. | SW-01, SW-02 |
| **P0** | Follow `pageToken` for raw reads (HR samples, SpO₂, sessions). | SW-02 |
| P1 | Sleep per night (session end date), exclude awake stages; accurate labels. | SW-04 |
| P1 | Separate `restingHr` (resting records only) from `avgHr`; label heuristics as estimates. | SW-05 |
| P1 | Average over days with data; show "n of 7 days". | SW-06 |
| P1 | Explicit stale/error state; ISO `lastSyncAt`; expose latest record time + data origin (enables "last data from your watch 3 h ago"). | SW-07, SW-15 |
| P2 | Remove the rationale filter from MainActivity; handle `SDK_UNAVAILABLE`; one plugin coroutine scope; serialise permission calls; one data hook on Insights. | SW-08…13 |
| P2 | Align `connect-client` and `connect-testing` versions (stable 1.1.x for the app if alpha APIs are not needed). | §5.1 caveat |
| P3 | Rounding, record time zones, replace the Bluetooth icon. | SW-14, SW-15 |

## 8. Physical-device test checklist (still pending)
Prepare an Android 13 phone (Health Connect from Play Store) **and** an Android 14+ phone, plus at least one wearable from any brand whose companion app writes to Health Connect. No specific brand is required or assumed.

1. **Install & availability:** with Health Connect missing (Android 13), the app reports it; unsupported devices are handled without a Play Store loop (SW-09).
2. **Permissions:** grant all; grant Steps + Sleep only (SW-03); deny; revoke in settings while open (expect process restart); the rationale link opens `PermissionsRationaleActivity` with no chooser (SW-08).
3. **Accuracy vs the companion app, same day:** steps with watch only, then phone + watch (SW-01); week/month on an active account (SW-02); a night crossing midnight and a nap (SW-04); a day with and without resting HR (SW-05); SpO₂ supported/unsupported; a week with missing nights (SW-06).
4. **Lifecycle:** background 5 min, then return (refresh); rotate during the permission UI; airplane mode (reads still work); profile switch (flag per profile).
5. **Time:** change time zone and check day boundaries (SW-14).
6. **Performance:** native call count on opening Insights (SW-11); smooth UI with 30 days of HR samples.
7. Record results in `docs/TESTING_AND_ISSUES.md`.

## 9. Implementation sequence (next phase)
1. Extend the JVM tests with the *correct* expectations (flip the `knownBug_*` tests one at a time).
2. P0 permission model → aggregate API → pagination.
3. P1 sleep, HR, averaging, stale state, data origin and recency.
4. P2 manifest and lifecycle hygiene; library version alignment.
5. Emulator run (`npm run e2e:android`), then Health Connect Toolbox scenarios, then the physical-device checklist.
6. Only then adjust the dashboard (no major dashboard changes before the data layer is correct).
