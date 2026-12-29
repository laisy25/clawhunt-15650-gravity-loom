import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { SOLUTIONS } from '../src/solutions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = 'https://laisy25.github.io/clawhunt-15650-gravity-loom/?test=1';
const chromePath =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
await page.waitForFunction(
  () => window.__GRAVITY_LOOM__?.ready === true,
  null,
  { timeout: 20000 }
);
const state = await page.evaluate((actions) =>
  window.__GRAVITY_LOOM__.replayRoute('L1', actions), SOLUTIONS.L1.actions);
const meta = await page.evaluate(() => ({
  engine: window.__GRAVITY_LOOM__.engine,
  physics: window.__GRAVITY_LOOM__.physics,
  renderer: window.__GRAVITY_LOOM__.getState().renderer,
  title: document.title
}));
await page.screenshot({ path: path.join(root, 'test-output', 'live-pages.png') });
await browser.close();
const report = {
  status: errors.length === 0 && state.state === 'won' ? 'PASS' : 'FAIL',
  url,
  meta,
  route: { state: state.state, crystals: state.crystals.collected, flips: state.flips, time: state.time },
  errors
};
await mkdir(path.join(root, 'evidence'), { recursive: true });
await writeFile(path.join(root, 'evidence', 'live-pages-check.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
process.exit(report.status === 'PASS' ? 0 : 1);
