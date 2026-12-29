import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DemoClub } from '../../lib/demo.ts';
import { listed, matching } from './search.ts';

const club = (id: number, attribute: string | undefined, zh: string, en: string): DemoClub => ({ id, attribute, name: { zh, en } });
const CLUBS = [
  club(1, undefined, '無屬性社', 'Of No Kind'), club(2, '自治性', '工管系學會', 'Industrial Management'), club(3, '學藝性', '第10社', 'Tenth'),
  club(4, '學藝性', '第2社', 'Second'), club(5, '學藝性', '開源技術開發研究社', 'Open Source'), club(6, '體育性', '工程社', 'Engineers'),
];
const KEYWORDS = { 2: ['工業管理'], 5: ['Google Developer Groups on Campus'] };
const found = (query: string) => matching(query, CLUBS, KEYWORDS).map(({ id }) => id);

test('groups the clubs in the order of the app, by name in each', () => {
  assert.deepEqual(listed(CLUBS, ({ name }) => (name as { zh: string }).zh, 'zh-Hant-TW').map(({ id }) => id), [4, 3, 5, 6, 2, 1]);
});

test('finds a club by its names, its keywords and their first letters, however wide they are typed', () => {
  assert.deepEqual(found('open'), [5]);
  assert.deepEqual(found('ｄｅｖｅｌｏｐｅｒ campus'), [5]);
  assert.deepEqual(found('GDGoC'), [5]);
  assert.deepEqual(found('gdgoc 開源'), [5]);
  assert.deepEqual(found('gdgoc 工管'), []);
});

test('puts clubs that hold the words before one whose keyword they only abbreviate', () => {
  assert.deepEqual(found('工'), [2, 6]);
  assert.deepEqual(matching('工管', [CLUBS[1], club(7, '學藝性', '工管社', '')], { 2: ['工業管理'] }).map(({ id }) => id), [2, 7]);
  assert.deepEqual(matching('工理', [CLUBS[1], club(7, '學藝性', '工理社', '')], { 2: ['工業管理'] }).map(({ id }) => id), [7, 2]);
});
