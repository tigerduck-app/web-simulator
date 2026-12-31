#!/usr/bin/env node
// Opens every screen, notes each text with its size and room, asks iOS where it breaks the lines of each, and writes the
// answers to ios/lines.json: texts.mjs [screen...]. `npm run texts` copies the app's newest texts first. A text without an answer breaks by
// ios/lib/lineBreaks.ts, which is right for nine of ten.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { visit } from './browser.mjs';
import { readArguments } from './compare.mjs';
import { inSimulator } from './reference/swift.mjs';

const root = join(import.meta.dirname, '..');
const target = join(root, 'ios/lines.json');

/** Every text of several words on the screens, as `<language> <size> <weight> <room> <text>`. */
async function collect() {
  // How a text breaks is the same in the dark.
  const { jobs, positionals } = readArguments({ variant: { type: 'string', default: 'zh-light,en-light' } });
  const languages = new Set(jobs.map(({ variant }) => variant.slice(0, 2)));
  const seen = new Set();
  const failed = [];
  await visit(() => chromium.launch({ channel: 'chrome' }), root, jobs, ({ id, variant }, { error, errors, elements }) => {
    for (const { kind, value, label } of elements) if (kind === 'lines') seen.add(`${value} ${label}`);
    // Without motion a page may leave while React still draws, which React minds and nothing else does.
    for (const one of [error, ...errors]) if (one && !one.startsWith('flushSync')) failed.push(`${id} ${variant}: ${one}`);
  });
  return { seen, failed, isPart: positionals.length > 0 || languages.size < 2 };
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

const swift = inSimulator(join(root, 'fidelity/reference/texts.swift'));
const asked = join(swift.folder, 'asked.json');
const answers = {};
for (const [lang, language] of [['zh', 'zh-Hant-TW'], ['en', 'en']]) {
  const some = asks.filter((ask) => ask.lang === lang);
  const ask = (more) => {
    writeFileSync(asked, JSON.stringify(some.map((one) => ({ ...one, room: one.width + more }))));
    return JSON.parse(swift.run(language, asked));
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
