import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeadlessRuntime, HEADLESS_CAPABILITIES } from '../public/pixelforge/src/headless.js';

test('local raster and animation sequence remains lossless and ordered', () => {
  const runtime = createHeadlessRuntime({ width: 96, height: 96, name: 'Agent Headless Smoke' });
  const run = action => {
    const result = runtime.execute(action);
    assert.equal(result.ok, true, result.error?.message || action.name);
    return result.result;
  };
  run({ name: 'canvas.draw_shape', shape: 'ellipse', x: 12, y: 14, width: 18, height: 18, color: '#00aaff', size: 4 });
  run({ name: 'animation.frame.capture_document', durationMs: 80, frameName: 'step-1' });
  run({ name: 'canvas.draw_shape', shape: 'ellipse', x: 26, y: 14, width: 18, height: 18, color: '#00aaff', size: 4 });
  run({ name: 'animation.frame.capture_document', durationMs: 80, frameName: 'step-2' });
  run({ name: 'canvas.draw_shape', shape: 'ellipse', x: 40, y: 14, width: 18, height: 18, color: '#00aaff', size: 4 });
  run({ name: 'animation.frame.capture_document', durationMs: 80, frameName: 'step-3' });
  const sequence = run({ name: 'animation.sequence.export' });
  assert.equal(sequence.frames.length, 3);
  assert.deepEqual(sequence.frames.map(frame => frame.index), [0, 1, 2]);
  assert.equal(sequence.integrity.noFramesDropped, true);
  const buffers = sequence.frames.map(frame => Buffer.from(frame.pixels, 'base64'));
  assert.ok(buffers.every(buffer => buffer.length === 96 * 96 * 4));
  assert.notDeepEqual(buffers[0], buffers[1]);
  assert.notDeepEqual(buffers[1], buffers[2]);
  assert.equal(HEADLESS_CAPABILITIES.maxRawAnimationBytes, 256 * 1024 * 1024);
});

test('invalid animation ranges are rejected', () => {
  const runtime = createHeadlessRuntime({ width: 16, height: 16, name: 'Invalid Range Smoke' });
  const result = runtime.execute({ name: 'animation.sequence.export', startIndex: 2, endIndex: 3 });
  assert.equal(result.ok, false);
});
