#!/usr/bin/env node
// node record.mjs <name in motions.json> [--variant en-light] [--take 2]; another variant's or take's movie has it in its name
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { plainStep } from './screens.mjs';
import { CACHE, VARIANTS, runTest, version, withSimulator } from './simulator.mjs';

const { values: { variant, take }, positionals: [name] } = parseArgs({
  allowPositionals: true,
  options: { variant: { type: 'string', default: 'en-light' }, take: { type: 'string' } },
});
const motions = JSON.parse(readFileSync(join(import.meta.dirname, 'motions.json'), 'utf8'));
if (!motions[name]) throw new Error(`no motion ${name}; there are ${Object.keys(motions).join(', ')}`);
if (!VARIANTS.includes(variant)) throw new Error(`no variant ${variant}`);

const folder = join(CACHE, 'reference', version(), 'motion');
const file = [name, variant !== 'en-light' && variant, take && `take${take}`].filter(Boolean).join('.');
const movie = join(folder, `${file}.mov`);
mkdirSync(folder, { recursive: true });
const signals = join(CACHE, 'runs', `${variant}-motion`);
rmSync(signals, { recursive: true, force: true });

let recorder, startedAt, result;
const steps = [];
// It would record on by itself, for days.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(signal, () => {
    recorder?.kill('SIGINT');
    process.exit(1);
  });
}
await withSimulator(variant, async (udid) => {
  try {
    await runTest(udid, variant, 'testRecord', {
      output: signals,
      screens: [{ name, steps: motions[name].steps.map((step) => plainStep(step, variant.slice(0, 2))) }],
    }, (line) => {
      if (line.ready) {
        recorder = spawn('xcrun', ['simctl', 'io', udid, 'recordVideo', '--codec', 'h264', '--force', movie], { stdio: ['ignore', 'ignore', 'pipe'] });
        recorder.stderr.on('data', (data) => {
          if (startedAt || !`${data}`.includes('Recording started')) return;
          startedAt = Date.now() / 1000;
          writeFileSync(join(signals, 'go'), '');
        });
      }
      if (line.step) steps.push({ ...JSON.parse(line.step), start: line.start, end: line.end });
      if (line.screen) {
        result = line;
        recorder?.kill('SIGINT');
      }
    });
  } finally {
    if (recorder && recorder.exitCode === null) {
      recorder.kill('SIGINT');
      await once(recorder, 'exit');
    }
  }
});
if (!result || result.error) throw new Error(result?.error ?? `the test did not run; see .cache/runs/${variant}/xcodebuild.log`);
const at = (time) => Math.round((time - startedAt) * 1000) / 1000;
writeFileSync(join(folder, `${file}.json`), JSON.stringify({
  variant, startedAt, steps: steps.map(({ start, end, ...step }) => ({ ...step, start, end, from: at(start), until: at(end) })),
}, null, 2));
console.log(movie);
for (const { start, end, ...step } of steps) console.log(`${at(start).toFixed(2)} - ${at(end).toFixed(2)}  ${JSON.stringify(step)}`);
