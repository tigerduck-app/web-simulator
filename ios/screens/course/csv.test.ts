import assert from 'node:assert/strict';
import test from 'node:test';
import { cellsOf } from './csv.ts';

test('reads cells, empty ones too, after a byte order mark', () => {
  assert.deepEqual(cellsOf('\ufeffid,text,label\r\n1,,no\r\n2,b,\r\n'), [['id', 'text', 'label'], ['1', '', 'no'], ['2', 'b', '']]);
});

test('reads a cell in quotes with a comma, a line break and quotes in it', () => {
  assert.deepEqual(cellsOf('a,"b, ""c""\nd",e\n"f",g'), [['a', 'b, "c"\nd', 'e'], ['f', 'g']]);
});
