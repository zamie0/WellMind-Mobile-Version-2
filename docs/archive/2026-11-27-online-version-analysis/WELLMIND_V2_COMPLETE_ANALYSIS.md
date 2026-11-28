# WellMind V2 — Complete Project Analysis (Master Report)

**Audit date:** 2026-11-27 · **Method:** read-only source-code review · **Scope:** frontend, backend, database models, Android project, configuration, dependencies, assets, existing docs.
**Companion documents (more detail):** `01_PROJECT_OVERVIEW.md`, `02_FEATURE_INVENTORY.md`, `03_TECHNICAL_ARCHITECTURE.md`, `04_UI_UX_ANALYSIS.md`, `05_SECURITY_PRIVACY_SAFETY.md`, `06_TESTING_AND_ISSUES.md`, `07_DEVELOPMENT_ROADMAP.md` (same folder).

> **How to read this report.** It is written for a developer or AI assistant who has never seen the repository.
> - "Verified" means *confirmed by reading the code*. **Nothing was executed**, apart from backend syntax checks, because dependencies are not installed and installing them was out of scope (see §15).
> - File references use `path:line`.
> - Issue IDs (SEC-, PRV-, SAF-, FUN-, AND-, …) refer to the register in §14 and in `06`.

---

## 1. Executive summary

WellMind V2 is a **mobile-first mental-wellness app for Malaysian university students**. It is a React 18 + TypeScript SPA (Vite), wrapped for Android with **Capacitor 8**, backed by a small **Express 5 + Socket.IO + MongoDB (Mongoose 9)** API. Two roles exist:

- **Users:** mood tracking, journaling, mindfulness, a panic flow, PHQ-9/GAD-7/PSS-4 screening, a gamified virtual pet "MindBuddy" with AI chat via Azure OpenAI, mini-games, crisis lines, and real-time chat and calls with counselors.
- **Counselors:** inbox, calls, appointments, clients, reports.

**What is real:**
- account registration and login with PBKDF2-hashed passwords;
- server-side PINs;
- counselor discovery;
- persistent real-time chat with attachments;
- appointment creation with conflict check;
- WebRTC call signalling;
- an Azure-OpenAI-powered MindBuddy with a multi-layer rule-based safety pipeline;
- a genuine native Android Health Connect plugin.

**What is not:**
- **There is no server-side authentication or authorization of any kind.** Any client can read any chat, reset anyone's PIN, impersonate counselors or eavesdrop on sockets (SEC-01/02).
- **The Azure OpenAI key ships in the client bundle** (SEC-03).
- **"Anonymous" counselor chat can be de-anonymised** (SEC-04).
- All wellness data (moods, journal, assessments, MindBuddy history) lives **only in `localStorage`, shared across accounts on a device, and survives logout** (SEC-07).
- MindBuddy's prompt presents it as an **"AI counselor … NOT a chatbot … using proven therapeutic techniques"** (SAF-01). A cooldown can **downgrade repeated crisis signals** (SAF-02). PHQ-9 item 9 (suicidal thoughts) is not escalated (SAF-03). PSS-4 is mis-scored (SAF-04).
- Several features are mock or placeholder: community/events/mentorship, counselor notes, availability, data export and deletion, appointment reminders, and push notifications (legacy FCM, no Firebase config).
- The streak counter never increments (FUN-01).
- **No automated tests.**

**State:** an **advanced, feature-rich prototype**. Good for academic demonstration and prototype presentation. **Not ready for real users or real mental-health data** until the Phase 1 fixes in §16 are done.

---

## 2. Project overview

### 2.1 Non-technical
WellMind helps students notice and care for their emotional health early. Students log moods, write journal entries, do guided breathing or grounding, take short screening questionnaires, play calming games, and chat with an AI pet companion. When things feel serious, the app shows Malaysian crisis lines (999, Befrienders 03-7627 2929, Talian Kasih 15999) and lets students message or video-call a counselor, optionally under a nickname. Counselors use a separate dashboard to reply, take calls and handle appointment requests.

### 2.2 Technical
- **Client:** a single React SPA with two route trees chosen by the persisted session role (`src/App.tsx:41-82`). State lives in Zustand stores persisted to `localStorage`.
- **Server:** `api/server.js`, one Node process (port 5001), exposes 20 REST endpoints (including health) and 7 client→server socket events, persisting to 5 Mongo collections.
- **AI:** called directly from the browser to Azure OpenAI.
- **Android:** a standard Capacitor shell plus a custom Kotlin `HealthBridge` plugin.

### 2.3 Target users and roles
| Role | Created by | Enforced |
|---|---|---|
| User (student) | Self-registration | Client only |
| Counselor | **Manual DB insert** (`status:"approved"`). The UI refers to a "WellMind Portal" that is not in the repo. | Client only (server checks `approved` at login) |
| Admin | Not implemented | — |

Evidence of the target audience: the classifier prompt says "Malaysian university students" (`src/lib/mindbuddy/semanticClassifier.ts:162`); Manglish/Malay normalisation (`src/lib/mindbuddy/preprocessingService.ts`); academic terms (cgpa, fyp).

### 2.4 Differentiators
1. A layered MindBuddy safety pipeline (crisis phrases → local classifier → LLM classifier → rule engine → risk scoring → trend → escalation).
2. Real human-counselor channel with chat, attachments and WebRTC calls.
3. Gamification (pet, coins, badges, 16 games).
4. Native Health Connect integration.
5. Malaysian localisation of crisis resources and slang.

### 2.5 Maturity classification
**Advanced prototype.** It is feature-broad, but security, data architecture, testing and deployment are prototype-grade. `00_START_HERE.md` claims "production-ready", which is inaccurate; that document also describes files that no longer exist.

---

## 3. Architecture

### 3.1 Overall system
```mermaid
flowchart LR
  subgraph Device["Android (Capacitor WebView) or browser"]
    UI["React 18 SPA\nreact-router 6, Zustand 5, Framer Motion"]
    LS[("localStorage\nwellness data, MindBuddy history,\nassessments, session, settings")]
    HB["HealthBridge.kt → Health Connect"]
    UI <--> LS
    UI <--> HB
  end
  subgraph API["api/server.js : 5001"]
    REST["Express 5 REST (no auth)"]
    IO["Socket.IO 4.8 (no auth)\npresence, messages, call relay"]
  end
  DB[("MongoDB\nusers, counselors, conversations,\nmessages, appointments")]
  AZ["Azure OpenAI"]
  FCM["FCM legacy API (retired)"]
  STUN["Google STUN (no TURN)"]
  UI -- "fetch JSON, no token" --> REST
  UI <-- "ws, self-asserted identity" --> IO
  UI -- "api-key embedded in bundle" --> AZ
  REST --> DB
  REST & IO --> FCM
  UI <-. "WebRTC P2P media" .-> STUN
```

### 3.2 Frontend-to-backend communication
```mermaid
sequenceDiagram
  participant C as Component
  participant S as Zustand store
  participant A as apiClient.fetch
  participant K as socket.io-client (singleton)
  participant E as Express
  participant W as Socket.IO server
  C->>S: action (e.g. sendMessage)
  S->>S: optimistic state update
  S->>A: POST /api/chat/conversations/:id/messages {senderId, senderRole, text}
  A->>E: HTTP (base URL = VITE_API_URL or http://localhost:5001)
  E-->>A: 201 {message, conversation}
  E->>W: io.to("conversation:<id>").emit("message:new")
  W-->>K: message:new (all sockets in the room)
  K-->>S: merge, de-duplicate the optimistic copy
```

### 3.3 Authentication flow (as built)
```mermaid
sequenceDiagram
  participant App
  participant LS as localStorage
  participant API
  participant DB
  App->>API: POST /api/user/login {email, password}
  API->>DB: findOne(email); PBKDF2 verify
  API-->>App: {user} (no token)
  App->>LS: currentSession {isAuthenticated: true, currentUserId, role}
  alt user has PIN
    App->>API: POST /api/user/:id/pin/verify (no throttling)
    Note over App: falls back to a local 32-bit hash if the API fails
  end
  App->>API: later requests carry userId in URL/query/body; the server trusts them
```

### 3.4 User ↔ counselor communication
```mermaid
sequenceDiagram
  participant U as User app
  participant S as API + Socket.IO
  participant C as Counselor app
  U->>S: chat:identify {role: user, id}
  C->>S: chat:identify {role: counselor, id}
  S-->>U: counselor:presence [online ids]
  U->>S: POST /api/chat/conversations {userId, counselorId, userName: "Anonymous"}
  S-->>C: conversation:updated (room counselor:<id>)
  U->>S: conversation:join; POST …/messages
  S-->>C: message:new + conversation:updated (+ FCM push attempt)
  C->>S: PATCH …/read {readerRole: counselor}; POST …/messages
  S-->>U: message:new
  U->>S: call:offer (SDP) → C; C→call:answer; both exchange call:candidate
  Note over U,C: Media flows P2P (DTLS-SRTP). Calls fail behind strict NAT (no TURN).
```

### 3.5 Database relationships
```mermaid
erDiagram
  USER ||--o{ CONVERSATION : "userId (string)"
  COUNSELOR ||--o{ CONVERSATION : "counselorId (string)"
  CONVERSATION ||--o{ MESSAGE : "conversationId (ObjectId)"
  USER ||--o{ APPOINTMENT : "userId (string)"
  COUNSELOR ||--o{ APPOINTMENT : "counselorId (string)"
```

### 3.6 Mobile integration
```mermaid
flowchart LR
  MA["MainActivity (BridgeActivity)\nregisterPlugin(HealthBridgePlugin)"] --> WV["WebView: dist/ bundle"]
  WV --> Cam["@capacitor/camera (permission checks only)"]
  WV --> LN["@capacitor/local-notifications"]
  WV --> PN["@capacitor/push-notifications\n(no google-services.json)"]
  WV --> HB["HealthBridge.kt → Health Connect app"]
  WV -- "HTTP cleartext allowed\nVITE_API_URL (default localhost)" --> API[(Express API)]
```

### 3.7 Layer responsibilities
| Layer | Responsibility | Key concern |
|---|---|---|
| Routing (`App.tsx`) | Role-based route trees | PIN/onboarding gates only inside index components |
| Screens | UI plus substantial business logic | Large components (MindBuddyChat 794 lines) |
| Stores (`src/stores`) | Source of truth for wellness data; cache for server data | Not per-user; not cleared on logout |
| Services (`src/lib`) | HTTP, socket, AI, notifications | No auth, retry or timeouts |
| API (`api/`) | Thin CRUD + realtime relay | No auth, validation framework, rate limits or logging |
| DB | Accounts and communications | String foreign keys; plaintext chat; no retention |
| Android | Packaging, permissions, Health Connect | Cleartext, backup on, no Firebase, no release config |

---

## 4. Technology stack

Versions are resolved from `package-lock.json`. `node_modules` is not installed.

| Technology | Version | Used for | Status / concern |
|---|---|---|---|
| React / DOM | 18.3.1 | UI | ✓ |
| react-router-dom | 6.30.2 | Routing | Mixed-case routes |
| Vite + plugin-react-swc | 5.4.21 / 3.11.0 | Build (port 8080) | README says 5173 |
| TypeScript | 5.9.3 | Types | strict, noImplicitAny and strictNullChecks all off |
| Tailwind CSS | 3.4.19 | Styling | Numeric shade classes undefined; 1,621 inline styles |
| Radix UI / shadcn | various | Primitives | 34 of 49 wrappers unused |
| Framer Motion | 12.23.26 | Animation | No reduced-motion support |
| Zustand | 5.0.9 | State + persistence | ✓ |
| @tanstack/react-query | 5.90.12 | — | Provider only, never used |
| zod / react-hook-form / recharts | 3.25.76 / 7.68.0 / 2.15.4 | — | Unused in app code |
| socket.io / client | 4.8.3 | Realtime | No auth |
| Express | 5.2.1 | REST | No middleware stack |
| Mongoose | 9.6.3 | ODM | ✓ |
| Capacitor core/android/cli | 8.0.0 | Native shell | CLI should be a dev dependency |
| Capacitor camera / local-notif / push | 8.2.0 / 8.2.0 / 8.1.1 | Permissions, notifications | Push lacks Firebase |
| Android toolchain | AGP 8.13.0, Gradle 8.14.3, Kotlin 2.0.21, SDK 26–36, Java 21 | Build | Not built in audit |
| androidx.health.connect | 1.2.0-alpha02 | Health data | Alpha |
| Azure OpenAI | default `gpt-4.1`, api-version `2025-01-01-preview` | MindBuddy | Key client-side |
| FCM legacy HTTP | — | Push | Retired API |
| Google STUN | — | WebRTC | No TURN |
| Next.js remnants | — | — | `.next/`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`: delete |

---

## 5. Repository structure (condensed)

```
api/            Express + Socket.IO (server.js, user/, counselor/, chat/, appointment/, notification/, models/, utils/)
config/db.js    Cached Mongoose connection (+ unused GridFS bucket)
src/App.tsx     Providers + role-based routes
src/pages/      Auth, Onboarding, PinVerify, NotFound (+ unused InAppCategory/InAppItem)
src/components/WellMind-User/       Home (+ Quick Actions, 16 Games), Insight (+ Smartwatch), Mindful (9 exercises),
                                    MindBuddy (pet, chat, emotion dashboard, achievements), Counselor-Page, Profile-Page
src/components/WellMind-Counselor/  Home, Inbox, Appointments, Clients, Notes (placeholder), Reports, Profile
src/components/ui/                  shadcn primitives (34 unused)
src/stores/     auth, wellmind (1,031 lines), counselorChat, counselor, mindBuddyChat, settings, community, incomingCall
src/lib/        apiClient, realtimeCounselorChat, appointmentsApi, azureOpenAI, mindbuddy/* (7 files),
                nativeNotifications, notificationScheduler, ambientSounds, e2eCrypto (unused), counselorChatStore (unused legacy)
src/hooks/      useVideoCall, useGlobalCallListener, useAppPermissions, useDecrypted (unused)
android/        Capacitor project + Kotlin HealthBridge plugin (≈783 lines)
health-server.mjs  Legacy mock health API (unused)
src/components/WellMind-User/Insight-Page/TaskerHealthConnect-main/  Vendored third-party Android project (MIT): remove from src/
```

---

## 6. Complete feature status

Labels: FULL · PARTIAL · FE-ONLY · BE-ONLY · MOCK · PLACEHOLDER · BROKEN · NOT IMPL · UNVERIFIED. "FULL" means the code path is complete; it was not run.

| Area | Feature | Status | Data | Key evidence |
|---|---|---|---|---|
| Auth | User registration | PARTIAL | Mongo | `authStore.ts:83-126`, `user.controller.js:20-53` (no email verification; name not sent) |
| | User login | PARTIAL | Mongo | No token issued |
| | Counselor login | PARTIAL | Mongo | requires `approved` |
| | Counselor registration | NOT IMPL | — | `authStore.ts:84-86` |
| | Role-based access | FE-ONLY | — | `App.tsx:41-82` |
| | Onboarding | PARTIAL | Mongo + local | false privacy claim `Onboarding.tsx:22` |
| | PIN setup / verify | PARTIAL (weak) | Mongo + local hash | `authStore.ts:260-328`; gate only on `/` |
| | Session management | FE-ONLY | local | no expiry or revocation |
| | Password recovery | NOT IMPL | — | — |
| | Profile management | PARTIAL | Mongo | name/avatar only |
| | Settings | FE-ONLY | local | privacy toggles unenforced |
| | Logout | PARTIAL | — | leaves all data and identity |
| Home | Dashboard | FE-ONLY | local | `Home.tsx` |
| | Mood check-in | FE-ONLY | local | `wellmindStore.ts:274-307` |
| | Streak | **BROKEN** | local | `:296-301` vs `:360-383` |
| | Affirmations / suggestions | MOCK | hard-coded random | `DailyAffirmation.tsx:107`, `ActivitySuggestion.tsx:208` |
| | Mood prediction | MOCK heuristic | local | fake confidence `:889-969` |
| | Quick actions | FULL (nav) | — | `QuickActions.tsx` |
| | Panic support | FE-ONLY | static | no crisis numbers |
| Wellness | Mood history / insights | FE-ONLY | local | `Insights.tsx` |
| | Health Connect | PARTIAL / UNVERIFIED | device | `HealthBridgePlugin.kt` |
| | Journal | FE-ONLY | local | no edit or search |
| | 9 mindfulness exercises | FE-ONLY | static | completions not recorded |
| | 16 relax games | FE-ONLY / UNVERIFIED | — | `RelaxGames.tsx` |
| | Ambient sounds | FE-ONLY | Web Audio | `lib/ambientSounds.ts` |
| | Weekly wellness plan | FE-ONLY | local | template tasks |
| | Healing goals | dead UI | — | never imported |
| | Badges / coins / pet | PARTIAL | local | many counters never incremented |
| Assessment | PHQ-9 | PARTIAL | local | item 9 not escalated |
| | GAD-7 | PARTIAL | local | standard |
| | PSS-4 | **BROKEN scoring** | local | no reverse scoring |
| | Burnout | NOT IMPL | — | README claim only |
| | History | FE-ONLY | local | last 20, not per-user |
| MindBuddy | AI chat | FULL (client→Azure) + fallback | local + Azure | `MindBuddyChat.tsx`, `azureOpenAI.ts` |
| | Safety / crisis | PARTIAL | — | see §9 |
| | Personalisation | Minimal | — | pet name only |
| Counselor support | Discovery | PARTIAL | Mongo | emails exposed; no rating |
| | Anonymous identity | PARTIAL (pseudonymous) | Mongo | de-anonymisable |
| | Messaging + attachments | FULL (insecure) | Mongo | `chat.controller.js` |
| | Read receipts | PARTIAL | Mongo | user side never marks read |
| | Typing | NOT IMPL | — | — |
| | Booking | PARTIAL | Mongo | hard-coded slots |
| | User cancellation | **BROKEN** | local only | `counselorChatStore.ts:450` |
| | Availability mgmt | NOT IMPL | — | — |
| | Counselor appt mgmt | PARTIAL | Mongo | errors swallowed |
| | Voice/video calls | PARTIAL / UNVERIFIED | socket + P2P | STUN only |
| | Counselor dashboard / reports / clients | PARTIAL | local from API | — |
| | Counselor notes | PLACEHOLDER | — | `CounselorNotes.tsx` |
| Community | Community, volunteering, events, programs, mentorship, resources | MOCK | hard-coded + local toggles | misleading success toasts |
| | Crisis directory | FULL (static) | — | `CrisisSupport.tsx` |
| Notifications | In-app reminders | PARTIAL | toasts while open | `notificationScheduler.ts` |
| | Local notifications (msg/call) | PARTIAL / UNVERIFIED | — | `nativeNotifications.ts` |
| | Push | BROKEN (likely) | FCM legacy | `pushNotifications.js:4` |
| | Appointment reminders | NOT IMPL | — | flags unused |
| Other | Data export | MOCK | settings only | `PrivacySettings.tsx:16-27` |
| | Data deletion | PLACEHOLDER | — | "demo, disabled" |
| | Client E2E encryption | dead code | — | `lib/e2eCrypto.ts` |

---

## 7. Screen inventory and navigation

**Global:** Permission modal (first launch) → Auth (role picker; login/register) → PIN setup/verify → Onboarding (users). Incoming-call overlay is global.

**User routes:**
- `/` Home
- `/insights`
- `/emotion-dashboard`
- `/mindfulness`
- `/MindBuddy`
- `/achievements`
- `/Counselor` (setup / browse / sessions / chats / profile / chat / booking modal)
- `/self-assessment`, `/wellness-plan`
- `/community`, `/volunteering`, `/programs`, `/resources`, `/events`, `/mentorship`
- `/profile` (state sub-screens: settings, PIN, notifications, privacy, crisis, help)
- `*` 404

The bottom nav has 6 tabs.

**Counselor:** a single route `/counselor` with state tabs (Home, Inbox, Appts, Clients, Reports, Profile). Notes is reachable only from a Home quick action.

```mermaid
flowchart TD
  L((Launch)) --> A{Authenticated?}
  A -- no --> Auth
  Auth -- user --> UI["/ Index: PinVerify → PinSetup → Onboarding → Home"]
  Auth -- counselor --> CI["/counselor: PinVerify/PinSetup → tabs"]
  UI --> Nav{{"BottomNav: Home · Insights · Mindful · MindBuddy · Counselor · Profile"}}
  Nav --> MB["/MindBuddy"] --> Chat["MindBuddy chat"] --> ED["/emotion-dashboard"]
  Chat -- severe alert --> CS["/Counselor"]
  UI --> QA["Quick actions → assessment, plan, community × 6"]
  CI --> Tabs{{"Home · Inbox · Appts · Clients · Reports · Profile"}}
  Tabs --> Notes["Notes (placeholder, from Home only)"]
```

**Navigation problems:**
- PIN gate missing on all non-index routes, including push deep links (SEC-06).
- Mixed-case routes; MindBuddy navigates to `/counselor`, which reaches the support screen only through case-insensitive matching (UNVERIFIED).
- Unused screens: ProtectedRoute, NavLink, InAppCategory/InAppItem, Goals, two insight sections.
- Duplicated user/counselor settings screens.
- State-based sub-screens break Android back (AND-03).

---

## 8. Key workflows (actual behaviour)

| # | Workflow | Actual behaviour and gaps |
|---|---|---|
| 1 | Registration + onboarding | Register (API) → optional PIN (API) → 3 slides + name (API) → +50 coins. No verification, consent or terms. False privacy claim. |
| 2 | Login | API credential check; no token; PIN prompt if set |
| 3 | PIN access | Server verify, local weak fallback, client-only lockout; gate only on `/` |
| 4 | Mood check-in | Local save, coins, pet XP. Streak broken. Shared across accounts. |
| 5 | History / insights | Local charts. Fake prediction confidence. Health panels Android-only. |
| 6 | Self-assessment | Local scoring/history. PSS-4 mis-scored. PHQ-9 item 9 ignored. No CTA on severe results. |
| 7 | Journal | Local create/delete; no edit or search |
| 8 | Mindfulness | Guided overlays; completion not recorded |
| 9 | MindBuddy | Crisis phrase short-circuit or (classifier + reply) via Azure; fallback replies; local history (see §9) |
| 10 | Anonymous support | Nickname only; real userId in every record |
| 11 | Booking | Hard-coded slots → API with conflict check → socket update; reminders never sent |
| 12 | Messaging | REST send → Mongo → `message:new` → local notification; no auth |
| 13 | Calls | Socket-relayed SDP/ICE; STUN only; device-untested |
| 14 | Notifications | Socket-driven local notifications while running; push likely broken; reminders are foreground toasts |
| 15 | Account settings | Name/avatar to API; others local; export mock; delete disabled |
| 16 | Counselor login | API check (approved) → PIN → workspace load |
| 17 | Availability | **Not implemented** |
| 18 | Counselor appointment mgmt | Optimistic local + PATCH (errors swallowed) → socket to user |
| 19 | Counselor replies | Inbox → mark read → send/attach → call buttons |

Sequence diagrams for booking, MindBuddy, PIN and calls are in `02` §3.

---

## 9. MindBuddy implementation

**Is it AI?** Yes. It uses Azure OpenAI Chat Completions, called **from the client** (`src/lib/azureOpenAI.ts:29-55`). The default deployment is `gpt-4.1` (env-overridable; the real value is unknown without `.env`).

**Per message:**
1. `detectCrisisTriggers` substring check (`MindBuddyChat.tsx:73-112`). On a match, it sends an **immediate canned reply** with Befrienders 03-7627 2929, Talian Kasih 15999 and 999, without calling the LLM.
2. Otherwise `detectEmotion`:
   - preprocess Manglish;
   - local self-harm phrases (short-circuit);
   - LLM JSON classifier (temp 0);
   - rule engine (direct self-harm, harm-to-others, hopelessness, passive ideation, slang, humour, protective factors);
   - risk scoring (suicide/anxiety/burnout/loneliness/academic → overall 0–100);
   - trend (last 12, `localStorage`);
   - decision (≤30 normal / ≤60 peer / >60 crisis) with confidence gating and a 10-minute cooldown;
   - label (crisis/severe/depress/anxious/stress/happy/calm/neutral).
3. The response mode selects a system prompt. The reply LLM call uses the last 8 messages, temperature 0.3–0.92 and **72–120 max tokens**.
4. Alerts: a crisis modal with `tel:` buttons, a severe alert with a "talk to counselor" button, and a peer-support suggestion.
5. On error, a canned reply for the current mode.

| Capability | Status |
|---|---|
| Dynamic responses | Yes (LLM) |
| Rule-based components | Yes (extensive) |
| Context | Last 8 messages (reply), 6 (classifier) |
| Persistent history | `localStorage` only; unbounded; not per-user |
| Uses mood/assessment data | **No** |
| Personalisation | Pet name only |
| External data sharing | Message text and recent history to Azure. **No consent prompt.** |
| Offline | Canned replies and local classifier |

**Can do:** empathetic short conversations; tone adaptation by detected risk; deterministic crisis resource delivery for common English phrases; Manglish slang tolerance.

**Cannot / should not:**
- diagnose or provide therapy (although the prompt implies "AI counselor" and CBT techniques, SAF-01);
- remember beyond 8 messages;
- personalise from user data;
- reliably detect Malay crisis language (SAF-05);
- escalate to a human automatically (SAF-11);
- guarantee crisis handling on repeated signals (cooldown downgrade, SAF-02).

**Accurate description:** "an LLM-backed supportive chat companion with rule-based crisis detection". It is *not* an AI counselor.

---

## 10. API inventory (all endpoints unauthenticated)

| Method | Endpoint | Purpose | Notable issues |
|---|---|---|---|
| GET | `/api/health` | liveness | — |
| POST | `/api/user/register` | create user | pw ≥ 6; no verification |
| POST | `/api/user/login` | credential check | no token |
| PATCH | `/api/user/:userId/profile` | update profile | IDOR; returns email (de-anonymisation) |
| PATCH | `/api/user/:userId/pin` | set PIN | IDOR (reset anyone's PIN) |
| POST | `/api/user/:userId/pin/verify` | verify PIN | no throttling |
| GET | `/api/counselor` | list approved counselors | exposes email; no rating |
| POST | `/api/counselor/login` | credential check | no token |
| PATCH | `/api/counselor/:counselorId/pin` | set PIN | IDOR |
| POST | `/api/counselor/:counselorId/pin/verify` | verify PIN | no throttling |
| GET | `/api/chat/conversations?role&participantId` | list conversations | IDOR |
| POST | `/api/chat/conversations` | get/create conversation | trusts userId |
| PATCH | `/api/chat/users/:userId/display-name` | rename across conversations | IDOR |
| GET | `/api/chat/conversations/:id/messages` | history (≤ 200) | anyone can read any thread |
| POST | `/api/chat/conversations/:id/messages` | send (text / base64 attachment ≤ 5 MB) | spoofable sender |
| PATCH | `/api/chat/conversations/:id/read` | mark read | no actor check |
| GET | `/api/appointments?role&participantId` | list | IDOR |
| POST | `/api/appointments` | create (409 on conflict) | no date/slot validation; race |
| PATCH | `/api/appointments/:id/status` | change status | anyone, any status |
| POST | `/api/notifications/register-token` | save FCM token | attach token to any account |

**Socket.IO events:**
- client→server: `chat:identify`, `conversation:join`, `conversation:leave`, `call:offer`, `call:answer`, `call:candidate`, `call:end` (all unauthenticated);
- server→client: `counselor:presence` and `user:presence` (broadcast to everyone), `message:new`, `conversation:updated`, `appointment:updated`, relayed `call:*`.

**Middleware:** `express.json({limit:"8mb"})`, hand-written CORS (`*` default). Nothing else: no helmet, rate limit, logging, validation library or error handler.

**Missing endpoints:** password reset/change, logout/revocation, account deletion, export, counselor CRUD/availability, reschedule, admin.

---

## 11. Database structure

| Model | Key fields | Indexes | Sensitive | Notes |
|---|---|---|---|---|
| User | email (unique), passwordHash, name, pinHash, status, profile{avatar, onboardingCompleted, notificationsEnabled}, pushTokens[], riskScore*, assignedCounselor* | email | email, name, avatar, hashes | *unused fields |
| Counselor | email (unique), passwordHash, pinHash, displayName, specializations[], bio, availability[], rating, status (pending/approved/…), isVerified, certificate*, pushTokens[] | email | email, hashes | availability has no write path; rating not exposed |
| Conversation | userId (str), counselorId (str), userName, counselorName, lastMessage (plaintext), lastMessageAt, unread counters | unique {userId, counselorId}; {counselorId, updatedAt}; {userId, updatedAt} | lastMessage | denormalised names |
| Message | conversationId (ObjectId ref), senderId, senderRole, senderName, text ≤ 4000 (plaintext), attachment{name, type, mimeType, base64 ≤ 7M chars, size ≤ 5 MB}, isRead | {conversationId, createdAt} | **counseling content** | large docs |
| Appointment | userId, userName, counselorId, counselorName, appointmentDate (string), slot, consultationType, reminders{}, status, notes | {counselorId, date, slot} (non-unique); {userId, createdAt}; status | notes | double-book race |

**Integrity:** string foreign keys (no populate or cascade); orphan risk; no retention or TTL; no deletion paths; base64 blobs in documents; unused GridFS bucket.

**Data location:**
- MongoDB: accounts, chats, appointments.
- `localStorage` only: moods, journal, assessments, MindBuddy history and trend, pet/coins/badges, community toggles, settings.
- Azure OpenAI: MindBuddy messages.
- FCM: message previews (if push worked).
- On-device only: Health Connect.

---

## 12. Security and privacy findings (summary)

| ID | Sev | Finding |
|---|---|---|
| SEC-01 | **Critical** | No server auth/authz; every endpoint is IDOR |
| SEC-02 | **Critical** | Socket.IO identity self-asserted; any room joinable; global presence broadcast |
| SEC-03 | **Critical** | Azure OpenAI key in client bundle |
| SEC-04 | High | Anonymous chat de-anonymisable (userId + profile endpoint returns email) |
| SEC-05 | High | PIN brute force (no throttling); local 32-bit hash fallback |
| SEC-06 | High | PIN gate only on index routes; deep links bypass |
| SEC-07 | High | Device data not per-user; logout leaves data, chat identity and socket identity |
| SEC-08 | High | Cleartext HTTP; no TLS |
| SEC-09 | Medium | CORS `*`; no rate limit or helmet |
| SEC-10 | Medium | Counselor emails public |
| SEC-11 | Medium | Plaintext chats; E2E code unused (may mislead) |
| SEC-12 | Medium | Unencrypted `localStorage`; `allowBackup=true` |
| SEC-13 | Medium | Message text in notifications and FCM |
| SEC-15 | Medium | Appointment tampering; double-book race |
| SEC-14/16/17 | Low | Weak password lifecycle; unvalidated attachments; sensitive console logs |
| SEC-18 | Info | Retired FCM legacy API |
| PRV-01 | High | False "data stays on your device" claim |
| PRV-02 | High | No consent for sending MindBuddy chats to Azure |
| PRV-03 | Medium | Export mock; deletion disabled; no account deletion |
| PRV-04 | Medium | Privacy toggles and retention unenforced |
| PRV-05 | Medium | "Anonymous" is pseudonymous |
| PRV-07/09 | Medium | No retention policy; no consent records, terms or age policy |

**Positives:** PBKDF2-SHA512 (100k) with salts and constant-time compare; no hashes returned; WebRTC media encrypted; Health Connect data stays on device.

**Anonymity verdict:** pseudonymous at the UI only. The backend links conversations to real accounts, and the email is retrievable through an unauthenticated endpoint.

**Malaysian PDPA:** mental-health data is "sensitive personal data". The gaps above (notice, consent, security, retention, access/deletion, cross-border processors) would need remediation. **No compliance claim is made.**

---

## 13. Mental-wellness safety findings (summary)

| ID | Sev | Finding |
|---|---|---|
| SAF-01 | High | System prompt frames MindBuddy as "AI counselor … NOT a chatbot … proven therapeutic techniques" |
| SAF-02 | High | Crisis decisions downgraded by a 10-minute cooldown and confidence gating |
| SAF-03 | High | PHQ-9 item 9 not escalated |
| SAF-04 | Medium | PSS-4 reverse items not reverse-scored; "(reverse)" shown to users; custom cut-offs |
| SAF-05 | Medium | No Malay crisis lexicon ("bunuh diri" absent); "want to die lol" treated as safe; slang list partly unreachable after preprocessing |
| SAF-06 | Medium | Mood prediction shows a hard-coded "confidence" % |
| SAF-07 | Medium | Panic flow lacks crisis contacts |
| SAF-08 | Medium | Counselor credentials not verifiable in-app |
| SAF-11 | Medium | No human escalation protocol |
| SAF-09/10/12 | Low | Token caps truncate replies; crisis-trigger false positives; guilt-inducing gamification |

**Instruments:** PHQ-9 and GAD-7 are recognised public-domain instruments (items paraphrased, standard cut-offs). PSS-4 is recognised but mis-scored. Burnout is not implemented. Disclaimers exist in onboarding (`Onboarding.tsx:347`) and the assessments screen (`SelfAssessment.tsx:506`).

**Strengths:** deterministic crisis replies with Malaysian hotlines; crisis-mode prompt asks directly about safety; slang awareness; a crisis directory in Profile.

---

## 14. Testing results and known issues

### 14.1 Tests performed
| Check | Result |
|---|---|
| `node --check` on 21 backend/server files | **All passed** (syntax only) |
| TypeScript, ESLint, Vite build, dev server | **Not run**: `node_modules` absent; installing prohibited |
| API smoke tests | **Not run**: no deps, no `.env`/MongoDB |
| Unit/integration/E2E tests | **None exist** |
| Android Gradle build | **Not run**: no JDK; Capacitor modules resolve from absent `node_modules` |
| Visual UI review | **Not possible**: all UI findings are source-based |

### 14.2 Functional bugs (selected)
- **FUN-01 (High):** streak never increments (`wellmindStore.ts:296-301` sets `lastCheckIn` before `updateStreak` reads it).
- **FUN-02 (High):** user cancellation is local-only and reverts (`counselorChatStore.ts:450`).
- **FUN-03:** counselor status update swallows errors (`counselorStore.ts:254-256`).
- **FUN-04:** activity counters never incremented, so badges cannot be earned.
- **FUN-05:** hard-coded slots; no availability management (the FAQ claims it exists).
- **FUN-06:** push non-functional.
- **FUN-07:** reminders are foreground toasts only; appointment reminders absent.
- **FUN-08:** UTC "tomorrow" off by one in MYT before 08:00.
- **FUN-10:** user never marks read.
- **FUN-13:** undefined Tailwind classes (`sage-500`, `coral-600`, `cream-100`) on Auth/PIN.
- **FUN-15:** mock community actions report success.

### 14.3 Android
- **AND-01:** API defaults to localhost, so physical devices fail without `VITE_API_URL`.
- **AND-02:** no Firebase config.
- **AND-03:** no back-button handling.
- **AND-04:** cleartext and backup enabled.
- **AND-05:** no release signing or minify.
- **AND-06:** deprecated storage permissions.
- **AND-07:** no TURN.
- **AND-08:** alpha Health Connect library.

### 14.4 Code quality and architecture
- Strict TypeScript off.
- Dead code: legacy local E2E chat store, unused components, 34 shadcn wrappers, unused deps.
- Next.js remnants (≈30 MB `.next` folders).
- Vendored third-party project inside `src/`.
- Duplicated user/counselor settings screens.
- 1,621 inline styles and 1,438 hex colours.
- Business logic inside large components.
- Single package for client and server.
- Stale docs.
- No CI.

The full register, with evidence, impact, fix, dependencies and complexity, is in `06_TESTING_AND_ISSUES.md`.

---

## 15. Project readiness assessment

**Scoring criteria:**
- 0–2: absent or unsafe.
- 3–4: present but with major gaps.
- 5–6: workable prototype.
- 7–8: solid, minor gaps.
- 9–10: production-grade.

Confidence reflects that nothing could be executed.

| Category | Score /10 | Evidence | Confidence |
|---|---|---|---|
| Feature completeness | **5** | Broad surface; many features local-only or mock; key flows (availability, cancellation, reminders, deletion) missing or broken | High |
| Frontend quality | **5** | Componentised React + Zustand, but strict TS off, very large components, 1,600+ inline styles, dead code, no error boundary | Medium (no build/lint run) |
| Backend quality | **3** | Clean, small controllers and good password hashing, but no auth, validation layer, rate limiting, logging or tests | High |
| Database design | **4** | Sensible models and indexes, but string FKs, plaintext chats, base64 blobs, no retention or deletion, race-prone booking | High |
| UI/UX quality | **6** | Calm, cohesive visual concept with thoughtful flows (panic, crisis directory); undermined by density, tiny text, zoom disabled, misleading mock feedback | Low–Medium (not viewed) |
| Mobile integration | **4** | Real Health Connect plugin and Capacitor plugins wired; but no Firebase, back handling, release config or TURN, and localhost default | Medium (not built) |
| Security | **1** | No server authentication; client-side API key; open sockets | High |
| Privacy | **2** | False privacy claim; no AI consent; pseudonymous "anonymous" chat; no deletion or export; unencrypted local data | High |
| Mental-wellness safety | **4** | Strong crisis-resource design and layered detection, offset by AI-counselor framing, escalation downgrade, PHQ-9 item-9 gap, PSS-4 mis-scoring | High |
| AI functionality | **5** | Real LLM integration with a thoughtful pipeline and fallbacks; client-side key, no personalisation, 2 calls per message, untested accuracy | Medium |
| Real-time communication | **4** | Working chat/presence/call signalling design; unauthenticated, no TURN, partial read receipts, no typing | Medium |
| Testing coverage | **1** | No tests at all; only template Android stubs | High |
| Maintainability | **4** | Clear folder structure, but dead code, duplication, legacy files, inline styling, weak typing, stale docs | High |
| Deployment readiness | **2** | No env files, TLS, CI, release signing, push config or hosting setup | High |

**Overall suitability:**
| Use | Suitable? | Conditions |
|---|---|---|
| Academic demonstration | **Yes** | Run on a trusted LAN with seeded test accounts and a rotated, restricted demo key; present MindBuddy accurately |
| Prototype presentation | **Yes** | Same as above; label mock features as such |
| Internal testing (team, synthetic data) | **Yes, with care** | Synthetic data only; key rotated; never expose the API publicly |
| Controlled user testing (real students) | **No (not yet)** | Requires Phase 1 (auth, key proxy, safety fixes, consent, HTTPS, data isolation) plus ethics approval and clinical oversight |
| Public deployment | **No** | Phases 1–2 plus release hardening |
| Production use | **No** | Phases 1–5, compliance review, monitoring, incident response |

No feature-completion percentage or coverage metric is given; there is no reliable basis for one.

---

## 16. Recommended roadmap (summary; full table in `07`)

**Phase 1: critical fixes (next phase)**
1. Rotate the Azure key and add a backend AI proxy.
2. Token auth plus ownership checks on all REST routes.
3. Socket.IO handshake auth and room authorisation.
4. Fix MindBuddy safety: no crisis downgrade; honest prompt; disclaimer.
5. PHQ-9 item-9 safety screen; PSS-4 scoring fix.
6. Global PIN gate, background re-lock, server PIN throttling; remove local fallback.
7. Per-user data isolation and socket reset on logout.
8. Honest privacy copy and AI consent; rename "Anonymous".
9. HTTPS, CORS allow-list, helmet, rate limits.
10. Remove email from public DTOs; generic notification previews.
11. Fix streak and cancellation bugs.
12. Test harness (safety corpus, scoring, API auth).

**Phase 2: complete existing functionality**
- Availability API/UI and derived slots.
- Appointment lifecycle API (cancel/reschedule) with a unique partial index.
- FCM v1 + Firebase config + native scheduled reminders.
- Password reset/change, account deletion, real export.
- Counselor admin/verification.
- Activity tracking for badges.
- Counselor notes.
- Chat completeness (mark-read, typing, pagination, object storage for attachments).
- TURN server.
- Replace or label mock community content.
- Optional encrypted server-side wellness sync.

**Phase 3: UI/UX**
- Fix Tailwind classes.
- Accessibility (zoom, text size, contrast, reduced motion).
- Simplify Home and use a 5-tab nav.
- Crisis panel in Panic and assessment results.
- Tokenise styles; dark mode.
- Routes or back handling.
- BM localisation.
- Gentler gamification.
- Remove fake prediction %.

**Phase 4: intelligence**
- Server-side single-call MindBuddy pipeline with a versioned prompt and regression corpus.
- Clinician-reviewed BM/Manglish crisis lexicon.
- Opt-in personalisation from mood and screening bands.
- Evidence-based suggestions.
- Consented counselor visibility and a human escalation protocol.

**Phase 5: mobile and deployment**
- Environment-specific HTTPS builds.
- Release signing, R8, backup off.
- `@capacitor/app` and `@capacitor/network`.
- CI (type-check → lint → test → build → cap sync → assemble).
- Device test matrix.
- Repo hygiene (delete Next remnants, vendored project, dead code; fix README).
- Workspaces split; logging; encryption at rest.
- Ethics, consent and incident processes before any pilot.

---

## 17. Source file reference index

| Topic | Files |
|---|---|
| Routing / providers | `src/App.tsx`, `src/main.tsx` |
| Auth / PIN | `src/stores/authStore.ts`, `src/pages/Auth.tsx`, `src/pages/PinVerify.tsx`, `src/components/WellMind-User/Profile-Page/PinSetup.tsx`, `src/components/WellMind-User/Index.tsx`, `api/user/*`, `api/counselor/*`, `api/utils/password.js` |
| Wellness data | `src/stores/wellmindStore.ts`, `src/types/wellmind.ts` |
| Home | `src/components/WellMind-User/Home-Page/*` |
| Assessments | `src/components/WellMind-User/Home-Page/Quick Actions/SelfAssessment.tsx` |
| MindBuddy | `src/components/WellMind-User/MindBuddy-Page/**`, `src/lib/azureOpenAI.ts`, `src/lib/mindbuddy/*`, `src/stores/mindBuddyChatStore.ts` |
| Counselor support (user) | `src/components/WellMind-User/Counselor-Page/*`, `src/stores/counselorChatStore.ts`, `src/lib/realtimeCounselorChat.ts`, `src/lib/appointmentsApi.ts` |
| Counselor app | `src/components/WellMind-Counselor/**`, `src/stores/counselorStore.ts` |
| Calls | `src/hooks/useVideoCall.ts`, `src/hooks/useGlobalCallListener.ts`, `src/components/IncomingCallNotification.tsx`, `src/stores/incomingCallStore.ts` |
| Notifications | `src/lib/nativeNotifications.ts`, `src/lib/notificationScheduler.ts`, `api/utils/pushNotifications.js`, `api/notification/*` |
| Backend core | `api/server.js`, `config/db.js`, `api/utils/loadEnv.js`, `api/models/*` |
| Android | `capacitor.config.ts`, `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle`, `android/variables.gradle`, `android/app/src/main/java/com/zami/wellmind/**` |
| Design system | `src/index.css`, `tailwind.config.ts`, `components.json`, `index.html` |
| Legacy / unused | `src/lib/counselorChatStore.ts`, `src/lib/e2eCrypto.ts`, `src/hooks/useDecrypted.ts`, `health-server.mjs`, `00_START_HERE.md`, `ARCHITECTURE_DIAGRAMS.md`, Next.js files, `TaskerHealthConnect-main/` |

---

## 18. Verification limitations

1. **Dependencies were not installed** (audit rule), so type-check, lint, build, dev server and runtime behaviour are unverified. Bundle size is unmeasured.
2. **No visual inspection.** UI/UX conclusions come from source code; items marked `[verify visually]` need confirmation.
3. **No database or `.env`.** API behaviour is inferred from code. The real Azure deployment, model and region are unknown.
4. **No Android build or device.** Native features (Health Connect, push, local notifications, calls, back button) are untested. Statements like "push likely fails" rely on code and configuration plus Google's published retirement of the legacy FCM API.
5. **No Git history.** Version evolution is inferred from leftover files only. V1 is unavailable.
6. **Crisis hotline numbers** were taken from the code and not independently re-verified.
7. Some MindBuddy pipeline behaviours (e.g. slang-list matching after preprocessing) are **inferred from code logic** and should be confirmed with unit tests.
8. **No existing application file was modified.** The only files created are the eight Markdown reports in `docs/project-analysis/`.
