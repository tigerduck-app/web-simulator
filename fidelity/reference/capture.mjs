#!/usr/bin/env node
// node capture.mjs [--variant zh-light,...] [--screens folder] [--missing] [--list] [screen...]
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pick, plainStep, readScreens } from './screens.mjs';
import { CACHE, ROOT, VARIANTS, runTest, version, withSimulator } from './simulator.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    variant: { type: 'string', default: VARIANTS.join() },
    screens: { type: 'string', default: join(ROOT, 'fidelity/screens') },
    missing: { type: 'boolean' },
    list: { type: 'boolean' },
  },
});
const variants = values.variant.split(',');
for (const variant of variants) if (!VARIANTS.includes(variant)) throw new Error(`no variant ${variant}`);
const screens = readScreens(values.screens);
// Sorted by their steps, a screen comes after the one it goes on from.
const order = (id) => screens[id].steps.map((step) => JSON.stringify(step)).join('\n');
// What a `last` screen does to the keychain stays until the simulator starts again.
const late = (id) => Number(screens[id].last ?? false);
const names = pick(Object.keys(screens), positionals).sort((a, b) => late(a) - late(b) || (order(a) < order(b) ? -1 : 1));
if (values.list) {
  for (const name of names) console.log(`${name}  ${screens[name].title}`);
  process.exit();
}

const failures = await Promise.all(variants.map(async (variant) => {
  const output = join(CACHE, 'reference', version(), variant);
  const wanted = values.missing ? names.filter((name) => !existsSync(join(output, `${name}.png`))) : names;
  if (!wanted.length) return 0;
  const left = new Set(wanted);
  let note = '';
  const report = (name, result) => {
    left.delete(name);
    console.log(`${variant} ${name} ${result}${note}`);
    note = '';
  };
  let failed = 0;
  try {
    await withSimulator(variant, (udid) => runTest(udid, variant, 'testCapture', {
      output,
      screens: wanted.map((name) => ({ name, steps: screens[name].steps.map((step) => plainStep(step, variant.slice(0, 2))) })),
    }, (line) => {
      if (line.note) note = `, ${line.note}`;
      if (!line.screen) return;
      if (line.error) failed += 1;
      report(line.screen, line.error ? `FAILED: ${line.error}` : `${line.seconds.toFixed(1)} s`);
    }));
  } catch (error) {
    note = `: ${error.message}`;
  }
  const lost = note || `: see .cache/runs/${variant}/xcodebuild.log`;
  for (const name of left) {
    note = lost;
    failed += 1;
    report(name, 'FAILED, not run');
  }
  return failed;
}));
process.exit(failures.some(Boolean) ? 1 : 0);
