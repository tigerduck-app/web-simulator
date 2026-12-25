#!/usr/bin/env node
// Shoots the Android simulator in Chrome and compares it with the app: shoot.mjs [--variant zh-light,...] [--diff] [screen...]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { openChrome } from './chrome.mjs';
import { compareScreen, pathOf, readJobs, startPixels } from './compare.mjs';
import { version } from './device.mjs';

const json = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : []);
const { values, jobs } = readJobs();
const { open, close } = await openChrome();
const pixels = startPixels();
try {
  for (const job of jobs) {
    const { page, picture, errors, done } = await open(job.variant);
    const { error, elements } = await page.evaluate(async ({ steps, lang, app }) => {
      const { play, settled, elements } = window.__simulator;
      const error = await play(steps, { lang, instant: true, app }).then(() => undefined, (reason) => reason.message);
      await settled();
      return { error, elements: elements() };
    }, { steps: job.steps, lang: job.variant.slice(0, 2), app: json(`${pathOf(`reference/${version()}`, job)}.json`) });
    const shot = pathOf('shots', job);
    mkdirSync(dirname(shot), { recursive: true });
    writeFileSync(`${shot}.png`, await picture());
    writeFileSync(`${shot}.json`, `[\n${elements.map((element) => JSON.stringify(element)).join(',\n')}\n]\n`);
    await done();
    const { pass, text } = await compareScreen(pixels, job, { diff: values.diff, error });
    console.log([text, ...new Set(errors.map((line) => `    page: ${line}`))].join('\n'));
    if (!pass) process.exitCode = 1;
  }
} finally {
  pixels.end();
  await close();
}
