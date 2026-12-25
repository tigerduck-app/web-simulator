import assert from 'node:assert/strict';
import { test } from 'node:test';
import { awayFrom } from './nearby.ts';

test('a point is as far from a box as from its nearest side or corner', () => {
  const box = { left: 100, top: 200, right: 144, bottom: 220 };
  assert.equal(awayFrom(box, 120, 210), 0);
  assert.equal(awayFrom(box, 85, 210), 15);
  assert.equal(awayFrom(box, 120, 232), 12);
  assert.equal(awayFrom(box, 97, 196), 5);
});
