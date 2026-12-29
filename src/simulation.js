import * as CANNON from 'cannon-es';

/** Fixed simulation step. The renderer never drives the physics clock. */
export const FIXED_STEP = 1 / 60;
export const GRAVITY_MAGNITUDE = 12;

/** Playfield is 16 x 9 world units; the camera fits these bounds. */
export const ARENA = Object.freeze({
  halfWidth: 8,
  halfHeight: 4.5,
  wall: 0.5
});

export const DIRECTIONS = Object.freeze({
  down: Object.freeze({ x: 0, y: -1, label: '↓' }),
  up: Object.freeze({ x: 0, y: 1, label: '↑' }),
  left: Object.freeze({ x: -1, y: 0, label: '←' }),
  right: Object.freeze({ x: 1, y: 0, label: '→' })
});

export const DIRECTION_NAMES = Object.freeze(Object.keys(DIRECTIONS));

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rectCenter(rect) {
  return { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

function circleRectOverlap(cx, cy, radius, rect) {
  const halfW = rect.w / 2;
  const halfH = rect.h / 2;
  const nx = clamp(cx, rect.x - halfW, rect.x + halfW);
  const ny = clamp(cy, rect.y - halfH, rect.y + halfH);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= radius * radius;
}

function aabbRectOverlap(aabb, rect) {
  const halfW = rect.w / 2;
  const halfH = rect.h / 2;
  return (
    aabb.lowerBound.x <= rect.x + halfW &&
    aabb.upperBound.x >= rect.x - halfW &&
    aabb.lowerBound.y <= rect.y + halfH &&
    aabb.upperBound.y >= rect.y - halfH
  );
}

function pointInRect(x, y, rect) {
  return (
    x >= rect.x - rect.w / 2 &&
    x <= rect.x + rect.w / 2 &&
    y >= rect.y - rect.h / 2 &&
    y <= rect.y + rect.h / 2
  );
}

function makeEulerQuaternion(angle) {
  const q = new CANNON.Quaternion();
  q.setFromEuler(0, 0, angle || 0);
  return q;
}

/**
 * One canonical, renderer-independent physics simulation for a level.
 * The browser renderer, the Node test suite and reference-route replay all
 * create this same object, so "what the visitor plays" and "what the tests
 * check" cannot drift apart.
 */
export class GravityLoomSimulation {
  constructor(level) {
    if (!level || !level.id) throw new Error('A level with an id is required');
    this.level = level;
    this.reset();
  }

  reset() {
    const level = this.level;
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -GRAVITY_MAGNITUDE, 0)
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    this.world.solver.iterations = 20;
    this.world.solver.tolerance = 0.0001;
    this.world.defaultContactMaterial.friction = 0.35;
    this.world.defaultContactMaterial.restitution = 0.05;

    this.tick = 0;
    this.flips = 0;
    this.gravityDir = level.gravity || 'down';
    this.state = 'playing';
    this.failureReason = null;
    this.plates = (level.plates || []).map((plate) => ({ ...plate, latched: false }));
    this.crystals = (level.crystals || []).map((crystal) => ({ ...crystal, collected: false }));
    this.hazards = (level.hazards || []).map((hazard) => ({ ...hazard }));
    this.movingHazards = (level.movingHazards || []).map((hazard) => ({
      ...hazard,
      currentY: hazard.y1
    }));
    this.exit = { ...level.exit };

    // Static envelope. Its inner faces sit exactly at +/-ARENA.halfWidth and
    // +/-ARENA.halfHeight, so levels cannot leak out of the playfield.
    const wallHalf = ARENA.wall / 2;
    const wallDepth = 0.4;
    this._addStaticBox(
      ARENA.halfWidth + wallHalf,
      0,
      wallHalf,
      ARENA.halfHeight + ARENA.wall,
      wallDepth
    );
    this._addStaticBox(
      -(ARENA.halfWidth + wallHalf),
      0,
      wallHalf,
      ARENA.halfHeight + ARENA.wall,
      wallDepth
    );
    this._addStaticBox(
      0,
      ARENA.halfHeight + wallHalf,
      ARENA.halfWidth + ARENA.wall,
      wallHalf,
      wallDepth
    );
    this._addStaticBox(
      0,
      -(ARENA.halfHeight + wallHalf),
      ARENA.halfWidth + ARENA.wall,
      wallHalf,
      wallDepth
    );

    for (const platform of level.platforms || []) {
      this._addStaticBox(
        platform.x,
        platform.y,
        platform.w / 2,
        platform.h / 2,
        platform.depth || 0.55,
        platform.angle || 0
      );
    }

    this.gates = (level.gates || []).map((gate) => {
      const body = new CANNON.Body({
        mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(gate.w / 2, gate.h / 2, 0.3)),
        position: new CANNON.Vec3(gate.x, gate.y, 0)
      });
      this.world.addBody(body);
      return { ...gate, body, open: false };
    });

    this.crates = (level.crates || []).map((crate) => {
      const body = new CANNON.Body({
        mass: crate.mass ?? 1.6,
        shape: new CANNON.Box(
          new CANNON.Vec3(crate.w / 2, crate.h / 2, 0.3)
        ),
        position: new CANNON.Vec3(crate.x, crate.y, 0),
        linearDamping: 0.02,
        angularDamping: 0.25
      });
      this.world.addBody(body);
      return { ...crate, body };
    });

    const coreSpec = level.core;
    this.core = {
      x: coreSpec.x,
      y: coreSpec.y,
      radius: coreSpec.r ?? 0.28,
      body: new CANNON.Body({
        mass: 1,
        shape: new CANNON.Sphere(coreSpec.r ?? 0.28),
        position: new CANNON.Vec3(coreSpec.x, coreSpec.y, 0),
        linearDamping: 0.01,
        angularDamping: 0.12
      })
    };
    this.world.addBody(this.core.body);

    this._applyGravityVector();
    this._updateMovingHazards();
    return this.getState();
  }

  _addStaticBox(x, y, halfW, halfH, depth = 0.4, angle = 0) {
    const body = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(halfW, halfH, depth / 2)),
      position: new CANNON.Vec3(x, y, 0),
      quaternion: makeEulerQuaternion(angle)
    });
    this.world.addBody(body);
    return body;
  }

  _applyGravityVector() {
    const direction = DIRECTIONS[this.gravityDir] || DIRECTIONS.down;
    this.world.gravity.set(
      direction.x * GRAVITY_MAGNITUDE,
      direction.y * GRAVITY_MAGNITUDE,
      0
    );
  }

  _wakeDynamicBodies() {
    this.core.body.wakeUp();
    for (const crate of this.crates) crate.body.wakeUp();
  }

  setGravity(directionName) {
    if (!DIRECTIONS[directionName]) {
      throw new Error(`Unknown gravity direction: ${directionName}`);
    }
    if (this.state !== 'playing') return false;
    if (directionName === this.gravityDir) return false;
    this.gravityDir = directionName;
    this.flips += 1;
    this._applyGravityVector();
    this._wakeDynamicBodies();
    return true;
  }

  _updateMovingHazards() {
    const time = this.tick * FIXED_STEP;
    for (const hazard of this.movingHazards) {
      const phase = hazard.phase || 0;
      const wave = Math.sin(
        (time / (hazard.period || 4)) * Math.PI * 2 + phase
      );
      hazard.currentY = hazard.y1 + (hazard.y2 - hazard.y1) * 0.5 * (1 + wave);
    }
  }

  _collectCrystals() {
    const radius = this.level.crystalRadius ?? 0.5;
    for (const crystal of this.crystals) {
      if (crystal.collected) continue;
      const dx = this.core.body.position.x - crystal.x;
      const dy = this.core.body.position.y - crystal.y;
      if (dx * dx + dy * dy <= radius * radius) crystal.collected = true;
    }
  }

  _latchPlates() {
    for (const [index, plate] of this.plates.entries()) {
      if (plate.latched) continue;
      let touched = false;
      for (const crate of this.crates) {
        crate.body.updateAABB();
        if (aabbRectOverlap(crate.body.aabb, plate)) {
          touched = true;
          break;
        }
      }
      if (!touched) continue;
      plate.latched = true;
      for (const gate of this.gates) {
        if ((gate.plate ?? 0) !== index || gate.open) continue;
        gate.open = true;
        if (this.world.bodies.includes(gate.body)) {
          this.world.removeBody(gate.body);
        }
      }
    }
  }

  _checkHazards() {
    const core = this.core.body.position;
    for (const hazard of this.hazards) {
      if (circleRectOverlap(core.x, core.y, this.core.radius, hazard)) {
        this._fail('plasma');
        return;
      }
    }
    for (const hazard of this.movingHazards) {
      const rect = {
        x: hazard.x,
        y: hazard.currentY,
        w: hazard.w,
        h: hazard.h
      };
      if (circleRectOverlap(core.x, core.y, this.core.radius, rect)) {
        this._fail('plasma');
        return;
      }
    }
    const limitX = ARENA.halfWidth + 0.75;
    const limitY = ARENA.halfHeight + 0.75;
    if (
      Math.abs(core.x) > limitX ||
      Math.abs(core.y) > limitY
    ) {
      this._fail('out-of-bounds');
    }
  }

  _checkExit() {
    if (this.state !== 'playing') return;
    const allCollected = this.crystals.every((crystal) => crystal.collected);
    if (!allCollected) return;
    if (pointInRect(this.core.body.position.x, this.core.body.position.y, this.exit)) {
      this.state = 'won';
    }
  }

  _fail(reason) {
    if (this.state !== 'playing') return;
    this.state = 'failed';
    this.failureReason = reason;
  }

  step() {
    if (this.state !== 'playing') return this.getState();
    this.world.step(FIXED_STEP);
    this.tick += 1;
    this._updateMovingHazards();
    this._collectCrystals();
    this._latchPlates();
    this._checkHazards();
    this._checkExit();
    return this.getState();
  }

  advance(seconds) {
    const steps = Math.max(0, Math.round(seconds / FIXED_STEP));
    let state = this.getState();
    for (let i = 0; i < steps; i += 1) {
      state = this.step();
      if (this.state !== 'playing') break;
    }
    return state;
  }

  /**
   * Replay a route made of { tick, dir } actions. This is the format used by
   * the reference routes and by the browser's preset-operation checks.
   */
  playRoute(route, options = {}) {
    const maxSeconds = options.maxSeconds ?? 60;
    const maxTicks = Math.round(maxSeconds / FIXED_STEP);
    const actions = [...(route || [])].sort((a, b) => a.tick - b.tick);
    this.reset();
    let actionIndex = 0;
    for (let i = 0; i < maxTicks; i += 1) {
      while (
        actionIndex < actions.length &&
        actions[actionIndex].tick <= this.tick
      ) {
        this.setGravity(actions[actionIndex].dir);
        actionIndex += 1;
      }
      this.step();
      if (this.state !== 'playing') break;
    }
    return this.getState();
  }

  getState() {
    const core = this.core.body;
    return {
      levelId: this.level.id,
      tick: this.tick,
      time: this.tick * FIXED_STEP,
      gravity: this.gravityDir,
      flips: this.flips,
      state: this.state,
      failureReason: this.failureReason,
      crystals: {
        collected: this.crystals.filter((crystal) => crystal.collected).length,
        total: this.crystals.length,
        flags: this.crystals.map((crystal) => crystal.collected)
      },
      plates: this.plates.map((plate) => plate.latched),
      gates: this.gates.map((gate) => gate.open),
      crates: this.crates.map((crate) => ({
        x: crate.body.position.x,
        y: crate.body.position.y,
        vx: crate.body.velocity.x,
        vy: crate.body.velocity.y
      })),
      movingHazards: this.movingHazards.map((hazard) => ({
        x: hazard.x,
        y: hazard.currentY,
        w: hazard.w,
        h: hazard.h
      })),
      core: {
        x: core.position.x,
        y: core.position.y,
        vx: core.velocity.x,
        vy: core.velocity.y,
        radius: this.core.radius
      }
    };
  }

  /**
   * A compact mutable-state snapshot. Used by the offline route search; the
   * final reference routes are still replayed from a fresh world with
   * playRoute() before they are accepted.
   */
  snapshot() {
    return {
      tick: this.tick,
      flips: this.flips,
      gravityDir: this.gravityDir,
      state: this.state,
      failureReason: this.failureReason,
      crystals: this.crystals.map((crystal) => crystal.collected),
      plates: this.plates.map((plate) => plate.latched),
      gates: this.gates.map((gate) => gate.open),
      worldTime: this.world.time,
      core: this._bodyState(this.core.body),
      crates: this.crates.map((crate) => this._bodyState(crate.body))
    };
  }

  restore(snapshot) {
    this.tick = snapshot.tick;
    this.flips = snapshot.flips;
    this.gravityDir = snapshot.gravityDir;
    this.state = snapshot.state;
    this.failureReason = snapshot.failureReason;
    this.world.time = snapshot.worldTime;
    this.gravityDir = snapshot.gravityDir;
    this._applyGravityVector();
    this.crystals.forEach((crystal, index) => {
      crystal.collected = snapshot.crystals[index];
    });
    this.plates.forEach((plate, index) => {
      plate.latched = snapshot.plates[index];
    });
    this.gates.forEach((gate, index) => {
      const shouldBeOpen = snapshot.gates[index];
      gate.open = shouldBeOpen;
      const contains = this.world.bodies.includes(gate.body);
      if (shouldBeOpen && contains) this.world.removeBody(gate.body);
      if (!shouldBeOpen && !contains) this.world.addBody(gate.body);
    });
    this._restoreBody(this.core.body, snapshot.core);
    this.crates.forEach((crate, index) => {
      this._restoreBody(crate.body, snapshot.crates[index]);
    });
    this.world.contacts.length = 0;
    this.world.frictionEquations.length = 0;
    this._updateMovingHazards();
    return this.getState();
  }

  _bodyState(body) {
    return {
      x: body.position.x,
      y: body.position.y,
      z: body.position.z,
      vx: body.velocity.x,
      vy: body.velocity.y,
      vz: body.velocity.z,
      qx: body.quaternion.x,
      qy: body.quaternion.y,
      qz: body.quaternion.z,
      qw: body.quaternion.w,
      avx: body.angularVelocity.x,
      avy: body.angularVelocity.y,
      avz: body.angularVelocity.z
    };
  }

  _restoreBody(body, state) {
    body.position.set(state.x, state.y, state.z);
    body.previousPosition.set(state.x, state.y, state.z);
    body.velocity.set(state.vx, state.vy, state.vz);
    body.quaternion.set(state.qx, state.qy, state.qz, state.qw);
    body.previousQuaternion.set(state.qx, state.qy, state.qz, state.qw);
    body.angularVelocity.set(state.avx, state.avy, state.avz);
    body.aabbNeedsUpdate = true;
    body.wakeUp();
  }
}

export function createSimulation(level) {
  return new GravityLoomSimulation(level);
}

export function formatGravity(directionName) {
  return DIRECTIONS[directionName]?.label ?? '?';
}

export function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function rectCenterOf(rect) {
  return rectCenter(rect);
}
