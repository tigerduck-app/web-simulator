import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shrinks } from './shrinks.ts';

test("the browser's bars go on a scroll down and come back on one up", () => {
  const after = (...offsets: number[]) => offsets.reduce(([small, from], to) => [shrinks(small as boolean, from as number, to), to] as const, [false, 0] as readonly [boolean, number])[0];
  assert.equal(after(20, 39), false, 'near the top');
  assert.equal(after(20, 41), true);
  assert.equal(after(38, 41, 44, 48), false, 'too slow');
  assert.equal(after(50, 47, 43.5, 40), true, 'jitter back');
  assert.equal(after(50, 45), false);
  assert.equal(after(50, 60, -5), false);
});
