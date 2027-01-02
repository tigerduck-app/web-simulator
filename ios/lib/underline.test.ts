import assert from 'node:assert/strict';
import test from 'node:test';
import { underline } from './underline.ts';

test('a line lies where the app has it', () => {
  // As measured in v4.3.2's class table, at each size of the names.
  for (const [text, size, spread, under, rows] of [
    ['Marketing', 6.16, 2, 2, 4], ['Marketing', 9.24, 3, 3, 6], ['Marketing', 10.5, 2, 3, 5], ['Marketing', 13, 3, 4, 7], ['Marketing', 17.25, 2, 5, 7],
    ['行銷資料', 6.16, 2, 2, 4], ['行銷資料', 9.24, 2, 3, 5], ['行銷資料', 12.32, 2, 3, 5], ['行銷資料', 18.48, 2, 5, 6], ['行銷資料', 24.64, 2, 4, 5],
  ] as const) assert.deepEqual(underline(text, size, 600, spread), { under, rows }, `${text} ${size}`);
  // One letter of SF brings SF's line.
  assert.deepEqual(underline('行銷 1', 24.64, 600, 2), underline('Marketing', 24.64, 600, 2));
});
