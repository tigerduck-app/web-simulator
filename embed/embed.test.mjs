// What a host and the phone in its page do together, between two pictures.
import assert from 'node:assert/strict';
import { bringAndroid, check, host, open, ORIGIN, ready, simulator, visit } from '../fidelity/chrome.mjs';

const told = (page) => page.evaluate(() => window.told);
/** The element starts a phone anew that says nothing for 20 seconds: what is to come without that comes before. */
const SOON = { timeout: 15_000 };
/** The host asks for something else. */
const ask = (page, attributes) => page.evaluate((attributes) => {
  for (const [name, value] of Object.entries(attributes)) document.querySelector('tigerduck-simulator').setAttribute(name, value);
}, attributes);
/** Opens a host's page whose time goes by only as the test says, until it has started the phone. */
async function byTheClock(page) {
  await page.clock.install();
  await page.goto('/embed/test.html');
  await page.waitForTimeout(200);
  await page.clock.runFor(3000);
}
/** The name of the tab that is open. */
const tabOf = (frame) => frame.evaluate(() => document.querySelector('.tabbar-tab[aria-selected="true"]').textContent);

check('shows the screen that its host asked for while it was starting', async (t) => {
  // As soon as it starts: a moment later it may be ready with the first screen.
  const page = await visit(t, '/embed/test.html?lang=en', { prepare: () => new MutationObserver((_, watch) => {
    const phone = document.querySelector('tigerduck-simulator[data-running]');
    if (!phone) return;
    watch.disconnect();
    phone.setAttribute('screen', 'mail-message');
  }).observe(document, { subtree: true, childList: true, attributes: true }) });
  const frame = await simulator(page);
  await ready(page);
  assert.equal(await frame.locator('.nav-page-top').count(), 1);
  assert.deepEqual(await told(page), ['ready']);
});

check('shows the last of two screens asked for in a row', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en');
  const wrong = [];
  page.on('console', (message) => message.type() === 'error' && !/404/.test(message.text()) && wrong.push(message.text()));
  const frame = await simulator(page);
  await ready(page);
  await page.evaluate(async () => {
    window.told.length = 0;
    const one = document.querySelector('tigerduck-simulator');
    one.setAttribute('screen', 'mail-reply');
    await new Promise((done) => setTimeout(done, 100));
    one.setAttribute('screen', 'library');
  });
  await ready(page, SOON);
  await page.waitForTimeout(2500);
  assert.equal(await frame.evaluate(() => document.querySelectorAll('.sheet').length), 0);
  assert.match(await tabOf(frame), /Library/);
  assert.deepEqual(await told(page), ['ready']);
  assert.deepEqual(wrong, []);
});

check('covers the start of another screen with its picture', async (t) => {
  const page = await host(t, '?lang=en');
  const frame = await simulator(page);
  // Its clock stands: a busy computer may take longer than the second a picture has to come in.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.evaluate(() => {
    const phone = document.querySelector('tigerduck-simulator');
    const { contentWindow } = phone.shadowRoot.querySelector('iframe');
    const { postMessage } = contentWindow;
    contentWindow.postMessage = function (message, ...more) {
      if (message.screen) window.asked = message.screen;
      return postMessage.call(this, message, ...more);
    };
    window.told = [];
    new MutationObserver(() => phone.hasAttribute('data-ready') && (window.shownEarly ||= !window.told.includes('ready'))).observe(phone, { attributeFilter: ['data-ready'] });
    phone.setAttribute('screen', 'library');
  });
  // It may still be coming in, and as clear as one that has gone.
  await page.waitForFunction(() => {
    const phone = document.querySelector('tigerduck-simulator');
    return !phone.hasAttribute('data-ready') && getComputedStyle(phone.shadowRoot.querySelector('iframe')).opacity === '0';
  });
  const seen = () => page.evaluate(() => {
    const { src, complete, naturalWidth } = document.querySelector('tigerduck-simulator').shadowRoot.querySelector('.poster');
    return { asked: window.asked, poster: complete && naturalWidth > 0 && src.split('/').slice(-2).join('/') };
  });
  // The simulator is told only once its picture hides it, which takes a seventh of a second.
  await page.clock.runFor(149);
  assert.deepEqual(await seen(), { asked: undefined, poster: 'en-light/library.webp' });
  await page.clock.runFor(1);
  assert.deepEqual(await seen(), { asked: 'library', poster: 'en-light/library.webp' });
  await page.clock.resume();
  await ready(page);
  assert.equal(await page.evaluate(() => window.shownEarly), false);
  assert.match(await tabOf(frame), /Library/);
});

check('shows a screen again that its host left and came back to at once', async (t) => {
  const page = await host(t, '?lang=en');
  await page.evaluate(async () => {
    const phone = document.querySelector('tigerduck-simulator');
    // It comes back while the phone fades, a quarter of a second in which that is told nothing yet.
    const fades = new Promise((done) => new MutationObserver(done).observe(phone, { attributeFilter: ['data-ready'] }));
    phone.setAttribute('screen', 'mail');
    await fades;
    phone.setAttribute('screen', 'home');
  });
  await page.waitForSelector('tigerduck-simulator[data-ready]');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('tigerduck-simulator[data-ready]').count(), 1);
  assert.deepEqual(await told(page), ['ready']);
});

check('rests while its host shows something else', async (t) => {
  const page = await host(t, '?lang=en&screen=library', { glass: true });
  const frame = await simulator(page);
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
  await ask(page, { lang: 'zh', screen: 'mail' });
  assert.equal(await changes(), 0);
  assert.deepEqual(await told(page), ['ready']);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => window.told.length === 2 && document.querySelector('tigerduck-simulator[data-ready]'));
  assert.match(await tabOf(frame), /信箱/);
});

check('changes the screen although its picture does not come', async (t) => {
  const page = await host(t, '?lang=en');
  await page.route('**/posters/*/library.webp', () => {});
  await ask(page, { screen: 'library' });
  // The app's empty page covers the way then, and not what the host has behind the phone.
  await page.waitForFunction(() => document.querySelector('tigerduck-simulator').shadowRoot.querySelector('.poster').src.startsWith('data:'));
  await page.waitForFunction(() => window.told.length === 2, undefined, SOON);
});

check('covers a screen without a picture with its empty page, in the page\'s theme', async (t) => {
  const page = await host(t, '?lang=en');
  await ask(page, { screen: 'mail-reply', theme: 'dark' });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('tigerduck-simulator').shadowRoot.querySelector('iframe')).opacity === '0');
  const shown = await page.evaluate(() => {
    const poster = document.querySelector('tigerduck-simulator').shadowRoot.querySelector('.poster');
    const ink = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    ink.drawImage(poster, 0, 0, 1, 1);
    return [...ink.getImageData(0, 0, 1, 1).data];
  });
  assert.deepEqual(shown, [0, 0, 0, 255]);
  await page.waitForFunction(() => window.told.length === 2, undefined, SOON);
});

check('covers a screen and a theme that are asked for at once', async (t) => {
  const page = await host(t, '?lang=en');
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
  const page = await host(t, '?lang=en&screen=library');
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

check('goes back to its screen in the same phone as often as its host asks', async (t) => {
  const page = await host(t, '?lang=en&screen=library');
  const frame = await simulator(page);
  await frame.evaluate(() => (window.same = true));
  for (let times = 0; times < 2; times++) {
    await page.waitForTimeout(400);
    await frame.getByRole('tab', { name: 'Home' }).tap();
    await frame.waitForFunction(() => /Home/.test(document.querySelector('.tabbar-tab[aria-selected="true"]').textContent));
    await page.evaluate(() => (window.told.length = 0));
    await page.evaluate(() => document.querySelector('tigerduck-simulator').again());
    await ready(page, SOON);
    assert.match(await tabOf(frame), /Library/);
    assert.equal(await frame.evaluate(() => window.same), true);
  }
});

check('tells of its first screen although its host changed its mind while it was out of sight', async (t) => {
  const page = await open(t);
  // It comes up only after its host went away.
  let goes;
  const gone = new Promise((done) => (goes = done));
  await page.route('**/assets/ios-*.js', (route) => gone.then(() => route.fallback()));
  // Its load waits for that of the simulator, which is ready a moment later.
  await page.goto('/embed/test.html?lang=en', { waitUntil: 'domcontentloaded' });
  await simulator(page);
  await page.evaluate(() => {
    window.said = 0;
    addEventListener('message', ({ data }) => (window.said += data.event === 'ready' ? 1 : 0));
    scrollTo(0, document.body.scrollHeight);
    document.querySelector('tigerduck-simulator').setAttribute('screen', 'library');
  });
  goes();
  await page.waitForFunction(() => window.said === 1);
  await page.waitForTimeout(500);
  assert.deepEqual(await told(page), []);
  await ask(page, { screen: 'home' });
  await ready(page, SOON);
  assert.equal(await page.evaluate(() => window.said), 1);
});

check('is told of another screen only once it is in the window', async (t) => {
  const page = await host(t, '?lang=en');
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
  const page = await open(t);
  let starts = 0;
  // It shows its first screen, and then only answers.
  await page.route('**/ios/?*', (route) => {
    starts += 1;
    return route.fulfill({ contentType: 'text/html', body: "<script>const say = (event) => parent.postMessage({ type: 'tigerduck-simulator', event }, '*'); addEventListener('message', () => say('pong')); say('ready');</script>" });
  });
  await byTheClock(page);
  await ready(page);
  await ask(page, { screen: 'library' });
  for (let i = 0; i < 6; i += 1) {
    await page.waitForTimeout(100);
    await page.clock.runFor(5000);
  }
  assert.equal(starts, 2);
});

check('shows the way inside its host, and takes a touch only at its end', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose&interval=800');
  const phone = () => page.evaluate(() => {
    const { shadowRoot, dataset } = document.querySelector('tigerduck-simulator');
    return { shown: 'ready' in dataset, touch: getComputedStyle(shadowRoot.querySelector('iframe')).pointerEvents, poster: shadowRoot.querySelector('.poster').src.split('/').at(-1), told: window.told.join() };
  });
  await page.waitForSelector('tigerduck-simulator[data-ready]');
  assert.deepEqual(await phone(), { shown: true, touch: 'none', poster: 'home.webp', told: '' });
  await page.waitForFunction(() => window.told.length);
  assert.deepEqual(await phone(), { shown: true, touch: 'auto', poster: 'home.webp', told: 'ready' });
});

/** The host asks for another screen, and says whether the app went on to it or started again. */
const goTo = async (page, screen, attributes = {}) => {
  const frame = await simulator(page);
  await frame.evaluate(() => (document.querySelector('#app .look').isOld = true));
  const before = (await told(page)).filter((name) => name === 'ready').length;
  await ask(page, { ...attributes, screen });
  await page.waitForFunction((before) => window.told.filter((name) => name === 'ready').length > before, before);
  return frame.evaluate(() => (document.querySelector('#app .look').isOld ? 'went on' : 'started again'));
};

check('goes on to what lies behind the screen that shows', async (t) => {
  const page = await host(t, '?lang=en');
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
  const page = await host(t, '?lang=en&screen=library');
  await page.waitForTimeout(400);
  await (await simulator(page)).getByRole('tab', { name: 'Home' }).tap();
  await page.waitForFunction(() => window.told.includes('touched'));
  assert.equal(await goTo(page, 'library-menu'), 'started again');
  assert.equal(await (await simulator(page)).locator('[role=menu]').count(), 1);
});

check('says ready although the list of screens does not come', async (t) => {
  const page = await open(t);
  let refused = 0;
  await page.route('**/library-*.js', (route) => ((refused += 1), route.abort()));
  await page.goto('/embed/test.html?lang=en');
  await ready(page);
  await page.evaluate(() => {
    window.told = [];
    document.querySelector('tigerduck-simulator').setAttribute('screen', 'library');
  });
  await ready(page, SOON);
  assert.ok(refused, 'one of its files is asked for');
});

check('takes what is written without a key for a touch', async (t) => {
  const page = await host(t, '?lang=en&screen=mail-compose');
  assert.ok(!(await told(page)).includes('touched'));
  await (await simulator(page)).getByRole('textbox', { name: 'To' }).focus();
  await page.keyboard.insertText('a');
  await page.waitForFunction(() => window.told.includes('touched'), undefined, SOON);
});

check('shows only the steps that are left on the way to a screen', async (t) => {
  const page = await host(t, '?lang=en&screen=library&interval=300');
  const waits = [];
  page.on('console', (message) => /still moving/.test(message.text()) && waits.push(message.text()));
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
  assert.equal(await goTo(page, 'library-sign-out'), 'went on');
  // The countdown on that page runs on, and nothing waits for it.
  assert.deepEqual(waits, []);
  assert.equal(await hid, false);
  assert.equal(await frame.evaluate(() => window.homes), 0);
  assert.equal(await frame.locator('.alert').count(), 1);
});

check('tells its host of Escape also on the way to a screen', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose&interval=1500');
  await page.waitForSelector('tigerduck-simulator[data-ready]');
  await page.evaluate(() => document.querySelector('tigerduck-simulator').shadowRoot.querySelector('iframe').focus());
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.told.length);
  assert.deepEqual(await told(page), ['escape']);
  await ready(page);
  assert.equal(await (await simulator(page)).locator('.sheet').count(), 1);
});

check('does not take the end of one language for that of the next', async (t) => {
  const page = await open(t);
  // Its first language is ready just as the host asks for the second.
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: "<script>const say = (event, lang) => parent.postMessage({ type: 'tigerduck-simulator', event, screen: 'library', lang }, '*'); let asked = 0; addEventListener('message', ({ data }) => { if (data.screen) say('ready', ++asked > 1 ? data.lang : 'en'); }); say('playing', 'en');</script>" }));
  await page.goto('/embed/test.html?lang=en&screen=library&interval=900');
  await page.waitForSelector('tigerduck-simulator[data-ready]');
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
  await page.waitForSelector('tigerduck-simulator[data-ready]');
  await page.evaluate(() => {
    const phone = document.querySelector('tigerduck-simulator');
    scrollBy(0, phone.getBoundingClientRect().bottom - 4);
    return new Promise((done) => setTimeout(done, 900)).then(() => {
      phone.removeAttribute('interval');
      phone.setAttribute('screen', 'library');
    });
  });
  await page.waitForFunction(() => window.told.length, undefined, SOON);
});

check('leaves the way to a screen for another one at once', async (t) => {
  const page = await visit(t, '/embed/test.html?lang=en&screen=mail-compose&interval=30000');
  await page.waitForSelector('tigerduck-simulator[data-ready]');
  await page.evaluate(() => {
    const phone = document.querySelector('tigerduck-simulator');
    phone.setAttribute('screen', 'library');
    phone.removeAttribute('interval');
  });
  await page.waitForFunction(() => window.told.length, undefined, SOON);
  assert.deepEqual(await told(page), ['ready']);
  assert.match(await tabOf(await simulator(page)), /Library/);
});

check('is ready where the browser draws no frames', async (t) => {
  const page = await visit(t, '/embed/test.html', { glass: true, prepare: () => {
    // The test's own clock would put its own there.
    if (location.pathname.startsWith('/ios/')) Object.defineProperty(window, 'requestAnimationFrame', { get: () => () => 0, set: () => {} });
  } });
  await ready(page, SOON);
});

check('gives up on a simulator only while its host shows', async (t) => {
  const page = await open(t);
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.addInitScript(() => Object.defineProperty(document, 'hidden', { get: () => window.away ?? true }));
  await byTheClock(page);
  await simulator(page);
  await page.clock.runFor(120_000);
  assert.deepEqual(await told(page), []);
  await page.evaluate(() => (window.away = false));
  await page.clock.runFor(120_000);
  assert.deepEqual(await told(page), ['failed']);
});

check('opens a screen whose page is long in coming', async (t) => {
  const page = await open(t);
  await page.route('**/MailScreen-*.js', (route) => new Promise((done) => setTimeout(done, 9000)).then(() => route.fallback()));
  await page.goto('/embed/test.html?lang=en&screen=mail-compose');
  await ready(page, { timeout: 20_000 });
  assert.equal(await (await simulator(page)).evaluate(() => document.querySelectorAll('.sheet').length), 1);
});

check('takes no tap while a screen without a picture opens', async (t) => {
  const page = await host(t, '?lang=en');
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
  const page = await open(t);
  // It misses the first change, as one does that is just loading itself again.
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: "<script>let asked = 0; const say = (screen) => parent.postMessage({ type: 'tigerduck-simulator', event: 'ready', screen, lang: 'zh' }, '*'); addEventListener('message', ({ data }) => { if (data.screen) say(++asked > 1 ? data.screen : 'home'); }); say('home');</script>" }));
  await page.goto('/embed/test.html');
  await ready(page);
  await page.evaluate(() => {
    window.said = [];
    addEventListener('message', ({ data }) => window.said.push(data.screen));
    document.querySelector('tigerduck-simulator').setAttribute('screen', 'library');
  });
  await page.waitForFunction(() => window.told.length === 2);
  assert.deepEqual(await page.evaluate(() => window.said), ['home', 'library']);
});

check('stays stopped, also one that was still starting', async (t) => {
  const page = await open(t);
  await page.route('**/ios/?*', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await byTheClock(page);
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
  const { version } = await page.evaluate(() => fetch('/ios/version.json').then((answer) => answer.json()));
  assert.match(version, /^\d+\.\d+\.\d+$/);
  await ready(page);
  assert.equal(await page.evaluate(() => document.querySelector('tigerduck-simulator').version), version);
});

check('gives each platform the phone and the screen of its own', async (t) => {
  await bringAndroid();
  for (const [platform, width, height] of [['ios', 402, 874], ['android', 412, 915]]) {
    const page = await visit(t, `/embed/test.html?platform=${platform}&lang=en`);
    const inside = await simulator(page);
    await ready(page);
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
  const page = await host(t, '?platform=ios&lang=en');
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
  const phone = await page.evaluate(() => {
    const one = document.createElement('tigerduck-simulator');
    one.setAttribute('platform', '/example.com');
    document.body.prepend(one);
    one.start();
    return one.shadowRoot.querySelector('iframe').src;
  });
  assert.equal(new URL(phone).origin, ORIGIN);
});

check('keeps the last of two languages', async (t) => {
  const page = await host(t, '?lang=en');
  const frame = await simulator(page);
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
