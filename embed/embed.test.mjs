// What a visitor's fingers and keys and their host can do between two pictures. Needs `npm run dev` and Chrome; without the server it is left out.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const SERVER = 'http://localhost:5190';
const isUp = await fetch(`${SERVER}/embed/test.html`).then((answer) => answer.ok, () => false);
const check = (name, run) => test(name, { skip: isUp ? false : 'npm run dev is not running', timeout: 60_000 }, run);

let browser;
before(async () => {
  if (isUp) browser = await chromium.launch({ channel: 'chrome' });
});
after(() => browser?.close());

/** A page of its own, closed after the test. `prepare` runs in it, and in its frames, before anything else. */
async function visit(t, path, prepare, change) {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
  t.after(() => page.close());
  // Vite's hot updates would change the page while someone edits a file.
  await page.routeWebSocket(/./, () => {});
  if (prepare) await page.addInitScript(prepare);
  if (change) await page.route('**/demo/demo.json*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: change(await response.text()) });
  });
  // The day of the demo account's pictures.
  await page.clock.setSystemTime('2026-12-15T09:41:00+08:00');
  await page.goto(`${SERVER}${path}`);
  return page;
}

/** The simulator alone, on a screen of `fidelity/screens/`. `change`: what to make of the demo account's data. */
async function phone(t, screen, change) {
  const page = await visit(t, `/ios/?lang=en&screen=${screen}`, undefined, change);
  await page.waitForFunction(() => window.__simulator);
  await page.evaluate(async () => {
    // The steps that open the screen go on for as long as they are quick.
    let still = 0;
    for (let last = ''; still < 8; still += 1) {
      await new Promise((done) => setTimeout(done, 150));
      const now = document.querySelector('#app').innerHTML;
      if (now !== last || document.documentElement.dataset.instant !== undefined) still = 0;
      last = now;
    }
  });
  await page.evaluate(() => {
    /** A finger's or a mouse's event at a point; it goes to what is under the first of them. */
    const on = new Map();
    window.point = (type, id, x, y, more = {}) => {
      if (type === 'pointerdown') on.set(id, document.elementFromPoint(x, y));
      const target = on.get(id)?.isConnected ? on.get(id) : document.body;
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', button: type === 'pointermove' ? -1 : 0, buttons: /up|cancel/.test(type) ? 0 : 1, clientX: x, clientY: y, ...more }));
    };
    window.fingers = (type, target, all) => {
      const touches = all.map(([identifier, clientX, clientY]) => new Touch({ identifier, target, clientX, clientY }));
      target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: touches }));
    };
    window.frames2 = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  return page;
}

const simulator = async (page) => {
  const frame = await page.waitForSelector('tigerduck-simulator iframe').then((iframe) => iframe.contentFrame());
  return frame;
};
const told = (page) => page.evaluate(() => window.told);

check('shows the screen that its host asked for while it was starting', async (t) => {
  // As soon as it starts: a moment later it may be ready with the first screen.
  const page = await visit(t, '/embed/test.html?lang=en', () => new MutationObserver((_, watch) => {
    const phone = document.querySelector('tigerduck-simulator[data-running]');
    if (!phone) return;
    watch.disconnect();
    phone.setAttribute('screen', 'mail-message');
  }).observe(document, { subtree: true, childList: true, attributes: true }));
  const frame = await simulator(page);
  await page.waitForFunction(() => window.told.includes('ready'));
  assert.equal(await frame.locator('.nav-page-top').count(), 1);
  assert.deepEqual(await told(page), ['ready']);
});

/** A finger of the browser's own, which scrolls and clicks as a visitor's does. */
async function realFinger(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return { down: (x, y) => send('touchStart', [{ x, y }]), move: (x, y) => send('touchMove', [{ x, y }]), up: () => send('touchEnd', []) };
}

check('counts a tap that comes right after one that drifted', async (t) => {
  const page = await phone(t, 'mail');
  const filter = page.locator('.header-circle[aria-pressed]');
  const { x, y, width, height } = await filter.boundingBox();
  const button = await filter.elementHandle();
  const becomes = (pressed) => page.waitForFunction(([button, pressed]) => button.getAttribute('aria-pressed') === pressed, [button, pressed], { timeout: 5000 });
  const before = await filter.getAttribute('aria-pressed');
  const finger = await realFinger(page);
  await finger.down(x + width / 2 - 6, y + height / 2);
  for (const by of [-2, 2, 6]) await finger.move(x + width / 2 + by, y + height / 2);
  await finger.up();
  await becomes(before === 'true' ? 'false' : 'true');
  await finger.down(x + width / 2, y + height / 2);
  await finger.up();
  await becomes(before);
  // One that is clicked twice would change once more.
  await page.waitForTimeout(500);
  assert.equal(await filter.getAttribute('aria-pressed'), before);
});

check('leaves the search field where a resting finger has it', async (t) => {
  const page = await phone(t, 'announcements');
  const failed = [];
  page.on('pageerror', ({ message }) => failed.push(message));
  const finger = await realFinger(page);
  const at = () => page.evaluate(() => document.querySelector('.page-scroll:has(.search-row)').scrollTop);
  const open = () => page.locator('.search-row[data-open]').count();
  await finger.down(200, 400);
  for (let by = 4; by <= 80; by += 4) await finger.move(200, 400 + by);
  await finger.up();
  await page.waitForTimeout(600);
  assert.equal(await open(), 1);
  await finger.down(200, 500);
  for (let by = 4; by <= 40; by += 4) await finger.move(200, 500 - by);
  await page.waitForTimeout(400);
  const held = await at();
  assert.ok(held > 5 && held < 50, `the finger has it at ${held}`);
  await finger.up();
  await page.waitForTimeout(100);
  // Gone while it still folds.
  await page.evaluate(() => document.querySelector('.bar-back')?.click());
  await page.waitForTimeout(700);
  assert.deepEqual(failed, []);
});

check('goes to the top by a tap on the empty part of the bar, and never to a row under it', async (t) => {
  const page = await phone(t, 'settings-end');
  const seen = () => page.evaluate(() => [document.querySelectorAll('.nav-page').length, Math.round(document.querySelector('.nav-page-top .page-scroll, .nav-page:last-child .page-scroll').scrollTop)]);
  const [pages, scrolled] = await seen();
  assert.ok(scrolled > 500);
  // The words of an inline title keep their touches.
  await page.mouse.click(201, 84);
  await page.waitForTimeout(700);
  assert.deepEqual(await seen(), [pages, scrolled]);
  await page.mouse.move(201, 100);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(300);
  assert.deepEqual(await seen(), [pages, scrolled - 300]);
  await page.mouse.click(201, 100);
  await page.waitForTimeout(1200);
  assert.deepEqual(await seen(), [pages, 0]);
  assert.equal(await page.locator('.search-row[data-open]').count(), 1);
});

check('opens nothing by a tap on the bar of a sheet, which still moves with a finger there', async (t) => {
  const page = await phone(t, 'course-members');
  const pages = () => page.locator('.sheet .nav-page').count();
  const before = await pages();
  await page.evaluate(() => ([...document.querySelectorAll('.sheet .page-scroll')].at(-1).scrollTop = 200));
  await page.mouse.click(110, 100);
  await page.waitForTimeout(700);
  assert.equal(await pages(), before);
  const finger = await realFinger(page);
  await finger.down(110, 100);
  for (let i = 1; i <= 10; i += 1) await finger.move(110, 100 + i * 12);
  assert.ok((await page.locator('.sheet').last().boundingBox()).y > 120);
  await finger.up();
});

check('shows the search field by a tap on the time after it was folded without motion', async (t) => {
  const page = await phone(t, 'settings');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const finger = await realFinger(page);
  const open = () => page.locator('.search-row[data-open]').count();
  const drag = async (from, by) => {
    await finger.down(200, from);
    for (let i = 1; i <= 10; i += 1) await finger.move(200, from + (by * i) / 10);
    await page.waitForTimeout(150);
    await finger.up();
    await page.waitForTimeout(500);
  };
  await drag(400, 90);
  assert.equal(await open(), 1);
  await drag(500, -48);
  assert.equal(await open(), 0);
  await drag(700, -300);
  await page.mouse.click(83, 30);
  await page.waitForTimeout(500);
  assert.equal(await open(), 1);
});

check('fetches every page by itself, and then opens each at once', async (t) => {
  const page = await visit(t, '/ios/?lang=en');
  // The last of all, behind three pages of the settings.
  await page.waitForEvent('requestfinished', { predicate: (request) => request.url().includes('/LicensePages'), timeout: 15_000 });
  await page.waitForTimeout(300);
  await page.context().setOffline(true);
  /** Pages on the screen that show nothing two frames after a tap. */
  const empty = () => page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const pages = [...document.querySelectorAll('.tab-page:not([data-away]) .nav-page')];
    return pages.length ? pages.filter((one) => !one.querySelector('.page-scroll')).length : 'no page';
  });
  const tabs = page.getByRole('tab');
  for (const at of [1, 2, 3, 4]) {
    await tabs.nth(at).click();
    assert.equal(await empty(), 0, `tab ${at}`);
  }
  await page.getByRole('button', { name: 'Scores' }).click();
  assert.equal(await empty(), 0);
  await page.getByText('GPA').first().waitFor({ timeout: 3000 });
});

check('has every page and picture before its host or visitor asks for one', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  let last = Date.now();
  const pictures = [];
  page.on('request', (request) => {
    last = Date.now();
    if (request.url().includes('/posters/')) pictures.push(request.url().split('/').at(-1));
  });
  const frame = await simulator(page);
  await page.waitForFunction(() => window.told.includes('ready'));
  while (Date.now() - last < 1000) await page.waitForTimeout(100);
  for (const screen of ['scores', 'mail', 'class-table']) assert.ok(pictures.includes(`${screen}.webp`), screen);
  // This turns the browser's cache off, so what an image shows is asked for again.
  const asked = [];
  await page.route('**/*', (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  for (const screen of ['scores', 'mail']) {
    await page.evaluate((screen) => new Promise((done) => {
      const phone = document.querySelector('tigerduck-simulator');
      phone.addEventListener('ready', done, { once: true });
      phone.setAttribute('screen', screen);
    }), screen);
  }
  await frame.getByRole('heading', { name: 'School Mail' }).waitFor({ timeout: 3000 });
  await frame.getByRole('tab', { name: 'Library' }).click();
  await frame.getByRole('heading', { name: 'Library' }).waitFor({ timeout: 3000 });
  assert.deepEqual(asked.filter((url) => !/\.(png|webp)|^data:/.test(url)), []);
});

check('waits for a page that does not come, and then shows it', async (t) => {
  const page = await visit(t, '/embed/test.html?loading=tap');
  let isDown = true;
  await page.route('**/MailScreen.tsx*', (route) => (isDown ? route.abort() : route.continue()));
  await page.goto(`${SERVER}/ios/?lang=en`);
  await page.getByRole('tab', { name: 'Mail' }).click();
  await page.getByRole('status').getByText('Loading').waitFor({ state: 'attached', timeout: 3000 });
  await page.waitForTimeout(800);
  assert.equal(await page.getByRole('tab').count(), 5);
  isDown = false;
  await page.getByRole('heading', { name: 'School Mail' }).waitFor({ timeout: 6000 });
  assert.equal(await page.locator('.nav-loading').count(), 0);
});

check('goes back from a page that does not come', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  await page.route('**/SettingsScreen.tsx*', (route) => route.abort());
  await page.goto(`${SERVER}/ios/?lang=en`);
  await page.getByRole('tab', { name: 'More' }).click();
  await page.getByRole('button', { name: /^Settings/ }).first().click();
  await page.locator('.nav-loading').waitFor({ timeout: 3000 });
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.locator('.nav-loading').waitFor({ state: 'detached', timeout: 3000 });
});

check('closes a sheet whose page does not come', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  await page.route('**/Scanner.tsx*', (route) => route.abort());
  await page.goto(`${SERVER}/ios/?lang=en&screen=class-table-switcher`);
  await page.waitForFunction(() => window.__simulator && document.querySelector('.tabbar-tab') && !document.querySelector('.cover'));
  await page.getByText('Scan', { exact: true }).click();
  await page.locator('.sheet-full .nav-loading').waitFor({ timeout: 8000 });
  await page.waitForTimeout(600);
  await page.locator('.sheet-full').getByRole('button', { name: 'Close' }).click();
  await page.locator('.sheet-full').waitFor({ state: 'detached', timeout: 3000 });
});

check('opens a course on any day, and after another screen again in the morning', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
  t.after(() => page.close());
  await page.clock.setFixedTime('2027-03-06T23:30:00+08:00');
  await page.goto(`${SERVER}/ios/?lang=en&screen=course`);
  await page.locator('.sheet').getByText('Time', { exact: true }).waitFor({ timeout: 8000 });
  assert.match(await page.locator('.status-time').first().textContent(), /^0?9:41$/);
  await page.clock.setFixedTime('2027-03-07T04:30:00+08:00');
  await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', { source: window, data: { type: 'tigerduck-simulator', screen: 'empty-classrooms-room' } })));
  await page.locator('.sheet').getByText('TR-').first().waitFor({ timeout: 8000 });
});

check('starts anew for a page that a new deployment took away, but only under the eyes of who waits for it', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  let isDeployed = false;
  await page.route('**/MailScreen.tsx*', (route) => route.abort());
  await page.route(/\/ios\/\?/, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: isDeployed ? (await answer.text()).replaceAll('/@vite/client', '/@vite/env') : await answer.text() });
  });
  let starts = 0;
  page.on('domcontentloaded', () => (starts += 1));
  await page.goto(`${SERVER}/ios/?lang=en`);
  const tab = (name) => page.getByRole('tab', { name }).click();
  await tab('Mail');
  await page.waitForTimeout(2500);
  assert.equal(starts, 1, 'it only asks again while nothing new is there');
  await tab('Home');
  isDeployed = true;
  await page.waitForTimeout(5000);
  assert.equal(starts, 1, 'it leaves a visitor on another page alone');
  await tab('Mail');
  await page.waitForEvent('domcontentloaded', { timeout: 12_000 });
  await page.waitForTimeout(500);
  await tab('Mail');
  await page.waitForTimeout(3000);
  assert.equal(starts, 2, 'the new start is the newest already');
});

check('opens a screen whose sheet moves under the finger', async (t) => {
  const page = await phone(t, 'add-course');
  const { clicks, pages } = await page.evaluate(async () => {
    const [sheet] = document.querySelectorAll('.sheet');
    let clicks = 0;
    addEventListener('click', ({ target }) => (clicks += target.closest('.sheet .bar-item') ? 1 : 0), true);
    addEventListener('pointerdown', () => {
      sheet.style.translate = '0 200px';
      setTimeout(() => (sheet.style.translate = ''), 100);
    }, { once: true });
    await window.__simulator.play([{ tap: 'course_search_filters' }], { lang: 'en', instant: true });
    return { clicks, pages: sheet.querySelectorAll('.nav-page').length };
  });
  assert.deepEqual({ clicks, pages }, { clicks: 1, pages: 2 });
});

check('opens a menu soon after a short tap', async (t) => {
  const page = await phone(t, 'home');
  await page.evaluate(() => {
    const look = () => {
      if (window.lifted && document.querySelector('[role=menu]')) window.opened ??= performance.now() - window.lifted;
      requestAnimationFrame(look);
    };
    addEventListener('pointerup', () => (window.lifted ??= performance.now()), true);
    look();
  });
  const { x, y, width, height } = await page.locator('.nav-page [aria-haspopup=menu]').first().boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.waitForTimeout(50);
  await page.mouse.up();
  await page.waitForFunction(() => window.opened);
  const opened = await page.evaluate(() => window.opened);
  assert.ok(opened < 110, `the menu came after ${Math.round(opened)} ms`);
});

check('rolls the figures of the GPA that change, one after another, and no others', async (t) => {
  const page = await phone(t, 'scores');
  const { x, y, width } = await page.locator('.gpa-chart').boundingBox();
  // The first two terms: 3.68, 14 and 27, then 3.52, 21 and 41.
  const pick = (share) => page.mouse.click(x + width * share, y + 60);
  await pick(0.1);
  await page.waitForFunction(() => !document.querySelector('[data-glyph]'));
  await pick(0.35);
  const rolls = await page.evaluate(() => [...document.querySelectorAll('.gpa-cell')].map((cell) => [...cell.querySelectorAll('.headline[data-glyph] > span')].reverse()
    .flatMap((glyph) => glyph.getAnimations().map((one) => [glyph.textContent, one.effect.getKeyframes().at(-1).opacity === '0' ? 'out' : 'in', Math.round(one.effect.getTiming().delay)].join(' '))).sort()));
  assert.deepEqual(rolls, [['2 in 117', '5 in 0', '6 out 0', '8 out 117'], ['1 in 117', '1 out 0', '2 in 0', '4 out 117'], ['1 in 117', '2 out 0', '4 in 0', '7 out 117']]);
  // Several more before the last one is over leave nothing behind.
  for (const share of [0.9, 0.1, 0.6]) await pick(share);
  await page.waitForFunction(() => !document.querySelector('[data-glyph]'), undefined, { timeout: 3000 });
  assert.equal(await page.locator('.gpa-summary').textContent(), 'Semester GPA (114-Fall)3.77Class rank11Dept rank20');
});

check('changes the cards of the time machine without moving one', async (t) => {
  const page = await phone(t, 'home');
  await page.evaluate(() => {
    window.changes = { fades: 0, moves: 0 };
    const { animate } = Element.prototype;
    Element.prototype.animate = function (frames, options) {
      if (this.matches('.slider-card')) window.changes[frames.some(({ transform }) => transform) ? 'moves' : 'fades'] += 1;
      return animate.call(this, frames, options);
    };
  });
  const { x, y, height } = await page.locator('.slider-track').boundingBox();
  await page.mouse.move(x + 280, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + height / 2, { steps: 30 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  await page.locator('.slider-now').click();
  await page.waitForTimeout(900);
  const { fades, moves } = await page.evaluate(() => window.changes);
  assert.ok(fades > 2, `${fades} cards faded`);
  assert.equal(moves, 0);
  assert.equal(await page.locator('.slider-card').count(), 1);
});

check('shows the last of two screens asked for in a row', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  const wrong = [];
  page.on('console', (message) => message.type() === 'error' && !/404/.test(message.text()) && wrong.push(message.text()));
  const frame = await simulator(page);
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.evaluate(async () => {
    window.told.length = 0;
    const one = document.querySelector('tigerduck-simulator');
    one.setAttribute('screen', 'mail-reply');
    await new Promise((done) => setTimeout(done, 100));
    one.setAttribute('screen', 'library');
  });
  await page.waitForFunction(() => window.told.includes('ready'), undefined, { timeout: 15_000 });
  await page.waitForTimeout(2500);
  assert.equal(await frame.evaluate(() => document.querySelectorAll('.sheet').length), 0);
  assert.match(await frame.evaluate(() => document.querySelector('.tabbar-tab[aria-selected="true"]').textContent), /Library/);
  assert.deepEqual(await told(page), ['ready']);
  assert.deepEqual(wrong, []);
});

check('covers the start of another screen with its picture', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  const seen = await page.evaluate(async () => {
    const phone = document.querySelector('tigerduck-simulator');
    const [poster, iframe] = ['.poster', 'iframe'].map((name) => phone.shadowRoot.querySelector(name));
    const seen = { covered: false, shownEarly: false, poster: '' };
    // The simulator is told only once its picture hides it.
    const { postMessage } = iframe.contentWindow;
    iframe.contentWindow.postMessage = function (message, ...more) {
      if (message.screen) Object.assign(seen, { covered: getComputedStyle(iframe).opacity === '0', poster: poster.src });
      return postMessage.call(this, message, ...more);
    };
    phone.setAttribute('screen', 'library');
    while (window.told.filter((name) => name === 'ready').length < 2) {
      await new Promise(requestAnimationFrame);
      seen.shownEarly ||= seen.covered && phone.hasAttribute('data-ready') && window.told.filter((name) => name === 'ready').length < 2;
    }
    return { ...seen, poster: seen.poster.split('/').slice(-2).join('/'), ready: phone.hasAttribute('data-ready') };
  });
  assert.deepEqual(seen, { covered: true, shownEarly: false, poster: 'en-light/library.webp', ready: true });
  const frame = await simulator(page);
  assert.match(await frame.evaluate(() => document.querySelector('.tabbar-tab[aria-selected="true"]').textContent), /Library/);
});

check('shows a screen again that its host left and came back to at once', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.evaluate(async () => {
    const phone = document.querySelector('tigerduck-simulator');
    phone.setAttribute('screen', 'mail');
    await phone.shadowRoot.querySelector('.poster').decode();
    await new Promise((done) => setTimeout(done, 60));
    phone.setAttribute('screen', 'home');
  });
  await page.waitForFunction(() => document.querySelector('tigerduck-simulator[data-ready]'));
  await page.waitForTimeout(500);
  assert.equal(await page.locator('tigerduck-simulator[data-ready]').count(), 1);
  assert.deepEqual(await told(page), ['ready']);
});

check('rests while its host shows something else', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=library');
  const frame = await simulator(page);
  await page.waitForFunction(() => window.told.includes('ready'));
  const changes = () => frame.evaluate(() => new Promise((done) => {
    let count = 0;
    const watch = new MutationObserver((list) => (count += list.length));
    watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
    setTimeout(() => done(count), 2300);
  }));
  assert.ok(await changes(), 'the pass counts down while it is seen');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  // What had begun to move comes to rest.
  await page.waitForTimeout(1000);
  assert.equal(await changes(), 0);
  // Another language and screen wait too.
  await page.evaluate(() => {
    const phone = document.querySelector('tigerduck-simulator');
    phone.setAttribute('lang', 'zh');
    phone.setAttribute('screen', 'mail');
  });
  assert.equal(await changes(), 0);
  assert.deepEqual(await told(page), ['ready']);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => window.told.length === 2 && document.querySelector('tigerduck-simulator[data-ready]'));
  assert.match(await frame.evaluate(() => document.querySelector('.tabbar-tab[aria-selected="true"]').textContent), /信箱/);
});

check('fetches nothing more while its host shows something else', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  let asked = 0;
  // So slow a network that much is left to fetch once it is ready.
  await page.route('**/ios/**', async (route) => {
    asked += 1;
    if (await page.evaluate(() => window.told.length)) await new Promise((done) => setTimeout(done, 250));
    await route.continue().catch(() => {});
  });
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  // What was on its way still comes.
  await page.waitForTimeout(2000);
  const before = asked;
  await page.waitForTimeout(1200);
  assert.equal(asked, before);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(1200);
  assert.ok(asked > before, 'it goes on once it is seen');
});

check('changes the screen although its picture does not come', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.route('**/posters/*/library.webp', () => {});
  await page.evaluate(() => document.querySelector('tigerduck-simulator').setAttribute('screen', 'library'));
  await page.waitForFunction(() => window.told.length === 2, undefined, { timeout: 8000 });
});

check('covers a screen and a theme that are asked for at once', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  const covered = await page.evaluate(() => new Promise((done) => {
    const phone = document.querySelector('tigerduck-simulator');
    const { contentWindow } = phone.shadowRoot.querySelector('iframe');
    const { postMessage } = contentWindow;
    contentWindow.postMessage = function (message, ...more) {
      if (message.screen) done(!phone.hasAttribute('data-ready'));
      return postMessage.call(this, message, ...more);
    };
    phone.setAttribute('screen', 'library');
    phone.setAttribute('theme', 'dark');
  }));
  assert.equal(covered, true);
});

check('stays as it is when its host asks for the same again', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=library');
  await page.waitForFunction(() => window.told.includes('ready'));
  const hid = await page.evaluate(async () => {
    const phone = document.querySelector('tigerduck-simulator');
    let hid = false;
    new MutationObserver(() => (hid ||= !phone.hasAttribute('data-ready'))).observe(phone, { attributes: true, attributeFilter: ['data-ready'] });
    phone.setAttribute('screen', 'library');
    phone.setAttribute('lang', 'en');
    await new Promise((done) => setTimeout(done, 700));
    return hid;
  });
  assert.equal(hid, false);
});

check('tells of its first screen although its host changed its mind while it was out of sight', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  // It comes up only after its host went away.
  await page.route('**/ios/main.tsx*', (route) => new Promise((done) => setTimeout(done, 1000)).then(() => route.continue()));
  // Its load waits for that of the simulator, which is ready a moment later.
  await page.goto(`${SERVER}/embed/test.html?lang=en`, { waitUntil: 'domcontentloaded' });
  await simulator(page);
  await page.evaluate(() => {
    window.said = 0;
    addEventListener('message', ({ data }) => (window.said += data.event === 'ready' ? 1 : 0));
    scrollTo(0, document.body.scrollHeight);
    document.querySelector('tigerduck-simulator').setAttribute('screen', 'library');
  });
  await page.waitForFunction(() => window.said === 1);
  await page.waitForTimeout(500);
  assert.deepEqual(await told(page), []);
  await page.evaluate(() => document.querySelector('tigerduck-simulator').setAttribute('screen', 'home'));
  await page.waitForFunction(() => window.told.includes('ready'), undefined, { timeout: 5000 });
  assert.equal(await page.evaluate(() => window.said), 1);
});

check('is told of another screen only once it is in the window', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  // Near enough to start, but not to be seen.
  await page.evaluate(() => {
    const phone = document.querySelector('tigerduck-simulator');
    phone.style.marginTop = `${innerHeight + 100}px`;
    return new Promise((done) => setTimeout(done, 300)).then(() => phone.setAttribute('screen', 'library'));
  });
  await page.waitForTimeout(2000);
  assert.deepEqual(await told(page), ['ready']);
  await page.evaluate(() => scrollBy(0, 400));
  await page.waitForFunction(() => window.told.length === 2);
});

check('starts anew one that hangs, although it answered an earlier ping', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  let starts = 0;
  // It shows its first screen, and then only answers.
  await page.route('**/ios/?*', (route) => {
    starts += 1;
    return route.fulfill({ contentType: 'text/html', body: "<script>const say = (event) => parent.postMessage({ type: 'tigerduck-simulator', event }, '*'); addEventListener('message', () => say('pong')); say('ready');</script>" });
  });
  await page.clock.install();
  await page.goto(`${SERVER}/embed/test.html`);
  await page.waitForTimeout(200);
  await page.clock.runFor(3000);
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.evaluate(() => document.querySelector('tigerduck-simulator').setAttribute('screen', 'library'));
  for (let i = 0; i < 6; i += 1) {
    await page.waitForTimeout(100);
    await page.clock.runFor(5000);
  }
  assert.equal(starts, 2);
});

check('taps a button that comes back, and nothing in its place meanwhile', async (t) => {
  const page = await phone(t, 'mail');
  const clicks = await page.evaluate(async () => {
    const probe = Object.assign(document.createElement('button'), { textContent: 'Probe', style: 'position: fixed; z-index: 99; left: 100px; top: 400px; width: 200px; height: 60px' });
    document.body.append(probe);
    const clicks = { probe: 0, other: 0 };
    addEventListener('click', ({ target }) => (clicks[target === probe ? 'probe' : 'other'] += 1), true);
    addEventListener('touchend', () => {
      setTimeout(() => probe.remove(), 150);
      setTimeout(() => document.body.append(probe), 800);
    }, { once: true, capture: true });
    await window.__simulator.play([{ drag: [201, 600], to: [201, 560] }, { tap: { label: 'Probe', kind: 'button' } }], { lang: 'en', instant: true });
    return clicks;
  });
  assert.deepEqual(clicks, { probe: 1, other: 0 });
});

/** Notes in every frame, from the first on, what the phone alone shows. */
const watch = () => {
  window.seen = [];
  const look = () => {
    const shows = (selector) => document.querySelector(selector) !== null;
    const mail = document.querySelector('.tabbar-tab[aria-selected="true"]')?.textContent.includes('Mail');
    const now = !shows('#app > *') ? 'nothing' : shows('.cover') ? 'cover' : shows('.sheet') ? 'sheet' : mail ? 'mail' : 'home';
    if (window.seen.at(-1)?.[0] !== now) window.seen.push([now, performance.now()]);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

check('shows nothing of the way to a screen', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-compose', watch);
  await page.waitForFunction(() => window.seen.at(-1)?.[0] === 'sheet');
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => window.seen.map(([what]) => what).filter((what) => what !== 'nothing')), ['cover', 'sheet']);
});

check('shows the way to a screen at the pace it was given', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-compose&interval=500,1200', watch);
  await page.waitForFunction(() => window.seen.at(-1)?.[0] === 'sheet');
  const seen = await page.evaluate(() => window.seen.filter(([what]) => what !== 'nothing'));
  assert.deepEqual(seen.map(([what]) => what), ['home', 'mail', 'sheet']);
  const [home, mail] = [seen[1][1] - seen[0][1], seen[2][1] - seen[1][1]];
  // Each waits for the one before to come to rest.
  assert.ok(home > 450 && home < 1500, `home stood ${home} ms`);
  assert.ok(mail > 1150 && mail < 3500, `mail stood ${mail} ms`);
});

check('takes an interval that is none for no interval', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-compose&interval=soon', watch);
  await page.waitForFunction(() => window.seen.at(-1)?.[0] === 'sheet');
  assert.ok(await page.evaluate(() => window.seen.some(([what]) => what === 'cover')));
});

check('shows the way inside its host, and takes a touch only at its end', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose&interval=800');
  const phone = () => page.evaluate(() => {
    const { shadowRoot, dataset } = document.querySelector('tigerduck-simulator');
    return { shown: 'ready' in dataset, touch: getComputedStyle(shadowRoot.querySelector('iframe')).pointerEvents, poster: shadowRoot.querySelector('.poster').src.split('/').at(-1), told: window.told.join() };
  });
  await page.waitForFunction(() => document.querySelector('tigerduck-simulator')?.hasAttribute('data-ready'));
  assert.deepEqual(await phone(), { shown: true, touch: 'none', poster: 'home.webp', told: '' });
  await page.waitForFunction(() => window.told.length);
  assert.deepEqual(await phone(), { shown: true, touch: 'auto', poster: 'home.webp', told: 'ready' });
});

/** The host asks for another screen, and says whether the app went on to it or started again. */
const goTo = async (page, screen, attributes = {}) => {
  const frame = await simulator(page);
  await frame.evaluate(() => (document.querySelector('#app .look').isOld = true));
  const before = (await told(page)).filter((name) => name === 'ready').length;
  await page.evaluate(([screen, attributes]) => {
    const phone = document.querySelector('tigerduck-simulator');
    for (const [name, value] of Object.entries({ ...attributes, screen })) phone.setAttribute(name, value);
  }, [screen, attributes]);
  await page.waitForFunction((before) => window.told.filter((name) => name === 'ready').length > before, before);
  return frame.evaluate(() => (document.querySelector('#app .look').isOld ? 'went on' : 'started again'));
};

check('goes on to what lies behind the screen that shows', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  const frame = await simulator(page);
  assert.equal(await goTo(page, 'library'), 'went on');
  assert.equal(await goTo(page, 'library-menu'), 'went on');
  assert.equal(await frame.locator('[role=menu]').count(), 1);
  assert.equal(await goTo(page, 'library-sign-out'), 'went on');
  assert.equal(await frame.locator('.alert').count(), 1);
  // Nothing leads back, or from one language to the other.
  assert.equal(await goTo(page, 'library'), 'started again');
  assert.equal(await frame.locator('.alert, [role=menu]').count(), 0);
  assert.equal(await goTo(page, 'library-menu', { lang: 'zh' }), 'started again');
});

check('starts again for one who has touched the phone', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=library');
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.waitForTimeout(400);
  await (await simulator(page)).getByRole('tab', { name: 'Home' }).tap();
  await page.waitForFunction(() => window.told.includes('touched'));
  assert.equal(await goTo(page, 'library-menu'), 'started again');
  assert.equal(await (await simulator(page)).locator('[role=menu]').count(), 1);
});

check('says ready although the list of screens does not come', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.route('**/fidelity/screens/mail.json*', (route) => route.abort());
  await page.evaluate(() => {
    window.told = [];
    document.querySelector('tigerduck-simulator').setAttribute('screen', 'library');
  });
  await page.waitForFunction(() => window.told.includes('ready'), undefined, { timeout: 6000 });
});

check('takes what is written without a key for a touch', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose');
  await page.waitForFunction(() => window.told.includes('ready'));
  assert.ok(!(await told(page)).includes('touched'));
  await (await simulator(page)).getByRole('textbox', { name: 'To' }).focus();
  await page.keyboard.insertText('a');
  await page.waitForFunction(() => window.told.includes('touched'), undefined, { timeout: 5000 });
});

check('shows only the steps that are left on the way to a screen', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=library&interval=300', watch);
  await page.waitForFunction(() => window.told.includes('ready'));
  const frame = await simulator(page);
  await frame.evaluate(() => {
    window.homes = 0;
    const look = () => {
      if (document.querySelector('.tabbar-tab[aria-selected="true"]')?.textContent.includes('Home') || document.querySelector('.cover')) window.homes += 1;
      requestAnimationFrame(look);
    };
    look();
  });
  const hid = page.evaluate(() => new Promise((done) => {
    const phone = document.querySelector('tigerduck-simulator');
    let hid = false;
    new MutationObserver(() => (hid ||= !phone.hasAttribute('data-ready'))).observe(phone, { attributes: true });
    phone.addEventListener('ready', () => done(hid));
  }));
  const asked = Date.now();
  assert.equal(await goTo(page, 'library-sign-out'), 'went on');
  // The countdown on that page runs on, and nothing waits for it.
  assert.ok(Date.now() - asked < 5000, `${Date.now() - asked} ms for two steps`);
  assert.equal(await hid, false);
  assert.equal(await frame.evaluate(() => window.homes), 0);
  assert.equal(await frame.locator('.alert').count(), 1);
});

check('keeps a visitor out of the way to a screen', async (t) => {
  for (const interval of ['', '700']) {
    const page = await visit(t, `/ios/?lang=en&screen=mail-compose&interval=${interval}`, watch);
    const library = page.getByRole('tab', { name: 'Library' });
    const box = await library.boundingBox();
    // Held, it opens a menu.
    const table = await page.getByRole('tab', { name: 'Class table' }).boundingBox();
    for (let i = 0; i < 40 && (await page.evaluate(() => window.seen.at(-1)?.[0])) !== 'sheet'; i += 1) {
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await page.keyboard.press('Enter');
      await page.mouse.click(table.x + table.width / 2, table.y + table.height / 2, { button: 'right' });
      await page.waitForTimeout(60);
    }
    await page.waitForFunction(() => window.seen.at(-1)?.[0] === 'sheet', undefined, { timeout: 5000 });
    await page.waitForTimeout(400);
    assert.equal(await page.locator('[role=menu]').count(), 0);
    // Its own controls take the finger now.
    await page.getByRole('button', { name: 'Close' }).tap();
    await page.waitForFunction(() => !document.querySelector('.sheet'), undefined, { timeout: 5000 });
    assert.match(await page.evaluate(() => document.querySelector('.tabbar-tab[aria-selected="true"]').textContent), /Mail/);
  }
});

check('tells its host of Escape also on the way to a screen', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose&interval=1500');
  await page.waitForFunction(() => document.querySelector('tigerduck-simulator')?.hasAttribute('data-ready'));
  await page.evaluate(() => document.querySelector('tigerduck-simulator').shadowRoot.querySelector('iframe').focus());
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.told.length);
  assert.deepEqual(await told(page), ['escape']);
  await page.waitForFunction(() => window.told.includes('ready'));
  assert.equal(await (await simulator(page)).locator('.sheet').count(), 1);
});

check('does not take the end of one language for that of the next', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  // Its first language is ready just as the host asks for the second.
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: "<script>const say = (event, lang) => parent.postMessage({ type: 'tigerduck-simulator', event, screen: 'library', lang }, '*'); let asked = 0; addEventListener('message', ({ data }) => { if (data.screen) say('ready', ++asked > 1 ? data.lang : 'en'); }); say('playing', 'en');</script>" }));
  await page.goto(`${SERVER}/embed/test.html?lang=en&screen=library&interval=900`);
  await page.waitForFunction(() => document.querySelector('tigerduck-simulator')?.hasAttribute('data-ready'));
  await page.evaluate(() => {
    window.said = [];
    addEventListener('message', ({ data }) => window.said.push(data.lang));
    document.querySelector('tigerduck-simulator').setAttribute('lang', 'zh');
  });
  await page.waitForFunction(() => window.told.length);
  assert.deepEqual(await page.evaluate(() => window.said), ['en', 'zh']);
});

check('leaves the way to a screen also where only the edge of the phone is in the window', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose&interval=300');
  await page.waitForFunction(() => document.querySelector('tigerduck-simulator')?.hasAttribute('data-ready'));
  await page.evaluate(() => {
    const phone = document.querySelector('tigerduck-simulator');
    scrollBy(0, phone.getBoundingClientRect().bottom - 4);
    return new Promise((done) => setTimeout(done, 900)).then(() => {
      phone.removeAttribute('interval');
      phone.setAttribute('screen', 'library');
    });
  });
  await page.waitForFunction(() => window.told.length, undefined, { timeout: 8000 });
});

check('leaves the way to a screen for another one at once', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose&interval=30000');
  await page.waitForFunction(() => document.querySelector('tigerduck-simulator')?.hasAttribute('data-ready'));
  await page.evaluate(() => {
    const phone = document.querySelector('tigerduck-simulator');
    phone.setAttribute('screen', 'library');
    phone.removeAttribute('interval');
  });
  await page.waitForFunction(() => window.told.length, undefined, { timeout: 5000 });
  assert.deepEqual(await told(page), ['ready']);
  assert.match(await (await simulator(page)).evaluate(() => document.querySelector('.tabbar-tab[aria-selected="true"]').textContent), /Library/);
});

check('is ready where the browser draws no frames', async (t) => {
  const page = await visit(t, '/embed/test.html', () => {
    // The test's own clock would put its own there.
    if (location.pathname.startsWith('/ios/')) Object.defineProperty(window, 'requestAnimationFrame', { get: () => () => 0, set: () => {} });
  });
  await page.waitForFunction(() => window.told.includes('ready'), undefined, { timeout: 15_000 });
});

check('gives up on a simulator only while its host shows', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.clock.install();
  await page.addInitScript(() => Object.defineProperty(document, 'hidden', { get: () => window.away ?? true }));
  await page.goto(`${SERVER}/embed/test.html`);
  await page.waitForTimeout(200);
  await page.clock.runFor(3000);
  await simulator(page);
  await page.clock.runFor(120_000);
  assert.deepEqual(await told(page), []);
  await page.evaluate(() => (window.away = false));
  await page.clock.runFor(120_000);
  assert.deepEqual(await told(page), ['failed']);
});

check('opens a screen whose page is long in coming', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  await page.route('**/MailScreen.tsx*', (route) => new Promise((done) => setTimeout(done, 9000)).then(() => route.continue()));
  await page.goto(`${SERVER}/embed/test.html?lang=en&screen=mail-compose`);
  await page.waitForFunction(() => window.told.includes('ready'), undefined, { timeout: 20_000 });
  assert.equal(await (await simulator(page)).evaluate(() => document.querySelectorAll('.sheet').length), 1);
});

check('waits for a file that is long in coming, whose page has a button like one under it', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  await page.route('**/classify.py*', (route) => new Promise((done) => setTimeout(done, 1500)).then(() => route.continue()));
  await page.goto(`${SERVER}/ios/?lang=en&screen=course-code-menu`);
  await page.locator('.code').waitFor();
  await page.waitForFunction(() => !document.querySelector('.cover'));
  await page.waitForTimeout(500);
  assert.match(await page.locator('[role=menu]').textContent(), /12px/);
});

check('covers the way to a file for as long as that takes to come', async (t) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  t.after(() => page.close());
  let came = 0;
  await page.route((url) => url.pathname.endsWith('/ai_field_course_rules.svg'), async (route) => {
    if (route.request().resourceType() === 'image') await new Promise((done) => setTimeout(done, 7000));
    came = Date.now();
    await route.continue();
  });
  await page.goto(`${SERVER}/ios/?lang=en&screen=course-file`);
  await page.waitForSelector('.cover', { state: 'attached' });
  await page.waitForFunction(() => !document.querySelector('.cover'));
  assert.equal(await page.locator('.sheet-full').count(), 1);
  // Nor longer: a label on it goes only after three seconds.
  assert.ok(Date.now() - came < 2000, `${Date.now() - came} ms after the file`);
});

check('takes no tap while a screen without a picture opens', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  const seen = await page.evaluate(async () => {
    const phone = document.querySelector('tigerduck-simulator');
    const iframe = phone.shadowRoot.querySelector('iframe');
    phone.setAttribute('screen', 'mail-reply');
    const end = performance.now() + 3000;
    while (getComputedStyle(iframe).pointerEvents !== 'none' && performance.now() < end) await new Promise(requestAnimationFrame);
    const opened = window.told.length > 1;
    while (window.told.length < 2) await new Promise(requestAnimationFrame);
    return { opened, after: getComputedStyle(iframe).pointerEvents };
  });
  assert.deepEqual(seen, { opened: false, after: 'auto' });
});

check('tells one again that started anew with another screen', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  // It misses the first change, as one does that is just loading itself again.
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: "<script>let asked = 0; const say = (screen) => parent.postMessage({ type: 'tigerduck-simulator', event: 'ready', screen, lang: 'zh' }, '*'); addEventListener('message', ({ data }) => { if (data.screen) say(++asked > 1 ? data.screen : 'home'); }); say('home');</script>" }));
  await page.goto(`${SERVER}/embed/test.html`);
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.evaluate(() => {
    window.said = [];
    addEventListener('message', ({ data }) => window.said.push(data.screen));
    document.querySelector('tigerduck-simulator').setAttribute('screen', 'library');
  });
  await page.waitForFunction(() => window.told.length === 2);
  assert.deepEqual(await page.evaluate(() => window.said), ['home', 'library']);
});

check('stays stopped, also one that was still starting', async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.clock.install();
  await page.goto(`${SERVER}/embed/test.html`);
  await page.waitForTimeout(200);
  await page.clock.runFor(3000);
  await simulator(page);
  await page.evaluate(() => document.querySelector('tigerduck-simulator').stop());
  for (const top of [5000, 0]) {
    await page.evaluate((top) => scrollTo(0, top), top);
    await page.waitForTimeout(300);
  }
  await page.clock.runFor(60_000);
  assert.equal(await page.locator('tigerduck-simulator[data-running]').count(), 0);
  assert.deepEqual(await told(page), []);
});

check('starts nothing once it is off the page', async (t) => {
  const page = await visit(t, '/embed/test.html?loading=tap');
  const started = await page.evaluate(async () => {
    window.requestIdleCallback = (run) => setTimeout(run, 500);
    const one = document.createElement('tigerduck-simulator');
    document.body.prepend(one);
    await new Promise((done) => setTimeout(done, 200));
    one.remove();
    await new Promise((done) => setTimeout(done, 800));
    return one.shadowRoot.querySelectorAll('iframe').length;
  });
  assert.equal(started, 0);
});

check('says which release of the app it follows', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  const { version } = await (await page.request.get(`${SERVER}/ios/version.json`)).json();
  assert.match(version, /^\d+\.\d+\.\d+$/);
  await page.waitForFunction(() => window.told.includes('ready'));
  assert.equal(await page.evaluate(() => document.querySelector('tigerduck-simulator').version), version);
});

check('gives each platform the phone and the screen of its own', async (t) => {
  for (const [platform, width, height] of [['ios', 402, 874], ['android', 412, 915]]) {
    const page = await visit(t, `/embed/test.html?platform=${platform}&lang=en`);
    const inside = await simulator(page);
    await page.waitForFunction(() => told.includes('ready'));
    assert.deepEqual(await inside.evaluate(() => [innerWidth, innerHeight]), [width, height]);
    const { fits, url } = await page.evaluate(() => {
      const phone = document.querySelector('tigerduck-simulator');
      const [own, frame] = [phone, phone.shadowRoot.querySelector('.frame')].map((one) => one.getBoundingClientRect());
      return { fits: Math.abs(own.width - frame.width) < 1 && Math.abs(own.height - frame.height) < 1, url: phone.shadowRoot.querySelector('.frame').src };
    });
    assert.ok(fits);
    assert.match(decodeURIComponent(url), platform === 'android' ? /frame-android\.svg|0 0 440 937/ : /frame\.svg|0 0 434 900/);
    // A tap at the screen's foot, which a frame too small would cut off.
    await inside.getByRole('tab', { name: 'More' }).click();
    await inside.waitForFunction(() => document.querySelector('[role=tab][aria-selected=true]')?.textContent.includes('More'));
  }
});

check('stays the phone it was put on the page as', async (t) => {
  const page = await visit(t, '/embed/test.html?platform=ios&lang=en');
  await page.waitForFunction(() => told.includes('ready'));
  const width = await page.evaluate(async () => {
    const phone = document.querySelector('tigerduck-simulator');
    phone.setAttribute('platform', 'android');
    phone.style.width = '300px';
    await new Promise((done) => setTimeout(done, 200));
    const [own, frame] = [phone, phone.shadowRoot.querySelector('.frame')].map((one) => one.getBoundingClientRect());
    return [own.width, frame.width].map(Math.round);
  });
  assert.equal(width[0], width[1]);
});

check('keeps a platform within its own site', async (t) => {
  const page = await visit(t, '/embed/test.html?loading=tap');
  const poster = await page.evaluate(() => {
    const one = document.createElement('tigerduck-simulator');
    one.setAttribute('platform', '/example.com');
    document.body.prepend(one);
    return one.shadowRoot.querySelector('.poster').src;
  });
  assert.equal(new URL(poster).origin, SERVER);
});

check('goes back a page with Escape, also after a tap', async (t) => {
  const page = await phone(t, 'mail-message');
  assert.equal(await page.locator('.nav-page-top').count(), 1);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.nav-page-top'));
});

check('gives the focus back to the button whose menu opened a sheet', async (t) => {
  const page = await phone(t, 'class-table');
  const more = page.locator('.tab-page:not([data-away]) .page-tools button[aria-haspopup]').last();
  await more.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.menu .menu-row');
  await page.getByRole('menuitem', { name: /Subscribe/ }).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.sheet');
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.activeElement.blur());
  await page.locator('.sheet .bar-item').first().click();
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const button = await more.elementHandle();
  await page.waitForFunction((button) => button === document.activeElement, button, { timeout: 5000 });
});

check('keeps Escape in an alert that has nothing to cancel', async (t) => {
  const page = await phone(t, 'mail-compose-wrong-send');
  await page.evaluate(() => addEventListener('keydown', (event) => (window.kept = event.defaultPrevented)));
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.kept), true);
  assert.equal(await page.locator('.alert').count(), 1);
});

check('opens no menu over a page that has gone', async (t) => {
  const page = await phone(t, 'mail-message');
  await page.evaluate(async () => {
    const button = [...document.querySelectorAll('.nav-page-top [aria-haspopup="menu"]')].at(-1);
    const { left, top, width, height } = button.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    window.point('pointerdown', 7, x, y);
    window.point('pointerup', 7, x, y);
    button.click();
    document.querySelector('.nav-page-top .bar-back').click();
    await new Promise((done) => setTimeout(done, 700));
  });
  assert.equal(await page.locator('.menu').count(), 0);
});

check('taps after a long press that the browser took away', async (t) => {
  const page = await phone(t, 'home');
  await page.evaluate(async () => {
    const button = document.querySelector('.page-tools [aria-haspopup="menu"], .page [aria-haspopup="menu"]');
    const { left, top, width, height } = button.getBoundingClientRect();
    window.point('pointerdown', 7, left + width / 2, top + height / 2);
    await new Promise((done) => setTimeout(done, 900));
    window.point('pointercancel', 7, left + width / 2, top + height / 2);
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.menu'));
  const tab = page.locator('.tabbar-tab[role=tab]').nth(3);
  // The click of the first tap is the one that was lost.
  await page.evaluate(() => {
    const button = document.querySelectorAll('.tabbar-tab[role=tab]')[3];
    const { left, top, width, height } = button.getBoundingClientRect();
    window.clicks = 0;
    button.addEventListener('click', () => (window.clicks += 1));
    window.point('pointerdown', 8, left + width / 2, top + height / 2);
    window.point('pointerup', 8, left + width / 2, top + height / 2);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  });
  assert.equal(await page.evaluate(() => window.clicks), 1);
  assert.ok(await tab.isVisible());
});

check('taps with one finger while another holds a menu open', async (t) => {
  const page = await phone(t, 'home');
  const chosen = await page.evaluate(async () => {
    const button = document.querySelector('.page [aria-haspopup="menu"]');
    const { left, top, width, height } = button.getBoundingClientRect();
    window.point('pointerdown', 7, left + width / 2, top + height / 2);
    await new Promise((done) => setTimeout(done, 1200));
    const row = document.querySelector('.menu .menu-row');
    const box = row.getBoundingClientRect();
    let chosen = 0;
    row.addEventListener('click', () => (chosen += 1));
    window.point('pointerdown', 8, box.left + 60, box.top + 20);
    window.point('pointerup', 8, box.left + 60, box.top + 20);
    row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    return chosen;
  });
  assert.equal(chosen, 1);
});

check('keeps the last of two languages', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  const frame = await simulator(page);
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.evaluate(async () => {
    const one = document.querySelector('tigerduck-simulator');
    one.setAttribute('screen', 'mail-reply');
    await new Promise((done) => setTimeout(done, 100));
    one.setAttribute('lang', 'zh');
    one.setAttribute('lang', 'en');
  });
  await page.waitForTimeout(4000);
  assert.equal(await frame.evaluate(() => document.documentElement.lang), 'en');
});

check('chooses nothing in a menu when the browser takes the finger away', async (t) => {
  const page = await phone(t, 'course-announcements-hold');
  await page.evaluate(async () => {
    const { left, top, width, height } = document.querySelector('.menu .menu-row').getBoundingClientRect();
    window.point('pointermove', 7, left + width / 2, top + height / 2);
    window.point('pointercancel', 7, left + width / 2, top + height / 2);
    await new Promise((done) => setTimeout(done, 800));
  });
  assert.equal(await page.locator('.menu').count(), 1);
});

check('keeps a sheet open when the browser takes the finger away', async (t) => {
  const page = await phone(t, 'clubs');
  await page.evaluate(async () => {
    window.point('pointerdown', 7, 201, 90, { pointerType: 'mouse' });
    for (let y = 90; y <= 700; y += 30) {
      window.point('pointermove', 7, 201, y, { pointerType: 'mouse' });
      await window.frames2();
    }
    window.point('pointercancel', 7, 201, 700);
    await new Promise((done) => setTimeout(done, 1200));
  });
  assert.equal(await page.locator('.sheet').count(), 1);
  assert.ok(await page.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().top < 120));
});

check('lets a second finger change nothing about a sheet that the first one pulls', async (t) => {
  const page = await phone(t, 'clubs');
  const [pulled, still, after] = await page.evaluate(async () => {
    const sheet = document.querySelector('.sheet');
    const rest = sheet.getBoundingClientRect().top;
    const row = sheet.querySelector('.page-scroll .list-row');
    window.fingers('touchstart', row, [[1, 200, 300]]);
    for (let y = 300; y <= 420; y += 10) window.fingers('touchmove', row, [[1, 200, y]]);
    window.fingers('touchstart', row, [[1, 200, 420], [2, 250, 500]]);
    const pulled = sheet.getBoundingClientRect().top - rest;
    // It rests before it lifts, and throws nothing.
    await new Promise((done) => setTimeout(done, 150));
    window.fingers('touchend', row, [[1, 200, 420]]);
    await new Promise((done) => setTimeout(done, 300));
    const still = sheet.getBoundingClientRect().top - rest;
    window.fingers('touchend', row, []);
    await new Promise((done) => setTimeout(done, 1500));
    return [pulled, still, sheet.getBoundingClientRect().top - rest];
  });
  assert.ok(Math.abs(still - pulled) < 1, `the second finger's end moved it from ${pulled} to ${still}`);
  assert.ok(pulled > 100, `the sheet had come ${pulled} points`);
  assert.ok(Math.abs(after) < 1, `the sheet stayed ${after} points off`);
});

check('lets one finger only hold a sheet', async (t) => {
  const page = await phone(t, 'clubs');
  const [one, two] = await page.evaluate(async () => {
    const top = () => document.querySelector('.sheet').getBoundingClientRect().top;
    // On the page's content a finger's drag is the browser's to give, a mouse's is not.
    const mouse = { pointerType: 'mouse' };
    window.point('pointerdown', 7, 201, 80, mouse);
    for (let y = 80; y <= 180; y += 10) window.point('pointermove', 7, 201, y, mouse);
    await window.frames2();
    const one = top();
    window.point('pointerdown', 8, 201, 20);
    for (let y = 20; y <= 500; y += 20) window.point('pointermove', 8, 201, y);
    await window.frames2();
    return [one, top()];
  });
  assert.ok(one > 120, `the sheet had come to ${one}`);
  assert.ok(Math.abs(two - one) < 1, `the second finger took it from ${one} to ${two}`);
});

check('goes back with one finger only', async (t) => {
  const page = await phone(t, 'mail-message');
  const [one, two] = await page.evaluate(async () => {
    const left = () => document.querySelector('.nav-page-top').getBoundingClientRect().left;
    window.point('pointerdown', 7, 4, 500);
    for (let x = 4; x <= 104; x += 10) window.point('pointermove', 7, x, 500);
    await new Promise((done) => setTimeout(done, 300));
    window.point('pointermove', 7, 105, 500);
    await window.frames2();
    const one = left();
    window.point('pointerdown', 8, 150, 90);
    for (let x = 150; x <= 340; x += 10) window.point('pointermove', 8, x, 90);
    await new Promise((done) => setTimeout(done, 300));
    window.point('pointermove', 8, 350, 90);
    await window.frames2();
    const two = left();
    window.point('pointercancel', 8, 350, 90);
    window.point('pointercancel', 7, 105, 500);
    return [one, two];
  });
  assert.ok(one > 60, `the page had come ${one} points`);
  assert.ok(Math.abs(two - one) < 2, `the second finger took it from ${one} to ${two}`);
});

check('settles a page whose mouse was let go over the site around the phone', async (t) => {
  const page = await phone(t, 'mail-message');
  const [pulled, after] = await page.evaluate(async () => {
    const left = () => document.querySelector('.nav-page-top').getBoundingClientRect().left;
    const mouse = { pointerType: 'mouse' };
    window.point('pointerdown', 1, 4, 500, mouse);
    for (let x = 4; x <= 104; x += 10) window.point('pointermove', 1, x, 500, mouse);
    await new Promise((done) => setTimeout(done, 300));
    window.point('pointermove', 1, 105, 500, mouse);
    await window.frames2();
    const pulled = left();
    window.point('pointermove', 1, 300, 500, { ...mouse, buttons: 0 });
    await new Promise((done) => setTimeout(done, 1200));
    return [pulled, left()];
  });
  assert.ok(pulled > 60, `the page had come ${pulled} points`);
  assert.equal(after, 0);
});

check('keeps the actions of a closed row from the keys', async (t) => {
  const page = await phone(t, 'mail-swipe-actions');
  const shown = await page.evaluate(() => [...document.querySelectorAll('.swipe-row')].map((row) => [...row.querySelectorAll('.swipe-side button')].some((button) => button.checkVisibility({ visibilityProperty: true }))));
  assert.equal(shown.filter(Boolean).length, 1);
});

check('closes an open mail when its reader signs out', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-message');
  await page.waitForFunction(() => window.__simulator && !document.querySelector('.cover') && document.querySelectorAll('.nav-page').length > 2);
  const play = (...steps) => page.evaluate((all) => window.__simulator.play(all, { lang: 'en', instant: true }), steps);
  await play({ tab: 'feature_more_short' }, { tap: { key: 'feature_settings', kind: 'button' } }, { waitFor: 'settings_section_account' }, { tap: { key: 'action_sign_out', index: 2 } });
  await page.locator('.alert button', { hasText: 'Sign out' }).click();
  await page.waitForFunction(() => !document.querySelector('.alert'));
  await play({ tab: 'feature_school_mail_short' });
  const shown = await page.evaluate(() => window.__simulator.elements().map(({ label }) => label));
  assert.ok(shown.includes('Sign in to School Mail'), shown.join(' | '));
});

check('sends no mail that is held as its writer signs out', async (t) => {
  const page = await phone(t, 'settings');
  const play = (...steps) => page.evaluate((all) => window.__simulator.play(all, { lang: 'en', instant: true }), steps);
  await play({ tab: 'feature_school_mail_short' }, { tap: 'school_mail_compose' });
  await page.locator('.sheet input').first().fill('someone@example.com');
  await page.keyboard.press('Enter');
  await page.locator('.sheet').getByRole('textbox', { name: 'Subject' }).fill('A held mail');
  await page.locator('.sheet textarea').fill('Text');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.locator('.hold-bar[data-shown]').waitFor();
  const until = Date.now() + 5500;
  // The steps would wait for its ring to stop.
  await page.getByRole('tab', { name: 'More' }).click();
  await page.locator('.tab-page:not([data-away]) .nav-page-top').getByRole('button', { name: 'Sign out' }).nth(2).click();
  await page.locator('.alert button', { hasText: 'Sign out' }).click();
  assert.ok(Date.now() < until - 500, 'the mail was still held');
  await play({ tab: 'feature_school_mail_short' });
  await page.locator('.tab-page:not([data-away]) input').first().fill('demo');
  await page.locator('.tab-page:not([data-away]) input').nth(1).fill('demo');
  await page.locator('.tab-page:not([data-away])').getByRole('button', { name: 'Sign in' }).click();
  await page.waitForTimeout(Math.max(0, until - Date.now()));
  await page.getByRole('button', { name: 'Sent', exact: true }).click();
  assert.equal(await page.locator('.mail').getByText('A held mail').count(), 0);
});

check('shows the dot of a load each time the mailbox opens, but not on a screen it was put on', async (t) => {
  const page = await phone(t, 'mail');
  const tab = (name) => page.getByRole('tab', { name }).click();
  const running = (state) => [...document.querySelectorAll('.refresh-done')].some((dot) => dot.getAnimations().some(({ playState }) => playState === 'running')) === state;
  const dot = (state) => page.waitForFunction(running, state, { timeout: 5000 });
  assert.equal(await page.locator('.mail .refresh-done').count(), 0);
  await tab('Home');
  await tab('Mail');
  await dot(true);
  await dot(false);
  // A mail that opens takes the mailbox's bar away, its dot long gone.
  await page.touchscreen.tap(200, 300);
  await page.locator('.nav-page-top').waitFor();
  assert.ok(await page.evaluate(running, false));
  await page.waitForFunction(() => !window.__busy);
  await page.keyboard.press('Escape');
  await dot(true);
  await dot(false);
});

check('shows no dot for a day without classes, of which nothing is loaded', async (t) => {
  const page = await phone(t, 'empty-classrooms-days');
  const pick = (name) => page.locator('.menu').getByText(name).first().click();
  await pick(/Sat/);
  await page.waitForFunction(() => !document.querySelector('.menu') && !window.__busy);
  const finger = await realFinger(page);
  await finger.down(201, 400);
  for (let y = 420; y <= 800; y += 20) await finger.move(201, y);
  await finger.up();
  assert.equal(await page.locator('.refresh-turning[data-shown]').count(), 0);
  assert.equal(await page.locator('.refresh-done').count(), 0);
  await page.locator('.rooms-day').click();
  await pick(/Tomorrow/);
  await page.locator('.refresh-done').waitFor({ state: 'attached', timeout: 5000 });
});

check("keeps a pen pal's long name beside its pencil and, in the list, beside the time", async (t) => {
  const page = await phone(t, 'pen-pal');
  const apart = (one, other) => page.evaluate(([one, other]) => {
    const [left, right] = [one, other].map((selector) => document.querySelector(selector).getBoundingClientRect());
    return left.right <= right.left && left.left >= 0 && right.right <= 402;
  }, [one, other]);
  for (const name of ['Unbroken'.repeat(8), 'A pen pal whose name is far too long for one line']) {
    await page.locator('.pen-pal-identity').click();
    await page.locator('.alert input').fill(name);
    await page.locator('.alert').getByRole('button', { name: 'Save' }).click();
    await page.waitForFunction((name) => document.querySelector('.pen-pal-name').textContent.includes(name.slice(0, 20)) && !document.querySelector('.alert'), name);
    assert.ok(await apart('.pen-pal-name > :first-child', '.pen-pal-name > .sf'), name);
  }
  await page.keyboard.press('Escape');
  await page.locator('.pen-pal-identity').waitFor({ state: 'detached' });
  assert.ok(await apart('.pen-pal-card .headline', '.pen-pal-card .headline + *'));
});

check('cuts a course name with a bracket after Chinese', async (t) => {
  const page = await phone(t, 'class-table', (data) => data.replace('"en":"Leadership"', `"en":"\u4e2d(${'W'.repeat(100)})"`));
  const name = page.locator('.tt-name', { hasText: 'WWW' }).first();
  await name.waitFor({ timeout: 5000 });
  assert.match(await name.textContent(), /^\u4e2d\(W+\u2026$/);
});

check('fits the box of a mail to it when its page turns dark or light', async (t) => {
  const page = await phone(t, 'mail-message&theme=dark');
  const body = page.locator('.message-html');
  const spare = () => body.evaluate((node) => node.getBoundingClientRect().bottom - parseFloat(getComputedStyle(node).paddingBottom) - node.firstElementChild.getBoundingClientRect().bottom);
  const before = await spare();
  for (const isLight of [false, true]) {
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByText('View in light mode').click();
    await page.waitForFunction((isLight) => document.querySelector('.message-html').matches('[data-light-page]') === isLight && !window.__busy, isLight);
    assert.ok(Math.abs((await spare()) - before) < 1.5, `${await spare()} instead of ${before}`);
  }
});

check('centers a building picked while the row still springs back', async (t) => {
  const page = await phone(t, 'empty-classrooms');
  const row = page.locator('.side-scroll').last();
  const { y, height } = await row.boundingBox();
  const at = y + height / 2;
  await page.evaluate(async ([y]) => {
    const frame = () => new Promise(requestAnimationFrame);
    for (const [type, x] of [['pointerdown', 330], ['pointermove', 310], ['pointermove', 200], ['pointermove', 20], ['pointerup', 20]]) {
      window.point(type, 1, x, y);
      await frame();
    }
  }, [at]);
  const chips = row.locator('.chip');
  await chips.nth((await chips.count()) - 3).evaluate((chip) => chip.click());
  await page.waitForFunction(() => !window.__busy);
  await page.waitForTimeout(900);
  const chosen = await row.locator('.chip[aria-pressed="true"]').boundingBox();
  assert.ok(Math.abs(chosen.x + chosen.width / 2 - 201) < 2, `its middle is at ${chosen.x + chosen.width / 2}`);
});

check('opens a time that is cut over the room, until a tap elsewhere', async (t) => {
  // The demo account has no time this long.
  const page = await phone(t, 'course-home-assignment-course', (data) => data.replace('"schedule":{"1":["2","3","4"]}', '"schedule":{"1":["1","2","3","4","6","7","8"]}'));
  const time = page.locator('.detail-holds[aria-expanded]');
  const opens = (open) => page.waitForFunction((open) => document.querySelector('.detail-holds[aria-expanded]').getAttribute('aria-expanded') === open && !window.__busy, String(open), { timeout: 5000 });
  const covers = () => page.evaluate(() => {
    const [place, time] = [...document.querySelectorAll('.detail-slot')].map((slot) => [Number(getComputedStyle(slot).opacity), slot.querySelector('.detail-card').offsetWidth]);
    return [place[0], time[1]];
  });
  const closed = await covers();
  assert.equal(closed[0], 1);
  await page.touchscreen.tap(300, 535);
  await opens(true);
  await page.waitForTimeout(700);
  const [room, width] = await covers();
  assert.equal(room, 0);
  assert.equal(width, 370);
  // Nor do the keys reach what cannot be seen.
  assert.ok(await page.evaluate(() => document.querySelector('.detail-slot button').closest('[inert]')));
  // The room lies under it: a tap there closes the time and copies nothing.
  await page.touchscreen.tap(100, 535);
  await opens(false);
  assert.equal(await page.locator('.toast').count(), 0);
  const finger = await realFinger(page);
  await finger.down(300, 535);
  await opens(true);
  await finger.up();
  await page.waitForTimeout(300);
  assert.equal(await time.getAttribute('aria-expanded'), 'true');
  await page.touchscreen.tap(200, 650);
  await opens(false);
  await page.waitForTimeout(700);
  assert.deepEqual(await covers(), closed);
});

check('opens the mail whose page a held row shows, and leaves it unread until then', async (t) => {
  const page = await phone(t, 'mail');
  const row = page.locator('.mail-cell', { hasText: 'NTUST Mail Admin' });
  await row.click({ button: 'right' });
  const shown = page.locator('.menu-peek');
  await shown.locator('h1').waitFor();
  assert.match(await shown.locator('h1').innerText(), /Mailbox full/);
  assert.equal(await row.locator('.unread-dot').count(), 1);
  assert.deepEqual(await page.locator('.menu-icons [role^="menuitem"]').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label'))), ['Reply', 'Reply all', 'Forward']);
  await page.keyboard.press('Escape');
  await shown.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.nav-page-top .message').count(), 0);
  await row.click({ button: 'right' });
  await shown.locator('button').click();
  await page.locator('.nav-page-top .message').waitFor();
  assert.equal(await page.locator('.mail-cell', { hasText: 'NTUST Mail Admin' }).locator('.unread-dot').count(), 0);
});

check('answers a held mail from the symbols of its menu', async (t) => {
  const page = await phone(t, 'mail');
  await page.locator('.mail-cell', { hasText: 'Chou Cheng-En' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Reply', exact: true }).click();
  await page.locator('.compose-person').first().waitFor();
  assert.equal(await page.locator('.menu-peek').count(), 0);
});

check('gives a recipient back to the field that wrote it', async (t) => {
  const page = await phone(t, 'mail-compose-recipient');
  await page.locator('.compose-person').click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.waitForFunction(() => document.activeElement?.matches('.compose-typing') && document.activeElement.value === 'amy@example.com', null, { timeout: 5000 });
  assert.equal(await page.locator('.compose-person').count(), 0);
});

check('leaves the field as it was under an alert, and gives it the focus back', async (t) => {
  const page = await phone(t, 'mail-compose-wrong-send');
  assert.equal(await page.locator('.compose-contact').first().evaluate((one) => getComputedStyle(one).visibility), 'visible');
  await page.locator('.alert button').click();
  await page.waitForFunction(() => document.activeElement?.matches('.compose-typing'), null, { timeout: 5000 });
});

check('shows Home without a class or a club as far as its time can go', async (t) => {
  const page = await phone(t, 'clubs');
  const failed = [];
  page.on('pageerror', ({ message }) => failed.push(message));
  const subscribed = page.locator('.sheet .list-press[aria-pressed="true"]');
  while (await subscribed.count()) await subscribed.first().click();
  await page.keyboard.press('Escape');
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await page.getByRole('tab', { name: 'Home' }).click();
  const track = page.locator('.slider-track');
  const { x, y } = await track.boundingBox();
  await page.evaluate(async ([x, y]) => {
    window.point('pointerdown', 1, x + 200, y + 20);
    for (let i = 1; i < 60 && document.querySelector('.slider-track'); i += 1) {
      window.point('pointermove', 1, x + 200 - i * 3000, y + 20);
      await window.frames2();
    }
  }, [x, y]);
  await page.locator('.slider').getByText('No upcoming classes').or(page.locator('.slider:not(:has(.slider-track))')).first().waitFor({ timeout: 5000 });
  assert.deepEqual(failed, []);
  assert.equal(await page.locator('.tabbar').count(), 1);
});

/** Writes a mail to someone, and sends it. */
async function write(page, subject, taps = 1) {
  await page.getByRole('button', { name: 'Compose', exact: true }).or(page.locator('.mail-compose button')).first().click();
  await page.locator('.sheet .compose-typing').first().fill('someone@example.com');
  await page.keyboard.press('Enter');
  if (subject) await page.locator('.sheet .compose-line input').last().fill(subject);
  // The first two at once, and those after them once React has drawn what the ones before did.
  await page.getByRole('button', { name: 'Send', exact: true }).evaluate(async (button, taps) => {
    for (let i = 0; i < taps; i += 1) {
      if (i > 1) await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
      button.click();
    }
  }, taps);
}
const sentOnes = async (page, subject) => {
  await page.getByRole('button', { name: 'Sent', exact: true }).click();
  await page.waitForTimeout(400);
  return page.locator('.mail-cell', { hasText: subject }).count();
};

check('sends a mail once whose time runs out while the next one is asked about', async (t) => {
  const page = await phone(t, 'mail');
  await write(page, 'The first one');
  await page.locator('.hold-bar[data-shown]').waitFor();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await write(page);
  await page.locator('.hold-bar:not([data-shown])').waitFor({ state: 'attached', timeout: 8000 });
  await page.locator('.menu, .dialog, [role="alertdialog"]').getByRole('button', { name: 'Send', exact: true }).or(page.getByRole('menuitem', { name: 'Send', exact: true })).last().click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  assert.equal(await sentOnes(page, 'The first one'), 1);
});

check('sends a mail once for more taps on Send', async (t) => {
  const page = await phone(t, 'mail');
  await write(page, 'Tapped twice', 3);
  await page.locator('.hold-bar[data-shown]').waitFor();
  await page.locator('.hold-bar:not([data-shown])').waitFor({ state: 'attached', timeout: 8000 });
  assert.equal(await sentOnes(page, 'Tapped twice'), 1);
});

check('takes a mail that is answered from its row for read', async (t) => {
  const page = await phone(t, 'mail');
  const row = page.locator('.mail-cell', { hasText: 'NTUST Mail Admin' });
  assert.equal(await row.locator('.unread-dot').count(), 1);
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Reply', exact: true }).click();
  await page.locator('.compose-person').first().waitFor();
  assert.equal(await row.locator('.unread-dot').count(), 0);
});

check('reaches the page over a menu with the keys', async (t) => {
  const page = await phone(t, 'mail');
  await page.locator('.mail-cell', { hasText: 'NTUST Mail Admin' }).click({ button: 'right' });
  await page.locator('.menu-peek h1').waitFor();
  await page.waitForFunction(() => document.activeElement.matches('.menu'));
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement.matches('.menu-peek button')));
  await page.keyboard.press('Enter');
  await page.locator('.nav-page-top .message').waitFor();
});

check('leaves the keys in the sheet when a recipient is removed', async (t) => {
  const page = await phone(t, 'mail-compose-recipient');
  await page.locator('.compose-person').click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await page.locator('.compose-person').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.activeElement?.closest('.sheet'), null, { timeout: 3000 });
});

check('shows, frees and leaves within reach what a visitor attaches', async (t) => {
  const page = await phone(t, 'mail-compose');
  await page.evaluate(() => {
    window.freed = [];
    const free = URL.revokeObjectURL;
    URL.revokeObjectURL = (url) => (window.freed.push(url), free.call(URL, url));
  });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('input[type=file]', Array.from({ length: 12 }, (_, i) => ({ name: `picture-${i}.png`, mimeType: 'image/png', buffer: png })));
  const last = page.locator('.compose-file-out').last();
  await last.waitFor();
  await page.locator('.compose-line input').last().click();
  await page.locator('.compose-attach:not([data-away])').waitFor();
  await page.evaluate(() => {
    const page = document.querySelector('.compose .page-scroll');
    page.scrollTo(0, page.scrollHeight);
  });
  await page.waitForTimeout(600);
  const bottom = await last.boundingBox();
  const clip = await page.locator('.compose-attach button').boundingBox();
  assert.ok(bottom.y + bottom.height <= clip.y, 'the button covers no attachment');
  await page.locator('.compose-file-open').last().click();
  await page.locator('.preview-page[data-loaded] img').waitFor();
  await page.locator('.preview').getByRole('button', { name: 'close' }).click();
  await page.locator('.preview').waitFor({ state: 'detached' });
  await last.click();
  assert.equal(await page.locator('.compose-file').count(), 11);
  assert.equal((await page.evaluate(() => window.freed)).length, 1);
});

check('fetches no pictures of another theme before its host shows it again', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  const pictures = [];
  page.on('request', (request) => request.url().includes('-dark/') && pictures.push(request.url().split('/').at(-1)));
  await page.evaluate(() => document.querySelector('tigerduck-simulator').setAttribute('theme', 'dark'));
  await page.waitForTimeout(800);
  // Its own picture is that of the screen it shows.
  assert.ok(pictures.length <= 1, pictures.join());
  await page.evaluate(() => scrollTo(0, 0));
  for (let tries = 0; pictures.length < 6 && tries < 50; tries += 1) await page.waitForTimeout(100);
  assert.ok(pictures.length > 5, 'it fetches them once it is seen');
});

check('fetches no pictures while its page is hidden', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en', () => {
    window.isHidden = true;
    Object.defineProperty(Document.prototype, 'hidden', { get: () => window.isHidden });
  });
  const pictures = [];
  page.on('request', (request) => request.url().includes('/posters/') && pictures.push(request.url()));
  await page.waitForFunction(() => window.told.includes('ready'));
  await page.waitForTimeout(500);
  assert.ok(pictures.length <= 1, pictures.join());
  await page.evaluate(() => {
    window.isHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  for (let tries = 0; pictures.length < 6 && tries < 50; tries += 1) await page.waitForTimeout(100);
  assert.ok(pictures.length > 5, 'it fetches them once its page shows');
});

check('names a question without a title by the button that asked', async (t) => {
  const page = await phone(t, 'mail-compose');
  await page.locator('.sheet .compose-typing').first().fill('someone@example.com');
  await page.locator('.sheet').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Close', exact: true }).waitFor({ timeout: 5000 });
});

check('opens a broken picture that a visitor attached', async (t) => {
  const page = await phone(t, 'mail-compose');
  await page.locator('.sheet input[type=file]').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await page.locator('.sheet').getByRole('button', { name: /^broken\.png/ }).first().click();
  await page.locator('.preview').waitFor({ timeout: 5000 });
});

check('gives the keys back to a menu whose submenu closes', async (t) => {
  const page = await phone(t, 'course-code-sizes');
  const press = async (left) => {
    await page.keyboard.press('Escape');
    await page.waitForFunction((left) => document.querySelectorAll('[role="menu"]').length === left, left, { timeout: 3000 });
  };
  await press(1);
  assert.match(await page.evaluate(() => document.activeElement.textContent), /size/i);
  await press(0);
});

check('opens no pen pal that was held and let go', async (t) => {
  const page = await phone(t, 'pen-pals');
  const card = await page.locator('.pen-pal-card').first().boundingBox();
  const [x, y] = [card.x + 100, card.y + card.height / 2];
  const pages = page.locator('.nav-page');
  const before = await pages.count();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.locator('[data-dragged]').waitFor();
  await page.mouse.up();
  await page.locator('[data-dragged]').waitFor({ state: 'detached' });
  assert.equal(await pages.count(), before);
  await page.mouse.click(x, y);
  await page.waitForFunction((before) => document.querySelectorAll('.nav-page').length > before, before);
});

check('opens no attachment over another tab', async (t) => {
  const page = await phone(t, 'mail-attachments');
  let arrives;
  const waits = new Promise((done) => (arrives = done));
  const asked = new Promise((done) => void page.route('**/*.csv*', async (route) => {
    done();
    await waits;
    await route.continue();
  }));
  await page.locator('.message-file', { hasText: '.csv' }).getByRole('button', { name: 'Open', exact: true }).click();
  await asked;
  await page.getByRole('tab', { name: 'Home' }).click();
  const read = page.waitForResponse(/\.csv/);
  arrives();
  await (await read).finished();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.preview').count(), 0);
});

check('moves no club once the list it was held in has closed', async (t) => {
  const page = await phone(t, 'clubs');
  const rows = page.locator('.sheet [data-reorder]');
  const names = await rows.allInnerTexts();
  const second = await rows.nth(1).boundingBox();
  const [x, y] = [second.x + 120, second.y + second.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.locator('[data-dragged]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await page.mouse.move(x, y - 30, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Subscribe to clubs' }).click();
  await rows.nth(1).waitFor();
  assert.deepEqual(await rows.allInnerTexts(), names);
});

check('sets every text by the rules of the language that was chosen in Settings', async (t) => {
  const page = await phone(t, 'settings');
  const languages = () => page.evaluate(() => [document.documentElement.lang.slice(0, 2), ...new Set([...document.querySelectorAll('[data-setting]')].map((text) => text.dataset.setting.slice(0, 2)))]);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.includes('Language')).click());
  await page.waitForFunction(() => document.documentElement.lang.startsWith('zh'));
  await page.waitForTimeout(500);
  assert.deepEqual(await languages(), ['zh', 'zh']);
});

check('cuts a name of one long word at the end of its second line, of a file and of a course', async (t) => {
  const name = `${'Lecture_01_Introduction_to_Generative_AI_'.repeat(4)}final.csv`;
  for (const [screen, old] of [['course-files', 'reviews.csv'], ['scores', 'Financial Management']]) {
    const page = await phone(t, screen, (data) => data.replaceAll(old, name));
    const [height, line, over] = await page.evaluate(() => {
      const text = [...document.querySelectorAll('.lines')].find((one) => one.textContent.startsWith('Lecture_01'));
      return [text.offsetHeight, parseFloat(getComputedStyle(text).lineHeight), text.scrollWidth - text.clientWidth];
    });
    assert.ok(height > 1.5 * line && height < 2.5 * line, `${screen}: ${height} high in lines of ${line}`);
    assert.ok(over < 2, `${screen}: ${over} too wide`);
  }
});
