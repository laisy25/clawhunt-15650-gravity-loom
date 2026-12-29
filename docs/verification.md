# Verification record — bid-stage slice

This document records the local evidence for the 2-level bid-stage slice. It is
not the final six-level task package.

## Environment

- Windows 11
- Node.js v24.14.0, npm 11.9.0
- PlayCanvas 2.25.0, cannon-es 0.20.0
- Vite 7.1.12 (production build/preview)
- playwright-core 1.56.1
- Google Chrome 159.0.8154.113, headless, SwiftShader / WebGL2
- GitHub Pages demo: <https://laisy25.github.io/clawhunt-15650-gravity-loom/>
  (built by the repository's `pages.yml` workflow from the same `dist/`)

## Commands and raw results

| Command | Result | Raw output |
| --- | --- | --- |
| `npm test` | 21/21 passed | `evidence/core-results.txt` |
| `npm run build` | `dist/` built; PlayCanvas runtime bundled | see terminal/committed `dist/` |
| `npm run test:browser` | 13/13 passed | `evidence/browser-results.json` |
| `node scripts/capture-evidence.mjs` | PASS, 0 console errors | `evidence/capture.json` |
| `npm run check:live` | PASS on the public Pages build | `evidence/live-pages-check.json` |

`npm run test:browser` launches a local Vite preview server, opens the built
page in headless Chrome, and checks the production bundle (not the dev server).
It runs the two reference routes, compares their full state against the Node
simulation, tests real keyboard input, real-time pause freeze, localStorage
best records, three viewport widths, cross-origin requests, console errors and
screenshots.

## Reference routes

| Level | Route actions (tick = 1/60 s) | Result | Flips | Time |
| --- | --- | --- | --- | --- |
| L1 | `39 right, 93 down, 126 right, 162 down, 192 right` | won, 3/3 crystals | 5 | 4.47 s |
| L2 | `96 right, 120 down, 150 right` | won, 3/3 crystals | 3 | 3.67 s |

Both routes are deterministic across fresh runs; Node and Chrome produce the
same tick, time, gravity, flips, state, crystals, plates, gates, crates,
moving-hazard positions and core state.

## Evidence files

- `evidence/01-level1.png` — level 1 initial state
- `evidence/02-level2-start.png` — level 2 initial state with crate, plate,
  latched gate, moving plasma beam and exit
- `evidence/03-level1-win.png` — level 1 completion overlay
- `evidence/04-level2-win.png` — level 2 completion overlay
- `evidence/05-mobile-390.png` — 390 px viewport
- `evidence/browser-results.json` — raw Chromium checks and environment
- `evidence/core-results.txt` — raw Node suite output
- `evidence/capture.json` — capture run environment and console error list

## Boundaries

- Only the two-level slice is implemented. The final task requires six levels,
  task documents, starter/input assets, expanded tests, an Agent playtest plan
  with rubric, a requirement-to-check matrix, design log and full source scan.
- Only Windows 11 + Chrome 159 was exercised. Firefox, Safari, WebKit, physical
  phones and low-end GPUs were not measured.
- No independent human or GUI-Agent playtest has been performed. The reference
  routes are engineering checks, not a difficulty study.
- The difficult/expert classification of the final task will be based on the
  authored constraints and par thresholds, not on a statistical player study.
