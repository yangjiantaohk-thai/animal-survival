import assert from 'node:assert/strict';
import test from 'node:test';
import { fillQuestBoard, prepareQuestBoard, questMatches, recommendedQuest } from '../src/quests.js';

const SPECIES = { fish: { type: 'water' }, rabbit: { type: 'land' } };
const base = {
  type: 'land', SPECIES, worldNpcs: Object.keys(SPECIES), level: 1, homeFound: false,
  zonesLeft: 3, treasuresLeft: 3, hunger: 85, thirst: 85, homeDistance: 80,
};
const quest = (k, p = 0, n = 2, sp) => ({ k, p, n, sp, coins: 10, xp: 10 });

test('a recommendation responds to needs, a nearby home, and the animal’s movement', () => {
  const sprint = quest('sprint');
  const eat = quest('eat');
  const drink = quest('drink');
  const home = quest('home');
  const board = [eat, drink, home, sprint];
  assert.equal(recommendedQuest(board, base), sprint);
  assert.equal(recommendedQuest(board, { ...base, homeDistance: 18 }), home);
  assert.equal(recommendedQuest(board, { ...base, hunger: 32 }), eat);
  assert.equal(recommendedQuest(board, { ...base, thirst: 32 }), drink);
  assert.equal(recommendedQuest(fillQuestBoard([], { ...base, type: 'water' }), { ...base, type: 'water' }).k, 'swim');
});

test('legacy tasks move once, compatible progress survives, and boards stay separate', () => {
  const swim = quest('swim', 15, 200);
  const drink = quest('drink', 1, 2);
  const stars = quest('treasure', 1, 3);
  const save = { quests: { plains: [swim, drink, stars] } };
  const water = prepareQuestBoard(save, 'plains', { ...base, type: 'water' });
  assert.equal(water.length, 3);
  assert.ok(water.includes(swim));
  assert.ok(water.every((q) => !['drink', 'treasure', 'discover', 'fly', 'sprint'].includes(q.k)));
  const land = prepareQuestBoard(save, 'plains', { ...base, treasuresLeft: 1 });
  assert.ok(land.includes(drink));
  assert.ok(land.includes(stars));
  assert.equal(stars.n, 2);
  assert.equal(stars.p, 1);
  assert.deepEqual(save.quests.plains, []);
  swim.p = 30;
  assert.equal(prepareQuestBoard(save, 'plains', { ...base, type: 'water' }).find((q) => q.k === 'swim').p, 30);
  assert.notEqual(prepareQuestBoard(save, 'snow', base), land);
});

test('exhausted goals are replaced and aquatic hunting only counts aquatic prey', () => {
  const board = [quest('treasure'), quest('discover'), quest('level')];
  const save = { questBoards: { plains: { land: board } } };
  prepareQuestBoard(save, 'plains', { ...base, level: 30, zonesLeft: 0, treasuresLeft: 0 });
  assert.equal(new Set(board.map((q) => q.k)).size, 3);
  assert.ok(board.every((q) => !['treasure', 'discover', 'level'].includes(q.k)));
  const hunt = quest('huntAny');
  assert.equal(questMatches(hunt, 'huntAny', 'rabbit', 'water', SPECIES), false);
  assert.equal(questMatches(hunt, 'huntAny', 'fish', 'water', SPECIES), true);
  assert.equal(questMatches(hunt, 'huntAny', 'rabbit', 'land', SPECIES), true);
});
