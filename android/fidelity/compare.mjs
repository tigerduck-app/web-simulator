#!/usr/bin/env node
// Compares the Android simulator's shots with the app's by the rule of fidelity/README.md: compare.mjs [--variant a,b] [--diff] [screen...]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareControls, readArguments, startPixels } from '../../fidelity/compare.mjs';
import { CACHE, version } from './device.mjs';

export { startPixels };
export const SCREENS = join(import.meta.dirname, 'screens');
export const readJobs = (options) => readArguments({ screens: { type: 'string', default: SCREENS }, ...options });
export const pathOf = (folder, { variant, id }) => join(CACHE, folder, variant, id);
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Compares a screen's shots, writes its result and returns what to print. `error` is what went wrong in its steps. */
export async function compareScreen(pixels, job, { diff, error } = {}) {
  const name = `${job.id} ${job.variant}`.padEnd(30);
  const [app, web] = [pathOf(`reference/${version()}`, job), pathOf('shots', job)];
  for (const [path, what] of [[app, 'reference'], [web, 'shot']]) if (!existsSync(`${path}.json`)) return { pass: false, text: [name, `no ${what}`, error].filter(Boolean).join('  ') };
  const [picture, result] = [diff && `${pathOf('diff', job)}.png`, `${pathOf('results', job)}.json`];
  for (const path of [picture, result]) if (path) mkdirSync(dirname(path), { recursive: true });
  const pixel = await pixels.ask({ app: `${app}.png`, web: `${web}.png`, ignore: job.ignore, diff: picture });
  if (pixel.error) return { pass: false, text: `${name}  ${pixel.error}` };
  const controls = compareControls(json(`${app}.json`), json(`${web}.json`));
  writeFileSync(result, JSON.stringify({ ...pixel, controls, error, at: new Date().toISOString() }));
  const { whole, worst, over } = pixel;
  const pass = !error && whole <= 0.004 && worst.share <= 0.03 && !controls.length;
  const percent = (share) => `${(share * 100).toFixed(2)}%`.padStart(7);
  const lines = controls.map(({ problem, kind, label, app: wanted, web: got }) => `    ${problem} ${kind} "${label}": app ${wanted}${got ? `, simulator ${got}` : ''}`);
  lines.unshift([name, percent(whole), `worst ${percent(worst.share)} at ${`${worst.x},${worst.y}`.padEnd(7)}`, `blocks over ${over}`, `controls ${controls.length}`, pass ? 'pass' : 'FAIL', error].filter(Boolean).join('  '));
  return { pass, text: lines.join('\n') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, jobs } = readJobs();
  const pixels = startPixels();
  for (const job of jobs) {
    const { pass, text } = await compareScreen(pixels, job, values);
    console.log(text);
    if (!pass) process.exitCode = 1;
  }
  pixels.end();
}
