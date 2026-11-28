# Architecture (offline edition)

WellMind is a single-page React 18 + TypeScript app built with Vite and packaged for Android with
Capacitor 8. There is **no backend**: all state is held in Zustand stores persisted to the WebView's
`localStorage`, namespaced per local profile. The only native code is the Health Connect bridge and the
official Capacitor plugins (`@capacitor/app`, `@capacitor/local-notifications`).

```mermaid
flowchart TB
  subgraph Android["Android APK (Capacitor 8)"]
    MA["MainActivity<br/>registerPlugin(HealthBridgePlugin)"]
    HB["HealthBridge (Kotlin)<br/>Health Connect reads"]
    LN["@capacitor/local-notifications"]
    AP["@capacitor/app (back button)"]
    subgraph WebView["WebView: dist/ bundle served from https://localhost"]
      Gate["ProfileGate / PinVerify"] --> Routes["Routes: Home, Insights, Mindful,<br/>MindBuddy, Support, Profile …"]
      Routes --> Stores["Zustand stores"]
      Stores --> Storage[("localStorage<br/>wm:&lt;profileId&gt;:*")]
      Routes --> Services["services/: mindbuddy engine,<br/>notifications, audio, security"]
      Routes --> Native["native/: health-connect, notifications"]
    end
    Native --> HB
    Native --> LN
    Routes --> AP
  end
  HB --> HC[("Health Connect")]
```

## Source layout

```
src/
├── main.tsx                 Entry: bundled font + global CSS + <App/>
├── app/                     App shell
│   ├── App.tsx              Providers, profile gate, route table
│   ├── HomeEntry.tsx        "/" route: first-run PIN offer → onboarding → Home
│   ├── useAutoLock.ts       Re-lock PIN profiles after 60 s in background
│   └── useAndroidBackButton.ts
├── pages/                   App-level screens: ProfileGate, Onboarding, NotFound
├── features/                Feature modules (UI + feature-local logic)
│   ├── home/                Home dashboard, quick actions, affirmation, suggestions
│   ├── mood/                Mood selector, emotion buttons, mood chart
│   ├── journal/             Journal sheet
│   ├── assessments/         SelfAssessment UI + assessmentScoring.ts (pure, tested)
│   ├── mindfulness/         Mindfulness hub + 9 guided exercises
│   ├── games/               Relax games sheet + 16 minigames
│   ├── ambient-sounds/      Ambient sound sheet
│   ├── panic/               Panic support overlay
│   ├── wellness-plan/       Weekly plan
│   ├── insights/            Insights page, mood prediction, analytics helpers
│   ├── smartwatch/          Smartwatch UI + hooks (see SMARTWATCH_INTEGRATION_REVIEW.md)
│   ├── mindbuddy/           Pet (pet/) and offline chat (chat/)
│   ├── achievements/        Badges page/cards
│   ├── community/           Local catalogues (groups, events, volunteering, mentorship, programs, resources)
│   ├── support/             Support tab (offline notice + crisis lines), CrisisSupport
│   ├── profile/             Profile, settings, privacy, notifications, FAQ
│   └── security/            PinSetup, PinVerify
├── components/              Shared UI: BottomNav, PermissionRequestModal, ui/ (11 shadcn primitives)
├── stores/                  Zustand stores: profileStore (registry), wellmindStore, mindBuddyChatStore,
│                            settingsStore, communityStore
├── services/
│   ├── storage/             profileStorage (scoped keys, migration), profileSession (activate/deactivate)
│   ├── security/            pin.ts (PBKDF2 hashing, lockout policy)
│   ├── mindbuddy/           Preprocessing, keyword classifier, safety rules, risk scoring, trends,
│   │                        crisisTriggers, offlineResponder, emotionDetection
│   ├── notifications/       In-app reminder scheduler + native reminder sync
│   └── audio/               Web Audio ambient sounds
├── native/
│   ├── health-connect/      Capacitor plugin client, web fallback, types
│   └── notifications/       Local notification scheduling
├── hooks/                   useAppPermissions (notifications only)
├── lib/                     utils (cn), id (UUID fallback), image (avatar downscale)
├── types/                   Shared domain types
├── styles/                  Tailwind + CSS variables
└── test/                    Test setup, offline guard, UI smoke test

android/app/src/main/java/com/zami/wellmind/
├── MainActivity.java        Registers HealthBridgePlugin
├── HealthBridgePlugin.kt    Capacitor plugin "HealthBridge"
├── PermissionsRationaleActivity.kt
└── health/                  HealthRecordSource (testable boundary), HealthConnectRepository, HealthSnapshotReader,
                             HealthMetricsCalculator, permissions
android/app/src/test/…/health/  JVM tests with FakeHealthConnectClient (test-only synthetic records)
e2e/                         Browser E2E (core/features specs) and on-device smoke test (android.mjs)
scripts/gradle.mjs           JDK-21-checked Gradle wrapper
```

## Key flows

### Profile unlock and data isolation
1. `useProfileStore` (unscoped key `wellmind-profiles-v1`) lists profiles. `activeProfileId` is never persisted.
2. `unlock(id, pin?)` verifies the PIN (PBKDF2) and enforces the lockout, then calls `activateProfileData(id)`:
   - set the active id to `null` (scoped writes become no-ops);
   - reset every scoped store to its initial state;
   - set the active id;
   - `persist.rehydrate()` each scoped store from `wm:<id>:<key>`.
3. `lock()` resets the stores with the id set to `null`. In-memory personal data is gone; stored data is untouched.
4. The scoped stores use `skipHydration: true` and `createJSONStorage(() => scopedStateStorage)`.

### MindBuddy (offline)
`MindBuddyChat.handleSend` runs these steps:
1. `detectCrisisTriggers` (regex phrase list, EN + BM).
2. `detectEmotion`: preprocess → `localKeywordClassifier` → safety rules → risk score → trend (per profile).
3. Crisis/peer-support alerts.
4. `getOfflineReply(topic)`: a pre-written reply that avoids repeating the previous one.

No network, no AI. Direct self-harm language always yields `crisis_escalation` (the old cooldown and confidence downgrade were removed).

### Notifications
`startNotificationScheduler()` (after unlock):
- In-app toasts each minute while the app is open.
- `syncDailyReminder()` schedules a native repeating local notification (id 1001) from the profile's
  settings, and re-syncs when the settings change.

## Technology

| Area | Packages |
|---|---|
| UI | React 18.3, react-router-dom 6, Tailwind 3.4, Radix (tabs, switch, slider, progress, tooltip, slot), input-otp, framer-motion 12, lucide-react, sonner, react-day-picker + date-fns (smartwatch calendar) |
| State | Zustand 5 (+ persist) |
| Native | @capacitor/core/android/app 8, @capacitor/local-notifications 8, androidx.health.connect 1.2.0-alpha02 |
| Font | @fontsource-variable/dm-sans (bundled) |
| Tooling | Vite 5, TypeScript 5.9 (non-strict), ESLint 9, Vitest 3 + Testing Library + jsdom, playwright-core (browser + Android E2E), JUnit + connect-testing (native) |

Removed in this restoration: express, mongoose, socket.io(-client), concurrently, @capacitor/camera,
@capacitor/push-notifications, @tanstack/react-query, zod, react-hook-form, recharts, embla-carousel,
cmdk, vaul, react-resizable-panels and 21 unused Radix packages.
