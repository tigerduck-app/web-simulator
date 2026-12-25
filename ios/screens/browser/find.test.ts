import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesIn } from './find.ts';

test('finds text and expressions as the app does', () => {
  assert.deepEqual(matchesIn(['Course Search', 'search'], 'SEARCH', 'plain'), [{ text: 0, start: 7, end: 13 }, { text: 1, start: 0, end: 6 }]);
  assert.equal(matchesIn(['a  b'], 'a b', 'plain').length, 1);
  assert.equal(matchesIn(['a.b'], '.', 'plain').length, 1);
  assert.equal(matchesIn(['abc'], '(', 'regex').length, 0);
  assert.equal(matchesIn(['abc'], 'x*', 'regex').length, 0);
});
