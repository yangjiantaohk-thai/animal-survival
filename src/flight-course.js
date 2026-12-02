import { createCourse } from './adventure-course.js';

export const FLIGHT_START = { x: 0, y: 13, z: 14 };
export const FLIGHT_RING_RADIUS = 4;
export const SKY_CHALLENGE_START = { x: 0, y: 15, z: 14 };
export const SKY_CHALLENGE_RADIUS = 3.4;

function faceIncomingLeg(start, points) {
  return points.map((point, index) => {
    const previous = points[index - 1] || start;
    return { ...point, yaw: Math.atan2(point.x - previous.x, point.z - previous.z) };
  });
}

export const FLIGHT_RINGS = faceIncomingLeg(FLIGHT_START, [
  { x: -10, y: 12, z: 29 },
  { x: -25, y: 17, z: 40 },
  { x: -42, y: 13, z: 44 },
]);

export const SKY_CHALLENGE_RINGS = faceIncomingLeg(SKY_CHALLENGE_START, [
  { x: 12, y: 22, z: 33 },
  { x: 0, y: 31, z: 53 },
  { x: -17, y: 19, z: 62 },
  { x: -41, y: 25, z: 75 },
  { x: -62, y: 15, z: 70 },
]);

export const FLIGHT_ROUTE = { start: FLIGHT_START, rings: FLIGHT_RINGS, radius: FLIGHT_RING_RADIUS };
export const SKY_CHALLENGE_ROUTE = { start: SKY_CHALLENGE_START, rings: SKY_CHALLENGE_RINGS, radius: SKY_CHALLENGE_RADIUS };

export function createFlightCourse(progress, { start, rings, radius } = FLIGHT_ROUTE) {
  return createCourse(progress, start, rings, (target, player, previous) => {
    if (!player.flying) return false;
    if (target === start) {
      // The launch beacon is forgiving so a beginner can approach from any direction.
      return Math.hypot(player.x - target.x, player.y - target.y, player.z - target.z) <= FLIGHT_RING_RADIUS;
    }
    if (!previous) return false;
    const nx = Math.sin(target.yaw);
    const nz = Math.cos(target.yaw);
    const side = (point) => (point.x - target.x) * nx + (point.z - target.z) * nz;
    const before = side(previous);
    const after = side(player);
    if ((before < 0) === (after < 0)) return false;
    const fraction = before / (before - after);
    const x = previous.x + (player.x - previous.x) * fraction;
    const y = previous.y + (player.y - previous.y) * fraction;
    const z = previous.z + (player.z - previous.z) * fraction;
    return Math.hypot(x - target.x, y - target.y, z - target.z) <= radius;
  });
}
