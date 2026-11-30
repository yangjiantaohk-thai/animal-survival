import { createCourse } from './adventure-course.js';

export const FLIGHT_START = { x: 0, y: 13, z: 14 };
export const FLIGHT_RING_RADIUS = 4;
export const FLIGHT_RINGS = [
  { x: -10, y: 12, z: 29 },
  { x: -25, y: 17, z: 40 },
  { x: -42, y: 13, z: 44 },
].map((point, index, points) => {
  const previous = points[index - 1] || FLIGHT_START;
  return { ...point, yaw: Math.atan2(point.x - previous.x, point.z - previous.z) };
});

export function createFlightCourse(progress) {
  return createCourse(progress, FLIGHT_START, FLIGHT_RINGS, (target, player, previous) => {
    if (!player.flying) return false;
    if (target === FLIGHT_START) {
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
    return Math.hypot(x - target.x, y - target.y, z - target.z) <= FLIGHT_RING_RADIUS;
  });
}
