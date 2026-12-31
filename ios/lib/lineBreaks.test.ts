import assert from 'node:assert/strict';
import { test } from 'node:test';
import breaks from '../lines.json' with { type: 'json' };
import { lineBreaks, rulerOf, type Setting } from './lineBreaks.ts';
import { asides } from './marks.ts';

/** As wide as SF's letters are on average. */
const measure = (text: string) => text.length * 9;
const setting = (more: Partial<Setting> = {}): Setting => ({ room: 200, size: 17, weight: 400, styled: true, measure, ...more });
const linesOf = (text: string, more?: Partial<Setting>) => {
  const starts = [0, ...lineBreaks(text, setting(more))];
  return starts.map((start, i) => text.slice(start, starts[i + 1]));
};
const TEXT = '線性代數期中考範圍：第一章到第四章，不含附錄';

test('a text that fits stays in one line, and none has room for nothing', () => {
  assert.deepEqual(lineBreaks('不含附錄', setting()), []);
  assert.deepEqual(lineBreaks(TEXT, setting({ room: 0 })), []);
  assert.deepEqual(lineBreaks('', setting()), []);
});

test('breaks as iOS answered', () => {
  const answers: [text: string, more: Partial<Setting>][] = [
    ['網路選課系統將於今|晚十一點進行維護，|預計兩小時完成', { room: 160 }],
    ['學生證遺失請先到教|務處網站掛失，再臨|櫃辦理補發', { room: 160 }],
    ['《百年孤寂》讀書會第三次聚會地點|更改為文學院三樓', { room: 290 }],
    ['新版本已經推出，更新後才|能繼續使用全部功能', { size: 17.34, room: 220, styled: false }],
    ['垃圾分類新規定，紙容器請|先沖洗再回收', { size: 17.34, room: 220, styled: false }],
  ];
  for (const [text, more] of answers) assert.equal(linesOf(text.replaceAll('|', ''), more).join('|'), text);
});

test('no line begins with a closing mark or ends with an opening one, however little room there is', () => {
  for (const text of [TEXT, '《百年孤寂》讀書會（第三次）：「文學院」三樓，請準時。', '共 12 人（含助教），於 TR-313 上課']) {
    for (const styled of [true, false]) for (let room = 60; room < 300; room += 7) {
      const lines = linesOf(text, { room, styled });
      assert.equal(lines.join(''), text);
      for (const line of lines.slice(1)) assert.doesNotMatch(line, /^[，。：、」』）》】\s]/u, `${room} ${line}`);
      for (const line of lines.slice(0, -1)) assert.doesNotMatch(line, /[「『（《【]$/u, `${room} ${line}`);
    }
  }
});

test('English breaks between words, and leaves none alone on the second of two lines', () => {
  assert.deepEqual(linesOf('Change the API endpoint?'), ['Change the ', 'API endpoint?']);
  assert.deepEqual(linesOf('Tool calling and other agents', { room: 230 }), ['Tool calling and ', 'other agents']);
});

test('a word wider than the room begins a line and fills it, and goes on with what follows', () => {
  const file = 'Lecture_01_Introduction_to_Generative_AI.pdf';
  for (const styled of [true, false]) {
    assert.deepEqual(linesOf(file, { room: 180, styled }), ['Lecture_01_Introduct', 'ion_to_Generative_AI', '.pdf']);
    assert.deepEqual(linesOf(`請見 ${file} 說明`, { room: 180, styled }), ['請見 ', 'Lecture_01_Introduct', 'ion_to_Generative_AI', '.pdf 說明']);
  }
});

test('an emoji of several parts and a letter with its accent stay whole', () => {
  const parts = ['👨‍👩‍👧‍👦', '👩🏽‍💻', '🇹🇼', 'é'];
  const text = `大家辛苦了${parts.join('')}期末成果`;
  for (let room = 20; room < 200; room += 5) for (const styled of [true, false]) {
    for (const part of parts) assert.ok(linesOf(text, { room, styled }).some((line) => line.includes(part)), `${room} ${part}`);
  }
});

test('a line of spaces alone is none', () => {
  assert.equal(linesOf('   線性代數期中考範圍：第一章到第四章').join(''), '   線性代數期中考範圍：第一章到第四章');
});

test('Chinese stands apart from letters in the Chinese app only', () => {
  // iOS needs 136.5 points for it in Chinese and 128 in English, at 17 points.
  const width = () => rulerOf('資訊3班ABC課程', setting())(0, 9);
  const chinese = width();
  Object.assign(globalThis, { document: { documentElement: { lang: 'en' } } });
  try {
    assert.ok(Math.abs(chinese - width() - 4 * 0.125 * 17) < 1e-6);
  } finally {
    Reflect.deleteProperty(globalThis, 'document');
  }
});

test('each paragraph begins a line', () => {
  assert.deepEqual(linesOf('不含附錄\n\n第四章'), ['不含附錄\n', '\n', '第四章']);
});

test('a text without end takes no time to speak of', () => {
  const start = performance.now();
  lineBreaks(TEXT.repeat(200), setting());
  assert.ok(performance.now() - start < 500);
});

test('marks stand closer beside each other than beside Chinese, and closest at the end of a line', () => {
  const look = { weight: 400, title: false };
  assert.deepEqual(asides('國國', 0, look), [0, 0]);
  assert.deepEqual(asides('國「國', 1, look), [-0.13, 0]);
  assert.deepEqual(asides('，「國', 1, look), [-0.487, 0]);
  assert.deepEqual(asides('國，國', 1, look), [0, 0.014]);
  assert.deepEqual(asides('國(國', 1, look), [0.125, 0]);
  assert.ok(asides('國。', 1, look)[1] < -0.2 && asides('國）', 1, look)[1] < -0.5);
});

test('iOS’s lines start one after the other, within the text', () => {
  for (const [text, settings] of Object.entries(breaks)) {
    for (const starts of Object.values(settings)) assert.ok([0, ...starts, text.length].every((at, i, all) => !i || at > all[i - 1]!), text);
  }
});
