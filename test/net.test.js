import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, cleanNickname, isRoomCode, makeRoomCode } from '../src/net.js';

test('room codes are child-readable and harder to guess', () => {
  for (let i = 0; i < 100; i += 1) {
    const code = makeRoomCode();
    assert.match(code, /^[A-Z]+-\d{6}$/);
    assert.equal(isRoomCode(code), true);
  }
});

test('room codes are normalized and validated', () => {
  assert.equal(cleanCode(' tiger-123456! '), 'TIGER-123456');
  assert.equal(isRoomCode('TIGER-1234'), false);
  assert.equal(isRoomCode('TIGER-123456'), true);
});

test('nicknames strip markup, controls, and extra whitespace', () => {
  assert.equal(cleanNickname('  <b>Li\n Ming</b>  '), 'Li Ming');
  assert.equal(cleanNickname('abcdefghijklmnop'), 'abcdefghijkl');
});
