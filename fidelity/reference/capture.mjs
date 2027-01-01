#!/usr/bin/env node
// node capture.mjs [--variant zh-light,...] [--screens folder] [--missing] [--since tag] [--list] [screen...]
import { cpSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { INDICATOR, startPixels } from '../compare.mjs';
import { inOrder, pick, plainStep, readScreens } from './screens.mjs';
import { CACHE, ROOT, VARIANTS, runTest, version, withSimulator } from './simulator.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    variant: { type: 'string', default: VARIANTS.join() },
    screens: { type: 'string', default: join(ROOT, 'fidelity/screens') },
    missing: { type: 'boolean' },
    since: { type: 'string' },
    list: { type: 'boolean' },
  },
});
const variants = [...new Set(values.variant.split(','))];
for (const variant of variants) if (!VARIANTS.includes(variant)) throw new Error(`no variant ${variant}`);
const screens = readScreens(values.screens);
const names = inOrder(screens, pick(Object.keys(screens), positionals));
if (values.list) {
  for (const name of names) console.log(`${name}  ${screens[name].title}`);
  process.exit();
}

const pathOf = (tag, variant, name) => join(CACHE, 'reference', tag, variant, name);

/** What failed: an earlier picture of a screen may still lie there. */
const failed = new Set();

/** Takes the screens in a simulator that is on. */
async function take(udid, variant, wanted) {
  const left = new Set(wanted);
  let note = '';
  const report = (name, result) => {
    left.delete(name);
    console.log(`${variant} ${name} ${result}${note}`);
    note = '';
  };
  try {
    if (wanted.length) {
      await runTest(udid, variant, 'testCapture', {
        output: pathOf(version(), variant, ''),
        screens: wanted.map((name) => ({ name, steps: screens[name].steps.map((step) => plainStep(step, variant.slice(0, 2))) })),
      }, (line) => {
        if (line.note) note = `, ${line.note}`;
        if (!line.screen) return;
        if (line.error) failed.add(`${variant} ${line.screen}`);
        report(line.screen, line.error ? `FAILED: ${line.error}` : `${line.seconds.toFixed(1)} s`);
      });
    }
  } catch (error) {
    note = `: ${error.message}`;
  }
  const lost = note || `: see .cache/runs/${variant}/xcodebuild.log`;
  for (const name of left) {
    note = lost;
    failed.add(`${variant} ${name}`);
    report(name, 'FAILED, not run');
  }
}

/**
 * With --since, a picture that the release did not change is copied from that tag. A picture hangs on the language and on
 * the look, so a change shows in one of two variants that differ in both. Each pair takes half of the screens, then the
 * other half where the pair that took it saw a change.
 */
const PAIRS = [['zh-light', 'en-dark'], ['zh-dark', 'en-light']];
const pairOf = (name) => PAIRS[Number(names.indexOf(name) >= names.length / 2)];
const leads = (variant, name) => !screens[name].last && pairOf(name).includes(variant);
if (values.since) {
  if (variants.length < VARIANTS.length) throw new Error('--since needs all variants');
  if (values.since === version() || !existsSync(join(CACHE, 'reference', values.since))) throw new Error(`no earlier pictures of ${values.since}`);
}
const pixels = values.since && startPixels();
const led = Object.fromEntries(VARIANTS.map((variant) => [variant, Promise.withResolvers()]));

async function hasChanged(variant, name) {
  await led[variant].promise;
  if (failed.has(variant) || failed.has(`${variant} ${name}`)) return true;
  const [before, after] = [values.since, version()].map((tag) => pathOf(tag, variant, name));
  if (![before, after].every((path) => existsSync(`${path}.png`) && existsSync(`${path}.json`))) return true;
  if (readFileSync(`${before}.json`, 'utf8') !== readFileSync(`${after}.json`, 'utf8')) return true;
  // iOS draws glass anew each time, up to two steps of 255 apart.
  const { most = 255 } = await pixels.ask({ app: `${before}.png`, web: `${after}.png`, ignore: [INDICATOR], most: true });
  return most > 2;
}

/** Copies the pictures that did not change, and returns the screens that are left to take. */
async function keep(variant, wanted) {
  const left = [];
  for (const name of wanted) {
    const [before, after] = [values.since, version()].map((tag) => pathOf(tag, variant, name));
    const same = !screens[name].last && existsSync(`${before}.png`) && existsSync(`${before}.json`)
      && (await Promise.all(pairOf(name).map((leader) => hasChanged(leader, name)))).every((changed) => !changed);
    if (same) for (const end of ['png', 'json']) cpSync(`${before}.${end}`, `${after}.${end}`);
    else left.push(name);
  }
  console.log(`${variant} keeps ${wanted.length - left.length} pictures of ${values.since}`);
  return left;
}

await Promise.all(variants.map(async (variant) => {
  const wanted = values.missing ? names.filter((name) => !existsSync(`${pathOf(version(), variant, name)}.png`)) : names;
  try {
    if (!wanted.length) return;
    await withSimulator(variant, async (udid) => {
      const first = values.since ? wanted.filter((name) => leads(variant, name)) : wanted;
      await take(udid, variant, first);
      led[variant].resolve();
      if (values.since) await take(udid, variant, await keep(variant, wanted.filter((name) => !leads(variant, name))));
    });
  } catch (error) {
    console.log(`${variant} FAILED: ${error.message}`);
    failed.add(variant);
  } finally {
    led[variant].resolve();
  }
}));
pixels?.end();
process.exit(failed.size ? 1 : 0);
