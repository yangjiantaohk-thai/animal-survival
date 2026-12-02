import assert from 'node:assert/strict';
import test from 'node:test';
import { createSnakeSearch, SNAKE_HIDEOUTS, SNAKE_REVEAL_RADIUS, SNAKE_START } from '../src/snake-search.js';
import { heightAt, SPAWN } from '../src/world.js';

test('the snake finds ladybugs in order and resumes at the next unsolved hideout', () => {
  const progress = {};
  let search = createSnakeSearch(progress);
  assert.equal(search.update(SNAKE_HIDEOUTS[0], 1), undefined);
  assert.equal(search.update(SNAKE_START, 1), 'star');
  assert.equal(search.update(SNAKE_HIDEOUTS[1], 1), undefined);
  const { x, z } = SNAKE_HIDEOUTS[0];
  assert.equal(search.update({ x: x - SNAKE_REVEAL_RADIUS, z }, 1), undefined);
  assert.equal(search.update(SNAKE_HIDEOUTS[0], 1), 'gate');
  search = createSnakeSearch(JSON.parse(JSON.stringify(progress)));
  assert.equal(search.gate, 1);
  assert.equal(search.target, SNAKE_HIDEOUTS[1]);
  assert.equal(search.update(SNAKE_HIDEOUTS[1], 1), 'gate');
  assert.equal(search.update(SNAKE_HIDEOUTS[2], 1), 'reward');
  assert.equal(search.update(SNAKE_HIDEOUTS[2], 1), undefined);
});

test('playing again has no clock and does not grant the first reward again', () => {
  const progress = { star: true, gates: 3, complete: true };
  const search = createSnakeSearch(progress);
  search.replay();
  assert.equal(search.target, SNAKE_START);
  assert.equal(search.update(SNAKE_START, 3), 'go');
  assert.equal(search.gate, 0);
  assert.equal(search.update(SNAKE_HIDEOUTS[0], 4), 'gate');
  assert.equal(search.update(SNAKE_HIDEOUTS[1], 5), 'gate');
  assert.equal(search.update(SNAKE_HIDEOUTS[2], 6), 'complete');
  assert.equal(search.result, null);
  assert.equal(search.elapsed, 0);
  assert.deepEqual(progress, { star: true, gates: 3, complete: true });
});

test('the snake route stays on dry ground', () => {
  const route = [SPAWN.land, SNAKE_START, ...SNAKE_HIDEOUTS];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    for (let step = 0; step <= 24; step++) {
      const x = a.x + (b.x - a.x) * step / 24;
      const z = a.z + (b.z - a.z) * step / 24;
      assert.ok(heightAt(x, z) > 0.4, `Route crosses water at ${x}, ${z}`);
    }
  }
});
