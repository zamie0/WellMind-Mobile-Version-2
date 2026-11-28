# Development and Android Build Guide

## Requirements

| Tool | Version | Needed for |
|---|---|---|
| Node.js / npm | Node 20+ (verified with Node 24.22 / npm 11.19) | everything |
| JDK | **21** (Android Studio's bundled JBR works) | Android build |
| Android SDK | Platform 36, Build-Tools, Platform-Tools | Android build |
| Android Studio | Recent (AGP 8.13 / Gradle 8.14.3) | optional, recommended |

No `.env` file, API keys, database or server are required.

## Setup

```bash
npm ci                # installs exactly what package-lock.json specifies
npm run dev           # http://localhost:8080
```

> Open the app at **http://localhost:8080**, not the LAN "Network" URL. Setting a PIN uses WebCrypto,
> which browsers only allow in secure contexts (https or localhost).

npm 11 may print an `install-scripts` warning about `esbuild`'s postinstall. Builds and tests work regardless
(verified). Run `npm install-scripts approve esbuild` if you want the warning gone.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (port 8080) |
| `npm run typecheck` | `tsc -p tsconfig.app.json --noEmit` |
| `npm run lint` | ESLint (0 errors expected; 14 pre-existing `react-hooks/exhaustive-deps` warnings) |
| `npm test` | Vitest unit + jsdom UI tests |
| `npm run build` | Production bundle in `dist/` |
| `npm run check` | typecheck + lint + test + build |
| `npm run android:sync` | build + `npx cap sync android` |
| `npm run android:open` | Open the Android project in Android Studio |

## Android build

```bash
npm run android:sync                 # copies dist/ into android/app/src/main/assets/public
cd android
./gradlew assembleDebug              # Windows: .\gradlew.bat assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

`android/local.properties` (SDK path) is machine-specific and **not committed**. Android Studio creates it,
or you can write it yourself:

```properties
sdk.dir=C\:\\Users\\<you>\\AppData\\Local\\Android\\Sdk
```

### Release build (not yet configured)
- There is no `signingConfig`, and R8/minification is off (`android/app/build.gradle`).
- Create a keystore outside the repository and add signing via `~/.gradle/gradle.properties` or environment variables. **Never commit keystores.**
- Bump `versionCode` / `versionName` (currently `1` / `1.0`).

### Verification status in this repository
- `npx cap sync android` **ran successfully** (2026-11-28).
- The Gradle build was **not run**: the restoration environment had no JDK and no Android SDK. Build
  success on a developer machine is therefore **unverified**.

## Smartwatch development
See [SMARTWATCH_INTEGRATION_REVIEW.md](SMARTWATCH_INTEGRATION_REVIEW.md) for the architecture, known bugs and
the device test checklist. Health Connect only works in the Android app. The browser shows an explanatory
fallback.

## Project conventions
- Import with the `@/` alias (maps to `src/`).
- Personal data **must** be stored through `scopedStateStorage` (Zustand) or `scopedStorage` (raw keys) in
  `src/services/storage/profileStorage.ts`. Never call `localStorage` directly for per-user data.
- New persisted stores must use `skipHydration: true` and be added to `scopedStores` in
  `src/services/storage/profileSession.ts`.
- Do not add network calls. `src/test/offline.test.ts` will fail.
