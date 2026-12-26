import assert from 'node:assert/strict';
import test from 'node:test';
import { edit, entriesOf, finish, recipientsOf, remove, split, type } from './recipients.ts';

test('a comma ends a recipient but in a name, and a space only one that has its address', () => {
  assert.deepEqual(split('"Wang, Ming" <a@b.tw>; c@d.tw,'), ['"Wang, Ming" <a@b.tw>', ' c@d.tw', '']);
  assert.deepEqual(split('Ming <a@b.tw> c@d.tw e', true), ['Ming <a@b.tw>', 'c@d.tw', 'e']);
  assert.deepEqual(split('a@b.tw c', true), ['a@b.tw', 'c']);
});

test('what is still being typed counts, where it stands', () => {
  const field = type(recipientsOf(['a@b.tw', 'c@d.tw']), 'e@f.tw');
  assert.deepEqual(entriesOf(field), ['a@b.tw', 'c@d.tw', 'e@f.tw']);
  const again = edit(field, field.tokens[0].id);
  assert.deepEqual([again.typed, again.at, entriesOf(again)], ['a@b.tw', 0, ['a@b.tw', 'c@d.tw', 'e@f.tw']]);
  assert.deepEqual(finish(type(again, 'x@y.tw')).tokens.map(({ text }) => text), ['x@y.tw', 'c@d.tw', 'e@f.tw']);
});

test('two that read the same are two', () => {
  const field = type(recipientsOf([]), 'a@b.tw,a@b.tw,');
  assert.equal(new Set(field.tokens.map(({ id }) => id)).size, 2);
  const one = remove(field, field.tokens[0].id);
  assert.deepEqual([entriesOf(one), one.at], [['a@b.tw'], 1]);
  // An id is not given twice.
  assert.equal(type(one, 'c@d.tw,').tokens.at(-1)!.id, 2);
});
