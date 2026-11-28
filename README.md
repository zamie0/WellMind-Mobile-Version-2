# WellMind — Offline Edition (V2.1)

WellMind is a mobile mental-wellness companion for university students. This edition runs **fully
offline** as an Android app (Capacitor). There is no account, no server, no API key and no cloud service.
All data stays on the device, separated per local profile.

> WellMind is a self-help and awareness tool. It is **not** a substitute for professional diagnosis,
> treatment or emergency care. In Malaysia: Befrienders 03-7627 2929 · Talian Kasih 15999 · Emergency 999.

## Features

| | Status |
|---|---|
| Local profiles with optional 6-digit PIN, per-profile data isolation | ✅ |
| Mood check-ins, history, streak, insights | ✅ |
| Journal | ✅ |
| Self-assessments: PHQ-9, GAD-7, PSS-4 (with crisis guidance) | ✅ |
| 9 guided mindfulness exercises, panic support, 16 relax games, ambient sounds | ✅ |
| Virtual pet, Calm Coins, badges, weekly wellness plan | ✅ (some badges cannot be earned yet) |
| MindBuddy chat, **offline, rule-based, pre-written replies (not AI)** | ✅ |
| Local daily reminder notifications | ✅ Scheduled on emulator (multi-day delivery not yet observed) |
| Smartwatch data via Android Health Connect (any brand) | ⚠️ Read path verified on emulator; known accuracy issues; no real-watch test yet |
| Community / events / mentorship / volunteering catalogues | ⚠️ Static lists, private bookmarks only |
| Online counselor chat, calls, appointment booking | ⛔ Disabled in the offline edition |

Details: [docs/OFFLINE_MODE.md](docs/OFFLINE_MODE.md).

## Quick start

```bash
npm ci
npm run dev          # http://localhost:8080 (use localhost, not the LAN URL)
npm run check        # typecheck + lint + unit tests + production build
npm run e2e          # real-browser offline E2E (uses your installed Chrome/Edge)
```

### Android

```bash
npm run android:build          # web build + cap sync + Gradle assembleDebug (needs JDK 21 + SDK 36)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
npm run e2e:android            # offline smoke test on a connected emulator/device (clears app data)
```

**Use JDK 21.** Android Studio's bundled JDK 25 cannot run this project's Gradle 8.14. Setup steps are in
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Project status (2026-11-28, v2.1.1)

- Typecheck ✅ · Lint ✅ (0 errors) · 59 web unit/UI tests ✅ · 15 native JVM tests ✅ · Production build ✅
- Browser E2E offline: 36/36 ✅, 0 external requests.
- **Android debug APK builds** (22 MB). **Emulator** (Android 16, airplane mode): 16/16 ✅. This covers
  profile/PIN, persistence after process restart, local notifications, back button, crisis paths, and the Health Connect
  permission flow with real (empty) Health Connect reads.
- **Not yet tested on a physical phone or with any smartwatch.**
- Smartwatch integration works through Health Connect for any brand, but has confirmed accuracy bugs: all-or-nothing
  permissions, double counting, pagination. These are the next phase (see the smartwatch review).

See [docs/TESTING_AND_ISSUES.md](docs/TESTING_AND_ISSUES.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Documentation

| Document | Content |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Structure, data flow, technology |
| [docs/OFFLINE_MODE.md](docs/OFFLINE_MODE.md) | Feature status, storage, security model |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, scripts, Android build |
| [docs/SMARTWATCH_INTEGRATION_REVIEW.md](docs/SMARTWATCH_INTEGRATION_REVIEW.md) | Health Connect review, bugs, device checklist |
| [docs/TESTING_AND_ISSUES.md](docs/TESTING_AND_ISSUES.md) | Test results, issue register |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Next phases |
| [CHANGELOG.md](CHANGELOG.md) | Version history |
| [docs/archive/](docs/archive/) | Historical analysis of the former online version |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Licences |

## Tech stack
React 18 · TypeScript · Vite 5 · Tailwind CSS · Zustand · Framer Motion · Capacitor 8 (Android) · Kotlin
Health Connect bridge · Vitest + Testing Library.

## Project context
Developed as an academic mobile wellness project. Intended for educational and prototype use.
