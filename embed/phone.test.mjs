// What a visitor's fingers and keys can do to the phone between two pictures.
import assert from 'node:assert/strict';
import { check, open, ORIGIN, ready, visit } from '../fidelity/chrome.mjs';

/** Waits until nothing has moved for two frames. */
const rests = (page) => page.evaluate(() => window.__simulator.settled());

/** Runs in the page: it tells a host when its screen stands and takes a finger. */
const hear = () => {
  window.told = [];
  Object.defineProperty(window, 'parent', { value: { postMessage: ({ event }) => window.told.push(event) } });
};

/** The simulator alone, on a screen of `fidelity/screens/`. `change`: what to make of the demo account's data. */
async function phone(t, screen, change) {
  const page = await visit(t, `/ios/?lang=en&screen=${screen}`, { change, prepare: [hear, () => {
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
    window.middle = (element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return [left + width / 2, top + height / 2];
    };
    window.frames2 = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  }] });
  await ready(page);
  await rests(page);
  return page;
}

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
  const becomes = (pressed) => page.waitForFunction(([button, pressed]) => button.getAttribute('aria-pressed') === pressed, [button, pressed]);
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
  await finger.down(200, 400);
  for (let by = 4; by <= 80; by += 4) await finger.move(200, 400 + by);
  await finger.up();
  await page.locator('.search-row[data-open]').waitFor({ state: 'attached' });
  await rests(page);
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
  await page.locator('.search-row[data-open]').waitFor({ state: 'attached' });
  await rests(page);
  assert.deepEqual(await seen(), [pages, 0]);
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
  await page.locator('.search-row[data-open]').waitFor({ state: 'attached' });
});

check('waits for a page that does not come, and then shows it', async (t) => {
  const page = await visit(t, '/embed/test.html?loading=tap');
  let isDown = true;
  await page.route('**/MailScreen-*.js', (route) => (isDown ? route.abort() : route.fallback()));
  await page.goto('/ios/?lang=en');
  await page.getByRole('tab', { name: 'Mail' }).click();
  await page.getByRole('status').getByText('Loading').waitFor({ state: 'attached' });
  await page.waitForTimeout(800);
  assert.equal(await page.getByRole('tab').count(), 5);
  isDown = false;
  await page.getByRole('heading', { name: 'School Mail' }).waitFor();
  assert.equal(await page.locator('.nav-loading').count(), 0);
});

/** After ten seconds without its page the phone starts anew, which takes that page and sheet away too. */
const mark = (page) => page.evaluate(() => void (window.isSame = true));
const isMarked = (page) => page.evaluate(() => window.isSame === true);

check('goes back from a page that does not come', async (t) => {
  const page = await open(t);
  await page.route('**/SettingsScreen-*.js', (route) => route.abort());
  await page.goto('/ios/?lang=en');
  await page.getByRole('tab', { name: 'More' }).click();
  await page.getByRole('button', { name: /^Settings/ }).first().click();
  await page.locator('.nav-loading').waitFor();
  await page.waitForTimeout(700);
  await mark(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.locator('.nav-loading').waitFor({ state: 'detached' });
  assert.ok(await isMarked(page));
});

check('closes a sheet whose page does not come', async (t) => {
  const page = await open(t);
  await page.route('**/Scanner-*.js', (route) => route.abort());
  await page.goto('/ios/?lang=en&screen=class-table-switcher');
  await page.waitForFunction(() => window.__simulator && document.querySelector('.tabbar-tab') && !document.querySelector('.cover'));
  await page.getByText('Scan', { exact: true }).click();
  await page.locator('.sheet-full .nav-loading').waitFor();
  await page.waitForTimeout(600);
  await mark(page);
  await page.locator('.sheet-full').getByRole('button', { name: 'Close' }).click();
  await page.locator('.sheet-full').waitFor({ state: 'detached' });
  assert.ok(await isMarked(page));
});

check('opens a course on any day, and after another screen again in the morning', async (t) => {
  const page = await open(t);
  await page.clock.setFixedTime('2027-03-06T23:30:00+08:00');
  await page.goto('/ios/?lang=en&screen=course');
  await page.locator('.sheet').getByText('Time', { exact: true }).waitFor();
  assert.match(await page.locator('.status-time').first().textContent(), /^0?9:41$/);
  await page.clock.setFixedTime('2027-03-07T04:30:00+08:00');
  await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', { source: window, data: { type: 'tigerduck-simulator', screen: 'empty-classrooms-room' } })));
  await page.locator('.sheet').getByText('EE-').first().waitFor();
});

check('starts anew for a page that a new deployment took away, but only under the eyes of who waits for it', async (t) => {
  let isDeployed = false;
  let script;
  // The new one gives the page's script another name, in every file that names it.
  const page = await open(t, { change: (text) => text.replace(/\bios-[\w-]+\.js/g, (name) => ((script = name), isDeployed ? 'ios-new.js' : name)) });
  await page.route('**/ios-new.js', (route) => route.fallback({ url: `${ORIGIN}/assets/${script}` }));
  let tries = 0;
  await page.route('**/MailScreen-*.js', (route) => ((tries += 1), route.abort()));
  let starts = 0;
  page.on('domcontentloaded', () => (starts += 1));
  await page.goto('/ios/?lang=en');
  const tab = (name) => page.getByRole('tab', { name }).click();
  await tab('Mail');
  await page.waitForTimeout(2500);
  assert.equal(starts, 1, 'it only asks again while nothing new is there');
  await tab('Home');
  isDeployed = true;
  await page.waitForTimeout(5000);
  assert.equal(starts, 1, 'it leaves a visitor on another page alone');
  await tab('Mail');
  await page.waitForEvent('domcontentloaded');
  assert.ok(tries < 5, 'five without its page are a reason of their own');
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

check('shows the chosen term while its menu still goes back, and its label whole after', async (t) => {
  const page = await phone(t, 'class-table');
  const term = page.locator('.tt-term');
  const before = await term.textContent();
  await term.click();
  const row = page.getByRole('menuitemradio', { name: '114-2' });
  await row.waitFor();
  await page.waitForFunction(() => !document.querySelector('.menu-pouring'));
  assert.equal(await term.evaluate((label) => getComputedStyle(label).opacity), '0');
  const during = await row.evaluate((row) => {
    row.click();
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done({
      term: document.querySelector('.tt-term').textContent,
      checked: document.querySelector('.menu [aria-checked=true]')?.textContent,
      width: Math.round(document.querySelector('.menu-glass').getAnimations().length && Number.parseFloat(document.querySelector('.menu-glass').getAnimations()[0].effect.getKeyframes().at(-1).width)),
    }))));
  });
  assert.notEqual(during.term, before);
  // The menu itself goes as it was, into a drop and not into the whole label.
  assert.deepEqual([during.checked, during.width], [before, 36]);
  await page.waitForFunction(() => !document.querySelector('.menu') && !document.querySelector('.tt-term').getAnimations().length);
  assert.deepEqual(await term.evaluate((label) => [getComputedStyle(label).opacity, getComputedStyle(label).clipPath, label.hasAttribute('data-in-menu'), label.style.transition]), ['1', 'none', false, '']);
});

check('puts a menu back into its button as wide as the choice has made it', async (t) => {
  const page = await phone(t, 'empty-classrooms');
  const day = page.locator('.rooms-day');
  await day.click();
  await page.waitForFunction(() => document.querySelector('.menu') && !document.querySelector('.menu-pouring'));
  const before = (await day.boundingBox()).width;
  // The longest of the days.
  const at = await page.locator('.menu [role=menuitemradio]').evaluateAll((rows) => rows.map((row) => row.textContent.length).reduce((best, length, i, all) => (length > all[best] ? i : best), 0));
  await page.locator('.menu [role=menuitemradio]').nth(at).click();
  const back = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(Number.parseFloat(document.querySelector('.menu-glass').getAnimations()[0].effect.getKeyframes().at(-1).width))))));
  const after = (await day.boundingBox()).width;
  assert.ok(Math.abs(after - before) > 2, 'the choice makes the button no wider');
  assert.ok(Math.abs(back - after) < 1.5, `${back} and not ${after}`);
});

check('grows no label out of a menu when motion is reduced', async (t) => {
  const page = await phone(t, 'class-table');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.tt-term').click();
  await page.getByRole('menuitemradio', { name: '114-2' }).click();
  assert.equal(await page.locator('.tt-term').evaluate((label) => label.getAnimations().filter((one) => !(one instanceof CSSTransition)).length), 0);
});

check('rolls the figures of the GPA that change, one after another, and no others', async (t) => {
  const page = await phone(t, 'scores');
  const { x, y, width } = await page.locator('.gpa-chart').boundingBox();
  // The first two terms: 3.68, 14 and 27, then 3.52, 21 and 41.
  const pick = (share) => page.mouse.click(x + width * share, y + 60);
  await pick(0.1);
  await page.waitForFunction(() => !document.querySelector('[data-glyph]'));
  // Read in the frame in which they begin: a busy computer may ask only when they are over.
  const rolls = page.evaluate(async () => {
    while (!document.querySelector('[data-glyph]')) await new Promise(requestAnimationFrame);
    return [...document.querySelectorAll('.gpa-cell')].map((cell) => [...cell.querySelectorAll('.headline[data-glyph] > span')].reverse()
      .flatMap((glyph) => glyph.getAnimations().map((one) => [glyph.textContent, one.effect.getKeyframes().at(-1).opacity === '0' ? 'out' : 'in', Math.round(one.effect.getTiming().delay)].join(' '))).sort());
  });
  await pick(0.35);
  assert.deepEqual(await rolls, [['2 in 117', '5 in 0', '6 out 0', '8 out 117'], ['1 in 117', '1 out 0', '2 in 0', '4 out 117'], ['1 in 117', '2 out 0', '4 in 0', '7 out 117']]);
  // Several more before the last one is over leave nothing behind.
  for (const share of [0.9, 0.1, 0.6]) await pick(share);
  await page.waitForFunction(() => !document.querySelector('[data-glyph]'));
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
  await rests(page);
  await page.locator('.slider-now').click();
  await rests(page);
  const { fades, moves } = await page.evaluate(() => window.changes);
  assert.ok(fades > 2, `${fades} cards faded`);
  assert.equal(moves, 0);
  assert.equal(await page.locator('.slider-card').count(), 1);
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
  let frames = 0;
  const look = () => {
    frames += 1;
    const shows = (selector) => document.querySelector(selector) !== null;
    const mail = document.querySelector('.tabbar-tab[aria-selected="true"]')?.textContent.includes('Mail');
    const now = !shows('#app > *') ? 'nothing' : shows('.cover') ? 'cover' : shows('.sheet') ? 'sheet' : mail ? 'mail' : 'home';
    if (window.seen.at(-1)?.[0] !== now) window.seen.push([now, performance.now(), frames]);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

check('shows nothing of the way to a screen', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-compose', { prepare: watch });
  await page.waitForFunction(() => window.seen.at(-1)?.[0] === 'sheet');
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => window.seen.map(([what]) => what).filter((what) => what !== 'nothing')), ['cover', 'sheet']);
});

check('shows the way to a screen at the pace it was given', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-compose&interval=500,1200', { prepare: watch });
  await page.waitForFunction(() => window.seen.at(-1)?.[0] === 'sheet');
  const seen = await page.evaluate(() => window.seen.filter(([what]) => what !== 'nothing'));
  assert.deepEqual(seen.map(([what]) => what), ['home', 'mail', 'sheet']);
  const [home, mail] = [1, 2].map((i) => ({ ms: seen[i][1] - seen[i - 1][1], frames: seen[i][2] - seen[i - 1][2] }));
  // Each waits for the one before to come to rest: 1.5 and 3.5 seconds at most, by frames, for a busy computer draws fewer of them.
  assert.ok(home.ms > 450 && home.frames < 90, `home stood ${home.ms} ms, ${home.frames} frames`);
  assert.ok(mail.ms > 1150 && mail.frames < 210, `mail stood ${mail.ms} ms, ${mail.frames} frames`);
});

check('takes an interval that is none for no interval', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-compose&interval=soon', { prepare: watch });
  await page.waitForFunction(() => window.seen.at(-1)?.[0] === 'sheet');
  assert.ok(await page.evaluate(() => window.seen.some(([what]) => what === 'cover')));
});

check('keeps a visitor out of the way to a screen', async (t) => {
  for (const interval of ['', '700']) {
    const page = await visit(t, `/ios/?lang=en&screen=mail-compose&interval=${interval}`, { prepare: [watch, hear] });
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
    await ready(page);
    assert.equal(await page.evaluate(() => window.seen.at(-1)[0]), 'sheet');
    await page.waitForTimeout(400);
    assert.equal(await page.locator('[role=menu]').count(), 0);
    // Its own controls take the finger now.
    await page.getByRole('button', { name: 'Close' }).tap();
    await page.waitForFunction(() => !document.querySelector('.sheet'));
    assert.match(await page.evaluate(() => document.querySelector('.tabbar-tab[aria-selected="true"]').textContent), /Mail/);
  }
});

check('waits for a file that is long in coming, whose page has a button like one under it', async (t) => {
  const page = await open(t);
  await page.route('**/classify-*.py', (route) => new Promise((done) => setTimeout(done, 1500)).then(() => route.fallback()));
  await page.goto('/ios/?lang=en&screen=course-code-menu');
  await page.locator('.code').waitFor();
  await page.waitForFunction(() => !document.querySelector('.cover'));
  await page.waitForTimeout(500);
  assert.match(await page.locator('[role=menu]').textContent(), /12px/);
});

check('covers the way to a file for as long as that takes to come', async (t) => {
  const page = await open(t);
  let hasCome = false;
  await page.route('**/ai_field_course_rules-*.svg', async (route) => {
    if (route.request().resourceType() === 'image') await new Promise((done) => setTimeout(done, 7000));
    hasCome = true;
    await route.fallback();
  });
  await page.goto('/ios/?lang=en&screen=course-file');
  await page.waitForSelector('.cover', { state: 'attached' });
  const label = await page.waitForFunction(() => !document.querySelector('.cover') && { stood: document.querySelector('.preview-pages').getAnimations()[0].currentTime });
  assert.equal(await page.locator('.sheet-full').count(), 1);
  assert.ok(hasCome);
  // Nor longer: a label on it goes only after three seconds.
  const { stood } = await label.jsonValue();
  assert.ok(stood < 2000, `${stood} ms after its sheet`);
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
  await rests(page);
  await page.evaluate(() => document.activeElement.blur());
  await page.locator('.sheet .bar-item').first().click();
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  const button = await more.elementHandle();
  await page.waitForFunction((button) => button === document.activeElement, button);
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
    window.point('pointerdown', 7, ...window.middle(button));
    window.point('pointerup', 7, ...window.middle(button));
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
    window.point('pointerdown', 7, ...window.middle(button));
    await new Promise((done) => setTimeout(done, 900));
    window.point('pointercancel', 7, ...window.middle(button));
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.menu'));
  const tab = page.locator('.tabbar-tab[role=tab]').nth(3);
  // The click of the first tap is the one that was lost.
  await page.evaluate(() => {
    const button = document.querySelectorAll('.tabbar-tab[role=tab]')[3];
    window.clicks = 0;
    button.addEventListener('click', () => (window.clicks += 1));
    window.point('pointerdown', 8, ...window.middle(button));
    window.point('pointerup', 8, ...window.middle(button));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  });
  assert.equal(await page.evaluate(() => window.clicks), 1);
  assert.ok(await tab.isVisible());
});

check('taps with one finger while another holds a menu open', async (t) => {
  const page = await phone(t, 'home');
  const chosen = await page.evaluate(async () => {
    const button = document.querySelector('.page [aria-haspopup="menu"]');
    window.point('pointerdown', 7, ...window.middle(button));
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

check('chooses nothing in a menu when the browser takes the finger away', async (t) => {
  const page = await phone(t, 'course-announcements-hold');
  await page.evaluate(async () => {
    const row = window.middle(document.querySelector('.menu .menu-row'));
    window.point('pointermove', 7, ...row);
    window.point('pointercancel', 7, ...row);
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

/** Pulls the row at that height to the left with the browser's own finger. */
async function pull(page, y, to) {
  const finger = await realFinger(page);
  await finger.down(385, y);
  for (let x = 375; x >= to; x -= 10) await finger.move(x, y);
  await page.waitForTimeout(200);
  await finger.up();
}

check('deletes a mail only by a swipe to the other edge, and one in the trash only after the question', async (t) => {
  const page = await phone(t, 'mail');
  const mails = () => page.locator('.mail-rows > .swipe-row:not([inert])').count();
  const all = await mails();
  await pull(page, 480, 85);
  await rests(page);
  assert.equal(await mails(), all, 'past half of its width it stays, with its buttons');
  assert.equal(await page.locator('.swipe-row[data-swiped]').count(), 1);
  await pull(page, 200, 15);
  await rests(page);
  await pull(page, 480, 15);
  assert.equal(await mails(), all - 2);
  await rests(page);
  assert.equal(await page.locator('.swipe-row[inert]').count(), 0, 'what closes up leaves nothing behind');
  // One whose other side is open goes the whole way too.
  const finger = await realFinger(page);
  await finger.down(150, 480);
  for (let x = 160; x <= 250; x += 10) await finger.move(x, 480);
  await finger.up();
  await rests(page);
  assert.equal(await page.locator('.swipe-row[data-swiped]').count(), 1);
  await pull(page, 480, 15);
  await rests(page);
  assert.equal(await mails(), all - 3);

  await play(page, { swipe: 'school_mail_folder_drafts', dir: 'left', by: 300 }, { tap: 'school_mail_folder_trash' });
  const trash = await mails();
  await pull(page, 200, 15);
  await page.locator('.dialog').waitFor();
  assert.equal(await mails(), trash - 1, 'the list is without it until the answer');
  await page.keyboard.press('Escape');
  await page.waitForFunction((trash) => document.querySelectorAll('.mail-rows > .swipe-row:not([inert])').length === trash, trash);
  await rests(page);
  await pull(page, 200, 15);
  await page.locator('.dialog .alert-button', { hasText: 'Delete' }).click();
  await page.locator('.dialog').waitFor({ state: 'detached' });
  await rests(page);
  assert.equal(await mails(), trash - 1);
});

check('takes a pen pal out of the list while it asks, and puts them back where they were', async (t) => {
  const page = await phone(t, 'pen-pals');
  const names = () => page.locator('.pen-pal-row:not([inert]) .pen-pal-card').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label').split(',')[0]));
  const all = await names();
  await pull(page, 359, 15);
  await page.locator('.alert').waitFor();
  assert.deepEqual(await names(), all.toSpliced(2, 1));
  await page.keyboard.press('Escape');
  await page.locator('.alert').waitFor({ state: 'detached' });
  await rests(page);
  assert.deepEqual(await names(), all);
});

check('closes up over two rows at once, and for one that comes back halfway', async (t) => {
  const page = await phone(t, 'pen-pals');
  const tops = () => page.locator('.pen-pal-row:not([inert])').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
  const before = await tops();
  await pull(page, 359, 15);
  await page.locator('.pen-pal-row[inert]').waitFor({ state: 'attached' });
  await page.keyboard.press('Escape');
  await page.waitForFunction((count) => document.querySelectorAll('.pen-pal-row:not([inert])').length === count, before.length);
  assert.equal(await page.locator('.pen-pal-row[inert]').count(), 0, 'its old place is gone as it comes back');
  await rests(page);
  assert.deepEqual(await tops(), before);

  const mail = await phone(t, 'mail');
  /** Takes the second row out twice, the second time while the list still closes up, and tells how far the last row goes back down. */
  const back = await mail.evaluate(async () => {
    const row = (i) => document.querySelectorAll('.mail-rows > .swipe-row:not([inert])')[i];
    const away = async (id) => {
      const [, y] = middle(row(1));
      point('pointerdown', id, 385, y);
      for (const x of [340, 200, 60, 15]) {
        point('pointermove', id, x, y);
        await frames2();
      }
      point('pointerup', id, 15, y);
    };
    const last = row(6);
    let [low, most, runs] = [Infinity, 0, true];
    const look = () => {
      const { top } = last.getBoundingClientRect();
      most = Math.max(most, top - low);
      low = Math.min(low, top);
      if (runs) requestAnimationFrame(look);
    };
    look();
    await away(21);
    await away(22);
    await window.__simulator.settled();
    runs = false;
    return most;
  });
  assert.ok(back < 1, `the rows below go back down by ${back}`);
});

check('swipes one row at a time, and lets go of one whose action has gone meanwhile', async (t) => {
  const page = await phone(t, 'pen-pals');
  /** Draws a finger to the left edge over the row at that height, and leaves it there. */
  const draw = (page, id, y) => page.evaluate(async ([id, y]) => {
    point('pointerdown', id, 385, y);
    for (let x = 375; x >= 15; x -= 20) {
      point('pointermove', id, x, y);
      await frames2();
    }
  }, [id, y]);
  const lift = (page, id, y) => page.evaluate(([id, y]) => point('pointerup', id, 15, y), [id, y]);
  const cards = page.locator('.pen-pal-row:not([inert])');
  const all = await cards.count();
  await Promise.all([draw(page, 11, 359), draw(page, 12, 460)]);
  await lift(page, 11, 359);
  await lift(page, 12, 460);
  await page.locator('.alert').waitFor();
  await rests(page);
  assert.deepEqual([await page.locator('.alert').count(), await cards.count()], [1, all - 1]);

  const rules = await phone(t, 'settings-mail-rule-added');
  const failed = [];
  rules.on('pageerror', ({ message }) => failed.push(message));
  const row = rules.locator('.swipe-row:has(.settings-rule)');
  const [, y] = await row.evaluate((row) => middle(row));
  await draw(rules, 11, y);
  await rules.locator('.nav-page').last().getByRole('switch').first().press('Space');
  await row.locator('.swipe-trailing').waitFor({ state: 'detached', timeout: 5000 });
  await lift(rules, 11, y);
  await rests(rules);
  assert.deepEqual([failed, await row.count(), await row.getAttribute('data-swiped')], [[], 1, null]);
});

check('asks before the editor of a mail rule or a report drops a change, and saves no rule without one', async (t) => {
  const page = await phone(t, 'settings-mail-rule-edit');
  const [cancel, done] = [0, 1].map((i) => page.locator('.sheet .bar-item').nth(i));
  const field = page.locator('.sheet input');
  const value = await field.inputValue();
  assert.ok(await done.isDisabled());
  await field.fill(`${value}x`);
  assert.ok(await done.isEnabled());
  await cancel.click();
  await page.locator('.dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.dialog').waitFor({ state: 'detached' });
  assert.equal(await field.inputValue(), `${value}x`);
  await field.fill(value);
  assert.ok(await done.isDisabled());
  await cancel.click();
  await page.locator('.sheet').waitFor({ state: 'detached' });

  const report = await phone(t, 'pen-pals-report-other');
  await report.locator('.sheet .bar-item').first().click();
  await report.locator('.dialog .alert-button', { hasText: 'Discard changes' }).click();
  await report.locator('.sheet').waitFor({ state: 'detached' });
});

/** Takes steps of `fidelity/README.md` on the phone. */
const play = (page, ...steps) => page.evaluate((steps) => window.__simulator.play(steps, { lang: 'en', instant: true }), steps);

check('closes an open mail when its reader signs out', async (t) => {
  const page = await visit(t, '/ios/?lang=en&screen=mail-message');
  await page.waitForFunction(() => window.__simulator && !document.querySelector('.cover') && document.querySelectorAll('.nav-page').length > 2);
  await play(page, { tab: 'feature_more_short' }, { tap: { key: 'feature_settings', kind: 'button' } }, { waitFor: 'settings_section_account' }, { tap: { key: 'action_sign_out', index: 2 } });
  await page.locator('.alert button', { hasText: 'Sign out' }).click();
  await page.waitForFunction(() => !document.querySelector('.alert'));
  await play(page, { tab: 'feature_school_mail_short' });
  const shown = await page.evaluate(() => window.__simulator.elements().map(({ label }) => label));
  assert.ok(shown.includes('Sign in to School Mail'), shown.join(' | '));
});

check('sends no mail that is held as its writer signs out', async (t) => {
  const page = await phone(t, 'settings');
  await play(page, { tab: 'feature_school_mail_short' }, { tap: 'school_mail_compose' });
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
  await play(page, { tab: 'feature_school_mail_short' });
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
  const dot = (state) => page.waitForFunction(running, state);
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
  await page.locator('.refresh-done').waitFor({ state: 'attached' });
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
  const page = await phone(t, 'class-table', (data) => data.replaceAll('"Leadership"', `"\u4e2d(${'W'.repeat(100)})"`));
  const name = page.locator('.tt-name', { hasText: 'WWW' }).first();
  await name.waitFor();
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
  await chips.nth((await chips.count()) - 4).evaluate((chip) => chip.click());
  await rests(page);
  const chosen = await row.locator('.chip[aria-pressed="true"]').boundingBox();
  assert.ok(Math.abs(chosen.x + chosen.width / 2 - 201) < 2, `its middle is at ${chosen.x + chosen.width / 2}`);
});

check('opens a time that is cut over the room, until a tap elsewhere', async (t) => {
  // The demo account has no time this long.
  const page = await phone(t, 'course-home-assignment-course', (data) => data.replace(/(1"?:)\["2","3","4"\]/g, '$1["1","2","3","4","6","7","8"]'));
  const time = page.locator('.detail-holds[aria-expanded]');
  const opens = (open) => page.waitForFunction((open) => document.querySelector('.detail-holds[aria-expanded]').getAttribute('aria-expanded') === open && !window.__busy, String(open));
  const covers = () => page.evaluate(() => {
    const [place, time] = [...document.querySelectorAll('.detail-slot')].map((slot) => [Number(getComputedStyle(slot).opacity), slot.querySelector('.detail-card').offsetWidth]);
    return [place[0], time[1]];
  });
  const closed = await covers();
  assert.equal(closed[0], 1);
  await page.touchscreen.tap(300, 535);
  await opens(true);
  await rests(page);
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
  await rests(page);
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
  await page.waitForFunction(() => document.activeElement?.matches('.compose-typing') && document.activeElement.value === 'amy@example.com');
  assert.equal(await page.locator('.compose-person').count(), 0);
});

check('leaves the field as it was under an alert, and gives it the focus back', async (t) => {
  const page = await phone(t, 'mail-compose-wrong-send');
  assert.equal(await page.locator('.compose-contact').first().evaluate((one) => getComputedStyle(one).visibility), 'visible');
  await page.locator('.alert button').click();
  await page.waitForFunction(() => document.activeElement?.matches('.compose-typing'));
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
  await page.locator('.slider').getByText('No upcoming classes').or(page.locator('.slider:not(:has(.slider-track))')).first().waitFor();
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
  await rests(page);
  return page.locator('.mail-cell', { hasText: subject }).count();
};

check('sends a mail once whose time runs out while the next one is asked about', async (t) => {
  const page = await phone(t, 'mail');
  await write(page, 'The first one');
  await page.locator('.hold-bar[data-shown]').waitFor();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await write(page);
  await page.locator('.hold-bar:not([data-shown])').waitFor({ state: 'attached' });
  await page.locator('.menu, .dialog, [role="alertdialog"]').getByRole('button', { name: 'Send', exact: true }).or(page.getByRole('menuitem', { name: 'Send', exact: true })).last().click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  assert.equal(await sentOnes(page, 'The first one'), 1);
});

check('sends a mail once for more taps on Send', async (t) => {
  const page = await phone(t, 'mail');
  await write(page, 'Tapped twice', 3);
  await page.locator('.hold-bar[data-shown]').waitFor();
  await page.locator('.hold-bar:not([data-shown])').waitFor({ state: 'attached' });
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
  await page.waitForFunction(() => document.activeElement?.closest('.sheet'));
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
  await rests(page);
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

check('names a question without a title by the button that asked', async (t) => {
  const page = await phone(t, 'mail-compose');
  await page.locator('.sheet .compose-typing').first().fill('someone@example.com');
  await page.locator('.sheet').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Close', exact: true }).waitFor();
});

check('opens a broken picture that a visitor attached', async (t) => {
  const page = await phone(t, 'mail-compose');
  await page.locator('.sheet input[type=file]').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await page.locator('.sheet').getByRole('button', { name: /^broken\.png/ }).first().click();
  await page.locator('.preview').waitFor();
});

check('gives the keys back to a menu whose submenu closes', async (t) => {
  const page = await phone(t, 'course-code-sizes');
  const press = async (left) => {
    await page.keyboard.press('Escape');
    await page.waitForFunction((left) => document.querySelectorAll('[role="menu"]').length === left, left);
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
    await route.fallback();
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

check('puts a held tab where the finger lets go of it, and moves it by the keys', async (t) => {
  const page = await phone(t, 'settings-tabs');
  const tabs = page.locator('.tab-strip > [data-item]');
  const order = () => tabs.evaluateAll((all) => all.slice(0, 3).map((one) => one.dataset.item));
  const stands = (...ids) => page.waitForFunction((ids) => ids.every((id, i) => document.querySelectorAll('.tab-strip > [data-item]')[i].dataset.item === id) && !document.querySelector('[data-held]'), ids);
  const [first, second] = await Promise.all([0, 1].map(async (i) => page.evaluate((one) => window.middle(one), await tabs.nth(i).elementHandle())));
  const finger = await realFinger(page);
  const by = second[0] - first[0];
  const drag = async () => {
    await finger.down(...first);
    await page.locator('[data-held]').waitFor();
    for (const share of [0.3, 0.6, 1]) await finger.move(first[0] + by * share, first[1] + 20);
  };
  await drag();
  assert.deepEqual(await order(), ['home', 'classTable', 'schoolMail']);
  await finger.up();
  await stands('classTable', 'home', 'schoolMail');
  assert.equal(await tabs.evaluateAll((all) => all.filter(({ style }) => style.translate).length), 0);
  await tabs.nth(1).getByRole('group').press('ArrowLeft');
  await stands('home', 'classTable', 'schoolMail');
  // Reset while one is still on its way: that one goes there first.
  await drag();
  await finger.up();
  await page.getByRole('button', { name: 'Reset to default' }).click();
  await stands('home', 'classTable', 'schoolMail');
  // One that moves before it is held takes no tab.
  await page.evaluate(([x, y]) => {
    point('pointerdown', 1, x, y);
    point('pointermove', 1, x + 30, y);
  }, first);
  await page.waitForTimeout(400);
  assert.equal(await page.locator('[data-held]').count(), 0);
  await page.evaluate(([x, y]) => point('pointerup', 1, x + 30, y), first);
});

check('lets one finger at a time hold a tab, and none that the keys have moved meanwhile', async (t) => {
  const page = await phone(t, 'settings-tabs');
  const tabs = page.locator('.tab-strip > [data-item]');
  const [first, second] = await Promise.all([0, 1].map(async (i) => page.evaluate((one) => window.middle(one), await tabs.nth(i).elementHandle())));
  const point = (...all) => page.evaluate((all) => window.point(...all), all);
  const left = () => tabs.evaluateAll((all) => all.filter((one) => one.style.translate || one.matches('[data-held]')).length);
  await point('pointerdown', 1, ...first);
  await point('pointerdown', 2, ...second);
  await page.locator('[data-held]').waitFor();
  await page.waitForTimeout(100);
  assert.equal(await page.locator('[data-held]').count(), 1);
  await point('pointerup', 1, ...first);
  await point('pointerup', 2, ...second);
  await rests(page);
  assert.equal(await left(), 0, 'both lie in the row again');

  // Let go of where it was, it still goes down on its plate.
  await point('pointerdown', 1, ...first);
  await page.waitForFunction(() => Number(document.querySelector('[data-held]')?.style.getPropertyValue('--held')) > 0.9);
  const goes = await page.evaluate(async ([x, y]) => {
    window.point('pointerup', 1, x, y);
    await window.frames2();
    return Number(document.querySelector('[data-held]')?.style.getPropertyValue('--held') ?? 0);
  }, first);
  assert.ok(goes > 0.1, `its plate is at ${goes}`);
  await rests(page);

  await point('pointerdown', 1, ...first);
  await page.locator('[data-held]').waitFor();
  await tabs.nth(1).getByRole('group').press('ArrowRight');
  await point('pointermove', 1, first[0] + 40, first[1]);
  await point('pointerup', 1, first[0] + 40, first[1]);
  await rests(page);
  assert.equal(await left(), 0, 'a drag that the keys have ended moves nothing any more');
});

check('takes a tab out of the bar and a feature into it, where the finger lets go of them', async (t) => {
  const page = await phone(t, 'settings-tabs');
  const finger = await realFinger(page);
  const tabs = () => page.locator('.tab-strip > [data-item]:not([data-ghost])').evaluateAll((all) => all.map((one) => one.dataset.item).slice(0, -1));
  const features = () => page.locator('.tab-slot:not([data-ghost])').evaluateAll((all) => all.filter((one) => getComputedStyle(one).visibility === 'visible').map((one) => one.dataset.item));
  const middle = (selector) => page.evaluate((selector) => window.middle(document.querySelector(selector)), selector);
  const tab = (id) => middle(`.tab-strip > [data-item=${id}]`);
  const feature = (id) => middle(`.tab-slot[data-item=${id}]`);
  const way = async (from, to) => {
    for (const share of [0.3, 0.6, 1]) await finger.move(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share);
  };
  const hold = async (from, to) => {
    await finger.down(...from);
    await page.locator('[data-held]').waitFor();
    await way(from, to);
  };
  const down = async () => {
    await page.locator('[data-held]').waitFor({ state: 'detached' });
    await rests(page);
  };
  const all = ['home', 'classTable', 'schoolMail', 'library'];
  assert.deepEqual(await tabs(), all);

  // A full bar takes nothing more.
  const offered = await features();
  await finger.down(...await feature('calendar'));
  await page.waitForTimeout(500);
  assert.equal(await page.locator('[data-held]').count(), 0);
  await finger.up();
  assert.deepEqual(await tabs(), all);

  // Out of the bar and back: nothing has changed.
  const from = await tab('classTable');
  await hold(from, [150, 420]);
  await page.locator('.tab-preview[data-turned]').waitFor();
  assert.deepEqual([await tabs(), await features()], [all, offered]);
  await way([150, 420], from);
  await page.locator('.tab-preview[data-turned]').waitFor({ state: 'detached' });
  await finger.up();
  await down();
  assert.deepEqual([await tabs(), await features()], [all, offered]);

  await hold(from, [150, 420]);
  await finger.up();
  await down();
  assert.deepEqual([await tabs(), await features()], [['home', 'schoolMail', 'library'], ['classTable', ...offered]]);

  // Let go beside the bar a feature goes back, over it into the gap under the finger.
  const pals = await feature('penPals');
  await hold(pals, [300, 560]);
  await finger.up();
  await down();
  assert.deepEqual(await tabs(), ['home', 'schoolMail', 'library']);
  await hold(pals, [100, from[1]]);
  await page.locator('.tab-slot[data-turned]').waitFor();
  assert.deepEqual(await tabs(), ['home', 'schoolMail', 'library']);
  await finger.up();
  await down();
  assert.deepEqual([await tabs(), (await features()).includes('penPals')], [['home', 'penPals', 'schoolMail', 'library'], false]);

  // What is pressed while a tab still goes into the list finds it there.
  await hold(await tab('home'), [150, 420]);
  await finger.up();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  assert.deepEqual(await page.getByRole('tab').allInnerTexts(), ['Pen pals', 'Mail', 'Library', 'More']);
});

check('asks before the tab editor drops a change, and keeps its sheet until then', async (t) => {
  const page = await phone(t, 'settings-tabs');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const finger = await realFinger(page);
  const pull = async () => {
    await finger.down(200, 110);
    for (let y = 160; y <= 760; y += 100) await finger.move(200, y);
    await finger.up();
    await rests(page);
  };
  assert.ok(await button('Apply').isDisabled());
  await button('Remove').first().click();
  assert.ok(await button('Apply').isEnabled());
  await pull();
  assert.equal(await page.locator('.tab-strip').count(), 1);
  for (let left = 3; left > 0; left--) await button('Remove').first().click();
  assert.ok(await button('Apply').isDisabled(), 'a bar without a tab is none');
  await button('Cancel').click();
  await button('Discard changes').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await button('Customize bottom bar').click();
  await page.locator('.tab-strip').waitFor();
  await rests(page);
  assert.equal(await button('Remove').count(), 4);
  await pull();
  await page.locator('.sheet').waitFor({ state: 'detached' });
});

check('closes a popover that still opens, and gives its place in the page back', async (t) => {
  const page = await phone(t, 'scores');
  const button = page.getByRole('button', { name: 'Grade scale' });
  const symbols = await button.evaluate(async (button) => {
    button.focus();
    button.click();
    while (!document.querySelector('.popover .menu-glass')?.getAnimations().length) await new Promise(requestAnimationFrame);
    await new Promise((done) => setTimeout(done, 80));
    window.point('pointerdown', 1, 200, 700);
    window.point('pointerup', 1, 200, 700);
    await window.frames2();
    return document.querySelectorAll('.popover .scale-glyph').length;
  });
  assert.equal(symbols, 1, 'the button is drawn once on its way back');
  await page.locator('.popover').waitFor({ state: 'detached' });
  assert.ok(await button.evaluate((button) => button === document.activeElement));
});

check('keeps the keys out of the months beside the one that shows', async (t) => {
  const page = await phone(t, 'calendar');
  const [beside, taken] = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.pager-page')].filter((month) => Math.abs(month.getBoundingClientRect().left) > 100).flatMap((month) => [...month.querySelectorAll('button')]);
    return [buttons.length, buttons.filter((button) => (button.focus(), document.activeElement === button)).length];
  });
  assert.ok(beside > 20, 'there are months beside it');
  assert.equal(taken, 0);
});

check('counts no page beyond the last release, however fast a finger goes on', async (t) => {
  const page = await phone(t, 'settings-whats-new');
  const [count, beyond] = await page.evaluate(async () => {
    const dots = document.querySelector('.news-dots');
    const count = Number(/of (\d+)/.exec(dots.ariaLabel)[1]);
    const seen = new Set();
    const watch = new MutationObserver(() => seen.add(Number(/Page (\d+)/.exec(dots.ariaLabel)[1])));
    watch.observe(dots, { attributeFilter: ['aria-label'] });
    window.point('pointerdown', 1, 380, 400);
    for (let x = 340; x >= 20; x -= 80) {
      await new Promise(requestAnimationFrame);
      window.point('pointermove', 1, x, 400);
    }
    window.point('pointerup', 1, 20, 400);
    await new Promise((done) => setTimeout(done, 900));
    return [count, [...seen].filter((one) => one > count)];
  });
  assert.ok(count > 20);
  assert.deepEqual(beyond, []);
});

check('moves the sections of Home and what is in them each by its own hold', async (t) => {
  const page = await phone(t, 'home-edit-shortcuts');
  const ids = (selector) => page.locator(selector).evaluateAll((all) => all.map((one) => one.dataset.item));
  const finger = await realFinger(page);
  const drop = async (from, to) => {
    await finger.down(...from);
    await page.locator('[data-held]').waitFor();
    for (const share of [0.4, 0.8, 1]) await finger.move(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share);
    await finger.up();
  };
  const drag = async (from, to) => {
    await drop(from, to);
    await page.locator('[data-held]').waitFor({ state: 'detached' });
  };
  const at = async (selector, i) => page.evaluate((one) => window.middle(one), await page.locator(selector).nth(i).elementHandle());
  const widgets = '.home-widgets > [data-item]';
  const before = await ids(widgets);
  await drag(await at(widgets, 0), await at(widgets, 1));
  assert.deepEqual(await ids(widgets), [before[1], before[0], ...before.slice(2)]);
  const sections = '.home-outlines > [data-item]';
  const order = await ids(sections);
  const [x, y] = await at(`${sections} .home-handle`, 0);
  await drag([x, y], [x, y + 260]);
  assert.deepEqual(await ids(sections), [order[1], order[0], ...order.slice(2)]);
  assert.deepEqual(await ids(widgets), [before[1], before[0], ...before.slice(2)]);
  // What is pressed while one still lands finds it where it was let go: first another's remove button, then Done.
  await drop(await at(widgets, 1), await at(widgets, 0));
  await page.evaluate((id) => document.querySelector(`[data-item="${id}"] > .home-remove`).click(), before[2]);
  await rests(page);
  assert.deepEqual(await ids(widgets), [before[0], before[1], ...before.slice(3)]);
  const [left, top] = await at(`${sections} .home-handle`, 0);
  const shown = await ids(sections);
  await drop([left, top], [left, top + 300]);
  await page.evaluate(() => [...document.querySelectorAll('.bar-item')].find((button) => button.textContent === 'Done').click());
  await page.locator('.home-outlines').waitFor({ state: 'detached' });
  await rests(page);
  const home = await page.locator('[data-section]').evaluateAll((all) => all.map((one) => one.dataset.section));
  assert.deepEqual(home.slice(0, 2), [shown[1], shown[0]]);
});

check('tells of an assignment on Home that it was late and what it got', async (t) => {
  // One that is still to do and graded already.
  const page = await phone(t, 'home-scores', (data) => data.replace('"module":"assign","cmid":950104,', '$&"grade":"60.50",'));
  const row = async (name) => {
    const found = page.locator(`.home-assignment[aria-label^="${name}"]`);
    const [, says = ''] = (await found.getAttribute('aria-label')).split('23:59, ');
    return [says, await found.locator('.home-score').allInnerTexts(), await found.locator('.ribbon').getAttribute('data-status'), await found.locator('.ribbon .sf').count()];
  };
  assert.deepEqual(await row('Homework 2: RFM'), ['Submitted, Graded, 91, out of 100', ['91'], 'submitted', 1]);
  assert.deepEqual(await row('Assignment 2: analysing'), ['Submitted late, Graded, 72, out of 100', ['72'], 'submittedLate', 1]);
  assert.deepEqual(await row('Homework 3: capital'), ['Submitted', [], 'submitted', 0]);
  assert.deepEqual(await row('Final project proposal'), ['Graded, 60.5, out of 100', ['60.5'], null, 1]);
});

check('gives a course that Moodle does not list one of its colors by the number', async (t) => {
  const page = await phone(t, 'class-table-past');
  const color = async (name) => (await page.locator('.tt-course', { hasText: name }).first().getAttribute('style')).match(/rgba?\(([^)]*), 0?\.3\)/)[1];
  assert.equal(await color('Marketing Research'), '9, 132, 227');
  assert.equal(await color('Human Resource'), '94, 150, 207');
});

check('holds the sixth pull within half a minute back, says so and shows the wait', async (t) => {
  const page = await phone(t, 'home');
  const finger = await realFinger(page);
  const pull = async () => {
    await finger.down(200, 300);
    for (let y = 320; y <= 800; y += 60) await finger.move(200, y);
  };
  const turns = page.locator('.refresh-turning[data-shown]');
  for (let i = 0; i < 5; i += 1) {
    await pull();
    await finger.up();
    await turns.waitFor({ state: 'attached' });
    await turns.waitFor({ state: 'detached' });
    await rests(page);
  }
  assert.equal(await page.locator('.toast, .refresh-waits').count(), 0);
  await pull();
  assert.equal(await page.locator('.toast').innerText(), 'Too many refreshes. Please wait a moment.');
  await finger.up();
  await page.locator('.refresh-waits').waitFor();
  assert.equal(await turns.count(), 0);
  // Half a minute later the next one refreshes again, and the ring is gone.
  await page.evaluate(() => {
    const now = performance.now.bind(performance);
    performance.now = () => now() + 30_000;
  });
  await pull();
  await finger.up();
  await turns.waitFor({ state: 'attached' });
  await turns.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.refresh-waits').count(), 0);
});

check('sets every text by the rules of the language that was chosen in Settings', async (t) => {
  // One of Home's texts has to take two lines in Chinese.
  const title = '作業二：經濟訂購量與安全庫存';
  const page = await phone(t, 'settings', (data) => data.replaceAll(title, title.repeat(3)));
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

check('measures its texts in the font of a computer without SF, however late that comes', async (t) => {
  const change = (text) => text.replaceAll('-apple-system,BlinkMacSystemFont,', '');
  const widths = [];
  for (const late of [0, 1500]) {
    const page = await open(t, { change });
    let asked = 0;
    await page.route('**/inter-latin-wght-*.woff2', async (route) => {
      asked += 1;
      await new Promise((done) => setTimeout(done, late));
      await route.fallback();
    });
    await page.goto('/ios/?lang=en&screen=class-table');
    await page.waitForFunction(() => document.querySelector('.tt-name') && !document.querySelector('.cover'));
    assert.equal(asked, 1);
    widths.push(await page.evaluate(() => [...document.querySelectorAll('.tt-name')].map(({ textContent, style }) => `${textContent} ${style.width} ${style.fontSize}`)));
  }
  assert.deepEqual(widths[1], widths[0]);
});
