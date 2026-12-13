import test from 'node:test';
import assert from 'node:assert/strict';
import { captureLocalPage } from '../runner.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('bundled Chromium renders DOM and captures a real PNG', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-headless-'));
  const html = path.join(dir, 'smoke.html');
  const png = path.join(dir, 'capture.png');
  await fs.writeFile(html, '<!doctype html><title>Agent Headless Browser OK</title><body><canvas id="c" width="64" height="64"></canvas><script>const c=document.querySelector("canvas").getContext("2d");c.fillStyle="#087f8c";c.fillRect(8,8,40,40);</script></body>');
  const result = await captureLocalPage({
    url: new URL('file://' + html).href,
    screenshot: png,
    viewport: { width: 320, height: 240 },
    waitMs: 50
  });
  const bytes = await fs.readFile(png);
  assert.equal(result.title, 'Agent Headless Browser OK');
  assert.equal(result.dimensions.readyState, 'complete');
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  await fs.rm(dir, { recursive: true, force: true });
});
