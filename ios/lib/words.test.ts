import assert from 'node:assert/strict';
import { test } from 'node:test';
import breaks from '../lines.json' with { type: 'json' };
import { words } from './words.ts';

test('a line breaks between Chinese words, never before a mark or after an opening bracket', () => {
  const text = '由於平台限制，關閉同步時「即時動態」與「作業到期提醒」功能將不可用';
  const parts = words(text);
  assert.equal(parts.join(''), text);
  assert.ok(parts.includes('同步') && parts.includes('提醒」') && parts.includes('「即時') && parts.includes('限制，'));
});

test('the last line keeps five characters', () => {
  assert.equal(words('接收由開發者不定期推送的額外通知，不包含廣告內容與垃圾訊息').at(-1), '與垃圾訊息');
  assert.equal(words('通知可能會晚一點才到。').at(-1), '一點才到。');
});

test('leaves spaces, numbers and other languages to the browser', () => {
  assert.deepEqual(words('Turn on push'), ['Turn on push']);
  assert.ok(words('近日凌晨 02:00–06:00 進行').includes('凌晨 02:00–06:00 進行'));
});

test('iOS’s lines start one after the other, within the text', () => {
  for (const [text, settings] of Object.entries(breaks)) {
    for (const starts of Object.values(settings)) assert.ok([0, ...starts, text.length].every((at, i, all) => !i || at > all[i - 1]!), text);
  }
});
