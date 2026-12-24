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

async function phone(t, prepare, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor });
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

/** A red box in the page, and whether the bar's glass is red at its left and at its right. */
const box = (page, style, act = '') => page.evaluate(([style, act]) => {
  const patch = document.createElement('div');
  patch.id = 'patch';
  patch.style.cssText = `position:absolute;left:0;top:760px;width:200px;height:114px;background:rgb(255, 0, 0);${style}`;
  document.querySelector('.nav-page').append(patch);
  new Function('patch', act)(patch);
}, [style, act]);
const reds = async (page) => {
  const [left, right] = [await colour(page, 60, 58), await colour(page, 300, 58)];
  return [left, right].map(([red, , blue]) => red > blue + 60);
};

check('it follows what a script animates', async (t) => {
  const page = await phone(t);
  await page.waitForSelector(DRAWN);
  await page.waitForTimeout(600);
  await box(page, '', "patch.animate([{ transform: 'none' }, { transform: 'translateX(200px)' }], { duration: 500, fill: 'forwards' })");
  await page.waitForTimeout(900);
  assert.deepEqual(await reds(page), [false, true]);
  await box(page, 'opacity:1', "document.querySelectorAll('#patch')[0].remove(); patch.animate([{ clipPath: 'inset(0 200px 0 0)' }, { clipPath: 'inset(0)' }], { duration: 500 })");
  await page.waitForTimeout(900);
  assert.deepEqual(await reds(page), [true, false]);
});

check('it shows what grows until it is under it', async (t) => {
  const page = await phone(t);
  await page.waitForSelector(DRAWN);
  await box(page, 'top:690px;height:40px');
  await page.waitForTimeout(600);
  assert.deepEqual(await reds(page), [false, false]);
  await page.evaluate(() => (document.querySelector('#patch').style.height = '184px'));
  await page.waitForTimeout(300);
  assert.deepEqual(await reds(page), [true, false]);
});

check('it does nothing while nothing changes', async (t) => {
  const page = await phone(t);
  await page.waitForSelector(DRAWN);
  // What turns for ever far from the glass does not keep it awake.
  await box(page, 'top:430px;height:40px', "patch.animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 900, iterations: Infinity })");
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

check('it gives way for good when it cannot draw', async (t) => {
  const page = await phone(t, () => (OffscreenCanvas.prototype.transferToImageBitmap = () => { throw new Error('broken on purpose'); }));
  await page.waitForTimeout(800);
  assert.equal(await page.locator('[data-glass-drawn]').count(), 0);
  assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('.tabbar'), '::before').backdropFilter), /blur/);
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

check('its canvases lie on whole points, where no browser stretches them', async (t) => {
  const page = await phone(t, undefined, 3);
  await page.waitForSelector(DRAWN);
  await page.evaluate(() => (document.querySelector('.tabbar').style.translate = '0 0.34px'));
  await page.waitForTimeout(200);
  const off = await page.evaluate(() => [...document.querySelectorAll('.glass-view')].flatMap((canvas) => {
    const { x, y, width, height } = canvas.getBoundingClientRect();
    return [x, y, width, height].map((length) => Math.abs(length - Math.round(length)));
  }));
  assert.ok(off.length >= 8 && Math.max(...off) < 0.03, `off by ${Math.max(...off)}`);
});

check('it draws a drop with a corner of its own, and another one that flows into it', async (t) => {
  const page = await phone(t);
  const alpha = await page.evaluate(async () => {
    const drop = document.createElement('div');
    drop.className = 'glass';
    drop.style.cssText = 'position:absolute;z-index:9;left:100px;top:200px;width:80px;height:80px;border-radius:40px 4px 40px 40px;corner-shape:round;--bud:12;--bud-x:40;--bud-y:-16;--meld:30';
    document.querySelector('.tabbar').parentElement.append(drop);
    while (!drop.hasAttribute('data-glass-drawn')) await new Promise(requestAnimationFrame);
    const canvas = drop.querySelector('.glass-view');
    const [host, box] = [drop.getBoundingClientRect(), canvas.getBoundingClientRect()];
    const at = (x, y) => canvas.getContext('2d').getImageData(host.x - box.x + x, host.y - box.y + y, 1, 1).data[3];
    return { round: at(4, 4), pointed: at(76, 4), bud: at(40, -16), neck: at(40, -2), beside: at(12, -16) };
  });
  assert.ok(alpha.pointed === 255 && alpha.bud === 255 && alpha.neck === 255, `inside: ${JSON.stringify(alpha)}`);
  assert.ok(alpha.round < 60 && alpha.beside < 60, `outside: ${JSON.stringify(alpha)}`);
});
