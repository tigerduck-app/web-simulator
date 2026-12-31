import assert from 'node:assert/strict';
import test from 'node:test';
import { qrCells, roundedCode } from './qr.ts';

/** The mask that a code names beside its upper left mark. */
const maskOf = (cells: boolean[][]) => [2, 3, 4].reduce((sum, c) => sum * 2 + Number(cells[8][c]), 0) ^ 0b101;

test("the demo account's pen pal code has the app's mask and size", () => {
  const cells = qrCells(`HTTPS://SHARE.TIGERDUCK.APP/PENPAL/${'0'.repeat(26)}`, 'H');
  assert.equal(cells.length, 37);
  assert.equal(maskOf(cells), 6);
});

test('a larger code keeps its small marks and its version', () => {
  const cells = qrCells('A'.repeat(200), 'M');
  assert.equal(cells.length, 49);
  for (const [r, c] of [[6, 24], [24, 6], [24, 24], [24, 42], [42, 24], [42, 42]]) {
    for (let far = 0; far <= 2; far += 1) for (let by = -far; by <= far; by += 1) for (const [y, x] of [[-far, by], [far, by], [by, -far], [by, far]]) assert.equal(cells[r + y][c + x], far !== 1);
  }
  const version = Array.from({ length: 18 }, (_, i) => Number(cells[Math.floor(i / 3)][49 - 11 + (i % 3)])).reduceRight((sum, bit) => sum * 2 + bit, 0);
  assert.equal(version >> 12, 8);
});

test('a rounded code joins neighbours, leaves its marks to the rings and its middle to a picture', () => {
  const cells = Array.from({ length: 21 }, (_, row) => Array.from({ length: 21 }, (_, column) => (row === 10 && column > 6) || (row < 7 && column < 7)));
  const whole = roundedCode(cells, 21);
  // Fourteen modules in a row: each its own square, of which only the two ends have two round corners.
  assert.equal(whole.fill.match(/z/g)?.length, 14);
  assert.equal(whole.fill.match(/a0\.5/g)?.length, 4);
  assert.equal(whole.rings.match(/Z/g)?.length, 3);
  const holed = roundedCode(cells, 21, 0.24);
  assert.equal(holed.fill.match(/z/g)?.length, 9);
  assert.equal(holed.fill.match(/a0\.5/g)?.length, 8);
});
