import assert from 'node:assert/strict';
import test from 'node:test';
import { timelineAnchors, timelineLanes, timelineMarks } from './timeline.ts';

const at = (text: string) => Date.parse(`${text}:00+08:00`);
const classes = [
  { start: at('2026-12-15T09:10'), end: at('2026-12-15T10:00') },
  { start: at('2026-12-15T13:20'), end: at('2026-12-15T15:10') },
  { start: at('2026-12-18T09:10'), end: at('2026-12-18T10:00') },
];
const marks = timelineMarks(timelineAnchors(classes), 2);
const minuteOf = (t: number) => ((t - at('2026-12-15T00:00')) / 60_000) % 1440;

test('marks stand at least ten points apart, however much of the day lies between', () => {
  for (let i = 1; i < marks.length; i++) assert.ok(marks[i].x - marks[i - 1].x >= 10 - 1e-9, `${new Date(marks[i].t).toISOString()} after ${marks[i].x - marks[i - 1].x}`);
});

test('a class has a mark each quarter and a long one each hour', () => {
  const inside = marks.filter(({ t }) => t >= classes[1].start && t <= classes[1].end);
  assert.deepEqual(inside.map(({ t }) => minuteOf(t)), [810, 825, 840, 855, 870, 885, 900]);
  assert.deepEqual(inside.filter(({ long }) => long).map(({ t }) => minuteOf(t)), [840, 900]);
});

test('three days between two classes are marked by the day or less often than by the hour', () => {
  const between = marks.filter(({ t }) => t > classes[1].end && t < classes[2].start);
  assert.ok(between.length > 0 && between.length <= 4, `${between.length}`);
});

test('without classes there is nothing to mark', () => assert.deepEqual(timelineMarks([], 28), []));

test('what overlaps shares the height, and what only follows takes a lane that is free again', () => {
  const span = (start: number, end: number) => ({ start, end });
  assert.deepEqual(timelineLanes([span(0, 10), span(20, 60), span(30, 40), span(40, 50), span(60, 70)]), [
    { lane: 0, count: 1 }, { lane: 0, count: 2 }, { lane: 1, count: 2 }, { lane: 1, count: 2 }, { lane: 0, count: 1 },
  ]);
});
