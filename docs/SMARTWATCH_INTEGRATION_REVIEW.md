# Smartwatch / Health Connect Integration Review

**Date:** 2026-11-28 · **Scope:** the code as shipped in the offline restoration · **Method:** static code review.
**Device testing:** **none.** No Android SDK, JDK, emulator, phone or watch was available, so the APK was
**not built** and nothing here has been verified on hardware. Each finding is labelled:
**CONFIRMED (code)**, meaning the defect follows directly from the code, or
**NEEDS DEVICE TEST**, meaning it is plausible from the code and platform behaviour but must be reproduced.

> **Bottom line**
> - The integration is **real**: it reads Health Connect records through a custom Kotlin Capacitor plugin.
>   No mock values reach the app (the old `health-server.mjs` mock was unused and has been deleted).
> - It is **not reliable yet**. The numbers can be **inflated** (steps and sleep from several data sources are
>   added together), **truncated** (only the first page of records is read), or **blocked entirely**
>   (if the user denies any one of the five permissions).
> - Several displayed values (stress, recovery, sleep score) are **app-made heuristics**, not watch data.
> - During this restoration I **only** scoped the "connected" flag per profile. No smartwatch behaviour was
>   changed; all fixes are listed below for the next phase.

---

## 1. Architecture and data flow

```mermaid
flowchart LR
  W[Smartwatch] -->|vendor app: Samsung Health, Fitbit, Wear OS, Mi Fitness…| HC[(Android Health Connect)]
  P[Phone sensors / Google Fit] --> HC
  subgraph APK[WellMind APK]
    MA[MainActivity.java<br/>registerPlugin HealthBridgePlugin] --> PL[HealthBridgePlugin.kt<br/>Capacitor plugin 'HealthBridge']
    PL --> REPO[HealthConnectRepository.kt<br/>client, permissions, readRecords]
    PL --> SR[HealthSnapshotReader.kt<br/>reads 5 record types]
    SR --> MC[HealthMetricsCalculator.kt<br/>per-day metrics + heuristics]
    REPO --> HC
  end
  subgraph Web[WebView: React]
    CL[native/health-connect/healthConnectClient.ts<br/>registerPlugin + web fallback] --> PL
    H1[features/smartwatch/useSmartwatchHealth.ts<br/>status, connect, snapshot 'day', 14-day history]
    H2[features/smartwatch/usePeriodHealthSnapshot.ts<br/>day/week/month snapshot]
    H1 --> CL
    H2 --> CL
    UI[SmartwatchInsights → ConnectSmartwatchCard / SmartwatchTutorial / SmartwatchMetricsDashboard / HealthMetricsCalendar<br/>insights/analytics/InsightsHealthPanels] --> H1
    UI --> H2
  end
```

**Call sequence (connect):**
1. `getHealthStatus` checks `getSdkStatus`, then `getGrantedPermissions`.
2. If not granted, `requestHealthPermissions` launches the Health Connect permission UI (`PermissionController` contract).
3. The result callback re-checks permissions.
4. JS calls `getHealthSnapshot({period:'day'})` and `getHealthHistory({days:14})`.
5. Kotlin reads raw records, buckets them per local calendar day and returns JSON.

**Storage:** nothing health-related is persisted except a per-profile flag `wm:<profile>:wellmind-health-connect-enabled`.
Health values live only in React state, and are re-read from Health Connect on every refresh.

**Offline:** Health Connect is an on-device store, so reads work without internet. Watch → Health Connect
syncing depends on the vendor app (often Bluetooth; some vendors sync via their cloud).

## 2. Supported metrics

| Metric | Record type | Permission | How it is computed | Source of truth? |
|---|---|---|---|---|
| Steps | `StepsRecord` | `READ_STEPS` | Sum of `count` of records whose **start** falls on the day (`HealthMetricsCalculator.kt:59-62`) | Device data, but see BUG-SW-01/02 |
| Sleep hours | `SleepSessionRecord` | `READ_SLEEP` | Minutes of session overlap with the calendar day (`:64-76`) | Device data, but see BUG-SW-03/04 |
| Heart rate | `RestingHeartRateRecord`, else `HeartRateRecord` samples | `READ_RESTING_HEART_RATE`, `READ_HEART_RATE` | Mean resting HR; falls back to the mean of **all** HR samples (`:78-91`) | Mixed; see BUG-SW-05 |
| SpO₂ | `OxygenSaturationRecord` | `READ_OXYGEN_SATURATION` | Mean percentage (`:93-98`) | Device data |
| Sleep score | — | — | Step function of hours (8h→92, 7h→84 …) (`:23-31`) | **App heuristic** |
| Stress level | — | — | Thresholds on (resting) HR: ≥82 High, ≥68 Medium (`:130`, `:178`) | **App heuristic, not clinical** |
| Recovery | — | — | `0.6×sleepScore + 0.4×(100−HR)` (`:137-139`, `:185-187`) | **App heuristic** |

Periods: `day` (local midnight → now), `week` (7 calendar days), `month` (30 calendar days). History: 14 days (`useSmartwatchHealth.ts:30`, clamped 1–30 natively).

## 3. Confirmed bugs (ranked, smartwatch first)

| ID | Pri | Finding | Evidence | Status |
|---|---|---|---|---|
| BUG-SW-01 | **P0** | **Steps and sleep from multiple apps are added together.** Raw records from every data origin (phone, watch app, Google Fit, Samsung Health…) are summed, so if two apps write the same walk the count roughly doubles. Health Connect's `aggregate()` API de-duplicates by the user's data-source priority, but `readAggregatedData` exists and is never called. | `HealthMetricsCalculator.kt:59-62`, `:64-76`; `HealthConnectRepository.kt:88` (unused) vs `:102-114` | CONFIRMED (code); size of the effect NEEDS DEVICE TEST |
| BUG-SW-02 | **P0** | **Only the first page of records is read.** `ReadRecordsRequest` is issued once and `pageToken` is ignored. Watches write many `StepsRecord`/`HeartRateRecord` entries per day; for week/month (and busy days) data beyond the first page (default page size up to 1000) is silently dropped, so totals are **too low**. | `HealthConnectRepository.kt:102-114`; `HealthSnapshotReader.kt:17-50` | CONFIRMED (code) |
| BUG-SW-03 | **P0** | **Denying any one permission disables the whole feature.** `hasPermissions` requires all 5 permissions (`containsAll`). The rationale screen calls SpO₂ "optional", and many watches cannot provide SpO₂ or resting HR. Users who grant only steps and sleep get "permissions are required" and no data at all. | `HealthConnectRepository.kt:85`; `HealthBridgePlugin.kt:39,73,92,188,217`; `PermissionsRationaleActivity.kt` text | CONFIRMED (code) |
| BUG-SW-04 | **P1** | **Sleep is attributed to calendar-day overlap**, so last night's 23:00–07:00 session counts 1h to yesterday and 7h to today. The dashboard labels the day value "last night" (`SmartwatchMetricsDashboard.tsx:40`) although it is only the after-midnight part. Overlapping sessions from two apps are double-counted (see SW-01), and awake stages inside a session are counted as sleep. | `HealthMetricsCalculator.kt:64-76` | CONFIRMED (code) |
| BUG-SW-05 | **P1** | **"Resting HR" is not always resting.** When no `RestingHeartRateRecord` exists, the mean of all heart-rate samples (including exercise) is returned in the `restingHr` field, and stress/recovery are derived from it. The UI then says "Average for this period" (`SmartwatchMetricsDashboard.tsx:48`). | `HealthMetricsCalculator.kt:78-91`, `:130-139` | CONFIRMED (code) |
| BUG-SW-06 | **P1** | **Period averages count days without data as zero.** `avgSleepHours = total / days.size` includes nights the watch was not worn, so weekly/monthly sleep is understated. HR/SpO₂ correctly filter zeros; sleep does not. | `HealthMetricsCalculator.kt:163` | CONFIRMED (code) |
| BUG-SW-07 | **P1** | **The status can stay "connected" with stale data.** On any refresh error, or after permissions are revoked mid-session, the hook keeps `state='connected'` while a previous snapshot exists. The UI shows old numbers with no "stale" indicator. `lastSyncAt` holds only a time (`toLocaleTimeString`), not a date. | `useSmartwatchHealth.ts:50-73`; `healthConnectClient.ts:65` | CONFIRMED (code) |
| BUG-SW-08 | **P2** | **Duplicate `ACTION_SHOW_PERMISSIONS_RATIONALE` filters.** The intent filter is on both `MainActivity` and `PermissionsRationaleActivity`, so on Android ≤ 13 Health Connect may show a chooser or open the main app instead of the rationale. | `AndroidManifest.xml:51` (MainActivity) and `:60` | CONFIRMED (manifest); behaviour NEEDS DEVICE TEST |
| BUG-SW-09 | **P2** | **Wrong redirect when Health Connect is unsupported.** For `SDK_UNAVAILABLE` (device not supported), the plugin still opens the Play Store to install Health Connect. | `HealthBridgePlugin.kt:126-137` | CONFIRMED (code) |
| BUG-SW-10 | **P2** | **Concurrent permission requests can hang.** A second request overwrites `pendingCall`, so the first JS promise never resolves. | `HealthBridgePlugin.kt:104` | CONFIRMED (code) |
| BUG-SW-11 | **P2** | **Duplicate native reads on Insights.** Insights mounts `useSmartwatchHealth` (status + day snapshot + history) **and** `InsightsHealthPanels → usePeriodHealthSnapshot` (status + snapshot), so the `day` snapshot is read twice on every open and on each visibility change. | `Insights.tsx:49`; `InsightsHealthPanels.tsx:15` | CONFIRMED (code) |
| BUG-SW-12 | **P2** | **"Readiness" mixes watch and mood data.** It falls back to `100 − moodStressIndex` when recovery is 0, mixing data sources in one bar without saying so. | `SmartwatchMetricsDashboard.tsx:60` | CONFIRMED (code) |
| BUG-SW-13 | **P3** | Unscoped `CoroutineScope(Dispatchers.IO)` per call (should be a plugin-scoped `SupervisorJob` cancelled in `handleOnDestroy`); `runOnUiThread { CoroutineScope(IO).launch }` wrapper is redundant. | `HealthBridgePlugin.kt:38,71,90,185-202,214` | CONFIRMED (code) |
| BUG-SW-14 | **P3** | Values are truncated, not rounded (`toInt()` on averages: 61.9 bpm → 61). Day bucketing uses `ZoneId.systemDefault()` and ignores each record's `zoneOffset`, so travel across time zones shifts data. | `HealthMetricsCalculator.kt:83,90,97`; `:200-208` | CONFIRMED (code) |
| BUG-SW-15 | **P3** | The UI uses a **Bluetooth** icon although the integration is Health Connect, not Bluetooth. No data source (which watch/app) is shown, so users cannot tell phone steps from watch steps. | `ConnectSmartwatchCard.tsx:2,30` | CONFIRMED (code) |

## 4. Potential problems that need device testing

| ID | Concern | Why |
|---|---|---|
| DEV-SW-01 | `registerForActivityResult` called in `handleOnStart` | Registration must happen before the Activity reaches STARTED. Capacitor calls `handleOnStart` from `onStart`, which is normally still before `ON_START` is dispatched, but this is fragile. Capacitor's `@ActivityCallback`/`startActivityForResult` or registration in `load()` is the documented path. Verify the permission dialog opens on Android 10, 13 and 14+. |
| DEV-SW-02 | The `resume` listener is attached to `window` | Capacitor dispatches its legacy `resume` event on `document` (non-bubbling), so `useSmartwatchHealth.ts:185` probably never fires. The `visibilitychange` handler covers the refresh. Confirm the data refreshes after returning from Health Connect settings. |
| DEV-SW-03 | Historical read limit | By default Health Connect only lets an app read data from 30 days before permission was first granted (`PERMISSION_READ_HEALTH_DATA_HISTORY` lifts this on newer versions). The month view and newly installed apps may show partial data. |
| DEV-SW-04 | Background reads | Reads in the background throw `SecurityException`. The JS skips refresh while hidden, but the race on app pause has not been verified. |
| DEV-SW-05 | Android 14+ built-in Health Connect | `openHealthConnect` uses `android.health.connect.action.HEALTH_HOME_SETTINGS` on 34+, which opens Health Connect home, not WellMind's permission page (`ACTION_MANAGE_HEALTH_PERMISSIONS` with the package would be more direct). |
| DEV-SW-06 | `connect-client:1.2.0-alpha02` | This is an **alpha** library. API/behaviour changes and compile-SDK requirements must be checked against a stable release (1.1.x) when building. |
| DEV-SW-07 | Vendor coverage | Samsung Health, Fitbit, Garmin Connect, Mi Fitness, etc. write different record types; many write no `RestingHeartRateRecord` or `OxygenSaturationRecord`. |
| DEV-SW-08 | Duplicate records | Measure SW-01 with phone + watch both writing steps. |

## 5. Compatibility limitations

- **Android only.** In the browser or on iOS the web fallback reports "available in the Android app". No HealthKit support.
- **minSdk 26.** Health Connect needs the Health Connect app on Android 9–13 (Play Store) and is built into Android 14+.
- **compileSdk/targetSdk 36**, Kotlin 2.0.21, AGP 8.13, Java 21 toolchain. These are not built in this environment.
- **Health Connect only.** Watches whose companion app does not write to Health Connect (or writes only to its own cloud) provide no data. **Direct Bluetooth integration is not recommended**: there is no evidence it is needed, and it would mean per-vendor protocols.
- Metrics are **wellness indicators, not medical measurements**. Stress/recovery/sleep-score are app heuristics.

## 6. Recommended fixes (ranked)

| Pri | Fix | Addresses | Effort |
|---|---|---|---|
| **P0** | Use `aggregate()` / `aggregateGroupByPeriod()` with `StepsRecord.COUNT_TOTAL` and `SleepSessionRecord.SLEEP_DURATION_TOTAL` per local day. Health Connect then de-duplicates across sources by the user's priority. | SW-01, SW-02 (steps/sleep), SW-04 | M |
| **P0** | Treat permissions individually: return `grantedPermissions` to JS, read only granted types, and show "not shared" per metric instead of failing. Request steps+sleep as core and HR/SpO₂ as optional. | SW-03 | M |
| **P0** | For record reads that must stay raw (HR samples), loop on `pageToken` until it is null. | SW-02 | S |
| P1 | Report sleep per night (session end date) and exclude awake stages (`SleepSessionRecord.stages`). Label the day view accurately. | SW-04 | M |
| P1 | Return `restingHr` only from `RestingHeartRateRecord` (or the HR minimum over sleep), plus a separate `avgHr`. Label the stress/recovery heuristics as estimates. | SW-05 | S |
| P1 | Average sleep only over days that have data. Show "n of 7 days". | SW-06 | S |
| P1 | Add an `isStale`/`lastSyncAt` timestamp (ISO) and an error banner. Drop to `disconnected` when permissions are revoked. | SW-07 | S |
| P2 | Remove the rationale filter from `MainActivity`. Handle `SDK_UNAVAILABLE` without the Play Store. Reject or queue concurrent permission calls. Use one plugin coroutine scope. | SW-08/09/10/13 | S |
| P2 | Single smartwatch data source on Insights (one hook/provider) to stop duplicate reads. | SW-11 | S |
| P2 | Move to a stable `connect-client` (1.1.x) unless an alpha-only API is required. Register the permission launcher in `load()`. | DEV-SW-01/06 | S |
| P3 | Show data origin (`metadata.dataOrigin.packageName` → "Samsung Health", "Fitbit"…) and device type; replace the Bluetooth icon. | SW-15 | M |
| P3 | Round instead of truncating; use record `zoneOffset` for day bucketing. | SW-14 | S |
| P3 | Kotlin unit tests for `HealthMetricsCalculator` with synthetic records (the repository already takes a `clientProvider` for injection). | all | M |

## 7. Physical-device test checklist

Prepare: Android 13 phone (Health Connect from Play Store) **and** an Android 14/15 phone (built-in), a watch whose app writes to Health Connect (e.g. Galaxy Watch + Samsung Health, Pixel Watch + Fitbit), and known reference values from the vendor app.

1. **Install & availability**
   - [ ] Fresh install on Android 13 without Health Connect: the app reports "not installed" and Connect opens the Play Store.
   - [ ] On an unsupported device (emulator without Play), there is no Play Store redirect loop (SW-09).
2. **Permissions**
   - [ ] Grant all 5: the dashboard shows data.
   - [ ] Grant only Steps + Sleep: today the feature **fails** (SW-03). Record the behaviour.
   - [ ] Deny all, then Continue: a clear message is shown and there is no crash.
   - [ ] Revoke in system settings while the app is open, then return: the state should change to not connected (SW-07).
   - [ ] The rationale link from Health Connect opens `PermissionsRationaleActivity` (no chooser) on 13 and on 14+ (SW-08).
3. **Accuracy** (compare with the vendor app, same day)
   - [ ] Steps today with watch only, then with phone + watch both counting (SW-01).
   - [ ] Steps for week and month on a heavy-activity account (pagination, SW-02).
   - [ ] Last night's sleep crossing midnight; a nap (SW-04).
   - [ ] Resting HR on a day with and without a resting record (SW-05).
   - [ ] SpO₂ on a watch that supports it and one that does not.
   - [ ] A week with 2 nights not worn (SW-06).
4. **Lifecycle**
   - [ ] Open the app, background it for 5 min, return: the data refreshes (DEV-SW-02).
   - [ ] Rotate the screen and switch dark mode during the permission dialog (activity recreation).
   - [ ] Airplane mode: cached Health Connect data still loads.
   - [ ] Switch WellMind profile: the connected flag is per profile (implemented in this restoration).
5. **Time**
   - [ ] Change the device time zone, then check day boundaries (SW-14).
6. **Performance**
   - [ ] Count native calls when opening Insights (SW-11); the UI should stay smooth with 30 days of HR data.

## 8. Recommended implementation sequence

1. Add Kotlin unit tests around `HealthMetricsCalculator` (fake records), so behaviour changes are measurable.
2. P0: per-permission handling → aggregate API for steps and sleep → pagination for HR/SpO₂.
3. P1: sleep-per-night, resting vs average HR, averaging over data days, stale state.
4. Manifest and lifecycle hygiene (P2), stable library version, permission launcher in `load()`.
5. Run the device checklist on two Android versions and one or two watch brands. Record the results in `docs/TESTING_AND_ISSUES.md`.
6. P3: data-origin display and UI wording.
