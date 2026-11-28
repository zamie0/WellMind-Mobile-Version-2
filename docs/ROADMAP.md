# Development Roadmap (offline edition)

Priorities: **P0** = next, **P1** = soon, **P2** = later, **P3** = nice to have. Issue IDs refer to
[TESTING_AND_ISSUES.md](TESTING_AND_ISSUES.md).

## Phase A — Smartwatch reliability (highest priority)
Full detail in [SMARTWATCH_INTEGRATION_REVIEW.md](SMARTWATCH_INTEGRATION_REVIEW.md) §6–§8.
1. **P0** Set up an Android build machine (JDK 21 + SDK 36) and verify `assembleDebug` (ENV-01).
2. **P0** Kotlin unit tests for `HealthMetricsCalculator`.
3. **P0** Per-permission handling (SW-03); aggregate API for steps and sleep (SW-01); pagination (SW-02).
4. **P1** Sleep per night, resting vs average HR, averaging over days with data, stale-state handling (SW-04…07).
5. **P2** Manifest and lifecycle hygiene, stable `connect-client` version, de-duplicate reads (SW-08…13).
6. **P1** Run the physical-device checklist on two Android versions and at least one watch brand.

## Phase B — Data safety for an offline app
1. **P1** Encrypted export/import of a profile (file in user storage) as a replacement for cloud backup
   (backup is disabled; data is lost on uninstall today) (ISS-08).
2. **P1** Make the Privacy screen's export/delete buttons real (export all profile data; delete = delete profile) (ISS-07).
3. **P2** Optional encryption of profile data at rest with a key derived from the PIN (would also make the PIN
   meaningful against offline storage extraction).

## Phase C — Finish existing features
1. **P1** Record mindfulness/game completions so badges and insights work (ISS-04).
2. **P2** Journal edit/search; remove or label the mood-prediction "confidence" (ISS-05).
3. **P2** Replace community placeholders with curated offline content, or hide them.
4. **P2** Clinician review of the MindBuddy keyword lists and reply bank. Expand Malay coverage (ISS-10).

## Phase D — UX and accessibility
1. **P2** Text ≥ 12 px, contrast audit, `prefers-reduced-motion`, Bahasa Melayu localisation.
2. **P2** Make state-based sub-screens back-button aware (ISS-12).
3. **P3** Code-split routes (bundle is 1.0 MB) (ISS-13).

## Phase E — Release
1. **P1** Release signing, R8, versioning; Play data-safety form (health permissions require a privacy policy and Health Connect declaration).
2. **P2** CI: `npm run check` + Gradle assemble on each push.

## Deliberately out of scope
Re-introducing a backend, cloud sync, AI services, or direct Bluetooth watch integration. These would need
a new privacy and safety review.
