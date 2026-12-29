# Third-party notices

This project executes or bundles the following third-party components.

## PlayCanvas 2.25.0

- Copyright: 2011-2026 PlayCanvas Ltd.
- Licence: MIT
- Source: <https://github.com/playcanvas/engine>
- Use: `npm` dependency `playcanvas@2.25.0`; bundled into `dist/` by Vite.
- Licence text: [`vendor/licenses/playcanvas-LICENSE.txt`](vendor/licenses/playcanvas-LICENSE.txt).

## cannon-es 0.20.0

- Copyright: 2015 cannon.js Authors; cannon-es maintained by pmndrs.
- Licence: MIT
- Source: <https://github.com/pmndrs/cannon-es>
- Use: `npm` dependency `cannon-es@0.20.0`; bundled into `dist/` by Vite.
- Licence text: [`vendor/licenses/cannon-es-LICENSE.txt`](vendor/licenses/cannon-es-LICENSE.txt).

## Vite 7.1.12

- Copyright: 2019-present VoidZero Inc. and Vite contributors.
- Licence: MIT
- Source: <https://github.com/vitejs/vite>
- Use: development server and production build only; not present at runtime.
- Licence text: [`vendor/licenses/vite-LICENSE.md`](vendor/licenses/vite-LICENSE.md).

## playwright-core 1.56.1

- Copyright: Microsoft Corporation.
- Licence: Apache-2.0
- Source: <https://github.com/microsoft/playwright>
- Use: `npm run test:browser` only; drives the locally installed Chromium-family browser. Not present at runtime and not bundled into `dist/`.
- Licence text: [`vendor/licenses/playwright-core-LICENSE.txt`](vendor/licenses/playwright-core-LICENSE.txt).

## `@types/webxr` 0.5.24

- Licence: MIT
- Source: <https://github.com/DefinitelyTyped/DefinitelyTyped>
- Use: transitive type dependency of `playcanvas`; build-time only, not present at runtime.

## Fonts and assets

No font files, images, models, audio files or CDN resources are bundled. The
interface uses the visitor's locally installed system fonts. All visuals are
generated at runtime from PlayCanvas primitives and procedural materials; all
audio is synthesized with WebAudio.

## Everything else

All other code, level data, text, procedural graphics, synthesized audio, tests,
screenshots and documents are original to this project and are covered by
`LICENSE` (MIT) and `LICENSE-CONTENT.md` (CC0-1.0). The package was produced by
an AI coding agent; no real client, human author, human expert review or human
playtest result is invented.
