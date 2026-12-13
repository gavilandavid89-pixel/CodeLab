import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeadlessRuntime } from '../public/pixelforge/src/headless.js';

test('lossless animation sequence exports every composite frame in order with timeline timing', () => {
  const runtime = createHeadlessRuntime({ width: 12, height: 10, name: 'lossless-sequence' });
  assert.equal(runtime.execute({ name: 'animation.frame.capture_document', frameName: 'First', durationMs: 120 }).ok, true);
  assert.equal(runtime.execute({ name: 'animation.frame.duplicate', index: 0 }).ok, true);
  assert.equal(runtime.execute({ name: 'animation.frame.set_duration', index: 1, durationMs: 240 }).ok, true);
  assert.equal(runtime.execute({ name: 'animation.set_playback_speed', speed: 1.5 }).ok, true);
  const before = runtime.execute({ name: 'animation.get_summary' }).result;
  const sequence = runtime.execute({ name: 'animation.sequence.export' });
  assert.equal(sequence.ok, true, JSON.stringify(sequence));
  assert.equal(sequence.result.format, 'pixelforge-lossless-frame-sequence/v1');
  assert.equal(sequence.result.exportedFrameCount, 2);
  assert.equal(sequence.result.totalDurationMs, 360);
  assert.equal(sequence.result.playbackSpeed, 1.5);
  assert.deepEqual(sequence.result.frames.map(frame => frame.index), [0, 1]);
  assert.deepEqual(sequence.result.frames.map(frame => frame.durationMs), [120, 240]);
  assert.ok(sequence.result.frames.every(frame => Buffer.from(frame.pixels, 'base64').length === 12 * 10 * 4));
  assert.deepEqual(sequence.result.integrity, {
    ordered: true, completeRange: true, noFramesDropped: true, source: 'headless-animation-composite'
  });
  assert.equal(runtime.execute({ name: 'animation.get_summary' }).result.activeFrameIndex, before.activeFrameIndex);
});

test('lossless animation sequence supports inclusive batches and rejects invalid ranges', () => {
  const runtime = createHeadlessRuntime({ width: 4, height: 4 });
  runtime.execute({ name: 'animation.frame.capture_document' });
  runtime.execute({ name: 'animation.frame.duplicate', index: 0 });
  runtime.execute({ name: 'animation.frame.duplicate', index: 1 });
  const batch = runtime.execute({ name: 'animation.sequence.export', startIndex: 1, endIndex: 2 });
  assert.equal(batch.ok, true);
  assert.deepEqual(batch.result.frames.map(frame => frame.index), [1, 2]);
  assert.equal(batch.result.integrity.completeRange, true);
  const invalid = runtime.execute({ name: 'animation.sequence.export', startIndex: 2, endIndex: 3 });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'out_of_bounds_or_limit');
});
