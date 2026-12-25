#!/usr/bin/env node
// Compares how the app and the simulator move: motion.mjs [--curve] [motion...], from what record.mjs recorded.
//   --curve   prints both at every moment
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pick, readScreens } from '../../fidelity/reference/screens.mjs';
import { openChrome } from './chrome.mjs';
import { CACHE, version } from './device.mjs';

/** At most this share of the way apart, at every moment, as in fidelity/README.md. */
const LIMIT = 0.008;
const { values, positionals } = parseArgs({ allowPositionals: true, options: { curve: { type: 'boolean' } } });
const motions = JSON.parse(readFileSync(join(import.meta.dirname, 'motions.json'), 'utf8'));
const screens = readScreens(join(import.meta.dirname, 'screens'));

/** As shares of the way from where it began to where it ended, without the time before and after. */
function shares(curve) {
  const [from, to] = [curve[0][1], curve.at(-1)[1]];
  return curve.map(([time, value]) => [time, (value - from) / (to - from)]);
}
function at(curve, time) {
  if (time <= curve[0][0]) return curve[0][1];
  const i = curve.findIndex(([one]) => one >= time);
  if (i < 0) return curve.at(-1)[1];
  const [[a, from], [b, to]] = [curve[i - 1], curve[i]];
  return from + ((to - from) * (time - a)) / (b - a);
}

/**
 * The app's moments, without those at which the device was late: it then showed one picture twice, or one from before a leap of more
 * than twice the next step. Where it was late to start, how long it stood before is no part of the motion.
 */
function onTime(app) {
  const share = (i) => app[i]?.[1] ?? 1;
  const isLate = (i) => share(i) < 0.98 && share(i + 1) > 0.02 && (share(i) === share(i - 1) || share(i) === share(i + 1) || share(i + 1) - share(i) > 2 * Math.max(0.02, share(i + 2) - share(i + 1)));
  const late = app.map((_, i) => isLate(i));
  const starts = app.findIndex(([, share], i) => share > 0.02 && !late[i]);
  return app.filter(([time, share], i) => !late[i] && !(late[starts - 1] && share <= 0.02 && time < app[starts][0] && time > app[starts][0] - 0.15));
}

/** A movie's times are a millisecond or two off the frames, of which the device draws 60 in a second: this puts them back. */
function onFrames(curve) {
  const FRAME = 1 / 60;
  const moving = curve.filter(([, share]) => share > 0.001 && share < 0.999);
  const off = moving.map(([time]) => time - moving[0][0]).map((time) => time - Math.round(time / FRAME) * FRAME);
  const phase = moving[0][0] + off.reduce((sum, one) => sum + one, 0) / off.length;
  return curve.map(([time, share]) => [phase + Math.round((time - phase) / FRAME) * FRAME, share]);
}

/** How far the simulator is from the app, with the two set beside each other where they are closest all in all. */
function compare(app, web) {
  const starts = app.find(([, share]) => share > 0.02)[0];
  const began = web.find(([, share]) => share > 0.02)[0];
  let best = { mean: Infinity };
  for (let shift = -0.15; shift <= 0.15; shift += 0.0005) {
    const off = app.map(([time, share]) => Math.abs(share - at(web, time - starts + began + shift)));
    const mean = off.reduce((sum, one) => sum + one, 0) / off.length;
    if (mean < best.mean) best = { worst: Math.max(...off), shift: began - starts + shift, mean };
  }
  return best;
}

const { open, close } = await openChrome();
for (const name of pick(Object.keys(motions), positionals)) {
  const { from, step, variant = 'en-light', follow, select } = motions[name];
  const movie = join(CACHE, 'reference', version(), 'motion', `${name}.mp4`);
  if (!existsSync(movie)) {
    console.log(`${name}: no recording`);
    continue;
  }
  const { stdout, stderr } = spawnSync('uv', ['run', '--quiet', '--no-project', '--with', 'numpy', 'python', join(import.meta.dirname, 'motion.py')], { input: JSON.stringify({ movie, ...follow }), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (!stdout) throw new Error(stderr);
  const app = shares(JSON.parse(stdout));

  const { page, done } = await open(variant);
  await page.evaluate(async ({ steps, lang }) => window.__simulator.play(steps, { lang, instant: true }), { steps: screens[from].steps, lang: variant.slice(0, 2) });
  await page.evaluate(() => delete document.documentElement.dataset.instant);
  const web = shares(await page.evaluate(async ({ step, lang, way, at, select }) => {
    const read = {
      left: (one) => one.getBoundingClientRect().left,
      // Where its round corner begins on the line that the movie is read at.
      top: (one) => {
        const round = parseFloat(getComputedStyle(one).borderTopLeftRadius);
        return Math.min(innerHeight, one.getBoundingClientRect().top + round - Math.sqrt(round ** 2 - (round - at) ** 2));
      },
      // What an element with an opacity or a see-through color covers grows as light or dark as it does.
      shade: (one) => (one.matches('.dialog-behind') ? parseFloat(getComputedStyle(one).backgroundColor.split('/')[1] ?? getComputedStyle(one).backgroundColor.split(',')[3]) : parseFloat(getComputedStyle(one).opacity)),
    }[way];
    const gone = { left: innerWidth, top: innerHeight, shade: 0 }[way];
    const curve = [];
    const began = document.timeline.currentTime;
    const over = new Promise((finish) => {
      // The time a frame is drawn for, which what moves goes by too.
      const look = (now) => {
        const one = document.querySelector(select);
        curve.push([(now - began) / 1000, one && !(way === 'left' && document.querySelectorAll(select.split(':')[0]).length < 2) ? read(one) : gone]);
        if (now - began < 1600) requestAnimationFrame(look);
        else finish();
      };
      requestAnimationFrame(look);
    });
    setTimeout(() => window.__simulator.play([step], { lang }), 200);
    await over;
    return curve;
  }, { step, lang: variant.slice(0, 2), way: follow.way, at: follow.at, select }));
  await done();

  const steady = onTime(onFrames(app));
  const { worst, mean, shift } = compare(steady, web);
  if (values.curve) for (const [time, share] of steady) if (share > 0.001 && share < 0.999) console.log(`${time.toFixed(3)}  ${(share * 100).toFixed(1).padStart(6)}%  ${(at(web, time + shift) * 100).toFixed(1).padStart(6)}%`);
  const seen = steady.filter(([, share]) => share > 0.001 && share < 0.999).length;
  const pass = worst <= LIMIT;
  console.log(`${name.padEnd(14)} worst ${(worst * 100).toFixed(2).padStart(6)}% of the way  mean ${(mean * 100).toFixed(2)}%  ${seen} frames, ${app.length - steady.length} late  ${pass ? 'pass' : 'FAIL'}`);
  if (!pass) process.exitCode = 1;
}
await close();
