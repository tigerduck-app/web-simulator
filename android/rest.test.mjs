// What a visitor can do on the pages behind More, in the settings and to the class tables they share. Needs `npm run dev` and Chrome; without the
// server it is left out.
import assert from 'node:assert/strict';
import { check, drag, errorsOf, host, pause, topOf } from './phone.mjs';

const start = async (t, screen, more = '') => {
  const all = await host(t, `lang=en&screen=${screen}${more}`);
  const wrong = errorsOf(all.page);
  await all.ready();
  return { ...all, wrong };
};
const openMore = async (phone, name) => {
  await phone.getByRole('tab', { name: 'More' }).click();
  await topOf(phone).getByRole('button', { name, exact: true }).click();
};
/** Goes back as the phone's key does, and waits until the page has gone. */
const back = async (page) => {
  await page.keyboard.press('Escape');
  await pause(450);
};
const isOn = (row) => row.getAttribute('aria-checked').then((value) => value === 'true');

check('sends an evaluation once it is whole, and all at once, for as long as the page is there', async (t) => {
  const { page, phone, wrong } = await start(t, 'evaluation');
  const outside = [];
  page.on('request', (request) => new URL(request.url()).hostname !== 'localhost' && outside.push(request.url()));
  const top = topOf(phone);
  const left = () => top.locator('.evaluated:enabled').count();
  const first = await left();
  assert.ok(first > 1);
  await top.locator('.evaluated:enabled').first().click();
  const send = top.getByRole('button', { name: 'Send', exact: true });
  assert.ok(await send.isDisabled());
  const choice = top.getByRole('button', { name: 'Not selected' }).first();
  await choice.click();
  await phone.getByRole('menuitem').nth(2).click();
  assert.ok(await send.isDisabled());
  const picked = await top.locator('.question button').first().innerText();
  // What was picked is asked about before it is replaced.
  await top.getByRole('button', { name: 'Fill in best answers' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await pause(300);
  assert.equal(await top.locator('.question button').first().innerText(), picked);
  await top.getByRole('button', { name: 'Fill in best answers' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Replace' }).click();
  await pause(300);
  assert.ok(await send.isEnabled());
  await send.click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
  await pause(400);
  assert.equal(await left(), first - 1);
  // The next form begins empty.
  await top.locator('.evaluated:enabled').first().click();
  assert.ok(await send.isDisabled());
  await back(page);
  assert.equal(await left(), first - 1);
  await top.getByRole('button', { name: 'Fill all' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Send' }).dblclick();
  await pause(1500);
  assert.equal(await left(), 0);
  assert.equal(await top.getByRole('button', { name: 'Fill all' }).count(), 0);
  assert.deepEqual([wrong, outside], [[], []]);
});

check('goes no further once the evaluations are left while they are sent', async (t) => {
  const { phone, wrong } = await start(t, 'evaluation-all');
  await phone.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
  await pause(300);
  await phone.getByRole('tab', { name: 'Home' }).click();
  await pause(1300);
  await openMore(phone, 'Course Evaluations');
  assert.ok(await topOf(phone).locator('.evaluated:enabled').count() > 1);
  assert.deepEqual(wrong, []);
});

check('tells the GPA of a term picked, by both measures, and folds the terms', async (t) => {
  const { page, phone, at } = await start(t, 'scores');
  const top = topOf(phone);
  const told = () => top.locator('.trend-told .rolling').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')));
  const latest = await told();
  assert.equal(latest[0], 'Latest GPA');
  await top.locator('.trend-term').first().click();
  const early = await told();
  assert.notDeepEqual(early, latest);
  // A finger that goes along the chart takes it with it.
  const { x, y, width } = await top.locator('.trend-chart').evaluate((node) => node.getBoundingClientRect().toJSON());
  await drag({ page, at }, [x + 40, y + 60], [x + width - 2, y + 60]);
  assert.equal((await told())[1], latest[1]);
  await top.getByRole('radio', { name: 'Cumulative' }).click();
  assert.match((await told())[0], /Cumulative/);
  await pause(500);
  // No letter that has rolled away stays.
  assert.equal(await top.locator('.rolling-old').count(), 0);
  const [open, shut] = [top.locator('.term-head').first(), top.locator('.term-head').nth(1)];
  assert.deepEqual([await open.getAttribute('aria-expanded'), await shut.getAttribute('aria-expanded')], ['true', 'false']);
  await shut.click();
  await open.click();
  assert.deepEqual([await open.getAttribute('aria-expanded'), await shut.getAttribute('aria-expanded')], ['false', 'true']);
  await pause(400);
  await top.locator('.term').nth(1).locator('.scored').first().click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await pause(300);
  assert.equal(await phone.getByRole('dialog').count(), 0);
});

check('looks for a room at another time and in another building, and in a room for its own', async (t) => {
  const { page, phone, wrong } = await start(t, 'classrooms');
  const top = topOf(phone);
  const time = () => top.locator('.classrooms-time').innerText();
  const first = await time();
  await top.locator('.period-chip').nth(4).click();
  assert.ok(await isOn(top.locator('.period-chip').nth(4)));
  assert.notEqual(await time(), first);
  await top.locator('.period-chip[aria-label*="09:10"]').click();
  assert.equal(await time(), first);
  const chip = top.locator('.building-chip').first();
  await chip.click();
  assert.ok(await isOn(chip));
  await top.locator('.date-chip').click();
  await phone.getByRole('radio', { name: /Tomorrow/ }).click();
  await pause(200);
  assert.match(await top.locator('.date-chip').innerText(), /Tomorrow/);
  // The building that was picked is there again when the page is.
  await phone.getByRole('tab', { name: 'Home' }).click();
  await openMore(phone, 'Empty classroom');
  assert.ok(await isOn(top.locator('.building-chip').first()));
  await page.keyboard.press('Escape');
  assert.deepEqual(wrong, []);
});

check('finds a service by its words and its category, and opens each in the browser, which loads nothing', async (t) => {
  const { page, phone, wrong } = await start(t, 'information');
  const outside = [];
  page.on('request', (request) => new URL(request.url()).hostname !== 'localhost' && outside.push(request.url()));
  const top = topOf(phone);
  const count = () => top.locator('.service').count();
  const all = await count();
  await top.getByRole('radio', { name: 'Curriculum' }).or(top.getByRole('button', { name: 'Curriculum' })).first().click();
  const some = await count();
  assert.ok(some < all && some > 0);
  await top.getByRole('textbox').fill('zzz');
  assert.equal(await count(), 0);
  await top.getByRole('textbox').fill('moodle');
  assert.equal(await count(), 1);
  await top.locator('.service').click();
  const browser = phone.locator('.browser');
  await browser.getByText("This page can't be loaded").waitFor();
  await browser.getByRole('button', { name: 'Retry' }).dblclick();
  await browser.getByText("This page can't be loaded").waitFor();
  await browser.getByRole('button', { name: 'More options' }).click();
  await pause(400);
  const zoom = phone.locator('.browser-row.zoom .text-button');
  await phone.getByRole('button', { name: 'Zoom in' }).click();
  await phone.getByRole('button', { name: 'Zoom in' }).click();
  assert.equal(await zoom.innerText(), '120%');
  assert.equal(await phone.locator('.peeks').count(), 1);
  await pause(1200);
  assert.equal(await phone.locator('.peeks').count(), 0);
  const desktop = phone.getByRole('switch', { name: 'Desktop site' });
  await desktop.click();
  assert.ok(await isOn(desktop));
  await phone.getByRole('radio', { name: 'Dark' }).click();
  assert.ok(await isOn(phone.getByRole('radio', { name: 'Dark' })));
  await phone.getByRole('button', { name: 'Downloaded files' }).click();
  await phone.getByText('Nothing downloaded yet.').waitFor();
  // Back goes to the menu, then takes it away, and then the browser.
  await back(page);
  assert.equal(await zoom.innerText(), '120%');
  await back(page);
  assert.equal(await zoom.count(), 0);
  assert.equal(await browser.count(), 1);
  await back(page);
  assert.equal(await browser.count(), 0);
  assert.equal(await count(), 1);
  assert.deepEqual([wrong, outside], [[], []]);
});

check("has a browser that is closed while it tries say nothing more", async (t) => {
  const { page, phone, wrong } = await start(t, 'information');
  await topOf(phone).locator('.service').first().click();
  await pause(320);
  await phone.getByRole('button', { name: 'Close browser' }).dblclick();
  await pause(1000);
  assert.equal(await phone.locator('.browser').count(), 0);
  assert.equal(await topOf(phone).locator('.information').or(topOf(phone).locator('.services')).count() > 0, true);
  await page.keyboard.press('Escape');
  assert.deepEqual(wrong, []);
});

check('keeps what is set, page by page, and looks and speaks as it says', async (t) => {
  const { page, phone, wrong } = await start(t, 'settings');
  const top = topOf(phone);
  await top.getByRole('button', { name: /^Color theme/ }).click();
  await phone.getByRole('radio', { name: 'Dark mode' }).click();
  assert.equal(await phone.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await top.getByRole('button', { name: /^Class table/ }).click();
  await pause(450);
  const rooms = top.getByRole('switch', { name: 'Show classrooms' });
  const periods = top.getByRole('switch', { name: 'Show all periods' });
  assert.deepEqual([await isOn(rooms), await isOn(periods)], [true, false]);
  await rooms.click();
  await periods.click();
  assert.deepEqual([await isOn(rooms), await isOn(periods)], [false, true]);
  await phone.getByRole('tab', { name: 'Class table' }).click();
  await pause(300);
  assert.equal(await top.locator('.block:not(.club-block) .block-hint').count(), 0);
  assert.equal(await top.locator('.period').count(), 14);
  assert.deepEqual(wrong, []);
  await page.keyboard.press('Escape');
});

check('speaks another language at once, on every page that is open', async (t) => {
  const { page, phone } = await start(t, 'settings-language');
  await topOf(phone).getByRole('radio', { name: /中文（繁體）/ }).click();
  await phone.getByRole('tab', { name: '首頁' }).waitFor();
  await back(page);
  await topOf(phone).getByRole('button', { name: /^外觀|^主題|課表/ }).first().waitFor();
});

check('finds a setting by its words, and lights it up where it is', async (t) => {
  const { page, phone } = await start(t, 'settings');
  const top = topOf(phone);
  await drag({ page, at: (x, y) => [100 + x, 50 + y] }, [206, 300], [206, 600]);
  await top.getByRole('textbox').fill('reassign');
  const found = top.getByRole('button', { name: /Reassign course colors/ });
  await found.click();
  await phone.locator('.flash').waitFor({ state: 'attached' });
  await pause(1300);
  assert.equal(await phone.locator('.flash').count(), 0);
  await back(page);
  // The search is still there, and lights nothing more.
  assert.equal(await top.getByRole('textbox').inputValue(), 'reassign');
  assert.equal(await phone.locator('.flash').count(), 0);
});

check('puts a feature on the bar by a tap and by a drag, and leaves More where it is', async (t) => {
  const { page, phone, at, wrong } = await start(t, 'settings-tabs');
  const bar = () => phone.locator('.tab-editor-bar .tab').evaluateAll((all) => all.map((one) => one.innerText.trim()));
  const first = await bar();
  assert.equal(first.length, 5);
  const mid = async (node) => {
    const { x, y, width, height } = await node.evaluate((one) => one.getBoundingClientRect().toJSON());
    return [x + width / 2, y + height / 2];
  };
  const tiles = topOf(phone).locator('.tile');
  const pool = tiles.first();
  const dragged = (await pool.innerText()).trim();
  await drag({ page, at }, await mid(pool), await mid(phone.locator('.tab-editor-bar .tab').nth(1)));
  await pause(500);
  const then = await bar();
  assert.equal(then.length, 5);
  assert.deepEqual(then, first.toSpliced(1, 1, dragged));
  // By a tap on one and on the other, and More can be given up for none.
  const tapped = (await tiles.nth(1).innerText()).trim();
  await tiles.nth(1).click();
  await phone.locator('.tab-editor-bar .tab').nth(4).click({ force: true });
  assert.deepEqual(await bar(), then);
  await phone.locator('.tab-editor-bar .tab').nth(2).click();
  const last = then.toSpliced(2, 1, tapped);
  assert.deepEqual(await bar(), last);
  await back(page);
  // The bar at the foot of every other page is that one.
  assert.deepEqual((await phone.getByRole('tab').allInnerTexts()).map((one) => one.trim()), last);
  assert.deepEqual(wrong, []);
});

check('moves a slider by a tap, a drag and the keys, by where the finger is and no further', async (t) => {
  const { page, phone, at } = await start(t, 'settings-course-size');
  const slider = topOf(phone).getByRole('slider').first();
  const now = () => slider.getAttribute('aria-valuenow').then(Number);
  const place = () => slider.evaluate((node) => node.getBoundingClientRect().toJSON());
  const { x, y, width } = await place();
  const middle = y + 24;
  await drag({ page, at }, [x + 12, middle], [x + width / 2, middle]);
  const half = await now();
  await page.mouse.click(...at(x + width / 2, middle));
  assert.equal(await now(), half);
  await slider.press('ArrowRight');
  assert.equal(await now(), half + 1);
  // The keys have it scrolled to where it shows whole.
  const row = (await place()).y + 24;
  await drag({ page, at }, [x + width / 2, row], [x + width + 60, row]);
  assert.equal(await now(), Number(await slider.getAttribute('aria-valuemax')));
  // What each of them set is kept.
  const reopened = async () => {
    await back(page);
    await topOf(phone).getByRole('button', { name: /^Course name size/ }).click();
    await pause(450);
    return now();
  };
  assert.equal(await reopened(), Number(await slider.getAttribute('aria-valuemax')));
  const { x: left, y: top } = await place();
  await page.mouse.click(...at(left + width / 2, top + 24));
  assert.equal(await reopened(), half);
  await slider.press('ArrowLeft');
  assert.equal(await reopened(), half - 1);
});

check('renames, moves and takes away a class table, which the switcher then shows', async (t) => {
  const { page, phone, at, wrong } = await start(t, 'class-table-list');
  const top = topOf(phone);
  const mid = (node) => node.evaluate((one) => {
    const { x, y, width, height } = one.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  });
  await top.getByRole('button', { name: 'Duckling' }).click();
  const field = phone.getByRole('dialog').getByRole('textbox');
  await field.fill('Goose');
  await phone.getByRole('dialog').getByRole('button', { name: 'Save' }).dblclick();
  await pause(300);
  assert.equal(await top.getByRole('button', { name: 'Goose' }).count(), 1);
  // Another name begins with that person's own, not with this one's.
  await top.getByRole('button', { name: 'B11308964' }).click();
  assert.equal(await field.inputValue(), '');
  await page.keyboard.press('Escape');
  await pause(300);
  // Dragged by its handle under the third heading, it stands apart, however fast that was.
  const [x, y] = await mid(top.locator('.person-handle').first());
  await page.mouse.move(...at(x, y));
  await page.mouse.down();
  await page.mouse.move(...at(x, y + 12));
  await page.mouse.move(...at(x, y + 260));
  await page.mouse.up();
  await pause(300);
  const order = await top.locator('.people > *').evaluateAll((all) => all.map((one) => one.innerText.trim()));
  assert.equal(order.at(-1), 'Goose');
  await phone.getByRole('tab', { name: 'Class table' }).click();
  await topOf(phone).getByRole('button', { name: /Switch/ }).click();
  assert.deepEqual((await phone.getByRole('menu').locator('.menu-item').allInnerTexts()).map((one) => one.trim()).slice(-2), ['Other', 'Goose']);
  await phone.getByRole('radio', { name: 'Goose' }).click();
  await topOf(phone).getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('menuitem', { name: 'Remove class table' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Remove' }).dblclick();
  await pause(300);
  assert.match(await topOf(phone).locator('.table-owner').innerText(), /B11308964/);
  assert.deepEqual(wrong, []);
});

check('goes on to the next class table by a second tap on the tab', async (t) => {
  const { phone } = await start(t, 'classtable');
  const tab = phone.getByRole('tab', { name: 'Class table' });
  const owner = () => topOf(phone).locator('.table-owner').innerText();
  await tab.click();
  await pause(500);
  assert.match(await owner(), /B11308964/);
  await tab.dblclick();
  assert.match(await owner(), /Duckling/);
  await tab.dblclick();
  assert.match(await owner(), /Hsiao-Hu/);
  await tab.dblclick();
  assert.match(await owner(), /B11308964/);
});

check('has a pen pal see what the switches say, and leaves their page once they are gone', async (t) => {
  const { page, phone, wrong } = await start(t, 'penpal-settings');
  const top = topOf(phone);
  const clubs = top.getByRole('switch', { name: 'Club subscriptions' });
  await clubs.click();
  assert.ok(!await isOn(clubs));
  assert.ok(await isOn(top.getByRole('switch', { name: 'Assignments' })));
  await top.getByRole('button', { name: 'Remove pen pal' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: 'Remove' }).dblclick();
  await pause(700);
  assert.equal(await phone.getByText('Remove pen pal').count(), 0);
  await phone.getByRole('tab', { name: 'Class table' }).click();
  assert.match(await topOf(phone).locator('.table-owner').innerText(), /B11308964/);
  await page.keyboard.press('Escape');
  assert.deepEqual(wrong, []);
});

check('shares by a code whose time runs only while it shows, and reads no link that is not one', async (t) => {
  const { page, phone, wrong } = await start(t, 'share');
  const [asked, told] = [[], []];
  page.on('request', (request) => asked.push(request.url()));
  page.on('dialog', (dialog) => {
    told.push(dialog.message());
    void dialog.dismiss();
  });
  const left = phone.locator('.code-left');
  await phone.waitForFunction(() => document.querySelector('.code-left')?.innerText.trim() !== '10:00');
  assert.match(await left.innerText(), /9:5\d/);
  await phone.getByRole('button', { name: 'Done' }).dblclick();
  await pause(500);
  assert.equal(await left.count(), 0);
  await phone.getByRole('tab', { name: 'Class table' }).click();
  await topOf(phone).getByRole('button', { name: /Switch/ }).click();
  await phone.getByRole('menu').getByText('Scan').click();
  const read = async (link, says) => {
    await phone.getByRole('button', { name: 'Enter link' }).click();
    const dialog = phone.getByRole('dialog', { name: 'Enter link' });
    assert.ok(await dialog.getByRole('button', { name: 'Import' }).isDisabled());
    await dialog.getByRole('textbox').fill(link);
    await dialog.getByRole('button', { name: 'Import' }).dblclick();
    await phone.getByText(says).waitFor();
    assert.equal(await phone.locator('img[src="x"]').count(), 0);
    await phone.getByRole('button', { name: 'Got it' }).click();
    await pause(300);
  };
  await read('<img src=x onerror=alert(1)>', 'The share code is damaged');
  await read('https://example.com/50%off', 'The share code is damaged');
  await read('https://share.tigerduck.app/penpal/0000', "The demo account can't add pen pals");
  await phone.getByRole('button', { name: 'Close', exact: true }).click();
  assert.equal(await phone.locator('.scanner').count(), 0);
  // What was typed was never a part of the page: it neither ran nor asked for its picture.
  assert.deepEqual([wrong, told, asked.filter((url) => new URL(url).hostname !== 'localhost' || url.endsWith('/x'))], [[], [], []]);
});

check('follows and leaves clubs, orders them, and paints them, which the class table shows', async (t) => {
  const { page, phone, at, wrong } = await start(t, 'clubs-subscribe');
  const names = () => phone.locator('.club-followed .text').allInnerTexts().then((all) => all.map((one) => one.replace(/\s+/g, ' ').trim()));
  const first = await names();
  assert.equal(first.length, 2);
  const mid = (node) => node.evaluate((one) => {
    const { x, y, width, height } = one.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  });
  const [x, y] = await mid(phone.locator('.club-handle').first());
  await page.mouse.move(...at(x, y));
  await page.mouse.down();
  await pause(650);
  await page.mouse.move(...at(x, y + 70), { steps: 8 });
  await page.mouse.up();
  await pause(300);
  assert.deepEqual(await names(), first.toReversed());
  const painted = await phone.locator('.club-square i').first().evaluate((node) => getComputedStyle(node).backgroundColor);
  await phone.locator('.club-square').first().click();
  const swatch = phone.locator('.swatch').nth(4);
  const color = await swatch.evaluate((node) => node.style.getPropertyValue('--color').toUpperCase());
  await swatch.click();
  await phone.getByRole('button', { name: 'Apply' }).dblclick();
  await pause(400);
  assert.notEqual(await phone.locator('.club-square i').first().evaluate((node) => getComputedStyle(node).backgroundColor), painted);
  // A swipe to the left ends it.
  const [a, b] = await mid(phone.locator('.club-followed .text').nth(1));
  await drag({ page, at }, [a + 60, b], [a - 130, b]);
  await pause(500);
  assert.deepEqual(await names(), first.toReversed().slice(0, 1));
  await phone.locator('.clubs-head').getByRole('button', { name: 'Close' }).click();
  await pause(400);
  const blocks = await topOf(phone).locator('.club-block').evaluateAll((all) => all.map((node) => node.style.getPropertyValue('--tint').toUpperCase()));
  assert.ok(blocks.length > 0);
  assert.deepEqual([...new Set(blocks)], [color]);
  assert.deepEqual(wrong, []);
});

check('ends a search for a course as one without a network, and only for what is still typed', async (t) => {
  const { phone } = await start(t, 'classtable');
  await topOf(phone).getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('menuitem', { name: 'Add course' }).click();
  const field = phone.locator('.sheet').getByRole('textbox');
  await field.fill('CS');
  await field.fill('');
  await pause(800);
  assert.equal(await phone.getByText(/Search failed/).count(), 0);
  await field.fill('CS');
  await phone.getByText(/Search failed/).waitFor();
  // Closed by a back while the cursor is still in it, it is as large the next time.
  const top = () => phone.locator('.sheet').evaluate((node) => Math.round(node.getBoundingClientRect().top));
  await pause(400);
  const first = await top();
  while (await phone.locator('.sheet').count()) {
    await field.press('Escape', { timeout: 1000 }).catch(() => {});
    await pause(450);
  }
  await topOf(phone).getByRole('button', { name: 'More actions' }).click();
  await phone.getByRole('menuitem', { name: 'Add course' }).click();
  await pause(600);
  assert.equal(await top(), first);
  assert.equal(await field.inputValue(), '');
});

check('paints a gradient, whose colors are ordered by hand, and keeps the last ones until it is applied', async (t) => {
  const { phone, wrong } = await start(t, 'settings-accent-editor');
  const accent = () => phone.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim().toLowerCase());
  const before = await accent();
  const code = phone.locator('.sheet').getByRole('textbox');
  await code.fill('#zz');
  await code.fill('#AF2D2D');
  await code.press('Enter');
  assert.equal(await accent(), before);
  await phone.getByRole('button', { name: 'Apply' }).dblclick();
  await pause(400);
  assert.notEqual(await accent(), before);
  assert.deepEqual(wrong, []);
});

check('signs out of one account and in again, and forgets what was typed', async (t) => {
  const { phone, wrong } = await start(t, 'settings-sign-in');
  const dialog = phone.getByRole('dialog');
  const secret = dialog.locator('input').nth(1);
  await dialog.getByRole('button', { name: 'Clear text' }).nth(1).click();
  assert.ok(await dialog.getByRole('button', { name: 'Sign in' }).isDisabled());
  await secret.fill('typed');
  await dialog.getByRole('button', { name: 'Show password' }).click();
  assert.equal(await secret.getAttribute('type'), 'text');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await pause(300);
  await topOf(phone).getByRole('button', { name: 'Sign in' }).click();
  assert.equal(await secret.getAttribute('type'), 'password');
  assert.notEqual(await secret.inputValue(), 'typed');
  await dialog.getByRole('button', { name: 'Sign in' }).dblclick();
  await pause(400);
  assert.equal(await phone.getByRole('dialog').count(), 0);
  assert.equal(await topOf(phone).getByRole('button', { name: 'Sign in' }).count(), 0);
  assert.deepEqual(wrong, []);
});

check("shows a mail as it came, in letters and beside its other views", async (t) => {
  const { phone, wrong } = await start(t, 'mail-message');
  const top = topOf(phone);
  const pick = async (name) => {
    await top.getByRole('button', { name: 'More actions' }).click();
    const view = phone.getByRole('radio', { name, exact: true });
    await view.click();
    await pause(300);
  };
  await pick('Source');
  assert.match(await top.locator('.message-source pre').innerText(), /^From: \S+@\S+\nSubject: /);
  await top.getByRole('button', { name: 'More actions' }).click();
  assert.ok(await isOn(phone.getByRole('radio', { name: 'Source' })));
  // The size of the text is another view's.
  assert.equal(await phone.locator('.menu-zoom').count(), 0);
  await phone.getByRole('radio', { name: 'Plain text' }).click();
  assert.equal(await top.locator('.message-source').count(), 0);
  assert.deepEqual(wrong, []);
});

check('has every switch of the settings say how it stands after a tap', async (t) => {
  const { phone, tell, ready, wrong } = await start(t, 'settings');
  for (const screen of ['settings-live', 'settings-reminders', 'settings-class-table', 'settings-other', 'settings-sync']) {
    await tell({ screen });
    await ready();
    const all = topOf(phone).locator('[role=switch]:enabled, [role=checkbox]:enabled');
    const count = await all.count();
    assert.ok(count > 0, screen);
    for (let i = 0; i < count; i++) {
      const one = all.nth(i);
      const was = await isOn(one);
      if (await one.getAttribute('data-closed') !== null) {
        // One that is closed stays as it is, and says why.
        await one.click();
        assert.equal(await isOn(one), was, screen);
        await phone.locator('.toast').waitFor();
        continue;
      }
      await one.click();
      // None of these asks first. The demo account's sync does not either, for the app asks only on the last device that shares.
      assert.equal(await phone.getByRole('dialog').count(), 0, screen);
      assert.equal(await isOn(one), !was, `${screen}: ${await one.getAttribute('aria-label') ?? await one.innerText()}`);
      await one.click();
      assert.equal(await isOn(one), was, screen);
    }
  }
  assert.deepEqual(wrong, []);
});

check('deletes what the app keeps, by kind and only once it was asked about, wherever it is told', async (t) => {
  const { page, phone, wrong } = await start(t, 'settings-storage');
  const top = topOf(phone);
  const total = () => top.locator('.size-row').first().innerText();
  const before = await total();
  const all = top.locator('.size-row .text-button:enabled');
  const count = await all.count();
  assert.ok(count > 0);
  for (let i = 0; i < count; i++) {
    await all.first().click();
    const dialog = phone.getByRole('dialog');
    if (await dialog.count()) {
      const left = await all.count();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await pause(300);
      assert.equal(await all.count(), left);
      await all.first().click();
      await dialog.locator('.wide-button').first().dblclick();
      await pause(300);
    }
    assert.ok(await all.count() < count - i);
    if (!await all.count()) break;
  }
  assert.notEqual(await total(), before);
  await page.keyboard.press('Escape');
  assert.deepEqual(wrong, []);
});

check('has the quiet hours of the mail take their days, and nothing be set while it tells of none', async (t) => {
  const { phone, wrong } = await start(t, 'mail-menu');
  const top = topOf(phone);
  await phone.getByRole('menuitem', { name: 'Settings' }).click();
  await pause(450);
  await top.getByRole('button', { name: /[Nn]otification/ }).first().click();
  await pause(450);
  const quiet = top.getByRole('switch', { name: 'Quiet hours' });
  await quiet.click();
  const day = top.locator('.quiet-days [role=checkbox]').first();
  assert.ok(await isOn(day));
  await day.click();
  assert.ok(!await isOn(day));
  await top.getByRole('switch').first().click();
  assert.ok(await quiet.isDisabled() && await day.isDisabled());
  assert.deepEqual(wrong, []);
});

check('has a browser that is light in a dark app until its menu says otherwise', async (t) => {
  const { page, phone, wrong } = await start(t, 'information', '&theme=dark');
  await topOf(phone).locator('.service').first().click();
  const browser = phone.locator('.browser');
  await browser.getByText("This page can't be loaded").waitFor();
  const ground = () => browser.evaluate((node) => getComputedStyle(node).backgroundColor);
  const status = () => phone.locator('.status').evaluate((node) => getComputedStyle(node).color);
  const [light, dark] = ['rgb(0, 0, 0)', 'rgb(255, 255, 255)'];
  const first = await ground();
  assert.equal(await status(), light);
  await browser.getByRole('button', { name: 'More options' }).click();
  await phone.getByRole('radio', { name: 'Auto' }).click();
  assert.notEqual(await ground(), first);
  await page.keyboard.press('Escape');
  await pause(450);
  assert.equal(await phone.locator('.sheet').count(), 0);
  assert.equal(await status(), dark);
  await browser.getByRole('button', { name: 'More options' }).click();
  await phone.getByRole('radio', { name: 'Light' }).click();
  await page.keyboard.press('Escape');
  await pause(450);
  assert.equal(await ground(), first);
  assert.equal(await status(), light);
  assert.deepEqual(wrong, []);

  // And the other way about: dark in a light app, until it is closed.
  const other = await start(t, 'information');
  await topOf(other.phone).locator('.service').first().click();
  await other.phone.locator('.browser').getByRole('button', { name: 'More options' }).click();
  await other.phone.getByRole('radio', { name: 'Dark' }).click();
  await other.page.keyboard.press('Escape');
  await pause(450);
  const bar = () => other.phone.locator('.status').evaluate((node) => getComputedStyle(node).color);
  assert.equal(await bar(), dark);
  await other.page.keyboard.press('Escape');
  await pause(450);
  assert.equal(await bar(), light);
});

check('keeps the strength of a shake that a tap or a key set', async (t) => {
  const { page, phone, at, wrong } = await start(t, 'settings-vibration');
  const [strength, length] = [0, 1].map((nth) => topOf(phone).getByRole('slider').nth(nth));
  const now = (slider) => slider.getAttribute('aria-valuenow').then(Number);
  const { x, y, width } = await strength.evaluate((node) => node.getBoundingClientRect().toJSON());
  const other = await now(length);
  await page.mouse.click(...at(x + width / 4, y + 24));
  await pause(100);
  assert.equal(await now(strength), 5);
  for (let i = 0; i < 3; i++) await strength.press('ArrowRight');
  await pause(100);
  assert.deepEqual([await now(strength), await now(length)], [8, other]);
  assert.deepEqual(wrong, []);
});

check('tells of the server that was asked, though another is typed meanwhile', async (t) => {
  const { page, phone, wrong } = await start(t, 'settings-other');
  await topOf(phone).getByRole('button', { name: /^API endpoint/i }).click();
  await pause(450);
  const field = topOf(phone).getByRole('textbox');
  await field.fill('https://api.example.com/v4');
  await topOf(phone).getByRole('button', { name: 'Save' }).click();
  // The app takes no letter while it asks.
  await field.fill('x', { timeout: 300 }).catch(() => {});
  await topOf(phone).getByText(/api\.example\.com/).waitFor({ timeout: 3000 });
  assert.ok(await field.isEnabled());
  assert.equal(await field.inputValue(), 'https://api.example.com/v4');
  await page.keyboard.press('Escape');
  assert.deepEqual(wrong, []);
});
