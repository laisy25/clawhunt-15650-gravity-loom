import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { SOLUTIONS } from '../src/solutions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = path.join(root, 'evidence');
const baseUrl = 'http://127.0.0.1:43152';
const chromePath =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js',
  'preview',
  '--host',
  '127.0.0.1',
  '--port',
  '43152',
  '--strictPort'
], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });

let serverLog = '';
server.stdout.on('data', (chunk) => { serverLog += chunk.toString(); });
server.stderr.on('data', (chunk) => { serverLog += chunk.toString(); });

async function waitForServer() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // keep waiting
    }
    await delay(250);
  }
  throw new Error(`preview server did not start:\n${serverLog}`);
}

let browser;
try {
  await waitForServer();
  await mkdir(evidence, { recursive: true });
  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader']
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(`${baseUrl}/?test=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => window.__GRAVITY_LOOM__?.ready === true,
    null,
    { timeout: 20000 }
  );

  const shot = async (name) => {
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(evidence, name) });
  };

  await shot('01-level1.png');

  await page.evaluate(() => window.__GRAVITY_LOOM__.setLevel('L2'));
  await shot('02-level2-start.png');

  await page.evaluate((actions) =>
    window.__GRAVITY_LOOM__.replayRoute('L1', actions), SOLUTIONS.L1.actions);
  await shot('03-level1-win.png');

  await page.evaluate((actions) =>
    window.__GRAVITY_LOOM__.replayRoute('L2', actions), SOLUTIONS.L2.actions);
  await shot('04-level2-win.png');

  await page.evaluate(() => window.__GRAVITY_LOOM__.setLevel('L1'));
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('05-mobile-390.png');

  const environment = await page.evaluate(() => ({
    userAgent: navigator.userAgent,
    engine: window.__GRAVITY_LOOM__.engine,
    physics: window.__GRAVITY_LOOM__.physics,
    renderer: window.__GRAVITY_LOOM__.getState().renderer,
    levels: window.__GRAVITY_LOOM__.getLevels(),
    errors: []
  }));
  environment.errors = errors;

  await writeFile(
    path.join(evidence, 'capture.json'),
    `${JSON.stringify({ status: errors.length === 0 ? 'PASS' : 'FAIL', environment }, null, 2)}\n`
  );
  console.log(JSON.stringify({ status: errors.length === 0 ? 'PASS' : 'FAIL', environment }, null, 2));
} finally {
  await browser?.close();
  server.kill();
  await delay(200);
}
