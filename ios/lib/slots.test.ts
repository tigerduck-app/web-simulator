import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onto, targetOf, wayOf, withinRow, type Slot } from './slots.ts';

test('an item takes the place of the one it is dragged over, from either side', () => {
  assert.deepEqual(onto(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a']);
  assert.deepEqual(onto(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b']);
  assert.deepEqual(onto(['a', 'b', 'c'], 'a', 'b'), ['b', 'a', 'c']);
});

/** Three items of a row, 10 apart. */
const row: Slot[] = [[0, 40], [50, 80], [140, 60]].map(([left, width]) => ({ left, width, top: 0, height: 30 }));

test('a held item takes the slot whose near edge its middle has passed', () => {
  const at = (index: number, x: number) => targetOf('row', row, index, { x, y: 0 });
  assert.deepEqual([at(0, 30), at(0, 31), at(0, 120), at(0, 121)], [0, 1, 1, 2]);
  assert.deepEqual([at(2, -40), at(2, -41), at(2, -131)], [2, 1, 0]);
});

test('the others make room, and the item lands where they have left it', () => {
  const ways = (index: number, target: number) => row.map((_, place) => wayOf('row', row, index, target, place).x);
  assert.deepEqual(ways(0, 2), [160, -50, -50]);
  assert.deepEqual(ways(2, 0), [70, 70, -140]);
  assert.deepEqual(ways(1, 1), [0, 0, 0]);
  // What they make of the row is the new order, still 10 apart.
  assert.deepEqual(row.map(({ left }, place) => left + ways(0, 2)[place]), [160, 0, 90]);
});

test('a cell of a grid takes the nearest slot, and the others move up cell by cell', () => {
  const grid: Slot[] = [[0, 0], [100, 0], [0, 50], [100, 50]].map(([left, top]) => ({ left, top, width: 90, height: 40 }));
  assert.equal(targetOf('grid', grid, 0, { x: 20, y: 30 }), 2);
  assert.deepEqual(grid.map((_, place) => wayOf('grid', grid, 0, 2, place)), [{ x: 0, y: 50 }, { x: -100, y: 0 }, { x: 100, y: -50 }, { x: 0, y: 0 }]);
});

test('a row lets its items a little past its ends', () => {
  assert.deepEqual([withinRow(row, 1, -500), withinRow(row, 1, 20), withinRow(row, 1, 500)], [-58, 20, 78]);
});
