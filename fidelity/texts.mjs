#!/usr/bin/env node
// Opens every screen, notes each text with its size and room, asks iOS where it breaks the lines of each, and writes the
// answers to ios/lines.json: texts.mjs [screen...]. `npm run texts` copies the app's newest texts first. A text without an answer breaks by
// ios/lib/lineBreaks.ts, which is right for nine of ten.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { readArguments } from './compare.mjs';
import { NOW, perform, prepare } from './page.mjs';

const PAGE = 'http://localhost:5190/ios/';
/** With more the dev server is what they wait for. */
const PAGES = 6;
const root = join(import.meta.dirname, '..');
const target = join(root, 'ios/lines.json');
/** Its own, for two may run at once. */
const folder = mkdtempSync(join(tmpdir(), 'web-simulator-texts-'));
process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
const file = (name) => join(folder, name);
const run = (...command) => execFileSync('xcrun', command, { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] });

/** Every text of several words on the screens, as `<language> <size> <weight> <room> <text>`. */
async function collect() {
  // How a text breaks is the same in the dark.
  const { jobs, positionals } = readArguments({ variant: { type: 'string', default: 'zh-light,en-light' } });
  const languages = new Set(jobs.map(({ variant }) => variant.slice(0, 2)));
  const seen = new Set();
  const failed = [];
  const browser = await chromium.launch({ channel: 'chrome' });
  // One for all, so that each page finds the last one's files in the cache.
  const context = await browser.newContext({ viewport: { width: 402, height: 874 } });
  await Promise.all(Array.from({ length: PAGES }, async () => {
    for (let job; (job = jobs.shift());) {
      const [lang] = job.variant.split('-');
      const page = await context.newPage();
      try {
        // Vite's hot updates would change the page while someone edits a file.
        await page.routeWebSocket(/./, () => {});
        // Before the page's own scripts, but not before there is a page.
        await page.route((url) => url.pathname === new URL(PAGE).pathname, async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, body: (await response.text()).replace('<head>', () => `<head><script>(${prepare})(${NOW})</script>`) });
        });
        await page.goto(`${PAGE}?lang=${lang}`);
        const { error, errors, elements } = JSON.parse(await page.evaluate(`(${perform})(${JSON.stringify(job.steps)}, ${JSON.stringify(lang)}, [], true)`));
        for (const { kind, value, label } of elements) if (kind === 'lines') seen.add(`${value} ${label}`);
        // Without motion a page may leave while React still draws, which React minds and nothing else does.
        for (const one of [error, ...errors]) if (one && !one.startsWith('flushSync')) failed.push(`${job.id} ${job.variant}: ${one}`);
      } catch (error) {
        failed.push(`${job.id} ${job.variant}: ${error.message}`);
      }
      await page.close();
    }
  }));
  await browser.close();
  return { seen, failed, isPart: positionals.length > 0 || languages.size < 2 };
}

/** A simulator of this project that runs, started if none does. */
function simulator() {
  const devices = Object.values(JSON.parse(run('simctl', 'list', 'devices', 'available', '--json')).devices).flat().filter(({ name }) => name.startsWith('web-simulator'));
  const device = devices.find(({ state }) => state === 'Booted') ?? devices[0];
  if (!device) throw new Error('this project has no Xcode simulator yet; node fidelity/shoot.mjs makes one');
  if (device.state !== 'Booted') run('simctl', 'bootstatus', device.udid, '-b');
  return { udid: device.udid, free: () => device.state !== 'Booted' && run('simctl', 'shutdown', device.udid) };
}

/** iOS counts from 0 again in each paragraph. */
const inWhole = (text, starts) => {
  let paragraph = 0;
  return starts.map((start) => {
    if (start === 0) paragraph = text.indexOf('\n', paragraph) + 1;
    return paragraph + start;
  });
};

const { seen, failed, isPart } = await collect();
for (const line of failed) console.error(line);
if (failed.length) process.exitCode = 1;
// The texts of the other screens, and of one that did not open, keep the answers they have.
if (failed.length || isPart) {
  for (const [text, settings] of Object.entries(JSON.parse(readFileSync(target, 'utf8')))) for (const setting of Object.keys(settings)) seen.add(`${setting} ${text}`);
}
const asks = [...seen].sort().map((one) => {
  const [, lang, size, weight, width, text] = one.match(/^(\S+) (\S+) (\S+) (\S+) (.*)$/s);
  return { text, lang, size: +size, weight: +weight, width: +width };
}).filter(({ width }) => width > 0);

writeFileSync(file('lines.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>app.tigerduck.texts</string>
<key>CFBundleLocalizations</key><array><string>zh-Hant</string><string>en</string></array></dict></plist>`);
run('--sdk', 'iphonesimulator', 'swiftc', '-O', '-target', `arm64-apple-ios${run('--sdk', 'iphonesimulator', '--show-sdk-version').trim()}-simulator`, join(root, 'fidelity/reference/texts.swift'),
  '-o', file('lines'), '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__info_plist', '-Xlinker', file('lines.plist'));

const { udid, free } = simulator();
process.on('exit', free);
const answers = {};
for (const [lang, language] of [['zh', 'zh-Hant-TW'], ['en', 'en']]) {
  const some = asks.filter((ask) => ask.lang === lang);
  const ask = (more) => {
    writeFileSync(file('lines-asked.json'), JSON.stringify(some.map((one) => ({ ...one, room: one.width + more }))));
    return JSON.parse(run('simctl', 'spawn', udid, file('lines'), file('lines-asked.json'), '-AppleLanguages', `(${language})`));
  };
  // A text that its box hugs must fit iOS's width of it too. Any other box stands on whole pixels, and there half a
  // point more would let a word onto a line that the app puts on the next: one of whole points hugs nothing.
  const [exact, roomy] = [ask(0), ask(0.5)];
  const starts = some.map(({ width }, i) => (Number.isInteger(width) || (Math.abs(width * 3 - Math.round(width * 3)) < 0.03 && exact[i].length === roomy[i].length) ? exact[i] : roomy[i]));
  some.forEach(({ text, size, weight, width }, i) => {
    if (starts[i].length) (answers[text] ??= {})[`${lang} ${size} ${weight} ${width}`] = inWhole(text, starts[i]);
  });
}
writeFileSync(target, `{\n${Object.entries(answers).map(([text, settings]) => `${JSON.stringify(text)}: ${JSON.stringify(settings)}`).join(',\n')}\n}\n`);
console.log(`${asks.length} texts asked, ${Object.keys(answers).length} have several lines`);
