import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyOf, linesOf, placedBy, stepped } from './people.ts';

const first = linesOf([{ id: 'classmate', placement: 'rotation' }, { id: 'penPal', placement: 'rotation' }]);
const keys = (lines: ReturnType<typeof linesOf>) => lines.map(keyOf).join(' ');

test('lists who stands where, the student first', () => {
  assert.equal(keys(first), 'rotation own classmate penPal menu other');
  assert.deepEqual(placedBy(first), [{ id: 'classmate', placement: 'rotation' }, { id: 'penPal', placement: 'rotation' }]);
});

test('takes a row past others and past a heading, but never before the student', () => {
  assert.equal(stepped(first, 2, -1), undefined);
  const down = stepped(first, 3, 1)!;
  assert.equal(keys(down), 'rotation own classmate menu penPal other');
  assert.deepEqual(placedBy(down)[1], { id: 'penPal', placement: 'menu' });
  assert.deepEqual(placedBy(stepped(down, 4, 1)!)[1], { id: 'penPal', placement: 'other' });
  assert.equal(stepped(stepped(down, 4, 1)!, 5, 1), undefined);
});
