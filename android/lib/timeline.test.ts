import assert from 'node:assert/strict';
import test from 'node:test';
import { COURSES } from './demo.ts';
import { dayOf } from './time.ts';
import { timeline } from './timeline.ts';

const NOW = Date.UTC(2026, 11, 15, 1, 41);

test('only the coming meeting of a class carries what the school changed of it', () => {
  const items = timeline(NOW, 'en', 'Online', COURSES, {}).filter(({ lesson }) => lesson?.course.courseNo === 'CS3005301' && lesson.weekday === 3);
  assert.ok(items.length > 6);
  for (const { start, place, lesson } of items) {
    const isComing = dayOf(start) === dayOf(NOW) + 1;
    assert.equal(place, isComing ? 'TR-313' : 'TR-215');
    assert.deepEqual([lesson!.room, lesson!.moved, lesson!.isAssessment], [place, isComing, isComing]);
  }
});
