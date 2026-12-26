import assert from 'node:assert/strict';
import test from 'node:test';
import { FIRST, missingKinds, missingShortcuts, moved, slotAt, withShortcut } from './sections.ts';

test('a shortcut goes to the first section that holds some, which is made where there is none', () => {
  const one = withShortcut(FIRST, 'score', 'a');
  assert.deepEqual(one.map(({ id, kind, shortcuts }) => [id, kind, shortcuts]), [['today', 'today', []], ['assignments', 'assignments', []], ['a', 'quick', ['score']]]);
  assert.deepEqual(withShortcut(one, 'announcements', 'b').at(-1)!.shortcuts, ['score', 'announcements']);
  // One that Home has already is not added again.
  assert.equal(withShortcut(one, 'score', 'c'), one);
});

test('the dialog offers what Home lacks', () => {
  assert.deepEqual(missingKinds(FIRST), ['quick']);
  assert.deepEqual(missingShortcuts(withShortcut(FIRST, 'announcements', 'a')), ['emptyClassroom', 'score']);
});

test('what is moved takes the place of the one it passes', () => {
  assert.deepEqual(moved(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(moved(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
  const list = ['a'];
  assert.equal(moved(list, 0, 3), list);
});

test('a card changes its slot past half of the way, and keeps to the grid', () => {
  const pitch = { x: 196, y: 100 };
  assert.equal(slotAt(0, 3, 97, 0, pitch), 0);
  assert.equal(slotAt(0, 3, 99, 0, pitch), 1);
  assert.equal(slotAt(1, 3, 0, 60, pitch), 2);
  assert.equal(slotAt(2, 3, 500, -500, pitch), 1);
});
