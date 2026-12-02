// Shares ordered checkpoints, first completion, and local records across adventures.
export function createCourse(progress, start, checkpoints, reached, { timedReplay = true, saveGates = false } = {}) {
  let stage;
  let gate;
  let elapsed;
  let timed;
  let result;

  function reset() {
    stage = progress.complete ? 'done' : progress.star ? 'course' : 'star';
    gate = stage === 'course' && saveGates && Number.isInteger(progress.gates)
      ? Math.max(0, Math.min(progress.gates, checkpoints.length - 1)) : 0;
    elapsed = 0;
    timed = false;
    result = null;
  }
  reset();

  function currentTarget() {
    if (stage === 'star' || stage === 'ready') return start;
    if (stage === 'course') return checkpoints[gate];
    return null;
  }

  return {
    reset,
    get stage() { return stage; },
    get gate() { return gate; },
    get elapsed() { return elapsed; },
    get timed() { return timed; },
    get result() { return result; },
    get target() { return currentTarget(); },
    replay() {
      if (stage !== 'done') return;
      reset();
      timed = timedReplay;
      stage = 'ready';
    },
    update(player, dt, previous) {
      if (stage === 'course' && timed) elapsed += dt;
      const target = currentTarget();
      if (!target || !reached(target, player, previous)) return;
      if (stage === 'ready') {
        stage = 'course';
        return 'go';
      }
      if (stage === 'star') {
        stage = 'course';
        progress.star = true;
        return 'star';
      }
      gate++;
      if (saveGates && !progress.complete) progress.gates = gate;
      if (gate < checkpoints.length) return 'gate';
      stage = 'done';
      const firstFinish = !progress.complete;
      progress.complete = true;
      if (!timed) return firstFinish ? 'reward' : 'complete';
      const ms = Math.max(1, Math.round(elapsed * 1000));
      const newBest = !progress.bestMs || ms < progress.bestMs;
      result = { ms, newBest };
      if (newBest) progress.bestMs = ms;
      return newBest ? 'record' : 'finish';
    },
  };
}
