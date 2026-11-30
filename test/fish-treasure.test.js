import assert from 'node:assert/strict';
import test from 'node:test';
import { createTreasureSwim, DEPTH_TOLERANCE, LAKE_PEARLS, TREASURE_BEACON } from '../src/fish-treasure.js';
import { heightAt } from '../src/world.js';

test('pearls require swimming at the right depth and collecting them in order', () => {
  const progress = {};
  const trail = createTreasureSwim(progress);
  const swim = (point) => trail.update({ ...point, inWater: true }, 0.5);
  assert.equal(swim(LAKE_PEARLS[0]), undefined);
  assert.equal(trail.update({ ...TREASURE_BEACON, inWater: false }, 0.5), undefined);
  assert.equal(swim(TREASURE_BEACON), 'star');
  assert.equal(swim(LAKE_PEARLS[1]), undefined);
  const first = LAKE_PEARLS[0];
  assert.equal(swim({ ...first, y: first.y + DEPTH_TOLERANCE + 0.1 }), undefined);
  assert.equal(swim({ ...first, y: first.y - DEPTH_TOLERANCE - 0.1 }), undefined);
  assert.equal(swim({ ...first, x: first.x + 2.1 }), undefined);
  assert.deepEqual(LAKE_PEARLS.map(swim), ['gate', 'gate', 'reward']);
  assert.deepEqual(progress, { star: true, complete: true });
  trail.replay();
  assert.equal(swim(TREASURE_BEACON), 'go');
  assert.equal(trail.elapsed, 0);
  assert.deepEqual(LAKE_PEARLS.map(swim), ['gate', 'gate', 'record']);
  assert.equal(createTreasureSwim(progress).stage, 'done');
  assert.equal(progress.bestMs, 1500);
});

test('the pearl route and return to the beacon fit inside the lake', () => {
  const route = [TREASURE_BEACON, ...LAKE_PEARLS, TREASURE_BEACON];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    for (let sample = 0; sample <= 100; sample++) {
      const f = sample / 100;
      const x = a.x + (b.x - a.x) * f;
      const z = a.z + (b.z - a.z) * f;
      const y = a.y + (b.y - a.y) * f;
      assert.ok(y + DEPTH_TOLERANCE < -0.35);
      assert.ok(y - DEPTH_TOLERANCE > heightAt(x, z) + 0.45);
    }
  }
});
