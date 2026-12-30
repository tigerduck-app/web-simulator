// The Android simulator in the Chrome installed here, which draws as Android's WebView does, with the clock and the fonts of the app's shots.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { CACHE, HEIGHT, ROOT, SCALE, WIDTH } from './device.mjs';

const NOW = Date.parse('2026-12-15T09:41:00+08:00');
/** The emulator's own, so that a difference is the page's and not a font's. */
const FONTS = { Roboto: 'Roboto-Regular.ttf', 'Noto Sans CJK TC': 'NotoSansCJK-TC.otf', 'Noto Sans CJK SC': 'NotoSansCJK-SC.otf' };

/** Runs in the page before its own scripts. */
function prepare({ now, fonts }) {
  document.addEventListener('readystatechange', () => { document.documentElement.dataset.instant = ''; }, { once: true });
  const RealDate = Date;
  let isOurs = true;
  // The page sets its own clock by the real one. It stays where it starts.
  window.Date = new Proxy(RealDate, {
    construct: (target, args) => Reflect.construct(target, args.length ? args : [now]),
    get: (target, key) => (key === 'now' ? () => now : Reflect.get(target, key)),
    set: () => isOurs,
  });
  for (const [family, file] of Object.entries(fonts)) document.fonts.add(new FontFace(family, `url(/__fonts/${file})`, { weight: '100 900' }));
}

/** Starts a dev server of its own on a free port and Chrome. `open` gives a page of the simulator, at Home, that skips its animations. */
export async function openChrome() {
  const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', server: { port: 5290, strictPort: false, hmr: false, watch: null } });
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  // A phone's Chrome lays a page out in the pixels of its screen. Playwright's own `deviceScaleFactor` only enlarges one laid out in dp, whose
  // letters then stand up to a pixel off.
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [`--force-device-scale-factor=${SCALE}`, `--window-size=${WIDTH},${HEIGHT}`] });
  return {
    async open(variant) {
      const [lang, theme] = variant.split('-');
      const context = await browser.newContext({ viewport: null });
      const page = await context.newPage();
      const protocol = await context.newCDPSession(page);
      await protocol.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 0, mobile: false });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      await page.route('**/__fonts/*', (route) => route.fulfill({ body: readFileSync(join(CACHE, 'fonts', new URL(route.request().url()).pathname.split('/').at(-1))) }));
      await page.addInitScript(prepare, { now: NOW, fonts: FONTS });
      await page.goto(`${origin}android/?lang=${lang}&theme=${theme}`);
      await page.waitForFunction(() => window.__simulator);
      await page.evaluate(async () => {
        await Promise.all([...document.fonts].map((font) => font.load()));
        // The app starts anew with the letters there: what it measures must not be another font's.
        window.postMessage({ type: 'tigerduck-simulator', screen: 'home' });
        await new Promise((done) => setTimeout(done, 50));
        await window.__simulator.settled();
      });
      return {
        page, errors, done: () => context.close(),
        picture: async () => Buffer.from((await protocol.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      };
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
