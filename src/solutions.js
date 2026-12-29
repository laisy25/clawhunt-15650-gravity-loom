/**
 * Reference routes (browser acceptance only; never shown to the player by
 * default). Tick = 1/60 s. Each action switches the global gravity direction.
 */
export const SOLUTIONS = {
  L1: {
    label: 'first shuttle / five flips',
    actions: [
      { tick: 39, dir: 'right' },
      { tick: 93, dir: 'down' },
      { tick: 126, dir: 'right' },
      { tick: 162, dir: 'down' },
      { tick: 192, dir: 'right' }
    ]
  },
  L2: {
    label: 'latched weight / crate drop',
    actions: [
      { tick: 96, dir: 'right' },
      { tick: 120, dir: 'down' },
      { tick: 150, dir: 'right' }
    ]
  }
};
