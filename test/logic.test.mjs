// Same cases as the Android unit tests (TagLogicTest.kt). Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TagLogic, leaderboard, profileFor, formatToPar } from '../js/logic.js';

const s = (id, score) => ({ playerId: id, playerName: id, score });

test('best score takes lowest tag in pile', () => {
  const r = TagLogic.redistribute({ a: 3, b: 7, c: 12, d: 1 }, [s('a', 60), s('b', 55), s('c', 58)], false);
  assert.equal(r.newTags.b, 3); assert.equal(r.newTags.c, 7); assert.equal(r.newTags.a, 12); assert.equal(r.newTags.d, 1);
});
test('tie goes to lower incoming tag', () => {
  const r = TagLogic.redistribute({ a: 9, b: 4 }, [s('a', 54), s('b', 54)], false);
  assert.equal(r.newTags.b, 4); assert.equal(r.newTags.a, 9);
});
test('untagged buy in with next numbers', () => {
  const r = TagLogic.redistribute({ a: 1, b: 2 }, [s('a', 60), s('new', 50)], true);
  assert.equal(r.newTags.new, 1); assert.equal(r.newTags.a, 3); assert.equal(r.newTags.b, 2);
});
test('untagged skipped when not included', () => {
  const r = TagLogic.redistribute({ a: 1 }, [s('a', 60), s('new', 50)], false);
  assert.equal(r.newTags.a, 1); assert.equal(r.newTags.new, undefined);
});
test('revert restores original', () => {
  const cur = { a: 1, b: 2 };
  const r = TagLogic.redistribute(cur, [s('a', 60), s('b', 50), s('c', 40)], true);
  assert.deepEqual(TagLogic.revert(r.newTags, r.changes), cur);
});
test('assign swaps with holder', () => {
  const m = TagLogic.assign({ a: 1, b: 2 }, 'b', 1);
  assert.equal(m.a, 2); assert.equal(m.b, 1);
});
test('challenger with higher tag wins and swaps', () => {
  const r = TagLogic.resolveChallenge({ c: 9, o: 2, x: 1 }, s('c', 50), s('o', 54));
  assert.equal(r.newTags.c, 2); assert.equal(r.newTags.o, 9); assert.equal(r.newTags.x, 1);
});
test('challenge tie keeps defender', () => {
  const r = TagLogic.resolveChallenge({ c: 9, o: 2 }, s('c', 54), s('o', 54));
  assert.equal(r.newTags.c, 9); assert.equal(r.newTags.o, 2);
});
test('untagged cannot settle challenge', () => {
  assert.throws(() => TagLogic.resolveChallenge({ o: 2 }, s('c', 40), s('o', 54)));
});
test('leaderboard averages to par and counts wins', () => {
  const rounds = [
    { par: 54, scores: [s('a', 50), s('b', 56)] },
    { par: 54, scores: [s('a', 55), s('b', 52)] },
  ];
  const lb = leaderboard(rounds, () => null, 'AVG');
  assert.equal(lb[0].playerId, 'a'); assert.equal(lb[0].avgToPar, -1.5); assert.equal(lb[0].wins, 1);
  assert.equal(formatToPar(lb[0].avgToPar), '-1.5'); assert.equal(formatToPar(0), 'E'); assert.equal(formatToPar(3), '+3');
});
test('profile counts challenges and best tag', () => {
  const ch = [{ challengerPlayerId: 'a', opponentPlayerId: 'b', status: 'completed', winnerPlayerId: 'a',
    challengerTagBefore: 5, challengerTagAfter: 2, opponentTagBefore: 2, opponentTagAfter: 5, groupId: 'g', groupName: 'G',
    opponentName: 'b', challengerName: 'a', completedAt: 2 }];
  const p = profileFor('a', [], ch, [{ id: 'g', tags: { a: 2 } }]);
  assert.equal(p.challengesWon, 1); assert.equal(p.bestTagEver, 2); assert.equal(p.history.length, 1); assert.equal(p.currentTags[0].tag, 2);
  const q = profileFor('b', [], ch, [{ id: 'g', tags: { b: 5 } }]);
  assert.equal(q.challengesLost, 1); assert.equal(q.bestTagEver, 2);
});
