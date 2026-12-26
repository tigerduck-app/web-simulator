#!/usr/bin/env node
// Records how the app moves: record.mjs [motion...]. motions.json lists the motions; motion.mjs compares them.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pick, plainStep, readScreens } from '../../fidelity/reference/screens.mjs';
import { adb, boot, CACHE, find, freeze, lock, pause, perform, restoreState, ROOT, SDK, SERIAL, shell, start, version } from './device.mjs';

const motions = JSON.parse(readFileSync(join(import.meta.dirname, 'motions.json'), 'utf8'));
const strings = JSON.parse(readFileSync(join(ROOT, 'android/demo/strings.json'), 'utf8'));
const screens = readScreens(join(import.meta.dirname, 'screens'));
const folder = join(CACHE, 'reference', version(), 'motion');
const MOVIE = '/sdcard/motion.mp4';
const scales = (value) => shell(['window_animation', 'transition_animation', 'animator_duration'].map((name) => `settings put global ${name}_scale ${value}`).join('; '));

await lock();
await boot();
mkdirSync(folder, { recursive: true });
try {
  for (const name of pick(Object.keys(motions), process.argv.slice(2))) {
    const { from, step, variant = 'en-light' } = motions[name];
    const lang = variant.slice(0, 2);
    await restoreState(lang);
    await start(variant);
    await freeze();
    await find({ label: strings[lang].assignment_filter_incomplete });
    await pause(1500);
    for (const one of screens[from].steps) await perform(plainStep(one, lang), strings[lang]);
    await scales(1);
    await pause(1000);
    const recorder = spawn(join(SDK, 'platform-tools/adb'), ['-s', SERIAL, 'shell', `screenrecord --size 824x1830 --bit-rate 40000000 --time-limit 12 ${MOVIE}`], { stdio: 'ignore' });
    const over = new Promise((done) => recorder.once('exit', done));
    await pause(1500);
    await perform(plainStep(step, lang), strings[lang]);
    await pause(1200);
    await shell('pkill -INT screenrecord');
    await over;
    await scales(0);
    await adb('pull', MOVIE, join(folder, `${name}.mp4`));
    writeFileSync(join(folder, `${name}.json`), JSON.stringify({ variant, from, step }));
    console.log(`${name} recorded`);
  }
} finally {
  await scales(0);
}
process.exit();
