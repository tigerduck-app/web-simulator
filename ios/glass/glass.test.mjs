// The glass in Chrome: it draws, rests, and gives way to the glass of theme.css. Needs `npm run dev`; without the server it is left out.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const SERVER = 'http://localhost:5190';
const isUp = await fetch(`${SERVER}/ios/index.html`).then((answer) => answer.ok, () => false);
const check = (name, run) => test(name, { skip: isUp ? false : 'npm run dev is not running', timeout: 30_000 }, run);

let browser;
before(async () => {
  if (isUp) browser = await chromium.launch({ channel: 'chrome' });
});
after(() => browser?.close());

const DRAWN = '.tabbar[data-glass-drawn]';

async function phone(t, prepare) {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  await page.addInitScript(() => {
    const get = OffscreenCanvas.prototype.getContext;
    OffscreenCanvas.prototype.getContext = function (type, ...rest) {
      const context = window.__noWebGL && type === 'webgl2' ? null : get.call(this, type, ...rest);
      if (type === 'webgl2') window.__gl = context;
      return context;
    };
  });
  if (prepare) await page.addInitScript(prepare);
  await page.clock.setSystemTime('2026-12-15T09:41:00+08:00');
  await page.goto(`${SERVER}/ios/?lang=en&theme=dark`);
  await page.waitForFunction(() => window.__simulator);
  return page;
}

/** The colour of the tab bar's glass at a point of the bar. */
const colour = (page, x, y) => page.evaluate(([x, y]) => {
  const canvas = document.querySelector('.tabbar > .glass-view');
  const [bar, box] = [canvas.parentElement.getBoundingClientRect(), canvas.getBoundingClientRect()];
  const scale = canvas.width / box.width;
  return [...canvas.getContext('2d').getImageData((bar.x - box.x + x) * scale, (bar.y - box.y + y) * scale, 1, 1).data];
}, [x, y]);

check('it shows what lies under it, and follows', async (t) => {
  const page = await phone(t);
  await page.waitForSelector(DRAWN);
  await page.evaluate(() => {
    const patch = document.createElement('div');
    patch.id = 'patch';
    patch.style.cssText = 'position:absolute;left:0;top:760px;width:200px;height:114px;background:rgb(255, 0, 0)';
    document.querySelector('.nav-page').append(patch);
  });
  await page.waitForTimeout(200);
  const [red, , blue] = await colour(page, 60, 58);
  assert.ok(red > blue + 60, `red shines through: ${red} ${blue}`);
  await page.evaluate(() => (document.querySelector('#patch').style.transform = 'translateX(200px)'));
  await page.waitForTimeout(200);
  const [left, , there] = await colour(page, 60, 58);
  const [right] = await colour(page, 300, 58);
  assert.ok(Math.abs(left - there) < 12 && right > left + 60, `it moved along: ${left} ${right}`);
});

check('it does nothing while nothing changes', async (t) => {
  const page = await phone(t);
  await page.waitForSelector(DRAWN);
  await page.waitForTimeout(1500);
  const frames = await page.evaluate(async () => {
    let count = 0;
    const ask = window.requestAnimationFrame;
    window.requestAnimationFrame = (run) => ((count += 1), ask(run));
    await new Promise((done) => setTimeout(done, 1000));
    return count;
  });
  assert.equal(frames, 0);
});

check('it gives way when the graphics processor goes, and comes back', async (t) => {
  const page = await phone(t);
  await page.waitForSelector(DRAWN);
  await page.evaluate(() => (window.__gone = window.__gl.getExtension('WEBGL_lose_context')).loseContext());
  await page.waitForSelector(DRAWN, { state: 'detached' });
  await page.evaluate(() => window.__gone.restoreContext());
  await page.waitForSelector(DRAWN);
  const [, , , alpha] = await colour(page, 100, 58);
  assert.equal(alpha, 255);
});

check('without WebGL2 the page has its other glass', async (t) => {
  const errors = [];
  const page = await phone(t, () => (window.__noWebGL = true));
  page.on('pageerror', (error) => errors.push(error));
  await page.waitForTimeout(800);
  assert.equal(await page.locator('.glass-view').count(), 0);
  assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('.tabbar'), '::before').backdropFilter), /blur/);
  assert.deepEqual(errors, []);
});
