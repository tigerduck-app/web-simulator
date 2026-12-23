#!/usr/bin/env node
// Copies the app's demo account data and the labels the simulators use.
// Usage: npm run sync-demo [-- <path to the tigerduck-app repository>]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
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
  if (missing.length) fail(`${label} has no ${missing.join(', ')}`);
  return Object.fromEntries(keys.map((key) => [key, table[key]]));
}

const repo = process.argv[2] ?? path.join(ROOT, '.cache/app');
const demo = readJson(path.join(repo, 'swift/TigerDuck/Account/Demo/demo.json'));
const zh = readJson(path.join(repo, 'app-translation/source/zh-Hant.json'));
const en = readJson(path.join(repo, 'app-translation/source/en.json'));

let data;
try {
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
writeFileSync(path.join(OUT_DIR, 'strings.json'), `${JSON.stringify(strings, null, 1)}\n`);
console.log(`demo.json: anchored on ${data.anchor}; strings.json: ${keys.length} keys`);
