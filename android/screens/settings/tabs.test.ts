import assert from 'node:assert/strict';
import { test } from 'node:test';
import { available, canDrop, drop, tap, targetAt } from './tabs.ts';

const BAR = ['home', 'classTable', 'mail', 'library'] as const;

test('a new tab takes the place of the one it is let go on, and a tab of the bar moves there', () => {
  assert.deepEqual(drop(BAR, 'score', { tab: 'mail' }), ['home', 'classTable', 'score', 'library']);
  assert.deepEqual(drop(BAR, 'home', { tab: 'mail' }), ['classTable', 'mail', 'home', 'library']);
  assert.deepEqual(drop(BAR, 'library', { tab: 'home' }), ['library', 'home', 'classTable', 'mail']);
  assert.equal(drop(BAR, 'home', { tab: 'home' }), BAR);
});

test('the free place takes one while there is room, and the last tab stays', () => {
  assert.equal(canDrop(BAR, 'score', 'slot'), false);
  assert.deepEqual(drop(['home'], 'score', 'slot'), ['home', 'score']);
  assert.deepEqual(drop(BAR, 'home', 'grid'), ['classTable', 'mail', 'library']);
  assert.equal(canDrop(['home'], 'home', 'grid'), false);
  assert.equal(canDrop(BAR, 'score', 'grid'), false);
});

test('two taps do what a drag does', () => {
  assert.deepEqual(tap(BAR, undefined, 'score'), [BAR, 'score']);
  assert.deepEqual(tap(BAR, 'score', 'score'), [BAR]);
  assert.deepEqual(tap(BAR, 'score', 'home'), [['score', 'classTable', 'mail', 'library']]);
  assert.deepEqual(tap(BAR, 'home', 'score'), [['score', 'classTable', 'mail', 'library']]);
  assert.deepEqual(tap(BAR, 'score', 'calendar'), [BAR, 'calendar']);
  assert.deepEqual(available(['home', 'score']).includes('score'), false);
});

test('a finger is on the bar a little above it already', () => {
  const places = [{ target: 'slot' as const, left: 0, top: 800, right: 80, bottom: 880 }];
  assert.equal(targetAt({ x: 40, y: 780 }, places), 'slot');
  assert.equal(targetAt({ x: 40, y: 700 }, places), 'grid');
  assert.equal(targetAt({ x: 200, y: 850 }, places), undefined);
});
