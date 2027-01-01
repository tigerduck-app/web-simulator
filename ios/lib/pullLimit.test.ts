import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notePull, pullWaits } from './pullLimit.ts';

test('five refreshes start within 30 seconds, and the next one waits for the first to be that old', () => {
  for (const at of [0, 1000, 2000, 3000, 4000]) {
    assert.equal(pullWaits(at), 0);
    notePull(at);
  }
  assert.equal(pullWaits(5000), 25_000);
  assert.equal(pullWaits(29_999), 1);
  assert.equal(pullWaits(30_000), 0);
  notePull(30_000);
  assert.equal(pullWaits(30_500), 500);
});
