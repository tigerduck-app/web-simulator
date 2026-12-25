#!/usr/bin/env node
// Takes reference shots of the app: capture.mjs [--variant zh-light,...] [screen...]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { pick, plainStep, readScreens } from '../../fidelity/reference/screens.mjs';
import { boot, CACHE, elements, find, freeze, lock, pause, perform, restoreState, ROOT, start, still, VARIANTS, version } from './device.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { variant: { type: 'string', default: VARIANTS.join() } } });
const strings = JSON.parse(readFileSync(join(ROOT, 'android/demo/strings.json'), 'utf8'));
const screens = readScreens(join(import.meta.dirname, 'screens'));
await lock();
await boot();

// The status bar's demo needs a moment before it has all its icons.
await freeze();
await pause(3000);
const TAKES = 6;
for (const variant of values.variant.split(',')) {
  if (!VARIANTS.includes(variant)) throw new Error(`no variant ${variant}`);
  const lang = variant.slice(0, 2);
  for (const id of pick(Object.keys(screens), positionals)) {
    const began = Date.now();
    const path = join(CACHE, 'reference', version(), variant, id);
    const take = async () => {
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
    };
    try {
      // Now and then a drag still goes too far. A `waitFor` after it says where it must end.
      const isDragged = screens[id].steps.some((step) => 'drag' in step);
      for (let left = isDragged ? TAKES : 1; ; left -= 1) {
        try {
          await take();
          break;
        } catch (error) {
          if (left <= 1) throw error;
        }
      }
      console.log(`${variant} ${id} ${((Date.now() - began) / 1000).toFixed(1)} s`);
    } catch (error) {
      console.log(`${variant} ${id} FAILED: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

// What holds the lock would keep the process.
process.exit();
