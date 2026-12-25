import assert from 'node:assert/strict';
import test from 'node:test';
import { anchorsOf, POINTS_PER_MINUTE, shownAt, timeAt, xOf } from './scale.ts';

const at = (time: string) => Date.parse(`2026-12-${time}:00+08:00`);
const morning = { start: at('15T10:20'), end: at('15T12:10') };
const afternoon = { start: at('15T13:20'), end: at('15T15:10') };
const next = { start: at('16T13:20'), end: at('16T15:10') };
const anchors = anchorsOf([morning, afternoon, next]);
const between = (from: number, to: number) => Math.round((xOf(anchors, to) - xOf(anchors, from)) * 100) / 100;

test('a class is as wide as it is long', () => {
  assert.equal(between(morning.start, morning.end), 110 * POINTS_PER_MINUTE);
});

test('a break is pressed together, and a night more so', () => {
  assert.equal(between(morning.end, afternoon.start), Math.round(Math.log(1 + 70 / 30) * 27 * 100) / 100);
  assert.equal(between(afternoon.end, next.start), 40);
});

test('a place on the track is the time that lies there', () => {
  for (const time of [at('15T08:00'), at('15T11:00'), at('15T12:40'), at('16T02:00'), at('16T18:00')]) assert.ok(Math.abs(timeAt(anchors, xOf(anchors, time)) - time) < 1);
});

test('a class shows from its first minute until its last is over, and between two both do', () => {
  const items = [morning, afternoon];
  assert.deepEqual(shownAt(items, morning.start), [{ item: morning, muted: false }]);
  assert.deepEqual(shownAt(items, morning.end), [{ item: morning, muted: true }, { item: afternoon, muted: true }]);
  assert.deepEqual(shownAt(items, at('15T08:00')), [{ item: morning, muted: true }]);
});
