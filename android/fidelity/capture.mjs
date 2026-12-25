#!/usr/bin/env node
// Takes reference shots of the app: capture.mjs [--variant zh-light,...] [screen...]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { pick, plainStep, readScreens } from '../../fidelity/reference/screens.mjs';
import { adb, CACHE, elements, find, freeze, isOurs, pause, perform, restoreState, ROOT, start, still, VARIANTS, version } from './device.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { variant: { type: 'string', default: VARIANTS.join() } } });
const strings = JSON.parse(readFileSync(join(ROOT, 'android/demo/strings.json'), 'utf8'));
const screens = readScreens(join(import.meta.dirname, 'screens'));
if (!await isOurs()) throw new Error('the reference device does not run: android/fidelity/setup.sh');

// The status bar's demo needs a moment before it has all its icons.
await freeze();
await pause(3000);
for (const variant of values.variant.split(',')) {
  if (!VARIANTS.includes(variant)) throw new Error(`no variant ${variant}`);
  const lang = variant.slice(0, 2);
  for (const id of pick(Object.keys(screens), positionals)) {
    const began = Date.now();
    const path = join(CACHE, 'reference', version(), variant, id);
    try {
      await restoreState();
      await start(variant);
      await freeze();
      // The rows come last.
      await find({ label: strings[lang].assignment_filter_incomplete });
      // It fades out its scrollbar and the header's dot, both within this long.
      await pause(1500);
      for (const step of screens[id].steps) await perform(plainStep(step, lang), strings[lang]);
      mkdirSync(dirname(path), { recursive: true });
      await still(`${path}.png`);
      const shown = await elements();
      writeFileSync(`${path}.json`, `[\n${shown.map((element) => JSON.stringify(element)).join(',\n')}\n]\n`);
      console.log(`${variant} ${id} ${((Date.now() - began) / 1000).toFixed(1)} s`);
    } catch (error) {
      console.log(`${variant} ${id} FAILED: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
await adb('shell', 'am broadcast -a com.android.systemui.demo -e command exit');
