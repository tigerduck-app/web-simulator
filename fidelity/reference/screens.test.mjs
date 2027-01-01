import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import demo from '../../demo/demo.json' with { type: 'json' };
import { inOrder, pick, plainStep, readScreens } from './screens.mjs';

const read = (screens) => {
  const folder = mkdtempSync(join(tmpdir(), 'screens-'));
  writeFileSync(join(folder, 'a.json'), JSON.stringify({ screens }));
  try {
    return readScreens(folder);
  } finally {
    rmSync(folder, { recursive: true });
  }
};

test('from runs the other steps first, and the nearest screen leads the chain', () => {
  const screens = read({ c: { from: 'b', steps: [3] }, b: { from: 'a', steps: [2] }, a: { steps: [1] } });
  assert.deepEqual(screens.c.steps, [1, 2, 3]);
  assert.deepEqual(screens.c.chain, ['c', 'b', 'a']);
  assert.deepEqual(read({ c: { from: ['a', 'b'], steps: [3] }, b: { steps: [2] }, a: { steps: [1] } }).c.steps, [1, 2, 3]);
  assert.throws(() => read({ a: { from: 'b' }, b: { from: 'a' } }), /circle/);
  assert.throws(() => read({ a: { from: 'x' } }), /no screen x, which a comes from/);
});

test('a star stands for a prefix', () => {
  assert.deepEqual(pick(['home', 'home-menu', 'more'], ['more', 'home*']), ['home', 'home-menu', 'more']);
  assert.deepEqual(pick(['home', 'more'], []), ['home', 'more']);
  assert.throws(() => pick(['home'], ['hom']), /no screen hom/);
});

test('a walk goes on from screen to screen, opens before it scrolls, and signs out at the end', () => {
  const screens = read({
    out: { last: true, steps: [{ tap: 'a' }] },
    end: { from: 'page', steps: [{ drag: [1, 9], to: [1, 1] }] },
    sheet: { from: 'menu', steps: [{ tap: 'z' }] },
    menu: { from: 'page', steps: [{ press: 'm', ms: 20 }] },
    page: { steps: [{ tab: 't' }] },
  });
  assert.deepEqual(inOrder(screens, Object.keys(screens)), ['page', 'menu', 'sheet', 'end', 'out']);
});

test('targets become objects in one language', () => {
  assert.deepEqual(plainStep({ tap: 'k' }, 'en').tap, { key: 'k' });
  assert.deepEqual(plainStep({ tap: { label: { zh: '課', en: 'Course' }, index: 1 } }, 'en').tap, { label: 'Course', index: 1 });
  assert.deepEqual(plainStep({ tap: { label: 'x' } }, 'zh').tap, { label: 'x' });
  const course = demo.courses[1];
  assert.deepEqual(plainStep({ tap: { demo: 'courses.1.name', match: 'contains' } }, 'en').tap, { label: course.name.en, match: 'contains' });
  assert.deepEqual(plainStep({ tap: { demo: 'courses.1.courseNo' } }, 'zh').tap, { label: course.courseNo });
  assert.throws(() => plainStep({ tap: { demo: 'courses.99.name' } }, 'zh'), /no courses.99.name/);
});
