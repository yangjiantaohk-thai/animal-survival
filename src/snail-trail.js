import { createCourse } from './adventure-course.js';

// Short meadow circuit between the spawn and the pasture fence.
export const DEW_START = { x: 24, z: 5 };
export const DEW_DROPS = [
  { x: 31, z: 1 },
  { x: 42, z: 0 },
  { x: 49, z: -8 },
];

export function createDewTrail(progress) {
  return createCourse(progress, DEW_START, DEW_DROPS, (target, player) => {
    const radius = target === DEW_START ? 2.8 : 2;
    return Math.hypot(player.x - target.x, player.z - target.z) <= radius;
  }, { timedReplay: false, saveGates: true });
}
