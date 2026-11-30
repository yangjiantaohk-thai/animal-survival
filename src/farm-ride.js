import { createCourse } from './adventure-course.js';

// The approach stays south of the paddock, then turns past the windmill.
export const FARM_STAR = { x: 25, z: -13 };
export const FARM_CHECKPOINTS = [
  { x: 62, z: -13 },
  { x: 77, z: -28 },
  { x: 73, z: -47 },
];
export const FARM_GATE_RADIUS = 3.2;

export function createFarmRide(progress = {}) {
  return createCourse(progress, FARM_STAR, FARM_CHECKPOINTS,
    (target, player) => Math.hypot(player.x - target.x, player.z - target.z) <= FARM_GATE_RADIUS);
}
