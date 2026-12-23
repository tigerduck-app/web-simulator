import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monotone, ticks } from './chart.ts';

test('the axis marks are round and inside the range', () => {
  assert.deepEqual(ticks(3.27, 4.19), [3.4, 3.6, 3.8, 4]);
  assert.deepEqual(ticks(0, 4), [0, 1, 2, 3, 4]);
});

test('the line stays flat at a peak', () => {
  // Both handles beside the middle point keep its height.
  const path = monotone([{ x: 0, y: 0 }, { x: 3, y: 3 }, { x: 6, y: 0 }]);
  assert.match(path, /C1,1\.5,2,3,3,3C4,3,/);
});
