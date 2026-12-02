import { createCourse } from './adventure-course.js';

// The meadow trail stays outside the farm and on the dry side of the lake.
export const SNAKE_START = { x: 15, z: 0 };
export const SNAKE_HIDEOUTS = [
  { x: 27, z: -11 },
  { x: 45, z: -7 },
  { x: 63, z: -10 },
];
export const SNAKE_SEARCH_RADIUS = 12;
export const SNAKE_REVEAL_RADIUS = 4.5;

export function createSnakeSearch(progress) {
  return createCourse(progress, SNAKE_START, SNAKE_HIDEOUTS, (target, player) => {
    const radius = target === SNAKE_START ? 2.8 : 1.8;
    return Math.hypot(player.x - target.x, player.z - target.z) <= radius;
  }, { timedReplay: false, saveGates: true });
}
