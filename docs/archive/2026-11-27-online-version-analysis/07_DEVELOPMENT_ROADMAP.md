# 07 — Recommended Development Roadmap

> These are recommendations only. Nothing has been implemented. Each item refers to issue IDs in `06_TESTING_AND_ISSUES.md`. Complexity: S (< 1 day), M (1–3 days), L (1–2 weeks), XL (> 2 weeks), for one developer familiar with the codebase. These are rough relative estimates, not commitments.

**Guiding principle:** WellMind already has a broad, attractive feature surface. The highest-value work is to make the existing features **safe, honest and real**. Adding new features should come later.

---

## Phase 1 — Critical fixes and stabilisation (do before any real-user exposure)

| # | Recommendation | Why | Benefit | Priority | Cx | Depends on | Modules |
|---|---|---|---|---|---|---|---|
| 1.1 | **Rotate the Azure key and move AI calls to a backend proxy** (`POST /api/mindbuddy/chat`, `/classify`) | SEC-03: key is extractable from the APK | Stops key abuse; enables server-side safety, rate limits and logging policy | P0 | M | 1.2 for auth on the proxy | `lib/azureOpenAI.ts`, `api/` |
| 1.2 | **Add real authentication**: issue a signed token at login/register; auth middleware; derive identity server-side; ownership checks on every route; remove client-supplied IDs from trust decisions | SEC-01, SEC-04, SEC-15 | Closes IDOR; protects chats and PINs | P0 | L | — | all `api/*`, `apiClient.ts`, stores |
| 1.3 | **Authenticate Socket.IO** (`io.use` token check); authorise `conversation:join` by DB membership; stop global user-presence broadcast | SEC-02 | Prevents eavesdropping and call hijacking | P0 | M | 1.2 | `api/server.js`, `realtimeCounselorChat.ts` |
| 1.4 | **Fix MindBuddy safety logic**: never downgrade crisis responses (cooldown should only dedupe modals); escalate on direct self-harm regardless of confidence; reframe the system prompt (not a counselor or therapist, no diagnosis); visible in-chat disclaimer | SAF-01, SAF-02, SAF-09 | Safer crisis handling; honest positioning | P0 | S | — | `MindBuddyChat.tsx`, `azureOpenAI.ts`, `escalationManager.ts` |
| 1.5 | **Assessment safety and correctness**: PHQ-9 item-9 safety screen; PSS-4 reverse scoring; crisis and counselor buttons on moderate+ results | SAF-03, SAF-04 | Correct results; a crisis path from screening | P0 | S | — | `SelfAssessment.tsx` |
| 1.6 | **Global PIN gate + background re-lock**; remove the weak local PIN fallback; add server-side PIN attempt throttling | SEC-05, SEC-06 | Device-level privacy actually works | P0 | S–M | — | `App.tsx`, `authStore.ts`, `api/user`, `api/counselor` |
| 1.7 | **Per-user data isolation**: namespace or wipe persisted stores on logout and account switch; disconnect and reset the socket on logout | SEC-07 | No cross-account leakage | P0 | M | — | all stores, `realtimeCounselorChat.ts` |
| 1.8 | **Honest privacy copy and AI consent**: fix the onboarding claim; add an AI-processing consent gate; rename "Anonymous" to "Use a nickname" and explain it; draft a privacy notice aligned with PDPA principles | PRV-01, PRV-02, PRV-05, PRV-09 | Informed consent; trust | P0 | S | Legal/ethics input | `Onboarding.tsx`, MindBuddy, counselor setup |
| 1.9 | **Transport security**: deploy the API behind HTTPS/WSS; remove `usesCleartextTraffic` (debug-only network config); restrict CORS; add helmet and rate limiting | SEC-08, SEC-09 | Encrypted traffic; abuse resistance | P0 | M | Hosting choice | `api/server.js`, manifest |
| 1.10 | **Minimise leakage**: remove email from public DTOs; generic notification previews; strip sensitive console logs in production | SEC-10, SEC-13, SEC-17 | Lower exposure | P1 | S | — | controllers, hooks, `explainableLogger.ts` |
| 1.11 | **Fix the streak bug** and the user cancellation API call | FUN-01, FUN-02 | Core features behave correctly | P1 | S | — | `wellmindStore.ts`, `counselorChatStore.ts` |
| 1.12 | **Establish a test harness** (Vitest + supertest) covering the fixes above, especially the MindBuddy safety corpus and assessment scoring | CQ-07 | Prevents regressions in safety-critical logic | P1 | M | — | new `tests/` |

**Exit criteria for Phase 1:** no unauthenticated data access; no client-side secrets; crisis paths verified by tests; honest privacy messaging; HTTPS deployment; type-check, lint and build pass in CI.

---

## Phase 2 — Complete existing functionality

| # | Recommendation | Why | Benefit | Priority | Cx | Depends on | Modules |
|---|---|---|---|---|---|---|---|
| 2.1 | **Counselor availability**: API (`PATCH /api/counselor/me/availability`), counselor UI, slot generation from availability + existing bookings; unique partial index for active bookings | FUN-05, SEC-15 | Realistic booking; no double-booking | P1 | M | 1.2 | api/counselor, appointment, BookingModal, counselor profile |
| 2.2 | **Appointment lifecycle**: user cancel/reschedule via API with reason; counselor confirm/complete with error handling and rollback | FUN-02, FUN-03, INC-06 | Reliable scheduling | P1 | M | 1.2 | stores, controllers |
| 2.3 | **Notifications that work**: migrate to FCM HTTP v1; add `google-services.json` and plugin; schedule native local reminders (daily check-in, appointment T-24h/T-1h) | FUN-06, FUN-07 | Re-engagement; fewer missed sessions | P1 | M | Firebase project | `pushNotifications.js`, `nativeNotifications.ts`, scheduler |
| 2.4 | **Account lifecycle**: password reset (email), change password, account deletion (server cascade + local wipe), real data export (JSON of server + local data) | INC-01, INC-02, PRV-03 | User rights; PDPA alignment | P1 | M–L | Email provider | api/user, Profile |
| 2.5 | **Counselor admin and verification**: minimal admin portal or CLI for creating, approving and suspending counselors, with credential display | INC-03, SAF-08 | Trustworthy counselor directory | P1 | L | 1.2 | new admin module |
| 2.6 | **Record activity completions** (mindfulness, gratitude, games) so badges and insights work | FUN-04 | Gamification is meaningful | P2 | S–M | — | Guided-Exercises, store |
| 2.7 | **Counselor notes** (server-stored, encrypted, counselor-only) | INC-05 | Completes the counselor workflow | P2 | M | 1.2 | new model + UI |
| 2.8 | **Chat completeness**: user mark-read; read ticks; typing indicator; paginated history; attachments moved to object storage with signed URLs and MIME validation | FUN-10, INC-07, PERF-01, SEC-16 | Better messaging; performance | P2 | M–L | 1.2, 1.3 | chat API, chat views |
| 2.9 | **Calls reliability**: add TURN; call timeout and reject signalling; two-device tests | AND-07 | Calls work on mobile data | P1 | M | TURN host | `useVideoCall.ts`, server |
| 2.10 | **Replace or label mock content** (community, events, mentorship, resources): either a CMS/API-backed catalogue or a clear "Coming soon" | FUN-15, INC-10 | Trust; no false confirmations | P2 | S (label) / L (real) | — | Quick Actions screens |
| 2.11 | **Server-side wellness data** (optional but recommended): encrypted mood, journal and assessment sync with a clear consent model | ARC-01, INC-12 | Multi-device; backup; counselor sharing with consent | P2 | XL | 1.2, 1.8 | new API + stores |

---

## Phase 3 — UI/UX improvement

| # | Recommendation | Why | Benefit | Priority | Cx | Modules |
|---|---|---|---|---|---|---|
| 3.1 | Fix undefined Tailwind classes; visual QA on Auth/PIN | FUN-13 | Correct styling | P1 | S | tailwind config, pages |
| 3.2 | Accessibility pass: enable zoom; ≥ 12px text; contrast fixes; reduced-motion; labels and focus states; `aria-live` for chat | UX-01–04 | Inclusive, WCAG-aligned | P1 | M | global |
| 3.3 | Simplify Home and navigation (5 tabs; "Explore" hub; one primary CTA; persistent help entry) | UX-05 | Lower cognitive load for distressed users | P2 | M | Home, BottomNav |
| 3.4 | Add crisis panel to Panic flow and assessment results | SAF-07 | Faster help access | P1 | S | PanicButton, SelfAssessment |
| 3.5 | Migrate inline styles and hex colours to theme tokens; enable dark mode | UX-06, UX-07 | Consistency, maintainability | P3 | L | all components |
| 3.6 | Convert state-based sub-screens to routes or handle Android back | UX-10, AND-03 | Predictable navigation | P2 | M | Profile, counselor shell, sheets |
| 3.7 | Bahasa Melayu localisation (at least onboarding, crisis, MindBuddy disclaimers, assessments using validated BM versions) | UX-09 | Reach and safety for the target population | P2 | L | i18n setup |
| 3.8 | Gentler gamification (optional streaks, no punitive pet decay, compassionate copy) | SAF-12 | Avoids guilt loops | P3 | S | store, scheduler, pet |
| 3.9 | Remove the fake prediction percentage; reframe insights as reflections | SAF-06 | Honest feedback | P2 | S | store, MoodPrediction |

---

## Phase 4 — Intelligence and personalisation (after Phase 1 safety work)

| # | Recommendation | Why | Benefit | Priority | Cx | Depends on |
|---|---|---|---|---|---|---|
| 4.1 | Consolidate MindBuddy into a server-side pipeline with one structured LLM call (classification + reply), versioned prompts and a regression test corpus (English, Manglish, BM) | PERF-03, SAF-05 | Lower cost and latency; testable safety | P2 | L | 1.1, 1.12 |
| 4.2 | Clinician-reviewed BM/Manglish crisis lexicon; treat humour qualifiers as uncertain | SAF-05 | Fewer missed crises | P1 | M | clinical input |
| 4.3 | Opt-in personalisation: let MindBuddy see recent mood trend and latest screening band (with consent) to tailor suggestions; never to diagnose | INC-11 | More relevant support | P3 | M | 4.1, 1.8 |
| 4.4 | Evidence-based suggestion engine: map mood or assessment bands to the existing exercises, instead of random picks | — | Meaningful recommendations | P3 | M | 2.6 |
| 4.5 | Optional, consented counselor visibility into a user's self-reported trends; human escalation protocol for crisis flags (with duty roster) | SAF-11 | Continuity of care | P3 | L | 1.2, 2.11, policy |
| 4.6 | Evaluate Health Connect signals only as context ("you slept less this week"), with no inference of mental state | — | Helpful, low-risk use of wearables | P3 | M | device testing |

---

## Phase 5 — Mobile reliability and deployment

| # | Recommendation | Why | Benefit | Priority | Cx |
|---|---|---|---|---|---|
| 5.1 | Environment-specific builds (`.env.development`/`.env.production`), build-time assertion that `VITE_API_URL` is HTTPS for release | AND-01, ARC-06 | Devices reach the API | P1 | S |
| 5.2 | Release configuration: signing, R8/minify, versioning, `allowBackup=false` (or backup rules), remove deprecated permissions | AND-04–06 | Store-ready, hardened APK | P1 | S |
| 5.3 | Add `@capacitor/app` (back button, app-state re-lock), `@capacitor/network` (offline banner) | AND-03, SEC-06 | Native UX | P2 | S–M |
| 5.4 | CI pipeline: install → type-check → lint → unit/integration tests → web build → `cap sync` → `assembleDebug` | CQ-07 | Repeatable quality | P1 | M |
| 5.5 | Physical-device test matrix (Android 10–15, low-end device): calls over Wi-Fi and 4G, push when killed, Health Connect, notifications permission, back button | — | Confidence in native features | P1 | M |
| 5.6 | Repository hygiene: delete Next.js remnants, `.next` folders, vendored `TaskerHealthConnect-main` (move to `docs/reference` or remove), legacy E2E store, unused shadcn and deps; update README and remove stale `00_START_HERE.md` | CQ-02, CQ-04, CQ-05, CQ-09 | Smaller, clearer codebase | P2 | S–M |
| 5.7 | Split the repo into `apps/mobile` and `apps/api` workspaces; add structured logging (without PII), health checks, a backup policy, MongoDB encryption at rest | ARC-04, SEC-11 | Operability | P2 | M |
| 5.8 | Before any pilot: privacy policy, consent records, ethics/IRB approval, clinical oversight, incident-response plan | PRV-09, SAF-11 | Responsible deployment | P0 for pilot | — (organisational) |

---

## Suggested sequencing

```mermaid
gantt
  dateFormat  X
  axisFormat  %s
  title Indicative order (relative effort units, not calendar dates)
  section Phase 1
  Key rotation + AI proxy        :p11, 0, 3
  Auth tokens + ownership        :p12, 0, 8
  Socket auth                    :p13, after p12, 3
  Safety logic + assessments     :p14, 0, 2
  PIN gate + data isolation      :p16, 2, 4
  Privacy copy + consent         :p18, 0, 1
  HTTPS + middleware             :p19, after p13, 3
  Test harness                   :p112, 2, 4
  section Phase 2
  Availability + appointments    :p21, after p19, 5
  Notifications (FCM v1, local)  :p23, after p19, 3
  Account lifecycle              :p24, after p19, 5
  TURN + calls                   :p29, after p19, 3
  section Phase 3-5
  Accessibility + Home simplification :p3, after p21, 6
  MindBuddy server pipeline      :p4, after p21, 8
  Release + CI + device tests    :p5, after p23, 5
```

**Recommended next phase: Phase 1**, starting with 1.1 (key rotation), 1.4/1.5 (safety fixes, all small) and 1.2 (authentication), which unblocks almost everything else.
