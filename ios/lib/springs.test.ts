import assert from 'node:assert/strict';
import { test } from 'node:test';
import { motionValue } from 'motion/react';
import { SPRINGS, animateTo } from './springs.ts';

test('is there at once where there is no way to go', () => {
  let over = 0;
  void animateTo(motionValue(1), 1, { ...SPRINGS.card, onComplete: () => { over += 1; } });
  assert.equal(over, 1);
});
