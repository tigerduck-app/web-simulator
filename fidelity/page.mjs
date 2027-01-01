// What shoot.mjs and browser.mjs run in the simulator's page.

/** The moment at which every shot is taken. */
export const NOW = Date.parse('2026-12-15T09:41:00+08:00');

/** Runs in the page before its own scripts. */
export function prepare(now) {
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.dataset.instant = '';

  // shortcut: Intl.DateTimeFormat's format() without a date still tells the real time.
  const RealDate = Date;
  window.Date = new Proxy(RealDate, {
    construct: (target, args, self) => Reflect.construct(target, args.length ? args : [now], self),
    apply: () => new RealDate(now).toString(),
    get: (target, key) => (key === 'now' ? () => now : Reflect.get(target, key)),
  });
  RealDate.prototype.constructor = window.Date;

  const errors = window.__errors = [];
  addEventListener('error', ({ message, filename, lineno, target }) => {
    errors.push(message ? `${message} (${filename}:${lineno})` : `could not load ${target.src ?? target.href}`);
  }, true);
  addEventListener('unhandledrejection', ({ reason }) => errors.push(`unhandled: ${reason?.message ?? reason}`));
  const report = console.error;
  console.error = (...args) => {
    const [text, ...rest] = args;
    // Without motion a page can be left while it is drawn, which React does a little later.
    if (!String(text).startsWith('flushSync')) errors.push([String(text).replace(/%[sdioO]/g, () => rest.shift()), ...rest].join(' '));
    report.apply(console, args);
  };

  // An edit made during a shot must not change the page under it, and the next shot takes a new page.
  window.WebSocket = class extends WebSocket {
    constructor(url, protocols) {
      super(url, protocols);
      if (protocols === 'vite-hmr') this.addEventListener('message', (event) => {
        if (JSON.parse(event.data).type === 'connected') return;
        event.stopImmediatePropagation();
        window.__edited = true;
      });
    }
  };
}

/**
 * Runs in a page that showed another screen: starts the phone anew, as for a host that asks for another language. The page
 * may keep a phone that is already in the one it is asked for, so that one gets the other language first.
 */
export async function restart(lang, theme) {
  const look = () => document.querySelector('.look');
  if (!look()) throw new Error('there is no phone');
  const ask = async (more) => {
    const phone = look();
    postMessage({ type: 'tigerduck-simulator', screen: 'home', ...more }, '*');
    for (const end = performance.now() + 2000; !look() || look() === phone;) {
      if (performance.now() > end) throw new Error('the phone did not start anew');
      await new Promise((done) => setTimeout(done, 5));
    }
  };
  if ((document.documentElement.lang === 'en') === (lang === 'en')) await ask({ lang: lang === 'en' ? 'zh' : 'en' });
  await ask({ lang, theme });
  return '{}';
}

/** Runs in the page: plays steps and tells what the screen then holds. */
export async function perform(steps, lang, app, last) {
  const errors = window.__errors;
  for (let i = 0; !window.__simulator && i < (errors.length ? 20 : 200); i += 1) await new Promise((done) => setTimeout(done, 50));
  const simulator = window.__simulator;
  let error = simulator ? undefined : 'the page did not set window.__simulator';
  if (simulator) {
    try {
      await simulator.settled();
      await simulator.play(steps, { lang, instant: true, brisk: true, app });
    } catch (reason) {
      error = reason.message;
    }
    await document.fonts.ready;
    const icons = new Set([...document.querySelectorAll('.sf')].map(({ style }) => style.maskImage.slice(5, -2)));
    const images = [...document.images, ...[...icons].map((src) => Object.assign(new Image(), { crossOrigin: '', src }))];
    await Promise.all(images.map((image) => image.decode().catch(() => {})));
    await simulator.settled();
    // What leaves by itself, as a toast does, stays for the picture.
    if (last) for (let timer = setTimeout(() => {}); timer > 0; timer -= 1) clearTimeout(timer);
    // A page that never rests has its picture taken all the same.
    const end = performance.now() + 3000;
    while (!window.__glassRests?.() && performance.now() < end) await new Promise(requestAnimationFrame);
  }
  // A module that does not compile fails without saying why, and Vite's reply does.
  if (errors.length) {
    await Promise.all(performance.getEntriesByType('resource').map(async ({ name }) => {
      const response = await fetch(name).catch(() => null);
      if (response && !response.ok) errors.push((await response.text()).match(/"message":"(.*?)","stack"/)?.[1] ?? `${name}: ${response.status}`);
    }));
  }
  return JSON.stringify({ error, absent: !simulator, edited: window.__edited, errors: errors.splice(0), elements: simulator?.elements() ?? [] });
}
