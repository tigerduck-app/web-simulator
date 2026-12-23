import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pick, plainStep, readScreens } from './screens.mjs';

const read = (screens) => {
  const folder = mkdtempSync(join(tmpdir(), 'screens-'));
  writeFileSync(join(folder, 'a.json'), JSON.stringify({ screens }));
  try {
    return readScreens(folder);
  } finally {
    rmSync(folder, { recursive: true });
  }
};

test('from runs the other steps first', () => {
  const screens = read({ c: { from: 'b', steps: [3] }, b: { from: 'a', steps: [2] }, a: { steps: [1] } });
  assert.deepEqual(screens.c.steps, [1, 2, 3]);
  assert.throws(() => read({ a: { from: 'b' }, b: { from: 'a' } }), /circle/);
  assert.throws(() => read({ a: { from: 'x' } }), /no screen x, which a comes from/);
});

test('a star stands for a prefix', () => {
  assert.deepEqual(pick(['home', 'home-menu', 'more'], ['more', 'home*']), ['home', 'home-menu', 'more']);
  assert.deepEqual(pick(['home', 'more'], []), ['home', 'more']);
  assert.throws(() => pick(['home'], ['hom']), /no screen hom/);
});

test('targets become objects in one language', () => {
  assert.deepEqual(plainStep({ tap: 'k' }, 'en').tap, { key: 'k' });
  assert.deepEqual(plainStep({ tap: { label: { zh: '課', en: 'Course' }, index: 1 } }, 'en').tap, { label: 'Course', index: 1 });
  assert.deepEqual(plainStep({ tap: { label: 'x' } }, 'zh').tap, { label: 'x' });
});
