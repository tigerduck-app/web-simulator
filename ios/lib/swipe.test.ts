import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pulledOut, reachOf, resisted, staysOpen } from './swipe.ts';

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
  assert.equal(reachOf(300, { room: 190 }, 900), 'beyond');
});

test('a row resists beyond what is free, and does not move to a side without buttons', () => {
  assert.ok(resisted(345, mail) < 250);
  assert.equal(resisted(80, { room: 0, full: 402 }), 0);
  assert.equal(resisted(80, { room: 70 }), 72);
});

test('it stays open past half its buttons, or when thrown', () => {
  assert.ok(staysOpen(100, mail, 0));
  assert.ok(!staysOpen(90, mail, 0));
  assert.ok(staysOpen(40, mail, 500));
  assert.ok(!staysOpen(150, mail, -500));
});
