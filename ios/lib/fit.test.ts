import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cut, DOWN, fit, UP, type Limits } from './fit.ts';

/** SF's letters at 10.5 points and a weight of 600, in em. They stand further apart the smaller they are. */
const LETTERS: Record<string, number> = {
  M: 0.903, a: 0.585, r: 0.429, k: 0.589, e: 0.599, t: 0.406, i: 0.281, n: 0.62, g: 0.641, D: 0.748, S: 0.67, c: 0.586, F: 0.597, l: 0.288, u: 0.62, p: 0.642, y: 0.586, h: 0.625,
  C: 0.741, ' ': 0.275, A: 0.72, f: 0.402, m: 0.901, o: 0.608, s: 0.549, B: 0.692, v: 0.573, L: 0.585, d: 0.641, '…': 0.908,
};
const measure = (text: string, size: number) => [...text].reduce((sum, letter) => sum + (LETTERS[letter]! - 0.0062 * (size - 10.5)) * size, 0);
const set = (text: string, more: Partial<Limits> = {}) => {
  const { starts, end, ...rest } = fit(text, { room: 52.67, height: 146, lines: 3, least: 0.7, size: 12.32, weight: 600, styled: false, measure, ...more });
  const lines = [0, ...starts].map((start, i) => text.slice(start, starts[i] ?? end).trim());
  return { ...rest, lines: lines.join('|') + (end === undefined ? '' : '…') };
};

test('shrinks a name as iOS answered, until its lines are few and low enough and no word is broken', () => {
  const answers: [lines: string, size: number, width: number, more?: Partial<Limits>][] = [
    ['Machine|Learning', 11.5, 50, { room: 50, height: 60, lines: 2 }],
    ['Consumer|Behavior', 10.25, 52.67],
    ['Leadership', 9.25, 51.77],
    ['Supply|Chain|Management', 9.75, 63.53, { room: 64.6 }],
    ['Marketing|Data Science', 12.32, 78.98, { room: 90, height: 30 }],
    ['解碼電影中|的精神病理|學', 12.32, 61.12, { room: 64.6 }],
    ['解碼電影中的|精神病理學', 10.75, 64.12, { room: 64.6, height: 35.53, lines: 2 }],
    ['解碼電影中|的精神病理|學', 9.75, 48.47, { height: 35.53 }],
    ['線性|代數', 12.32, 24.45, { room: 47, height: 48 }],
    ['人工智慧：|倫理與治理', 9.25, 45.98, { room: 47, height: 35.53, lines: 2 }],
  ];
  for (const [lines, size, width, more] of answers) {
    const joined = lines.replaceAll(/\|/g, /[a-z]/.test(lines) ? ' ' : '');
    const answer = set(joined, more);
    assert.deepEqual([answer.lines, answer.size], [lines, size]);
    assert.ok(Math.abs(answer.width - width) < 0.35, `${lines} ${answer.width}`);
  }
});

test('breaks a word or cuts the last line only at the least size', () => {
  assert.deepEqual([set('Financial Management').lines, set('Financial Management').size], ['Financial|Managemen|t', 8.5]);
  assert.deepEqual([set('Supply Chain Management').lines, set('Supply Chain Management').size], ['Supply|Chain|Managem…', 8.5]);
  assert.equal(set('人工智慧應用實作', { height: 20, lines: 2 }).lines, '人工智慧應…');
  assert.equal(set('人工智慧應用實作', { least: 1, lines: 1 }).lines, '人工智…');
  assert.equal(set('第一段\n第二段', { least: 1, lines: 1, room: 200 }).lines, '第一段…');
});

test('a single letter shrinks too', () => {
  assert.equal(set('M', { room: 9, lines: 1 }).size, 9.75);
});

test('cuts a long text as soon as a short one', () => {
  let asked = 0;
  const counted = (text: string, size: number) => ((asked += text.length), measure(text, size));
  const { end } = fit('Marketing Data Science '.repeat(400), { room: 60, lines: 1, size: 12.32, weight: 600, styled: false, measure: counted, least: 1 });
  assert.ok(end! < 12);
  asked = 0;
  cut('Marketing'.repeat(1000), 0, { room: 60, size: 12.32, weight: 600, styled: false, measure: (text) => counted(text, 12.32) });
  assert.ok(asked < 20_000, `${asked} letters measured`);
});

test('a text keeps to its room, however little there is', () => {
  for (const text of ['Marketing Data Science', '解碼電影中的精神病理學', '「想像」與創作', '']) {
    for (let room = 0; room < 90; room += 3) for (const height of [0, 14, 30, 60]) {
      const { size, starts, end, width } = fit(text, { room, height, lines: 3, least: 0.7, size: 12.32, weight: 600, styled: false, measure });
      assert.ok(size >= 8.5 && size <= 12.32 && width <= room && (end ?? text.length) <= text.length);
      assert.ok(!starts.length || (starts.length + 1) * (UP + DOWN) * size <= height, `${text} ${room} ${height}`);
    }
  }
});

test('tells the look a text is measured with, which changes as it shrinks below a title', () => {
  const at = (room: number) => fit('線性代數期中考', { room, lines: 1, least: 0.5, size: 24, weight: 500, styled: false, plain: true, measure });
  assert.deepEqual(at(400).look, { weight: 500, title: true, plain: true });
  assert.deepEqual(at(100).look, { weight: 500, title: false, plain: true });
});
