import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimate, twoPlaces, type Graded } from './gpa.ts';

const course = (code: string, credits: number, grade: string, status = 'graded'): Graded => ({ code, credits, grade, status });

test('a term is estimated from the grades set by hand, by credits', () => {
  const now = [course('a', 3, '', 'pending'), course('b', 1, '', 'pending'), course('c', 2, '', 'pending'), course('d', 0, '', 'passed')];
  const before = [course('e', 4, 'B')];
  const trend = estimate(now, [...before, ...now], { a: 'A', b: 'E' })!;
  assert.deepEqual(trend.semester, { gpa: 3, estimated: true });
  assert.deepEqual(trend.cumulative, { gpa: 3, estimated: true });
  assert.equal(estimate(now, before, {}), null);
  assert.equal(estimate(now, before, { a: 'withdrew' }), null);
});

test('halves go to the even figure, as in the app', () => {
  assert.deepEqual([3.625, 3.375, 3.875, 3.125, 11 / 3].map(twoPlaces), ['3.62', '3.38', '3.88', '3.12', '3.67']);
});
