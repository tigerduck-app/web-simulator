import assert from 'node:assert/strict';
import { test } from 'node:test';
import { termBefore } from '../../lib/terms.ts';
import { creditsOf, monotone, rangeOf, termsOf } from './scores.ts';

test('the demo transcript goes back over summers', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(termBefore), ['115-1', '114-2', '114-1', '113-2', '113-1']);
  const terms = termsOf('en');
  assert.deepEqual(terms.map(({ term }) => term), ['113-1', '113-2', '114-1', '114-2']);
  assert.equal(creditsOf(terms.flatMap(({ grades }) => grades)), 58);
});

test('the axis keeps some room around the points, and ends at the best grade', () => {
  assert.deepEqual(rangeOf([3, 3.5]).map((value) => value.toFixed(2)), ['2.70', '3.80']);
  assert.deepEqual(rangeOf([4.2, 4.3]).map((value) => value.toFixed(2)), ['3.90', '4.30']);
});

test('the line stays level at a turn', () => {
  assert.match(monotone([{ x: 0, y: 0 }, { x: 3, y: 6 }, { x: 6, y: 0 }]), /C1,2,2,6,3,6C4,6,5,2,6,0$/);
  assert.equal(monotone([{ x: 0, y: 0 }, { x: 3, y: 6 }]), 'M0,0L3,6');
});
