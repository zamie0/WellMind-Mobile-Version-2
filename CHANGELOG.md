# Changelog

## 2.1.0 — Offline restoration (2026-11-28)

WellMind V2 now runs fully offline as an Android app. The online backend (Render), MongoDB, Azure
OpenAI and Firebase are no longer required.

### Added
- Local profiles with optional 6-digit PIN (PBKDF2-SHA-256, lockout with back-off). The PIN is asked on every
  start and after 60 s in the background. "Forgot PIN" deletes that profile's data.
- Per-profile data isolation (`wm:<profileId>:*` storage namespaces). Data from the old online version is
  migrated into the first profile.
- Offline MindBuddy: on-device emotion/risk detection with pre-written replies. The chat clearly states it is
  not AI and not a counselor.
- Support tab explaining that counselor chat, calls and booking are unavailable offline, with Malaysian
  24-hour crisis lines.
- Native daily check-in reminder (local notification).
- Android hardware back-button handling (`@capacitor/app`).
- Bundled DM Sans font (no Google Fonts request).
- Test suite (Vitest + Testing Library): PIN, profile isolation, streak, assessment scoring, MindBuddy safety,
  offline guard, first-launch UI smoke test.
- Docs: README, ARCHITECTURE, OFFLINE_MODE, DEVELOPMENT, SMARTWATCH_INTEGRATION_REVIEW, TESTING_AND_ISSUES,
  ROADMAP, THIRD_PARTY_NOTICES.

### Fixed
- Mood streak never increased (`lastCheckIn` was updated before the streak calculation).
- PSS-4 items 2 and 3 were not reverse-scored, and "(reverse)" was shown to users.
- PHQ-9 item 9 (thoughts of self-harm) now shows crisis guidance regardless of total score.
- MindBuddy no longer downgrades repeated crisis messages (10-minute cooldown and low-confidence downgrade removed).
- Crisis phrase matching uses word boundaries (no more "pretend it" → "end it") and includes Malay phrases.
- PIN screen was bypassable through deep links or non-home routes. All routes are now behind the profile gate.
- First-launch permission prompt reappeared on every start after "Skip for now".
- Tailwind classes such as `sage-500` / `cream-100` used by auth/PIN screens were undefined.
- Misleading "Request sent", "You're going", "Signed up" messages in community screens.
- Onboarding claimed all data stays on the device while the online version sent data to servers (now true).
- 7 TypeScript errors and 23 ESLint errors (now 0 errors).

### Removed
- Express/Socket.IO API (`api/`, `config/`), MongoDB models, FCM push, Azure OpenAI client.
- Counselor role and dashboard; user counselor chat, WebRTC calls, appointment booking.
- Unused code: legacy local E2E chat store, ProtectedRoute, NavLink, InApp pages, Goals, unused insight
  sections, 38 unused shadcn/ui components, `use-toast`/`use-mobile` hooks.
- Next.js remnants (`.next/`, `android/.next/`, `next.config.ts`, `next-env.d.ts`, `eslint.config.mjs`,
  `postcss.config.mjs`), mock `health-server.mjs`, vendored `TaskerHealthConnect-main/` (license kept in
  THIRD_PARTY_NOTICES.md), stale `00_START_HERE.md` / `ARCHITECTURE_DIAGRAMS.md`.
- Dependencies: express, mongoose, socket.io, socket.io-client, concurrently, @capacitor/camera,
  @capacitor/push-notifications, @tanstack/react-query, zod, react-hook-form, @hookform/resolvers, recharts,
  embla-carousel-react, cmdk, vaul, react-resizable-panels, 21 @radix-ui packages.
- Android: camera, microphone and storage permissions; cleartext traffic; backup (now disabled); unused
  google-services classpath. `android/local.properties` untracked.

### Changed
- Source reorganised into `app/`, `pages/`, `features/`, `components/`, `stores/`, `services/`, `native/`,
  `lib/`, `styles/`, `test/`.
- Routes are lowercase (`/mindbuddy`, `/support`); `/counselor` redirects to `/support`.

### Known issues
See [docs/TESTING_AND_ISSUES.md](docs/TESTING_AND_ISSUES.md). The smartwatch integration has confirmed accuracy
bugs, and the Android build has not been verified on this machine.

## 2.0.x — Online version (before 2026-11-28)
Express + Socket.IO + MongoDB backend on Render, Azure OpenAI MindBuddy, counselor chat/calls/booking.
See [docs/archive/](docs/archive/) and Git history up to commit `b4f09fb`.
