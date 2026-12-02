export const FARM_FLAGS = [
  { x: 22, z: -14, color: 0xf57550 },
  { x: 49, z: -10, color: 0xf5bb48 },
  { x: 72, z: -19, color: 0x8466d7 },
];
export const FARM_FLAG_REWARD = 25;
export const isFarmFlagPlayer = (id) => typeof id === 'string' && /^[a-f0-9]{16}$/.test(id);

export function startFarmFlagHunt() {
  return { finders: FARM_FLAGS.map(() => null) };
}

export function readFarmFlagHunt(state) {
  const finders = state?.finders;
  if (!Array.isArray(finders) || finders.length !== FARM_FLAGS.length) return null;
  if (!finders.every((id) => id === null || isFarmFlagPlayer(id))) return null;
  if (finders.every((id) => id !== null && id === finders[0])) return null;
  return { finders };
}

export function findFarmFlags(state, players, heightAt) {
  const finders = [...state.finders];
  for (const [index, flag] of FARM_FLAGS.entries()) {
    if (finders[index]) continue;
    // If only one friend has participated, leave the final flag for someone else.
    const found = finders.filter(Boolean);
    const waitingFor = found.length === FARM_FLAGS.length - 1 && found.every((id) => id === found[0]) ? found[0] : null;
    const player = players.find((p) => p.id !== waitingFor
      && Math.hypot(p.x - flag.x, p.z - flag.z) <= 2.6
      && Math.abs(p.y - heightAt(flag.x, flag.z)) <= 2.1);
    if (player) finders[index] = player.id;
  }
  return finders.some((id, index) => id !== state.finders[index]) ? { finders } : state;
}
