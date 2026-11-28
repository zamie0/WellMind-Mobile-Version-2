# Offline Mode

WellMind V2 previously relied on a Render-hosted Express/Socket.IO API, MongoDB, Azure OpenAI and Firebase
Cloud Messaging. The **offline edition** removes all of them. The app runs entirely on the device: no
account, no server, no API keys and no `.env` file.

## Feature status

| Feature | Status | Notes |
|---|---|---|
| Local profiles (multiple per device) | ✅ Implemented | Replaces email/password login. Created on the first screen. |
| PIN lock (6 digits, optional) | ✅ Implemented | PBKDF2-SHA-256 (210k iterations, random salt). Lockout after 5 failures (30 s, doubling up to 15 min). Asked on every app start and after 60 s in the background. |
| Per-profile data isolation | ✅ Implemented | Each profile's data is stored under `wm:<profileId>:…`. Locking clears in-memory data. |
| Mood tracking, history, streak | ✅ Implemented | Streak bug fixed (it never incremented before). |
| Journal | ✅ Implemented | Create, delete and history. No edit or search (unchanged). |
| Self-assessments (PHQ-9, GAD-7, PSS-4) | ✅ Implemented | PSS-4 reverse scoring fixed. PHQ-9 item 9 and severe results show crisis lines. |
| Mindfulness (9 guided exercises) | ✅ Implemented (unchanged) | Completion is still not recorded for badges (known issue). |
| Relax games (16), ambient sounds | ✅ Implemented (unchanged) | Logic not individually tested. |
| Virtual pet, coins, badges, achievements | ✅ Implemented (unchanged) | Some badge counters never increase (known issue). |
| Insights, mood prediction | ✅ Implemented (unchanged) | Prediction "confidence" is a fixed heuristic (known issue). |
| MindBuddy chat | ✅ Offline, rule-based | On-device emotion/risk detection plus **pre-written** replies. The chat says it is **not AI and not a counselor**. Crisis language always shows helplines. |
| Local notifications | ✅ Implemented | Native daily check-in reminder scheduled on the device (Android). In-app reminders while the app is open. Scheduling verified on the Android 16 emulator; multi-day delivery and a physical phone not yet tested. Reminder toggles do not request permission yet (ISS-18). |
| Smartwatch (Health Connect) | ⚠️ Preserved, unreliable | Reads real Health Connect data. Accuracy issues are documented in [SMARTWATCH_INTEGRATION_REVIEW.md](SMARTWATCH_INTEGRATION_REVIEW.md). Permission flow and (empty) reads verified on the Android 16 emulator; no physical phone or wearable tested yet. |
| Crisis support directory | ✅ Implemented | Malaysian 24-hour lines, `tel:` links. Shown on the Support tab. |
| Community / events / volunteering / mentorship / programs / resources | ⚠️ Local lists only | Hard-coded catalogues. "Save" keeps a private bookmark; messages state that **nothing is sent or registered**. |
| Online counselor chat, voice/video calls, appointment booking | ⛔ Disabled (removed) | Required the retired backend. The Support tab explains this. Code is recoverable from commit `b4f09fb`. |
| Counselor dashboard / counselor role | ⛔ Removed | Server-only. |
| Push notifications (FCM) | ⛔ Removed | — |
| Data export / account deletion | ⚠️ Partial | Deleting a profile (via "Forgot PIN?") erases its data. The Privacy screen's export/delete buttons are unchanged (export = settings only). |

## Where data lives

All data is in the Android WebView's `localStorage` (or the browser's when using `npm run dev`):

| Key | Content |
|---|---|
| `wellmind-profiles-v1` | Profile registry: name, avatar (≤ 256 px JPEG), PIN hash + salt, lockout counters. **No PIN in clear text.** |
| `wm:<id>:wellmind-storage` | Mood entries, journal, pet, coins, badges, weekly plan, streak |
| `wm:<id>:wellmind-mindbuddy-chat` | MindBuddy messages |
| `wm:<id>:wellmind-assessments` | Last 20 assessment results |
| `wm:<id>:wellmind-settings`, `wm:<id>:wellmind-community`, `wm:<id>:wellmind-last-notify`, `wm:<id>:mindbuddy_emotion_trend_history_v1`, `wm:<id>:wellmind-health-connect-enabled` | Settings, saved lists, reminder bookkeeping, MindBuddy trend, smartwatch flag |
| `wellmind_permissions_requested` | Whether the notification prompt was answered (device-wide) |

**Migration:** when the first profile is created on a device that still has data from the online
version (global keys such as `wellmind-storage`), that data is moved into the new profile. Obsolete keys
(`wellmind-auth`, counselor chat caches, E2E keys) are deleted.

## Security model and limits

- The PIN is a **privacy lock**, not encryption. Data in `localStorage` is not encrypted. Someone who can copy
  the app's private storage (rooted device, forensic tools) can read entries and could brute-force a 6-digit
  PIN offline. For this reason Android backup is disabled (`allowBackup="false"`), but it also means **data is
  lost if the app is uninstalled**. Encrypted export/backup is on the roadmap.
- A forgotten PIN **cannot be recovered**. The only option is deleting that profile and its data.
- WebCrypto (used for PIN hashing) requires a secure context. That holds in the Android app (`https://localhost`)
  and on `http://localhost`, but **not** when the dev server is opened over a LAN IP. PIN setup reports an
  error there.

## Verifying "no network"

- `src/test/offline.test.ts` fails the build if source code contains `fetch(`, `XMLHttpRequest`, `WebSocket`,
  `socket.io`, `EventSource`, `sendBeacon`, `import.meta.env.VITE_*`, remote URLs, or references to
  Render/MongoDB/Azure/OpenAI/Firebase.
- The test setup replaces `fetch` with a function that throws.
- The real-browser run (see TESTING_AND_ISSUES.md) recorded **zero** non-localhost requests.
- The fonts are bundled (`@fontsource-variable/dm-sans`). No Google Fonts request is made.
- The `INTERNET` permission remains in the manifest for Capacitor tooling. The app code makes no requests.
