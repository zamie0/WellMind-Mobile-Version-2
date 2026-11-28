# 03 — Technical Architecture

> Derived from source code. Line numbers refer to files as of 2026-11-27. Issue IDs point to `06_TESTING_AND_ISSUES.md`.

---

## 1. Overall architecture

```mermaid
flowchart TB
  subgraph Client["Client: React SPA (browser or Capacitor WebView)"]
    direction TB
    Router["react-router v6 BrowserRouter\nApp.tsx: role-based route trees"]
    Screens["Screens and components\n(WellMind-User / WellMind-Counselor)"]
    Stores["Zustand stores (persist → localStorage)\nauth, wellmind, counselorChat, counselor,\nmindBuddyChat, settings, community, incomingCall"]
    Libs["lib/: apiClient (fetch), realtimeCounselorChat (socket.io-client),\nazureOpenAI + mindbuddy/*, nativeNotifications, notificationScheduler, ambientSounds"]
    Hooks["hooks/: useVideoCall (WebRTC), useGlobalCallListener, useAppPermissions"]
    Router --> Screens --> Stores
    Screens --> Hooks --> Libs
    Stores --> Libs
  end
  subgraph Native["Capacitor Android shell"]
    Plugins["@capacitor/camera, local-notifications, push-notifications"]
    HB["HealthBridge (Kotlin) → Health Connect"]
  end
  subgraph Backend["api/server.js (one Node process, port 5001)"]
    MW["express.json(8mb) + hand-rolled CORS (*)"]
    R1["/api/user"] & R2["/api/counselor"] & R3["/api/chat"] & R4["/api/appointments"] & R5["/api/notifications"]
    IO["Socket.IO: in-memory presence sets, rooms, signalling relay"]
    MW --> R1 & R2 & R3 & R4 & R5
  end
  Mongo[("MongoDB 'wellmind'")]
  Azure["Azure OpenAI"]
  FCM["fcm.googleapis.com/fcm/send (legacy)"]

  Libs -- "fetch JSON" --> MW
  Libs <-- "ws / polling" --> IO
  Libs -- "fetch + api-key" --> Azure
  Libs --> Plugins & HB
  R1 & R2 & R3 & R4 & R5 --> Mongo
  R3 & IO --> FCM
```

### Responsibilities by layer
| Layer | Responsibility | Notable design choices |
|---|---|---|
| Routing (`src/App.tsx`) | Chooses the Auth, user or counselor tree from persisted session state | No route-level guards. PIN/onboarding gating happens inside the index components. |
| Screens | UI and much of the business logic (e.g. MindBuddy orchestration lives inside `MindBuddyChat.tsx`) | Large components; logic and UI mixed |
| Stores | Source of truth for wellness data. Cache for server data (chats, appointments). | Persisted to `localStorage`. Not keyed per user. |
| `lib/` services | HTTP, sockets, AI, notifications | No auth headers, no retry/back-off (except Socket.IO's built-in reconnect) |
| Backend | Thin CRUD + relay | No middleware for auth, validation, rate limiting or logging |
| DB | Accounts and communications only | String IDs for cross-references (no `ref` on most fields) |

---

## 2. Frontend architecture

### 2.1 Composition
- Entry: `src/main.tsx` → `App.tsx`. Providers: `QueryClientProvider` (**unused, no `useQuery` anywhere**), `TooltipProvider`, two toasters (shadcn `Toaster` and `sonner`), `BrowserRouter`.
- Global side effects in `App`: `useGlobalCallListener()` (socket call and message listener), `startNotificationScheduler()` (60-second interval), `initializeNativeNotifications(role,id)` after auth.
- **No code splitting:** every screen, including 16 games and 9 exercises, is statically imported. Bundle size could not be measured (no build).

### 2.2 TypeScript
- `tsconfig.app.json`: `strict:false`, `noImplicitAny:false`, `strictNullChecks:false`, `noUnusedLocals:false`. Type safety is weak and `any` appears in places (e.g. `App.tsx:106`, `CounselorIndex.tsx` `onAppointmentUpdated(appointment:any)`).
- `@/*` alias maps to `src/*`.

### 2.3 State management (Zustand)
| Store (file) | localStorage key | Contents | Server-backed? |
|---|---|---|---|
| `authStore.ts` | `wellmind-auth` | cached `users[]` (incl. weak local PIN hash), `currentSession` | Partially (login/register/PIN/profile) |
| `wellmindStore.ts` (1,031 lines) | `wellmind-storage` (v2 migration) | user profile copy, mood entries, journal, streak, pet, coins, badges, weekly plan, goals, prediction, counters | **No** |
| `counselorChatStore.ts` (user side) | `wellmind-counselor-chat` (v3; persists `counselorProfile`, `appointments`, `sessionStatuses`) | anonymous identity, counselor list, chats, appointments | Yes for chats/appointments; cancel/confirm/etc. actions are **local only** |
| `counselorStore.ts` (counselor side) | `wellmind-counselor` | clients, sessions, availability, appointments | Appointments yes; availability/clients/sessions local |
| `mindBuddyChatStore.ts` | `wellmind-mindbuddy-chat` | all MindBuddy messages, last emotion | No (only the AI calls leave the device) |
| `settingsStore.ts` | `wellmind-settings` | notification and privacy preferences | No |
| `communityStore.ts` | `wellmind-community` | joined/RSVP/enrolled ID lists | No |
| `incomingCallStore.ts` | — (memory) | current incoming/accepted call | — |

Other raw `localStorage` keys: `wellmind-assessments`, `wellmind-last-notify`, `mindbuddy_emotion_trend_history_v1`, `mindbuddy_escalation_state_v1`, a permission flag, a smartwatch "connected" flag, and `wellmind-e2e-keys-v1` (legacy/unused).

**State issues**
- **No per-user scoping** and **no reset on logout** (`SEC-07`).
- Duplicate sources of user identity: `authStore.users[]`, `wellmindStore.user`, `counselorChatStore.counselorProfile`, kept in sync by effects in `Index.tsx:19-46`.
- `Index.tsx:75-77` calls `setShowPinSetup(true)` during render (React anti-pattern; may warn or cause an extra render).
- Optimistic updates without rollback: `counselorStore.updateAppointmentStatus` swallows errors (`:254-256`).

### 2.4 API client
`src/lib/apiClient.ts` (15 lines): `fetch(API_BASE_URL + path)` with a JSON header, `throw new Error(payload.message)` on non-2xx. `API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'`. No auth header, timeout, retry or abort.

### 2.5 Forms and validation
Hand-written `useState` forms. `react-hook-form`, `zod` and `@hookform/resolvers` are installed but **not used in app code**. Validation is minimal (email regex, password length, name length on the server).

### 2.6 Error, loading and empty states
- Errors: mostly `toast.error(...)` or `console.error`. Many `.catch(() => {})` swallow errors (`CounselorIndex.tsx` `loadWorkspace`, `counselorStore` status update, `loadUserAppointments`).
- Loading: button spinners (Auth, PIN). No skeletons, although a `skeleton` primitive exists and is unused.
- Empty states: present in several lists (Notes, Clients, Sessions).
- No React error boundary.

### 2.7 Performance concerns (theoretical, not measured)
- Infinite Framer Motion background animations on Auth/PIN/Home (battery use on low-end Android).
- `loadUserConversations` fetches messages for every conversation in parallel on screen open, with base64 attachments included (`PERF-01`).
- Two Azure requests per MindBuddy message (classifier + reply).
- Logo PNGs of 0.9–1.4 MB used as favicon and on several screens.

### 2.8 Large or complex files
`wellmindStore.ts` (1,031), `MindBuddyChat.tsx` (794), `CounselorChatView.tsx` (734), `CounselorInbox.tsx` (529), `SelfAssessment.tsx` (515), `BadgeCard.tsx` (508), `EmotionDashboard.tsx` (499), `stores/counselorChatStore.ts` (473), `useVideoCall.ts` (429), `safetyRuleEngine.ts` (403).

---

## 3. Backend architecture

- Single file bootstrap `api/server.js`. `loadEnv()` is a custom `.env` parser (`api/utils/loadEnv.js`).
- Each controller calls `await connectDB()` (cached promise in `config/db.js`). The DB is created lazily, so the server starts even without MongoDB, and requests then return 500.
- CORS: `Access-Control-Allow-Origin: CLIENT_ORIGIN || "*"`, headers `Content-Type` only (`server.js:32-39`). Socket.IO CORS is likewise `*` (`:17-22`).
- No `helmet`, rate limiting, request logging, validation library, central error handler, auth middleware or HTTPS.
- Password hashing: PBKDF2-SHA512, 100,000 iterations, 16-byte salt, `timingSafeEqual` (`api/utils/password.js`). This is reasonable. The same function hashes PINs.
- Push: `sendPushToParticipant` posts to the **legacy** FCM endpoint with `Authorization: key=<server key>` (`api/utils/pushNotifications.js`).
- Presence: in-memory `Set`/`Map` in `app.locals`. Works only with a single server instance.

### 3.1 REST API inventory

**None of the endpoints requires authentication. "Authorized roles" are therefore "anyone on the network" in every row.**

| # | Method | Endpoint | Purpose | Request | Response | Controller | DB operations | Validation | Status |
|---|---|---|---|---|---|---|---|---|---|
| 1 | GET | `/api/health` | Liveness | — | `{ok, service}` | `server.js:41` | — | — | FULL |
| 2 | POST | `/api/user/register` | Create user | `{email, password, name?}` | `201 {user}` / 400 / 409 | `user.controller.js:20` | `findOne`, `create` | email present, pw ≥ 6 | FULL |
| 3 | POST | `/api/user/login` | Check credentials | `{email, password}` | `{user}` / 401 / 403 | `:149` | `findOne` | — | PARTIAL (no token) |
| 4 | PATCH | `/api/user/:userId/profile` | Update name/avatar/onboarding/notifications | `{name?, avatar?, onboardingCompleted?, notificationsEnabled?}` | `{user}` (incl. **email**) | `:55` | `findByIdAndUpdate` | name 1–80 chars; avatar unbounded string (≤ 8 MB body) | PARTIAL, **IDOR** |
| 5 | PATCH | `/api/user/:userId/pin` | Set PIN | `{pin}` | `{user}` | `:103` | `findByIdAndUpdate` | `^\d{6}$` | PARTIAL, **IDOR** (anyone can reset anyone's PIN) |
| 6 | POST | `/api/user/:userId/pin/verify` | Verify PIN | `{pin}` | `{ok}` / 401 | `:127` | `findById` | `^\d{6}$` | PARTIAL, **brute-forceable** |
| 7 | GET | `/api/counselor` | List approved counselors | — | `{counselors:[{id, email, displayName, specialization, bio, availability, isVerified, accountStatus, status, hasPin}]}` | `counselor.controller.js:23` | `find({status:'approved'})` | — | PARTIAL (exposes email; no rating) |
| 8 | POST | `/api/counselor/login` | Check counselor credentials | `{email, password}` | `{counselor}` / 401 / 403 | `:40` | `findOne` | — | PARTIAL |
| 9 | PATCH | `/api/counselor/:counselorId/pin` | Set PIN | `{pin}` | `{counselor}` | `:61` | `findByIdAndUpdate` | 6 digits | **IDOR** |
| 10 | POST | `/api/counselor/:counselorId/pin/verify` | Verify PIN | `{pin}` | `{ok}` | `:85` | `findById` | 6 digits | brute-forceable |
| 11 | GET | `/api/chat/conversations?role&participantId` | List conversations | query | `{conversations}` | `chat.controller.js:157` | `find().sort().limit(100)` | role enum | **IDOR** |
| 12 | POST | `/api/chat/conversations` | Get or create conversation | `{userId, counselorId, userName}` | `{conversation}` | `:90` | `findOneAndUpdate(upsert)` | counselorId ObjectId | PARTIAL |
| 13 | PATCH | `/api/chat/users/:userId/display-name` | Rename user in all conversations | `{userName}` | `{conversations}` | `:128` | `updateMany` | — | **IDOR** |
| 14 | GET | `/api/chat/conversations/:id/messages?limit` | Message history (≤ 200) | — | `{messages}` (incl. base64 attachments) | `:176` | `find().sort().limit()` | ObjectId | **IDOR, anyone can read any thread** |
| 15 | POST | `/api/chat/conversations/:id/messages` | Send message | `{senderId, senderRole, senderName, text?, attachment?}` | `201 {message, conversation}` | `:195` | `create`, `save` | sender must equal the claimed participant ID; attachment ≤ 5 MB | PARTIAL (spoofable) |
| 16 | PATCH | `/api/chat/conversations/:id/read` | Mark read | `{readerRole}` | `{conversation}` | `:245` | `updateMany`, `save` | role enum | PARTIAL |
| 17 | GET | `/api/appointments?role&participantId` | List appointments | query | `{appointments}` | `appointment.controller.js:31` | `find().limit(200)` | role enum | **IDOR** |
| 18 | POST | `/api/appointments` | Create | `{userId, userName, counselorId, appointmentDate, slot, consultationType, reminders, notes}` | `201 {appointment}` / 409 | `:48` | `findById`, `findOne`, `create` | required fields; no date or slot format check | PARTIAL |
| 19 | PATCH | `/api/appointments/:id/status` | Change status | `{status}` | `{appointment}` | `:97` | `findByIdAndUpdate` | status enum | **No actor check** |
| 20 | POST | `/api/notifications/register-token` | Save FCM token (keeps last 5) | `{role, participantId, token, platform}` | `{ok}` | `notification.controller.js:5` | `findById`, `save` | presence | **IDOR** (anyone can register a token on someone else's account and receive their message previews) |

**Conventions:** responses are inconsistent. Some return `{message}` on error and others `{ok:false}`-style shapes (only `{ok:true}` exists). Mongoose `findByIdAndUpdate` uses `{new:true}` in some places and `{returnDocument:"after"}` in others. Invalid ObjectIds in `:userId` give a 500 (CastError) instead of a 400 in user/counselor routes.

**Missing endpoints:** password reset/change, account deletion, data export, counselor create/update/availability, appointment reschedule, logout/session revocation, admin/moderation, wellness data sync.

### 3.2 Socket.IO event inventory

| Direction | Event | Payload | Handler / effect | Auth |
|---|---|---|---|---|
| C→S | `chat:identify` | `{role, participantId}` | Join room `<role>:<id>`, update presence, broadcast `counselor:presence` / `user:presence` (`server.js:100-141`) | **None: any client can claim any identity** |
| C→S | `conversation:join` | `{conversationId}` | Join `conversation:<id>` (`:143`) | **None** |
| C→S | `conversation:leave` | `{conversationId}` | Leave room | — |
| C→S | `call:offer` | `{conversationId, callerId, callerName, targetRole, targetId, sdp, type, mode}` | Relay to conversation room and target room; FCM push (`:151-177`) | None |
| C→S | `call:answer` | `{conversationId, sdp, …}` | Relay to conversation room | None |
| C→S | `call:candidate` | `{conversationId, candidate}` | Relay | None |
| C→S | `call:end` | `{conversationId}` | Relay | None |
| S→C | `counselor:presence` | `{onlineCounselorIds[]}` | **Broadcast to all sockets** | — |
| S→C | `user:presence` | `{onlineUserIds[]}` | **Broadcast to all sockets** (reveals which user IDs are online to everyone) | — |
| S→C | `message:new` | message DTO (text + attachment) | to `conversation:<id>` (`chat.controller.js:71`) | — |
| S→C | `conversation:updated` | conversation DTO (incl. `lastMessage`) | to `user:<id>` and `counselor:<id>` | — |
| S→C | `appointment:updated` | appointment DTO | to `user:<id>` and `counselor:<id>` | — |
| S→C | `call:offer/answer/candidate/end` | relayed | — | — |

**Lifecycle:** one shared client socket (`getChatSocket`, `realtimeCounselorChat.ts:38-51`) with transports `['websocket','polling']`. It re-identifies on every `connect`, so the default Socket.IO reconnection restores identity. Rooms joined with `conversation:join` are **not** re-joined after a reconnect unless a screen calls join again (they are re-joined when chats load). The identity is **never cleared on logout** (`lastIdentity` module variable).

### 3.3 WebRTC
`useVideoCall.ts`: `RTCPeerConnection({iceServers:[stun.l.google.com:19302, stun1.l.google.com:19302]})` (`:88-93`). There is **no TURN server**. Media tracks are stopped on cleanup (`:57-61`). Constraints and logging use `console.log` with emoji. Media is DTLS-SRTP encrypted by WebRTC itself. Signalling is unauthenticated.

---

## 4. Database architecture

### 4.1 Models

**User** (`api/models/User.js`)
| Field | Type | Req | Default | Notes |
|---|---|---|---|---|
| email | String | ✓ unique, lowercase, trim | — | PII |
| passwordHash | String | ✓ | — | PBKDF2 |
| name | String | | — | PII |
| role | String enum `["user"]` | | `user`, immutable | — |
| pinHash | String | | — | PBKDF2 |
| status | enum active/inactive/suspended | | active | — |
| assignedCounselor | ObjectId → Counselor | | — | **unused** |
| riskScore | Number 0–100 | | 0 | **unused** (sensitive if used) |
| profile.avatar | String | | — | base64 data-URL, unbounded |
| profile.reminderTime | String | | "" | unused |
| profile.onboardingCompleted | Boolean | | false | — |
| profile.notificationsEnabled | Boolean | | true | — |
| pushTokens[] | {token, platform, updatedAt} | | — | max 5 kept by controller |
| timestamps | | | | — |

**Counselor** (`api/models/Counselor.js`): email (unique), passwordHash, pinHash, displayName ✓, fullName, specializations[], bio, availability[{dayOfWeek 0–6, startTime, endTime}] (no write path), rating 0–5 (not exposed), status enum pending/approved/rejected/suspended (default pending), isVerified, certificateFileId (ObjectId, unused), certificateUrl (unused), createdByAdmin, pushTokens[], timestamps.

**Conversation** (`api/models/Conversation.js`): userId String ✓ (index), counselorId String ✓ (index), userName, counselorName, lastMessage (plaintext copy of the last message), lastMessageAt, unreadForUser/unreadForCounselor (min 0). Indexes: unique `{userId, counselorId}`, `{counselorId, updatedAt}`, `{userId, updatedAt}`.

**Message** (`api/models/Message.js`): conversationId ObjectId → Conversation ✓ (index), senderId String ✓ (index), senderRole enum ✓, senderName, text (≤ 4000, plaintext), attachment {id, name ≤ 180, type image|file, mimeType, base64 ≤ 7,000,000 chars, size ≤ 5 MB}, isRead, timestamps. Index `{conversationId, createdAt}`.

**Appointment** (`api/models/Appointment.js`): userId String ✓, userName, counselorId String ✓, counselorName, appointmentDate **String** ✓, slot String ✓, consultationType chat|video, reminders {push, email, local}, status enum requested/confirmed/completed/cancelled/missed (index), notes, timestamps. Indexes `{counselorId, appointmentDate, slot}` (not unique) and `{userId, createdAt}`.

### 4.2 Entity relationships

```mermaid
erDiagram
  USER ||--o{ CONVERSATION : "userId (String, no FK)"
  COUNSELOR ||--o{ CONVERSATION : "counselorId (String, no FK)"
  CONVERSATION ||--o{ MESSAGE : "conversationId (ObjectId ref)"
  USER ||--o{ APPOINTMENT : "userId (String)"
  COUNSELOR ||--o{ APPOINTMENT : "counselorId (String)"
  USER }o--o| COUNSELOR : "assignedCounselor (unused)"
  USER {
    ObjectId _id
    string email UK
    string passwordHash
    string name
    string pinHash
    string status
    number riskScore "unused"
    object profile
    array pushTokens
  }
  COUNSELOR {
    ObjectId _id
    string email UK
    string passwordHash
    string displayName
    array specializations
    array availability "no write path"
    string status
    bool isVerified
    array pushTokens
  }
  CONVERSATION {
    ObjectId _id
    string userId
    string counselorId
    string userName
    string lastMessage "plaintext"
    number unreadForUser
    number unreadForCounselor
  }
  MESSAGE {
    ObjectId _id
    ObjectId conversationId FK
    string senderId
    string senderRole
    string text "plaintext"
    object attachment "base64"
    bool isRead
  }
  APPOINTMENT {
    ObjectId _id
    string userId
    string counselorId
    string appointmentDate "string"
    string slot
    string status
  }
```

### 4.3 Data integrity and access patterns
- **Weak referential integrity:** user and counselor IDs are stored as strings with no `ref`, so populate and cascade are impossible. Deleting a user (no endpoint exists) would leave orphaned conversations, messages and appointments.
- **Denormalised names** (`userName`, `counselorName`) can go stale. A counselor rename is not propagated (no endpoint).
- **Double-booking race:** the check-then-insert in `createAppointment` with a non-unique index can double-book under concurrency. A partial unique index on `{counselorId, appointmentDate, slot}` for active statuses would prevent this.
- **Date as string:** no validation; past dates are accepted.
- **Large documents:** base64 attachments inside message documents; avatar data-URLs inside user documents.
- **Retention and deletion:** none. Messages are kept forever, and there is no TTL.
- **Unused:** GridFS bucket `pdfs` (`config/db.js:24-28`), `User.riskScore`, `User.assignedCounselor`, `Counselor.certificate*`, `Counselor.rating` (not exposed).

### 4.4 Where data lives

| Data | MongoDB | Device `localStorage` | Memory only | Third party |
|---|---|---|---|---|
| Accounts, password/PIN hashes | ✓ | cached user (+ weak PIN hash) | | |
| Mood entries, journal, streak | | ✓ | | |
| Assessments (PHQ-9/GAD-7/PSS-4 results) | | ✓ | | |
| MindBuddy chat history and emotion trend | | ✓ | | **Azure OpenAI** (last 8 messages per request) |
| Counselor chat messages/attachments | ✓ (plaintext) | partial cache | | FCM (message preview in push) |
| Appointments | ✓ | cache | | |
| Pet, coins, badges, community toggles, settings | | ✓ | | |
| Presence | | | ✓ server | |
| Health Connect metrics | | "connected" flag only | ✓ | Google Health Connect (on device) |

---

## 5. Mobile (Capacitor Android) architecture

```mermaid
flowchart LR
  subgraph APK["com.zami.wellmind (debug)"]
    MA["MainActivity extends BridgeActivity\nregisterPlugin(HealthBridgePlugin)"]
    WV["Android System WebView\nloads dist/ (webDir) from assets/public"]
    P1["CameraPlugin"]
    P2["LocalNotificationsPlugin"]
    P3["PushNotificationsPlugin\n(needs Firebase; none configured)"]
    HB["HealthBridgePlugin.kt\n→ HealthConnectRepository / SnapshotReader / MetricsCalculator"]
    PR["PermissionsRationaleActivity\n(Health Connect privacy rationale)"]
    MA --> WV
    WV --> P1 & P2 & P3 & HB
  end
  HCApp["Health Connect app\n(com.google.android.apps.healthdata)"]
  API["Express API at VITE_API_URL\n(default http://localhost:5001)"]
  HB <--> HCApp
  WV -- "HTTP (cleartext allowed)" --> API
```

| Item | Finding | Evidence |
|---|---|---|
| Capacitor config | `appId com.zami.wellmind`, `webDir dist`, no `server` block (so assets are bundled; no live reload URL) | `capacitor.config.ts` |
| SDKs | min 26, compile/target 36, Java 21, Kotlin 2.0.21, AGP 8.13.0, Gradle 8.14.3 | `android/variables.gradle`, `android/build.gradle`, wrapper |
| Permissions | health.READ_STEPS/HEART_RATE/RESTING_HEART_RATE/SLEEP/OXYGEN_SATURATION, CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, INTERNET, POST_NOTIFICATIONS, ACCESS_NETWORK_STATE, **READ/WRITE_EXTERNAL_STORAGE** (deprecated on API 33+, not needed) | `AndroidManifest.xml` |
| Application flags | `allowBackup="true"`, `usesCleartextTraffic="true"` | manifest |
| Firebase | `com.google.gms:google-services` on the classpath, but **not applied** in `app/build.gradle` and **no `google-services.json`** | `android/build.gradle`, `android/app/` listing |
| Release | No `signingConfigs`, no `minifyEnabled`/R8, `versionCode 1` | `app/build.gradle` |
| Back button | No `@capacitor/app` plugin and no `backButton` listener. Default WebView history behaviour applies. | `package.json` |
| Web assets | `android/app/src/main/assets/public/` absent (gitignored). `npm run build && npx cap sync` needed. | listing |
| API host | `VITE_API_URL` baked in at build time. Default `localhost` means a physical device cannot reach the API unless built with a LAN or public URL. | `src/lib/apiClient.ts:1`, `.env.example` |
| Native code | Real Kotlin Health Connect integration (≈783 lines), plugin methods `getHealthStatus`, `requestHealthPermissions`, `openHealthConnect`, `installHealthConnect`, `getHealthSnapshot`, `getHealthHistory` | `HealthBridgePlugin.kt:55-206` |
| Tests | Template `ExampleUnitTest.java` and `ExampleInstrumentedTest.java` only | `android/app/src/test`, `androidTest` |
| Secure storage | None. Everything is in WebView `localStorage`, which is included in backups because `allowBackup=true`. | — |
| Offline | Local-only features (mood, journal, exercises, games, assessments) work offline. MindBuddy falls back to canned replies. Chat, booking and login need the network. No service worker. | — |

---

## 6. Technology stack (detailed)

Version = resolved version in `package-lock.json` (not installed; `node_modules` absent).

| Technology | Version | Purpose | Where used | Actively used? | Concerns |
|---|---|---|---|---|---|
| React / react-dom | 18.3.1 | UI | everywhere | ✓ | — |
| react-router-dom | 6.30.2 | Routing | `App.tsx`, screens | ✓ | Mixed-case paths |
| Vite | 5.4.21 | Dev server / build (port 8080) | `vite.config.ts` | ✓ | README says 5173 |
| @vitejs/plugin-react-swc | 3.11.0 | JSX/TS transform | vite config | ✓ | — |
| TypeScript | 5.9.3 | Types | `src` | ✓ | strict mode off |
| Tailwind CSS | 3.4.19 | Styling | all | ✓ (alongside 1,621 inline styles) | Numeric shade classes (`sage-500`…) undefined |
| tailwindcss-animate, @tailwindcss/typography | 1.0.7 / 0.5.x | Plugins | tailwind config | partly | — |
| Radix UI (~25 packages) + shadcn wrappers | various | UI primitives | `components/ui` | 15 of 49 wrappers used | Many unused packages |
| Framer Motion | 12.23.26 | Animation | 105 files | ✓ | Infinite animations cost battery |
| lucide-react | 0.462.0 | Icons | many | ✓ | — |
| sonner | 1.7.4 | Toasts | many | ✓ | Two toast systems mounted |
| Zustand | 5.0.9 | State + persist | `src/stores` | ✓ | No per-user scoping |
| @tanstack/react-query | 5.90.12 | Server-state cache | Provider only | ✗ | Unnecessary |
| react-hook-form, zod, @hookform/resolvers | 7.68.0 / 3.25.76 / 3.10 | Forms / validation | only `ui/form.tsx` (unused) | ✗ | Unnecessary |
| recharts | 2.15.4 | Charts | only `ui/chart.tsx` (unused) | ✗ | Charts are hand-built |
| date-fns | 3.6.0 | Dates | 2 files | ✓ | — |
| embla-carousel-react, cmdk, vaul, input-otp, react-resizable-panels, react-day-picker, next-themes | various | shadcn deps | ui wrappers | only input-otp (PIN) and next-themes (sonner) used | Unnecessary weight |
| socket.io-client | 4.8.3 | Realtime | `lib/realtimeCounselorChat.ts` | ✓ | — |
| Express | 5.2.1 | REST | `api/` | ✓ | In frontend `dependencies` |
| Socket.IO | 4.8.3 | Realtime server | `api/server.js` | ✓ | — |
| Mongoose | 9.6.3 | ODM | `api/models`, `config/db.js` | ✓ | — |
| concurrently | 10.0.3 | `npm run dev` runs API + Vite | scripts | ✓ | — |
| @capacitor/core/android | 8.0.0 | Native shell | `android/`, plugins | ✓ | — |
| @capacitor/cli | 8.0.0 | CLI | — | ✓ | Belongs in devDependencies |
| @capacitor/camera | 8.2.0 | **Permission checks only** (photos captured with `<input capture>`) | `useAppPermissions.ts` | partial | Over-scoped |
| @capacitor/local-notifications | 8.2.0 | Local notifications | `nativeNotifications.ts` | ✓ | — |
| @capacitor/push-notifications | 8.1.1 | FCM token | `nativeNotifications.ts` | ✓ | No Firebase config |
| androidx.health.connect:connect-client | 1.2.0-alpha02 | Health data | Kotlin | ✓ | **Alpha** library |
| kotlinx-coroutines-android | 1.9.0 | Async in plugin | Kotlin | ✓ | — |
| Azure OpenAI REST | api-version default `2025-01-01-preview`, deployment default `gpt-4.1` | LLM | `lib/azureOpenAI.ts` | ✓ | Key in client; preview API version |
| FCM legacy HTTP | — | Server push | `api/utils/pushNotifications.js` | ✓ (code) | Google has retired the legacy API |
| Google STUN | — | NAT traversal | `useVideoCall.ts` | ✓ | No TURN |
| ESLint | 9.39.2 + typescript-eslint 8 | Lint | `eslint.config.js` | config present | `eslint.config.mjs` (Next) is a leftover |
| Next.js | — (not in lockfile) | — | `.next/`, `next.config.ts`, `next-env.d.ts`, `eslint.config.mjs`, `postcss.config.mjs` | ✗ | Remnants; `postcss.config.mjs` refers to `@tailwindcss/postcss`, which is not installed (shadowed by `postcss.config.js`) |

---

## 7. Authentication and authorization (as built)

```mermaid
sequenceDiagram
  participant App as React app
  participant LS as localStorage (wellmind-auth)
  participant API as Express
  participant DB as MongoDB
  App->>API: POST /api/user/login {email, password}
  API->>DB: findOne({email})
  API->>API: verifyPassword (PBKDF2, timingSafeEqual)
  API-->>App: 200 {user: id, email, name, hasPin, ...}
  Note over API,App: No token, cookie or session is created
  App->>LS: currentSession = {isAuthenticated: true, currentUserId, userRole}
  App->>API: Later calls, e.g. GET /api/chat/conversations?role=user&participantId=<id>
  Note over API: Server trusts participantId from the query string.<br/>Any client can pass any ID.
```

- **Authentication:** credential check only. Nothing proves identity on later requests.
- **Authorization:** none on the server. Role separation is a client-side UI choice.
- **Socket authentication:** none. `chat:identify` is self-asserted.

---

## 8. Unused, duplicated, deprecated and legacy items

| Item | Type | Evidence |
|---|---|---|
| `src/lib/counselorChatStore.ts` | Legacy local-mock chat store with E2E | Not imported anywhere |
| `src/lib/e2eCrypto.ts`, `src/hooks/useDecrypted.ts` | Unused E2E crypto | Only imported by the legacy store / nowhere |
| `src/components/ProtectedRoute.tsx`, `NavLink.tsx` | Unused | no importers |
| `src/pages/InAppCategory.tsx`, `InAppItem.tsx` | Unused, and identical to each other | no route |
| `src/components/WellMind-User/Home-Page/Goals/*` | Unused | only self-referenced |
| `insights/DeepInsightsSection.tsx`, `TrendHighlightsSection.tsx` | Unused | no importers |
| `src/assets/hero-mindfulness.png` | Unused asset | no references |
| 34 shadcn `components/ui/*` | Unused | e.g. accordion, carousel, chart, form, sidebar, table |
| `authStore.quickRegister/quickLogin` | Dead code | no callers |
| `WellMind-Counselor/Profile-Page/PinSetup.tsx` | Duplicate, unused (counselor index uses the user PinSetup) | `CounselorIndex.tsx:13` |
| User vs counselor `PrivacySettings`, `NotificationsSettings`, `HelpFAQ` | Near-duplicates | diff shows small changes |
| `health-server.mjs`, `VITE_HEALTH_API_URL` | Legacy mock | no frontend use |
| `TaskerHealthConnect-main/` inside `src/components/...` | Vendored third-party Android project (MIT, © 2022 Rafhaan Shah) used as reference | Not compiled. Should not live in `src/`. |
| `.next/`, `android/.next/` (≈15 MB each), `next.config.ts`, `next-env.d.ts`, `eslint.config.mjs`, `postcss.config.mjs` | Next.js remnants | Next is not in the lockfile |
| `00_START_HERE.md`, `ARCHITECTURE_DIAGRAMS.md` | Stale docs | Refer to non-existent files; claim "production-ready" |
| GridFS bucket, `User.riskScore`, `User.assignedCounselor`, `Counselor.certificate*` | Unused DB features | no reads or writes |
| `@tanstack/react-query`, `zod`, `react-hook-form`, `recharts`, etc. | Unused dependencies | see §6 |
