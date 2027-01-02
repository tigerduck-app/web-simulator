import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignColor, looksLike, unusedColor } from './colors.ts';

const PALETTE = ['#FF6B60', '#4ECDC0'];

test('colors that differ only in the last bits of blue look the same', () => {
  assert.ok(looksLike('#FF6B60', '#FF6B67'));
  assert.ok(!looksLike('#FF6B60', '#FF6B68'));
});

test('a course keeps a color that looks like the one it is given', () => {
  const colors = { a: '#FF6B61' };
  assert.equal(assignColor(colors, 'a', '#FF6B60', PALETTE, []), colors);
});

test('a course with a look-alike takes another color, unless Moodle shares it', () => {
  assert.deepEqual(assignColor({ a: '#4ECDC0', b: '#FF6B62' }, 'a', '#FF6B60', PALETTE, []), { a: '#FF6B60', b: '#4ECDC0' });
  assert.deepEqual(assignColor({ a: '#4ECDC0', b: '#FF6B62' }, 'a', '#FF6B60', PALETTE, ['#FF6B62']), { a: '#FF6B60', b: '#FF6B62' });
});

test('a palette that is used up gives a shade that does not show, and none beside a look-alike', () => {
  const shade = unusedColor('a', new Set(PALETTE), ['#4ECDC3'], PALETTE);
  assert.ok(looksLike(shade, '#FF6B60') && shade !== '#FF6B60');
});
