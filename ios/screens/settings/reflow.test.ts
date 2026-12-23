import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reflow } from './reflow.ts';

test('joins wrapped lines, keeps paragraphs and list items', () => {
  assert.equal(reflow('  MIT\r\nLicense  \n\n  1. one\n     more\n  (b) two\n'), 'MIT License\n\n1. one more\n(b) two');
});
