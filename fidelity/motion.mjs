#!/usr/bin/env node
// Compares how the app and the simulator move: motion.mjs [--again] [--frames] [name in reference/motions.json...]
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { FRAME, LOOSE, compareTakes, movements } from './curves.mjs';
import { CACHE, version } from './reference/simulator.mjs';

const SERVER = 'http://localhost:5190';
/** The width of one of the movie's, in points. */
const PIXEL = 1 / 3;
/** More than this share of its pictures without the outline tell nothing. */
const LOST = 0.03;
const { values: { again, frames: shows }, positionals: names } = parseArgs({ allowPositionals: true, options: { again: { type: 'boolean' }, frames: { type: 'boolean' } } });
const motions = JSON.parse(readFileSync(join(import.meta.dirname, 'reference/motions.json'), 'utf8'));
for (const motion of Object.values(motions)) {
  motion.follow &&= motion.follow.flatMap((one) => (Array.isArray(one.way) ? one.way.map((way) => ({ ...one, way, name: `${one.name}, ${way}` })) : one));
}
const folder = join(CACHE, 'reference', version(), 'motion');
const file = (name, end) => join(folder, `${name}.${end}`);
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** When the step before one that is followed ends, and when the next one that is no wait begins. */
const span = ({ steps }, { step }, times) => {
  const next = steps.findIndex((other, i) => i > step && !('wait' in other));
  return { from: times[step][0], until: next < 0 ? Infinity : times[next][0] };
};

const ruler = join(import.meta.dirname, 'motion.py');
const measuredBefore = (kept) => ['motion.py', 'rim.py', 'bar.py'].every((one) => statSync(join(import.meta.dirname, one)).mtimeMs < statSync(kept).mtimeMs);

/** A motion that was recorded more than once has a movie for each take. */
const takesOf = (name) => [1, 2, 3, 4, 5, 6].map((take) => (take === 1 ? name : `${name}.take${take}`)).filter((take) => existsSync(file(take, 'json')));

const read = new Map();
/** The recordings of the same action, which has the same name in every motion that shows it. */
const recordings = (what) => Promise.all(Object.keys(motions).filter((name) => motions[name].follow?.some((one) => one.name === what))
  .flatMap((name) => takesOf(name).map(async (take) => {
    if (!read.has(take)) read.set(take, measure(name, take));
    const answer = (await read.get(take))[what];
    const { held } = motions[name].follow.find((one) => one.name === what);
    if (!held) return answer;
    const least = Math.min(...answer.curve.map(([, value]) => value ?? 1));
    return { ...answer, curve: answer.curve.map(([time, value]) => [time, value && 1 - ((1 - value) * (1 - held)) / (1 - least)]) };
  })));

/** The app's curves, from its movie, kept beside it until the movie, what is followed or the ruler changes. */
async function measure(name, take) {
  const motion = motions[name];
  const { startedAt, steps } = readJson(file(take, 'json'));
  const times = steps.map(({ from, until }) => [from, until]);
  const ask = motion.follow.map(({ name: what, strip, rim, in: bar, pours, way, still, ...one }) => ({
    name: what, strip, in: bar, pours, way, still: times[still][1], ...span(motion, one, times),
    // The place it starts from comes first.
    rests: rim && Object.entries(rim).map(([step, box]) => [times[step][1], box]).sort(([a], [b]) => (b === times[still][1]) - (a === times[still][1])),
  })).map((one) => ({ ...one, until: Math.min(one.until, 1e6) }));
  const asked = JSON.stringify([startedAt, ask]);
  const kept = file(take, 'curves.json');
  if (!again && existsSync(kept) && measuredBefore(kept) && readJson(kept).asked === asked) return readJson(kept).curves;
  const run = promisify(execFile)('uv', ['run', '--quiet', '--no-project', '--with', 'numpy', '--with', 'scipy', 'python', ruler], { maxBuffer: 1e8 });
  run.child.stdin.end(JSON.stringify({ movie: file(take, 'mov'), ask }));
  const curves = JSON.parse((await run).stdout);
  writeFileSync(kept, JSON.stringify({ asked, curves }));
  return curves;
}

/** Runs in the page before its own scripts: a clock that stands until `__tick` moves it on by a frame, so a busy computer drops none. */
function holdTime(frame) {
  let now = 0;
  let id = 0;
  const turns = new Map();
  const timers = new Map();
  const running = new Map();
  performance.now = () => now;
  Object.defineProperty(Event.prototype, 'timeStamp', { get: () => now });
  window.requestAnimationFrame = (call) => (turns.set(id += 1, call), id);
  window.cancelAnimationFrame = (one) => turns.delete(one);
  window.setTimeout = (call, ms = 0, ...args) => (timers.set(id += 1, { at: now + ms, call: () => call(...args) }), id);
  window.clearTimeout = (one) => timers.delete(one);
  window.__tick = (read) => {
    now += frame;
    for (const [key, { at, call }] of timers) if (at <= now && timers.delete(key)) call();
    const turn = [...turns.values()];
    turns.clear();
    turn.forEach((call) => call(now));
    for (const animation of document.getAnimations()) {
      if (!running.has(animation)) {
        running.set(animation, now);
        animation.pause();
      }
      const end = animation.effect.getComputedTiming().endTime;
      if (now - running.get(animation) >= end) animation.finish();
      else animation.currentTime = now - running.get(animation);
    }
    return [now / 1000, ...read()];
  };
}

/** Runs in the page: plays the steps, and tells when each began and where everything was in each frame. */
async function play(steps, follow, lang, late, breathe) {
  /** With the button that grows out of a menu's glass, for the two are drawn as one. */
  const outline = (element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const [bud, x, y] = ['--bud', '--bud-x', '--bud-y'].map((name) => +style.getPropertyValue(name));
    if (!bud) return new DOMRect(left, top, right - left, bottom - top);
    const [l, t] = [Math.min(left, left + x - bud), Math.min(top, top + y - bud)];
    return new DOMRect(l, t, Math.max(right, left + x + bud) - l, Math.max(bottom, top + y + bud) - t);
  };
  const read = () => follow.map(({ select, way }) => {
    const element = [...document.querySelectorAll(select)].at(-1);
    if (!element) return null;
    if (way === 'size') {
      // Nor how large a text is that it hides or blurs.
      const { opacity, filter } = getComputedStyle(element);
      return opacity === '0' || filter !== 'none' ? null : element.getBoundingClientRect().width;
    }
    // A movie does not show what hangs over the screen's edge.
    if (way === 'left' || way === 'right') return Math.min(Math.max(outline(element)[way], 0), innerWidth);
    if (way !== 'fade' && way !== 'shade') return outline(element)[way];
    const { opacity, backgroundColor } = getComputedStyle(element);
    return way === 'fade' ? +opacity : opacity * (backgroundColor.match(/[\d.]+(?=\)$)/)?.[0] ?? 1);
  });
  const rows = [];
  const times = [];
  let over = false;
  const player = (async () => {
    for (const step of steps) {
      times.push([performance.now() / 1000]);
      await window.__simulator.play([step], { lang, late });
      times.at(-1).push(performance.now() / 1000);
    }
  })().finally(() => (over = true));
  while (!over) {
    rows.push(window.__tick(read));
    await new Promise((done) => breathe(done));
  }
  await player;
  return { rows, times };
}

/** What the simulator does when a finger starts `late`, a share of a frame after one. */
async function watch(browser, { steps, follow }, variant, late) {
  const [lang, theme] = variant.split('-');
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  try {
    page.on('pageerror', ({ message }) => console.error(message));
    // An edit made meanwhile must not change the page.
    await page.routeWebSocket(/.*/, () => {});
    await page.addInitScript(`{ const wait = setTimeout; window.__breathe = (done) => wait(done, 8); (${holdTime})(${FRAME * 1000}); }`);
    await page.goto(`${SERVER}/ios/?lang=${lang}&theme=${theme}`, { waitUntil: 'networkidle' });
    return await page.evaluate(`(${play})(${JSON.stringify(steps)}, ${JSON.stringify(follow)}, '${lang}', ${late}, window.__breathe)`);
  } finally {
    await page.close();
  }
}

const outlined = ({ rim, pours }) => rim || pours;

/** So many points a drop's sides seem to move as its tab's grey turns into glass, where it stands. */
const TURNS = 1;
/** From the last moment at which it stands. */
function begun(points) {
  const [, still] = points.find(([, value]) => value !== null) ?? [];
  return points.slice(Math.max(0, points.findIndex(([, value]) => value !== null && Math.abs(value - still) > TURNS) - 1));
}
/** The share of an outline's pictures, for as long as it `lasts`, that the ruler could not read. */
function lostOf({ lasts = Infinity }, curve) {
  const counted = curve.filter(([time]) => time <= begun(curve)[0][0] + lasts);
  return counted.filter(([, value]) => value === null).length / counted.length;
}

/** A button swells by less than this many points on each side, and its menu's first picture is further off. */
const LEAVES = 9;
/** And it does so for longer than this. */
const SWELLS = 0.1;

/** When the glass leaves its button: its left or its right side jumps then, the others may not. */
const leavesAt = (sides) => Math.min(...sides.map((curve) => {
  const points = curve.filter(([, value]) => value !== null);
  return points.find(([, value], i) => i && Math.abs(value - points[i - 1][1]) > LEAVES)?.[0] ?? Infinity;
}));
/** A tab bar that a finger holds stands for longer than this many seconds. */
const STANDS = 0.3;
/** When it begins to let go of the drop in it. */
function letsGoAt(bar) {
  const found = movements(bar, PIXEL);
  return found.find(([[from]], i) => i && from - found[i - 1].at(-1)[0] > STANDS)?.[0][0] ?? Infinity;
}
/** The tab bar that something is, or is in. */
const barOf = ({ follow }, one) => follow.find(({ name }) => name === (one.in ?? follow.find((other) => other.in === one.name)?.in));

/** The names of those two sides of an outline. */
const across = (name) => ['left', 'right'].map((way) => name.replace(/\w+$/, way));

/**
 * Of an outline, what the movie cannot show is no movement, and what it does after one touch is one, with its stops, for
 * as long as it `lasts`. Only a menu that pours out of its button does so after a wait of its own, and a tab bar lets go
 * when its finger does: a second one.
 */
function moves(one, curve, leaves, letsGo) {
  const found = movements(curve, outlined(one) ? PIXEL : 0);
  if (!outlined(one) || !found.length) return found.slice(0, one.first ? 1 : undefined);
  const whole = found.flat().filter(([, value]) => value !== null);
  const points = whole.filter(([time]) => time <= whole[1][0] + (one.lasts ?? Infinity));
  const pours = points.findIndex(([time], i) => i && time >= leaves);
  if (letsGo) {
    const held = begun(points).findLastIndex(([time]) => time <= letsGo) + 1;
    // A side that stands until then moves once.
    if (!held) return [begun(points)];
    const [down, up] = [begun(points).slice(0, held), begun(points).slice(held)];
    return up.length > 1 ? [down, [[letsGo, down.at(-1)[1]], ...up]] : [down];
  }
  // One without glass does not swell, and its menu is first seen on its way.
  if (one.pours && pours === 1 && !points[0][1]) return [[[points[1][0], null], ...points.slice(1)]];
  // One that goes back into its button does not wait.
  if (!one.pours || pours < 2 || points[pours][0] - points[1][0] < SWELLS) return [points];
  // Its first pictures are too small to read, so that it is first seen on its way.
  return [points.slice(0, pours), [[points[pours][0], null], ...points.slice(pours)]];
}

/** The movements of the i-th followed thing in the simulator, in the app's terms. */
function simulated(motion, i, { rows, times }) {
  const one = motion.follow[i];
  const { from, until } = span(motion, one, times);
  const curve = (i) => {
    const own = rows.map(([time, ...values]) => [time, values[i]]).filter(([, value]) => value !== null);
    const still = own.findLast(([time]) => time <= times[one.still][1])?.[1];
    const value = { size: (raw) => raw / still, fade: (raw) => raw, shade: (raw) => raw }[one.way] ?? ((raw) => raw - still);
    return own.filter(([time]) => time >= from && time <= until).map(([time, raw]) => [time, value(raw)]);
  };
  const bar = barOf(motion, one);
  return moves(one, curve(i), one.pours && leavesAt(across(one.name).map((name) => curve(motion.follow.findIndex((other) => other.name === name)))), bar && letsGoAt(curve(motion.follow.indexOf(bar))));
}

/** The movements of a followed thing in each recording of the app. */
async function theirs(one, bar) {
  const bars = bar && (await recordings(bar.name));
  const sides = one.pours ? await Promise.all(across(one.name).map(recordings)) : [];
  return (await recordings(one.name)).map(({ curve }, take) => moves(one, curve.filter(([, value]) => !outlined(one) || value !== null), leavesAt(sides.map((side) => side[take].curve)), bars && letsGoAt(bars[take].curve)));
}

/** A button swells alike whatever menu it opens: all recordings of it under the same finger. */
async function swells(motion, one) {
  const same = Object.values(motions).flatMap(({ steps, follow = [] }) => follow.filter((other) => other.way === one.way && steps[other.step].ms === motion.steps[one.step].ms && JSON.stringify(other.pours) === JSON.stringify(one.pours)));
  return (await Promise.all(same.map((other) => theirs(other)))).flat().filter((movements) => movements.length > 1).map(([swell]) => swell);
}

const percent = (share) => `${(share * 100).toFixed(2)}%`;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const name of names.length ? names : Object.keys(motions).filter((one) => motions[one].follow)) {
    const motion = motions[name];
    // The app's finger did not start on a frame either; the start nearest to its own agrees best.
    const seen = [];
    for (const late of [0, 1 / 3, 2 / 3]) seen.push(await watch(browser, motion, readJson(file(name, 'json')).variant, late));
    for (const [i, one] of motion.follow.entries()) {
      const { name: what } = one;
      const takes = await recordings(what);
      // What scrolls stands on whole pixels, and shows no smaller step.
      const steps = takes.every(({ curve }) => curve.every(([, value]) => value === null || Math.abs(value / PIXEL - Math.round(value / PIXEL)) < 0.01));
      const grain = Math.max(takes[0].grain, steps && ['x', 'y'].includes(one.way) ? PIXEL : 0);
      const lost = takes.map(({ curve }) => (outlined(one) ? lostOf(one, curve) : 0));
      if (Math.max(...lost) > LOST) {
        process.exitCode = 1;
        console.log(`FAIL  ${name}, ${what}: the ruler lost it in ${lost.map(percent).join(', ')} of the movie's pictures`);
        continue;
      }
      const apps = await theirs(one, barOf(motion, one));
      const [app] = apps;
      const tries = seen.map((run) => simulated(motion, i, run));
      if (tries.some((web) => web.length !== app.length)) {
        process.exitCode = 1;
        console.log(`FAIL  ${name}, ${what}: the app moves ${app.length} times, the simulator ${tries.map((web) => web.length).join(' or ')}`);
        continue;
      }
      const alike = apps.filter((other) => other.length === app.length);
      if (alike.length < apps.length) console.log(`      ${name}, ${what}: ${apps.length - alike.length} of ${apps.length} recordings move another number of times and are left out`);
      // How long a button swells before its menu leaves it is chance in the app. Here it leaves sooner on purpose, never later.
      if (app.length > 1 && one === motion.follow.find(({ pours, step }) => pours && step === one.step)) {
        const [ours, theirs] = [tries, alike].map((all) => all.map(([swells, pours]) => pours[0][0] - swells[1][0]));
        const [least, most] = [Math.min(...theirs), Math.max(...theirs)];
        const pass = ours.every((wait) => wait <= most + FRAME);
        if (!pass) process.exitCode = 1;
        console.log(`${pass ? 'pass' : 'FAIL'}  ${name}, ${what}: pours out ${ours[0].toFixed(3)} s after the button began to swell, the app after ${least.toFixed(3)} to ${most.toFixed(3)} s`);
      }
      const swell = one.pours && app.length > 1 ? await swells(motion, one) : null;
      app.forEach((points, n) => {
        const best = tries.map((web) => compareTakes(n === 0 && swell ? swell : alike.map((other) => other[n]), web[n], grain, one.pours)).reduce((a, b) => (b.pass > a.pass || (b.pass === a.pass && b.largest < a.largest) ? b : a));
        const { frames, distance, largest, median, when, later, only, spread, grain: least } = best;
        // On whole pixels a movement still has an end.
        const pass = best.pass && (!steps || Math.abs(later) <= FRAME);
        if (!pass) process.exitCode = 1;
        const own = spread && `the app's own spread of ${percent(spread)}`;
        const rests = {
          time: ` only within ${LOOSE * 1000} ms`, grain: ` only within the movie's grain (${percent(least)})`,
          spread: ` only within ${own}`, 'spread and grain': ` only within ${own} and the movie's grain (${percent(least)})`,
        }[only] ?? '';
        console.log(`${pass ? 'pass' : 'FAIL'}${rests}  ${name}, ${what}${app.length > 1 ? ` ${n + 1}` : ''}: at most ${percent(largest)} of ${+distance.toFixed(2)} off, at ${when.toFixed(3)} s, median ${percent(median)}, ends ${(later * 1000).toFixed(0)} ms later${!pass && own ? `, beyond ${own}` : ''}`);
        if (shows) for (const [time, own, ours] of frames) console.log(`  ${time.toFixed(3)} s  ${+own.toFixed(4)}  ${+ours.toFixed(4)}  ${percent((ours - own) / distance)}`);
      });
    }
  }
} finally {
  await browser.close();
}
