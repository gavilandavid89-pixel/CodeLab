# CodeLab Agent Headless — Autonomous Runtime

This package is the **agent-side local runtime**, not the CodeLab Web Headless feature and not Video Composer.

## What is included

- The exact PixelForge Headless source modules from `public/pixelforge/src`.
- A pinned Node.js dependency set: `playwright-core` and the matching `@sparticuz/chromium` binary package.
- A local browser runner for real DOM, Canvas, JavaScript execution and PNG screenshots.
- Runtime and browser smoke tests.
- The native PixelForge project package builder.
- A manifest containing the source commit and package versions.

The release artifact vendors its runtime dependencies and Chromium executable. Once extracted, **runtime use does not fetch code, browser binaries, packages, or assets from GitHub, Render, CodeLab servers, or a package registry**. Network navigation is disabled by default in the browser runner.

## Requirements

- Linux x64 or arm64 compatible with the bundled Chromium build.
- Node.js 22.17 or newer.
- No global Chromium, Xvfb, Openbox, Playwright, or FFmpeg installation is required for headless capture.

## Run

From this directory:

```sh
node runner.mjs --file ./sample.html --screenshot ./output/sample.png
node runner.mjs --url http://127.0.0.1:3000 --screenshot ./output/local-app.png
```

The runner accepts `--width`, `--height`, and `--wait`. External network navigation is rejected unless `--allow-network` is explicitly passed. Use local files or a localhost server for isolated agent work.

## Use the PixelForge API

```js
import { createHeadlessRuntime } from './public/pixelforge/src/headless.js';

const runtime = createHeadlessRuntime({ width: 96, height: 96, name: 'Agent artwork' });
const result = runtime.execute({
  name: 'canvas.draw_shape',
  shape: 'ellipse', x: 12, y: 12, width: 24, height: 24,
  color: '#00aaff', size: 3
});
if (!result.ok) throw new Error(result.error?.message || 'Headless action failed');
```

Mutations stay in the isolated runtime sandbox. They do not persist to an account or server.

## Verify

```sh
npm test
```

The test suite exercises raster editing, animation sequence integrity and the bundled Chromium renderer. Browser smoke testing writes a real PNG and checks its signature.

## Package integrity

See `MANIFEST.txt` for repository, commit, source path, browser and package versions. Keep the manifest with the extracted package when copying it between environments.

## Isolation boundary

This bundle contains the local PixelForge engine and browser runtime only. It intentionally excludes CodeLab server code, account credentials, database clients, Render configuration, GitHub clients, Video Composer, and remote persistence adapters. A consumer may separately provide local input files; no external service is needed to execute the bundled runtime.
