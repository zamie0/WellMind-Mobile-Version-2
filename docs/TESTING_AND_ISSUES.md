# Testing Results and Issue Register

**Last verified:** 2026-11-28 (Phase 1: Android build and baseline verification, version 2.1.1).
Every check marked **PASS** was actually executed. **NOT RUN** items state why.

## 1. Verification summary

| Check | Command | Result |
|---|---|---|
| Install from lockfile | `npm ci` | **PASS** (npm 11 notes that `esbuild`'s install script is unapproved; it has no effect on build/tests) |
| TypeScript | `npm run typecheck` | **PASS**: 0 errors |
| ESLint | `npm run lint` | **PASS**: 0 errors, 14 pre-existing `react-hooks/exhaustive-deps` warnings |
| Unit + UI tests (Vitest) | `npm test` | **PASS**: 8 files, **59 tests** |
| Production build | `npm run build` | **PASS**: 1.01 MB JS (280 kB gzip) |
| Browser E2E (system Chrome, network disabled) | `npm run e2e` | **PASS 36/36** steps, 0 external requests |
| Capacitor sync | `npx cap sync android` | **PASS**: plugins `@capacitor/app` 8.1.2, `@capacitor/local-notifications` 8.2.0. `npx cap doctor`: "Android looking great" |
| Native JVM unit tests | `gradlew testDebugUnitTest` | **PASS**: 15 tests (`HealthMetricsCalculatorTest` 11, `HealthSnapshotReaderTest` 4) |
| Android debug build | `npm run android:build` (`gradlew assembleDebug`) | **PASS**: BUILD SUCCESSFUL (JDK 21, Gradle 8.14.3, AGP 8.13.0) |
| APK inspection | `aapt2 dump badging/xmltree`, DEX/assets scan | **PASS** (see §1.3) |
| On-device offline smoke test (emulator, Android 16 / API 36, airplane mode) | `npm run e2e:android` | **PASS 16/16** |
| Physical phone / smartwatch | — | **NOT RUN**: no device or wearable available |

### 1.1 Android environment (reference machine)
- **JDK:** Eclipse Temurin 21.0.13.1+2 (`%USERPROFILE%\.jdks`). Android Studio's bundled JBR 25 is **not** usable with Gradle 8.14.
- **SDK** (`%LOCALAPPDATA%\Android\Sdk`):
  - cmdline-tools 23.0.0 (Android CLI 1.1; `sdkmanager` deprecated)
  - platform-tools 37.0.3
  - platforms/android-36
  - build-tools 36.0.0 and 35.0.0
  - emulator 37.3.10 (WHPX acceleration)
  - system image android-36 google_apis x86_64
- **AVD:** `WellMind_API36` (pixel_6).
- **User env vars set:** `JAVA_HOME`, `ANDROID_HOME`, `ANDROID_SDK_ROOT`, and `Path` entries for the JDK, platform-tools and cmdline-tools.

### 1.2 Build fixes made in Phase 1
- `android/gradle.properties` contained `org.gradle.java.home` / `org.gradle.java.installations.paths` pointing at
  `C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot` from the original developer machine. It **broke the build
  everywhere else** ("Java home supplied is invalid"). Removed; `JAVA_HOME` is used.
- `android/local.properties` was still tracked in Git. The previous changelog said it had been untracked, which was
  **incorrect** (a commit split re-added it). Now untracked and gitignored. Its content (an SDK path) was already public
  before 2.1.0.

### 1.3 APK facts (`android/app/build/outputs/apk/debug/app-debug.apk`, not committed)
- Size **23,082,610 bytes (22.0 MB)**, debug-signed.
- `com.zami.wellmind`, versionCode 1 / 1.0, minSdk 26, target/compile SDK 36.
- **Permissions:**
  - 5 × `android.permission.health.READ_*` (steps, heart rate, resting HR, sleep, SpO₂)
  - `POST_NOTIFICATIONS`, `INTERNET`
  - from local-notifications: `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`
  - **No** camera, microphone or storage permissions.
- `allowBackup=false`. No `usesCleartextTraffic`.
- **Activities:** `MainActivity`; `PermissionsRationaleActivity`; a `ViewPermissionUsageActivity` alias with `VIEW_PERMISSION_USAGE` + `HEALTH_PERMISSIONS`.
- **Queries:** `com.google.android.apps.healthdata`.
- **DEX contains:**
  - `HealthBridgePlugin`, `HealthConnectRepository`, `HealthMetricsCalculator`
  - `androidx.health.connect.client.HealthConnectClient`
  - `AppPlugin`, `LocalNotificationsPlugin`
  - **No** Firebase, push-notification or camera classes.
- **Assets:** `capacitor.plugins.json` lists `App` and `LocalNotifications`; `HealthBridge` is registered in code. The offline web bundle is in `assets/public`.

### 1.4 On-device results (`npm run e2e:android`, emulator, airplane mode)
| Step | Result |
|---|---|
| App starts offline in the native WebView at `https://localhost` (secure context) | PASS |
| Native bridge exposes `HealthBridge`, `LocalNotifications`, `App` | PASS |
| First-launch prompt (notifications only) can be skipped | PASS |
| Create profile with PIN; onboarding | PASS |
| Mood check-in and journal entry | PASS |
| Local notifications refused without permission; scheduled and pending once granted | PASS |
| Process killed and restarted → PIN required (wrong PIN rejected) → data persisted | PASS |
| Daily check-in reminder (id 1001, 09:00) scheduled natively after unlock | PASS |
| Hardware back button returns from Support to Home | PASS |
| PHQ-9 item 9 → crisis lines | PASS |
| MindBuddy "not AI" disclosure; Malay crisis phrase ("nak bunuh diri") opens helplines | PASS |
| Health Connect available (sdkStatus 3), not permitted; Insights shows "Link Smartwatch" | PASS |
| "Continue to Health Connect" opens the system permission UI; cancelling keeps the app disconnected | PASS |
| Steps-only permission → snapshot refused (**SW-03 reproduced**) | PASS (bug confirmed) |
| All permissions → real day/month snapshot and 14-day history from Health Connect, all 0, no mock values | PASS |
| Dashboard connects and shows "No data" | PASS |

Screenshots and the JSON report are written to `e2e/output/android/` (gitignored).

### 1.5 Not verified
- A physical phone; Android 9–13 (Play Store Health Connect); any wearable; real health records.
- Delivery of the daily reminder over several days; notification behaviour in Doze or after a reboot.
- Release build (not configured), Play Store requirements.
- Audio output, accessibility, and full visual QA on device.

---

## 2. Issue register

Severity: Critical / High / Medium / Low · Priority P0–P3 · Complexity S (<1 day) / M (1–3 days) / L (1–2 weeks).

### 2.1 Smartwatch / Health Connect (highest priority)
Details, line references and fixes: [SMARTWATCH_INTEGRATION_REVIEW.md](SMARTWATCH_INTEGRATION_REVIEW.md) §3 and §7.

| ID | Description | Sev | Pri | Cx | Verification |
|---|---|---|---|---|---|
| SW-03 | Any denied permission disables all health data | High | P0 | M | Code · JVM test · **emulator** |
| SW-01 | Overlapping records from several apps double-counted (steps, sleep) | High | P0 | M | Code · JVM test |
| SW-02 | Only the first page (1000 records) read | High | P0 | S | Code · JVM test (Google's fake client) |
| SW-04 | Overnight sleep split at midnight; awake stages counted | Medium | P1 | M | Code · JVM test |
| SW-05 | "Resting HR" may be the average of all samples | Medium | P1 | S | Code · JVM test |
| SW-06 | Period sleep average includes days without data | Medium | P1 | S | Code · JVM test |
| SW-07 | Failed refresh keeps "connected" + stale values | Medium | P1 | S | Code · hook test |
| SW-08 | Duplicate rationale intent filter | Medium | P2 | S | Merged manifest of built APK |
| SW-09…15 | Unsupported-device redirect, concurrent calls, duplicate reads (hook test), mixed readiness, coroutine scope, rounding/time zone (JVM test), no data origin + Bluetooth icon | Low | P2–P3 | S–M | Code / tests |
| SW-T1 | `connect-testing` puts `connect-client 1.2.0-alpha05` on the test classpath; the app ships `1.2.0-alpha02` (alpha) | Low | P2 | S | Gradle dependency report |

### 2.2 Android / platform
| ID | Description | Root cause | Files | Sev | Pri | Fix | Cx | Verification |
|---|---|---|---|---|---|---|---|---|
| AND-11 | Scrolled page content draws under the status bar on Android 16 (text visible behind the clock) | targetSdk 36 enforces edge-to-edge; pages lack a consistent top safe-area inset | page headers / layout | Medium | P2 | Apply `env(safe-area-inset-top)` consistently, or configure Capacitor SystemBars | S–M | Emulator screenshots |
| AND-12 | Gradle reports deprecated features incompatible with Gradle 9 | AGP/Capacitor build scripts | `android/*.gradle` | Low | P3 | Review with `--warning-mode all` before upgrading Gradle | S | Build log |
| AND-13 | Capacitor 8.0.0 (latest 8.6.3) | Not updated in this phase | `package.json` | Low | P3 | Update core/android/cli together; re-run all checks | S | `cap doctor` |
| AND-05 | Release build unsigned; no R8; version 1/1.0 | Not configured | `android/app/build.gradle` | Medium | P1 | Release signing outside repo | S | Code |

### 2.3 Confirmed bugs (non-smartwatch)
| ID | Description | Files | Sev | Pri | Cx | Verification |
|---|---|---|---|---|---|---|
| ISS-18 | **Reminder toggles never request notification permission.** After "Skip for now", the daily reminder shows as on but is silently not scheduled (the user must enable notifications in Android settings). | `features/profile/NotificationsSettings.tsx`, `native/notifications/localNotifications.ts` | Medium | P1 | S | Code · emulator (scheduling refused without permission) |
| ISS-04 | Several badges can never be earned (counters never incremented) | `stores/wellmindStore.ts` | Medium | P1 | S–M | Code |
| ISS-05 | Mood prediction shows a fixed "confidence %" | `stores/wellmindStore.ts` | Medium | P2 | S | Code |
| ISS-07 | Data export unavailable in the Android app (stated in UI) | `features/profile/PrivacySettings.tsx` | Medium | P1 | M | Code |
| ISS-12 | Sheets/sub-screens are component state; Android back leaves the route instead of closing them | `features/profile/Profile.tsx`, Home sheets | Low | P2 | M | Code (route-level back verified on emulator) |
| ISS-14 | 14 `react-hooks/exhaustive-deps` warnings | exercises, games, MindBuddyChat | Low | P3 | S | Lint |

### 2.4 Limitations and trade-offs
| ID | Description | Sev | Pri |
|---|---|---|---|
| ISS-08 | No backup (`allowBackup=false`); data lost on uninstall | Medium | P1 |
| ISS-09 | PIN is a privacy lock; local data unencrypted | Medium | P2 |
| ISS-10 | MindBuddy is keyword/rule-based; limited Malay coverage | Medium | P2 |
| ISS-11 | Community catalogues are static demo content | Low | P2 |
| ISS-13 | 1.0 MB JS chunk; 0.9–1.4 MB logo PNGs (APK 22 MB debug) | Low | P3 |
| ISS-15 | PIN setup needs a secure context in dev (use localhost) | Low | P3 |
| ISS-16 | TypeScript `strict` off | Low | P3 |
| ISS-17 | No clinical validation; crisis numbers not re-verified | Medium | P1 |

### 2.5 Environmental blockers
| ID | Blocker | Status |
|---|---|---|
| ENV-01 | No JDK/SDK | **Resolved in Phase 1** (JDK 21 + SDK 36 installed; APK built) |
| ENV-02 | No physical phone or wearable | Open. The emulator covers platform behaviour; real-data accuracy needs hardware. |
| ENV-03 | Git history contains a vendored third-party keystore and Next.js output | History not rewritten (no approval) |
| ENV-04 | Archived online-version audit describes weaknesses of the retired backend | Reviewed: no secrets or personal data. Kept with a notice (see `docs/archive/README.md`). If the old Render service, database or Azure key still exist, decommission or rotate them. |

### 2.6 Fixed (for reference)
- **Phase 1:**
  - machine-specific `org.gradle.java.home` broke builds;
  - `android/local.properties` still tracked;
  - brand-specific smartwatch tutorial text.
- **Offline restoration (2.1.0):**
  - streak; PSS-4 reverse scoring; PHQ-9 item 9;
  - MindBuddy crisis downgrade; crisis matching;
  - PIN bypass; per-profile isolation; permission prompt loop;
  - undefined Tailwind colours; misleading messages; `switch` class;
  - TypeScript and ESLint errors.
