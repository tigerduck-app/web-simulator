#!/usr/bin/env node
// Copies the app's demo account data, its files and the labels the simulators use.
// Usage: npm run sync-demo [-- <path to the tigerduck-app repository>]
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
import { takeBodies } from './files.mjs';
import { stripDemo } from './html.mjs';

const OUT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(OUT_DIR);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`Cannot read ${file}: ${error.message}`);
  }
}

function qrModules(content) {
  const qr = qrcode(0, 'M');
  qr.addData(content);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => (qr.isDark(row, col) ? '1' : '0')).join('')
  );
}

function files(dir, pattern) {
  return readdirSync(dir, { recursive: true }).filter((name) => pattern.test(name)).map((name) => readFileSync(path.join(dir, name), 'utf8'));
}

/** The keys of the steps that open a screen: a tab, a target written as a string, or a target's `key`. */
function stepKeys(value, at) {
  if (typeof value === 'string') return ['tab', 'tap', 'hold', 'swipe', 'press', 'scrollTo', 'into', 'waitFor', 'key'].includes(at) ? [value] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => stepKeys(inner, Array.isArray(value) ? at : key));
}

/** Every key the simulators pass to t() or k(), and every key the steps look for. */
function usedKeys() {
  const code = files(path.join(ROOT, 'ios'), /\.tsx?$/).flatMap((text) => [...text.matchAll(/\b[tk]\(\s*'([a-z0-9_]+)'/g)].map((match) => match[1]));
  const steps = files(path.join(ROOT, 'fidelity/screens'), /\.json$/).flatMap((text) => stepKeys(JSON.parse(text)));
  return [...new Set([...code, ...steps])].sort();
}

function pickStrings(translations, keys, label) {
  const table = { ...translations.shared, ...translations.apple };
  const missing = keys.filter((key) => typeof table[key] !== 'string');
  // The others are still written: several people add keys at once.
  if (missing.length) {
    console.error(`${label} has no ${missing.join(', ')}`);
    process.exitCode = 1;
  }
  return Object.fromEntries(keys.map((key) => [key, table[key]]));
}

const repo = process.argv[2] ?? path.join(ROOT, '.cache/app');
const demo = readJson(path.join(repo, 'swift/TigerDuck/Account/Demo/demo.json'));
const zh = readJson(path.join(repo, 'app-translation/source/zh-Hant.json'));
const en = readJson(path.join(repo, 'app-translation/source/en.json'));
// The school's calendar as the app's own tests fix it, its days in Apple's seconds since 2001.
const calendar = readJson(path.join(repo, 'swift/TigerDuckUITests/ScreenCheckCalendar.json'));
const dayKey = (seconds) => new Date((seconds + 978_307_200 + 8 * 3600) * 1000).toISOString().slice(0, 10);
const days = (rows) => rows.map((row) => ({ ...row, start: dayKey(row.start), end: dayKey(row.end) }));

const bodies = new Map();
let data;
try {
  takeBodies(demo, bodies);
  data = stripDemo(demo);
} catch (error) {
  fail(`demo.json: ${error.message}; allow it in demo/html.mjs once reviewed`);
}
// The simulators move every date from this day to the visitor's, as the app's DemoFixture.shifted does.
if (!/^\d{4}-\d{2}-\d{2}$/.test(data.anchor ?? '')) fail('demo.json has no top-level anchor day (yyyy-MM-dd)');
if (data.libraryQr?.content) data.libraryQr.modules = qrModules(data.libraryQr.content);

const keys = usedKeys();
const strings = { zh: pickStrings(zh, keys, 'zh-Hant.json'), en: pickStrings(en, keys, 'en.json') };

writeFileSync(path.join(OUT_DIR, 'demo.json'), `${JSON.stringify(data, null, 1)}\n`);
const FILES = path.join(OUT_DIR, 'files');
mkdirSync(FILES, { recursive: true });
for (const name of readdirSync(FILES)) if (!bodies.has(name)) rmSync(path.join(FILES, name));
for (const [name, body] of bodies) writeFileSync(path.join(FILES, name), body);
writeFileSync(path.join(OUT_DIR, 'academic-calendar.json'), `${JSON.stringify({ terms: days(calendar.terms), holidays: days(calendar.holidays) }, null, 1)}\n`);
writeFileSync(path.join(OUT_DIR, 'strings.json'), `${JSON.stringify(strings, null, 1)}\n`);
console.log(`demo.json: anchored on ${data.anchor}; strings.json: ${keys.length} keys; files: ${bodies.size}`);
