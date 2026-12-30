import assert from 'node:assert/strict';
import test from 'node:test';
import { FrameStatsAccumulator } from '../src/game/perf/PerfMonitor.ts';

test('FrameStatsAccumulator returns zeroes when empty', () => {
  const acc = new FrameStatsAccumulator(32);
  const s = acc.snapshot();
  assert.equal(s.sampleCount, 0);
  assert.equal(s.avgFps, 0);
  assert.equal(s.minFps, 0);
  assert.equal(s.p1LowFps, 0);
});

test('FrameStatsAccumulator computes avg, min, and 1% low FPS accurately', () => {
  const acc = new FrameStatsAccumulator(100);
  // 99 steady 16.67ms frames (~60 FPS) + 1 spike at 50ms (20 FPS)
  for (let i = 0; i < 99; i++) {
    acc.record(16.6667, 2.5, 11.0);
  }
  acc.record(50.0, 4.0, 38.0);

  const s = acc.snapshot();
  assert.equal(s.sampleCount, 100);
  assert.equal(s.minFps, 20);
  assert.equal(s.p1LowFps, 20); // 99th percentile on 100 samples is index 98 (or 99 in ceil*0.99-1)
  assert.ok(s.avgFps > 57 && s.avgFps < 60, `Expected avgFps ~58.8, got ${s.avgFps}`);
  assert.ok(s.avgUpdateMs > 2.4 && s.avgUpdateMs < 2.7);
  assert.ok(s.avgRenderMs > 11.0 && s.avgRenderMs < 11.6);
});

test('FrameStatsAccumulator ring buffer wraps and resets cleanly', () => {
  const acc = new FrameStatsAccumulator(10);
  for (let i = 0; i < 10; i++) acc.record(100, 10, 80); // 10 FPS
  for (let i = 0; i < 10; i++) acc.record(20, 2, 14); // overwrite with 50 FPS

  const s = acc.snapshot();
  assert.equal(s.sampleCount, 10);
  assert.equal(s.avgFps, 50);
  assert.equal(s.minFps, 50);

  acc.reset();
  assert.equal(acc.snapshot().sampleCount, 0);
});
