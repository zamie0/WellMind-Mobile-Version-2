// On-device (emulator or USB phone) offline smoke test of the installed debug APK.
//
//   npm run android:build                      # produce app-debug.apk
//   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
//   npm run e2e:android
//
// What it does: clears app data, enables airplane mode, launches the app, attaches to the debug
// WebView over Chrome DevTools (adb forward), drives the UI and calls the native plugins
// (HealthBridge, LocalNotifications, App) via Playwright's Android WebView driver (uses the local adb
// server). Results + screenshots go to e2e/output/android/.
// Requires a debug build (WebView debugging is disabled in release builds).
import { _android } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = 'com.zami.wellmind';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'e2e', 'output', 'android');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const adbPath = process.env.ADB || path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');

const HEALTH_PERMISSIONS = ['READ_STEPS', 'READ_HEART_RATE', 'READ_RESTING_HEART_RATE', 'READ_SLEEP', 'READ_OXYGEN_SATURATION']
  .map((p) => `android.permission.health.${p}`);
const foregroundPackage = () => {
  const out = adb('shell', 'dumpsys', 'activity', 'activities');
  const line = out.split('\n').find((l) => /topResumedActivity|mResumedActivity/.test(l)) ?? '';
  return (line.match(/ ([a-z0-9_.]+)\//i) || [])[1] ?? '';
};

const adb = (...args) => execFileSync(adbPath, args, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const devices = adb('devices').split('\n').slice(1).filter((l) => /\tdevice$/.test(l));
if (!devices.length) {
  console.error('No Android device/emulator connected (adb devices).');
  process.exit(1);
}
if (!adb('shell', 'pm', 'list', 'packages', APP).includes(APP)) {
  console.error(`${APP} is not installed. Run: adb install -r android/app/build/outputs/apk/debug/app-debug.apk`);
  process.exit(1);
}

const device = {
  model: adb('shell', 'getprop', 'ro.product.model'),
  release: adb('shell', 'getprop', 'ro.build.version.release'),
  sdk: adb('shell', 'getprop', 'ro.build.version.sdk'),
};

let androidDevice;
let page;
const results = [];
const info = {};
let shot = 0;

const attach = async () => {
  if (!androidDevice) {
    const list = await _android.devices();
    androidDevice = list[0];
  }
  const webView = await androidDevice.webView({ pkg: APP }, { timeout: 30000 });
  page = await webView.page();
  page.setDefaultTimeout(10000);
  await page.waitForLoadState('domcontentloaded');
};

const launch = async ({ clear = false } = {}) => {
  adb('shell', 'am', 'force-stop', APP);
  if (clear) adb('shell', 'pm', 'clear', APP);
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`);
  await sleep(1500);
  await attach();
  await sleep(1500);
};

const screencap = (name) => {
  shot += 1;
  const file = path.join(outDir, `${String(shot).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`);
  fs.writeFileSync(file, execFileSync(adbPath, ['exec-out', 'screencap', '-p']));
};

const step = async (name, fn) => {
  try {
    await fn();
    results.push({ name, status: 'PASS' });
    screencap(name);
  } catch (error) {
    results.push({ name, status: 'FAIL', error: String(error).split('\n')[0] });
    try { screencap(`FAIL-${name}`); } catch { /* ignore */ }
  }
};

const typePin = async (pin) => {
  const input = page.locator('input[autocomplete="one-time-code"], input[data-input-otp]').first();
  await input.click({ force: true });
  await page.keyboard.type(pin, { delay: 40 });
};

const plugin = (name, method, args = {}) =>
  page.evaluate(
    async ([n, m, a]) => {
      const cap = window.Capacitor;
      const p = cap?.Plugins?.[n];
      if (!p || typeof p[m] !== 'function') return { error: `plugin ${n}.${m} not available` };
      try {
        return { value: await p[m](a) };
      } catch (e) {
        return { error: String(e?.message ?? e) };
      }
    },
    [name, method, args],
  );

try {
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
  await sleep(1500);
  info.airplaneMode = adb('shell', 'settings', 'get', 'global', 'airplane_mode_on');

  // Clean state: app data and runtime permissions (incl. Health Connect read permissions).
  adb('shell', 'am', 'force-stop', APP);
  adb('shell', 'pm', 'clear', APP);
  for (const p of [...HEALTH_PERMISSIONS, 'android.permission.POST_NOTIFICATIONS']) {
    try { adb('shell', 'pm', 'revoke', APP, p); } catch { /* not granted */ }
  }
  await launch();

  await step('app starts offline in native WebView (https://localhost)', async () => {
    const env = await page.evaluate(() => ({
      url: location.href,
      native: window.Capacitor?.isNativePlatform?.(),
      platform: window.Capacitor?.getPlatform?.(),
      secure: window.isSecureContext,
      online: navigator.onLine,
      plugins: Object.keys(window.Capacitor?.Plugins ?? {}),
    }));
    info.webview = env;
    if (!env.native || env.platform !== 'android') throw new Error(`not native: ${JSON.stringify(env)}`);
    if (!env.secure) throw new Error('not a secure context (PIN hashing needs WebCrypto)');
  });

  await step('native plugin bridge: HealthBridge, LocalNotifications, App registered', async () => {
    const status = await plugin('HealthBridge', 'getHealthStatus');
    info.healthStatus = status;
    if (status.error) throw new Error(status.error);
    const notif = await plugin('LocalNotifications', 'checkPermissions');
    info.notificationPermission = notif;
    if (notif.error) throw new Error(notif.error);
    const app = await plugin('App', 'getInfo');
    info.appInfo = app;
    if (app.error) throw new Error(app.error);
  });

  await step('first-launch prompt (notifications only) can be skipped', async () => {
    await page.getByText('Allow WellMind access').waitFor();
    await page.getByRole('button', { name: /skip for now/i }).click();
  });

  await step('create profile with PIN and complete onboarding', async () => {
    await page.getByLabel(/create your profile/i).fill('Aina');
    await page.getByRole('button', { name: /start your journey/i }).click();
    await page.getByText(/create your pin/i).waitFor();
    await typePin('135790');
    await page.getByText(/confirm your pin/i).waitFor();
    await sleep(500);
    await typePin('135790');
    await page.getByText('Welcome to WellMind').waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /get started/i }).click();
    await page.getByRole('button', { name: /let's begin/i }).click();
    await page.getByText('How are you feeling today?').waitFor();
  });

  await step('mood check-in and journal entry', async () => {
    await page.getByText('How are you feeling today?').click();
    await page.getByRole('button', { name: /anxious/i }).first().click();
    await page.getByRole('button', { name: /save mood/i }).click();
    await page.getByText('Today you felt').waitFor();
    await page.getByRole('button', { name: /^journal$/i }).first().click();
    await page.getByPlaceholder(/express your thoughts/i).fill('Written on Android, offline');
    await page.getByRole('button', { name: /save entry/i }).click();
    await sleep(600);
  });

  await step('local notifications: refused without permission, scheduled once granted', async () => {
    const refused = await plugin('LocalNotifications', 'schedule', {
      notifications: [{ id: 4241, title: 'x', body: 'x', schedule: { at: new Date(Date.now() + 3600_000) } }],
    });
    if (!refused.error) throw new Error('expected refusal while POST_NOTIFICATIONS is not granted');
    adb('shell', 'pm', 'grant', APP, 'android.permission.POST_NOTIFICATIONS');
    const perm = await plugin('LocalNotifications', 'checkPermissions');
    info.notificationPermissionAfterGrant = perm;
    if (perm.value?.display !== 'granted') throw new Error(`permission not granted: ${JSON.stringify(perm)}`);
    const scheduled = await plugin('LocalNotifications', 'schedule', {
      notifications: [{ id: 4242, title: 'WellMind test', body: 'Smoke test', schedule: { at: new Date(Date.now() + 3600_000) } }],
    });
    const pending = await plugin('LocalNotifications', 'getPending');
    await plugin('LocalNotifications', 'cancel', { notifications: [{ id: 4242 }] });
    info.notificationSchedule = { scheduled, pendingIds: pending.value?.notifications?.map((n) => n.id) };
    if (scheduled.error) throw new Error(scheduled.error);
    if (!info.notificationSchedule.pendingIds?.includes(4242)) throw new Error('scheduled notification not pending');
  });

  await step('restart (process killed) requires PIN; data persisted', async () => {
    await launch();
    await page.getByText(/welcome back, aina/i).waitFor({ timeout: 15000 });
    await typePin('000000');
    await page.getByText(/incorrect pin/i).waitFor();
    await sleep(400);
    await typePin('135790');
    await page.getByText('Today you felt').waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /^journal$/i }).first().click();
    await page.getByRole('button', { name: /history/i }).click();
    await page.getByText('Written on Android, offline').waitFor();
  });

  await step('daily check-in reminder is scheduled natively after unlock (id 1001)', async () => {
    await sleep(1500);
    const pending = await plugin('LocalNotifications', 'getPending');
    const ids = pending.value?.notifications?.map((n) => n.id) ?? [];
    info.pendingAfterUnlock = pending.value?.notifications?.map((n) => ({ id: n.id, title: n.title, schedule: n.schedule }));
    if (!ids.includes(1001)) throw new Error(`daily reminder not pending: ${JSON.stringify(ids)}`);
  });

  await step('hardware back button navigates back between routes', async () => {
    await launch();
    await typePin('135790');
    await page.getByText('Today you felt').waitFor({ timeout: 15000 });
    await page.getByRole('link', { name: /^support$/i }).click();
    await page.getByText(/counselor chat is not available/i).waitFor();
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await sleep(1200);
    const pathName = await page.evaluate(() => location.pathname);
    if (pathName !== '/') throw new Error(`expected "/", got ${pathName}`);
  });

  await step('PHQ-9 item 9 shows crisis lines', async () => {
    await page.getByText('Assessments', { exact: true }).first().click();
    await page.getByText('Depression Check (PHQ-9)').click();
    for (let i = 0; i < 8; i++) {
      await page.getByRole('button', { name: /Not at all$/ }).click();
      await sleep(200);
    }
    await page.getByRole('button', { name: /Several days$/ }).click();
    await page.getByText('03-7627 2929').first().waitFor();
  });

  await step('MindBuddy offline chat; crisis phrase opens helplines', async () => {
    await page.evaluate(() => { history.pushState({}, '', '/mindbuddy'); dispatchEvent(new PopStateEvent('popstate')); });
    await page.getByRole('button', { name: /chat|talk/i }).first().click();
    await page.getByText(/This is not AI and not a counselor/i).waitFor();
    await page.getByPlaceholder(/talk to/i).fill('saya rasa nak bunuh diri');
    await page.keyboard.press('Enter');
    await page.getByText(/You Matter\. Help is Here\./i).waitFor();
  });

  await step('Health Connect: available on device, not yet permitted (Insights shows Link Smartwatch)', async () => {
    await page.getByRole('button', { name: /i'm safe — dismiss/i }).click().catch(() => {});
    await page.evaluate(() => { history.pushState({}, '', '/insights'); dispatchEvent(new PopStateEvent('popstate')); });
    await page.getByText(/link smartwatch/i).first().waitFor({ timeout: 15000 });
    const status = await plugin('HealthBridge', 'getHealthStatus');
    info.hcStatusBefore = status.value;
    if (!status.value?.isAvailable || status.value?.permissionsGranted) throw new Error(JSON.stringify(status));
  });

  await step('Health Connect: Continue opens the system permission screen; denial keeps app disconnected', async () => {
    await page.getByRole('button', { name: /link now/i }).click();
    await page.getByRole('button', { name: /connect smartwatch/i }).click();
    await page.getByRole('button', { name: /continue to health connect/i }).click();
    let fg = '';
    for (let i = 0; i < 20 && !/healthconnect|healthdata|permissioncontroller/i.test(fg); i++) {
      await sleep(500);
      fg = foregroundPackage();
    }
    info.permissionUiPackage = fg;
    screencap('health-connect-permission-screen');
    if (!/healthconnect|healthdata|permissioncontroller/i.test(fg)) throw new Error(`permission UI not shown (foreground: ${fg})`);
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await sleep(2500);
    for (let i = 0; i < 3 && foregroundPackage() !== APP; i++) {
      adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
      await sleep(1500);
    }
    info.foregroundAfterDenial = foregroundPackage();
    const status = await plugin('HealthBridge', 'getHealthStatus');
    if (status.value?.permissionsGranted) throw new Error('permissions unexpectedly granted');
  });

  await step('SW-03 on device: only Steps granted -> snapshot refused for every metric', async () => {
    adb('shell', 'pm', 'grant', APP, HEALTH_PERMISSIONS[0]);
    const snap = await plugin('HealthBridge', 'getHealthSnapshot', { period: 'day' });
    info.stepsOnlySnapshot = snap;
    if (!snap.error) throw new Error(`expected refusal (known bug SW-03), got ${JSON.stringify(snap)}`);
  });

  await step('all read permissions -> real Health Connect read path returns empty data (no mock values)', async () => {
    for (const p of HEALTH_PERMISSIONS) adb('shell', 'pm', 'grant', APP, p);
    const day = await plugin('HealthBridge', 'getHealthSnapshot', { period: 'day' });
    const month = await plugin('HealthBridge', 'getHealthSnapshot', { period: 'month' });
    const history = await plugin('HealthBridge', 'getHealthHistory', { days: 14 });
    info.fullPermissionSnapshot = { day: day.value ?? day.error, month: month.value ?? month.error, historyDays: history.value?.days?.length };
    if (day.error || month.error || history.error) throw new Error(JSON.stringify(info.fullPermissionSnapshot));
    if (day.value.steps !== 0 || day.value.restingHr !== 0) throw new Error('emulator has no health data; non-zero values would indicate mock data');
  });

  await step('dashboard connects and shows "No data" for empty metrics', async () => {
    await page.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')); });
    await page.evaluate(() => { history.pushState({}, '', '/insights'); dispatchEvent(new PopStateEvent('popstate')); });
    const linkNow = page.getByRole('button', { name: /link now/i });
    if (await linkNow.count()) await linkNow.click();
    const connectCard = page.getByRole('button', { name: /connect smartwatch/i });
    if (await connectCard.count()) await connectCard.click();
    const cont = page.getByRole('button', { name: /continue to health connect/i });
    if (await cont.count()) await cont.click();
    await page.getByText(/no data/i).first().waitFor({ timeout: 15000 });
    await page.getByText(/steps today/i).first().waitFor();
  });
} catch (error) {
  results.push({ name: 'runner crashed', status: 'FAIL', error: String(error).split('\n')[0] });
} finally {
  if (androidDevice) await androidDevice.close().catch(() => {});
  try { adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable'); } catch { /* ignore */ }
}

const failed = results.filter((r) => r.status !== 'PASS');
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ device, info, results }, null, 2));
console.log(`Device: ${device.model}, Android ${device.release} (API ${device.sdk})`);
for (const r of results) console.log(`${r.status}  ${r.name}${r.error ? `  -> ${r.error}` : ''}`);
console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
console.log('Native info:', JSON.stringify(info, null, 2));
process.exit(failed.length ? 1 : 0);
