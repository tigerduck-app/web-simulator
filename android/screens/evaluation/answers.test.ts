import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestAnswers, isComplete, wouldReplace } from './answers.ts';

const questions = [{ options: ['Never', '1-2 times'] }, { options: ['0', 'More Than Four Hours'] }, { options: [] }];

test('the best answers complete the form and replace only what differs', () => {
  const best = bestAnswers(questions, 'None');
  assert.deepEqual(best, { 0: '0', 1: '1', 2: 'None' });
  assert.equal(isComplete(questions, best), true);
  assert.equal(isComplete(questions, { 0: '0' }), false);
  assert.equal(isComplete(questions, { ...best, 2: 'x'.repeat(301) }), false);
  assert.equal(wouldReplace({ 0: '0', 2: ' ' }, best), false);
  assert.equal(wouldReplace({ 0: '1' }, best), true);
});

test('a line break counts as two, and a letter as one', () => {
  assert.equal(isComplete([{ options: [] }], { 0: '\u{20000}'.repeat(300) }), true);
  assert.equal(isComplete([{ options: [] }], { 0: `${'x'.repeat(298)}\n` }), true);
  assert.equal(isComplete([{ options: [] }], { 0: `${'x'.repeat(299)}\n` }), false);
});
