import assert from 'node:assert/strict';
import test from 'node:test';
import { createFarmRide, FARM_CHECKPOINTS, FARM_STAR } from '../src/farm-ride.js';
import { heightAt, SPAWN } from '../src/world.js';

function visit(ride, point, dt = 0.5) {
  return ride.update(point, dt);
}

test('the saved star unlocks the three ordered flags and a single first-finish reward', () => {
  const progress = {};
  let ride = createFarmRide(progress);
  assert.equal(visit(ride, FARM_CHECKPOINTS[0]), undefined);
  assert.equal(visit(ride, FARM_STAR), 'star');
  ride = createFarmRide(progress);
  assert.equal(visit(ride, FARM_CHECKPOINTS[2]), undefined);
  assert.equal(visit(ride, FARM_CHECKPOINTS[0]), 'gate');
  assert.equal(visit(ride, FARM_CHECKPOINTS[1]), 'gate');
  assert.equal(visit(ride, FARM_CHECKPOINTS[2]), 'reward');
  assert.equal(ride.result, null);
  assert.equal(visit(ride, FARM_CHECKPOINTS[2]), undefined);
  assert.equal(createFarmRide(progress).stage, 'done');
  assert.deepEqual(progress, { star: true, complete: true });
});

test('replay starts at the start marker and stores only a faster personal best', () => {
  const progress = { star: true, complete: true };
  const ride = createFarmRide(progress);
  function replay(secondsPerGate) {
    ride.replay();
    assert.equal(ride.result, null);
    visit(ride, FARM_CHECKPOINTS[0], 10);
    assert.equal(ride.elapsed, 0);
    assert.equal(visit(ride, FARM_STAR), 'go');
    visit(ride, FARM_CHECKPOINTS[0], secondsPerGate);
    visit(ride, FARM_CHECKPOINTS[1], secondsPerGate);
    return visit(ride, FARM_CHECKPOINTS[2], secondsPerGate);
  }
  assert.equal(replay(3), 'record');
  assert.equal(progress.bestMs, 9000);
  assert.deepEqual(ride.result, { ms: 9000, newBest: true });
  assert.equal(replay(4), 'finish');
  assert.equal(progress.bestMs, 9000);
  assert.deepEqual(ride.result, { ms: 12000, newBest: false });
  assert.equal(replay(3), 'finish');
  assert.deepEqual(ride.result, { ms: 9000, newBest: false });
  assert.equal(replay(2), 'record');
  assert.equal(progress.bestMs, 6000);
  ride.replay();
  visit(ride, FARM_STAR);
  visit(ride, FARM_CHECKPOINTS[0]);
  ride.reset();
  assert.equal(ride.stage, 'done');
  assert.equal(ride.elapsed, 0);
  assert.equal(ride.result, null);
  assert.equal(progress.bestMs, 6000);
});

test('the full route from spawn stays on dry land', () => {
  const route = [SPAWN.land, FARM_STAR, ...FARM_CHECKPOINTS];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    for (let step = 0; step <= 100; step++) {
      const x = a.x + (b.x - a.x) * step / 100;
      const z = a.z + (b.z - a.z) * step / 100;
      assert.ok(heightAt(x, z) > 0.4, `Route crosses water at ${x}, ${z}`);
    }
  }
});
