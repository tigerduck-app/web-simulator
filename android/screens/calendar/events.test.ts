import assert from 'node:assert/strict';
import test from 'node:test';
import { dayOf } from '../../lib/time.ts';
import { daysOf, dotsOf, eventsOf, monthOf } from './events.ts';

const NOW = Date.UTC(2026, 11, 15, 1, 41);

test('the demo has its deadlines and its exam week, and no term or holiday, as the app has it', () => {
  assert.deepEqual(eventsOf(NOW).map(({ source, at }) => [source, new Date(at).toISOString().slice(0, 10)]), [['moodle', '2026-12-10'], ['moodle', '2026-12-15'], ['exam', '2026-12-18'], ['moodle', '2026-12-20']]);
  const [first, , exam] = eventsOf(NOW);
  assert.deepEqual(dotsOf([exam, first, first]), ['moodle', 'exam']);
});

test('a month begins on its weekday and has its days', () => {
  const december = monthOf(dayOf(NOW));
  assert.deepEqual([december % 12, daysOf(december).blank, daysOf(december).days.length], [11, 1, 31]);
  assert.deepEqual([daysOf(december + 1).blank, daysOf(december + 2).days.length, monthOf(daysOf(december + 1).days[0])], [4, 28, december + 1]);
});
