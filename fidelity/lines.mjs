#!/usr/bin/env node
// Asks iOS where it breaks the lines of each text that the shots of shoot.mjs held, and writes the answers to
// ios/lines.json. iOS weighs a whole paragraph for that, which no rule of a browser's does.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const cache = join(root, '.cache');
const target = join(root, 'ios/lines.json');
const run = (...command) => execFileSync('xcrun', command, { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });

const shots = join(cache, 'shots');
const seen = readdirSync(shots, { recursive: true }).filter((name) => name.endsWith('.json'))
  .flatMap((name) => JSON.parse(readFileSync(join(shots, name), 'utf8')).filter((one) => one.kind === 'lines').map((one) => `${one.value} ${one.label}`));
const known = existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : {};
const before = Object.entries(known).flatMap(([text, settings]) => Object.keys(settings).map((setting) => `${setting} ${text}`));
const asks = [...new Set([...before, ...seen])].sort().map((one) => {
  const [, lang, size, weight, width, text] = one.match(/^(\S+) (\S+) (\S+) (\S+) (.*)$/s);
  return { text, lang, size: +size, weight: +weight, width: +width };
}).filter(({ width }) => width > 0);

const devices = Object.values(JSON.parse(run('simctl', 'list', 'devices', '--json')).devices).flat()
  .filter((device) => device.name.startsWith('web-simulator') && device.state === 'Booted');
if (!devices.length) throw new Error('no simulator of this project runs; node fidelity/shoot.mjs starts one');
const file = (name) => join(cache, name);
writeFileSync(file('lines.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>app.tigerduck.lines</string>
<key>CFBundleLocalizations</key><array><string>zh-Hant</string><string>en</string></array></dict></plist>`);
run('--sdk', 'iphonesimulator', 'swiftc', '-O', '-target', `arm64-apple-ios${run('--sdk', 'iphonesimulator', '--show-sdk-version').trim()}-simulator`, join(root, 'fidelity/reference/lines.swift'),
  '-o', file('lines'), '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__info_plist', '-Xlinker', file('lines.plist'));

/** iOS counts from 0 again in each paragraph. */
const inWhole = (text, starts) => {
  let paragraph = 0;
  return starts.map((start) => {
    if (start === 0) paragraph = text.indexOf('\n', paragraph) + 1;
    return paragraph + start;
  });
};

const answers = {};
for (const [lang, language] of [['zh', 'zh-Hant-TW'], ['en', 'en']]) {
  const some = asks.filter((ask) => ask.lang === lang);
  const ask = (more) => {
    writeFileSync(file('lines.json'), JSON.stringify(some.map((one) => ({ ...one, room: one.width + more }))));
    return JSON.parse(run('simctl', 'spawn', devices[0].udid, file('lines'), file('lines.json'), '-AppleLanguages', `(${language})`));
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
