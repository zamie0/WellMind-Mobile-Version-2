# 06 — Testing, Verification and Issue Register

---

## 1. Verification performed

### 1.1 Environment found
| Item | State |
|---|---|
| OS / shell | Windows 11, Git Bash + PowerShell |
| Node / npm | v24.22.0 / 11.19.1 |
| `node_modules` | **Absent.** Installing was prohibited by the audit rules. |
| Java / JDK | **Not on PATH** |
| Android SDK | Path configured in `android/local.properties` (not inspected further) |
| `.env` | **Absent** (only `.env.example`, which contains placeholders) |
| MongoDB | Not available or configured |
| Git history | **No `.git` directory** |

### 1.2 Commands executed
| Command | Purpose | Result |
|---|---|---|
| `node --check` on all 19 files in `api/**` plus `config/db.js` and `health-server.mjs` | Syntax check (no deps needed) | **All 21 passed** |
| `node -e` reading `package-lock.json` | Resolve dependency versions | Done (613 packages, lockfile v3) |
| `grep`/`find`/`wc`/`diff`-based static analysis | Usage maps, unused-code detection, metrics | Done |

### 1.3 Checks that could NOT be run (environmental blockers)
| Check | Command it would need | Blocker |
|---|---|---|
| TypeScript type-check | `npx tsc -p tsconfig.app.json --noEmit` | `typescript` not installed |
| Lint | `npm run lint` | `eslint` not installed |
| Production build / bundle size | `npm run build` | `vite` not installed |
| Dev server / visual UI review | `npm run dev` | deps not installed. No `.env`, so no MongoDB and no Azure. |
| API smoke tests | `npm run api` + `curl /api/health` | `express` not installed; no MongoDB URI |
| Unit / integration tests | — | **No tests exist** (no test script, no test files, no framework) |
| Android build | `cd android && gradlew assembleDebug` | No JDK; Capacitor modules resolve from `node_modules` (absent); web assets not synced |
| Device tests (calls, push, Health Connect, back button) | — | No device or emulator, and no build |

**No existing application files were modified. No dependencies were installed. No data was created or changed.**

### 1.4 Existing tests
- JavaScript/TypeScript: **none**.
- Android: Capacitor template stubs only (`android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java`, `androidTest/.../ExampleInstrumentedTest.java`), which test nothing in the app. The package name is `com.getcapacitor.myapp`, not the app's.

### 1.5 Recommended first test suite (not implemented)
1. Unit tests: `wellmindStore` (streak, mood prediction), `SelfAssessment` scoring (PSS-4 reverse, PHQ-9 item 9), and the MindBuddy pipeline (`preprocessText`, `detectSafetyFlags`, `computeRiskAssessment`, `applyEscalationCooldown`) with a fixed crisis and slang corpus.
2. API integration tests (supertest + mongodb-memory-server): auth, ownership checks, appointment conflicts.
3. Socket tests: room authorisation.
4. E2E (Playwright) on the web build: registration → onboarding → mood → booking → chat.
5. Device checklist: physical Android to physical Android call over mobile data, push while the app is killed, Health Connect permission flow, back button.

---

## 2. Consolidated issue register

Severity: **Critical / High / Medium / Low / Info**. Complexity: **S** (< 1 day), **M** (1–3 days), **L** (≈ 1–2 weeks), **XL** (> 2 weeks). Evidence is file:line from the code.

### 2.1 Security issues
| ID | Severity | Problem | Evidence | Affected files | User impact | Fix | Depends on | Cx |
|---|---|---|---|---|---|---|---|---|
| SEC-01 | Critical | No auth/authz on REST; IDOR everywhere | controllers trust `userId`/`participantId` | `api/**` | Anyone can read chats, reset PINs, alter data | Token auth + ownership middleware | — | L |
| SEC-02 | Critical | Socket.IO unauthenticated; any room joinable; global presence broadcast | `api/server.js:51-149` | server.js, realtime client | Real-time eavesdropping, call hijack | Handshake auth, membership checks | SEC-01 | M |
| SEC-03 | Critical | Azure OpenAI key in client bundle | `src/lib/azureOpenAI.ts:13-46` | azureOpenAI.ts, MindBuddyChat | Key theft, cost abuse, outage | Rotate the key; backend proxy | SEC-01 (for auth on proxy) | M |
| SEC-04 | High | Anonymous users de-anonymisable (userId + profile PATCH returns email) | `user.controller.js:5-16,55-101`; `chat.controller.js:11-23` | api/user, api/chat, counselorChatStore | Identity exposure | Pseudonymous IDs; strip email | SEC-01 | M |
| SEC-05 | High | PIN brute force; weak local fallback hash | `user.controller.js:127-147`; `authStore.ts:6-14,317` | api, authStore | Device and account bypass | Server throttling; remove fallback | — | S–M |
| SEC-06 | High | PIN gate only on index routes; deep-link bypass | `Index.tsx:53-56`; `App.tsx:64-78`; `nativeNotifications.ts:89-91` | App.tsx | Private data viewable without PIN | Global gate + background re-lock | — | S |
| SEC-07 | High | Device data not per-user; logout leaves data, chat identity and socket identity | `authStore.ts:249-258`; store keys; `realtimeCounselorChat.ts:35-56` | all stores | Cross-account leakage on shared phones | Namespacing or wipe on logout; socket reset | — | M |
| SEC-08 | High | Cleartext HTTP; no TLS | `AndroidManifest.xml`; `apiClient.ts:1` | manifest, deployment | Interception | HTTPS/WSS; network security config | Hosting | M |
| SEC-09 | Medium | CORS `*`; no rate limit, helmet or field limits | `server.js:17-39` | server.js | Abuse, DoS | Middleware | — | S |
| SEC-10 | Medium | Counselor emails public | `counselor.controller.js:7` | counselor controller | Counselor privacy and phishing | Remove field | — | S |
| SEC-11 | Medium | Chats plaintext in DB; E2E code unused | `Message.js`; `lib/e2eCrypto.ts` | models, lib | Confidentiality | Encryption at rest; delete or complete E2E | — | M–XL |
| SEC-12 | Medium | Sensitive `localStorage` unencrypted; `allowBackup=true` | manifest; stores | android, stores | Data extraction | Disable backup; secure storage | — | M |
| SEC-13 | Medium | Message text in notifications and FCM | `chat.controller.js:77-87`; `useGlobalCallListener.ts:57-63` | api, hooks | Lock-screen disclosure | Generic previews | — | S |
| SEC-14 | Low | Weak password policy; no verification, reset or expiry | `user.controller.js:30` | api/user | Account takeover | Policy + flows | SEC-01 | M |
| SEC-15 | Medium | Appointments creatable and modifiable by anyone; no validation; double-book race | `appointment.controller.js:48-119`; non-unique index | api/appointment | Schedule tampering | Ownership/role rules; unique partial index | SEC-01 | S–M |
| SEC-16 | Low | Attachments unvalidated | `chat.controller.js:37-58` | api/chat | Malicious files | MIME sniffing, allow-list | — | S |
| SEC-17 | Low | Risk scores, SDP etc. logged to console/logcat | `explainableLogger.ts:51`; `useVideoCall.ts` | lib, hooks | Data in logs | Strip logs in production | — | S |
| SEC-18 | Info | Legacy FCM API | `pushNotifications.js:4,27` | api/utils | Push fails | Migrate to FCM HTTP v1 | Firebase project | M |

### 2.2 Privacy issues
| ID | Severity | Problem | Evidence | Fix | Cx |
|---|---|---|---|---|---|
| PRV-01 | High | False "data stays on your device" claim | `pages/Onboarding.tsx:22` | Accurate notice + policy | S |
| PRV-02 | High | MindBuddy data to Azure without consent | `MindBuddyChat.tsx:322-330` | Consent gate, disclosure, proxy | S–M |
| PRV-03 | Medium | Export = settings only; deletion disabled; no account deletion API | `PrivacySettings.tsx:16-33` | Real export and delete | M |
| PRV-04 | Medium | Privacy toggles and retention not enforced | settingsStore consumers | Enforce or remove | S–M |
| PRV-05 | Medium | "Anonymous" is pseudonymous only | see SEC-04 | Rename + fix | S |
| PRV-06 | Low | Permissions asked at first launch | `App.tsx:86-120` | Just-in-time | S |
| PRV-07 | Medium | No retention policy server-side | models | TTL / jobs | M |
| PRV-09 | Medium | No consent records, terms or age policy | — | Consent flow | M |

### 2.3 Mental-wellness safety issues
| ID | Severity | Problem | Evidence | Fix | Cx |
|---|---|---|---|---|---|
| SAF-01 | High | MindBuddy framed as "AI counselor … NOT a chatbot … proven therapeutic techniques" | `MindBuddyChat.tsx:146-176` | Reframe prompt; visible disclaimer | S |
| SAF-02 | High | Crisis escalation downgraded by cooldown and confidence gating | `escalationManager.ts:34-73`; `azureOpenAI.ts:246-259` | Never downgrade safety response | S |
| SAF-03 | High | PHQ-9 item 9 not escalated | `SelfAssessment.tsx:24-48` | Item-9 safety screen | S |
| SAF-04 | Medium | PSS-4 reverse scoring wrong; custom bands | `SelfAssessment.tsx:71-91,135` | Correct scoring | S |
| SAF-05 | Medium | No Malay crisis lexicon; "want to die lol" treated as safe; slang list inconsistent with preprocessing | `safetyRuleEngine.ts:3-36` | Clinician-reviewed lexicon + tests | M |
| SAF-06 | Medium | Fake prediction confidence | `wellmindStore.ts:889-969` | Remove % | S |
| SAF-07 | Medium | Panic flow lacks crisis numbers | `PanicButton.tsx` | Add help panel | S |
| SAF-08 | Medium | No in-app counselor verification | `Counselor.js` | Admin workflow | L |
| SAF-09 | Low | Token caps truncate replies | `MindBuddyChat.tsx:329` | Raise caps | S |
| SAF-10 | Low | Crisis trigger false positives | `MindBuddyChat.tsx:74-90` | Regex/word boundaries | S |
| SAF-11 | Medium | No human escalation protocol | — | Define protocol | M (+ policy) |
| SAF-12 | Low | Guilt-inducing gamification | store, scheduler | Gentle/optional | S |

### 2.4 Functional bugs
| ID | Severity | Problem | Evidence | User impact | Fix | Cx |
|---|---|---|---|---|---|---|
| FUN-01 | High | **Streak never increments**: `lastCheckIn` is set before `updateStreak()` reads it, so `diffDays=0` and the function returns | `wellmindStore.ts:296-301` then `:360-383` | Streak always 0; streak UI hidden; streak reminders never fire | Compute the streak before updating `lastCheckIn`; compare calendar days | S |
| FUN-02 | High | User appointment cancellation is local only and reverts on reload; counselor not informed | `stores/counselorChatStore.ts:450`; `CounselorBrowseView-Sessions.tsx:110` | Counselor still expects the session | Call `PATCH /api/appointments/:id/status` | S |
| FUN-03 | Medium | Counselor status changes swallow API errors (`.catch(()=>{})`) | `counselorStore.ts:254-256` | UI shows a change that did not persist | Error toast + rollback | S |
| FUN-04 | Medium | Activity counters never incremented (breathing, meditation, gratitude, exercise, community, weekly/monthly check-ins, consistentDays) | no callers found | Badges cannot be earned; insights incomplete | Hook completions to the store | S–M |
| FUN-05 | Medium | Booking uses hard-coded slots; availability cannot be managed (no UI or endpoint); the FAQ claims it can | `counselorChatStore.ts:94,404-411`; `counselorStore.ts:211`; `HelpFAQ.tsx:31` | Bookings outside counselor hours | Availability API + UI; derive slots | M |
| FUN-06 | Medium | Push notifications non-functional (legacy FCM; no Firebase config on Android) | `pushNotifications.js:4`; `android/app/build.gradle` | No notifications when the app is closed | FCM v1 + `google-services.json` + plugin | M |
| FUN-07 | Medium | Reminders are foreground toasts only; appointment reminders never implemented | `notificationScheduler.ts`; `reminders` unused | Missed check-ins and sessions | `LocalNotifications.schedule` with repeat; server reminders | M |
| FUN-08 | Low | "Tomorrow" min-date computed in UTC (off by one before 08:00 MYT) | `BookingModal.tsx:26-28` | Can book "today" early morning | Local date formatting | S |
| FUN-09 | Low | API omits `rating`; counselor status mapping compares against `'approved'` | `counselor.controller.js:5-19`; `counselorChatStore.ts:212` | Wrong rating/status until presence arrives | Align DTO | S |
| FUN-10 | Low | User side never marks conversations read; unread count resets only when the user sends | `chat.controller.js:228-234`; no user call of `markConversationRead` | Stale badges for counselor read-receipts | Call mark-read on open | S |
| FUN-11 | Low | `setState` during render | `WellMind-User/Index.tsx:75-77` | Possible warning or extra render | Move into effect / derive | S |
| FUN-12 | Low | Registration does not send name; `quickRegister` creates UUID users the backend rejects (dead code) | `authStore.ts:94-97,209-247` | — | Clean up | S |
| FUN-13 | Medium | Undefined Tailwind classes (`sage-500`, `coral-600`, `cream-100`…) | `tailwind.config.ts:71-90` vs `Auth.tsx`, `PinVerify.tsx`, `PinSetup.tsx` | Broken styling on auth/PIN `[verify visually]` | Add scales or replace | S |
| FUN-14 | Low | Counselor without PIN sees PIN setup on every launch | `CounselorIndex.tsx:29,102-112` | Annoyance | Persist "skipped" | S |
| FUN-15 | Medium | Community/events/mentorship actions report success but do nothing | `Mentorship.tsx:215`, `Volunteering.tsx:246`, etc. | Misleading | "Coming soon" or real backend | S (label) / L (real) |
| FUN-16 | Low | Counselor "remove client" and profile edits are local only | `counselorStore.removeClient`; no counselor update API | Changes lost | API | M |

### 2.5 Incomplete features
| ID | Feature | State | Evidence |
|---|---|---|---|
| INC-01 | Password recovery / change | Not implemented | no endpoint |
| INC-02 | Account deletion and real data export | Not implemented / mock | `PrivacySettings.tsx` |
| INC-03 | Counselor onboarding/admin portal | Not in repo | `authStore.ts:84-86` |
| INC-04 | Counselor availability | Not implemented | — |
| INC-05 | Counselor notes | Placeholder | `CounselorNotes.tsx` |
| INC-06 | Appointment reschedule (server) | Not implemented | local `rescheduleAppointment` only |
| INC-07 | Typing indicators; read-receipt UI | Not implemented | — |
| INC-08 | Burnout assessment | Not implemented (README claims it) | — |
| INC-09 | Journal edit/search | Not implemented | `JournalEntry.tsx` |
| INC-10 | Community group chat, real events and resources links | Placeholder / mock | toasts |
| INC-11 | MindBuddy personalisation from mood/assessments | Not implemented | — |
| INC-12 | Server-side wellness data / multi-device sync | Not implemented | — |

### 2.6 UI/UX issues
See `04_UI_UX_ANALYSIS.md`. Key IDs:
- **UX-01** zoom disabled (`index.html:5`)
- **UX-02** tiny text (188 occurrences of 9–11px)
- **UX-03** likely low-contrast greys
- **UX-04** no reduced-motion support
- **UX-05** Home cognitive overload; 6-tab nav
- **UX-06** inline styles and hex colours bypass tokens (1,621 / 1,438)
- **UX-07** no dark mode
- **UX-08** misleading success toasts
- **UX-09** no BM localisation
- **UX-10** state-based sub-screens break back navigation

### 2.7 Performance issues (theoretical, not measured)
| ID | Problem | Evidence | Fix | Cx |
|---|---|---|---|---|
| PERF-01 | All conversations' messages (with base64 attachments, up to 100 each) fetched at once | `stores/counselorChatStore.ts:279-292` | Lazy-load per thread; store attachments in object storage | M |
| PERF-02 | 0.9 MB and 1.4 MB PNG logos (also used as favicon) | `public/` | Compress/resize; WebP; proper favicons (the `/apple-touch-icon.png` and `favicon-*` links point to missing files) | S |
| PERF-03 | Two LLM calls per MindBuddy message | `azureOpenAI.ts:216`; `MindBuddyChat.tsx:322` | Single structured call, or local-first classification | M |
| PERF-04 | No route-level code splitting | `App.tsx:11-29` | `React.lazy` per route | S |
| PERF-05 | Infinite background animations | `Auth.tsx`, `PinVerify.tsx`, Home | Reduce; respect reduced motion | S |
| PERF-06 | Unbounded `localStorage` growth (MindBuddy history, moods) | stores | Caps / archiving | S |

### 2.8 Architecture issues
| ID | Problem | Evidence | Fix | Cx |
|---|---|---|---|---|
| ARC-01 | Split brain: wellness data local-only, comms server-side, with no sync model | `03` §4.4 | Decide data ownership; add a server wellness API with encryption | XL |
| ARC-02 | Business logic inside large components (MindBuddy orchestration in UI) | `MindBuddyChat.tsx` (794 lines) | Extract services/hooks | M |
| ARC-03 | In-memory presence (single-instance only) | `server.js:25-28` | Redis adapter if scaling | M |
| ARC-04 | Frontend and backend share one `package.json`; server deps in client deps | `package.json` | Split workspaces | S–M |
| ARC-05 | String foreign keys; no cascade; no transactions | models | ObjectId refs; deletion service | M |
| ARC-06 | No env validation; API defaults to localhost silently | `apiClient.ts:1` | Startup config check; build-time assertion | S |

### 2.9 Code-quality issues
| ID | Problem | Evidence |
|---|---|---|
| CQ-01 | TypeScript strict mode off; `any` usage | `tsconfig.app.json` |
| CQ-02 | Dead code (legacy store, E2E, ProtectedRoute, NavLink, InApp pages, Goals, insight sections, 34 ui components, quickRegister) | `03` §8 |
| CQ-03 | Duplicated user/counselor settings screens | `diff` results |
| CQ-04 | Legacy Next.js files, vendored TaskerHealthConnect in `src/`, stale docs (`00_START_HERE.md`) | `03` §8 |
| CQ-05 | Unused deps (react-query, zod, react-hook-form, recharts, …) | `03` §6 |
| CQ-06 | Swallowed errors (`.catch(()=>{})`) | `CounselorIndex.tsx`, `counselorStore.ts`, `CounselorSupportChat.tsx:69` |
| CQ-07 | No tests, CI or formatter config | repo |
| CQ-08 | Folder typo `Appoinments-Page`; spaces in paths (`Quick Actions/`, `Ambient Sounds/`) complicate tooling | `src/components` |
| CQ-09 | README inaccuracies (port 5173 vs 8080; burnout assessment) | `README.md`, `vite.config.ts:9` |

### 2.10 Android-specific issues
| ID | Severity | Problem | Evidence | Fix | Cx |
|---|---|---|---|---|---|
| AND-01 | High | API URL defaults to `localhost`, so a physical device cannot reach the API unless built with `VITE_API_URL`; no `.env` present | `apiClient.ts:1` | Environment-specific builds; HTTPS host | S |
| AND-02 | Medium | Push plugin without Firebase config (`google-services.json` absent; plugin not applied) — `PushNotifications.register()` is expected to fail on device `[requires device test]` | `android/app/build.gradle` | Configure Firebase | M |
| AND-03 | Medium | No hardware back-button handling (`@capacitor/app` absent); state-based screens | `package.json` | Add App plugin `backButton` handling | S–M |
| AND-04 | Medium | `allowBackup=true`, `usesCleartextTraffic=true` | manifest | Harden | S |
| AND-05 | Medium | Release build not configured: no signing, no R8/minify, `versionCode 1` | `app/build.gradle` | Release config | S |
| AND-06 | Low | Deprecated `READ/WRITE_EXTERNAL_STORAGE` permissions | manifest | Remove | S |
| AND-07 | High (for calls) | STUN only, no TURN, so calls across carrier NAT are likely to fail `[requires device test]` | `useVideoCall.ts:88-93` | Add TURN (coturn or managed) | M |
| AND-08 | Low | Health Connect client is an **alpha** library (`1.2.0-alpha02`) | `app/build.gradle` | Pin a stable release when available | S |
| AND-09 | Info | Web assets not synced (`assets/public` absent; gitignored) | listing | Build + `cap sync` before Gradle | — |
| AND-10 | Low | Template test package `com.getcapacitor.myapp` | `android/app/src/test` | Real tests | M |

---

## 3. Untested functionality (requires runtime or device)
- Every UI screen (visual), all animations, and responsive layout.
- Registration/login against a real MongoDB; PIN flows.
- Socket reconnection, presence accuracy, and message ordering under load.
- WebRTC audio/video between two devices on different networks; incoming-call UX when backgrounded.
- Push and local notifications on Android 13+ (POST_NOTIFICATIONS runtime permission).
- Health Connect permission flow and data accuracy.
- Ambient sound playback in background or with the screen locked.
- MindBuddy behaviour with a real Azure deployment (classification accuracy, latency, cost), and fallback quality.
- The 16 mini-games (logic correctness).
- Android build success and back-button behaviour.
