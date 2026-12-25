// What a visitor's pointer and keys and their host can do to the Android phone between two pictures. Needs `npm run dev` and Chrome; without the
// server it is left out.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const SERVER = 'http://localhost:5190';
const isUp = await fetch(`${SERVER}/android/`).then((answer) => answer.ok, () => false);
const check = (name, run) => test(name, { skip: isUp ? false : 'npm run dev is not running', timeout: 60_000 }, run);
const LEFT = 100;
const TOP = 50;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

let browser;
before(async () => {
  if (isUp) browser = await chromium.launch({ channel: 'chrome' });
});
after(() => browser?.close());

/** The phone in a frame on a page larger than it, as a host has it. `at` gives the page's place for one on the phone. */
async function host(t, query, { prepare } = {}) {
  const page = await browser.newPage({ viewport: { width: 700, height: 1100 } });
  t.after(() => page.close());
  if (prepare) await page.addInitScript(prepare);
  await page.goto(`${SERVER}/embed/test.html?loading=tap`);
  await page.evaluate(({ query, left, top }) => {
    window.heard = [];
    addEventListener('message', ({ data }) => heard.push({ ...data, at: performance.now() }));
    document.body.replaceChildren();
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

check('leaves out what its host sends that it does not know', async (t) => {
  const { page, phone, tell, ready } = await host(t, 'lang=en');
  const wrong = [];
  page.on('pageerror', (error) => wrong.push(error.message));
  await tell({ screen: 'home-all', lang: 'fr', theme: 'blue', interval: 800, turn: 'x' });
  const { lang, screen } = await ready();
  assert.deepEqual([lang, screen], ['en', 'home-all']);
  assert.equal(await phone.getByRole('radio', { name: 'All' }).getAttribute('aria-checked'), 'true');
  assert.deepEqual(wrong, []);
});

check('leaves the way to a screen for another one at once', async (t) => {
  const { page, tell, ready } = await host(t, 'lang=en&screen=home-menu&interval=15000');
  await tell({ screen: 'home', interval: '' });
  const { at, screen } = await ready();
  assert.equal(screen, 'home');
  assert.ok(at - await page.evaluate(() => told) < 2000);
});

check("takes a mouse's second button for a long press, and shows no menu of the browser", async (t) => {
  const { page, phone, at, menus } = await host(t, 'lang=en');
  await phone.evaluate(() => {
    window.kept = [];
    addEventListener('contextmenu', (event) => setTimeout(() => kept.push(event.defaultPrevented)));
  });
  await page.mouse.click(...at(200, 490), { button: 'right' });
  await phone.getByRole('menuitem', { name: 'Ignore', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await phone.waitForFunction(() => !document.querySelector('[role=menu]'));
  await page.mouse.click(...at(200, 700), { button: 'right' });
  await pause(100);
  assert.deepEqual(await phone.evaluate(() => kept), [true, true]);
  assert.equal(await menus(), 0);
});

check('lets go of a button that was let go outside what it was pressed on', async (t) => {
  const { page, phone, at, menus } = await host(t, 'lang=en');
  const time = () => phone.locator('.time-picked').innerText();
  // Down from the time machine's track, and later over it with no button.
  await page.mouse.move(...at(300, 322));
  await page.mouse.down();
  await page.mouse.move(...at(300, 375), { steps: 3 });
  await page.mouse.up();
  await page.mouse.move(...at(300, 322), { steps: 3 });
  await page.mouse.move(...at(120, 322), { steps: 5 });
  assert.equal(await time(), '09:41');
  // Off a row before it is a long press, and then over the edge of the phone.
  for (const place of [at(200, 700), [LEFT + 200, 20]]) {
    await page.mouse.move(...at(200, 490));
    await page.mouse.down();
    await page.mouse.move(...place);
    await page.mouse.up();
    await pause(600);
    assert.equal(await menus(), 0);
  }
  // One that stays is one.
  await page.mouse.move(...at(200, 490));
  await page.mouse.down();
  await pause(600);
  await page.mouse.up();
  assert.equal(await menus(), 1);
});

check('fetches Roboto only where the system has none', async (t) => {
  const fonts = [];
  const listen = (page) => page.on('request', (request) => request.resourceType() === 'font' && fonts.push(request.url()));
  const page = await browser.newPage();
  t.after(() => page.close());
  listen(page);
  // A system that has it measures its letters wider or narrower than what stands behind it.
  const pretend = (has) => {
    const { measureText } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.measureText = function (text) {
      return /Roboto/.test(this.font) ? { width: has ? 1 : measureText.call(Object.assign(this, { font: this.font.replace(/"?Roboto"?, ?/, '') }), text).width } : measureText.call(this, text);
    };
  };
  await page.addInitScript(`(${pretend})(true)`);
  await page.goto(`${SERVER}/android/?lang=en`);
  await page.getByText('Good morning').waitFor();
  assert.equal(fonts.length, 0);
  const other = await browser.newPage();
  t.after(() => other.close());
  listen(other);
  await other.addInitScript(`(${pretend})(false)`);
  await other.goto(`${SERVER}/android/?lang=en`);
  await other.getByText('Good morning').waitFor();
  assert.equal(fonts.length, 1);
  assert.ok(await other.evaluate(() => [...document.fonts].some(({ family, status }) => /Roboto/.test(family) && status === 'loaded')));
});
