import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeOf, contrast, drawnAccent, hexOfHsv, hsvOf, onAccent } from './color.ts';

test('a color stays itself on its way to hue, fullness and brightness and back', () => {
  for (const hex of ['#007AFF', '#000000', '#FFFFFF', '#FF2D55', '#34C759', '#5856D6', '#808080']) assert.equal(hexOfHsv(hsvOf(hex)), hex);
  assert.deepEqual(hsvOf('#FF0000'), { hue: 0, sat: 1, value: 1 });
});

test('only a whole code is a color', () => {
  assert.equal(codeOf(' 12ab9F '), '#12AB9F');
  assert.equal(codeOf('#12ab9'), undefined);
  assert.equal(codeOf('#12ab9g'), undefined);
});

test('an accent is moved away from the ground until it can be read', () => {
  assert.equal(drawnAccent('#007AFF', true), '#0A84FF');
  assert.equal(drawnAccent('#007AFF', false), '#007AFF');
  assert.ok(contrast(drawnAccent('#FFFF00', false), '#F2F2F7') >= 3);
  assert.ok(contrast(drawnAccent('#101010', true), '#3A3A3C') >= 3);
  assert.equal(onAccent('#FF9500', false), '#FFFFFF');
  assert.equal(onAccent('#FFFF00', true), '#1C1C1E');
});
