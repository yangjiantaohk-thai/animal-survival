import assert from 'node:assert/strict';
import test from 'node:test';
import { FARM_FLAGS, findFarmFlags, readFarmFlagHunt, startFarmFlagHunt } from '../src/farm-flag-hunt.js';
import { heightAt } from '../src/world.js';

const host = 'a0123456789abcde';
const guest = 'b0123456789abcde';
const at = (id, index, y = 4) => ({ id, ...FARM_FLAGS[index], y });

test('friends share progress and the final flag requires a second finder', () => {
  const start = startFarmFlagHunt();
  const two = findFarmFlags(start, [at(host, 0), at(host, 2)], () => 4);
  assert.deepEqual(start.finders, [null, null, null]);
  assert.deepEqual(two.finders, [host, null, host]);
  assert.equal(findFarmFlags(two, [at(host, 1)], () => 4), two);
  const completed = findFarmFlags(two, [at(guest, 1)], () => 4);
  assert.deepEqual(completed.finders, [host, guest, host]);
  assert.equal(findFarmFlags(completed, [at(guest, 1)], () => 4), completed);
});

test('each flag is recorded once and requires approaching at ground height', () => {
  const start = startFarmFlagHunt();
  assert.equal(findFarmFlags(start, [at(guest, 0, 9)], () => 4), start);
  const first = findFarmFlags(start, [at(guest, 0), at(host, 0)], () => 4);
  assert.deepEqual(first.finders, [guest, null, null]);
  assert.equal(findFarmFlags(first, [at(host, 0)], () => 4), first);
  assert.ok(FARM_FLAGS.every(({ x, z }) => heightAt(x, z) > 0.4));
});

test('retained progress rejects malformed and impossible flag state', () => {
  assert.equal(readFarmFlagHunt({ finders: [host, guest] }), null);
  assert.equal(readFarmFlagHunt({ finders: [host, host, host] }), null);
  assert.equal(readFarmFlagHunt({ finders: [host, null, 'invalid'] }), null);
  assert.deepEqual(readFarmFlagHunt({ finders: [host, guest, null] }), { finders: [host, guest, null] });
});
