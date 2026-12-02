import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlightCourse, FLIGHT_RINGS, FLIGHT_RING_RADIUS, FLIGHT_START, SKY_CHALLENGE_ROUTE } from '../src/flight-course.js';
import { heightAt } from '../src/world.js';

function cross(course, ring, { height = 0, lateral = 0, flying = true } = {}) {
  const nx = Math.sin(ring.yaw);
  const nz = Math.cos(ring.yaw);
  const x = ring.x + nz * lateral;
  const z = ring.z - nx * lateral;
  const y = ring.y + height;
  return course.update({ x: x + nx, y, z: z + nz, flying }, 0.5, { x: x - nx, y, z: z - nz });
}

test('flight needs the airborne beacon and an ordered crossing inside each ring', () => {
  const progress = {};
  const course = createFlightCourse(progress);
  assert.equal(course.update({ ...FLIGHT_START, flying: false }, 0.5), undefined);
  assert.equal(course.update({ ...FLIGHT_START, y: 3, flying: true }, 0.5), undefined);
  assert.equal(course.update({ ...FLIGHT_START, flying: true }, 0.5), 'star');
  assert.equal(cross(course, FLIGHT_RINGS[1]), undefined);
  const first = FLIGHT_RINGS[0];
  assert.equal(course.update({ ...first, flying: true }, 0.5, first), undefined);
  assert.equal(cross(course, first, { height: -FLIGHT_RING_RADIUS - 1 }), undefined);
  assert.equal(cross(course, first, { height: FLIGHT_RING_RADIUS + 1 }), undefined);
  assert.equal(cross(course, first, { lateral: FLIGHT_RING_RADIUS + 1 }), undefined);
  assert.equal(cross(course, first, { flying: false }), undefined);
  assert.equal(cross(course, first), 'gate');
  assert.equal(cross(course, FLIGHT_RINGS[1]), 'gate');
  assert.equal(cross(course, FLIGHT_RINGS[2]), 'reward');
  assert.deepEqual(progress, { star: true, complete: true });
  const replay = createFlightCourse(progress);
  replay.replay();
  assert.equal(replay.update({ ...FLIGHT_START, flying: true }, 10), 'go');
  assert.equal(replay.elapsed, 0);
  FLIGHT_RINGS.forEach((ring) => cross(replay, ring));
  assert.equal(progress.bestMs, 1500);
});

test('the flight path stays above the terrain between every ring', () => {
  for (const { start, rings, radius } of [{ start: FLIGHT_START, rings: FLIGHT_RINGS, radius: FLIGHT_RING_RADIUS }, SKY_CHALLENGE_ROUTE]) {
    const route = [start, ...rings, start];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      for (let sample = 0; sample <= 100; sample++) {
        const f = sample / 100;
        const x = a.x + (b.x - a.x) * f;
        const z = a.z + (b.z - a.z) * f;
        const y = a.y + (b.y - a.y) * f;
        assert.ok(y - Math.max(0, heightAt(x, z)) > radius, `Low clearance at ${x}, ${z}`);
      }
    }
  }
});

test('the cloud course requires all five narrower rings and keeps its own record', () => {
  const beginner = { star: true, complete: true, bestMs: 2800 };
  const beginnerCourse = createFlightCourse(beginner);
  const progress = {};
  const course = createFlightCourse(progress, SKY_CHALLENGE_ROUTE);
  const { start, rings, radius } = SKY_CHALLENGE_ROUTE;
  assert.equal(course.update({ ...start, flying: true }, 1), 'star');
  assert.equal(cross(course, rings[1]), undefined);
  assert.equal(cross(course, rings[0], { lateral: radius + 0.1 }), undefined);
  for (const ring of rings.slice(0, -1)) assert.equal(cross(course, ring), 'gate');
  assert.equal(cross(course, rings.at(-1)), 'reward');
  assert.equal(progress.bestMs, undefined);
  course.replay();
  assert.equal(course.update({ ...start, flying: true }, 1), 'go');
  for (const ring of rings.slice(0, -1)) assert.equal(cross(course, ring), 'gate');
  assert.equal(cross(course, rings.at(-1)), 'record');
  assert.equal(progress.bestMs, 2500);
  assert.equal(beginnerCourse.stage, 'done');
  assert.equal(beginner.bestMs, 2800);
});
