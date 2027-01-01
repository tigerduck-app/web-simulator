#!/usr/bin/env node
// Compares the simulator's shots with the app's: compare.mjs [--variant a,b] [--diff] [screen...]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { pick, readScreens } from './reference/screens.mjs';
import { CACHE, VARIANTS, version } from './reference/simulator.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDTH = 402;
const HEIGHT = 874;
const NEAR = 2;
const CONTROLS = new Set(['button', 'link', 'switch', 'field', 'tab']);

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** The command line's options, and every screen it names in every variant it names. */
export function readArguments(options) {
  try {
    return parse(options);
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}

function parse(options = {}) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { variant: { type: 'string', default: 'zh-light' }, diff: { type: 'boolean' }, ...options },
  });
  const variants = values.variant.split(',');
  const wrong = variants.filter((variant) => !VARIANTS.includes(variant));
  if (wrong.length) throw new Error(`no variant ${wrong.join(', ')}; there are ${VARIANTS.join(', ')}`);
  const screens = readScreens(values.screens ?? join(HERE, 'screens'));
  const chosen = pick(Object.keys(screens), positionals).map((id) => ({ id, ignore: [], ...screens[id] }));
  return { values, positionals, jobs: variants.flatMap((variant) => chosen.map((screen) => ({ ...screen, variant }))) };
}

/** A running compare.py, which answers what it is asked in order. */
export function startPixels() {
  const packages = ['--with', 'pillow', '--with', 'numpy'];
  const child = spawn('uv', ['run', '--quiet', '--no-project', ...packages, join(HERE, 'compare.py')], { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = [];
  let ended = '';
  const end = (reason) => {
    ended ||= `compare.py: ${reason}`;
    waiting.splice(0).forEach((answer) => answer({ error: ended }));
  };
  createInterface({ input: child.stdout }).on('line', (line) => waiting.shift()?.(JSON.parse(line)));
  child.on('error', (error) => end(error.message));
  child.on('close', (code) => end(`ended with ${code}`));
  child.stdin.on('error', () => {});
  return {
    ask: (job) => new Promise((answer) => {
      if (ended) return answer({ error: ended });
      waiting.push(answer);
      child.stdin.write(`${JSON.stringify(job)}\n`);
    }),
    end: () => child.stdin.end(),
  };
}

const plain = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The app lists its tabs as buttons after their bar. The simulator's are tabs, and so are its segments higher up. */
function tabsOf(elements) {
  const at = elements.findIndex(({ kind }) => kind === 'tabbar');
  if (at < 0) return elements.filter(({ kind, frame }) => kind === 'tab' && frame[1] > HEIGHT - 120);
  return elements.filter(({ frame }, index) => index >= at && frame[1] >= elements[at].frame[1]);
}

/** Labelled controls with the sides [left, top, right, bottom] of what shows of them above the tab bar. */
function visibleControls(elements, bar) {
  const tabs = new Set(tabsOf(elements));
  return elements.filter(({ kind, label }) => CONTROLS.has(kind) && plain(label)).map((element) => {
    const { kind, label, frame: [x, y, w, h] } = element;
    const bottom = tabs.has(element) ? HEIGHT : bar;
    return { kind, label: plain(label), sides: [Math.max(0, x), Math.max(0, y), Math.min(WIDTH, x + w), Math.min(bottom, y + h)] };
  }).filter(({ sides: [left, top, right, bottom] }) => right - left > NEAR && bottom - top > NEAR);
}

/** iOS's keyboard with the bar of words above it: the system's, which the simulator leaves to the visitor's own. */
function keyboardOf(app) {
  const keyboard = app.find(({ kind }) => kind === 'keyboard');
  if (!keyboard) return null;
  const top = keyboard.frame[1] - 45;
  return [0, top, WIDTH, HEIGHT - top];
}

/** The room under what floats over the end of a page without a keyboard: that of the home indicator. */
const FOOT = 34;

/** Where a control floats over the keyboard in the app and, as far from it, over the end of the page in the simulator, which draws no keyboard. */
function floatersOf(app, web) {
  const keyboard = keyboardOf(app);
  if (!keyboard) return [];
  const [, keys] = keyboard;
  return app.filter(({ kind, label, frame: [, y, , h] }) => CONTROLS.has(kind) && plain(label) && keys - y - h > 0 && keys - y - h < 24).flatMap((one) => {
    const [x, y, w, h] = one.frame;
    const down = HEIGHT - FOOT - keys;
    const cut = (at) => Math.min(WIDTH, Math.max(0, at));
    const same = web.find(({ kind, label, frame: [left, top, width, height] }) => CONTROLS.has(kind) && plain(label) === plain(one.label)
      && Math.max(Math.abs(cut(left) - cut(x)), Math.abs(cut(left + width) - cut(x + w)), Math.abs(top - y - down), Math.abs(top + height - y - h - down)) <= NEAR);
    return same ? [{ control: one, places: [one.frame, same.frame] }] : [];
  });
}

/** iOS shows its home indicator in some shots. The simulator has none, for there is no Home Screen to go to. */
export const INDICATOR = [128, 860, 146, 7];

/** The app's controls that the simulator lacks or has elsewhere. */
export function compareControls(all, web) {
  const [, keys] = keyboardOf(all) ?? [0, HEIGHT];
  const floating = new Set(floatersOf(all, web).map(({ control }) => control));
  // SwiftUI lists the text inside some controls as a control again, right after the whole.
  const inner = ({ label, frame }, whole) => whole && String(frame) === String(whole.frame) && plain(whole.label).includes(plain(label));
  // A list's row that is one button speaks for the buttons in it, which are still listed after it.
  let row = null;
  const within = ({ kind, frame: [x, y, w, h] }, i) => {
    if (row && kind === 'button' && x >= row[0] && y >= row[1] && x + w <= row[0] + row[2] && y + h <= row[1] + row[3]) return true;
    if (kind === 'cell' || kind === 'tabbar') row = null;
    else if (kind === 'button' && all[i - 1]?.kind === 'cell' && String(all[i - 1].frame) === String([x, y, w, h])) row = [x, y, w, h];
    return false;
  };
  const app = all.filter((element, i) => element.frame[1] < keys && !(CONTROLS.has(all[i - 1]?.kind) && inner(element, all[i - 1])) && !within(element, i));
  const bar = Math.min(HEIGHT, ...[...tabsOf(app), ...tabsOf(web)].map(({ frame }) => frame[1]));
  const others = visibleControls(web, bar);
  const gap = (a, b) => Math.max(...a.map((side, i) => Math.abs(side - b[i])));
  // iOS ends a field that is written in where the keyboard begins.
  const above = (kind, [left, top, right, bottom]) => [left, top, right, kind === 'field' ? Math.min(bottom, keys) : bottom];
  return visibleControls(app.filter((element) => !floating.has(element)), bar).flatMap(({ kind, label, sides }) => {
    const [nearest] = others.filter((other) => other.label === label).sort((a, b) => gap(sides, a.sides) - gap(sides, b.sides));
    if (!nearest) return [{ problem: 'missing', kind, label, app: sides }];
    return gap(above(kind, sides), above(kind, nearest.sides)) > NEAR ? [{ problem: 'moved', kind, label, app: sides, web: nearest.sides }] : [];
  });
}

export const pathOf = (folder, { variant, id }) => join(CACHE, folder, variant, id);

/** Where the app's shot of a screen is, without an extension, or null. */
export function referenceOf(job) {
  if (!existsSync(join(CACHE, 'reference/version'))) return null;
  const path = pathOf(`reference/${version()}`, job);
  return existsSync(`${path}.png`) ? path : null;
}

/** What the app's shots of a screen and of those it comes from show. A step scrolls as far as there, to what may be out of sight at the end. */
export const shownOnTheWay = ({ chain, variant }) => chain.map((id) => `${referenceOf({ id, variant })}.json`).filter(existsSync).flatMap(readJson);

/** Compares a screen's shots, writes its result and returns what to print. `error` is what went wrong in its steps. */
export async function compareScreen(pixels, job, { diff, error } = {}) {
  const name = `${job.id} ${job.variant}`.padEnd(36);
  const stop = (reason) => ({ pass: false, text: [name, reason, error].filter(Boolean).join('  ') });
  const app = referenceOf(job);
  const web = pathOf('shots', job);
  if (!app) return { ...stop('no reference'), pass: !error };
  if (!existsSync(`${web}.png`)) return stop('no shot');
  const picture = diff && `${pathOf('diff', job)}.png`;
  const result = `${pathOf('results', job)}.json`;
  for (const path of [picture, result]) if (path) mkdirSync(dirname(path), { recursive: true });
  const elements = existsSync(`${app}.json`) ? readJson(`${app}.json`) : undefined;
  const keyboard = elements && keyboardOf(elements);
  // With the shadow of its glass.
  const floating = elements ? floatersOf(elements, readJson(`${web}.json`)).flatMap(({ places }) => places).map(([x, y, w, h]) => [x - 8, y - 8, w + 16, h + 16]) : [];
  const pixel = await pixels.ask({ app: `${app}.png`, web: `${web}.png`, ignore: [...job.ignore, INDICATOR, ...floating, ...(keyboard ? [keyboard] : [])], diff: picture });
  if (pixel.error) return stop(pixel.error);
  const controls = elements && compareControls(elements, readJson(`${web}.json`));
  writeFileSync(result, JSON.stringify({ ...pixel, controls, error, at: new Date().toISOString() }));

  const { whole, worst } = pixel;
  const pass = !error && whole <= 0.004 && worst.share <= 0.03 && !controls?.length;
  const percent = (share) => `${(share * 100).toFixed(1)}%`.padStart(6);
  const sides = (values) => values.map((value) => +value.toFixed(1)).join(' ');
  const lines = (controls ?? []).map(({ problem, kind, label, app: wanted, web: got }) =>
    `    ${problem} ${kind} "${label}": app ${sides(wanted)}${got ? `, simulator ${sides(got)}` : ''}`);
  const block = `worst ${percent(worst.share)} at ${`${worst.x},${worst.y}`.padEnd(7)}`;
  lines.unshift([name, percent(whole), block, `controls ${controls?.length ?? '-'}`, pass ? 'pass' : 'FAIL', error].filter(Boolean).join('  '));
  return { pass, text: lines.join('\n') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, jobs } = readArguments();
  const pixels = startPixels();
  for (const job of jobs) {
    const { pass, text } = await compareScreen(pixels, job, values);
    console.log(text);
    if (!pass) process.exitCode = 1;
  }
  pixels.end();
}
