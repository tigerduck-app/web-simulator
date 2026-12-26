import assert from 'node:assert/strict';
import test from 'node:test';
import { qrCells } from './qr.ts';

/** The mask that a code names beside its upper left mark. */
const maskOf = (cells: boolean[][]) => [2, 3, 4].reduce((sum, c) => sum * 2 + Number(cells[8][c]), 0) ^ 0b101;

test("the demo account's pen pal code has the app's mask and size", () => {
  const cells = qrCells(`HTTPS://SHARE.TIGERDUCK.APP/PENPAL/${'0'.repeat(26)}`, 'H');
  assert.equal(cells.length, 37);
  assert.equal(maskOf(cells), 1);
});
