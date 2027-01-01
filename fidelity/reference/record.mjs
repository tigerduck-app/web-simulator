#!/usr/bin/env node
// node record.mjs [name in motions.json...] [--variant en-light] [--take 2]; another variant's or take's movie has it in its name
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pick, plainStep } from './screens.mjs';
import { CACHE, VARIANTS, runTest, version, withSimulator } from './simulator.mjs';

const { values: { variant, take }, positionals } = parseArgs({
  allowPositionals: true,
  options: { variant: { type: 'string', default: 'en-light' }, take: { type: 'string' } },
});
const motions = JSON.parse(readFileSync(join(import.meta.dirname, 'motions.json'), 'utf8'));
const names = pick(Object.keys(motions), positionals);
if (!VARIANTS.includes(variant)) throw new Error(`no variant ${variant}`);

const folder = join(CACHE, 'reference', version(), 'motion');
const fileOf = (name) => join(folder, [name, variant !== 'en-light' && variant, take && `take${take}`].filter(Boolean).join('.'));
mkdirSync(folder, { recursive: true });
const signals = join(CACHE, 'runs', `${variant}-motion`);
rmSync(signals, { recursive: true, force: true });

let recorder, startedAt, steps = [], written = Promise.resolve();
const left = [...names];
// It would record on by itself, for days.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(signal, () => {
    recorder?.kill('SIGINT');
    process.exit(1);
  });
}
/** Ends the movie. `written` resolves when its file is whole. */
const stop = () => {
  if (!recorder) return;
  const ends = recorder;
  recorder = undefined;
  if (ends.exitCode !== null || ends.signalCode !== null) throw new Error('the recorder ended before the motion did');
  written = once(ends, 'exit');
  ends.kill('SIGINT');
};
const start = async (udid, movie) => {
  await written;
  startedAt = undefined;
  recorder = spawn('xcrun', ['simctl', 'io', udid, 'recordVideo', '--codec', 'h264', '--force', movie], { stdio: ['ignore', 'ignore', 'pipe'] });
  recorder.stderr.on('data', (data) => {
    if (startedAt || !`${data}`.includes('Recording started')) return;
    startedAt = Date.now() / 1000;
    writeFileSync(join(signals, 'go'), '');
  });
};
const finish = (name, error) => {
  left.splice(left.indexOf(name), 1);
  if (error) {
    process.exitCode = 1;
    return console.log(`${name} FAILED: ${error}`);
  }
  const at = (time) => Math.round((time - startedAt) * 1000) / 1000;
  writeFileSync(`${fileOf(name)}.json`, JSON.stringify({
    variant, startedAt, steps: steps.map(({ start, end, ...step }) => ({ ...step, start, end, from: at(start), until: at(end) })),
  }, null, 2));
  console.log(`${fileOf(name)}.mov`);
  for (const { start, end, ...step } of steps) console.log(`${at(start).toFixed(2)} - ${at(end).toFixed(2)}  ${JSON.stringify(step)}`);
};
await withSimulator(variant, async (udid) => {
  try {
    await runTest(udid, variant, 'testRecord', {
      output: signals,
      screens: names.map((name) => ({ name, steps: motions[name].steps.map((step) => plainStep(step, variant.slice(0, 2))) })),
    }, (line) => {
      if (line.ready) {
        steps = [];
        start(udid, `${fileOf(left[0])}.mov`);
      }
      if (line.step) steps.push({ ...JSON.parse(line.step), start: line.start, end: line.end });
      if (line.screen) {
        stop();
        finish(line.screen, line.error);
      }
    });
  } finally {
    // The next motion's recorder starts when the last movie is written, also when the test has ended.
    await written;
    stop();
    await written;
  }
});
if (left.length) throw new Error(`${left.join(', ')}: the test did not run; see .cache/runs/${variant}/xcodebuild.log`);
