// Shared helpers for the real-browser E2E suites.
// Drives an already-installed Chrome or Edge via playwright-core (no browser download).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

/** Launches system Chrome, falling back to Edge, or WELLMIND_E2E_BROWSER (path to a Chromium binary). */
export const launchBrowser = async () => {
  const headless = process.env.WELLMIND_E2E_HEADED !== '1';
  if (process.env.WELLMIND_E2E_BROWSER) {
    return chromium.launch({ executablePath: process.env.WELLMIND_E2E_BROWSER, headless });
  }
  const errors = [];
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ channel, headless });
    } catch (error) {
      errors.push(`${channel}: ${String(error).split('\n')[0]}`);
    }
  }
  throw new Error(
    `No Chrome or Edge found. Install one or set WELLMIND_E2E_BROWSER to a Chromium executable.\n${errors.join('\n')}`,
  );
};

/** Creates an isolated browser context (fresh localStorage) with request/error tracking and step bookkeeping. */
export const createSession = async (browser, { base, outDir, suite }) => {
  fs.mkdirSync(outDir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);

  const results = [];
  const requests = [];
  const pageErrors = [];
  let shot = 0;

  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  const slug = (s) => s.replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-|-$/g, '');
  const snap = async (name) => {
    shot += 1;
    await page.screenshot({ path: path.join(outDir, `${suite}-${String(shot).padStart(2, '0')}-${slug(name)}.png`) });
  };

  const step = async (name, fn) => {
    const errorsBefore = pageErrors.length;
    try {
      await fn();
      const newErrors = pageErrors.slice(errorsBefore);
      if (newErrors.length) throw new Error(`runtime error: ${newErrors.join(' | ')}`);
      results.push({ suite, name, status: 'PASS' });
      await snap(name).catch(() => {});
    } catch (error) {
      results.push({ suite, name, status: 'FAIL', error: String(error).split('\n')[0] });
      await snap(`FAIL-${name}`).catch(() => {});
    }
  };

  /** Client-side navigation (works while the network is disabled). */
  const go = async (route) => {
    await page.evaluate((r) => {
      window.history.pushState({}, '', r);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, route);
    await page.waitForTimeout(400);
  };

  const typePin = async (pin) => {
    const input = page.locator('input[autocomplete="one-time-code"], input[data-input-otp]').first();
    await input.click({ force: true });
    await page.keyboard.type(pin, { delay: 30 });
  };

  /** Profile creation + optional PIN skip + onboarding, ending on Home. */
  const onboard = async (name, { pin } = {}) => {
    await page.getByLabel(/create your profile|new profile/i).fill(name);
    await page.getByRole('button', { name: /start your journey/i }).click();
    if (pin) {
      await page.getByText(/create your pin/i).waitFor({ timeout: 10000 });
      await typePin(pin);
      await page.getByText(/confirm your pin/i).waitFor();
      await page.waitForTimeout(400);
      await typePin(pin);
    } else {
      await page.getByRole('button', { name: /skip for now/i }).click();
    }
    await page.getByText('Welcome to WellMind').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: /get started/i }).click();
    await page.getByRole('button', { name: /let's begin/i }).click();
    await page.getByText(/How are you feeling today\?|Today you felt/).first().waitFor({ timeout: 10000 });
  };

  const external = () =>
    requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));

  return { context, page, step, go, typePin, onboard, results, external, pageErrors, close: () => context.close() };
};
