import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { waysOf } from './browser.mjs';
import { readScreens } from './reference/screens.mjs';

test('every screen lies on one way, and each step of a way leads on from the one before', () => {
  const screens = readScreens(join(import.meta.dirname, 'screens'));
  const jobs = ['zh-light', 'en-dark'].flatMap((variant) => Object.entries(screens).map(([id, { steps }]) => ({ id, variant, steps })));
  const ways = waysOf(jobs);
  assert.deepEqual(new Set(ways.flat()), new Set(jobs));
  assert.equal(ways.flat().length, jobs.length);
  assert.ok(ways.length < jobs.length);
  for (const way of ways) {
    way.slice(1).forEach((job, i) => {
      assert.equal(job.variant, way[i].variant);
      assert.deepEqual(job.steps.slice(0, way[i].steps.length), way[i].steps);
    });
  }
});
