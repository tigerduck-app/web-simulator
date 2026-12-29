import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeOf } from './textChange.ts';

test('finds what of a text changes', () => {
  assert.deepEqual(changeOf('3.85', '3.59'), [2, 4, 4]);
  assert.deepEqual(changeOf('3.57', '3.87'), [2, 3, 3]);
  assert.deepEqual(changeOf('8', '14'), [0, 1, 2]);
  assert.deepEqual(changeOf('GPA (113-Fall)', 'GPA (113-Spring)'), [9, 13, 15]);
  assert.deepEqual(changeOf('11', '1'), [1, 2, 1]);
  assert.deepEqual(changeOf('12', '12'), [2, 2, 2]);
});
