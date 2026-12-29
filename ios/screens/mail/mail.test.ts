import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAddress, shownName, splitTopLevel, takeTokens } from './addresses.ts';
import { readableOnBlack } from './readable.ts';

test('reads recipients as the app does', () => {
  assert.deepEqual(splitTopLevel('"Lin, An" <a@x.tw>, b@x.tw').map((one) => one.trim()), ['"Lin, An" <a@x.tw>', 'b@x.tw']);
  assert.deepEqual(parseAddress('"Lin, An" <a@x.tw>'), { name: 'Lin, An', address: 'a@x.tw' });
  assert.equal(parseAddress('nobody'), null);
  assert.deepEqual(takeTokens('a@x.tw, b'), { finished: ['a@x.tw'], rest: 'b' });
});

test('shows a recipient by a name that cannot be taken for an address', () => {
  assert.equal(shownName('Lin <a@x.tw>'), 'Lin');
  assert.equal(shownName('a@x.tw'), 'a@x.tw');
  assert.equal(shownName('"dean＠ntust.edu.tw" <a@x.tw>'), '"dean＠ntust.edu.tw" <a@x.tw>');
  assert.equal(shownName('nobody'), 'nobody');
});

test('lifts a dark colour until it reads on black, and no further', () => {
  assert.equal(readableOnBlack('#ffffff'), '#ffffff');
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(readableOnBlack('#1a4f8b').slice(at, at + 2), 16));
  assert.ok(b > g && g > r, 'keeps its hue');
  assert.ok(g > 0x4f && g < 0xc0);
});
