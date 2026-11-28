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
| Local daily reminder notifications | ✅ (device test pending) |
| Smartwatch data via Android Health Connect | ⚠️ Works, with known accuracy issues (device test pending) |
| Community / events / mentorship / volunteering catalogues | ⚠️ Static lists, private bookmarks only |
| Online counselor chat, calls, appointment booking | ⛔ Disabled in the offline edition |

Details: [docs/OFFLINE_MODE.md](docs/OFFLINE_MODE.md).

## Quick start

```bash
npm ci
npm run dev          # http://localhost:8080 (use localhost, not the LAN URL)
npm run check        # typecheck + lint + tests + production build
```

### Android

```bash
npm run android:sync           # build web bundle + npx cap sync android
cd android && ./gradlew assembleDebug    # Windows: .\gradlew.bat assembleDebug
```

Requires JDK 21 and Android SDK 36. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Project status (2026-11-28)

- Typecheck ✅ · Lint ✅ (0 errors) · 48 automated tests ✅ · Production build ✅ · `cap sync` ✅
- Real-browser offline run: 43 scenario steps ✅, 0 external requests.
- **Android Gradle build and on-device testing have not been performed yet** (no SDK/JDK/device available).
- Smartwatch integration has confirmed bugs (double counting, pagination, all-or-nothing permissions). It is the
  top priority for the next phase.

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
