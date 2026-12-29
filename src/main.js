import * as pc from 'playcanvas';
import { LEVELS } from './levels.js';
import { createSimulation, FIXED_STEP, DIRECTIONS } from './simulation.js';
import { recordFor, betterBest } from './scoring.js';
import {
  setMuted,
  isMuted,
  playFlip,
  playCollect,
  playWin,
  playFail,
  playClick
} from './audio.js';

const canvas = document.querySelector('#stage');
const params = new URLSearchParams(location.search);
const testMode = params.has('test');
const BEST_KEY = 'gravity-loom-best-v1';

const ui = {
  tabs: document.querySelector('#levelTabs'),
  hint: document.querySelector('#hint'),
  statLevel: document.querySelector('#statLevel'),
  statCrystals: document.querySelector('#statCrystals'),
  statFlips: document.querySelector('#statFlips'),
  statTime: document.querySelector('#statTime'),
  statPar: document.querySelector('#statPar'),
  padCore: document.querySelector('#padCore'),
  status: document.querySelector('#status'),
  statusEyebrow: document.querySelector('#statusEyebrow'),
  statusTitle: document.querySelector('#statusTitle'),
  statusStars: document.querySelector('#statusStars'),
  statusBody: document.querySelector('#statusBody'),
  statusRestart: document.querySelector('#statusRestart'),
  statusNext: document.querySelector('#statusNext'),
  toast: document.querySelector('#toast'),
  btnReset: document.querySelector('#btnReset'),
  btnPause: document.querySelector('#btnPause'),
  btnMute: document.querySelector('#btnMute')
};

// ---------------------------------------------------------------------------
// PlayCanvas application, camera, lights and shared materials
// ---------------------------------------------------------------------------

const app = new pc.Application(canvas, {
  mouse: new pc.Mouse(canvas),
  touch: new pc.TouchDevice(canvas),
  keyboard: new pc.Keyboard(window)
});
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
app.resizeCanvas();

const camera = new pc.Entity('camera');
camera.addComponent('camera', {
  clearColor: new pc.Color(0.012, 0.024, 0.045),
  projection: pc.PROJECTION_ORTHOGRAPHIC,
  orthoHeight: 5.5,
  nearClip: 0.1,
  farClip: 60
});
camera.setPosition(0, 0, 20);
app.root.addChild(camera);

app.scene.ambientLight = new pc.Color(0.28, 0.35, 0.45);

const keyLight = new pc.Entity('key-light');
keyLight.addComponent('light', {
  type: 'directional',
  color: new pc.Color(1.0, 0.86, 0.7),
  intensity: 1.3
});
keyLight.setEulerAngles(34, 28, 0);
app.root.addChild(keyLight);

const fillLight = new pc.Entity('fill-light');
fillLight.addComponent('light', {
  type: 'directional',
  color: new pc.Color(0.38, 0.58, 0.95),
  intensity: 0.72
});
fillLight.setEulerAngles(-24, -42, 0);
app.root.addChild(fillLight);

const rimLight = new pc.Entity('rim-light');
rimLight.addComponent('light', {
  type: 'directional',
  color: new pc.Color(0.82, 0.56, 0.35),
  intensity: 0.45
});
rimLight.setEulerAngles(-10, 160, 0);
app.root.addChild(rimLight);

function makeMaterial(diffuse, emissive, options = {}) {
  const material = new pc.StandardMaterial();
  material.diffuse = new pc.Color(...diffuse);
  material.emissive = new pc.Color(...emissive);
  material.emissiveIntensity = options.emissiveIntensity ?? 1;
  material.useMetalness = true;
  material.metalness = options.metalness ?? 0.25;
  material.gloss = options.gloss ?? 0.5;
  material.update();
  return material;
}

const mats = {
  backdrop: makeMaterial([0.012, 0.024, 0.044], [0.004, 0.008, 0.015], { metalness: 0, gloss: 0.1 }),
  grid: makeMaterial([0.035, 0.07, 0.105], [0.008, 0.018, 0.028], { metalness: 0, gloss: 0.1 }),
  thread: makeMaterial([0.045, 0.09, 0.13], [0.01, 0.02, 0.03], { metalness: 0, gloss: 0.1 }),
  wall: makeMaterial([0.075, 0.115, 0.17], [0.014, 0.024, 0.036], { metalness: 0.35, gloss: 0.35 }),
  wallEdge: makeMaterial([0.22, 0.38, 0.48], [0.06, 0.13, 0.17], { metalness: 0.4, gloss: 0.55 }),
  platform: makeMaterial([0.12, 0.18, 0.25], [0.018, 0.034, 0.048], { metalness: 0.4, gloss: 0.4 }),
  platformTop: makeMaterial([0.28, 0.4, 0.49], [0.055, 0.095, 0.12], { metalness: 0.55, gloss: 0.65 }),
  crate: makeMaterial([0.3, 0.19, 0.1], [0.035, 0.02, 0.008], { metalness: 0.55, gloss: 0.45 }),
  cratePanel: makeMaterial([0.62, 0.4, 0.2], [0.12, 0.06, 0.015], { metalness: 0.45, gloss: 0.5 }),
  core: makeMaterial([1.0, 0.62, 0.22], [1.0, 0.4, 0.1], { emissiveIntensity: 2.4, metalness: 0.5, gloss: 0.8 }),
  coreRing: makeMaterial([0.6, 0.36, 0.15], [0.45, 0.2, 0.05], { emissiveIntensity: 1.4, metalness: 0.65, gloss: 0.6 }),
  crystal: makeMaterial([0.28, 0.85, 0.92], [0.18, 0.82, 0.95], { emissiveIntensity: 2.6, metalness: 0.4, gloss: 0.8 }),
  crystalBeam: makeMaterial([0.16, 0.55, 0.62], [0.1, 0.5, 0.62], { emissiveIntensity: 1.8, metalness: 0.2, gloss: 0.3 }),
  plateIdle: makeMaterial([0.45, 0.3, 0.12], [0.16, 0.07, 0.018], { metalness: 0.55, gloss: 0.5 }),
  plateLatched: makeMaterial([0.2, 0.62, 0.52], [0.08, 0.55, 0.45], { emissiveIntensity: 1.8, metalness: 0.45, gloss: 0.6 }),
  plateTop: makeMaterial([0.82, 0.52, 0.2], [0.32, 0.14, 0.035], { emissiveIntensity: 1.4, metalness: 0.55, gloss: 0.7 }),
  gate: makeMaterial([0.36, 0.22, 0.14], [0.07, 0.028, 0.014], { metalness: 0.6, gloss: 0.4 }),
  gateEdge: makeMaterial([0.72, 0.4, 0.2], [0.32, 0.14, 0.04], { emissiveIntensity: 1.2, metalness: 0.55, gloss: 0.55 }),
  hazard: makeMaterial([0.65, 0.1, 0.08], [0.72, 0.06, 0.035], { emissiveIntensity: 2.6, metalness: 0.35, gloss: 0.5 }),
  hazardDim: makeMaterial([0.3, 0.05, 0.045], [0.22, 0.02, 0.018], { emissiveIntensity: 1.2, metalness: 0.35, gloss: 0.4 }),
  exit: makeMaterial([0.08, 0.25, 0.3], [0.02, 0.18, 0.22], { emissiveIntensity: 1.2, metalness: 0.5, gloss: 0.5 }),
  exitGlow: makeMaterial([0.2, 0.8, 0.85], [0.16, 0.75, 0.82], { emissiveIntensity: 3.0, metalness: 0.3, gloss: 0.8 })
};

function addBox(parent, x, y, z, w, h, d, material, options = {}) {
  const entity = new pc.Entity(options.name || 'box');
  entity.addComponent('render', {
    type: 'box',
    material,
    castShadows: false,
    receiveShadows: false
  });
  entity.setLocalScale(w, h, d);
  entity.setLocalPosition(x, y, z);
  if (options.rotZ) entity.setLocalEulerAngles(0, 0, options.rotZ * 180 / Math.PI);
  parent.addChild(entity);
  return entity;
}

function addSphere(parent, x, y, z, diameter, material) {
  const entity = new pc.Entity('sphere');
  entity.addComponent('render', {
    type: 'sphere',
    material,
    castShadows: false,
    receiveShadows: false
  });
  entity.setLocalScale(diameter, diameter, diameter);
  entity.setLocalPosition(x, y, z);
  parent.addChild(entity);
  return entity;
}

function addCylinder(parent, x, y, z, diameter, height, material) {
  const entity = new pc.Entity('cylinder');
  entity.addComponent('render', {
    type: 'cylinder',
    material,
    castShadows: false,
    receiveShadows: false
  });
  entity.setLocalScale(diameter, height, diameter);
  entity.setLocalPosition(x, y, z);
  parent.addChild(entity);
  return entity;
}

function addTorus(parent, x, y, z, diameter, material) {
  const entity = new pc.Entity('torus');
  entity.addComponent('render', {
    type: 'torus',
    material,
    castShadows: false,
    receiveShadows: false
  });
  entity.setLocalScale(diameter, diameter, diameter);
  entity.setLocalPosition(x, y, z);
  parent.addChild(entity);
  return entity;
}

function fitCamera() {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const aspect = width / height;
  const halfHeight = Math.max(5.0, 8.8 / aspect);
  camera.camera.orthoHeight = halfHeight;
}

window.addEventListener('resize', () => {
  app.resizeCanvas();
  fitCamera();
});
fitCamera();

// ---------------------------------------------------------------------------
// Backdrop
// ---------------------------------------------------------------------------

const backgroundRoot = new pc.Entity('background');
app.root.addChild(backgroundRoot);

addBox(backgroundRoot, 0, 0, -3.0, 19.5, 11.5, 0.2, mats.backdrop);
for (let x = -9; x <= 9; x += 1) {
  addBox(backgroundRoot, x, 0, -2.82, 0.018, 11.0, 0.02, mats.grid);
}
for (let y = -5; y <= 5; y += 1) {
  addBox(backgroundRoot, 0, y, -2.82, 18.8, 0.018, 0.02, mats.grid);
}
for (let x = -8; x <= 8; x += 2) {
  addBox(backgroundRoot, x, 0, -2.65, 0.035, 9.4, 0.035, mats.thread);
}
addBox(backgroundRoot, 0, 5.0, -2.4, 19.0, 0.14, 0.2, mats.wall);
addBox(backgroundRoot, 0, -5.0, -2.4, 19.0, 0.14, 0.2, mats.wall);
addBox(backgroundRoot, -9.2, 0, -2.4, 0.14, 10.0, 0.2, mats.wall);
addBox(backgroundRoot, 9.2, 0, -2.4, 0.14, 10.0, 0.2, mats.wall);

// ---------------------------------------------------------------------------
// Level visuals
// ---------------------------------------------------------------------------

let levelRoot = null;
let entities = null;

function buildLevelVisuals(level) {
  if (levelRoot) levelRoot.destroy();
  levelRoot = new pc.Entity('level');
  app.root.addChild(levelRoot);
  entities = {
    crates: [],
    crystals: [],
    plates: [],
    gates: [],
    hazards: [],
    movingHazards: [],
    exit: null
  };

  const halfWidth = 8;
  const halfHeight = 4.5;
  const wall = 0.5;

  // Arena envelope, matching the four static Cannon boxes.
  addBox(levelRoot, halfWidth + wall / 2, 0, 0, wall, 10.0, 0.55, mats.wall);
  addBox(levelRoot, -(halfWidth + wall / 2), 0, 0, wall, 10.0, 0.55, mats.wall);
  addBox(levelRoot, 0, halfHeight + wall / 2, 0, 17.0, wall, 0.55, mats.wall);
  addBox(levelRoot, 0, -(halfHeight + wall / 2), 0, 17.0, wall, 0.55, mats.wall);

  // Thin emissive edge lines keep the playfield legible against the backdrop.
  addBox(levelRoot, 7.97, 0, 0.32, 0.025, 8.9, 0.03, mats.wallEdge);
  addBox(levelRoot, -7.97, 0, 0.32, 0.025, 8.9, 0.03, mats.wallEdge);
  addBox(levelRoot, 0, 4.47, 0.32, 15.9, 0.025, 0.03, mats.wallEdge);
  addBox(levelRoot, 0, -4.47, 0.32, 15.9, 0.025, 0.03, mats.wallEdge);

  for (const platform of level.platforms || []) {
    const group = new pc.Entity('platform');
    group.setLocalPosition(platform.x, platform.y, 0);
    if (platform.angle) {
      group.setLocalEulerAngles(0, 0, platform.angle * 180 / Math.PI);
    }
    levelRoot.addChild(group);
    addBox(group, 0, 0, 0, platform.w, platform.h, platform.depth || 0.55, mats.platform);
    addBox(group, 0, platform.h / 2 + 0.016, 0.02, Math.max(0.1, platform.w - 0.04), 0.045, 0.6, mats.platformTop);
    addBox(group, 0, -platform.h / 2 - 0.012, 0.02, Math.max(0.1, platform.w - 0.12), 0.025, 0.58, mats.wallEdge);
  }

  for (const crate of level.crates || []) {
    const group = new pc.Entity('crate');
    group.setLocalPosition(crate.x, crate.y, 0.18);
    levelRoot.addChild(group);
    addBox(group, 0, 0, 0, crate.w, crate.h, 0.58, mats.crate);
    addBox(group, 0, 0, 0.315, crate.w * 0.62, crate.h * 0.62, 0.035, mats.cratePanel);
    addBox(group, 0, crate.h * 0.37, 0.33, crate.w * 0.34, 0.045, 0.025, mats.gateEdge);
    addBox(group, 0, -crate.h * 0.37, 0.33, crate.w * 0.34, 0.045, 0.025, mats.gateEdge);
    entities.crates.push({ group });
  }

  if (level.core) {
    const group = new pc.Entity('core');
    group.setLocalPosition(level.core.x, level.core.y, 0.22);
    levelRoot.addChild(group);
    addSphere(group, 0, 0, 0, (level.core.r ?? 0.28) * 2, mats.core);
    const ring = addTorus(group, 0, 0, 0.02, 0.95, mats.coreRing);
    ring.setLocalEulerAngles(0, 0, 0);
    const light = new pc.Entity('core-light');
    light.addComponent('light', {
      type: 'point',
      color: new pc.Color(1.0, 0.58, 0.24),
      intensity: 1.05,
      range: 4.2,
      castShadows: false
    });
    light.setLocalPosition(0, 0, 0.9);
    group.addChild(light);
    entities.core = { group, ring, light };
  }

  for (const [index, crystal] of (level.crystals || []).entries()) {
    const group = new pc.Entity('crystal');
    group.setLocalPosition(crystal.x, crystal.y, 0.38);
    levelRoot.addChild(group);
    const diamond = addBox(group, 0, 0, 0, 0.34, 0.34, 0.34, mats.crystal, { rotZ: 45 });
    addBox(group, 0, 0, -0.16, 0.035, 0.86, 0.035, mats.crystalBeam);
    entities.crystals.push({ group, diamond, baseY: crystal.y, index });
  }

  for (const [index, plate] of (level.plates || []).entries()) {
    const group = new pc.Entity('plate');
    group.setLocalPosition(plate.x, plate.y, 0.16);
    levelRoot.addChild(group);
    const base = addBox(group, 0, 0, 0, plate.w, plate.h, 0.38, mats.plateIdle);
    addBox(group, 0, plate.h / 2 + 0.012, 0.2, Math.max(0.16, plate.w * 0.78), 0.025, 0.04, mats.plateTop);
    addBox(group, 0, -plate.h / 2 - 0.012, 0.2, plate.w * 0.9, 0.02, 0.4, mats.wallEdge);
    entities.plates.push({ group, base, index });
  }

  for (const [index, gate] of (level.gates || []).entries()) {
    const group = new pc.Entity('gate');
    group.setLocalPosition(gate.x, gate.y, 0.18);
    levelRoot.addChild(group);
    const barWidth = 0.2;
    const offsets = gate.w > 0.8 ? [-gate.w * 0.28, 0, gate.w * 0.28] : [-gate.w * 0.23, gate.w * 0.23];
    for (const offset of offsets) {
      addBox(group, offset, 0, 0, barWidth, gate.h, 0.42, mats.gate);
      addBox(group, offset, 0, 0.22, barWidth * 0.55, Math.max(0.1, gate.h - 0.2), 0.035, mats.gateEdge);
    }
    for (const y of [-gate.h / 2 + 0.18, 0, gate.h / 2 - 0.18]) {
      addBox(group, 0, y, 0.16, gate.w * 0.94, 0.13, 0.48, mats.gate);
      addBox(group, 0, y, 0.41, gate.w * 0.94, 0.045, 0.03, mats.gateEdge);
    }
    entities.gates.push({ group, index });
  }

  for (const [index, hazard] of (level.hazards || []).entries()) {
    const group = new pc.Entity('hazard');
    group.setLocalPosition(hazard.x, hazard.y, 0.12);
    levelRoot.addChild(group);
    addBox(group, 0, -hazard.h / 2 + 0.08, 0, hazard.w, 0.16, 0.42, mats.hazardDim);
    const teeth = Math.max(3, Math.round(hazard.w / 0.34));
    for (let tooth = 0; tooth < teeth; tooth += 1) {
      const px = -hazard.w / 2 + (hazard.w / teeth) * (tooth + 0.5);
      addBox(group, px, 0.05, 0.1, hazard.w / teeth * 0.5, hazard.h * 0.82, 0.34, mats.hazard);
      addBox(group, px, 0.05, 0.31, hazard.w / teeth * 0.16, hazard.h * 0.58, 0.03, mats.hazard);
    }
    entities.hazards.push({ group, index });
  }

  for (const [index, hazard] of (level.movingHazards || []).entries()) {
    const group = new pc.Entity('moving-hazard');
    group.setLocalPosition(hazard.x, hazard.y1, 0.12);
    levelRoot.addChild(group);
    addBox(group, 0, -hazard.h / 2 + 0.08, 0, hazard.w, 0.16, 0.42, mats.hazardDim);
    for (let tooth = 0; tooth < 3; tooth += 1) {
      const px = -hazard.w / 2 + (hazard.w / 3) * (tooth + 0.5);
      addBox(group, px, 0.05, 0.1, hazard.w / 3 * 0.55, hazard.h * 0.82, 0.34, mats.hazard);
      addBox(group, px, 0.05, 0.31, hazard.w / 3 * 0.18, hazard.h * 0.6, 0.03, mats.hazard);
    }
    entities.movingHazards.push({ group, index });
  }

  if (level.exit) {
    const group = new pc.Entity('exit');
    group.setLocalPosition(level.exit.x, level.exit.y, -0.12);
    levelRoot.addChild(group);
    const radius = Math.max(0.34, Math.min(level.exit.w, level.exit.h) * 0.46);
    addCylinder(group, 0, 0, 0, radius * 1.35, 0.08, mats.exit);
    addCylinder(group, 0, 0, 0.07, radius * 0.86, 0.09, mats.exitGlow);
    addTorus(group, 0, 0, 0.08, radius * 2.05, mats.exitGlow);
    const beam = addBox(group, 0, 0.55, -0.02, radius * 0.55, 1.15, 0.035, mats.exitGlow);
    beam.enabled = false;
    entities.exit = { group, beam, radius };
  }
}

// ---------------------------------------------------------------------------
// Session state, HUD and status overlay
// ---------------------------------------------------------------------------

let levelIndex = 0;
let sim = null;
let paused = false;
let statusMode = null;
let accumulator = 0;
let best = loadBest();
let toastTimer = null;

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBest() {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // A blocked storage backend should never stop the game.
  }
}

function formatStarsHtml(stars) {
  return stars ? `★`.repeat(stars) + `☆`.repeat(3 - stars) : '—';
}

function renderTabs() {
  ui.tabs.textContent = '';
  LEVELS.forEach((level, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level-tab';
    button.setAttribute('aria-current', index === levelIndex ? 'true' : 'false');
    button.setAttribute('aria-label', `第 ${index + 1} 关 ${level.name}`);
    const bestRecord = best[level.id];
    button.innerHTML = `<b>${String(index + 1).padStart(2, '0')}</b><span>${level.name}</span><i>${formatStarsHtml(bestRecord?.stars || 0)}</i>`;
    button.addEventListener('click', () => selectLevel(index));
    ui.tabs.appendChild(button);
  });
}

function hideStatus() {
  statusMode = null;
  ui.status.dataset.visible = 'false';
}

function showStatus(mode) {
  statusMode = mode;
  const level = LEVELS[levelIndex];
  const state = sim.getState();
  ui.status.dataset.visible = 'true';
  ui.statusStars.textContent = '';
  ui.statusNext.hidden = false;
  ui.statusNext.classList.add('primary');

  if (mode === 'win') {
    const stars = recordFor(level, state).stars;
    ui.statusEyebrow.textContent = 'CHAMBER COMPLETE';
    ui.statusTitle.textContent = '收纬完成';
    ui.statusStars.textContent = formatStarsHtml(stars);
    ui.statusBody.textContent =
      `晶体 ${state.crystals.collected}/${state.crystals.total} · ` +
      `翻转 ${state.flips} · 用时 ${state.time.toFixed(2)} s · ` +
      `标准 ${level.parFlips}F / ${level.parTime}s`;
    ui.statusRestart.textContent = '重开本关 R';
    ui.statusNext.textContent = levelIndex === LEVELS.length - 1 ? '再织一遍 Enter' : '下一关 Enter';
  } else if (mode === 'fail') {
    ui.statusEyebrow.textContent = 'CORE DESTABILIZED';
    ui.statusTitle.textContent = '核心失稳';
    const reason = state.failureReason === 'out-of-bounds' ? '核心离开了织机边界。' : '核心触碰了等离子剪切束。';
    ui.statusBody.textContent = `${reason}按 R 只重开当前织室。`;
    ui.statusRestart.textContent = '重开本关 R';
    ui.statusNext.hidden = true;
  } else if (mode === 'pause') {
    ui.statusEyebrow.textContent = 'SIMULATION PAUSED';
    ui.statusTitle.textContent = '已暂停';
    ui.statusBody.textContent = '物理时间已冻结。按 P 或下方按钮继续。';
    ui.statusRestart.textContent = '重开本关 R';
    ui.statusNext.textContent = '继续 P';
  }
}

function updateUI() {
  if (!sim) return;
  const level = LEVELS[levelIndex];
  const state = sim.getState();
  ui.statLevel.textContent = level.id;
  ui.statCrystals.textContent = `${state.crystals.collected}/${state.crystals.total}`;
  ui.statFlips.textContent = String(state.flips);
  ui.statTime.textContent = state.time.toFixed(2);
  ui.statPar.textContent = `${level.parFlips}F / ${level.parTime}s`;
  ui.statFlips.classList.toggle('warn', state.flips > level.parFlips + 2);
  ui.padCore.textContent = DIRECTIONS[state.gravity]?.label || 'G';
  ui.btnPause.setAttribute('aria-pressed', paused ? 'true' : 'false');
  ui.btnPause.textContent = paused ? 'P 继续' : 'P 暂停';
  ui.btnMute.setAttribute('aria-pressed', isMuted() ? 'true' : 'false');
  ui.btnMute.textContent = isMuted() ? 'M 已静音' : 'M 静音';
}

function hideToast() {
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = null;
  ui.toast.dataset.visible = 'false';
}

function showToast(text) {
  ui.toast.textContent = text;
  ui.toast.dataset.visible = 'true';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    ui.toast.dataset.visible = 'false';
  }, 1100);
}

function syncRender() {
  if (!sim || !entities) return;
  const state = sim.getState();

  const coreBody = sim.core.body;
  entities.core.group.setLocalPosition(coreBody.position.x, coreBody.position.y, 0.22);
  entities.core.group.setRotation(
    coreBody.quaternion.x,
    coreBody.quaternion.y,
    coreBody.quaternion.z,
    coreBody.quaternion.w
  );
  entities.core.ring.setLocalEulerAngles(0, 0, state.time * 95);

  entities.crates.forEach((crateEntity, index) => {
    const body = sim.crates[index].body;
    crateEntity.group.setLocalPosition(body.position.x, body.position.y, 0.18);
    crateEntity.group.setRotation(
      body.quaternion.x,
      body.quaternion.y,
      body.quaternion.z,
      body.quaternion.w
    );
  });

  entities.crystals.forEach((crystalEntity, index) => {
    const collected = state.crystals.flags[index];
    crystalEntity.group.enabled = !collected;
    if (collected) return;
    crystalEntity.group.setLocalPosition(
      crystalEntity.group.getLocalPosition().x,
      crystalEntity.baseY + Math.sin(state.time * 2.2 + index * 1.7) * 0.045,
      0.38
    );
    crystalEntity.diamond.setLocalEulerAngles(0, 0, 45 + state.time * 46 + index * 24);
  });

  entities.plates.forEach((plateEntity, index) => {
    const latched = state.plates[index];
    plateEntity.base.render.material = latched ? mats.plateLatched : mats.plateIdle;
  });

  entities.gates.forEach((gateEntity, index) => {
    gateEntity.group.enabled = !state.gates[index];
  });

  state.movingHazards.forEach((hazard, index) => {
    entities.movingHazards[index].group.setLocalPosition(hazard.x, hazard.y, 0.12);
  });

  if (entities.exit) {
    entities.exit.beam.enabled = state.crystals.collected === state.crystals.total && state.state === 'playing';
    entities.exit.beam.setLocalScale(
      entities.exit.radius * 0.55,
      1.0 + Math.sin(state.time * 4.2) * 0.08,
      0.035
    );
  }
}

// ---------------------------------------------------------------------------
// Level lifecycle and transitions
// ---------------------------------------------------------------------------

function selectLevel(index) {
  levelIndex = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
  const level = LEVELS[levelIndex];
  paused = false;
  accumulator = 0;
  hideStatus();
  hideToast();
  sim = createSimulation(level);
  buildLevelVisuals(level);
  ui.hint.innerHTML = `<b>提示</b> ${level.hint}`;
  renderTabs();
  syncRender();
  updateUI();
}

function resetLevel() {
  const level = LEVELS[levelIndex];
  paused = false;
  accumulator = 0;
  hideStatus();
  hideToast();
  sim.reset();
  buildLevelVisuals(level);
  syncRender();
  updateUI();
}

function afterSimChange(before) {
  const now = sim.getState();
  if (now.crystals.collected > before.crystals.collected) {
    playCollect();
    showToast(`晶体 ${now.crystals.collected}/${now.crystals.total}`);
  }
  if (now.state !== before.state) {
    if (now.state === 'won') {
      const level = LEVELS[levelIndex];
      const record = recordFor(level, now);
      const next = betterBest(best[level.id], record);
      if (next && next !== best[level.id]) {
        best[level.id] = next;
        saveBest();
        renderTabs();
      }
      playWin();
      showStatus('win');
    } else if (now.state === 'failed') {
      playFail();
      showStatus('fail');
    }
  }
  syncRender();
  updateUI();
}

function setGravity(directionName) {
  if (!sim || paused || sim.state !== 'playing') return false;
  const before = sim.getState();
  const changed = sim.setGravity(directionName);
  if (changed) {
    playFlip(directionName);
    afterSimChange(before);
  }
  return changed;
}

function setPaused(value) {
  if (!sim) return false;
  if (value) {
    if (sim.state !== 'playing') return false;
    if (paused) return true;
    paused = true;
    showStatus('pause');
  } else {
    paused = false;
    if (statusMode === 'pause') hideStatus();
  }
  updateUI();
  return paused;
}

function nextLevel() {
  if (statusMode === 'win') {
    selectLevel(levelIndex + 1);
  } else if (statusMode === 'pause') {
    setPaused(false);
  }
}

function toggleMute() {
  setMuted(!isMuted());
  updateUI();
  showToast(isMuted() ? '静音开' : '静音关');
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const directionForCode = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right'
};

window.addEventListener('keydown', (event) => {
  const direction = directionForCode[event.code];
  if (direction) {
    event.preventDefault();
    if (!event.repeat) setGravity(direction);
    return;
  }
  if (event.repeat) return;
  if (event.code === 'KeyR') {
    event.preventDefault();
    resetLevel();
  } else if (event.code === 'KeyP') {
    event.preventDefault();
    if (!statusMode || statusMode === 'pause') setPaused(!paused);
  } else if (event.code === 'KeyM') {
    event.preventDefault();
    toggleMute();
  } else if (event.code === 'Enter') {
    event.preventDefault();
    nextLevel();
  } else if (event.code === 'Digit1' || event.code === 'Digit2') {
    event.preventDefault();
    selectLevel(Number(event.code.slice(5)) - 1);
  }
});

document.querySelectorAll('[data-dir]').forEach((button) => {
  button.addEventListener('click', () => {
    playClick();
    setGravity(button.dataset.dir);
  });
});

ui.btnReset.addEventListener('click', () => {
  playClick();
  resetLevel();
});
ui.btnPause.addEventListener('click', () => {
  playClick();
  if (!statusMode || statusMode === 'pause') setPaused(!paused);
});
ui.btnMute.addEventListener('click', () => {
  playClick();
  toggleMute();
});
ui.statusRestart.addEventListener('click', () => {
  playClick();
  resetLevel();
});
ui.statusNext.addEventListener('click', () => {
  playClick();
  nextLevel();
});
canvas.addEventListener('pointerdown', () => {
  canvas.focus();
  playClick();
});

// ---------------------------------------------------------------------------
// Test / acceptance API
// ---------------------------------------------------------------------------

function apiState() {
  const level = LEVELS[levelIndex];
  return {
    ...sim.getState(),
    levelIndex,
    level: {
      id: level.id,
      name: level.name,
      parFlips: level.parFlips,
      parTime: level.parTime
    },
    paused,
    testMode,
    engine: pc.version,
    physics: 'cannon-es',
    renderer: app.graphicsDevice.deviceType,
    best: best[level.id] || null
  };
}

function findLevelIndex(levelId) {
  const index = LEVELS.findIndex((level) => level.id === levelId);
  if (index < 0) throw new Error(`Unknown level: ${levelId}`);
  return index;
}

const api = {
  getState: () => apiState(),
  setLevel: (levelId) => {
    selectLevel(findLevelIndex(levelId));
    return apiState();
  },
  reset: () => {
    resetLevel();
    return apiState();
  },
  setPaused: (value) => {
    setPaused(Boolean(value));
    return apiState();
  },
  setGravity: (direction) => {
    setGravity(direction);
    return apiState();
  },
  advance: (seconds) => {
    const before = sim.getState();
    sim.advance(seconds);
    afterSimChange(before);
    return apiState();
  },
  replayRoute: (levelId, actions) => {
    selectLevel(findLevelIndex(levelId));
    const before = sim.getState();
    sim.playRoute(actions, { maxSeconds: 60 });
    afterSimChange(before);
    return apiState();
  },
  getLevels: () => LEVELS.map((level) => ({
    id: level.id,
    name: level.name,
    parFlips: level.parFlips,
    parTime: level.parTime
  })),
  getSolutions: () => null,
  engine: pc.version,
  physics: 'cannon-es',
  testMode,
  ready: true
};

window.__GRAVITY_LOOM__ = api;

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

selectLevel(0);
app.on('update', (dt) => {
  if (testMode || paused) {
    syncRender();
    app.render();
    return;
  }
  if (!sim) return;
  accumulator += Math.min(dt, 0.1);
  let budget = 6;
  while (accumulator >= FIXED_STEP && budget > 0) {
    accumulator -= FIXED_STEP;
    budget -= 1;
    const before = sim.getState();
    sim.step();
    afterSimChange(before);
    if (sim.state !== 'playing') break;
  }
  syncRender();
  updateUI();
});

app.start();
document.documentElement.dataset.ready = 'true';
