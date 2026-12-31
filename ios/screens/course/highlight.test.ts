import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { highlight } from './highlight.ts';

const FILES = new URL('../../../demo/files/', import.meta.url);

test('colours a declaration, its parameters, a call and a comment', () => {
  assert.deepEqual(highlight("def answer(question, chunks):\n    print(row['id'], 12) # TODO: x"), [
    [['def', 'keyword'], [' ', undefined], ['answer', 'title'], ['(', undefined], ['question', 'params'], [', ', 'params'], ['chunks', 'params'], ['):', undefined]],
    [['    ', undefined], ['print', 'built_in'], ['(', undefined], ['row', undefined], ['[', undefined], ["'id'", 'string'], ['], ', undefined], ['12', 'number'], [') ', undefined], ['# TODO: x', 'comment']],
  ]);
});

test('keeps every character of the demo account\'s files', () => {
  for (const name of readdirSync(FILES).filter((file) => file.endsWith('.py'))) {
    const source = readFileSync(new URL(name, FILES), 'utf8');
    assert.equal(highlight(source).map((line) => line.map(([text]) => text).join('')).join('\n'), source);
  }
});
