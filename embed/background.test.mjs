// What the phone and its element fetch by themselves, and when.
import assert from 'node:assert/strict';
import { check, host, ready, simulator, visit } from '../fidelity/chrome.mjs';

check('fetches every page by itself, and then opens each at once', async (t) => {
  const page = await visit(t, '/ios/?lang=en', { fetchesAll: true });
  // The last of all, behind three pages of the settings.
  await page.waitForEvent('requestfinished', { predicate: (request) => request.url().includes('/LicensePages') });
  await page.waitForTimeout(300);
  // Routes answer a page that is offline too.
  await page.context().setOffline(true);
  await page.route('**/*', (route) => route.abort());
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
  await page.getByText('GPA').first().waitFor();
});

check('has every page and picture before its host or visitor asks for one', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en', { fetchesAll: true });
  let last = Date.now();
  const underWay = new Set();
  const pictures = [];
  page.on('request', (request) => {
    underWay.add(request);
    if (request.url().includes('/posters/')) pictures.push(request.url().split('/').at(-1));
  });
  for (const end of ['requestfinished', 'requestfailed']) page.on(end, (request) => {
    underWay.delete(request);
    last = Date.now();
  });
  const frame = await simulator(page);
  await ready(page);
  while (underWay.size || Date.now() - last < 1000) await page.waitForTimeout(100);
  for (const screen of ['scores', 'mail', 'class-table']) assert.ok(pictures.includes(`${screen}.webp`), screen);
  // Without a cache what an image shows is asked for again, and routes turn the browser's off.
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
  await frame.getByRole('heading', { name: 'School Mail' }).waitFor();
  await frame.getByRole('tab', { name: 'Library' }).click();
  await frame.getByRole('heading', { name: 'Library' }).waitFor();
  assert.deepEqual(asked.filter((url) => !/\.(png|webp)|^data:/.test(url)), []);
});

check('fetches nothing more while its host shows something else', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en', { fetchesAll: true });
  let asked = 0;
  // So slow a network that much is left to fetch once it is ready.
  await page.route(/\/(ios|assets)\//, async (route) => {
    asked += 1;
    if (await page.evaluate(() => window.told.length)) await new Promise((done) => setTimeout(done, 250));
    await route.fallback().catch(() => {});
  });
  await ready(page);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  // What was on its way still comes.
  await page.waitForTimeout(2000);
  const before = asked;
  await page.waitForTimeout(1200);
  assert.equal(asked, before);
  await page.evaluate(() => scrollTo(0, 0));
  // It goes on once it is seen.
  while (asked === before) await page.waitForTimeout(100);
});

check('fetches no pictures of another theme before its host shows it again', async (t) => {
  const page = await host(t, '?lang=en', { fetchesAll: true });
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
  const page = await visit(t, '/embed/test.html?lang=en', { fetchesAll: true, prepare: () => {
    window.isHidden = true;
    Object.defineProperty(Document.prototype, 'hidden', { get: () => window.isHidden });
  } });
  const pictures = [];
  page.on('request', (request) => request.url().includes('/posters/') && pictures.push(request.url()));
  await ready(page);
  await page.waitForTimeout(500);
  assert.ok(pictures.length <= 1, pictures.join());
  await page.evaluate(() => {
    window.isHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  for (let tries = 0; pictures.length < 6 && tries < 50; tries += 1) await page.waitForTimeout(100);
  assert.ok(pictures.length > 5, 'it fetches them once its page shows');
});
