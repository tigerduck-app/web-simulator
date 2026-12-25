import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chase } from './chase.ts';

/** A finger that goes 200 points to one side in 0.8 seconds and stays, drawn so many times a second. */
function dragged(way = 1, rate = 60) {
  const drop = chase(0, (by) => (Math.abs(by) > 40 && Math.abs(by) < 120 ? 15 : 0));
  const seen: ({ time: number; rests: boolean } & ReturnType<typeof drop.drawn>)[] = [];
  for (let i = 1; i <= 2.5 * rate; i += 1) {
    const time = i / rate;
    if (time < 0.8 + 1 / rate) drop.move(time, way * 250 * Math.min(0.8, time));
    seen.push({ time, rests: drop.rests(), ...drop.drawn(time) });
  }
  return { seen, at: (time: number) => seen[Math.round(time * rate) - 1] };
}

test('a dragged drop comes to rest under the finger in its own shape', () => {
  const end = dragged().at(2.5);
  assert.ok(end.rests);
  for (const [value, wanted] of [[end.by, 200], [end.wider, 0], [end.higher, 0], [end.left, 0], [end.right, 0]]) assert.ok(Math.abs(value - wanted) < 0.1, `${value}, not ${wanted}`);
});

test('it is lower as it sets off and higher as it stops, and only the side that comes last falls behind', () => {
  const { at } = dragged();
  assert.ok(at(0.4).higher < -3 && at(1.2).higher > 3);
  assert.ok(at(0.4).left < -3 && at(1.2).left > 3);
  assert.ok(Math.abs(at(0.4).right) < 0.3 && Math.abs(at(1.2).right) < 0.1);
});

test('to the left it does the same the other way round', () => {
  const [right, left] = [dragged().at(0.4), dragged(-1).at(0.4)];
  assert.ok(Math.abs(right.by + left.by) < 1e-9 && Math.abs(right.left + left.right) < 1e-9 && Math.abs(right.higher - left.higher) < 1e-9);
});

test('how often it is drawn changes nothing', () => {
  const [often, seldom] = [dragged(1, 120), dragged(1, 30)];
  for (const time of [0.3, 0.6, 1.2]) assert.ok(Math.abs(often.at(time).by - seldom.at(time).by) < 0.6 && Math.abs(often.at(time).higher - seldom.at(time).higher) < 0.4);
});

test('a finger that sets off again after a rest does not jump', () => {
  const drop = chase(0, () => 0);
  drop.move(0.1, 20);
  drop.drawn(1);
  drop.move(1, 40);
  assert.ok(drop.drawn(1.01).by < 20.1);
});
