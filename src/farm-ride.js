// The approach stays south of the paddock, then turns past the windmill.
export const FARM_STAR = { x: 25, z: -13 };
export const FARM_CHECKPOINTS = [
  { x: 62, z: -13 },
  { x: 77, z: -28 },
  { x: 73, z: -47 },
];
export const FARM_GATE_RADIUS = 3.2;

export function createFarmRide(progress = {}) {
  let stage;
  let gate;
  let elapsed;
  let timed;

  function reset() {
    stage = progress.complete ? 'done' : progress.star ? 'course' : 'star';
    gate = 0;
    elapsed = 0;
    timed = false;
  }
  reset();

  return {
    reset,
    get stage() { return stage; },
    get gate() { return gate; },
    get elapsed() { return elapsed; },
    get timed() { return timed; },
    get target() {
      if (stage === 'star' || stage === 'ready') return FARM_STAR;
      if (stage === 'course') return FARM_CHECKPOINTS[gate];
      return null;
    },
    replay() {
      if (stage !== 'done') return;
      reset();
      timed = true;
      stage = 'ready';
    },
    update(x, z, dt) {
      if (stage === 'course' && timed) elapsed += dt;
      const target = this.target;
      if (!target || Math.hypot(x - target.x, z - target.z) > FARM_GATE_RADIUS) return;
      if (stage === 'star' || stage === 'ready') {
        stage = 'course';
        if (timed) return 'go';
        progress.star = true;
        return 'star';
      }
      gate++;
      if (gate < FARM_CHECKPOINTS.length) return 'gate';
      stage = 'done';
      progress.complete = true;
      if (!timed) return 'reward';
      const ms = Math.max(1, Math.round(elapsed * 1000));
      if (progress.bestMs && progress.bestMs <= ms) return 'finish';
      progress.bestMs = ms;
      return 'record';
    },
  };
}
