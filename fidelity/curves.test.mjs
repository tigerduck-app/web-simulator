import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAME, compare, compareTakes, movements, onTicks } from './curves.mjs';

/** A spring that comes to rest without going past it, from 100 to 0, one value each frame after a rest. */
const settling = (stiffness, { from = 0, frames = 60 } = {}) => [
  [-0.5, 100],
  ...Array.from({ length: frames }, (_, i) => {
    const time = i * FRAME + from;
    return [time, 100 * (1 + stiffness * Math.max(0, time)) * Math.exp(-stiffness * Math.max(0, time))];
  }),
];
const only = (curve) => {
  const found = movements(curve);
  assert.equal(found.length, 1);
  return found[0];
};

test('splits a curve at its rests', () => {
  const back = settling(20).map(([time, value]) => [time + 3, 100 - value]);
  assert.equal(movements([...settling(20), ...back.slice(1)]).length, 2);
  assert.equal(movements([[0, 5], [1, 5]]).length, 0);
});

test('marks what was moving when it came in sight or went out of it', () => {
  const curve = settling(20).slice(4, 20);
  const [seen] = movements([[0, null], ...curve, [curve.at(-1)[0] + FRAME, null]]);
  assert.equal(seen[0][1], null);
  assert.equal(seen.at(-1)[1], null);
});

test('puts frames that came unevenly back on the screen\'s ticks', () => {
  const curve = settling(20).slice(1, 30);
  const uneven = curve.map(([time, value], i) => [time + [0, 0.004, -0.003][i % 3], value]);
  onTicks(uneven).forEach(([time], i) => assert.ok(Math.abs(time - i * FRAME) < 1e-9));
  assert.equal(onTicks(curve.map(([time, value]) => [time / 2, value])), null);
});

test('agrees with the same curve that started between two frames', () => {
  const { pass, largest, later } = compare(only(settling(20)), only(settling(20, { from: 0.007 })));
  assert.ok(pass && largest < 0.003 && Math.abs(later) < 0.004, `${largest} ${later}`);
  assert.equal(compare(only(settling(20)), only(settling(20))).only, null);
});

test('lays what comes in sight late on the way over the same place of the simulator\'s', () => {
  const slow = only(settling(8));
  const late = slow.filter(([, value]) => value < 70);
  assert.ok(late[0][0] > 0.12, `${late[0][0]}`);
  assert.ok(compare([[late[0][0] - FRAME, null], ...late], slow).largest < 0.002);
  // One that swings past its end and back meets the first picture twice.
  const swings = only(settling(8).map(([time]) => [time, time < 0 ? 0 : 100 * (1 - Math.exp(-6 * time) * Math.cos(12 * time))]));
  const seen = swings.slice(3);
  assert.ok(compare([[seen[0][0] - FRAME, null], ...seen], swings).largest < 0.002);
  // What is there at once is not looked for later.
  assert.ok(compare([[late[0][0] - FRAME, null], ...late], slow, 0, true).largest > 0.02);
});

test('lets the simulator be anywhere between recordings that differ, and says so', () => {
  const takes = [only(settling(20)), only(settling(18))];
  const { pass, only: rests, spread } = compareTakes(takes, only(settling(19.4)));
  assert.deepEqual([pass, rests], [true, 'spread']);
  assert.ok(spread > 0.02, `${spread}`);
  assert.equal(compareTakes(takes, only(settling(24))).pass, false);
  assert.equal(compareTakes([takes[0], takes[0]], only(settling(20))).only, null);
  // What the takes lose from sight on its way is compared as far as it was seen, and no further.
  const lost = takes.map((take) => [...take.slice(0, 12), [take[12][0], null]]);
  assert.ok(compareTakes(lost, only(settling(19.4))).frames.every(([time]) => time <= 12 * FRAME));
  // One that loses it early does not hide what the others still see.
  const strays = only(settling(20)).map(([time, value], i) => [time, i > 8 ? value + 10 : value]);
  for (const seen of [6, 9]) {
    const short = [...takes[0].slice(0, seen), [takes[0][seen][0], null]];
    assert.equal(compare(short, strays).pass, true);
    assert.equal(compareTakes([short, ...lost], strays).pass, false);
  }
});

test('refuses what goes on after the app has come to rest', () => {
  const [app, further] = [only(settling(20)), only([...settling(20), [2, 40], [2.02, 60]].slice(0, -2))];
  further.push([further.at(-1)[0] + FRAME, 30]);
  assert.equal(compare(app, further, 5).pass, false);
});

test('refuses a spring that is a little slower, unless the movie cannot tell', () => {
  const [app, slower] = [only(settling(20)), only(settling(18.5))];
  assert.ok(compare(app, slower).largest > 0.008);
  assert.equal(compare(app, slower).pass, false);
  const coarse = compare(app, slower, 5);
  assert.deepEqual([coarse.pass, coarse.only], [true, 'grain']);
});
