import { createCourse } from './adventure-course.js';

// Coordinates in Blue Mirror Lake, starting near the default Goldfish spawn.
export const TREASURE_BEACON = { x: 40, y: -2.2, z: 26 };
export const LAKE_PEARLS = [
  { x: 48, y: -3.4, z: 29 },
  { x: 57, y: -5.2, z: 35 },
  { x: 52, y: -3.5, z: 44 },
];
const REACH = 2;
export const DEPTH_TOLERANCE = 0.8;

export function createTreasureSwim(progress) {
  return createCourse(progress, TREASURE_BEACON, LAKE_PEARLS,
    (target, player) => player.inWater
      && Math.abs(player.y - target.y) <= DEPTH_TOLERANCE
      && Math.hypot(player.x - target.x, player.z - target.z) <= REACH);
}
