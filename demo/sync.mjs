#!/usr/bin/env node
// Copies the app's demo account data, its files and the labels the simulators use.
// Usage: npm run sync-demo [-- <path to the tigerduck-app repository>]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { takeBodies } from './files.mjs';
import { stripDemo } from './html.mjs';
import { qrModules } from './qr.mjs';

const OUT_DIR = import.meta.dirname;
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

/** What the app says of itself: its version, what was new in each so far, the last one at the end, and the licences it shows. */
const project = readFileSync(path.join(repo, 'swift/TigerDuck.xcodeproj/project.pbxproj'), 'utf8');
const byVersion = (a, b) => a.localeCompare(b, 'en', { numeric: true });
const newest = (name) => [...project.matchAll(new RegExp(`${name} = ([\\d.]+);`, 'g'))].map((match) => match[1]).sort(byVersion).at(-1);
const version = newest('MARKETING_VERSION');
const newsOf = ({ title, items, highlights }) => ({ title, items: items ?? highlights.map((body) => ({ body })) });
const news = Object.entries(readJson(path.join(repo, 'swift/TigerDuck/whatsnew.json'))).filter(([release]) => byVersion(release, version) <= 0).sort(([a], [b]) => byVersion(a, b))
  .map(([release, { 'zh-TW': zh, en }]) => ({ version: release, zh: newsOf(zh), en: newsOf(en) }));
if (news.at(-1)?.version !== version) fail(`whatsnew.json has nothing for ${version}`);
const about = { version, build: newest('CURRENT_PROJECT_VERSION') };
const licenses = readJson(path.join(repo, 'swift/TigerDuck/licenses.json'));
// The other names a club is found by.
const clubKeywords = Object.fromEntries(readJson(path.join(repo, 'swift/TigerDuck/club-search-keywords.json')).filter(({ keywords }) => keywords.length).map(({ id, keywords }) => [id, keywords]));

// What the app's English switches shorten, of the names and rooms this student has.
const own = data.courses ?? [];
const allShort = readJson(path.join(repo, 'swift/TigerDuck/class-name-abbr.json'));
const shortNames = Object.fromEntries(own.map(({ name }) => name.en).filter((name) => (allShort[name] ?? name) !== name).map((name) => [name, allShort[name]]));
const rooms = new Set(own.flatMap(({ classroom, classroomMap }) => [classroom, ...Object.values(classroomMap ?? {})]).flatMap((room) => (room ?? '').split(/[、，,]/).map((part) => part.trim())).filter(Boolean));
for (const [room, forms] of Object.entries(readJson(path.join(repo, 'swift/TigerDuck/classroom-name-abbr.json')))) {
  const others = Object.values(forms).map((form) => form.trim()).filter((form) => form && form !== room);
  if (others.length && [room, ...others].some((one) => rooms.has(one))) fail(`${room} has other names now; shorten rooms in ios/screens/classtable/tables.ts too`);
}

const keys = usedKeys();
const strings = { zh: pickStrings(zh, keys, 'zh-Hant.json'), en: pickStrings(en, keys, 'en.json') };

const write = (name, value) => writeFileSync(path.join(OUT_DIR, name), `${JSON.stringify(value, null, 1)}\n`);
write('demo.json', data);
const FILES = path.join(OUT_DIR, 'files');
mkdirSync(FILES, { recursive: true });
for (const name of readdirSync(FILES)) if (!bodies.has(name)) rmSync(path.join(FILES, name));
for (const [name, body] of bodies) writeFileSync(path.join(FILES, name), body);
write('academic-calendar.json', { terms: days(calendar.terms), holidays: days(calendar.holidays) });
write('short-names.json', shortNames);
write('club-keywords.json', clubKeywords);
write('about.json', about);
write('whats-new.json', news);
// For whoever asks which release the phone follows, without starting one.
writeFileSync(path.join(OUT_DIR, '../public/ios/version.json'), `${JSON.stringify({ version: about.version, build: about.build })}\n`);
write('licenses.json', licenses);
const ICONS = path.join(OUT_DIR, 'app-icons');
const previews = path.join(repo, 'swift/AppIcons/Previews.xcassets');
mkdirSync(ICONS, { recursive: true });
const pictures = readdirSync(previews, { recursive: true }).filter((name) => name.endsWith('.png')).map((name) => path.join(previews, name));
const drawn = new Set(pictures.map((name) => `${path.basename(name, '.png')}.avif`));
for (const name of readdirSync(ICONS)) if (!drawn.has(name)) rmSync(path.join(ICONS, name));
execFileSync('uv', ['run', '--quiet', '--no-project', '--with', 'pillow', 'python', '-c', `
import sys
from pathlib import Path
from PIL import Image
for picture in sys.argv[2:]:
    image = Image.open(picture)
    image.save(Path(sys.argv[1], Path(picture).stem + '.avif'), quality=90, subsampling='4:4:4', speed=2, icc_profile=image.info.get('icc_profile'))
`, ICONS, ...pictures]);
write('strings.json', strings);
console.log(`demo.json: anchored on ${data.anchor}; strings.json: ${keys.length} keys; files: ${bodies.size}`);
