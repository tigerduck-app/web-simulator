import assert from 'node:assert/strict';
import test from 'node:test';
import { activitiesOf, coursesOf, FIRST_CLUBS, isShortRoom, lessonsOf, nowRow, rowOf, rowsOf, shortened, weekdaysOf } from './table.ts';

const minute = (hours: number, minutes: number) => hours * 60 + minutes;

test('the rows are the usual ones and what a course or a club takes', () => {
  assert.deepEqual(rowsOf(coursesOf('own'), activitiesOf('own', FIRST_CLUBS)), ['1', '2', '3', '4', '6', '7', '8', '9', '10', 'A', 'B', 'C']);
  assert.deepEqual(rowsOf(coursesOf('classmate'), activitiesOf('classmate', FIRST_CLUBS)), ['1', '2', '3', '4', '6', '7', '8', '9', '10']);
  assert.deepEqual(weekdaysOf(coursesOf('own'), activitiesOf('own', FIRST_CLUBS)), [1, 2, 3, 4, 5]);
});

test('a time lies as far down its row as it is into the period, and between two rows at their edge', () => {
  const rows = ['1', '2', '3'];
  assert.equal(rowOf(minute(9, 35), rows), 1.5);
  assert.equal(rowOf(minute(10, 10), rows), 2);
  assert.equal(nowRow(Date.UTC(2026, 11, 15, 1, 35), 20802, rows), 1.5);
  assert.equal(nowRow(Date.UTC(2026, 11, 14, 23, 0), 20802, rows), undefined);
});

test('a lesson holds the periods that follow each other, with what the school changed', () => {
  const [monday, wednesday] = lessonsOf(coursesOf('own')[1], 'Online');
  assert.deepEqual([monday.periods, monday.room, monday.moved], [['2', '3', '4'], 'TR-513', false]);
  assert.deepEqual([wednesday.periods, wednesday.room, wednesday.moved, wednesday.isAssessment], [['6', '7'], 'TR-313', true, true]);
});

test('a long name keeps its two ends, and only a short room fits a cell', () => {
  assert.equal(shortened('Cyber Security Research Club', 21), 'Cyber Secu…earch Club');
  assert.equal(shortened('Art and Life', 12), 'Art and Life');
  assert.deepEqual(['TR-313', 'T3 Cafeteria', 'Online'].map(isShortRoom), [true, false, false]);
});
