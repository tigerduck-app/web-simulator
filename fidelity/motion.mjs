#!/usr/bin/env node
// Compares how the app and the simulator move: motion.mjs [--again] [--frames] [name in reference/motions.json...]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { FRAME, compare, movements } from './curves.mjs';
import { CACHE, version } from './reference/simulator.mjs';

const SERVER = 'http://localhost:5190';
const { values: { again, frames: shows }, positionals: names } = parseArgs({ allowPositionals: true, options: { again: { type: 'boolean' }, frames: { type: 'boolean' } } });
const motions = JSON.parse(readFileSync(join(import.meta.dirname, 'reference/motions.json'), 'utf8'));
const folder = join(CACHE, 'reference', version(), 'motion');
const file = (name, end) => join(folder, `${name}.${end}`);
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** When the step before one that is followed ends, and when the next one that is no wait begins. */
const span = ({ steps }, { step }, times) => {
  const next = steps.findIndex((other, i) => i > step && !('wait' in other));
  return { from: times[step][0], until: next < 0 ? Infinity : times[next][0] };
};

const ruler = join(import.meta.dirname, 'motion.py');

/** The app's curves, from its movie, kept beside it until the movie, what is followed or the ruler changes. */
function measure(name) {
  const motion = motions[name];
  const { startedAt, steps } = readJson(file(name, 'json'));
  const times = steps.map(({ from, until }) => [from, until]);
  const ask = motion.follow.map(({ name: what, strip, way, still, ...one }) => ({
    name: what, strip, way, still: times[still][1], ...span(motion, one, times),
  })).map((one) => ({ ...one, until: Math.min(one.until, 1e6) }));
  const asked = JSON.stringify([startedAt, ask]);
  const kept = file(name, 'curves.json');
  if (!again && existsSync(kept) && statSync(kept).mtimeMs > statSync(ruler).mtimeMs && readJson(kept).asked === asked) return readJson(kept).curves;
  const curves = JSON.parse(execFileSync('uv', ['run', '--quiet', '--no-project', '--with', 'numpy', '--with', 'scipy', 'python', ruler],
    { input: JSON.stringify({ movie: file(name, 'mov'), ask }), maxBuffer: 1e8, encoding: 'utf8' }));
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
  const read = () => follow.map(({ select, way }) => {
    const element = [...document.querySelectorAll(select)].at(-1);
    if (!element) return null;
    if (way === 'x' || way === 'y') return element.getBoundingClientRect()[way];
    if (way === 'size') return element.getBoundingClientRect().width;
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
    over = true;
  })();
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

const moves = ({ first }, curve) => movements(curve).slice(0, first ? 1 : undefined);

/** The movements of the i-th followed thing in the simulator, in the app's terms. */
function simulated(motion, i, { rows, times }) {
  const one = motion.follow[i];
  const { from, until } = span(motion, one, times);
  const own = rows.map(([time, ...values]) => [time, values[i]]).filter(([, value]) => value !== null);
  const still = own.findLast(([time]) => time <= times[one.still][1])?.[1];
  const value = { x: (raw) => raw - still, y: (raw) => raw - still, size: (raw) => raw / still }[one.way] ?? ((raw) => raw);
  return moves(one, own.filter(([time]) => time >= from && time <= until).map(([time, raw]) => [time, value(raw)]));
}

const percent = (share) => `${(share * 100).toFixed(2)}%`;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const name of names.length ? names : Object.keys(motions).filter((one) => motions[one].follow)) {
    const motion = motions[name];
    const theirs = measure(name);
    // The app's finger did not start on a frame either; the start nearest to its own agrees best.
    const seen = [];
    for (const late of [0, 1 / 3, 2 / 3]) seen.push(await watch(browser, motion, readJson(file(name, 'json')).variant, late));
    motion.follow.forEach((one, i) => {
      const { name: what } = one;
      const { grain, curve } = theirs[what];
      const app = moves(one, curve);
      const tries = seen.map((run) => simulated(motion, i, run));
      if (tries.some((web) => web.length !== app.length)) {
        process.exitCode = 1;
        return console.log(`FAIL  ${name}, ${what}: the app moves ${app.length} times, the simulator ${tries.map((web) => web.length).join(' or ')}`);
      }
      app.forEach((points, n) => {
        const best = tries.map((web) => compare(points, web[n], grain)).reduce((a, b) => (b.pass > a.pass || (b.pass === a.pass && b.largest < a.largest) ? b : a));
        const { frames, distance, largest, median, when, later, pass } = best;
        if (!pass) process.exitCode = 1;
        console.log(`${pass ? 'pass' : 'FAIL'}  ${name}, ${what}${app.length > 1 ? ` ${n + 1}` : ''}: at most ${percent(largest)} of ${+distance.toFixed(2)} off, at ${when.toFixed(3)} s, median ${percent(median)}, ends ${(later * 1000).toFixed(0)} ms later`);
        if (shows) for (const [time, own, ours] of frames) console.log(`  ${time.toFixed(3)} s  ${+own.toFixed(4)}  ${+ours.toFixed(4)}  ${percent((ours - own) / distance)}`);
      });
    });
  }
} finally {
  await browser.close();
}
