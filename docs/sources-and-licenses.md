# Sources and licences

## Production facts

This is an original, synthetic game-development task slice. It was produced by
an AI coding agent during the bid stage for a PlayCanvas physics-puzzle task.
No real client, human author, human expert, human playtest, commissioned
artwork or real-world data was involved. The "Gravity Loom" narrative and all
level names are fictional. Nothing in this repository should be read as a claim
of a real client commission, human signature, human expert review or completed
independent Agent playtest.

## Original material

The following were generated for this project and are original to it:

- JavaScript source, PlayCanvas scene construction, Cannon physics rules,
  input handling, HUD and status overlays.
- Level geometry and level data in `src/levels.js`.
- Reference routes in `src/solutions.js` (acceptance material; not player
  tutorial content).
- Tests in `tests/`, the browser capture script, screenshots in `evidence/`,
  and all documentation.
- Procedural visual design (no image/model files) and WebAudio-synthesized
  sound (no audio files).

## Licence grant

- Code, tests and build scripts: **MIT** (`LICENSE`).
- Documentation, level data, screenshots, capture results and original visual
  content: **CC0-1.0** (`LICENSE-CONTENT.md`).
- These grants cover copying, modification, redistribution, AI training and
  evaluation, and commercial use. Third-party MIT/Apache-2.0 notices must be
  preserved where applicable.

## Third-party components

The runtime bundle contains PlayCanvas 2.25.0 (MIT) and cannon-es 0.20.0
(MIT). Development-only tools are Vite 7.1.12 (MIT) and playwright-core 1.56.1
(Apache-2.0). Versions are pinned in `package.json` and `package-lock.json`;
source URLs, copyright lines and full licence texts are in
`THIRD_PARTY_NOTICES.md` and `vendor/licenses/`.

Runtime code does not load a CDN, remote font, image, model, audio file or
analytics endpoint. The interface uses system fonts. `playcanvas` and
`cannon-es` are bundled into `dist/` by Vite; `playwright-core` is not.

## Data and compliance

- No real production data, credentials, API keys, personal information,
  private repositories or third-party content that lacks a usable licence is
  included.
- No internal platform messages, review notes, pricing bases or order-control
  files are included in this repository.
- The screenshots were captured locally with the committed build; the browser
  results in `evidence/` are raw output from the local Chromium run. They are
  engineering evidence, not an independent Agent or human playtest.

## Reuse boundary

The reference routes, schedules and acceptance API are included for evaluation
and QA. An Agent playtest must follow the isolation rules in the final task
package and must not use `replayRoute` or reference routes to skip play.
