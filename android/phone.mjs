// The Android phone on a host's page, for the tests that press and drag on it.
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

export const SERVER = 'http://localhost:5190';
const isUp = await fetch(`${SERVER}/android/`).then((answer) => answer.ok, () => false);
export const check = (name, run) => test(name, { skip: isUp ? false : 'npm run dev is not running', timeout: Number(process.env.LIMIT ?? 60_000) }, run);
export const LEFT = 100;
export const TOP = 50;
export const pause = (ms) => new Promise((done) => setTimeout(done, ms));

export let browser;
before(async () => {
  if (isUp) browser = await chromium.launch({ channel: 'chrome' });
});
after(() => browser?.close());

/** The phone in a frame on a page larger than it, as a host has it. `at` gives the page's place for one on the phone. */
export async function host(t, query, { prepare, before } = {}) {
  const page = await browser.newPage({ viewport: { width: 700, height: 1100 } });
  t.after(() => page.close());
  if (prepare) await page.addInitScript(prepare);
  await before?.(page);
  await page.goto(`${SERVER}/embed/test.html?loading=tap`);
  await page.evaluate(({ query, left, top }) => {
    window.heard = [];
    addEventListener('message', ({ data }) => heard.push({ ...data, at: performance.now() }));
    document.body.replaceChildren();
    // A page that scrolls would move the phone away from where the mouse goes.
    document.body.style.minHeight = 0;
    const frame = Object.assign(document.createElement('iframe'), { src: `/android/?${query}` });
    Object.assign(frame.style, { position: 'absolute', left: `${left}px`, top: `${top}px`, border: 0, width: '412px', height: '915px' });
    document.body.append(frame);
  }, { query, left: LEFT, top: TOP });
  await page.waitForFunction(() => heard.some(({ event }) => event === 'ready' || event === 'playing'));
  const phone = page.frames().find((frame) => frame.url().includes('/android/'));
  const tell = (message) => page.evaluate((message) => {
    heard.length = 0;
    window.told = performance.now();
    document.querySelector('iframe').contentWindow.postMessage({ type: 'tigerduck-simulator', ...message }, '*');
  }, message);
  return {
    page, phone, tell,
    at: (x, y) => [LEFT + x, TOP + y],
    menus: () => phone.locator('[role=menu]').count(),
    ready: () => page.waitForFunction(() => heard.findLast(({ event }) => event === 'ready')).then((found) => found.jsonValue()),
  };
}

/** The page that is in front. */
export const topOf = (phone) => phone.locator('.nav-page:not([inert])');

export const drag = async ({ page, at }, [x, y], [toX, toY]) => {
  await page.mouse.move(...at(x, y));
  await page.mouse.down();
  await page.mouse.move(...at(toX, toY), { steps: 8 });
  await page.mouse.up();
};

export const errorsOf = (page) => {
  const errors = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  return errors;
};
