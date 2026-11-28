# Development and Android Build Guide

## Requirements

| Tool | Version | Needed for | Verified (2026-11-28) |
|---|---|---|---|
| Node.js / npm | Node 20+ | everything | Node 24.22, npm 11.19 |
| JDK | **21** | Android build | Eclipse Temurin 21.0.13.1+2 |
| Android SDK | Platform 36, Build-Tools 36.0.0 (+35.0.0), Platform-Tools | Android build | ✔ |
| Gradle | 8.14.3 (wrapper, downloaded automatically) | Android build | ✔ |
| Chrome or Edge | any recent | browser E2E (`npm run e2e`) | Chrome |
| Emulator / device | optional | `npm run e2e:android` | Emulator 37.3.10, API 36 image |

No `.env` file, API keys, database or server are needed.

> **JDK 25 does not work.** Recent Android Studio versions bundle JBR **25**, but Gradle 8.14.3 cannot run on
> Java 25. Point `JAVA_HOME` at a JDK **21** (or set Android Studio's Gradle JDK to 21).

## Setting up the Android toolchain on Windows (no admin rights needed)

This is what was done on the reference machine. All sources are official.

1. **JDK 21:** download the Temurin 21 ZIP from Adoptium (`https://api.adoptium.net/v3/assets/latest/21/hotspot?os=windows&architecture=x64&image_type=jdk`). Verify the SHA-256 published in that API response, then extract it to `%USERPROFILE%\.jdks\`.
2. **Android command-line tools:** download from `https://dl.google.com/android/repository/` (the current file name and SHA-1 are in `repository2-3.xml`). Extract to `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\`.
3. **SDK packages.** cmdline-tools 23 replaces `sdkmanager` with the **Android CLI** (`android.exe`), and package paths use `/`:
   ```bat
   android --sdk=%LOCALAPPDATA%\Android\Sdk sdk install platform-tools platforms/android-36 build-tools/36.0.0 build-tools/35.0.0
   rem optional, for the emulator:
   android --sdk=%LOCALAPPDATA%\Android\Sdk sdk install emulator system-images/android-36/google_apis/x86_64
   ```
   Installing these packages means accepting the Android SDK licence.
4. **User environment variables:**
   - `JAVA_HOME=%USERPROFILE%\.jdks\jdk-21.0.13.1+2`
   - `ANDROID_HOME` = `ANDROID_SDK_ROOT` = `%LOCALAPPDATA%\Android\Sdk`
   - add `%JAVA_HOME%\bin`, `%ANDROID_HOME%\platform-tools` and `%ANDROID_HOME%\cmdline-tools\latest\bin` to `Path`
5. `android/local.properties` (machine-specific, **gitignored**):
   ```properties
   sdk.dir=C\:\\Users\\<you>\\AppData\\Local\\Android\\Sdk
   ```
6. Optional emulator. It needs Windows Hypervisor Platform; `emulator -accel-check` reports `WHPX ... usable`.
   ```bat
   avdmanager create avd -n WellMind_API36 -k "system-images;android-36;google_apis;x86_64" -d pixel_6
   emulator -avd WellMind_API36
   ```

Do not put `org.gradle.java.home` in `android/gradle.properties`. A machine-specific path there broke the build on
other machines (fixed in 2.1.1). If you need it, use `~/.gradle/gradle.properties`.

## Everyday commands

```bash
npm ci
npm run dev                  # http://localhost:8080 (use localhost: PIN hashing needs a secure context)
npm run check                # typecheck + lint + unit tests + production build
npm run e2e                  # build + real-browser offline E2E (system Chrome/Edge via playwright-core)
npm run android:sync         # build + npx cap sync android
npm run android:build        # sync + Gradle assembleDebug (checks JDK 21 / SDK first)
npm run e2e:android          # on-device offline smoke test of the installed debug APK
```

| Script | Notes |
|---|---|
| `e2e` | Starts `vite preview` itself. Runs `e2e/core.spec.mjs` + `e2e/features.spec.mjs` with the network disabled. Fails on any failed step, runtime error or non-localhost request. Output in `e2e/output/` (gitignored). `WELLMIND_E2E_BROWSER=<path>` selects a browser; `WELLMIND_E2E_HEADED=1` shows it. |
| `android:build` | `scripts/gradle.mjs` refuses to run with a non-21 JDK. The APK is `android/app/build/outputs/apk/debug/app-debug.apk`. |
| Native unit tests | `cd android && gradlew testDebugUnitTest` (JVM, uses `FakeHealthConnectClient`; no device needed) |
| `e2e:android` | Needs a connected emulator/device and the debug APK installed (`adb install -r …/app-debug.apk`). It **clears the app's data**, enables airplane mode for the run, attaches to the WebView with Playwright's Android driver, and calls the native plugins. Debug builds only. Never run it against a device with real user data. |

## Installing the debug APK on a phone

1. On the phone: Settings → About phone → tap *Build number* 7× → Developer options → enable **USB debugging**.
2. Connect via USB, then run `adb devices` and accept the prompt on the phone.
3. Run `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
4. Offline smoke test by hand:
   - enable airplane mode, then open WellMind;
   - create a profile with a PIN and finish onboarding;
   - log a mood and a journal entry;
   - force-stop the app and reopen it: the PIN is asked and the data is still there;
   - check the Support tab, a PHQ-9 run and the MindBuddy chat;
   - Insights → Link Smartwatch → Continue to Health Connect (the system permission screen opens).
5. Or run `npm run e2e:android` with the phone connected. **Warning:** it clears WellMind's data on that phone.

## Release build (not configured yet)
There is no signing config, R8 is off, and the version is `1`/`1.0`. Create the keystore **outside the repository**,
wire it through `~/.gradle/gradle.properties` or environment variables, and never commit `*.jks`/`*.keystore`
(both are gitignored).

## Conventions
- Import with `@/` (→ `src/`).
- Store personal data only via `scopedStateStorage` / `scopedStorage` (`src/services/storage/profileStorage.ts`).
  New persisted stores need `skipHydration: true` and an entry in `profileSession.ts`.
- No network calls. `src/test/offline.test.ts` and `npm run e2e` will fail.
- Health data access goes through `getHealthProvider()` (web) / `HealthRecordSource` (native). Synthetic test data
  belongs only in `src/test/` and `android/app/src/test/`.
