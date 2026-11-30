export const MAX_LIVES = 10;

export function isRelaxedExploration(selectedMode, inRoom) {
  return selectedMode === 'relaxed' && !inRoom;
}

export function hungerAndThirstRate(relaxed, guidedAdventure) {
  if (guidedAdventure) return 0.25;
  return relaxed ? 0.35 : 1;
}

export function applyDeathPenalty(animal, relaxed) {
  if (relaxed) return false;
  animal.lives--;
  if (animal.lives > 0) return false;
  animal.level = 1;
  animal.xp = 0;
  animal.lives = MAX_LIVES;
  return true;
}
