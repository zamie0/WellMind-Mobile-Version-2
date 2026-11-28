# Development Roadmap (offline edition)

Priorities: **P0** = next, **P1** = soon, **P2** = later, **P3** = nice to have. Issue IDs refer to
[TESTING_AND_ISSUES.md](TESTING_AND_ISSUES.md) and [SMARTWATCH_INTEGRATION_REVIEW.md](SMARTWATCH_INTEGRATION_REVIEW.md).

**Principles:**
- Fully offline.
- No backend or cloud service.
- **Brand-independent smartwatch support through Android Health Connect only.** No manufacturer SDKs, direct Bluetooth or vendor cloud APIs. Every metric is optional, because not every device writes every record type.
- Synthetic health data exists only in test code.

## ✅ Phase 1 — Android build and baseline verification (done, 2026-11-28)
- JDK 21 + Android SDK 36 toolchain set up. The debug APK builds (22 MB).
- Machine-specific Gradle JDK path removed; `local.properties` untracked.
- `npm run e2e` (browser, 36 steps), `npm run e2e:android` (emulator, 16 steps), native JVM tests (15).
- Smartwatch testing foundation:
  - `HealthRecordSource` boundary (native) and `HealthDataProvider` (web);
  - `FakeHealthConnectClient` and a synthetic web provider, both test-only;
  - characterization tests for SW-01…07, 11 and 14;
  - SW-03 reproduced on the emulator.

## Phase 2 — Smartwatch data correctness (next, highest priority)
Data layer first, dashboard later.
1. **P0** Per-permission model (SW-03).
   - Report granted permissions per metric; read only granted types.
   - Distinguish *Health Connect unavailable* / *permission not granted* / *no data* / *last data received at …*.
2. **P0** Aggregate API per local day for steps and sleep (SW-01, SW-02): Health Connect de-duplicates across sources by the user's priority settings.
3. **P0** Follow `pageToken` for raw reads (HR, SpO₂, sessions) (SW-02).
4. **P1** Sleep per night with stages (SW-04); resting vs average HR (SW-05); averages over days with data (SW-06).
5. **P1** Stale/error state with ISO `lastSyncAt`; expose latest record time and data origin package, so the UI can say "Last data from <app name> 3 h ago" without assuming a brand (SW-07, SW-15).
6. **P1** Flip each `knownBug_*` test to the correct expectation as it is fixed. Add tests for time zones and the 30-day history limit.
7. **P2** Align `connect-client` and `connect-testing` versions. Prefer stable 1.1.x unless an alpha-only API is needed (SW-T1).
8. **P2** Manifest and lifecycle hygiene: rationale filter, `SDK_UNAVAILABLE`, coroutine scope, permission launcher in `load()`, single Insights data hook (SW-08…13).

**Verification for Phase 2:**
- JVM tests.
- `npm run e2e:android` on the emulator.
- **Health Connect Toolbox** scenarios on the emulator: duplicates from two sources, overnight sleep, resting vs exercise HR, >1000 records.
- Then the physical-device checklist with at least one wearable of any brand, on Android 13 and 14+.

## Phase 3 — Smartwatch presentation (after Phase 2 is verified)
1. **P2** Dashboard wording that reflects the four states and labels heuristics (stress, recovery, sleep score) as estimates.
2. **P2** Optional per-metric display; replace the Bluetooth icon; show the data source.
3. **P3** Trends that combine mood and health data, clearly marked as non-clinical.

## Phase 4 — Data safety
1. **P1** Encrypted export/import of a profile (replacement for disabled backup) (ISS-08, ISS-07 on Android).
2. **P1** Reminder toggles request notification permission (ISS-18).
3. **P2** Optional encryption of profile data with a PIN-derived key (ISS-09).

## Phase 5 — Finish existing features and UX
- **P1** Badge counters (ISS-04).
- **P2** Remove the fake prediction confidence (ISS-05).
- **P2** Status-bar/safe-area overlap on Android 15+ (AND-11).
- **P2** Back button for sheets (ISS-12).
- **P2** Accessibility, BM localisation, code-splitting (ISS-13).
- **P2** Clinician review of MindBuddy lexicon and assessments (ISS-10, ISS-17).

## Phase 6 — Release
- **P1** Release signing (outside the repo), R8, versioning.
- **P1** Privacy policy and Health Connect declaration for Play.
- **P2** Capacitor 8.6.x update (AND-13); Gradle 9 readiness (AND-12).
- **P2** CI running `npm run check`, `npm run e2e`, `gradlew testDebugUnitTest assembleDebug` (emulator job optional).

## Deliberately out of scope
Backend, cloud sync, AI services, manufacturer SDKs, direct Bluetooth watch integration.
