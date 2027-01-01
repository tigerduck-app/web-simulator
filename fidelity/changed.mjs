#!/usr/bin/env node
// Which screens a change can have altered, as shoot.mjs takes them: changed.mjs [--base main] [--variant a,b]
//   node fidelity/changed.mjs | xargs node fidelity/shoot.mjs --simulators 4 --diff
// It draws every screen in WebKit on the Mac and compares it with its own drawing of the base commit. That one is kept under
// .cache/drawn/<commit>/, and the last one of the files as they are in .cache/drawn/now/. Both are built with the packages that are
// installed: an update of one shows nothing.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { webkit } from 'playwright-core';
import { visit } from './browser.mjs';
import { readArguments, referenceOf, startPixels } from './compare.mjs';
import { readScreens } from './reference/screens.mjs';
import { CACHE, ROOT, VARIANTS, version } from './reference/simulator.mjs';

/** WebKit rounds a colour now up, now down, by one of 255, and where large glass blurs and strengthens it that becomes two. */
const ROUNDING = 2;
const DRAWN = join(CACHE, 'drawn');
const NOW = join(DRAWN, 'now');
const WEBKITS = join(homedir(), 'Library/Caches/ms-playwright');

const { values, positionals, jobs: all } = readArguments({ base: { type: 'string', default: 'main' }, variant: { type: 'string', default: VARIANTS.join() } });
if (positionals.length) {
  console.error('changed.mjs looks at every screen and takes no names');
  process.exit(2);
}
const variants = values.variant.split(',');
const commit = execFileSync('git', ['rev-parse', '--verify', `${values.base}^{commit}`], { cwd: ROOT, encoding: 'utf8' }).trim();
const [newest] = (existsSync(WEBKITS) ? readdirSync(WEBKITS) : []).filter((name) => /^webkit-\d+$/.test(name)).sort((a, b) => b.slice(7) - a.slice(7));
if (!newest) throw new Error('there is no WebKit for the Mac yet: npx playwright-core install webkit');
const launch = () => webkit.launch({ executablePath: join(WEBKITS, newest, 'pw_run.sh') });

const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);

/** Draws the page of a tree, and writes beside each picture what else shoot.mjs compares. */
function draw(root, some, folder, drawn) {
  const screens = readScreens(join(root, 'fidelity/screens'));
  /** What the app's shots of a screen, and of those it comes from, show: a page is scrolled as far as there. */
  const appOf = (id, variant) => [...JSON.parse(read(`${referenceOf({ id, variant })}.json`) ?? '[]'), ...[screens[id].from ?? []].flat().flatMap((from) => appOf(from, variant))];
  const jobs = some.flatMap((variant) => Object.entries(screens).map(([id, { steps }]) => ({ id, variant, steps, app: steps.some((step) => step.scrollTo) ? appOf(id, variant) : [] })));
  for (const variant of some) mkdirSync(join(folder, variant), { recursive: true });
  return visit(launch, root, jobs, ({ id, variant }, { error, errors, elements, picture }) => {
    if (picture) writeFileSync(join(folder, variant, `${id}.png`), picture);
    writeFileSync(join(folder, variant, `${id}.json`), JSON.stringify([error, elements.filter(({ kind }) => kind !== 'symbol' && kind !== 'lines')]));
    drawn?.(id, variant, [error, ...errors].filter(Boolean));
  }, { pictures: true });
}

/** Where the base commit's drawings of a variant are: others come from another WebKit, other packages, other tools or other shots of the app. */
function baseOf(variant) {
  const shots = existsSync(join(CACHE, 'reference/version')) ? join(CACHE, 'reference', version(), variant) : '';
  const files = [join(ROOT, 'node_modules/.package-lock.json'), ...['browser.mjs', 'changed.mjs', 'page.mjs'].map((name) => join(import.meta.dirname, name)), ...(existsSync(shots) ? readdirSync(shots).filter((name) => name.endsWith('.json')).sort().map((name) => join(shots, name)) : [])];
  const hash = createHash('sha256').update(newest);
  for (const file of files) hash.update(readFileSync(file));
  return join(DRAWN, commit, `${variant}-${hash.digest('hex').slice(0, 12)}`);
}

async function drawBase(missing) {
  console.error(`drawing ${values.base} (${commit.slice(0, 7)}) first, once`);
  for (const name of existsSync(DRAWN) ? readdirSync(DRAWN) : []) if (name !== commit) rmSync(join(DRAWN, name), { recursive: true });
  mkdirSync(join(DRAWN, commit), { recursive: true });
  const folder = mkdtempSync(join(CACHE, 'base-'));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  const tree = join(folder, 'tree');
  mkdirSync(tree);
  execFileSync('sh', ['-c', 'git archive "$1" | tar -x -C "$2"', 'sh', commit, tree], { cwd: ROOT });
  symlinkSync(join(ROOT, 'node_modules'), join(tree, 'node_modules'));
  const failed = [];
  await draw(tree, missing, folder, (id, variant) => existsSync(join(folder, variant, `${id}.png`)) || failed.push(`${id} ${variant}`));
  // Kept, they would count as altered from then on.
  if (failed.length) throw new Error(`${values.base} does not draw ${failed.join(', ')}`);
  for (const variant of missing) renameSync(join(folder, variant), baseOf(variant));
}

const missing = variants.filter((variant) => !existsSync(baseOf(variant)));
if (missing.length) await drawBase(missing);

const bases = Object.fromEntries(variants.map((variant) => [variant, baseOf(variant)]));
const pixels = Array.from({ length: 4 }, startPixels);
const altered = [];
const comparisons = [];
rmSync(NOW, { recursive: true, force: true });
await draw(ROOT, variants, NOW, (id, variant, errors) => {
  for (const error of errors) console.error(`${id} ${variant}: ${error}`);
  if (errors.length) process.exitCode = 1;
  const [was, is] = [bases[variant], join(NOW, variant)].map((folder) => join(folder, id));
  comparisons.push((async () => {
    if (read(`${was}.json`) === read(`${is}.json`) && existsSync(`${was}.png`) && existsSync(`${is}.png`)) {
      if (readFileSync(`${was}.png`).equals(readFileSync(`${is}.png`))) return;
      const { most, error } = await pixels[comparisons.length % pixels.length].ask({ app: `${was}.png`, web: `${is}.png`, most: true });
      if (error) throw new Error(error);
      if (most <= ROUNDING) return;
    }
    altered.push({ id, variant });
  })());
});
await Promise.all(comparisons);
for (const one of pixels) one.end();

const ids = new Set(altered.map(({ id }) => id));
const some = variants.filter((variant) => altered.some((one) => one.variant === variant));
console.error(`${ids.size} of ${all.length / variants.length} screens differ from ${values.base} (${commit.slice(0, 7)})${some.map((variant) => `, ${altered.filter((one) => one.variant === variant).length} in ${variant}`).join('')}`);
// Without a name shoot.mjs would take every screen, and xargs starts nothing for nothing.
if (ids.size) console.log(['--variant', some.join(), ...all.filter(({ id }) => ids.delete(id)).map(({ id }) => id)].join(' '));
