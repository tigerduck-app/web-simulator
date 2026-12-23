import assert from 'node:assert/strict';
import test from 'node:test';
import { highlight } from './highlight.ts';

test('colours a declaration, its parameters and a call', () => {
  assert.deepEqual(highlight('int pop(int n) { return next(n); } // TODO: x\n', true), [[
    ['int', 'type'], [' ', undefined], ['pop', 'title'], ['(', 'params'], ['int', 'type'], [' ', 'params'], ['n', 'params'], [')', 'params'],
    [' { ', undefined], ['return', 'keyword'], [' ', undefined], ['next', 'built_in'], ['(', undefined], ['n', undefined], [')', undefined], ['; } ', undefined],
    ['// ', 'comment'], ['TODO:', 'doctag'], [' x', 'comment'],
  ]]);
});
