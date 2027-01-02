import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pulledOut, reachOf, resisted, sentOn, staysOpen } from './swipe.ts';

const mail = { room: 190, full: 402 };

test('a row that is held stands where the app has it', () => {
  // The finger's way and the row's, read from recordings.
  for (const [gone, out] of [[210, 185], [230, 205], [234, 209]]) assert.equal(resisted(pulledOut(gone, false), mail), out);
  assert.ok(pulledOut(120, true) < pulledOut(120, false));
  assert.equal(pulledOut(20, false), 0);
});

test('only a full swipe takes the first action', () => {
  assert.equal(reachOf(180, mail, 0), 'own');
  assert.equal(reachOf(209, mail, 0), 'beyond');
  assert.equal(reachOf(209, mail, 300), 'full');
  assert.equal(reachOf(218, mail, 0), 'full');
});

test('what is hard to undo takes a finger near the other edge, and the row then goes by itself', () => {
  const hard = { ...mail, hard: true };
  const from = (x: number, out: number, speed: number, open = 0) => reachOf(out, hard, speed, x + open - out);
  // The last place without and the first with it in the app's recordings, from a finger that came down at 385, at 300, and with an open row.
  assert.deepEqual([from(385, 309, 0), from(385, 317, 0)], ['beyond', 'full']);
  assert.deepEqual([from(385, 299, 245), from(385, 305, 245)], ['beyond', 'full']);
  assert.deepEqual([from(300, 243, 0), from(300, 237, 235), from(300, 242, 235)], ['beyond', 'beyond', 'full']);
  assert.deepEqual([from(200, 304, 285, 190), from(200, 313, 285, 190)], ['beyond', 'full']);
  assert.deepEqual([from(385, 358, 240, 190), from(385, 365, 240, 190)], ['beyond', 'full']);
  assert.equal(resisted(300, hard), 300);
  // Where the app's rows stood in the end.
  assert.ok(Math.abs(sentOn(344.7, hard, 302) - 385) < 1);
  assert.ok(Math.abs(sentOn(266.7, hard, 240) - 381) < 1);
  assert.ok(Math.abs(sentOn(299.7, { ...hard, full: 370 }, 247) - 355.3) < 1);
});

test('a row resists beyond what is free, and does not move to a side without buttons', () => {
  assert.ok(resisted(345, mail) < 250);
  assert.equal(resisted(80, { room: 0, full: 402 }), 0);
});

test('it stays open past half its buttons, or when thrown', () => {
  assert.ok(staysOpen(100, mail, 0));
  assert.ok(!staysOpen(90, mail, 0));
  assert.ok(staysOpen(40, mail, 500));
  assert.ok(!staysOpen(150, mail, -500));
});
