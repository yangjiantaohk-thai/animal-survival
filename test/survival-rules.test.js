import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_LIVES, applyDeathPenalty, hungerAndThirstRate, isRelaxedExploration } from '../src/survival-rules.js';

test('older saves default to survival and friend rooms always use survival', () => {
  assert.equal(isRelaxedExploration(undefined, false), false);
  assert.equal(isRelaxedExploration('survival', false), false);
  assert.equal(isRelaxedExploration('relaxed', false), true);
  assert.equal(isRelaxedExploration('relaxed', true), false);
  assert.equal(hungerAndThirstRate(false, false), 1);
  assert.equal(hungerAndThirstRate(true, false), 0.35);
  assert.equal(hungerAndThirstRate(false, true), 0.25);
  assert.equal(hungerAndThirstRate(true, true), 0.25);
});

test('relaxed exploration preserves the last life, level, XP, and discoveries after failure', () => {
  const animal = { lives: 1, level: 6, xp: 42, homes: { grassland: true }, worlds: ['grassland', 'snow'] };
  const before = structuredClone(animal);
  assert.equal(applyDeathPenalty(animal, true), false);
  assert.deepEqual(animal, before);
});

test('survival uses a life and still resets level and XP when the last life is spent', () => {
  const homes = { grassland: true };
  const animal = { lives: 2, level: 6, xp: 42, homes };
  assert.equal(applyDeathPenalty(animal, false), false);
  assert.deepEqual(animal, { lives: 1, level: 6, xp: 42, homes });
  assert.equal(applyDeathPenalty(animal, false), true);
  assert.deepEqual(animal, { lives: MAX_LIVES, level: 1, xp: 0, homes });
});
