# Testing Results and Issue Register

**Last verified:** 2026-11-28 (offline restoration, version 2.1.0).
Every check marked **PASS** below was actually executed. Checks that were not run are marked **NOT RUN** with the reason.

## 1. Verification summary

| Check | Command | Result |
|---|---|---|
| Install from lockfile | `npm ci` | **PASS**: npm 11 warns that `esbuild`'s install script was not approved; builds and tests work regardless |
| Dev server | `npm run dev` | **PASS**: Vite serves `http://localhost:8080`; app opens with no backend or `.env` |
| TypeScript | `npm run typecheck` | **PASS**: 0 errors (baseline before restoration: 7 errors) |
| ESLint | `npm run lint` | **PASS (0 errors)**: 14 warnings, all `react-hooks/exhaustive-deps` in pre-existing exercises/games/MindBuddy code (baseline: 23 errors, 24 warnings) |
| Unit + UI tests | `npm test` | **PASS**: 7 files, 48 tests |
| Production build | `npm run build` | **PASS**: 1.01 MB JS (280 kB gzip), 70 kB CSS, bundled fonts (baseline: 1.31 MB JS) |
| Capacitor sync | `npx cap sync android` | **PASS**: plugins: `@capacitor/app`, `@capacitor/local-notifications` (+ custom HealthBridge) |
| Real browser, offline (headless Chrome, 390×844, network disabled) | scripted Playwright run against `vite preview` | **PASS 22/22** core-flow steps + **21/21** games/pet/settings steps; **0 external requests** |
| Android Gradle build | `gradlew assembleDebug` | **NOT RUN**: no JDK and no Android SDK installed (ENV-01) |
| Physical Android device / smartwatch | — | **NOT RUN**: no device available (ENV-02) |

### Automated tests (`npm test`)
| File | Covers |
|---|---|
| `src/services/security/pin.test.ts` | PIN format, PBKDF2 hash/verify, random salt, lockout schedule |
| `src/stores/profileStore.test.ts` | Offline profile creation; **data isolation** (mood, journal, MindBuddy, assessments) between profiles; PIN required/lockout/unlock; profile deletion wipes data; migration from the online version |
| `src/stores/wellmindStore.test.ts` | Streak: first day, same day, consecutive days < 24 h apart, reset after a gap |
| `src/features/assessments/assessmentScoring.test.ts` | PHQ-9/GAD-7 cut-offs, **PHQ-9 item 9 safety flag**, **PSS-4 reverse scoring** |
| `src/services/mindbuddy/mindbuddy.test.ts` | Crisis triggers (EN, BM, "lol"), false-positive guard, offline detection, no crisis downgrade on repeat, crisis replies include helplines, no AI/counselor claims |
| `src/test/offline.test.ts` | No `fetch`/XHR/WebSocket/socket.io/EventSource/beacon, no `VITE_*` secrets, no remote URLs, no Render/MongoDB/Azure/OpenAI/Firebase references in source |
| `src/test/app.smoke.test.tsx` | jsdom first launch → create profile → skip PIN → onboarding → Home with `fetch` stubbed to throw; "Skip for now" on the notification prompt is remembered; PIN asked again after restart |

### Real-browser scenario results
Executed in headless Chrome with the network **disabled** (except where a page reload was required, since there is no service worker in the browser build):

| Scenario | Result |
|---|---|
| First launch without internet → profile gate | PASS |
| Notification prompt lists only notifications; "Skip for now" | PASS |
| Create local profile, set 6-digit PIN, onboarding | PASS |
| Mood check-in; streak shows 1 | PASS |
| Journal entry saved | PASS |
| Restart (reload) → PIN required; wrong PIN rejected; correct PIN unlocks; mood and journal persisted | PASS |
| PHQ-9 with item 9 > 0 → crisis guidance with helplines | PASS |
| Insights, Mindfulness (Box Breathing), Support tab offline notice | PASS |
| MindBuddy pet; chat shows "not AI, not a counselor"; "i want to die lol" opens crisis modal; normal reply | PASS |
| Profile → "Lock & switch profile"; second profile sees 0 journal entries from the first | PASS |
| All 16 relax games open and accept input without runtime errors | PASS |
| Ambient sounds sheet, virtual pet feed, achievements, wellness plan, notification settings | PASS |
| External (non-localhost) network requests across all runs | **0** |
| Page (runtime) errors | **0** |

Note: the only failed request was the app's own logo from `localhost` while Chrome's offline emulation was active
(it blocks localhost too). In the APK the logo is a packaged asset. Not a defect.

### What was not verified
- Android build, install and runtime behaviour (ENV-01/02).
- Health Connect on a device (see [SMARTWATCH_INTEGRATION_REVIEW.md](SMARTWATCH_INTEGRATION_REVIEW.md) §7).
- Native daily reminder delivery, notification permission on Android 13+, exact-alarm behaviour on Android 12+.
- Android hardware back button.
- Ambient sound audio output (headless browser), game logic correctness beyond "opens and accepts input".
- Accessibility (screen reader, contrast) and visual design beyond the screenshots reviewed.

---

## 2. Issue register

Severity: Critical / High / Medium / Low. Priority: P0 (next) – P3. Complexity: S (<1 day), M (1–3 days), L (1–2 weeks).

### 2.1 Smartwatch / Health Connect (highest priority)
Full analysis, evidence and fixes: [SMARTWATCH_INTEGRATION_REVIEW.md](SMARTWATCH_INTEGRATION_REVIEW.md).

| ID | Feature | Description | Root cause | Files | Sev | Pri | Fix | Cx | Verification |
|---|---|---|---|---|---|---|---|---|---|
| SW-01 | Steps/sleep | Totals inflated when several apps write the same activity | Raw records summed; aggregate API unused | `HealthMetricsCalculator.kt:59-76`, `HealthConnectRepository.kt:88` | High | P0 | Use `aggregate` per day | M | Confirmed (code); magnitude needs device |
| SW-02 | All metrics | Data beyond the first page dropped (week/month undercount) | `pageToken` ignored | `HealthConnectRepository.kt:102-114` | High | P0 | Paginate / aggregate | S | Confirmed (code) |
| SW-03 | Connect | Denying any one permission disables the whole feature | `containsAll` of 5 permissions | `HealthConnectRepository.kt:85`, `HealthBridgePlugin.kt:39,73,92,188,217` | High | P0 | Per-permission reads | M | Confirmed (code) |
| SW-04 | Sleep | Night split across days; "last night" label wrong; awake stages counted | Calendar-day overlap | `HealthMetricsCalculator.kt:64-76`, `SmartwatchMetricsDashboard.tsx:40` | Medium | P1 | Sleep per session end; stages | M | Confirmed (code) |
| SW-05 | Heart rate | "Resting HR" may be the average of all samples | Fallback to `HeartRateRecord` | `HealthMetricsCalculator.kt:78-91` | Medium | P1 | Separate resting vs avg | S | Confirmed (code) |
| SW-06 | Sleep | Period average counts days without data as 0 | Divides by all days | `HealthMetricsCalculator.kt:163` | Medium | P1 | Average over data days | S | Confirmed (code) |
| SW-07 | Status | Stays "connected" with stale data; revocation not reflected; sync time without date | Error paths keep `connected` | `useSmartwatchHealth.ts:50-73`, `healthConnectClient.ts:65` | Medium | P1 | Stale flag, ISO timestamp | S | Confirmed (code) |
| SW-08 | Permissions UI | Rationale intent filter on two activities | Manifest duplicate | `AndroidManifest.xml:51,60` | Medium | P2 | Remove from MainActivity | S | Code; behaviour needs device |
| SW-09…15 | Various | Unsupported-device redirect, concurrent calls, duplicate reads, mixed readiness, coroutine scopes, truncation/time zones, Bluetooth icon | see review | see review | Low | P2–P3 | see review | S–M | Confirmed (code) |
| DEV-SW-01…08 | Lifecycle/compat | Launcher registration timing, `resume` event target, 30-day history limit, background reads, Android 14 settings intent, alpha library, vendor coverage | — | see review | — | P1–P2 | Device test | — | **Needs device test** |

### 2.2 Confirmed bugs (non-smartwatch, still open)

| ID | Feature | Description | Root cause | Files | Sev | Pri | Fix | Cx | Verification |
|---|---|---|---|---|---|---|---|---|---|
| ISS-04 | Achievements | Breathing/meditation/gratitude/exercise/community/weekly/monthly/consistency badges can never be earned | Counters are never incremented (no callers of `addBreathingExercise` etc.) | `stores/wellmindStore.ts` (achievement actions), `features/mindfulness/exercises/*` | Medium | P1 | Call counters on completion | S–M | Confirmed (code) |
| ISS-05 | Insights | Mood prediction shows a fixed "confidence %" that is not computed from data | Hard-coded values | `stores/wellmindStore.ts` `generateMoodPrediction` | Medium | P2 | Remove % or label as rough trend | S | Confirmed (code) |
| ISS-07 | Privacy | Export does not work in the Android app (blob download unsupported in WebView). It says so instead of pretending. | No file-export plugin | `features/profile/PrivacySettings.tsx` | Medium | P1 | `@capacitor/filesystem` + share sheet | M | Confirmed (code); browser export verified only by code |
| ISS-12 | Navigation | Sheets and profile sub-screens are component state, so Android back leaves the route instead of closing them | State-based navigation | `features/profile/Profile.tsx`, Home sheets | Low | P2 | Route-based sub-screens or back-handler stack | M | Confirmed (code); needs device |
| ISS-14 | Code quality | 14 `react-hooks/exhaustive-deps` warnings | Pre-existing effects | exercises, games, MindBuddyChat | Low | P3 | Refactor effects | S | Confirmed (lint) |

### 2.3 Limitations and design trade-offs

| ID | Area | Description | Sev | Pri | Recommendation | Cx |
|---|---|---|---|---|---|---|
| ISS-08 | Data | No backup: `allowBackup="false"` (privacy) means data is lost on uninstall or a new phone | Medium | P1 | Encrypted export/import | M |
| ISS-09 | Security | The PIN is a privacy lock. Data in `localStorage` is unencrypted, and a copied app sandbox allows offline PIN brute force. | Medium | P2 | Encrypt profile data with a PIN-derived key; Android Keystore | L |
| ISS-10 | MindBuddy | Keyword/rule-based detection misses paraphrases and may misread context. Malay coverage is basic. Reply bank is small. | Medium | P2 | Clinician-reviewed lexicon, larger reply bank, more tests | M |
| ISS-11 | Content | Community, events, mentors, volunteering and programs are static demo catalogues | Low | P2 | Curated offline content or hide | M |
| ISS-13 | Performance | Single 1.0 MB JS chunk; logo PNGs 0.9–1.4 MB | Low | P3 | Route code-splitting; compress images | S |
| ISS-15 | Dev | PIN setup fails when the dev server is opened over a LAN IP (WebCrypto needs a secure context) | Low | P3 | Documented; use localhost | — |
| ISS-16 | Types | TypeScript `strict` is off | Low | P3 | Enable gradually | L |
| ISS-17 | Safety | Assessments and MindBuddy are not clinically validated in this app; crisis numbers not re-verified in this audit | Medium | P1 | Clinical/ethics review before any user study | — |

### 2.4 Environmental blockers

| ID | Blocker | Impact | Resolution |
|---|---|---|---|
| ENV-01 | No JDK 21 / Android SDK 36 on the restoration machine | APK not built; Kotlin not compiled; Gradle config unverified | Install Android Studio (bundles JBR 21) and SDK 36, then `npm run android:sync && cd android && gradlew assembleDebug` |
| ENV-02 | No physical Android device or smartwatch | Health Connect, notifications, back button, lifecycle untested | Run the checklist in SMARTWATCH_INTEGRATION_REVIEW.md §7 |
| ENV-03 | Git history contains a vendored third-party keystore (`TaskerHealthConnect-main/app/keystore/release.jks`) and Next.js build output | Repository size; the keystore belongs to the upstream project, not WellMind | Removed from the tree; history not rewritten (no force-push) |

### 2.5 Fixed during the restoration (for reference)
- FUN-01 streak never incremented
- PSS-4 reverse scoring
- PHQ-9 item-9 safety path
- MindBuddy crisis downgrade/cooldown
- crisis false positives and Malay phrases
- PIN bypass via routes and deep links
- no data isolation between users
- permission prompt reappearing on every launch
- undefined Tailwind colour classes
- misleading community, privacy and FAQ messages
- `switch` component class corrupted to `counselor` (should be `peer`)
- 7 TypeScript and 23 ESLint errors

The server-side security findings of the archived audit (no auth, IDOR, exposed API key, de-anonymisation)
no longer apply, because the server and the AI client were removed.
