// The phone and a host's page in Chrome, for the tests of what no picture shows. They try a build of the tree they lie in, which `answer`
// gives to the browser: they need no server, and see no edit made meanwhile.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium } from 'playwright-core';
import { answer, filesOf, ORIGIN } from './browser.mjs';

export { ORIGIN };

const ROOT = join(import.meta.dirname, '..');
/** So many checks of a file run at the same time, each on a page of its own. */
const AT_ONCE = 8;

let files;
before(async () => {
  files = await filesOf(ROOT);
  files.set('/embed/test.html', readFileSync(join(ROOT, 'embed/test.html'), 'utf8').replace('./index.ts', '/embed.js'));
});
/** By `glass` of `open`, once a check needs it. */
const browsers = {};
after(() => Promise.all(Object.values(browsers).map(async (browser) => (await browser).close())));

const checks = [];
export const check = (name, run) => void checks.push([name, run]);
// Once the file has named them all.
setImmediate(() => describe('in Chrome', { concurrency: AT_ONCE }, () => {
  for (const [name, run] of checks) test(name, { timeout: 300_000 }, run);
}));

/** Adds the Android phone to what the pages get. */
export async function bringAndroid() {
  for (const [path, file] of await filesOf(ROOT, join(ROOT, 'android/vite.config.ts'))) files.set(path, file);
}

/**
 * A page of its own, closed after the test. What a test gives to `page.route` comes before the build, which `route.fallback()` leaves it to.
 * `change`: what to make of a text of the build. `fetchesAll`: every page and picture there is comes in the background, as for a visitor who
 * does not save data. To hand over 700 files takes longer than most checks. `glass`: what ios/glass draws, where all else has the glass of
 * theme.css: with a graphics processor that others use too, a screen takes ten times as long to come.
 */
export async function open(t, { change, fetchesAll = false, glass = false, ...options } = {}) {
  const browser = await (browsers[glass] ??= chromium.launch({ channel: 'chrome', args: glass ? [] : ['--disable-gpu', '--disable-software-rasterizer'] }));
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true, baseURL: ORIGIN, ...options });
  t.after(() => page.close());
  page.setDefaultTimeout(60_000);
  if (!fetchesAll) await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  await page.route(/./, (route) => {
    const file = join(ROOT, 'public', decodeURIComponent(new URL(route.request().url()).pathname));
    return existsSync(file) && !file.endsWith('/') ? route.fulfill({ path: file }) : answer(route, files, change);
  });
  return page;
}

/** Opens a page on the day of the demo account's pictures. `prepare`, one or several, runs in it, and in its frames, before anything else. */
export async function visit(t, path, { prepare = [], ...options } = {}) {
  const page = await open(t, options);
  for (const run of [prepare].flat()) await page.addInitScript(run);
  await page.clock.setSystemTime('2026-12-15T09:41:00+08:00');
  await page.goto(path);
  return page;
}

/** Waits until the screen stands: embed/test.html keeps in `told` what the element says. */
export const ready = (page, options) => page.waitForFunction(() => window.told.includes('ready'), undefined, options);
/** A host's page whose phone stands. */
export async function host(t, query = '', options) {
  const page = await visit(t, `/embed/test.html${query}`, options);
  await ready(page);
  return page;
}
/** The phone in its host's page. */
export const simulator = (page) => page.waitForSelector('tigerduck-simulator iframe').then((iframe) => iframe.contentFrame());
