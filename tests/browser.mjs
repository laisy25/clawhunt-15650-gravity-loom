import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { createSimulation } from '../src/simulation.js';
import { getLevel } from '../src/levels.js';
import { SOLUTIONS } from '../src/solutions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chromePath =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = 'http://127.0.0.1:43150';

const server = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'preview',
    '--host',
    '127.0.0.1',
    '--port',
    '43150',
    '--strictPort'
  ],
  {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe']
  }
);

let serverLog = '';
server.stdout.on('data', (chunk) => { serverLog += chunk.toString(); });
server.stderr.on('data', (chunk) => { serverLog += chunk.toString(); });

async function waitForServer() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // keep waiting for the preview server
    }
    await delay(250);
  }
  throw new Error(`preview server did not start:\n${serverLog}`);
}

const checks = [];
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    checks.push({ name, status: 'PASS' });
    console.log(`PASS  ${name}`);
  } catch (error) {
    checks.push({ name, status: 'FAIL', error: String(error?.stack || error) });
    failures.push({ name, error });
    console.log(`FAIL  ${name}`);
    console.log(String(error?.stack || error).split('\n').slice(0, 6).join('\n'));
  }
}

function pickState(state) {
  return {
    tick: state.tick,
    time: state.time,
    gravity: state.gravity,
    flips: state.flips,
    state: state.state,
    failureReason: state.failureReason,
    crystals: state.crystals,
    plates: state.plates,
    gates: state.gates,
    crates: state.crates,
    movingHazards: state.movingHazards,
    core: state.core
  };
}

function nodeRoute(levelId) {
  const sim = createSimulation(getLevel(levelId));
  return sim.playRoute(SOLUTIONS[levelId].actions, { maxSeconds: 60 });
}

let browser;
const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const httpRequests = [];

try {
  await waitForServer();
  await mkdir(path.join(root, 'test-output'), { recursive: true });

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
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    failedRequests.push(`${request.url()} :: ${request.failure()?.errorText}`);
  });
  page.on('request', (request) => {
    if (request.url().startsWith('http')) httpRequests.push(request.url());
  });

  await page.goto(`${baseUrl}/?test=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => window.__GRAVITY_LOOM__?.ready === true &&
      document.documentElement.dataset.ready === 'true',
    null,
    { timeout: 20000 }
  );

  await check('PlayCanvas boots the production build with WebGL2', async () => {
    const boot = await page.evaluate(() => {
      const canvas = document.querySelector('#stage');
      return {
        engine: window.__GRAVITY_LOOM__.engine,
        physics: window.__GRAVITY_LOOM__.physics,
        renderer: window.__GRAVITY_LOOM__.getState().renderer,
        testMode: window.__GRAVITY_LOOM__.testMode,
        title: document.title,
        canvas: Boolean(canvas),
        gl: Boolean(canvas?.getContext('webgl2')),
        tabs: document.querySelectorAll('.level-tab').length
      };
    });
    assert.equal(boot.engine, '2.25.0');
    assert.equal(boot.physics, 'cannon-es');
    assert.equal(boot.renderer, 'webgl2');
    assert.equal(boot.testMode, true);
    assert.equal(boot.canvas, true);
    assert.equal(boot.gl, true);
    assert.equal(boot.tabs, 2);
    assert.match(boot.title, /GRAVITY LOOM/);
  });

  await check('the two levels and their metadata are exposed to the client', async () => {
    const levels = await page.evaluate(() =>
      window.__GRAVITY_LOOM__.getLevels()
    );
    assert.equal(levels.length, 2);
    assert.deepEqual(levels.map((level) => level.id), ['L1', 'L2']);
    assert.deepEqual(levels.map((level) => level.parFlips), [5, 3]);
    assert.deepEqual(levels.map((level) => level.parTime), [5, 5]);
  });

  await check('real keyboard input changes gravity and does not double-count repeats', async () => {
    await page.evaluate(() => window.__GRAVITY_LOOM__.setLevel('L1'));
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
    let state = await page.evaluate(() => window.__GRAVITY_LOOM__.getState());
    assert.equal(state.gravity, 'right');
    assert.equal(state.flips, 1);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
    state = await page.evaluate(() => window.__GRAVITY_LOOM__.getState());
    assert.equal(state.flips, 1);
    await page.keyboard.press('r');
    await page.waitForTimeout(80);
    state = await page.evaluate(() => window.__GRAVITY_LOOM__.getState());
    assert.equal(state.flips, 0);
    assert.equal(state.tick, 0);
    assert.equal(state.gravity, 'down');
  });

  await check('the fixed-step test API advances exactly 60 ticks per second', async () => {
    await page.evaluate(() => window.__GRAVITY_LOOM__.setLevel('L1'));
    const state = await page.evaluate(() =>
      window.__GRAVITY_LOOM__.advance(1)
    );
    assert.equal(state.tick, 60);
    assert.equal(state.state, 'playing');
  });

  await check('L1 reference route wins in the browser and shows a three-star overlay', async () => {
    const state = await page.evaluate((actions) =>
      window.__GRAVITY_LOOM__.replayRoute('L1', actions), SOLUTIONS.L1.actions);
    assert.equal(state.state, 'won');
    assert.equal(state.crystals.collected, 3);
    assert.equal(state.flips, 5);
    assert.ok(state.time <= 5);
    const overlay = await page.evaluate(() => ({
      visible: document.querySelector('#status').dataset.visible,
      title: document.querySelector('#statusTitle').textContent,
      stars: document.querySelector('#statusStars').textContent
    }));
    assert.equal(overlay.visible, 'true');
    assert.equal(overlay.title, '收纬完成');
    assert.equal(overlay.stars, '★★★');
    await page.screenshot({ path: path.join(root, 'test-output', 'slice-02-level1-win.png') });
  });

  await check('L2 reference route wins and latches the plate/gate in the browser', async () => {
    const state = await page.evaluate((actions) =>
      window.__GRAVITY_LOOM__.replayRoute('L2', actions), SOLUTIONS.L2.actions);
    assert.equal(state.state, 'won');
    assert.equal(state.crystals.collected, 3);
    assert.deepEqual(state.plates, [true]);
    assert.deepEqual(state.gates, [true]);
    const overlay = await page.evaluate(() => ({
      visible: document.querySelector('#status').dataset.visible,
      title: document.querySelector('#statusTitle').textContent,
      stars: document.querySelector('#statusStars').textContent
    }));
    assert.equal(overlay.visible, 'true');
    assert.equal(overlay.title, '收纬完成');
    assert.equal(overlay.stars, '★★★');
    await page.screenshot({ path: path.join(root, 'test-output', 'slice-03-level2-win.png') });
  });

  await check('the browser and Node simulations produce the same route states', async () => {
    for (const levelId of ['L1', 'L2']) {
      const node = pickState(nodeRoute(levelId));
      const browserState = await page.evaluate(
        ({ id, actions }) => window.__GRAVITY_LOOM__.replayRoute(id, actions),
        { id: levelId, actions: SOLUTIONS[levelId].actions }
      );
      const browserPicked = pickState(browserState);
      assert.deepEqual(browserPicked, node, `${levelId} Node/browser mismatch`);
    }
  });

  await check('best results are persisted and reflected in the level tabs', async () => {
    const stored = await page.evaluate(() => JSON.parse(
      localStorage.getItem('gravity-loom-best-v1') || '{}'
    ));
    assert.equal(stored.L1?.stars, 3);
    assert.equal(stored.L2?.stars, 3);
    const tabs = await page.evaluate(() => Array.from(
      document.querySelectorAll('.level-tab')
    ).map((tab) => tab.querySelector('i').textContent));
    assert.deepEqual(tabs, ['★★★', '★★★']);
  });

  await check('real-time pause freezes the simulation clock and resumes cleanly', async () => {
    const livePage = await context.newPage();
    livePage.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    livePage.on('pageerror', (error) => pageErrors.push(error.message));
    livePage.on('request', (request) => {
      if (request.url().startsWith('http')) httpRequests.push(request.url());
    });
    await livePage.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await livePage.waitForFunction(
      () => window.__GRAVITY_LOOM__?.ready === true,
      null,
      { timeout: 20000 }
    );
    await livePage.waitForTimeout(450);
    const beforePause = await livePage.evaluate(() => window.__GRAVITY_LOOM__.getState());
    assert.ok(beforePause.tick > 0, 'the real-time loop should be advancing');
    await livePage.keyboard.press('p');
    await livePage.waitForTimeout(150);
    const pausedState = await livePage.evaluate(() => window.__GRAVITY_LOOM__.getState());
    assert.equal(pausedState.paused, true);
    const tickAtPause = pausedState.tick;
    await livePage.waitForTimeout(750);
    const stillPaused = await livePage.evaluate(() => window.__GRAVITY_LOOM__.getState());
    assert.equal(stillPaused.tick, tickAtPause);
    const overlay = await livePage.evaluate(() => ({
      visible: document.querySelector('#status').dataset.visible,
      title: document.querySelector('#statusTitle').textContent
    }));
    assert.equal(overlay.visible, 'true');
    assert.equal(overlay.title, '已暂停');
    await livePage.keyboard.press('p');
    await livePage.waitForTimeout(600);
    const resumed = await livePage.evaluate(() => window.__GRAVITY_LOOM__.getState());
    assert.ok(resumed.tick > tickAtPause, 'the loop should resume after the second P');
    assert.equal(resumed.paused, false);
    await livePage.close();
  });

  await check('the 1280, 1024 and 390 px viewports do not overflow horizontally', async () => {
    await page.evaluate(() => {
      window.__GRAVITY_LOOM__.setLevel('L1');
      window.__GRAVITY_LOOM__.setPaused(false);
    });
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 }
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(180);
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        canvasWidth: document.querySelector('#stage').getBoundingClientRect().width,
        canvasHeight: document.querySelector('#stage').getBoundingClientRect().height
      }));
      assert.ok(
        layout.scrollWidth <= layout.innerWidth + 1,
        `overflow at ${viewport.width}px: ${JSON.stringify(layout)}`
      );
      assert.ok(layout.canvasWidth > 100);
      assert.ok(layout.canvasHeight > 100);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(150);
  });

  await check('the initial and mobile views render and can be captured', async () => {
    await page.evaluate(() => {
      window.__GRAVITY_LOOM__.setLevel('L1');
      window.__GRAVITY_LOOM__.setPaused(false);
    });
    await page.waitForFunction(
      () => document.querySelector('#status').dataset.visible === 'false',
      null,
      { timeout: 3000 }
    );
    await page.waitForTimeout(260);
    const cleanView = await page.evaluate(() => ({
      level: document.querySelector('#statLevel').textContent,
      par: document.querySelector('#statPar').textContent,
      crystals: document.querySelector('#statCrystals').textContent,
      statusVisible: document.querySelector('#status').dataset.visible
    }));
    assert.equal(cleanView.level, 'L1');
    assert.equal(cleanView.par, '5F / 5s');
    assert.equal(cleanView.crystals, '0/3');
    assert.equal(cleanView.statusVisible, 'false');
    await page.screenshot({ path: path.join(root, 'test-output', 'slice-01-level1.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(root, 'test-output', 'slice-04-mobile-390.png') });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(150);
  });

  await check('the page made no cross-origin HTTP requests', async () => {
    const origins = [...new Set(httpRequests.map((url) => new URL(url).origin))];
    assert.deepEqual(origins, [baseUrl]);
  });

  await check('the browser reported no console errors or page errors', async () => {
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(failedRequests, []);
  });

  const environment = await page.evaluate(() => ({
    userAgent: navigator.userAgent,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    engine: window.__GRAVITY_LOOM__.engine,
    physics: window.__GRAVITY_LOOM__.physics,
    renderer: window.__GRAVITY_LOOM__.getState().renderer,
    node: window.__GRAVITY_LOOM__.getState().testMode ? 'test mode' : 'live'
  }));

  const report = {
    status: failures.length === 0 ? 'PASS' : 'FAIL',
    environment,
    checks,
    nodeBrowserDeterminism: {
      L1: pickState(nodeRoute('L1')),
      L2: pickState(nodeRoute('L2'))
    },
    consoleErrors,
    pageErrors,
    failedRequests,
    httpOrigins: [...new Set(httpRequests.map((url) => new URL(url).origin))]
  };
  await writeFile(
    path.join(root, 'test-output', 'browser-results.json'),
    `${JSON.stringify(report, null, 2)}\n`
  );

  console.log(`\n${checks.length - failures.length}/${checks.length} browser checks passed`);
} finally {
  await browser?.close();
  server.kill();
  await delay(200);
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\n${failure.name}\n${failure.error?.stack || failure.error}`);
  }
  process.exit(1);
}
process.exit(0);
