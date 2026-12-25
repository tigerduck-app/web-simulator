import assert from 'node:assert/strict';
import test from 'node:test';
import { placeMenu } from './place.ts';

const SCREEN = { width: 412, height: 915 };
const SIZE = { width: 190, height: 112 };

test('a menu opens under what it is of, from the same edge', () => {
  assert.deepEqual(placeMenu({ left: 16, top: 504, right: 396, bottom: 560 }, SIZE, SCREEN), { left: 16, top: 560, origin: [0.5, 0] });
});

test('one with no room to the right ends where its button does', () => {
  const { left, top, origin } = placeMenu({ left: 348, top: 40, right: 396, bottom: 88 }, SIZE, SCREEN);
  assert.deepEqual([left, top], [206, 88]);
  assert.ok(origin[0] > 0.8 && origin[1] === 0);
});

test('one with no room under it opens upwards, and grows out of its foot', () => {
  const { top, origin } = placeMenu({ left: 16, top: 755, right: 396, bottom: 811 }, SIZE, SCREEN);
  assert.equal(top, 755 - 112);
  assert.equal(origin[1], 1);
});

test('one with room on neither side stays clear of the edges of the screen', () => {
  assert.equal(placeMenu({ left: 0, top: 100, right: 412, bottom: 820 }, { width: 190, height: 400 }, SCREEN).top, 467);
  assert.equal(placeMenu({ left: 0, top: 460, right: 412, bottom: 500 }, { width: 190, height: 899 }, SCREEN).top, 8);
});
