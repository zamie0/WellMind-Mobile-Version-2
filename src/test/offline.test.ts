import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Static guard for the offline edition: application source must not contain network clients,
 * remote endpoints or API-key environment variables.
 */
const SRC = join(__dirname, '..');

const listFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === 'test' ? [] : listFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });

/** Removes comments so explanatory notes about removed services do not count as usage. */
const stripComments = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const files = listFiles(SRC).map((path) => ({
  path: relative(SRC, path),
  text: stripComments(readFileSync(path, 'utf8')),
}));

describe('offline guarantees', () => {
  it('found the application sources', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it.each([
    ['fetch()', /\bfetch\s*\(/],
    ['XMLHttpRequest', /XMLHttpRequest/],
    ['WebSocket', /new\s+WebSocket/],
    ['socket.io', /socket\.io/],
    ['EventSource', /new\s+EventSource/],
    ['sendBeacon', /sendBeacon/],
    ['VITE_ env secrets', /import\.meta\.env\.VITE_/],
  ])('contains no %s usage', (_label, pattern) => {
    const offenders = files.filter((f) => pattern.test(f.text)).map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it('contains no remote http(s) URLs', () => {
    const allowed = [/^https?:\/\/localhost/, /^https?:\/\/www\.w3\.org\//];
    const offenders = files.flatMap((f) =>
      (f.text.match(/https?:\/\/[^\s'"`)<>]+/g) ?? [])
        .filter((url) => !allowed.some((re) => re.test(url)))
        .map((url) => `${f.path}: ${url}`),
    );
    expect(offenders).toEqual([]);
  });

  it('does not reference removed backend services', () => {
    const pattern = /onrender\.com|mongodb|azure|openai|firebase|fcm\.googleapis/i;
    const offenders = files.filter((f) => pattern.test(f.text)).map((f) => f.path);
    expect(offenders).toEqual([]);
  });
});
