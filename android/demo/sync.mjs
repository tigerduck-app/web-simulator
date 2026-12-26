#!/usr/bin/env node
// Copies the Android app's demo account and the texts the Android simulator uses: node android/demo/sync.mjs <the app's checkout>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { takeBodies } from '../../demo/files.mjs';
import { stripDemo } from '../../demo/html.mjs';

const OUT = import.meta.dirname;
const ANDROID = join(OUT, '..');
const PUBLIC = join(OUT, '../../public/android');
const repo = process.argv[2];
if (!repo) throw new Error('name the checkout of tigerduck-app-android');
const json = (path) => JSON.parse(readFileSync(join(repo, path), 'utf8'));
const files = (dir, pattern) => readdirSync(dir, { recursive: true }).filter((name) => pattern.test(name)).map((name) => readFileSync(join(dir, name), 'utf8'));

/** The keys of the steps that open a screen, as in demo/sync.mjs. */
function stepKeys(value, at) {
  if (typeof value === 'string') return ['tab', 'tap', 'hold', 'swipe', 'press', 'into', 'waitFor', 'key'].includes(at) ? [value] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => stepKeys(inner, Array.isArray(value) ? at : key));
}

// The library's code, with the mask that the app gives it, is read off the app's own picture: another code needs another picture.
const { content } = JSON.parse(readFileSync(join(OUT, 'pass.json'), 'utf8'));
if (json('app/src/main/assets/demo.json').libraryQr.content !== content) throw new Error('the library has another code: read pass.json off the app anew');

const code = files(ANDROID, /\.tsx?$/).flatMap((text) => [...text.matchAll(/\b[tk]\(\s*'([a-z0-9_]+)'/g)].map(([, key]) => key));
const steps = files(join(ANDROID, 'fidelity/screens'), /\.json$/).flatMap((text) => stepKeys(JSON.parse(text)));
const keys = [...new Set([...code, ...steps, 'assignment_filter_incomplete'])].sort();
const pick = (file) => {
  const all = json(`app-translation/source/${file}.json`);
  const table = { ...all.shared, ...all.android };
  const missing = keys.filter((key) => typeof table[key] !== 'string');
  if (missing.length) throw new Error(`${file}.json has no ${missing.join(', ')}`);
  return Object.fromEntries(keys.map((key) => [key, table[key]]));
};

const demo = json('app/src/main/assets/demo.json');
takeBodies(demo, new Map());
const gradle = readFileSync(join(repo, 'app/build.gradle.kts'), 'utf8');
const about = {
  version: gradle.match(/versionName = "([^"]+)"/)[1],
  build: gradle.match(/versionCode = (\d+)/)[1],
  commit: execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
};
const write = (name, value) => writeFileSync(join(OUT, name), `${JSON.stringify(value, null, 1)}\n`);
write('demo.json', stripDemo(demo));
write('strings.json', { zh: pick('zh-Hant'), en: pick('en') });
write('about.json', about);
// For whoever asks which release the phone follows, without starting one.
mkdirSync(PUBLIC, { recursive: true });
writeFileSync(join(PUBLIC, 'version.json'), `${JSON.stringify({ version: about.version, build: about.build })}\n`);
console.log(`${about.version} (${about.commit.slice(0, 9)}), ${keys.length} texts`);
