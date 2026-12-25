#!/usr/bin/env node
// Shoots the Android simulator in the Chrome installed here, which draws as Android's WebView does, and compares it with the app:
// shoot.mjs [--variant zh-light,...] [--diff] [--device] [screen...]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { compareScreen, pathOf, readJobs, startPixels } from './compare.mjs';
import { CACHE, HEIGHT, ROOT, SCALE, WIDTH } from './device.mjs';

const NOW = Date.parse('2026-12-15T09:41:00+08:00');
/** The emulator's own, so that a difference is the page's and not a font's. */
const FONTS = { Roboto: 'Roboto-Regular.ttf', 'Noto Sans CJK TC': 'NotoSansCJK-TC.otf' };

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

const { values, jobs } = readJobs();
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', server: { port: 5290, strictPort: false, hmr: false, watch: null } });
await server.listen();
const origin = server.resolvedUrls.local[0];
// A phone's Chrome lays a page out in the pixels of its screen. Playwright's own `deviceScaleFactor` only enlarges one laid out in dp, whose
// letters then stand up to a pixel off.
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [`--force-device-scale-factor=${SCALE}`, `--window-size=${WIDTH},${HEIGHT}`] });
const pixels = startPixels();
try {
  for (const job of jobs) {
    const [lang, theme] = job.variant.split('-');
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
    const { error, elements } = await page.evaluate(async ({ steps, lang }) => {
      const { play, settled, elements } = window.__simulator;
      await Promise.all([...document.fonts].map((font) => font.load()));
      // The app starts anew with the letters there: what it measures must not be another font's.
      window.postMessage({ type: 'tigerduck-simulator', screen: 'home' });
      await new Promise((done) => setTimeout(done, 50));
      await settled();
      const error = await play(steps, { lang, instant: true }).then(() => undefined, (reason) => reason.message);
      await settled();
      return { error, elements: elements() };
    }, { steps: job.steps, lang });
    const shot = pathOf('shots', job);
    mkdirSync(dirname(shot), { recursive: true });
    writeFileSync(`${shot}.png`, Buffer.from((await protocol.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    writeFileSync(`${shot}.json`, `[\n${elements.map((element) => JSON.stringify(element)).join(',\n')}\n]\n`);
    await context.close();
    const { pass, text } = await compareScreen(pixels, job, { diff: values.diff, error });
    console.log([text, ...new Set(errors.map((line) => `    page: ${line}`))].join('\n'));
    if (!pass) process.exitCode = 1;
  }
} finally {
  pixels.end();
  await browser.close();
  await server.close();
}
