/**
 * Bid-stage level data. Both levels exercise the same canonical simulation
 * that the full six-level package will use. Geometry is in world units:
 * x in [-8, 8], y in [-4.5, 4.5], y grows upward.
 */
export const LEVELS = [
  {
    id: 'L1',
    name: '第一梭',
    englishName: 'FIRST SHUTTLE',
    hint: '先让核心落稳，再把它拨向右边的收纬井。',
    parFlips: 5,
    parTime: 5,
    gravity: 'down',
    crystalRadius: 0.5,
    core: { x: -6, y: 3.3, r: 0.28 },
    platforms: [
      { x: -5, y: 1.0, w: 5.0, h: 0.4, depth: 0.55 },
      { x: 2, y: 0.1, w: 6.0, h: 0.4, depth: 0.55 },
      { x: 6.5, y: -1.5, w: 3.0, h: 0.4, depth: 0.55 }
    ],
    crates: [],
    plates: [],
    gates: [],
    crystals: [
      { x: -4.2, y: 1.62 },
      { x: 3.8, y: 0.46 },
      { x: 7.65, y: -1.14 }
    ],
    hazards: [],
    movingHazards: [],
    exit: { x: 7.2, y: -1.0, w: 1.5, h: 0.8 }
  },
  {
    id: 'L2',
    name: '锁存配重',
    englishName: 'LATCHED WEIGHT',
    hint: '让锁存块落在配重板上，闸门会保持开启。',
    parFlips: 3,
    parTime: 5,
    gravity: 'down',
    crystalRadius: 0.5,
    core: { x: -7, y: 3.5, r: 0.28 },
    platforms: [
      { x: 0, y: -4.25, w: 16, h: 0.5, depth: 0.6 },
      { x: -5.5, y: 0.8, w: 2.0, h: 0.4, depth: 0.55 },
      { x: -2.5, y: -0.2, w: 2.4, h: 0.4, depth: 0.55 },
      { x: -1.25, y: 0.45, w: 0.22, h: 1.3, depth: 0.55 }
    ],
    crates: [
      { x: -5.5, y: 1.32, w: 0.64, h: 0.64 }
    ],
    plates: [
      { x: -2.5, y: 0.14, w: 1.2, h: 0.28 }
    ],
    gates: [
      { x: 0.5, y: 0.25, w: 0.6, h: 8.5, plate: 0 }
    ],
    crystals: [
      { x: -7, y: 2.0 },
      { x: 3.0, y: -3.45 },
      { x: 5.5, y: -3.45 }
    ],
    hazards: [],
    movingHazards: [
      { x: 4.0, y1: -4.7, y2: -2.2, w: 0.5, h: 1.0, period: 4.0, phase: -3.06 }
    ],
    exit: { x: 7.0, y: -3.65, w: 1.2, h: 0.8 }
  }
];

export function getLevel(levelId) {
  const level = LEVELS.find((candidate) => candidate.id === levelId);
  if (!level) throw new Error(`Unknown level: ${levelId}`);
  return level;
}
