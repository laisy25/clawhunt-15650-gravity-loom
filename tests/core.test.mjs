import assert from 'node:assert/strict';
import { LEVELS, getLevel } from '../src/levels.js';
import {
  createSimulation,
  FIXED_STEP,
  DIRECTIONS
} from '../src/simulation.js';
import { starsFor, betterBest } from '../src/scoring.js';
import { SOLUTIONS } from '../src/solutions.js';

let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.log(`FAIL  ${name}`);
    console.log(String(error?.stack || error).split('\n').slice(0, 5).join('\n'));
  }
}

function replay(levelId) {
  const level = getLevel(levelId);
  const sim = createSimulation(level);
  return sim.playRoute(SOLUTIONS[levelId].actions, { maxSeconds: 20 });
}

function stable(state) {
  return JSON.stringify({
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
    core: state.core,
    movingHazards: state.movingHazards
  });
}

check('two levels and two reference routes are present', () => {
  assert.equal(LEVELS.length, 2);
  assert.deepEqual(Object.keys(SOLUTIONS).sort(), ['L1', 'L2']);
  for (const level of LEVELS) {
    assert.equal(level.crystals.length, 3);
    assert.equal(level.parFlips > 0, true);
    assert.equal(level.parTime > 0, true);
  }
});

check('fixed step advances exactly 60 ticks per simulated second', () => {
  for (const level of LEVELS) {
    const sim = createSimulation(level);
    const state = sim.advance(1);
    assert.equal(state.tick, 60);
    assert.equal(state.state, 'playing');
  }
});

check('L1 reference route wins with three crystals', () => {
  const state = replay('L1');
  assert.equal(state.state, 'won');
  assert.equal(state.crystals.collected, 3);
  assert.equal(state.flips, 5);
  assert.ok(state.time <= getLevel('L1').parTime);
  assert.equal(state.failureReason, null);
});

check('L2 reference route wins with three crystals', () => {
  const state = replay('L2');
  assert.equal(state.state, 'won');
  assert.equal(state.crystals.collected, 3);
  assert.equal(state.flips, 3);
  assert.ok(state.time <= getLevel('L2').parTime);
});

check('repeat gravity does not increment the flip counter', () => {
  const sim = createSimulation(getLevel('L1'));
  assert.equal(sim.setGravity('right'), true);
  assert.equal(sim.setGravity('right'), false);
  assert.equal(sim.getState().flips, 1);
  assert.equal(sim.getState().gravity, 'right');
});

check('invalid gravity direction is rejected', () => {
  const sim = createSimulation(getLevel('L1'));
  assert.throws(() => sim.setGravity('diagonal'), /Unknown gravity direction/);
});

check('reset restores the initial level state', () => {
  const level = getLevel('L1');
  const sim = createSimulation(level);
  sim.playRoute(SOLUTIONS.L1.actions, { maxSeconds: 20 });
  const state = sim.reset();
  assert.equal(state.tick, 0);
  assert.equal(state.flips, 0);
  assert.equal(state.state, 'playing');
  assert.equal(state.crystals.collected, 0);
  assert.deepEqual(sim.getState().crates, []);
  assert.ok(Math.abs(state.core.x - level.core.x) < 1e-9);
  assert.ok(Math.abs(state.core.y - level.core.y) < 1e-9);
});

check('reference routes are deterministic across fresh runs', () => {
  for (const levelId of ['L1', 'L2']) {
    const first = stable(replay(levelId));
    const second = stable(replay(levelId));
    assert.equal(first, second, `${levelId} should replay byte-identically`);
  }
});

check('a terminal state freezes the simulation clock', () => {
  const sim = createSimulation(getLevel('L1'));
  const won = sim.playRoute(SOLUTIONS.L1.actions, { maxSeconds: 20 });
  assert.equal(won.state, 'won');
  const tick = won.tick;
  const after = sim.advance(5);
  assert.equal(after.tick, tick);
  assert.equal(after.state, 'won');
});

check('L2 crate latches the plate and opens the gate', () => {
  const sim = createSimulation(getLevel('L2'));
  assert.deepEqual(sim.getState().plates, [false]);
  assert.deepEqual(sim.getState().gates, [false]);
  const before = sim.playRoute([
    { tick: 96, dir: 'right' },
    { tick: 120, dir: 'down' }
  ], { maxSeconds: 2.1 });
  assert.equal(before.plates[0], false, 'the crate must still be in the air before the plate is reached');
  const after = sim.playRoute([
    { tick: 96, dir: 'right' },
    { tick: 120, dir: 'down' },
    { tick: 150, dir: 'right' }
  ], { maxSeconds: 3.0 });
  assert.equal(after.plates[0], true);
  assert.equal(after.gates[0], true);
});

check('L2 gate stays open after the crate leaves the plate', () => {
  const sim = createSimulation(getLevel('L2'));
  sim.playRoute(SOLUTIONS.L2.actions, { maxSeconds: 20 });
  const state = sim.getState();
  assert.equal(state.plates[0], true);
  assert.equal(state.gates[0], true);
  assert.equal(state.state, 'won');
});

check('L2 moving plasma beam can fail the run', () => {
  const sim = createSimulation(getLevel('L2'));
  const state = sim.playRoute([
    { tick: 96, dir: 'right' },
    { tick: 120, dir: 'down' },
    { tick: 210, dir: 'right' }
  ], { maxSeconds: 20 });
  assert.equal(state.state, 'failed');
  assert.equal(state.failureReason, 'plasma');
  assert.ok(state.tick < 300, 'failure should happen during the first pass');
});

check('L2 without all crystals does not win', () => {
  const sim = createSimulation(getLevel('L2'));
  const state = sim.advance(20);
  assert.equal(state.state, 'playing');
  assert.ok(state.crystals.collected < 3);
});

check('crystal order is reported as a stable flag list', () => {
  const state = replay('L1');
  assert.deepEqual(state.crystals.flags, [true, true, true]);
  assert.equal(state.crystals.total, 3);
});

check('moving hazard interpolation is deterministic', () => {
  const a = createSimulation(getLevel('L2'));
  const b = createSimulation(getLevel('L2'));
  const sa = a.advance(2.5);
  const sb = b.advance(2.5);
  assert.deepEqual(sa.movingHazards, sb.movingHazards);
  assert.ok(sa.movingHazards[0].y >= -4.7 && sa.movingHazards[0].y <= -2.2);
});

check('state includes a complete replayable core contract', () => {
  const state = replay('L1');
  for (const key of [
    'levelId', 'tick', 'time', 'gravity', 'flips', 'state',
    'crystals', 'plates', 'gates', 'crates', 'core'
  ]) {
    assert.ok(Object.hasOwn(state, key), `missing ${key}`);
  }
  assert.equal(state.levelId, 'L1');
  assert.equal(state.core.radius, 0.28);
});

check('three-star rule is based on both flips and simulated time', () => {
  const level = getLevel('L1');
  assert.equal(starsFor(level, { state: 'won', flips: 5, time: 4.5 }), 3);
  assert.equal(starsFor(level, { state: 'won', flips: 7, time: 4.5 }), 2);
  assert.equal(starsFor(level, { state: 'won', flips: 8, time: 4.5 }), 1);
  assert.equal(starsFor(level, { state: 'won', flips: 5, time: 6.0 }), 2);
  assert.equal(starsFor(level, { state: 'failed', flips: 5, time: 4.5 }), 0);
});

check('best-record merge keeps the strongest result', () => {
  const previous = { stars: 2, flips: 6, time: 4.0 };
  assert.deepEqual(
    betterBest(previous, { stars: 2, flips: 5, time: 4.2 }),
    { stars: 2, flips: 5, time: 4.2 }
  );
  assert.deepEqual(
    betterBest(previous, { stars: 3, flips: 5, time: 4.2 }),
    { stars: 3, flips: 5, time: 4.2 }
  );
  assert.deepEqual(
    betterBest(previous, { stars: 1, flips: 4, time: 3.0 }),
    previous
  );
});

check('every gravity direction maps to a unit vector', () => {
  for (const [name, direction] of Object.entries(DIRECTIONS)) {
    assert.ok(['down', 'up', 'left', 'right'].includes(name));
    assert.equal(Math.abs(direction.x) + Math.abs(direction.y), 1);
  }
});

check('playRoute applies tick-zero actions before the first step', () => {
  const sim = createSimulation(getLevel('L1'));
  const state = sim.playRoute([{ tick: 0, dir: 'right' }], { maxSeconds: 0.1 });
  assert.equal(state.flips, 1);
  assert.equal(state.tick, 6);
  assert.equal(state.gravity, 'right');
});

check('time and tick always agree at the fixed 60 Hz step', () => {
  const sim = createSimulation(getLevel('L2'));
  let state;
  for (let i = 0; i < 37; i += 1) state = sim.step();
  assert.equal(state.tick, 37);
  assert.ok(Math.abs(state.time - 37 * FIXED_STEP) < 1e-12);
});

console.log(`\n${passed}/${passed + failures.length} passed`);
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\n${failure.name}\n${failure.error?.stack || failure.error}`);
  }
  process.exit(1);
}
