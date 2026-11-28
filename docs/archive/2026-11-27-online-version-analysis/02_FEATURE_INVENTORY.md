# 02 — Feature Inventory, Screens and Workflows

> Status labels follow the audit brief. **FULLY IMPLEMENTED** is used only when the full UI → logic → persistence path exists in code. Nothing was executed (see `06`), so even "fully implemented" means *verified by code inspection, not run*. Issue IDs point to `06_TESTING_AND_ISSUES.md`.

Status key: **FULL** = fully implemented · **PARTIAL** = partially implemented · **FE-ONLY** = frontend only · **BE-ONLY** = backend only · **MOCK** = mock / hard-coded · **PLACEHOLDER** · **BROKEN** · **NOT IMPL** = not implemented · **UNVERIFIED**

---

## 1. Feature inventory

### 1.1 Authentication and account management

| Feature | Status | Data source | Key files / endpoints | Notes / issues |
|---|---|---|---|---|
| User registration | **PARTIAL** | MongoDB `users` | `src/pages/Auth.tsx:55-66` → `authStore.register` (`src/stores/authStore.ts:83-126`) → `POST /api/user/register` (`api/user/user.controller.js:20-53`) | Works end to end. Password hashed with PBKDF2-SHA512 (100k iterations). Minimum 6 characters, no email verification. The name is **not sent** at registration; it is collected in onboarding. |
| User login | **PARTIAL** | MongoDB | `authStore.login` (`:128-207`) → `POST /api/user/login` | Server only answers "valid/invalid". **No token or session is issued** (`SEC-01`). The client stores `isAuthenticated:true` in `localStorage` with no expiry. |
| Counselor login | **PARTIAL** | MongoDB `counselors` | `authStore.login(role='counselor')` → `POST /api/counselor/login` (`api/counselor/counselor.controller.js:40-59`) | Requires `status:"approved"`. No token. |
| Counselor registration | **NOT IMPL** | — | `authStore.register` returns the error "Counselor accounts must be created in the WellMind Portal" (`:84-86`) | No portal in the repo; accounts must be seeded into MongoDB manually. |
| Role-based access | **FE-ONLY** | `localStorage` | `src/App.tsx:41-82` picks a route tree by `currentSession.userRole` | The server does not enforce roles (`SEC-01`). `ProtectedRoute.tsx` exists but is **unused**. |
| Onboarding | **PARTIAL** | MongoDB (`profile.onboardingCompleted`, `name`) + `localStorage` | `src/pages/Onboarding.tsx`, `PATCH /api/user/:id/profile` | Three slides plus a name step. Slide 2 says "All your data stays on your device", which is **false** (`PRV-01`). A disclaimer exists (`Onboarding.tsx:347`). |
| PIN setup | **PARTIAL** | MongoDB `pinHash` + weak local hash | `Profile-Page/PinSetup.tsx`, `authStore.setupPin` (`:260-292`) → `PATCH /api/user/:id/pin` / `/api/counselor/:id/pin` | Server stores a PBKDF2 hash. The client also stores a 32-bit `simpleHash` in `localStorage` (`:6-14, 278`). |
| PIN verification | **PARTIAL / weak** | MongoDB + local fallback | `src/pages/PinVerify.tsx`, `authStore.verifyPin` (`:294-328`) → `POST …/pin/verify` | Shown only on `/` and the counselor index (`SEC-06`). The 5-attempt lockout is client-side only. If the API fails, it **falls back to the local weak hash** (`:317`). No server rate limit (`SEC-05`). |
| Session management | **FE-ONLY / weak** | `localStorage` key `wellmind-auth` | `authStore` `persist` (`:428-439`) | `isPinVerified` resets to false on reload (good). There is no server session, expiry or revocation. |
| Password recovery | **NOT IMPL** | — | No UI, no endpoint | — |
| Profile management | **PARTIAL** | MongoDB (name, avatar as base64 data-URL) | `Profile-Page/ProfileSettings.tsx:44-74`, `PATCH /api/user/:id/profile` | Email is read-only and the password cannot be changed. Counselor profile edits are **local only** (no backend endpoint). |
| Account settings (notifications/privacy) | **FE-ONLY** | `localStorage` key `wellmind-settings` | `stores/settingsStore.ts` | Privacy toggles and retention are **not enforced anywhere** (`PRV-04`). |
| Logout | **PARTIAL** | — | `authStore.logout` (`:249-258`) | Clears only the session flags. **Wellness data, MindBuddy history, the counselor-chat identity and the socket identity all remain** (`SEC-07`). |
| Quick register / quick login | **Dead code** | `localStorage` | `authStore.ts:209-247` | No callers. Would create UUID ids incompatible with the backend. |

### 1.2 User dashboard (Home, route `/`)

| Feature | Status | Data source | Files | Notes |
|---|---|---|---|---|
| Home screen | **FULL (FE)** | `wellmind-storage` | `Home-Page/Home.tsx` | Greeting, streak chip, mood CTA, affirmation, suggestions, quick actions, mood prediction, games, sounds |
| Mood check-in | **FE-ONLY** | `localStorage` | `MoodSelector.tsx`, `EmotionButton.tsx`, `wellmindStore.addMoodEntry` (`src/stores/wellmindStore.ts:274-307`) | 7 emotions plus note and triggers. Awards coins and pet XP. Not synced to server. |
| Streak | **BROKEN** | `localStorage` | `wellmindStore.ts:296-305, 360-383` | `lastCheckIn` is set **before** `updateStreak()` runs, so `diffDays` is always 0 and the streak stays at 0 forever (`FUN-01`). |
| Daily affirmations | **MOCK** | Hard-coded array, random pick | `DailyAffirmation.tsx:107` | Random, not daily-stable |
| Daily recommendations | **MOCK** | Hard-coded array, random pick | `ActivitySuggestion.tsx:208` | Not personalised |
| Mood prediction | **MOCK (heuristic)** | `moodEntries` | `wellmindStore.generateMoodPrediction` (`:889-969`), `Insight-Page/MoodPrediction.tsx` | Weighted average with **hard-coded "confidence" numbers** (60–85%) (`SAF-06`) |
| Quick actions | **FULL (navigation)** | — | `Quick Actions/QuickActions.tsx:40-102` | Journal, Wellness Plan, Assessments, Games, Sounds, Community, Events, Resources, Volunteer, Programs, Mentorship |
| Panic support | **FE-ONLY** | Hard-coded | `Home-Page/PanicButton.tsx` | Breathing (4-hold-6) → 5-4-3-2-1 grounding → affirmations. **No crisis numbers or counselor link** (`SAF-07`). |
| Navigation | **FULL** | — | `WellMind-User/BottomNav.tsx` (6 tabs) | 6 items with 10px labels, which is tight on small screens |
| Personalisation | **PARTIAL** | Name, avatar, pet name | — | No content personalisation from mood or assessments |

### 1.3 Mental wellness modules

| Feature | Status | Data source | Files | Notes |
|---|---|---|---|---|
| Mood tracking and history | **FE-ONLY** | `localStorage` | `wellmindStore.moodEntries`, `Insights.tsx`, `MoodChart.tsx` | No per-user separation (`SEC-07`) |
| Emotion insights | **FE-ONLY** | `localStorage` | `Insight-Page/Insights.tsx`, `insights/useInsightAnalytics.ts`, `buildDeepInsights.ts`, `buildTrendHighlights.ts` | `DeepInsightsSection.tsx` and `TrendHighlightsSection.tsx` are **unused** |
| MindBuddy emotion dashboard | **FE-ONLY** | `wellmind-mindbuddy-chat` | `/emotion-dashboard` → `MindBuddy-Chat/EmotionDashboard.tsx` | Built from labelled chat history |
| Smartwatch / Health Connect | **PARTIAL (native, UNVERIFIED)** | Android Health Connect | `Insight-Page/Smartwatch/*`, `HealthBridgePlugin.kt`, `health/*.kt` | Real Kotlin implementation (steps, HR, resting HR, sleep, SpO₂). Web shows an "Android only" message. Needs device testing. Uses an alpha library. |
| Journaling | **FE-ONLY** | `localStorage` | `Quick Actions/JournalEntry.tsx`, `wellmindStore.addJournalEntry/deleteJournalEntry` | Create, delete and prompts. **No edit or search.** Linked to today's mood. |
| Mindfulness (9 guided exercises) | **FE-ONLY** | Hard-coded scripts | `Mindful-Page/Mindfulness.tsx`, `Guided-Exercises/*` (Deep Breathing, Box Breathing, Body Scan, PMR, 5-4-3-2-1 Grounding, Sleep Meditation, Loving-Kindness, Visualization, Gratitude) | **Completion is never recorded**: `addBreathingExercise` and the other counters have no callers (`FUN-04`) |
| Breathing / grounding / relaxation | **FE-ONLY** | — | Same as above, plus `PanicButton` | — |
| Relax games (16) | **FE-ONLY (UNVERIFIED)** | — | `Home-Page/RelaxGames.tsx`, `Quick Actions/Games/*` | Bubble Pop, Breathing Sync, Color Zen, Zen Garden, Block Puzzle, Memory Match, Number Flow, Pattern Trace, Word Calm, Tap Rhythm, Sliding Puzzle, Reaction Tap, Tic-Tac-Zen, Math Calm, Dot Connect, Falling Leaves. Award coins. |
| Ambient sounds | **FE-ONLY** | Generated with Web Audio | `lib/ambientSounds.ts`, `AmbientSoundsSheet.tsx` | Background/lock-screen playback not verified |
| Wellness plan (weekly) | **FE-ONLY** | `localStorage` | `/wellness-plan` → `WellnessPlan.tsx` → `WeeklyPlan.tsx`, `wellmindStore.generateWeeklyPlan` | Template tasks chosen by the dominant recent mood |
| Healing goals | **Dead UI** | `wellmindStore.healingGoals` | `Home-Page/Goals/*` | Components exist but are **never imported** |
| Progress tracking (coins, badges, pet) | **PARTIAL** | `localStorage` | `wellmindStore` (pet, coins, badges), `AchievementsPage.tsx`, `BadgeCard.tsx` | Many badge counters (`weeklyCheckIns`, `monthlyCheckIns`, `consistentDays`, breathing/meditation/gratitude/exercise/community) are **never incremented**, so those badges cannot be earned (`FUN-04`) |

### 1.4 Self-assessment

| Feature | Status | Notes |
|---|---|---|
| Depression (PHQ-9) | **PARTIAL** | The 9 items are paraphrases of PHQ-9 and use the standard 0–3 scale and cut-offs (5/10/15/20). `src/components/WellMind-User/Home-Page/Quick Actions/SelfAssessment.tsx:24-48`. **Item 9 (suicidal thoughts) is not flagged separately** (`SAF-03`). |
| Anxiety (GAD-7) | **PARTIAL** | Standard items and cut-offs (`:49-68`) |
| Stress (PSS-4) | **BROKEN scoring** | Items 2 and 3 are labelled "(reverse)" on screen but **are not reverse-scored**; the raw sum is used (`:71-91, 135`). Cut-offs (≤5/≤9/≥10) are custom (`SAF-04`). |
| Burnout assessment | **NOT IMPL** | Claimed in README; not present in code |
| Scoring | Sum of answers | — |
| Interpretation | Hard-coded advice text per band | No link to crisis lines or counselor booking from results |
| History | **FE-ONLY** | `localStorage` key `wellmind-assessments`, last 20 results, not per-user |
| Recommendations | **MOCK** | Static text per band. Results do not influence MindBuddy or the dashboard. |
| Disclaimer | Present | "screening tools, not a diagnosis" (`:506`) |

### 1.5 MindBuddy

A full analysis is in `05` §3 and the master report §9.

| Feature | Status | Notes |
|---|---|---|
| Virtual pet (stats, feed, play, sleep, shop, skins, accessories) | **FE-ONLY** | `MindBuddy-Page/MindBuddy.tsx`, `MindBuddy/VirtualPet.tsx`, `PetShop.tsx`, `FoodMenu.tsx`, `GamesMenu.tsx`, `BuddyCharacter.tsx` |
| Chat interface | **FULL (FE + external AI)** | `MindBuddy-Chat/MindBuddyChat.tsx` (794 lines) |
| Response generation | **AI + fallback** | Azure OpenAI chat completions called **from the client** (`src/lib/azureOpenAI.ts:29-55`). Canned replies by mode are used on error (`MindBuddyChat.tsx:23-47, 344-351`). |
| Emotion / intent detection | **AI + rules** | `detectEmotion` (`azureOpenAI.ts:180-343`) plus `src/lib/mindbuddy/*` |
| Conversation history | **FE-ONLY persistent** | `wellmind-mindbuddy-chat` in `localStorage`, all messages, not per-user, no server copy |
| Context | Last 8 messages sent to the LLM; last 6 to the classifier | — |
| Personalisation | **Minimal** | Only the pet name. **Mood entries and assessment results are not used.** |
| Safety / crisis | **PARTIAL** | Hard-coded phrase triggers produce an immediate canned crisis reply with Malaysian numbers. Classifier-driven crisis/severe alerts with `tel:` buttons. Gaps: cooldown downgrade (`SAF-02`), "AI counselor" framing (`SAF-01`), Malay crisis phrases missing (`SAF-05`). |
| Escalation to a human | **PARTIAL** | The severe alert can navigate to `/counselor` (`MindBuddyChat.tsx:771`), which resolves to the counselor support route only because route matching is case-insensitive (UNVERIFIED). No automatic counselor notification. |

### 1.6 Counselor support

| Feature | Status | Data source | Files / endpoints | Notes |
|---|---|---|---|---|
| Counselor discovery | **PARTIAL** | MongoDB | `CounselorBrowseView-Counselors.tsx`, `stores/counselorChatStore.loadAvailableCounselors` (`src/stores/counselorChatStore.ts:195-225`) → `GET /api/counselor` | `rating` is not returned by the API. Initial status is always "away" until a presence event. **Counselor emails are exposed** (`SEC-10`). |
| Counselor profile view | **PARTIAL** | Same as above | `CounselorProfileView.tsx` | `experienceYears` is hard-coded to 0 |
| Anonymous support identity | **PARTIAL (pseudonymous)** | `localStorage` + `Conversation.userName` | `CounselorSupportChat.tsx:40-120`, `CounselorSetupView.tsx` | Only the display name becomes "Anonymous". The conversation is keyed to the **real user ObjectId** and can be de-anonymised (`SEC-04`, `PRV-05`). |
| Real-time messaging | **FULL (insecure)** | MongoDB `messages` | `lib/realtimeCounselorChat.ts`, `api/chat/*`, Socket.IO `message:new` | Optimistic send, failure flag, image/file attachments as base64 (≤5 MB) |
| Read receipts | **PARTIAL** | `Message.isRead`, unread counters | `PATCH /api/chat/conversations/:id/read` | Only the counselor inbox calls it. No read-tick UI. |
| Typing indicators | **NOT IMPL** | — | — | — |
| Conversation history | **FULL** | MongoDB | `GET …/messages?limit≤200` | The user loads messages for *all* conversations on open (N+1) |
| Appointment booking | **PARTIAL** | MongoDB `appointments` | `BookingModal.tsx` → `bookSession` → `POST /api/appointments` | Slots are **hard-coded** (`DEFAULT_SLOTS`, `counselorChatStore.ts:94`) and ignore availability. Server checks double-booking. |
| Appointment cancellation (user) | **BROKEN** | Local only | `CounselorBrowseView-Sessions.tsx:110` → `counselorChatStore.cancelAppointment` (`:450`) | Never calls the API. The counselor never sees it, and it reverts on the next load (`FUN-02`). |
| Availability management | **NOT IMPL** | — | `counselorStore.setAvailability` has no callers. No backend endpoint. | The counselor FAQ says this feature exists (`WellMind-Counselor/Profile-Page/HelpFAQ.tsx:31`) |
| Appointment management (counselor) | **PARTIAL** | MongoDB | `CounselorAppointments.tsx`, `AppointmentCard.tsx`, `counselorStore.updateAppointmentStatus` (`src/stores/counselorStore.ts:248-285`) → `PATCH /api/appointments/:id/status` | API errors are swallowed (`FUN-03`). No reschedule API. |
| Voice / video calls | **PARTIAL (UNVERIFIED)** | Socket.IO signalling, WebRTC P2P | `hooks/useVideoCall.ts`, `CounselorVideoCall.tsx`, `IncomingCallNotification.tsx`, `useGlobalCallListener.ts` | STUN only, **no TURN** (`AND-07`). Needs two-device testing. |
| Call signalling | **FULL (insecure)** | Socket.IO | `call:offer/answer/candidate/end` (`api/server.js:151-195`) | Unauthenticated |
| Counselor dashboard | **PARTIAL** | Local stores populated from API | `CounselorHome.tsx`, `CounselorReports.tsx`, `CounselorClients.tsx` | Counts come from local state. "Video sessions are not connected yet" toast (`CounselorClients.tsx:265`). |
| Counselor notes | **PLACEHOLDER** | — | `Notes-Page/CounselorNotes.tsx` | Static "No notes yet". Search input does nothing. |

### 1.7 Community and resources

| Feature | Status | Notes |
|---|---|---|
| Community groups | **MOCK** | Hard-coded groups. Join/leave toggles `localStorage` (`stores/communityStore.ts`). "Group chat coming soon" (`Community.tsx:251`). |
| Volunteering, Events, Programs, Mentorship | **MOCK** | Hard-coded lists. Sign-up/RSVP/enrol/"Request sent to X!" only toggle local state. **Nobody is notified** (`FUN-15`). |
| Resources | **MOCK** | Hard-coded. "Opening: …" toast with no real link (`Resources.tsx:186`). |
| Crisis support directory | **FULL (static)** | `Profile-Page/CrisisSupport.tsx`: 999, Befrienders KL/Penang/JB, Talian Kasih 15999 with `tel:` links. Numbers not independently verified in this audit. |
| Help / FAQ | **FULL (static)** | `Profile-Page/HelpFAQ.tsx` and counselor version |

### 1.8 Notifications

| Feature | Status | Notes |
|---|---|---|
| In-app reminders (daily, mood, streak, weekly, motivational) | **PARTIAL** | `lib/notificationScheduler.ts`: a 60-second `setInterval` that shows **sonner toasts only while the app is open**. Not native scheduled notifications. |
| Local notifications | **PARTIAL (UNVERIFIED)** | `lib/nativeNotifications.ts:18-41`: used for incoming messages and calls received over the socket while the app runs |
| Push notifications | **BROKEN (likely)** | Client registers an FCM token (`nativeNotifications.ts:43-95`). The server sends through the **legacy FCM API**, which Google has retired (`api/utils/pushNotifications.js:4`). Android has **no `google-services.json` and no google-services plugin applied** (`FUN-06`, `AND-02`). |
| Appointment reminders | **NOT IMPL** | `reminders` flags are stored and never used |
| Notification permissions | **PARTIAL** | `PermissionRequestModal` asks for camera, microphone and notifications on **first launch, before login** (`PRV-06`) |
| Notification settings | **PARTIAL** | Toggles drive the toast scheduler only |

### 1.9 Other features found

| Feature | Status | Notes |
|---|---|---|
| Achievements page | FE-ONLY | `/achievements` |
| Daily bonus coins | FE-ONLY | `claimDailyBonus` |
| Data export | **MOCK** | Exports only the settings object (`PrivacySettings.tsx:16-27`) (`PRV-03`) |
| Data deletion | **PLACEHOLDER** | Toast: "For demo purposes, this is disabled" (`PrivacySettings.tsx:29-33`) |
| Mock health server | Legacy | `health-server.mjs` returns fixed metrics. Not referenced by the app (`VITE_HEALTH_API_URL` unused). |
| Client-side E2E encryption | **Dead code** | `lib/e2eCrypto.ts`, `hooks/useDecrypted.ts`, `lib/counselorChatStore.ts`: none are imported by live code (`SEC-11`) |

---

## 2. Screen and navigation inventory

### 2.1 Global / pre-auth

| Screen | Route / method | Role | Data source | Status | UI/UX issues |
|---|---|---|---|---|---|
| Permission request modal | Overlay on first launch (`App.tsx:116-120`) | All | `localStorage` flag | PARTIAL | Asks for camera/mic before any context or login |
| Auth (login/register, role picker) | Any path while unauthenticated (`App.tsx:44-50`) | All | API | PARTIAL | No "forgot password". Undefined Tailwind classes such as `from-sage-500` (`FUN-13`). The "Register" tab is hidden for counselors. |
| PIN setup | Rendered by `Index` / `CounselorIndex` | All | API | PARTIAL | Counselor without a PIN sees it on every launch (`FUN-14`) |
| PIN verify | Rendered by `Index` / `CounselorIndex` | All | API + local | PARTIAL | Only gates `/` and `/counselor` (`SEC-06`) |
| Onboarding (3 slides + name) | Rendered by `Index` | User | API | PARTIAL | False privacy claim on slide 2 |
| Incoming call overlay | Global (`IncomingCallNotification.tsx`) | All | Socket | UNVERIFIED | — |
| 404 | `*` (user tree) | User | — | FULL | Uses `<a href="/">`, which causes a full reload |

### 2.2 User screens

| Screen | Route | Main actions | Data | Status |
|---|---|---|---|---|
| Home | `/` | Mood check-in sheet, journal sheet, breathing sheet, games sheet, sounds sheet, panic overlay, quick actions | local | FE-ONLY |
| Insights | `/insights` | Period tabs, mood chart, summary cards, smartwatch panels | local + Health Connect | FE-ONLY / PARTIAL |
| Emotion dashboard | `/emotion-dashboard` (from MindBuddy chat) | Emotion trend charts | local | FE-ONLY |
| Mindfulness | `/mindfulness` | 9 guided exercise overlays | static | FE-ONLY |
| MindBuddy | `/MindBuddy` | Pet care, shop, food, games, chat overlay, daily bonus | local + Azure | PARTIAL |
| Achievements | `/achievements` | Badge grid | local | PARTIAL |
| Counselor support | `/Counselor` → `CounselorSupportChat` (views: setup, counselors, sessions, chats, profile, chat, booking modal) | Set identity, browse, chat, call, book, cancel | API + socket | PARTIAL |
| Self-assessment | `/self-assessment` | Choose test, answer, result, history | local | PARTIAL |
| Wellness plan | `/wellness-plan` | Generate and complete weekly tasks | local | FE-ONLY |
| Community / Volunteering / Programs / Resources / Events / Mentorship | `/community`, `/volunteering`, `/programs`, `/resources`, `/events`, `/mentorship` | Join/RSVP toggles | hard-coded | MOCK |
| Profile | `/profile` (sub-screens by state: profileSettings, pin, notifications, privacy, crisis, help) | Edit name/avatar, PIN, settings, crisis lines, FAQ, logout | API + local | PARTIAL |

### 2.3 Counselor screens (all at `/counselor`, switched by state, not routes)

| Screen | Tab | Data | Status |
|---|---|---|---|
| Home | Home | local (from API) | PARTIAL |
| Inbox (list, thread, input with attachments, header, video call) | Inbox | API + socket | PARTIAL |
| Appointments (cards with confirm/complete/cancel/miss) | Appts | API | PARTIAL |
| Clients | Clients | local (from conversations) | PARTIAL ("remove client" is local only) |
| Notes | Only from a Home quick action (not in the bottom nav) | — | PLACEHOLDER |
| Reports | Reports | local counts | PARTIAL |
| Profile (settings, PIN, notifications, privacy, help) | Profile | local | PARTIAL; profile edits not persisted to server |

### 2.4 Navigation maps

```mermaid
flowchart TD
  Start((App launch)) --> Perm{First launch?}
  Perm -- yes --> PermModal[Permission modal] --> AuthQ
  Perm -- no --> AuthQ{isAuthenticated in localStorage?}
  AuthQ -- no --> Auth[Auth screen]
  Auth -- user login/register --> U
  Auth -- counselor login --> C
  AuthQ -- yes, role=user --> U
  AuthQ -- yes, role=counselor --> C

  subgraph U[User tree]
    UIdx["/ Index"] --> PinQ{has PIN and not verified?}
    PinQ -- yes --> PinV[PinVerify]
    PinQ -- no --> OnbQ{onboarding done?}
    OnbQ -- no, no PIN --> PinS[PinSetup] --> Onb[Onboarding]
    OnbQ -- no --> Onb
    OnbQ -- yes --> Home
    Home <--> BN{{BottomNav}}
    BN --> Ins["/insights"]
    BN --> Mind["/mindfulness"]
    BN --> MB["/MindBuddy"] --> Ach["/achievements"]
    MB --> Chat[MindBuddyChat overlay] --> ED["/emotion-dashboard"]
    Chat -- severe alert --> CS
    BN --> CS["/Counselor support"]
    BN --> Prof["/profile"]
    Home --> QA[Quick actions] --> SA["/self-assessment"] & WP["/wellness-plan"] & Com["/community"] & Ev["/events"] & Res["/resources"] & Vol["/volunteering"] & Pro["/programs"] & Men["/mentorship"]
  end

  subgraph C[Counselor tree]
    CIdx["/counselor"] --> CPin{PIN?}
    CPin --> CHome[Home] <--> CBN{{BottomNav: Home, Inbox, Appts, Clients, Reports, Profile}}
    CHome --> Notes[Notes placeholder]
  end
```

**Note:** routes other than `/` are rendered **without** the PIN or onboarding gate, so deep links (for example from a push notification, `nativeNotifications.ts:89-91`) skip the PIN screen.

### 2.5 Navigation problems

| Problem | Evidence |
|---|---|
| PIN gate only on index routes | `src/components/WellMind-User/Index.tsx:53-56`; other routes in `App.tsx:64-78` render directly |
| Mixed-case routes `/MindBuddy` and `/Counselor`, plus `/counselor` → redirect | `App.tsx:67,69,79`. MindBuddy navigates to `/counselor` (`MindBuddyChat.tsx:771`). This works only through React Router's default case-insensitive matching and route order (UNVERIFIED, fragile). |
| Unreachable / unused | `ProtectedRoute.tsx`, `NavLink.tsx`, `pages/InAppCategory.tsx`, `pages/InAppItem.tsx`, `Home-Page/Goals/*`, `insights/DeepInsightsSection.tsx`, `insights/TrendHighlightsSection.tsx` |
| Counselor Notes not in the bottom nav | Only reachable from the Home quick action |
| State-based sub-screens (profile, counselor tabs, sheets) are not history entries | The Android back button exits the app or skips screens (`AND-03`) |
| Duplicated screens | `PinSetup`, `PrivacySettings`, `NotificationsSettings` and `HelpFAQ` exist in both user and counselor folders with small text differences. `CounselorIndex` imports the *user* `PinSetup`, so the counselor copy is unused. |
| `/self-assessment` back uses `navigate(-1)` | Fragile after a deep link |

---

## 3. End-to-end workflows

Each workflow lists **Expected → Actual**, with steps and gaps.

### W1. New user registration and onboarding
1. Auth: enter email, password and confirmation. The client validates the email regex and matching passwords, then waits an artificial 500 ms (`Auth.tsx:46`).
2. `POST /api/user/register {email,password}` → `User.create` with a PBKDF2 hash → `201 {user}`.
3. The store sets `isAuthenticated:true, isPinVerified:true` and caches the user in `localStorage`.
4. `Index` shows PinSetup (skippable), then `PATCH /api/user/:id/pin`.
5. Onboarding: 3 slides and a name → `PATCH /api/user/:id/profile {name, onboardingCompleted:true}` → `wellmindStore.completeOnboarding` (+50 coins).

**Gaps:** no email verification, no terms or consent screen, no age check, a false privacy claim, and the name is not sent at register. Error handling is a toast with the server message.

### W2. Existing user login
`POST /api/user/login` → `{user}`. The client sets `isPinVerified = !hasPin`. If the user has a PIN, PinVerify appears. **Gap:** nothing ties later API calls to this login (`SEC-01`).

### W3. PIN-protected access
```mermaid
sequenceDiagram
  participant U as User
  participant PV as PinVerify.tsx
  participant AS as authStore
  participant API as Express
  U->>PV: enter 6 digits
  PV->>AS: verifyPin(pin)
  AS->>API: POST /api/user/:id/pin/verify
  alt 200
    API-->>AS: {ok:true}
    AS-->>PV: isPinVerified = true
  else error / offline
    AS->>AS: compare simpleHash(pin) with local hash
    AS-->>PV: true if match (offline bypass path)
  end
  Note over PV: After 5 failures → logout(). Client-side counter only. No server throttling.
```

### W4. Daily mood check-in
Home → MoodSelector → `addMoodEntry(emotion, note, triggers)` → `moodEntries` (local), +10 coins, pet XP, badge check, prediction regeneration. **Actual:** works locally. The streak never increments (`FUN-01`). No server sync. Data is shared between accounts on the same device.

### W5. Mood history and emotion insights
`/insights` reads `moodEntries` and builds a chart and highlights. Health panels appear only on native Android with Health Connect permission. `/emotion-dashboard` aggregates MindBuddy-labelled messages. **Gap:** insights are descriptive only, with no clinical meaning. The prediction "confidence" is invented (`SAF-06`).

### W6. Self-assessment
Choose PHQ-9, GAD-7 or PSS-4, answer each item, then the result card (score, band, advice) is shown and saved to `localStorage`. **Gaps:** PSS-4 reverse scoring is wrong. PHQ-9 item 9 is not escalated. No call-to-action buttons to crisis lines or counselor booking. History is not per-user.

### W7. Journal
Home → Journal sheet → write or tap a prompt → `addJournalEntry` (local, +5 coins) → list with delete. **Gaps:** no edit, no search, unencrypted local storage.

### W8. Mindfulness activity
`/mindfulness` → pick an exercise → timed steps overlay → close. **Gap:** completion is not recorded (`FUN-04`).

### W9. MindBuddy conversation
```mermaid
sequenceDiagram
  participant U as User
  participant MC as MindBuddyChat.tsx
  participant CT as detectCrisisTriggers (local)
  participant DE as detectEmotion (azureOpenAI.ts)
  participant AO as Azure OpenAI
  participant LS as localStorage
  U->>MC: message
  MC->>CT: substring match
  alt crisis phrase
    MC->>LS: store user msg + canned crisis reply (999 / Befrienders / Talian Kasih)
    MC-->>U: crisis reply + alert
  else normal
    MC->>DE: text + last 8 msgs
    DE->>DE: local self-harm phrases → short-circuit
    DE->>AO: classifier prompt (temp 0, 180 tokens)
    AO-->>DE: JSON intent / emotion / risk
    DE->>DE: rule engine + risk scoring + trend + cooldown
    DE-->>MC: label, decision, risk
    MC->>AO: system prompt (mode by risk) + last 8 msgs (72–120 tokens)
    AO-->>MC: reply
    MC->>LS: persist messages + emotion
    MC-->>U: reply (+ crisis / severe / peer alert if flagged)
  end
  Note over MC,AO: On any error → canned fallback reply for the current mode
```

### W10. Anonymous counselor support
`/Counselor` → if there is no `counselorProfile`, one is auto-created with `isAnonymous:true`, `id = auth user id` → Setup view (name, anonymous toggle, bio) → `PATCH /api/chat/users/:id/display-name` syncs the name into existing conversations. **Actual:** pseudonymous. The real `userId` travels with every request and is visible to counselors through `conversation.userId` (`SEC-04`).

### W11. Booking an appointment
```mermaid
sequenceDiagram
  participant U as User
  participant BM as BookingModal
  participant S as counselorChatStore
  participant API as POST /api/appointments
  participant DB as MongoDB
  participant IO as Socket.IO
  U->>BM: pick date (min = tomorrow, computed in UTC), slot from DEFAULT_SLOTS, type, reminders, notes
  BM->>S: bookSession()
  S->>S: getAvailableSlots (checks only this user's own local appointments)
  S->>API: {userId, userName, counselorId, date, slot, ...}
  API->>DB: findOne(counselor, date, slot, status in requested/confirmed)
  alt free
    API->>DB: Appointment.create (status requested)
    API->>IO: emit appointment:updated → user:<id>, counselor:<id>
    API-->>S: 201
  else taken
    API-->>S: 409 "That slot is no longer available"
  end
```
**Gaps:** slots ignore counselor availability. Reminders are stored but never sent. Anyone can create appointments for any user ID.

### W12. Sending and receiving messages
User or counselor sends `POST /api/chat/conversations/:id/messages {senderId, senderRole, text|attachment}`. The server checks that `senderId` matches the conversation participant for that role (it trusts the claimed identity), saves the message, updates unread counters, emits `message:new` to `conversation:<id>` and `conversation:updated` to both participant rooms, and sends an FCM push (non-functional). The receiver merges it into state and shows a local notification. **Gaps:** no auth, plaintext storage, the user side never calls mark-read, no typing indicators, no pagination UI.

### W13. Starting and receiving calls
```mermaid
sequenceDiagram
  participant A as Caller (useVideoCall)
  participant S as Socket.IO server
  participant B as Callee (useGlobalCallListener)
  A->>A: getUserMedia, RTCPeerConnection (Google STUN only)
  A->>S: call:offer {conversationId, targetRole, targetId, sdp, mode}
  S->>B: emit to conversation:<id> and <role>:<id>
  S->>S: FCM push (legacy API, likely fails)
  B->>B: IncomingCallNotification (accept / reject)
  B->>S: call:answer {sdp}
  S->>A: call:answer
  A-->>B: call:candidate (both directions)
  A->>S: call:end
```
**Gaps:** no TURN, so calls between mobile networks or across symmetric NAT will often fail. Rejecting a call does not notify the caller (UNVERIFIED). No ringing timeout on the server. Not tested on devices.

### W14. Receiving notifications
- App open: socket event → `showAppNotification` (local notification on native, Web Notification in a browser if already granted).
- App closed: depends on FCM push, which is likely broken (`FUN-06`).
- Reminders: toasts only when the app is open at the right minute (`notificationScheduler.ts`).

### W15. Managing account settings
Profile → ProfileSettings (name/avatar → API), Notifications (local), Privacy (local; export = settings only; delete = disabled), PIN (API). **Gaps:** cannot change email or password; no account deletion.

### W16. Counselor login
Auth → counselor role → `POST /api/counselor/login` → PIN setup or verify → counselor shell. Identifies to the socket as `counselor:<id>`, loads conversations and appointments.

### W17. Counselor availability management — **NOT IMPLEMENTED**
There is no UI, store wiring or endpoint. The `Counselor.availability` field exists in the schema and is returned by the API, but nothing can set it.

### W18. Counselor appointment management
Appointments tab → card actions → `counselorStore.updateAppointmentStatus` → optimistic local update + `PATCH /api/appointments/:id/status` (errors swallowed) → server emits `appointment:updated` to the user. Confirming also creates a local "active session" record. **Gaps:** no reschedule API, no notes, no reason on cancellation.

### W19. Counselor responding to users
Inbox → select conversation → `markConversationRead(…,'counselor')` → type or attach → `POST …/messages` (`senderRole:'counselor'`) → real-time delivery. Audio/video call buttons start W13. **Works as code**, subject to the security gaps.
