// Real-browser E2E runner: serves dist/ with `vite preview`, runs each suite in a fresh browser
// context with the network disabled, and fails on any failed step, runtime error or external request.
//
//   npm run e2e                      # builds first, then runs all suites
//   node e2e/run.mjs core            # run one suite against an existing dist/
//   WELLMIND_E2E_HEADED=1 npm run e2e
//
// Screenshots and report.json are written to e2e/output/ (gitignored).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { launchBrowser, createSession } from './harness.mjs';
import * as core from './core.spec.mjs';
import * as features from './features.spec.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'e2e', 'output');
const suites = [core, features].filter((s) => process.argv.length <= 2 || process.argv.slice(2).includes(s.name));

if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('dist/ not found. Run `npm run build` first (npm run e2e does this automatically).');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const server = await preview({ root, preview: { port: 4173, strictPort: false, host: 'localhost' }, logLevel: 'error' });
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const browser = await launchBrowser();

const results = [];
const external = [];
try {
  for (const suite of suites) {
    const session = await createSession(browser, { base, outDir, suite: suite.name });
    try {
      await suite.run(session, base);
    } catch (error) {
      session.results.push({ suite: suite.name, name: 'suite crashed', status: 'FAIL', error: String(error).split('\n')[0] });
    }
    results.push(...session.results);
    external.push(...session.external());
    await session.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

const failed = results.filter((r) => r.status !== 'PASS');
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ base, results, external }, null, 2));
for (const r of results) console.log(`${r.status}  [${r.suite}] ${r.name}${r.error ? `  -> ${r.error}` : ''}`);
console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
console.log(`external (non-localhost) requests: ${external.length ? external.join(', ') : 'none'}`);
process.exit(failed.length || external.length ? 1 : 0);
