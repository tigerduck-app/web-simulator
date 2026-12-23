import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onto } from './onto.ts';

test('an item takes the place of the one it is dragged over, from either side', () => {
  assert.deepEqual(onto(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a']);
  assert.deepEqual(onto(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b']);
  assert.deepEqual(onto(['a', 'b', 'c'], 'a', 'b'), ['b', 'a', 'c']);
});
