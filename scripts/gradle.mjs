// Runs the Android Gradle wrapper with a JDK 21 check.
//   node scripts/gradle.mjs assembleDebug
// Uses JAVA_HOME if set. Gradle 8.14 cannot run on JDK 25 (bundled with recent Android Studio),
// so a JDK 21 is required. See docs/DEVELOPMENT.md.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const androidDir = path.join(root, 'android');
const isWindows = process.platform === 'win32';

const javaHome = process.env.JAVA_HOME;
const javaBin = javaHome ? path.join(javaHome, 'bin', isWindows ? 'java.exe' : 'java') : 'java';
const version = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
const versionText = `${version.stderr || ''}${version.stdout || ''}`;
const major = Number((versionText.match(/version "(\d+)/) || [])[1]);
if (!major) {
  console.error('Java not found. Install JDK 21 and set JAVA_HOME (see docs/DEVELOPMENT.md).');
  process.exit(1);
}
if (major !== 21) {
  console.error(`JAVA_HOME points to JDK ${major}. This project builds with JDK 21 (Gradle 8.14 does not support JDK 25).`);
  process.exit(1);
}

const localProps = path.join(androidDir, 'local.properties');
if (!fs.existsSync(localProps) && !process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT) {
  console.error('Android SDK not configured: set ANDROID_HOME or create android/local.properties with sdk.dir=...');
  process.exit(1);
}

const wrapper = path.join(androidDir, isWindows ? 'gradlew.bat' : 'gradlew');
const result = spawnSync(isWindows ? `"${wrapper}"` : wrapper, process.argv.slice(2), { cwd: androidDir, stdio: 'inherit', shell: isWindows });
process.exit(result.status ?? 1);
