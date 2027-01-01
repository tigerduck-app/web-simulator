// What a visitor's pointer and keys and their host can do to the Android phone between two pictures. Needs `npm run dev` and Chrome; without the
// server it is left out.
import assert from 'node:assert/strict';

import { browser, check, host, LEFT, SERVER, pause, topOf, drag, errorsOf } from './phone.mjs';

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

check('drags only as much as the app needs on a way that nobody sees', async (t) => {
  const { phone } = await host(t, 'lang=en&screen=scores-end', {
    prepare: () => {
      window.moves = 0;
      addEventListener('pointermove', () => (window.moves += 1), true);
    },
  });
  // Only what a touch reaches is listed, so the page has scrolled to its end.
  assert.ok(await phone.evaluate(() => window.__simulator.elements().some(({ label }) => label.includes('Academic Year 113 Fall'))));
  // Its five drags of 600 points are 300 moves at a finger's pace.
  const moves = await phone.evaluate(() => window.moves);
  assert.ok(moves > 0 && moves <= 40, `${moves} moves`);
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

check('puts a row back when the browser takes the finger away', async (t) => {
  const { phone } = await host(t, 'lang=en');
  await phone.evaluate(async () => {
    const row = document.querySelector('.row');
    const { y } = row.getBoundingClientRect();
    const send = (type, x) => row.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, pointerType: 'touch', button: type === 'pointermove' ? -1 : 0, buttons: 1, clientX: x, clientY: y + 20 }));
    row.setPointerCapture = () => {};
    send('pointerdown', 380);
    for (let x = 360; x >= 60; x -= 20) send('pointermove', x);
    send('pointercancel', 60);
  });
  await pause(700);
  assert.equal(await phone.locator('.row').count(), 2);
  assert.equal(await phone.evaluate(() => getComputedStyle(document.querySelector('.row')).transform), 'matrix(1, 0, 0, 1, 0, 0)');
});

check('takes one tap for a menu that goes, and keeps the keys in one that is open', async (t) => {
  const { page, phone, menus } = await host(t, 'lang=en');
  await phone.getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('switch', { name: 'Invert slider direction' }).waitFor();
  for (let presses = 0; presses < 8; presses += 1) {
    await page.keyboard.press('Tab');
    assert.ok(await phone.evaluate(() => document.activeElement === document.body || document.activeElement.closest('.layer') !== null));
  }
  // A finger's second tap, before the menu has gone, is for what lies under it: here an assignment, whose page would open.
  const taken = await phone.evaluate(async () => {
    await Promise.all(document.querySelector('[role=menu]').getAnimations().map((way) => way.finished));
    const { x, y } = document.querySelector('[role=switch]').getBoundingClientRect();
    const hit = () => document.elementFromPoint(x + 20, y + 20);
    const first = hit();
    first.click();
    await new Promise(requestAnimationFrame);
    return { menuFirst: first.closest('[role=menu]') !== null, isLeaving: document.querySelector('[role=menu]') !== null, pageSecond: hit().closest('.stage') !== null };
  });
  assert.deepEqual(taken, { menuFirst: true, isLeaving: true, pageSecond: true });
  await phone.waitForFunction(() => !document.querySelector('[role=menu]'));
  assert.equal(await menus(), 0);
  await phone.getByRole('button', { name: 'More actions' }).click();
  assert.equal(await phone.getByRole('switch', { name: 'Invert slider direction' }).getAttribute('aria-checked'), 'true');
  await page.keyboard.press('Escape');
  await phone.waitForFunction(() => !document.querySelector('[role=menu]'));
  assert.equal(await phone.evaluate(() => document.activeElement.getAttribute('aria-label')), 'More actions');
});

/** Keeps the timers of a phone in `running`. */
const countTimers = () => {
  const { setTimeout, clearTimeout } = window;
  window.running = new Set();
  window.setTimeout = (run, ms, ...rest) => {
    const id = setTimeout(() => {
      running.delete(id);
      run(...rest);
    }, ms);
    running.add(id);
    return id;
  };
  window.clearTimeout = (id) => {
    running.delete(id);
    clearTimeout(id);
  };
};

check('runs no clock while nobody sees the phone', async (t) => {
  const { page, phone } = await host(t, 'lang=en', { prepare: countTimers });
  await pause(1500);
  assert.ok(await phone.evaluate(() => running.size) > 0);
  await page.evaluate(() => {
    document.body.style.minHeight = '300vh';
    scrollTo(0, 2000);
  });
  await pause(500);
  assert.equal(await phone.evaluate(() => running.size), 0);
  await page.evaluate(() => scrollTo(0, 0));
  await pause(500);
  assert.ok(await phone.evaluate(() => running.size) > 0);
});

check('opens a page over Home and goes back by its arrow, Escape and a swipe from the edge', async (t) => {
  const { page, phone, at } = await host(t, 'lang=en&screen=home-settings');
  const title = () => phone.evaluate(() => [...document.querySelectorAll('.nav-page:not([inert]) .page-title')].at(-1).textContent);
  const open = async () => {
    await phone.getByRole('button', { name: 'More actions' }).click();
    await phone.getByRole('menuitem', { name: 'Settings' }).click();
    await pause(500);
    assert.equal(await title(), 'Home');
  };
  assert.equal(await title(), 'Home');
  await phone.getByRole('button', { name: 'Back' }).click();
  await pause(500);
  assert.equal(await title(), 'Good morning');
  await open();
  await phone.locator('body').press('Escape');
  await pause(500);
  assert.equal(await title(), 'Good morning');
  await open();
  // As on the reference device: 15 dp in, the page stays, 25 dp in it goes, and under a finger 200 dp in it stands at 272.
  const swipe = async (far) => {
    await page.mouse.move(...at(6, 500));
    await page.mouse.down();
    await page.mouse.move(...at(6 + far, 500), { steps: 6 });
    await pause(150);
  };
  const left = () => phone.evaluate(() => [...document.querySelectorAll('.nav-page')].at(-1).getBoundingClientRect().left);
  await swipe(200);
  assert.ok(Math.abs(await left() - 272.3) < 1);
  await page.mouse.move(...at(6, 500), { steps: 6 });
  await page.mouse.up();
  await pause(500);
  assert.equal(await title(), 'Home');
  for (const [far, after] of [[15, 'Home'], [25, 'Good morning']]) {
    await swipe(far);
    await page.mouse.up();
    await pause(500);
    assert.equal(await title(), after);
  }
  assert.equal(await phone.locator('.nav-page').count(), 1);
});

check('changes the tab at once, and comes back to Home as it was left', async (t) => {
  const { page, phone } = await host(t, 'lang=en');
  await phone.getByRole('radio', { name: 'All' }).click();
  await phone.getByRole('tab', { name: 'More' }).click();
  assert.equal(await phone.getByRole('tab', { name: 'More' }).getAttribute('aria-selected'), 'true');
  await phone.getByText('Academics').or(phone.getByText('Academic')).first().waitFor();
  await page.keyboard.press('Escape');
  await phone.getByRole('radio', { name: 'All' }).waitFor();
  assert.equal(await phone.getByRole('radio', { name: 'All' }).getAttribute('aria-checked'), 'true');
});

check('leaves arranging Home with a back, and when another tab is opened', async (t) => {
  const { page, phone } = await host(t, 'lang=en&screen=home-edit');
  await phone.locator('body').press('Escape');
  await phone.locator('.time-machine').waitFor();
  await phone.getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('menuitem', { name: 'Edit Home' }).click();
  await phone.getByRole('button', { name: 'Remove Assignments' }).click();
  await phone.getByRole('tab', { name: 'More' }).click();
  await phone.getByRole('tab', { name: 'Home' }).click();
  await phone.locator('.time-machine').waitFor();
  assert.equal(await phone.locator('.assignments').count(), 0);
  assert.ok(page);
});

check('asks before it deletes a course, and takes it from Home too', async (t) => {
  const { page, phone, at } = await host(t, 'lang=en&screen=classtable');
  const course = phone.getByRole('button', { name: /Operating Systems, TR-311/ });
  const { x, y } = await course.evaluate((node) => node.getBoundingClientRect());
  const hold = async () => {
    await page.mouse.move(...at(x + 20, y + 20));
    await page.mouse.down();
    await pause(550);
    await page.mouse.up();
    await phone.getByRole('menuitem', { name: 'Delete' }).click();
  };
  // It is on Home before, so that it has something to be gone from.
  const card = phone.locator('.card', { hasText: 'Operating Systems' });
  await phone.getByRole('tab', { name: 'Home' }).click();
  await card.waitFor();
  await phone.getByRole('tab', { name: 'Class table' }).click();
  await course.waitFor();
  await hold();
  await phone.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await pause(300);
  await course.waitFor();
  await hold();
  await phone.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await pause(300);
  assert.equal(await phone.getByRole('button', { name: /Operating Systems/ }).count(), 0);
  await phone.getByRole('tab', { name: 'Home' }).click();
  await phone.getByRole('button', { name: /Data Structures/ }).first().waitFor();
  assert.equal(await card.count(), 0);
});

/** Has the class table on another term, or that of somebody else. */
const pickTerm = async (phone, from, to) => {
  await phone.getByRole('button', { name: from, exact: true }).click();
  await phone.getByRole('menuitem', { name: to, exact: true }).click();
};
const showTable = async (phone, nth) => {
  await phone.locator('.table-owner').click();
  await phone.locator('[role=menu] [role=radio]').nth(nth).click();
};
const blockOf = (phone, name) => phone.locator(`.block[aria-label*="${name}"]`);
const deleteCourse = async (phone, name) => {
  await blockOf(phone, name).first().click({ button: 'right' });
  await phone.getByRole('menuitem', { name: 'Delete' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await phone.getByRole('dialog').waitFor({ state: 'detached' });
};

check('deletes a course once, however often its question is answered', async (t) => {
  const { page, phone, at } = await host(t, 'lang=en&screen=classtable-delete');
  const wrong = errorsOf(page);
  const { x, y } = await phone.getByRole('dialog').getByRole('button', { name: 'Delete' }).evaluate((node) => node.getBoundingClientRect());
  await page.mouse.click(...at(x + 40, y + 20), { clickCount: 1 });
  await page.mouse.click(...at(x + 40, y + 20), { clickCount: 1 });
  await page.keyboard.press('Enter');
  // As a screen reader's press, which asks nothing of where it goes.
  await phone.evaluate(() => document.querySelector('.dialog .risky')?.click());
  await phone.getByRole('dialog').waitFor({ state: 'detached' });
  assert.deepEqual(wrong, []);
});

check('resets the term that shows, and leaves what was done to another', async (t) => {
  const { phone } = await host(t, 'lang=en&screen=classtable');
  const course = blockOf(phone, 'Operating');
  const reset = async () => {
    await phone.getByRole('button', { name: 'More actions' }).click();
    await phone.getByRole('menuitem', { name: 'Reset class table' }).click();
    await phone.getByRole('dialog').getByRole('button', { name: 'Reset' }).click();
    await phone.getByRole('dialog').waitFor({ state: 'detached' });
  };
  await course.first().waitFor();
  await deleteCourse(phone, 'Operating');
  await pickTerm(phone, '115-1', '114-2');
  await reset();
  await pickTerm(phone, '114-2', '115-1');
  await phone.locator('.timetable').waitFor();
  assert.equal(await course.count(), 0);
  await reset();
  await course.first().waitFor();
});

check("keeps the student's own term while they look at somebody else's", async (t) => {
  const { phone } = await host(t, 'lang=en&screen=classtable');
  await pickTerm(phone, '115-1', '114-2');
  await showTable(phone, 1);
  await pickTerm(phone, '115-1', '115-1');
  await showTable(phone, 0);
  await phone.getByRole('button', { name: '114-2', exact: true }).waitFor({ timeout: 2000 });
});

check('opens a course of another week without the changes of this one', async (t) => {
  const { page, phone, at } = await host(t, 'lang=en');
  const card = phone.locator('.time-machine .card', { hasText: 'Data Structures' });
  const isThen = async () => (await card.count()) === 1 && /12\/23/.test(await phone.locator('.time-picked').innerText());
  for (let i = 0; i < 40 && !(await isThen()); i += 1) {
    await page.mouse.move(...at(300, 322));
    await page.mouse.down();
    await page.mouse.move(...at(120, 322), { steps: 4 });
    await page.mouse.up();
  }
  assert.ok(await isThen());
  await card.click();
  const room = phone.locator('.sheet .club-card').first();
  assert.match(await room.innerText(), /TR-215/);
  assert.equal(await room.locator('.changed').count(), 0);
  assert.deepEqual(await phone.locator('.course-changes > div').evaluateAll((all) => all.map((row) => row.textContent)), ['12/16 (W)TR-313 · Assessment · Midterm exam']);
});

check('keeps the clubs on a table whose last course is deleted', async (t) => {
  const { phone } = await host(t, 'lang=en&screen=classtable');
  const clubs = await phone.locator('.club-block').count();
  assert.ok(clubs > 0);
  for (const name of new Set(await phone.locator('.block:not(.club-block)').evaluateAll((all) => all.map((node) => node.getAttribute('aria-label').split(/: |,/)[1])))) await deleteCourse(phone, name);
  assert.equal(await phone.locator('.block:not(.club-block)').count(), 0);
  assert.equal(await phone.locator('.club-block').count(), clubs);
  await phone.getByRole('button', { name: 'More actions' }).click();
  assert.ok(await phone.getByRole('menuitem', { name: 'Export screenshot' }).isEnabled());
});

check('opens a course at half height, takes it up before it scrolls, and goes back the same way', async (t) => {
  const { page, phone, at } = await host(t, 'lang=en&screen=course-changed');
  const top = () => phone.locator('.sheet').evaluate((node) => Math.round(node.getBoundingClientRect().top));
  const scrolled = () => phone.locator('.sheet-room').evaluate((node) => node.scrollTop);
  const pull = async (from, to) => {
    await page.mouse.move(...at(206, from));
    await page.mouse.down();
    await page.mouse.move(...at(206, to), { steps: 8 });
    await pause(120);
    await page.mouse.move(...at(206, to + 0.5));
    await page.mouse.up();
    await pause(450);
  };
  const half = await top();
  assert.ok(half > 400 && half < 500);
  await pull(700, 600);
  assert.deepEqual([await top(), await scrolled()], [0, 0]);
  await pull(700, 500);
  assert.equal(await top(), 0);
  assert.ok(await scrolled() > 150);
  await page.keyboard.press('Escape');
  await pause(450);
  assert.equal(await top(), half);
  await page.keyboard.press('Escape');
  await pause(450);
  assert.equal(await phone.locator('.sheet').count(), 0);
});

check('says on Home that a second back leaves', async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en');
  await ready();
  await phone.getByRole('button', { name: 'More actions' }).press('Escape');
  await phone.locator('.toast').waitFor({ timeout: 1500 });
  const hears = () => page.evaluate(() => heard.filter(({ event }) => event === 'escape').length);
  assert.equal(await hears(), 0);
  await page.waitForTimeout(2100);
  assert.equal(await phone.locator('.toast').count(), 0);
  // One that comes late is a first one again, and the host hears of the second alone.
  await page.keyboard.press('Escape');
  await phone.locator('.toast').waitFor({ timeout: 1500 });
  assert.equal(await hears(), 0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => heard.some(({ event }) => event === 'escape'), undefined, { timeout: 1500 });
});

/** Where the pages stand, off from where a page rests. */
const placesOf = (phone) => phone.evaluate(() => [...document.querySelectorAll('.nav-page')].map((node) => ({ left: Math.round(node.getBoundingClientRect().left), isInert: node.inert })));

check('puts a page back in its place when a tab is tapped while another slides off it', async (t) => {
  const { phone, ready } = await host(t, 'lang=en&screen=home-settings');
  await ready();
  // At once, for a slide is over in 300 ms.
  await phone.evaluate(async () => {
    document.querySelector('.top-bar button').click();
    await new Promise((done) => setTimeout(done, 120));
    document.querySelector('[role=tab]').click();
  });
  await pause(500);
  assert.deepEqual(await placesOf(phone), [{ left: 0, isInert: false }]);
});

check('puts the page under a swipe back in its place where nothing may move', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=home-settings');
  await ready();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.move(...at(6, 500));
  await page.mouse.down();
  await page.mouse.move(...at(200, 500), { steps: 6 });
  await page.mouse.up();
  await pause(200);
  assert.deepEqual(await placesOf(phone), [{ left: 0, isInert: false }]);
});

check('takes one page off when Escape comes during a swipe back', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=more');
  await ready();
  await topOf(phone).getByRole('button', { name: 'Settings' }).click();
  await pause(450);
  await topOf(phone).getByRole('button', { name: 'Class table', exact: true }).click();
  await pause(500);
  assert.equal(await phone.locator('.nav-page').count(), 4);
  await page.mouse.move(...at(6, 500));
  await page.mouse.down();
  await page.mouse.move(...at(200, 500), { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.move(...at(260, 500), { steps: 3 });
  await page.mouse.up();
  await pause(500);
  const places = await placesOf(phone);
  assert.equal(places.length, 3);
  assert.deepEqual(places.at(-1), { left: 0, isInert: false });
});

check('closes a sheet for good when Escape comes while a finger holds it', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=home-club');
  await ready();
  await page.mouse.move(...at(206, 600));
  await page.mouse.down();
  // Not so far that letting go would close it.
  await page.mouse.move(...at(206, 622), { steps: 4 });
  await pause(80);
  // Both before the next frame: a frame later the sheet has gone too far to be called back.
  await phone.evaluate(async () => {
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await new Promise((done) => setTimeout(done));
    document.querySelector('.sheet').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, isPrimary: true }));
  });
  await page.mouse.up();
  await pause(600);
  assert.equal(await phone.locator('.sheet').count(), 0);
});

check('lets go of a section that is dragged when Home is no longer arranged', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=home-edit');
  const errors = errorsOf(page);
  await ready();
  const order = () => phone.evaluate(() => [...document.querySelectorAll('.home > div > section')].map((node) => node.className));
  await page.mouse.move(...at(206, 367));
  await page.mouse.down();
  await page.mouse.move(...at(206, 340), { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.move(...at(206, 140), { steps: 6 });
  await page.mouse.up();
  await pause(200);
  assert.deepEqual(errors, []);
  assert.deepEqual(await order(), ['time-machine', 'assignments']);
});

check('lets go of a shortcut that is dragged when Home is no longer arranged', async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en&screen=home-edit-shortcut');
  const errors = errorsOf(page);
  await ready();
  await phone.getByRole('button', { name: 'Add section' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Scores' }).click();
  await pause(400);
  const names = () => phone.evaluate(() => [...document.querySelectorAll('.shortcut')].map((node) => node.textContent));
  const before = await names();
  assert.equal(before.length, 2);
  await phone.locator('.page.home').evaluate((node) => (node.scrollTop = node.scrollHeight));
  const card = await phone.locator('.shortcut-place').first().boundingBox();
  await page.mouse.move(card.x + 60, card.y + 50);
  await page.mouse.down();
  await pause(500);
  await page.mouse.move(card.x + 80, card.y + 50, { steps: 3 });
  await page.keyboard.press('Escape');
  await page.mouse.move(card.x + 260, card.y + 50, { steps: 6 });
  await page.mouse.up();
  await pause(200);
  assert.deepEqual(errors, []);
  assert.deepEqual(await names(), before);
});

/** Adds a section of the student's own to the Home that shows. */
async function addSection(phone, name) {
  await phone.locator('.nav-page:not([inert])').getByRole('button', { name: 'Add section' }).click();
  await phone.getByRole('textbox').fill(name);
  await phone.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await pause(300);
}

check('takes a name for a section that begins with a soft hyphen', async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en&screen=home-edit');
  const errors = errorsOf(page);
  await ready();
  await addSection(phone, '\u00adSoft');
  assert.deepEqual(errors, []);
  assert.equal(await phone.locator('.editable').count(), 3);
});

check('tells a section added on one Home from one added on another', async (t) => {
  const { phone, ready } = await host(t, 'lang=en&screen=home-edit');
  await ready();
  await addSection(phone, 'First');
  // A second Home, opened under More, shows the same sections.
  await phone.getByRole('tab', { name: 'More' }).click();
  await phone.getByRole('button', { name: 'Home', exact: true }).click();
  const shown = phone.locator('.nav-page:not([inert])');
  await shown.getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('menuitem', { name: 'Edit Home' }).click();
  await addSection(phone, 'Second');
  await shown.getByRole('button', { name: 'Remove Second' }).click();
  assert.equal(await shown.locator('.editable').count(), 3);
});

check('lets a finger drag a shortcut that it holds down the page', async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en&screen=home-edit-shortcut');
  await ready();
  for (const name of ['Empty classroom', 'Scores']) {
    await phone.getByRole('button', { name: 'Add section' }).click();
    await phone.getByRole('dialog').getByRole('button', { name }).click();
    await pause(400);
  }
  await phone.locator('.page.home').evaluate((node) => (node.scrollTop = node.scrollHeight - node.clientHeight - 60));
  const names = () => phone.evaluate(() => [...document.querySelectorAll('.shortcut')].map((node) => node.textContent));
  assert.deepEqual(await names(), ['Announcements', 'Empty classroom', 'Scores']);
  const card = await phone.locator('.shortcut-place').first().boundingBox();
  // Fingers of the browser's own, which it may take for a scroll.
  const chrome = await page.context().newCDPSession(page);
  const touch = (type, y) => chrome.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: card.x + 60, y }] });
  await touch('touchStart', card.y + 50);
  await pause(500);
  for (let far = 10; far <= 110; far += 10) await touch('touchMove', card.y + 50 + far);
  await touch('touchEnd');
  await pause(200);
  assert.deepEqual(await names(), ['Empty classroom', 'Scores', 'Announcements']);
});

check('ends a swipe back whose button was let go outside the phone', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=home-settings');
  await ready();
  await page.mouse.move(...at(6, 500));
  await page.mouse.down();
  await page.mouse.move(...at(14, 500));
  await page.evaluate(() => document.querySelector('iframe').style.pointerEvents = 'none');
  await page.mouse.up();
  await page.evaluate(() => document.querySelector('iframe').style.pointerEvents = '');
  await page.mouse.move(...at(200, 500), { steps: 5 });
  await pause(500);
  assert.deepEqual((await placesOf(phone)).at(-1), { left: 0, isInert: false });
});

check('lets a menu that was opened again go at its own pace', async (t) => {
  const { phone, ready } = await host(t, 'lang=en');
  await ready();
  const lasted = await phone.evaluate(async () => {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const escape = () => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    const more = document.querySelector('[aria-label="More actions"]');
    more.click();
    await wait(400);
    escape();
    await wait(30);
    more.click();
    await wait(30);
    escape();
    const began = performance.now();
    while (document.querySelector('[role=menu]')) await wait(5);
    return performance.now() - began;
  });
  assert.ok(lasted > 150, `gone after ${lasted} ms`);
});

check('stops the clocks of a Home that another tab covers', async (t) => {
  const { phone, ready } = await host(t, 'lang=en', { prepare: countTimers });
  await ready();
  await pause(1500);
  const running = () => phone.evaluate(() => window.running.size);
  const seen = await running();
  await phone.getByRole('tab', { name: 'More' }).click();
  await pause(1500);
  // The status bar's goes on.
  assert.equal(await running(), 1);
  await phone.getByRole('tab', { name: 'Home' }).click();
  await pause(500);
  assert.equal(await running(), seen);
});

check('leads every tab somewhere, and signs out of the library and in again', async (t) => {
  const { phone, ready } = await host(t, 'lang=en');
  await ready();
  for (const [tab, title] of [['Class table', 'Class table'], ['Mail', 'School Mail'], ['Library', 'Library'], ['More', 'More'], ['Home', 'Good']]) {
    await phone.getByRole('tab', { name: tab }).click();
    assert.ok((await phone.locator('.nav-page:not([inert]) .page-title').innerText()).startsWith(title), `${tab} shows ${title}`);
  }
  await phone.getByRole('tab', { name: 'Library' }).click();
  await phone.getByRole('img', { name: 'Library pass QR code' }).waitFor();
  await phone.getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('menuitem', { name: 'Sign out of library' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
  await phone.getByText('Sign in to library').waitFor();
  const signIn = phone.getByRole('button', { name: 'Sign in' });
  assert.ok(await signIn.isDisabled());
  await phone.getByLabel('Library password').first().fill('any');
  await signIn.click();
  await phone.getByRole('img', { name: 'Library pass QR code' }).waitFor();
});

check('swipes a mail read and away, and shows the unread alone', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=mail');
  await ready();
  const cards = () => phone.locator('.mail-card').evaluateAll((all) => all.map((card) => card.className.includes('unread')));
  const drag = async (row, from, to) => {
    const { y, height } = await phone.locator('.mail-card').nth(row).evaluate((node) => node.getBoundingClientRect().toJSON());
    await page.mouse.move(...at(from, y + height / 2));
    await page.mouse.down();
    await page.mouse.move(...at(to, y + height / 2), { steps: 8 });
    await page.mouse.up();
    await pause(400);
  };
  assert.deepEqual(await cards(), [false, true, true, false, false, true]);
  await drag(1, 80, 300);
  assert.deepEqual(await cards(), [false, false, true, false, false, true]);
  await drag(1, 300, 80);
  assert.deepEqual(await cards(), [false, true, false, false, true]);
  await phone.getByRole('switch', { name: 'Show unread only' }).click();
  assert.deepEqual(await cards(), [true, true]);
  await phone.getByRole('radio', { name: 'Trash' }).click();
  await phone.getByRole('switch', { name: 'Show unread only' }).click();
  assert.equal((await cards()).length, 1);
  // What lies in the trash asks first.
  await drag(0, 300, 80);
  await phone.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await pause(300);
  assert.equal((await cards()).length, 0);
});

check('does nothing more to a mail whose list has been left', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=mail');
  await ready();
  const isUnread = () => phone.locator('.mail-card').nth(1).evaluate((card) => card.className.includes('unread'));
  const swipe = async (to) => {
    const { y, height } = await phone.locator('.mail-card').nth(1).evaluate((node) => node.getBoundingClientRect().toJSON());
    await page.mouse.move(...at(80, y + height / 2));
    await page.mouse.down();
    await page.mouse.move(...at(to, y + height / 2), { steps: 8 });
    await page.mouse.up();
  };
  const x = () => phone.locator('.mail-card').nth(1).evaluate((node) => Math.round(node.getBoundingClientRect().left));
  const rests = await x();
  await phone.evaluate(() => {
    addEventListener('pointerup', () => setTimeout(() => document.querySelectorAll('[role=tab]')[4].click(), 40), { once: true });
  });
  await swipe(300);
  await phone.locator('.mail-card').first().waitFor({ state: 'detached' });
  await pause(400);
  await phone.getByRole('tab', { name: 'Mail' }).click();
  assert.equal(await isUnread(), true);
  await swipe(300);
  await pause(400);
  assert.deepEqual([await isUnread(), await x()], [false, rests]);
});

/** Has the demo's formatted mail hold something else in place of its picture. */
const withMail = (html) => (page) => page.route(/demo\/demo\.json/, async (route) => {
  const answer = await route.fetch();
  const words = await answer.text();
  const escaped = JSON.stringify(html).slice(1, -1);
  const found = words.replaceAll('<img alt=\\"NTUST\\">', () => escaped);
  assert.notEqual(found, words);
  await route.fulfill({ response: answer, body: found });
});

check('runs nothing that a mail brings, and asks for its pictures only when told to', async (t) => {
  const ran = "parent.postMessage('ran', '*'); window.ran = true";
  const evil = [
    '<img alt="NTUST" src="https://pictures.test/one.png">', `<img alt="" src="nowhere" onerror="${ran}">`, `<svg onload="${ran}"><image href="https://pictures.test/svg.png"/></svg>`, `<script>${ran}</script>`,
    `<iframe srcdoc="<script>${ran.replaceAll("'", '&quot;')}</script>"></iframe>`, '<iframe src="https://pictures.test/frame"></iframe>', `<details open ontoggle="${ran}">x</details>`,
    `<b style="background: url(https://pictures.test/two.png); animation: x">y</b>`, '<style>@import "https://pictures.test/three.css"; .page { background: url(https://pictures.test/four.png) }</style>',
    '<link rel="stylesheet" href="https://pictures.test/five.css">', '<video poster="https://pictures.test/six.png" src="https://pictures.test/seven.mp4"></video>', '<img alt="" srcset="https://pictures.test/eight.png 1x">',
    '<table background="https://pictures.test/nine.png"><tr><td>z</td></tr></table>', `<a class="evil" href="javascript:${ran}" onclick="${ran}">link</a>`, '<form action="https://pictures.test/ten"><input autofocus onfocus="window.ran = true"></form>',
    '<object data="https://pictures.test/eleven"></object>', '<math><mtext><img src="nowhere" onerror="window.ran = true"></mtext></math>',
  ].join('');
  const asked = [];
  const { page, phone, ready } = await host(t, 'lang=en&screen=mail-html', {
    before: async (page) => {
      await page.route(/pictures\.test/, (route) => {
        asked.push(route.request().url());
        return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' });
      });
      await withMail(evil)(page);
    },
  });
  await ready();
  await phone.locator('.message-html a.evil, .message-html :text("link")').first().click();
  await pause(500);
  assert.deepEqual(asked, []);
  assert.equal(await phone.evaluate(() => window.ran), undefined);
  assert.equal(await phone.locator('.message-html :is(script, iframe, svg, form, input, link, video, object, math, [onerror], [onclick], [href])').count(), 0);
  await phone.getByRole('button', { name: 'Load images' }).click();
  await pause(500);
  assert.deepEqual(asked, ['https://pictures.test/one.png']);
  assert.equal(await phone.evaluate(() => window.ran), undefined);
  assert.equal(await phone.getByRole('button', { name: 'Load images' }).count(), 0);
  assert.ok(page);
});

/** The recipients in a field, a bubble each. */
const bubblesOf = (phone, nth) => phone.locator('.recipients').nth(nth).locator('.bubble-words').evaluateAll((all) => all.map((bubble) => bubble.textContent));

check('keeps Cc a Cc in a draft, and no Bcc, as the app does', async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en&screen=mail-compose');
  await ready();
  await phone.getByRole('button', { name: 'Add Cc/Bcc' }).click();
  for (const name of ['To', 'Cc', 'Bcc']) await phone.getByRole('textbox', { name, exact: true }).fill(`${name.toLowerCase()}@example.com`);
  await phone.getByRole('textbox', { name: 'Subject' }).fill('Three');
  const save = async () => {
    await page.keyboard.press('Escape');
    await phone.getByRole('dialog').getByRole('button', { name: 'Save draft' }).click();
  };
  await save();
  await phone.getByRole('radio', { name: 'Drafts' }).click();
  await phone.locator('.mail-card', { hasText: 'Three' }).click();
  await phone.locator('.recipients').first().waitFor();
  assert.deepEqual([await bubblesOf(phone, 0), await bubblesOf(phone, 1), await bubblesOf(phone, 2)], [['to@example.com'], ['cc@example.com'], []]);
  // As it was found it goes without a question; and one that could not be sent is not saved.
  await page.keyboard.press('Escape');
  await phone.locator('.recipients').first().waitFor({ state: 'detached' });
  await phone.locator('.mail-card', { hasText: 'Three' }).click();
  await phone.getByRole('textbox', { name: 'Bcc', exact: true }).fill('nobody');
  await save();
  await phone.getByRole('dialog').getByText('nobody').waitFor({ timeout: 2000 });
  assert.equal(await phone.locator('.recipients').count(), 3);
});

check('asks for an address that is still being typed, and has two that read the same', async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en&screen=mail-compose');
  await ready();
  const to = phone.getByRole('textbox', { name: 'To', exact: true });
  await to.pressSequentially('someone@example.com');
  await page.keyboard.press('Escape');
  await phone.getByRole('dialog').getByRole('button', { name: 'Keep editing' }).click({ timeout: 2000 });
  await phone.getByRole('dialog').waitFor({ state: 'detached' });
  await phone.getByRole('button', { name: 'Remove someone@example.com' }).click();
  await to.fill('a@b.com, a@b.com, c@d.com,');
  assert.deepEqual(await bubblesOf(phone, 0), ['a@b.com', 'a@b.com', 'c@d.com']);
  await phone.getByRole('button', { name: 'Remove a@b.com' }).first().click();
  assert.deepEqual(await bubblesOf(phone, 0), ['a@b.com', 'c@d.com']);
  // One taken back into the text keeps its place.
  await phone.locator('.bubble-words').first().click();
  assert.equal(await to.inputValue(), 'a@b.com');
  await page.keyboard.press('Enter');
  assert.deepEqual(await bubblesOf(phone, 0), ['a@b.com', 'c@d.com']);
});

check('asks before a tab takes away a mail that is being written', async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en&screen=mail-compose');
  await ready();
  await phone.getByRole('textbox', { name: 'To', exact: true }).fill('someone@example.com');
  await phone.getByRole('textbox', { name: 'Subject' }).fill('Hello');
  await phone.getByRole('tab', { name: 'Library' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Keep editing' }).click({ timeout: 2000 });
  await phone.getByRole('dialog').waitFor({ state: 'detached' });
  await phone.getByRole('button', { name: 'Send' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
  await phone.getByRole('dialog').waitFor({ state: 'detached' });
  // On its way it is not left at all.
  await phone.getByRole('tab', { name: 'Library' }).click();
  await phone.getByRole('button', { name: 'Undo' }).click();
  await phone.getByRole('tab', { name: 'Library' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Save draft' }).click();
  await phone.getByRole('img', { name: 'Library pass QR code' }).waitFor({ timeout: 2000 });
  await phone.getByRole('tab', { name: 'Mail' }).click();
  await phone.getByRole('radio', { name: 'Drafts' }).click();
  assert.equal(await phone.locator('.mail-card', { hasText: 'Hello' }).count(), 1);
  assert.ok(page);
});

check('says where a link in a mail leads', async (t) => {
  const { phone, ready } = await host(t, 'lang=en&screen=mail-phishing');
  await ready();
  await phone.locator('.message-html [data-url]').click();
  const words = await phone.getByRole('dialog').innerText();
  assert.match(words, /ntust-mail-verify\.com/);
  assert.match(words, /mail\.ntust\.edu\.tw/);
});

check('keeps a mail back that may still be undone, and asks before it drops one', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=mail-compose');
  await ready();
  const asked = [];
  // The rest of the simulator's own code may still be on its way (lib/later).
  page.on('request', (request) => {
    const isOwnCode = request.method() === 'GET' && request.url().startsWith(SERVER) && ['script', 'stylesheet'].includes(request.resourceType());
    if (!isOwnCode) asked.push(request.url());
  });
  const send = phone.getByRole('button', { name: 'Send' });
  const got = async () => {
    await phone.getByRole('dialog').getByRole('button').first().click();
    await pause(300);
  };
  await send.click();
  await got();
  await phone.getByRole('textbox', { name: 'To' }).fill('someone@example.com');
  await phone.getByRole('textbox', { name: 'Subject' }).fill('Hello');
  await send.click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
  await phone.getByRole('button', { name: 'Undo' }).click();
  await phone.locator('.snackbar').waitFor();
  await phone.getByRole('dialog', { name: 'Send this mail?' }).waitFor({ state: 'detached' });
  // A swipe back does not take it along unasked.
  await page.mouse.move(...at(6, 700));
  await page.mouse.down();
  await page.mouse.move(...at(200, 700), { steps: 6 });
  await page.mouse.up();
  await phone.getByRole('dialog').getByRole('button', { name: 'Keep editing' }).click();
  await pause(300);
  await send.click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
  await page.waitForTimeout(5600);
  await phone.getByRole('radio', { name: 'Sent' }).click();
  assert.equal(await phone.locator('.mail-card', { hasText: 'Hello' }).count(), 1);
  assert.deepEqual(asked, []);
});

/** The page that shows, of those in the stack. */

check("leaves a course's sheet where it was under the pages that open from it", async (t) => {
  const { page, phone, ready, at } = await host(t, 'lang=en&screen=course-end');
  const wrong = errorsOf(page);
  await ready();
  const sheet = phone.locator('.sheet');
  const scrolled = () => phone.locator('.sheet-room').evaluate((node) => node.scrollTop);
  const before = await scrolled();
  assert.ok(before > 0);
  const row = sheet.getByRole('button', { name: 'Announcements' });
  assert.equal(await row.locator('.course-unread').count(), 1);
  // Pressed twice, it opens one page.
  await row.dblclick();
  await topOf(phone).getByText('Midterm scope and room').waitFor();
  await pause(400);
  assert.equal(await phone.locator('.nav-page').count(), 3);
  assert.equal(await sheet.isVisible(), false);
  // An Escape takes off the page, and leaves the sheet; what was opened is read, here and on the sheet.
  for (const title of ['Midterm scope and room', 'Homework 3: balanced binary trees']) {
    const card = topOf(phone).locator('.discussion', { hasText: title });
    assert.equal(await card.locator('.unread-dot').count(), 1);
    await card.click();
    await topOf(phone).locator('.article').waitFor();
    await page.keyboard.press('Escape');
    await topOf(phone).locator('.discussion').first().waitFor();
    await pause(400);
    assert.equal(await card.locator('.unread-dot').count(), 0);
  }
  // A swipe back held halfway shows the sheet up to where the page begins.
  await page.mouse.move(...at(5, 500));
  await page.mouse.down();
  await page.mouse.move(...at(210, 500), { steps: 8 });
  await pause(100);
  const edge = await topOf(phone).evaluate((node) => node.getBoundingClientRect().left);
  assert.ok(edge > 40);
  const layer = await phone.locator('.sheet-behind').evaluate((node) => ({ left: node.getBoundingClientRect().left, cut: Number(getComputedStyle(node).clipPath.match(/([\d.]+)%/)[1]) / 100 }));
  assert.ok(Math.abs(layer.left + 412 * (1 - layer.cut) - edge) < 2);
  await page.mouse.up();
  await sheet.waitFor();
  await pause(500);
  assert.deepEqual([await scrolled(), await row.locator('.course-unread').count(), await phone.locator('.sheet-behind').getAttribute('style')], [before, 0, '']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'detached' });
  assert.deepEqual(wrong, []);
});

check('fetches a file, stops when asked to, and deletes it, whichever page it is on', async (t) => {
  const { phone, ready, page } = await host(t, 'lang=en&screen=moodle-announcement');
  await ready();
  const wrong = errorsOf(page);
  const row = topOf(phone).getByRole('button', { name: 'hw3.pdf' });
  await row.click();
  await row.getByRole('progressbar').waitFor();
  await row.click();
  await pause(700);
  assert.equal(await row.locator('.moodle-end').count(), 1);
  assert.equal(await row.getByRole('progressbar').count(), 0);
  // It comes in also after its page has gone.
  await row.click();
  await page.keyboard.press('Escape');
  await pause(900);
  await topOf(phone).locator('.discussion', { hasText: 'Homework 3' }).click();
  assert.equal(await row.locator('.moodle-end').count(), 0);
  await row.click({ button: 'right' });
  await phone.getByRole('menuitem', { name: 'Share or save' }).waitFor();
  await phone.getByRole('menuitem').nth(2).click();
  await row.locator('.moodle-end').waitFor();
  await pause(300);
  await row.click({ button: 'right' });
  await phone.getByRole('menuitem', { name: 'Share or save' }).click();
  await row.locator('.moodle-end').waitFor({ state: 'detached' });
  // One of the same name on another page is another file.
  await phone.getByRole('tab', { name: 'Home' }).click();
  await topOf(phone).locator('.assignments .row').first().click();
  assert.equal(await row.locator('.moodle-end').count(), 1);
  assert.deepEqual(wrong, []);
});

const inJson = (words) => JSON.stringify(words).slice(1, -1);

check('sets blocks beside each other in a text apart', async (t) => {
  const errors = [];
  const { phone, ready } = await host(t, 'lang=en&screen=moodle-announcement', {
    before: async (page) => {
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      await page.route(/android\/demo\/demo\.json/, async (route) => {
        const answer = await route.fetch();
        await route.fulfill({ response: answer, body: (await answer.text()).replace('<p>Homework 3 is out', () => '<div><p>One</p></div><div><p>Two</p></div>Three<p>Homework 3 is out') });
      });
    },
  });
  await ready();
  assert.deepEqual((await topOf(phone).locator('.rich > .text').allInnerTexts()).slice(0, 3), ['One', 'Two', 'Three']);
  assert.deepEqual(errors, []);
});

check("runs and asks for nothing that a course's own words bring", async (t) => {
  const asked = [];
  const { phone, ready } = await host(t, 'lang=en&screen=moodle-announcement', {
    before: async (page) => {
      await page.route(/pictures\.test/, (route) => {
        asked.push(route.request().url());
        return route.abort();
      });
      await page.route(/android\/demo\/demo\.json/, async (route) => {
        const answer = await route.fetch();
        const words = await answer.text();
        // Vite serves the file as a string of JSON, so what goes into it is escaped twice.
        const evil = inJson(inJson('<img src="x" onerror="window.ran = 1"><img src="https://pictures.test/a.png"><script>window.ran = 1</script><b onclick="window.ran = 1" style="background: url(https://pictures.test/b.png)">Bold</b> <a href="javascript:window.ran = 1">bad link</a> '));
        const body = words.replace('Homework 3 is out', () => `${evil}Homework 3 is out`);
        assert.notEqual(body, words);
        await route.fulfill({ response: answer, body });
      });
    },
  });
  await ready();
  // What came is markup that would run, were it let in.
  const came = await phone.evaluate(async () => JSON.stringify((await import('/android/demo/demo.json?import')).default.moodle.courses[0].announcements[1].message.en));
  assert.match(JSON.parse(came), /<b onclick="window\.ran = 1" style="background: url\(https:/);
  const isLive = await phone.evaluate((html) => {
    const room = document.createElement('div');
    document.body.append(room);
    room.innerHTML = html;
    room.querySelector('b').click();
    const ran = window.ran;
    room.remove();
    delete window.ran;
    return ran;
  }, JSON.parse(came));
  assert.equal(isLive, 1);
  await pause(300);
  await phone.evaluate(() => delete window.ran);
  asked.length = 0;
  await topOf(phone).locator('.rich b').click();
  await topOf(phone).getByText('bad link').click();
  await pause(300);
  assert.equal(await phone.evaluate(() => window.ran), undefined);
  assert.deepEqual(asked, []);
  assert.equal(await topOf(phone).locator('.rich :is(img, script, [onclick], [href], [data-url], [role=link])').count(), 0);
});

check('searches the people and the files of a course', async (t) => {
  const { phone, ready } = await host(t, 'lang=en&screen=moodle-members');
  await ready();
  const field = topOf(phone).getByRole('textbox', { name: 'Search' });
  const people = topOf(phone).locator('.member');
  assert.equal(await people.count(), 20);
  assert.match(await people.nth(3).innerText(), /Me/);
  await topOf(phone).getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('switch', { name: 'Pin myself' }).click();
  assert.doesNotMatch(await people.nth(3).innerText(), /Me/);
  await field.fill('  LIN ');
  assert.ok(await people.count() < 5);
  await field.fill('zzz');
  await topOf(phone).getByText('No matches').waitFor();
  await topOf(phone).getByRole('button', { name: 'Clear text' }).click();
  assert.equal(await people.count(), 20);
});

check("opens a grade's feedback in its place, and holds what was unread in a thread that is open", async (t) => {
  const { phone, ready, tell } = await host(t, 'lang=en&screen=moodle-grades');
  await ready();
  const grade = topOf(phone).getByRole('button', { name: 'Homework 1: arrays and lists' });
  await grade.click();
  await topOf(phone).getByText('Well done.').waitFor();
  await grade.click();
  assert.equal(await topOf(phone).locator('.grade-feedback').count(), 0);
  await tell({ screen: 'moodle-thread' });
  await ready();
  assert.equal(await topOf(phone).locator('.unread-dot').count(), 3);
  await topOf(phone).getByRole('button', { name: 'Back' }).click();
  await topOf(phone).locator('.discussion').first().waitFor();
  await pause(400);
  assert.equal(await topOf(phone).locator('.unread-dot').count(), 0);
});

check('writes to a member from the mailbox, once that is signed in', async (t) => {
  const { phone, ready } = await host(t, 'lang=en&screen=moodle-member');
  await ready();
  const address = topOf(phone).getByRole('button', { name: 'wang.hm@mail.ntust.example' });
  await address.click();
  await pause(400);
  assert.equal(await phone.locator('.compose').count(), 0);
  await phone.getByRole('tab', { name: 'Mail' }).click();
  await topOf(phone).getByRole('button', { name: 'Sign in' }).click();
  await phone.getByRole('tab', { name: 'Class table' }).click();
  await topOf(phone).locator('.block', { hasText: 'Data' }).first().click();
  await phone.locator('.sheet').getByRole('button', { name: 'Members' }).click();
  await topOf(phone).getByRole('button', { name: 'Wang Hsiao-Ming' }).click();
  await address.click();
  await topOf(phone).locator('.compose').waitFor();
  assert.deepEqual(await bubblesOf(phone, 0), ['wang.hm@mail.ntust.example']);
});

check("opens an assignment from Home's row, but not by a swipe or a hold of it", async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en');
  await ready();
  const row = phone.locator('.assignments .row').first();
  const { x, y } = await row.evaluate((node) => node.getBoundingClientRect().toJSON());
  await drag({ page, at }, [x + 250, y + 20], [x + 210, y + 20]);
  await pause(300);
  await row.click({ button: 'right' });
  await phone.getByRole('menu').waitFor();
  await page.keyboard.press('Escape');
  await pause(300);
  assert.equal(await phone.locator('.nav-page').count(), 1);
  await row.click();
  await topOf(phone).getByText('14 hr').waitFor();
  assert.match(await topOf(phone).innerText(), /Data Structures[^]*Homework 3: Balanced Binary\s+Trees/);
});

check("names an assignment's course as the student does on the class table, for as long as it is there", async (t) => {
  const { phone, ready } = await host(t, 'lang=en&screen=classtable');
  await ready();
  await blockOf(phone, 'Data Structures').first().click({ button: 'right' });
  await phone.getByRole('menuitem', { name: 'Rename' }).click();
  await phone.getByRole('dialog').getByRole('textbox').first().fill('Zebra');
  await phone.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await phone.getByRole('tab', { name: 'Home' }).click();
  const row = phone.locator('.assignments .row').first();
  assert.match(await row.innerText(), /Zebra/);
  await row.click();
  await topOf(phone).getByText('Zebra', { exact: true }).waitFor({ timeout: 2000 });
  await phone.getByRole('tab', { name: 'Class table' }).click();
  await deleteCourse(phone, 'Zebra');
  await phone.getByRole('tab', { name: 'Home' }).click();
  assert.match(await row.innerText(), /Data Structures/);
});

check('turns the months by arrow and by finger, and Today back', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=calendar');
  await ready();
  const wrong = errorsOf(page);
  const title = () => topOf(phone).locator('.month-bar .text').innerText();
  const day = () => topOf(phone).locator('.section-title').innerText();
  const next = topOf(phone).getByRole('button', { name: 'Next month' });
  assert.deepEqual([await title(), await day()], ['2026/12', 'Dec 15 (Today)']);
  // Two quick taps are two months.
  await next.dblclick();
  await pause(500);
  assert.equal(await title(), '2027/2');
  assert.equal(await topOf(phone).locator('.month-grid:not([inert]) .day').count(), 28);
  await topOf(phone).getByRole('button', { name: /February 3, 2027/ }).click();
  await topOf(phone).getByText('No events on this day').waitFor();
  await topOf(phone).getByRole('button', { name: 'Today' }).click();
  await pause(500);
  assert.deepEqual([await title(), await day()], ['2026/12', 'Dec 15 (Today)']);
  await drag({ page, at }, [300, 230], [80, 230]);
  await pause(500);
  assert.equal(await title(), '2027/1');
  // A finger that goes back leaves it, and picks no day.
  await page.mouse.move(...at(200, 230));
  await page.mouse.down();
  await page.mouse.move(...at(150, 230), { steps: 4 });
  await pause(150);
  await page.mouse.up();
  await pause(500);
  assert.deepEqual([await title(), await day()], ['2027/1', 'Dec 15 (Today)']);
  // However many moves a finger makes, the month goes as far as it does; and one that it stops on the way goes on from where it is.
  const left = () => topOf(phone).locator('.month-strip').evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).e);
  await page.mouse.move(...at(300, 230));
  await page.mouse.down();
  await page.mouse.move(...at(200, 230), { steps: 50 });
  assert.ok(Math.abs(await left() + 92) < 2, `${await left()}`);
  await pause(150);
  await page.mouse.up();
  await pause(500);
  assert.equal(await title(), '2027/1');
  const stopped = await phone.evaluate(async () => {
    const [next, strip, room] = [document.querySelector('.nav-page:not([inert]) [aria-label="Next month"]'), document.querySelector('.month-strip'), document.querySelector('.month-window')];
    const monthsIn = () => {
      const [year, month] = document.querySelector('.month-bar .text').textContent.split('/').map(Number);
      return year * 12 + month - new DOMMatrix(getComputedStyle(strip).transform).e / strip.offsetWidth;
    };
    const touch = (type, clientX) => room.dispatchEvent(new PointerEvent(type, { pointerId: 1, isPrimary: true, bubbles: true, buttons: 1, clientX, clientY: 230 }));
    const frames = async (count) => { for (let i = 0; i < count; i += 1) await new Promise(requestAnimationFrame); };
    next.click();
    next.click();
    next.click();
    await frames(3);
    touch('pointerdown', 200);
    const before = monthsIn();
    touch('pointermove', 209);
    await frames(2);
    const after = monthsIn();
    touch('pointercancel', 209);
    return after - before;
  });
  assert.ok(Math.abs(stopped) < 0.5, `it jumps by ${stopped} months`);
  await pause(600);
  // Left while it turns, it turns nothing any more.
  await phone.evaluate(() => {
    document.querySelector('.nav-page:not([inert]) [aria-label="Next month"]').click();
    document.querySelectorAll('[role=tab]')[0].click();
  });
  await pause(500);
  assert.deepEqual(wrong, []);
});

check('opens a deadline of the calendar only while its course is on the class table', async (t) => {
  const { phone, ready } = await host(t, 'lang=en&screen=classtable');
  await ready();
  await deleteCourse(phone, 'Data Structures');
  await phone.getByRole('tab', { name: 'More' }).click();
  await topOf(phone).getByRole('button', { name: 'Calendar' }).click();
  await topOf(phone).getByText('Homework 3').waitFor();
  assert.equal(await topOf(phone).locator('button.event').count(), 0);
  await topOf(phone).getByRole('button', { name: /December 20/ }).click();
  await topOf(phone).locator('button.event').click();
  await topOf(phone).getByText('Group 3').waitFor();
  // With no course left on it every deadline opens, as in the app (openableAssignmentIds).
  await phone.getByRole('tab', { name: 'Class table' }).click();
  for (const name of ['Operating Systems', 'Linear Algebra', 'Art and Life', 'Give me']) await deleteCourse(phone, name);
  assert.equal(await phone.locator('.block:not(.club-block)').count(), 0);
  await phone.getByRole('tab', { name: 'More' }).click();
  await topOf(phone).getByRole('button', { name: 'Calendar' }).click();
  await topOf(phone).getByText('Homework 3').click();
  await topOf(phone).getByText('Implement an').first().waitFor();
});

check('reads the bulletins by a swipe, all at once and by opening one', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=bulletins');
  await ready();
  const unread = () => topOf(phone).locator('.bulletin-dot').count();
  const only = topOf(phone).getByRole('switch', { name: 'Unread only' });
  assert.equal(await unread(), 2);
  await drag({ page, at }, [80, 170], [330, 170]);
  await pause(400);
  assert.equal(await unread(), 1);
  await drag({ page, at }, [80, 170], [330, 170]);
  await pause(400);
  assert.equal(await unread(), 2);
  // To the left there is nothing.
  await drag({ page, at }, [330, 170], [80, 170]);
  await pause(400);
  assert.equal(await unread(), 2);
  await topOf(phone).locator('.bulletin-card').first().click();
  await topOf(phone).getByText('Unable to load content').waitFor();
  await page.keyboard.press('Escape');
  await pause(400);
  assert.equal(await unread(), 1);
  await only.click();
  assert.equal(await topOf(phone).locator('.bulletin-card').count(), 1);
  await only.click({ button: 'right' });
  await phone.getByRole('menuitem', { name: 'Mark all as read' }).click();
  await topOf(phone).getByText('No unread bulletins').waitFor();
  await pause(300);
  await only.click({ button: 'right' });
  assert.ok(await phone.getByRole('menuitem', { name: 'Mark all as read' }).isDisabled());
});

check('pulls down a search over the bulletins, which stays while there is something in it', async (t) => {
  const { page, phone, at, ready } = await host(t, 'lang=en&screen=bulletins');
  await ready();
  const field = topOf(phone).getByRole('textbox', { name: 'Search bulletins' });
  assert.equal(await field.count(), 0);
  await drag({ page, at }, [200, 400], [200, 480]);
  await field.fill('徵才');
  assert.equal(await topOf(phone).locator('.bulletin-card').count(), 1);
  await drag({ page, at }, [200, 500], [200, 400]);
  assert.equal(await field.count(), 1);
  await field.fill('zzz');
  await topOf(phone).getByText('No bulletins match').waitFor();
  await field.fill('');
  await field.blur();
  await drag({ page, at }, [200, 600], [200, 500]);
  assert.equal(await field.count(), 0);
});

check("says that the push settings were not taken, until they are opened anew", async (t) => {
  const { page, phone, ready } = await host(t, 'lang=en&screen=bulletin-settings');
  await ready();
  const push = topOf(phone).getByRole('switch', { name: 'Push notifications' });
  // On, as the app has it from the start. The server refuses the demo account the change, and it stays.
  assert.equal(await push.getAttribute('aria-checked'), 'true');
  await push.click();
  const words = topOf(phone).getByLabel("The server didn't accept the change");
  await words.waitFor();
  assert.equal(await push.getAttribute('aria-checked'), 'true');
  await page.keyboard.press('Escape');
  await pause(400);
  await topOf(phone).getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('menuitem', { name: 'Settings' }).click();
  await push.waitFor();
  assert.equal(await words.count(), 0);
});

check('sets a text of several lines as Android does, its links in it', async (t) => {
  const { page, phone, tell, ready } = await host(t, 'lang=zh&screen=moodle-announcement-list');
  const errors = errorsOf(page);
  const linesIn = (selector) => topOf(phone).locator(`${selector} .paragraph-line`).allInnerTexts();
  // Android breaks no line between a hyphen and a number.
  assert.deepEqual((await linesIn('.rich > .paragraph:first-child')).map((line) => line.split(' ').at(-1)), ['期中考將於期中考週上課時間舉行，地點', 'TR-313。']);
  await topOf(phone).getByRole('link', { name: '課程頁面' }).waitFor();
  await tell({ screen: 'mail-message', lang: 'en' });
  await ready();
  const words = await linesIn('.message-text');
  assert.equal(words[0], 'Hello,');
  assert.equal(words[1].trim(), '');
  // The lines have the letters of the mail, and a tap on a link in one asks first.
  assert.match(words.join(''), /Opening hours change over the National Day.*https:\/\/www\.lib\.ntust\.edu\.tw\. For questions/);
  await topOf(phone).getByRole('link', { name: 'https://www.lib.ntust.edu.tw' }).click();
  await phone.getByRole('dialog').waitFor();
  assert.deepEqual(errors, []);
});

check("draws the words of a mail's fields as every other text until somebody writes in them", async (t) => {
  const { page, phone } = await host(t, 'lang=en&screen=mail-draft');
  const field = topOf(phone).locator('.field.area');
  const looks = () => field.evaluate((element) => [getComputedStyle(element.querySelector('textarea')).color === 'rgba(0, 0, 0, 0)', getComputedStyle(element.querySelector('.field-words')).visibility]);
  assert.deepEqual(await looks(), [true, 'visible']);
  await field.locator('textarea').click();
  assert.deepEqual(await looks(), [false, 'hidden']);
  await page.keyboard.press('ControlOrMeta+ArrowDown');
  await page.keyboard.type('\n\nMore');
  await topOf(phone).getByLabel('Subject').focus();
  assert.deepEqual(await looks(), [true, 'visible']);
  const lines = await field.locator('.paragraph-line').allInnerTexts();
  assert.deepEqual([lines.at(-1), lines.at(-2).trim()], ['More', '']);
});
