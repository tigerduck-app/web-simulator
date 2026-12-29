// Compares how something moves in the app and in the simulator. A curve is a list of [seconds, value],
// where the value is null while there is nothing to see.

/** Of the distance: how far the simulator may be from the app at any moment. */
export const LIMIT = 0.008;
export const FRAME = 1 / 60;
/** Two movements have at least this much rest between them. */
const REST = 0.15;
/** What moves so soon after it came in sight moved before, and what moved so soon before it was gone still does. */
const SUDDEN = 0.05;
/** What is there at once is in sight after less than this. */
const UNSEEN = 0.1;
/** A frame that is not on a tick is known to this many seconds. */
export const LOOSE = 0.002;
/** Of the distance: less is no movement. */
const STILL = 0.0005;

/**
 * The movements of a curve: the moments at which it changes, after the one before the first change, or after a
 * null for what was already moving when it came in sight. A null at the end stands for what went out of it.
 * A change of less than `given` is none.
 */
export function movements(curve, given = 0) {
  const values = curve.map(([, value]) => value).filter((value) => value !== null);
  const least = Math.max(given, (Math.max(...values) - Math.min(...values)) * STILL);
  const found = [];
  let last = null;
  let appeared = null;
  curve.forEach(([time, value], i) => {
    if (value === null) {
      if (last !== null && found.length && time - found.at(-1).at(-1)[0] < SUDDEN) found.at(-1).push([time, null]);
      return (last = null);
    }
    if (last === null) appeared = [time, value];
    else if (Math.abs(value - last) <= least) return;
    else {
      if (!found.length || time - found.at(-1).at(-1)[0] > REST) found.push(time - appeared[0] < SUDDEN ? [[time, null], appeared] : [curve[i - 1]]);
      found.at(-1).push([time, value]);
    }
    last = value;
  });
  if (given) return found;
  // One frame that differs a little is the movie's noise, and one that differs much a jump.
  const jump = (Math.max(...values) - Math.min(...values)) / 10;
  return found.filter((points) => points.length > 2 || Math.abs(points[1][1] - points[0][1]) > jump);
}

/** How much the speed goes up and down. */
function jolts(points) {
  const speeds = points.slice(1).map(([time, value], i) => (value - points[i][1]) / (time - points[i][0]));
  return speeds.slice(1).reduce((sum, speed, i) => sum + Math.abs(speed - speeds[i]), 0);
}

/**
 * A movie's times are up to half a frame off. This puts its frames back on the screen's 60 a second, near to their
 * times and in the way that lets what moves go most evenly. Null when they came faster than that: the app then drew
 * between two ticks.
 */
export function onTicks(points) {
  const ways = [];
  for (let late = -0.8; late <= 0.8; late += 0.05) {
    let tick = -1;
    let off = 0;
    const put = points.map(([time, value]) => {
      const at = (time - points[0][0]) / FRAME - late;
      tick = Math.max(tick + 1, Math.round(at));
      off = Math.max(off, Math.abs(at - tick));
      return [tick * FRAME, value];
    });
    ways.push({ off, uneven: jolts(put), put });
  }
  const nearest = Math.min(...ways.map(({ off }) => off));
  if (nearest >= 0.8) return null;
  const { put } = ways.filter(({ off }) => off < nearest + 0.2).reduce((a, b) => (b.uneven < a.uneven ? b : a));
  return put.map(([time, value]) => [time - put[0][0], value]);
}

/** The value at a time, on a cubic through the four frames around it. */
function at(points, time) {
  const i = points.findIndex((point) => point[0] >= time);
  if (i < 0) return points.at(-1)[1];
  if (i === 0) return points[0][1];
  const [a, b] = [points[i - 1], points[i]];
  const span = b[0] - a[0];
  const slope = (from, to) => ((to[1] - from[1]) / (to[0] - from[0])) * span;
  const share = (time - a[0]) / span;
  const next = points[i + 1] ?? b;
  // What was before a movement tells nothing of its first speed: a parabola through what follows does.
  const [m, n] = [i > 2 ? slope(points[i - 2], b) : (4 * b[1] - 3 * a[1] - next[1]) / 2, slope(a, next)];
  return a[1] * (1 + 2 * share) * (1 - share) ** 2 + m * share * (1 - share) ** 2
    + b[1] * share ** 2 * (3 - 2 * share) + n * share ** 2 * (share - 1);
}

/** When it has come to within `near` of its end for good. */
function end(points, near) {
  const last = points.at(-1)[1];
  const i = points.findLastIndex(([, value]) => Math.abs(value - last) > near);
  if (i < 0) return points[0][0];
  const [from, to] = [Math.abs(points[i][1] - last), Math.abs(points[i + 1][1] - last)];
  return points[i][0] + ((from - near) / (from - to)) * (points[i + 1][0] - points[i][0]);
}

/** The point where a curve first meets a value: soon, or, unless it is there at `once`, later if it still comes nearer then. It may come back to it. */
function meets(points, value, once) {
  const away = points.map(([, own]) => Math.abs(own - value));
  const soon = points.findIndex(([time]) => time >= points[0][0] + UNSEEN);
  let i = away.indexOf(Math.min(...away.slice(0, soon < 1 ? undefined : soon)));
  while (!once && away[i + 1] < away[i]) i += 1;
  return points[i];
}

/** How far a curve stays from a value around a time, which is known to `loose` seconds. */
function apart(points, time, value, loose) {
  const [a, b] = [at(points, time - loose) - value, at(points, time + loose) - value];
  return a * b <= 0 ? 0 : Math.min(Math.abs(a), Math.abs(b));
}

/**
 * Lets a movement of each start at the same moment, moved by at most a frame to where they agree best, and answers
 * with the largest and the median difference and how much later the simulator ends. `grain` is what the movie cannot
 * show; where it is more than the limit, it tells no end either. `only` says what a pass above the limit rests on.
 * What was not seen to start may come in sight at any point of its way, or was there at `once`.
 */
export function compare(app, simulator, grain = 0, once = false) {
  const web = simulator.filter(([, value]) => value !== null);
  // What comes from off the screen is first seen on its way.
  const unseen = app[0][1] === null;
  const leaves = app.at(-1)[1] === null;
  const drawn = app.slice(1).filter(([, value]) => value !== null);
  const ticks = onTicks(drawn);
  const theirs = ticks ?? drawn.map(([time, value]) => [time - drawn[0][0], value]);
  const values = [...theirs, web[0]].map(([, value]) => value);
  const distance = Math.max(...values) - Math.min(...values);
  const near = LIMIT * distance;
  const first = unseen ? meets(web, theirs[0][1], once) : web[1];
  const ours = web.map(([time, value]) => [time - first[0], value]);
  let best;
  for (let shift = -FRAME; shift <= FRAME; shift += FRAME / 40) {
    // Moved back, the app is a part of a frame ahead of the first that the simulator drew.
    const both = theirs.filter(([time]) => time + shift >= ours[0][0]).map(([time, value]) => [time, value, at(ours, time + shift)]);
    if (!both.length) continue;
    // Where the app has come to rest, the simulator has too.
    if (!leaves) both.push(...ours.filter(([time]) => time - shift > theirs.at(-1)[0]).map(([time, own]) => [time - shift, theirs.at(-1)[1], own]));
    const off = both.map(([, value, own]) => Math.abs(own - value) / distance);
    const largest = Math.max(...off);
    const same = both.every(([time, value]) => apart(ours, time + shift, value, ticks ? 0 : LOOSE) <= Math.max(near, grain));
    if (!best || same > best.same || (same === best.same && largest < best.largest)) best = { largest, off, shift, both, same };
  }
  const { largest, off, shift, both, same } = best;
  const later = leaves ? 0 : end(ours, near) - shift - end(theirs, near);
  const inTime = !ticks && both.every(([time, value]) => apart(ours, time + shift, value, LOOSE) <= near);
  const pass = same && (grain > near || Math.abs(later) <= FRAME);
  const above = largest > LIMIT || Math.abs(later) > FRAME;
  return {
    frames: both, distance, largest, later, when: both[off.indexOf(largest)][0], median: off.toSorted((a, b) => a - b)[off.length >> 1],
    pass, only: !pass || !above ? null : largest > LIMIT && inTime ? 'time' : 'grain', grain: grain / distance,
    app: theirs.map(([time, value]) => [time + shift, value]), ours,
  };
}

/**
 * The same with several recordings of the movement. Where the app itself differs from one to the next by more than
 * the limit, the simulator may be anywhere between them, and ends with one of them.
 */
export function compareTakes(takes, simulator, grain = 0, once = false) {
  const [plain, ...others] = takes.map((app) => compare(app, simulator, grain, once));
  // Each tells its times from where the simulator is as far as its own first picture: here all do from the same.
  const each = [plain, ...others.map((one) => ({ ...one, app: one.app.map(([time, value]) => [time + plain.ours[0][0] - one.ours[0][0], value]) }))];
  const { distance, ours } = plain;
  const near = LIMIT * distance;
  const from = Math.max(...each.map(({ app }) => app[0][0]));
  // A recording in which it went out of sight tells nothing after that.
  const until = each.map(({ app }, i) => (takes[i].at(-1)[1] === null ? app.at(-1)[0] : Infinity));
  const band = ours.filter(([time]) => time >= from && time <= Math.max(...until)).map(([time, own]) => {
    const values = each.filter((_, i) => time <= until[i]).map(({ app }) => at(app, time));
    const [least, most] = [Math.min(...values), Math.max(...values)];
    return [time, least, most, own, Math.max(0, least - own, own - most) / distance];
  });
  const spread = Math.max(...band.map(([, least, most]) => most - least)) / distance;
  // Nor may the simulator pass by such a one alone where another shows a picture more.
  const whole = each.filter((_, i) => until[i] >= Math.max(...until) - FRAME);
  if (spread <= LIMIT || whole.some(({ pass }) => pass)) return whole.reduce((a, b) => (b.pass > a.pass || (b.pass === a.pass && b.largest < a.largest) ? b : a));
  const off = band.map(([, , , , share]) => share);
  const largest = Math.max(...off);
  const later = each.map((one) => one.later).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  const pass = largest * distance <= Math.max(near, grain) && (grain > near || Math.abs(later) <= FRAME);
  return {
    ...plain, spread, largest, later, pass, when: band[off.indexOf(largest)][0], median: off.toSorted((a, b) => a - b)[off.length >> 1],
    frames: band.map(([time, least, most, own]) => [time, Math.min(Math.max(own, least), most), own]),
    only: !pass ? null : largest > LIMIT || Math.abs(later) > FRAME ? 'spread and grain' : 'spread',
  };
}
