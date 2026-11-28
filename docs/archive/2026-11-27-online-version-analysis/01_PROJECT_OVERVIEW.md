# 01 — WellMind V2: Project Overview

> Part of the WellMind V2 source-code audit (analysis date: 2026-11-27). Everything here comes from reading the source code. Where something could not be run, it says so. Issue IDs (e.g. `SEC-01`) point to the register in `06_TESTING_AND_ISSUES.md`.

---

## 1. Executive summary

WellMind V2 is a **mobile-first mental wellness app for Malaysian university students**. It is a React + TypeScript single-page app (Vite), wrapped as an Android app with Capacitor 8. A small Express 5 + Socket.IO + MongoDB (Mongoose 9) backend sits behind it. There are two roles:

- **User (student):** mood check-ins, journaling, 9 guided mindfulness exercises, a panic-support flow, PHQ-9/GAD-7/PSS-4 self-screening, a virtual-pet "MindBuddy" with an AI chat (Azure OpenAI), 16 relaxation mini-games, ambient sounds, community/resource catalogues, crisis-line directory, and real-time chat, voice and video calls with counselors.
- **Counselor:** login (accounts must already exist in MongoDB), inbox with real-time chat and WebRTC calls, appointment request handling, client list, reports, profile and PIN.

**Maturity:** an **advanced academic prototype / feature-rich demo**. The UI is broad and polished. Several flows really work end to end through the backend: registration and login, PIN, counselor chat, appointment creation, and call signalling. However:

- **The backend has no authentication or authorization at all** (`SEC-01`, `SEC-02`). Every REST endpoint and Socket.IO room trusts IDs sent by the client.
- **The Azure OpenAI key ships inside the client bundle** (`SEC-03`).
- **Most wellness data lives only in the browser/WebView `localStorage`.** It is not separated per user and is not cleared on logout (`SEC-07`).
- MindBuddy really uses an LLM, with a layered rule-based safety pipeline. But its system prompt presents it as an "AI counselor" using "proven therapeutic techniques" (`SAF-01`), and a cooldown can **downgrade a repeated crisis signal** (`SAF-02`).
- Several features are UI-only or local mock-ups: community/events/mentorship, counselor notes, availability management, account deletion, data export, and appointment reminders.
- **No automated tests exist.** Dependencies were not installed in the audit environment, so type-check, lint and build **could not be run** (see `06`).

**Verdict:** suitable for academic demonstration and prototype presentation. **Not suitable** for real users holding real mental-health data until the Phase 1 items in `07_DEVELOPMENT_ROADMAP.md` are fixed.

---

## 2. What is WellMind?

### Non-technical explanation
WellMind is a phone app that helps students notice and look after their emotional wellbeing before problems become serious. Each day a student can record how they feel, write a short journal entry, do a breathing or grounding exercise, or play a calming game. They can take short questionnaires that screen for low mood, anxiety and stress. A friendly virtual pet, "MindBuddy", chats with them using AI and changes its tone when the student seems distressed. If things feel serious, the app shows Malaysian crisis lines (999, Befrienders, Talian Kasih) and lets the student chat or video-call a counselor, optionally under the name "Anonymous". Counselors have their own version of the app to answer messages, take calls and handle appointment requests.

### Problem it addresses
Malaysian students face stigma and long waits for mental-health support. WellMind aims to offer **preventive, low-barrier self-help** plus a **bridge to human counselors**. The `index.html` meta description says the app "helps you detect early signs of depression and anxiety, understand your emotional patterns, and receive personalized digital support". That is an ambitious claim: the app has screening questionnaires, not diagnosis (see `05`).

### Target users
- Primary: Malaysian university students. Evidence: the MindBuddy classifier prompt names "Malaysian university students" (`src/lib/mindbuddy/semanticClassifier.ts:162`); the code handles Manglish/Malay slang (`src/lib/mindbuddy/preprocessingService.ts`) and refers to academic stress terms such as "cgpa", "fyp" and "pointer".
- Secondary: counselors who support those students.

### User roles (as implemented)
| Role | How created | Where enforced |
|---|---|---|
| `user` | Self-registration through `POST /api/user/register` | Client only (`src/App.tsx:41-82`); server has no role checks |
| `counselor` | **No API or UI for creation.** Must be inserted directly into MongoDB with `status: "approved"`. The UI says accounts come from a "WellMind Portal" that is **not in this repository** (`src/stores/authStore.ts:84-86`) | Client only; server checks `status === "approved"` at login (`api/counselor/counselor.controller.js:50`) |
| admin | Not implemented (only `Counselor.createdByAdmin` field hints at it) | — |

### What makes it different from a basic wellness app
1. **A layered MindBuddy safety pipeline:** a hard-coded crisis phrase check, a local keyword classifier, an LLM semantic classifier, a rule engine aware of Manglish slang, multi-dimensional risk scoring, trend tracking and escalation logic (`src/lib/mindbuddy/*`, `src/lib/azureOpenAI.ts`).
2. **Real human-counselor channel:** REST + Socket.IO chat, image/file attachments, presence, and WebRTC audio/video calls with incoming-call UI.
3. **Gamification:** a virtual pet with stats, coins, badges, skins and a shop, plus 16 mini-games.
4. **Native Android Health Connect bridge:** a custom Kotlin Capacitor plugin that reads steps, heart rate, resting HR, sleep and SpO₂ (`android/app/src/main/java/com/zami/wellmind/HealthBridgePlugin.kt`).
5. **Localisation for Malaysia:** crisis numbers and Manglish handling.

### Actual scope of V2 (as built)
- Frontend: about 33,800 lines of TS/TSX outside `components/ui`, plus 49 shadcn/ui primitives.
- Backend: about 2,300 lines of JS across 5 route groups, 13 REST endpoints and 9 Socket.IO events.
- Database: 5 Mongoose models (User, Counselor, Conversation, Message, Appointment).
- Android: Capacitor 8 shell plus 6 custom Kotlin/Java files (Health Connect).
- No admin portal, no counselor onboarding, no server-side wellness data, and no tests.

---

## 3. Technical overview

```mermaid
flowchart LR
  subgraph Device["Android device / browser"]
    UI["React 18 SPA (Vite)\nZustand stores"]
    LS[("localStorage\nmood, journal, pet, assessments,\nMindBuddy history, settings, auth session")]
    HC["HealthBridge Kotlin plugin\n(Health Connect)"]
    UI <--> LS
    UI <--> HC
  end
  subgraph Server["Node process: api/server.js (port 5001)"]
    REST["Express 5 REST\n/api/user /api/counselor /api/chat\n/api/appointments /api/notifications"]
    SIO["Socket.IO 4.8\npresence, messages, call signalling"]
  end
  DB[("MongoDB\nUser, Counselor, Conversation,\nMessage, Appointment")]
  AOAI["Azure OpenAI\n(chat completions)"]
  FCM["FCM legacy HTTP API\n(deprecated)"]
  STUN["Google public STUN"]

  UI -- "HTTP JSON (no auth header)" --> REST
  UI <-- "WebSocket (unauthenticated)" --> SIO
  UI -- "HTTPS + api-key embedded in bundle" --> AOAI
  REST --> DB
  REST --> FCM
  SIO --> FCM
  UI <-. "WebRTC media P2P" .-> STUN
```

| Layer | Technology | Responsibility |
|---|---|---|
| Presentation | React 18.3, Tailwind 3.4, shadcn/ui (Radix), Framer Motion 12, lucide-react | All screens. Inline styles dominate (1,621 `style={{}}` occurrences). |
| Client state | Zustand 5 + `persist` → `localStorage` (8 stores) | Auth session, wellness data, pet, chat cache, settings |
| Client services | `src/lib/*` (fetch API client, socket client, Azure client, notification scheduler, ambient audio, unused E2E crypto) | Integration logic |
| AI | Azure OpenAI chat completions, called **directly from the client** | Emotion/intent classification and MindBuddy replies |
| Backend | Express 5.2, Socket.IO 4.8, Node `crypto` PBKDF2 | Accounts, PIN, chat, appointments, push-token registry, signalling |
| Persistence | MongoDB through Mongoose 9.6 | Accounts, conversations, messages (plaintext + base64 attachments), appointments |
| Mobile | Capacitor 8 (Android), plugins: camera, local-notifications, push-notifications, plus custom `HealthBridge` | Packaging, permissions, notifications, Health Connect |

---

## 4. Technology stack (summary)

The full table with usage evidence and concerns is in `03_TECHNICAL_ARCHITECTURE.md` §6. Versions are taken from `package-lock.json`. **`node_modules` was not present**, so these are resolved versions, not installed ones.

| Area | Key packages (resolved version) |
|---|---|
| Build | Vite 5.4.21, @vitejs/plugin-react-swc 3.11.0, TypeScript 5.9.3 (strict **off**) |
| UI | React 18.3.1, react-router-dom 6.30.2, Tailwind 3.4.19, Radix UI, Framer Motion 12.23.26, lucide-react 0.462.0, sonner 1.7.4 |
| State | Zustand 5.0.9 (used heavily); @tanstack/react-query 5.90.12 (**provider only, never used**) |
| Backend | Express 5.2.1, Socket.IO 4.8.3, Mongoose 9.6.3 |
| Mobile | @capacitor/core/android/cli 8.0.0, camera 8.2.0, local-notifications 8.2.0, push-notifications 8.1.1; AGP 8.13.0, Gradle 8.14.3, Kotlin 2.0.21, compile/target SDK 36, min SDK 26, Java 21, androidx.health.connect 1.2.0-alpha02 |
| External | Azure OpenAI (default deployment `gpt-4.1`), FCM legacy API, Google STUN |

---

## 5. Is it a prototype, MVP or production app?

| Criterion | Evidence | Assessment |
|---|---|---|
| Real backend persistence | Accounts, chat, appointments in MongoDB | Partial |
| Security model | No tokens/sessions; all endpoints and socket rooms open (`SEC-01/02`) | Prototype-grade |
| Data model | Core wellness data only in `localStorage`, shared across accounts on one device | Prototype-grade |
| Ops | No tests, CI, logging, rate limiting, TLS, release signing or env file | Prototype-grade |
| Docs | `00_START_HERE.md` claims "production-ready" but refers to files that no longer exist | Legacy/inaccurate |

**Classification: advanced prototype**, close to MVP for a demo; **not production-ready**.

---

## 6. Repository structure (annotated)

Generated or vendored directories (`.next/`, `android/.next/`, `android/app/build/`) were excluded from review. `node_modules/` is absent.

```
WellMind-Mobile-Version-2/
├── api/                          # Express + Socket.IO backend (single process)
│   ├── server.js                 # App, CORS, routes, Socket.IO presence/signalling (219 lines)
│   ├── user/                     # register, login, profile, PIN (user.controller.js / user.routes.js)
│   ├── counselor/                # list, login, PIN (no create/update/availability)
│   ├── chat/                     # conversations + messages (+ base64 attachments)
│   ├── appointment/              # list, create, update status
│   ├── notification/             # push token registration
│   ├── models/                   # User, Counselor, Conversation, Message, Appointment
│   └── utils/                    # loadEnv (.env parser), password (PBKDF2), pushNotifications (FCM legacy)
├── config/db.js                  # Cached Mongoose connection (+ unused GridFS "pdfs" bucket)
├── health-server.mjs             # LEGACY mock health endpoint returning hard-coded metrics (not used by app)
├── src/
│   ├── main.tsx, App.tsx         # Entry, providers, role-based route trees
│   ├── pages/                    # Auth, Onboarding, PinVerify, NotFound (+ unused InAppCategory/InAppItem)
│   ├── components/
│   │   ├── ui/                   # 49 shadcn primitives (34 unused)
│   │   ├── WellMind-User/        # All user screens (Home, Insights, Mindful, MindBuddy, Counselor, Profile)
│   │   │   └── Insight-Page/TaskerHealthConnect-main/  # VENDORED third-party Android project (MIT, ~800 KB) – reference only
│   │   ├── WellMind-Counselor/   # Counselor screens (Home, Inbox, Appointments, Clients, Notes, Reports, Profile)
│   │   ├── IncomingCallNotification.tsx, PermissionRequestModal.tsx
│   │   └── ProtectedRoute.tsx, NavLink.tsx   # UNUSED
│   ├── hooks/                    # useVideoCall (WebRTC), useGlobalCallListener, useAppPermissions, useDecrypted (UNUSED)
│   ├── lib/                      # apiClient, realtimeCounselorChat, appointmentsApi, azureOpenAI, mindbuddy/*,
│   │                             # nativeNotifications, notificationScheduler, ambientSounds, e2eCrypto (UNUSED),
│   │                             # counselorChatStore.ts (UNUSED legacy local-mock store)
│   ├── stores/                   # Zustand: auth, wellmind, counselorChat, counselor, mindBuddyChat, settings, community, incomingCall
│   └── types/                    # auth.ts, wellmind.ts
├── android/                      # Capacitor Android project (+ custom Kotlin Health Connect plugin)
├── public/                       # logo.png (0.9 MB), logo_removed_bg.png (1.4 MB)
├── README.md                     # Mostly accurate overview; port and "burnout assessment" claims are wrong
├── 00_START_HERE.md, ARCHITECTURE_DIAGRAMS.md   # LEGACY docs describing an older structure
├── next.config.ts, next-env.d.ts, eslint.config.mjs, postcss.config.mjs, .next/   # LEGACY Next.js remnants
└── package.json                  # One package for frontend + backend + Capacitor (name "vite_react_shadcn_ts")
```

The full inventory of unused, duplicated and legacy items is in `03` §8.

---

## 7. Version history

- **No `.git` directory** exists, so commit history, milestones and regressions **cannot be determined**.
- Indirect evidence of earlier iterations, with no dates:
  - `00_START_HERE.md` describes `src/pages/CounselorIndex.tsx`, `src/components/wellmind/CounselorDashboard.tsx`, `src/stores/peerChatStore.ts` and 8 doc files. **None of these exist now.**
  - `src/lib/counselorChatStore.ts` is an older local-only mock chat with "simulated counselors" and client-side ECDH E2E encryption. It has been replaced by the server-backed `src/stores/counselorChatStore.ts`, and the type `persistence: 'local-mock' | 'remote'` still exists.
  - Next.js artefacts (`.next/`, `next.config.ts`, `eslint.config.mjs`) suggest an experiment with or migration from Next.js.
  - The package name `vite_react_shadcn_ts` suggests the project started from a Vite/shadcn template.
- No V1 code is present, so **V1 vs V2 differences cannot be stated** beyond the points above.

---

## 8. Verification limitations (summary)

- `npm install` was not allowed and `node_modules` is absent, so **no TypeScript check, lint, Vite build or dev server** was run, and the UI was **not inspected visually**.
- No Java/JDK is on the PATH, so **no Gradle build** was run.
- No `.env` file and no MongoDB, so **no live API checks** were made.
- Backend files passed `node --check` (syntax only).
- All behavioural findings are **verified by code inspection** unless marked otherwise.
