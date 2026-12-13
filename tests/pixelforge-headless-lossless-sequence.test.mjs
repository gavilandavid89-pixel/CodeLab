import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeadlessRuntime } from '../public/pixelforge/src/headless.js';
import { createVisionSnapshot, toProviderImageParts, toProviderImageBatches } from '../public/pixelforge/src/headless-vision.js';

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


test('animation vision snapshots preserve frame identity and reject gaps or duplicates', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAAA';
  const snapshot = createVisionSnapshot({
    mode: 'animation',
    project: { name: 'vision-test' },
    animation: {
      fps: 12,
      loop: false,
      frames: [
        { index: 7, id: 'frame-a', name: 'Start', durationMs: 100, image },
        { index: 8, id: 'frame-b', name: 'End', durationMs: 200, image },
      ],
    },
  });
  assert.deepEqual(snapshot.context.animation.frames.map(frame => frame.id), ['frame-a', 'frame-b']);
  assert.deepEqual(snapshot.context.animation.frames.map(frame => frame.index), [7, 8]);
  assert.equal(snapshot.context.animation.loop, false);
  assert.equal(toProviderImageParts(snapshot).length, 2);
  assert.throws(() => createVisionSnapshot({
    mode: 'animation',
    animation: { frames: [
      { index: 1, durationMs: 100, image },
      { index: 3, durationMs: 100, image },
    ] },
  }), /consecutive/);
  assert.throws(() => createVisionSnapshot({
    mode: 'animation',
    animation: { frames: [
      { index: 1, id: 'same', durationMs: 100, image },
      { index: 2, id: 'same', durationMs: 100, image },
    ] },
  }), /unique/);
});

test('high-quality animation vision accepts PNG payloads above the former 16 MiB capture ceiling', () => {
  // 23 MiB of valid Base64 image data exceeds the old 22 MiB data-URL ceiling.
  const payload = 'A'.repeat(23 * 1024 * 1024 + 1);
  const image = 'data:image/png;base64,iVBORw0KGgo' + payload;
  const snapshot = createVisionSnapshot({
    mode: 'animation',
    animation: { frames: [{ index: 0, durationMs: 100, image }] },
  });
  assert.equal(snapshot.images[0].dataUrl.length, image.length);
  assert.equal(toProviderImageParts(snapshot).length, 1);
});

test('animation vision snapshots reject malformed PNG data URLs and invalid playback metadata', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAAA';
  assert.throws(() => createVisionSnapshot({
    mode: 'animation',
    animation: { frames: [{ index: 0, durationMs: 100, image: 'data:image/png;base64,====' }] },
  }), /PNG data URL/);
  assert.throws(() => createVisionSnapshot({
    mode: 'animation',
    animation: { fps: 0, frames: [{ index: 0, durationMs: 100, image }] },
  }), /FPS/);
  assert.throws(() => createVisionSnapshot({
    mode: 'animation',
    animation: { loop: 'yes', frames: [{ index: 0, durationMs: 100, image }] },
  }), /boolean/);
});


test('animation vision accepts up to 120 frames and splits provider requests into safe windows', () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAAA';
  const frames = Array.from({ length: 120 }, (_, index) => ({
    index, id: 'frame-' + index, durationMs: 40, image,
  }));
  const snapshot = createVisionSnapshot({
    mode: 'animation',
    project: { name: '120-frame-quality-check' },
    animation: { fps: 25, loop: true, frames },
  });
  assert.throws(() => toProviderImageParts(snapshot), /toProviderImageBatches/);
  const batches = toProviderImageBatches(snapshot);
  assert.deepEqual(batches.map(batch => batch.length), [24, 24, 24, 24, 24]);
  assert.equal(batches.flat().length, 120);
  assert.equal(toProviderImageParts(snapshot, { start: 96, count: 24 }).length, 24);
  assert.throws(() => toProviderImageParts(snapshot, { start: 120, count: 24 }), /valid start index/);
  assert.throws(() => createVisionSnapshot({
    mode: 'animation',
    animation: { frames: Array.from({ length: 121 }, (_, index) => ({ index, durationMs: 40, image })) },
  }), /between 1 and 120/);
});
