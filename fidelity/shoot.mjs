#!/usr/bin/env node
// Shoots the simulator in iOS's WebKit and compares it with the app: shoot.mjs [options] [screen...]
//   --variant a,b     zh-light by default
//   --diff            writes the app, the simulator and what differs side by side to .cache/diff/
//   --steps           also writes a picture after each step to .cache/steps/
//   --simulators n    how many Xcode simulators to use at once, 2 by default and at most 4
//   --stop            shuts those Xcode simulators down
//   --page, --screens another page of the dev server and folder of screens, for the tests in host/test
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { compareScreen, pathOf, readArguments, referenceOf, startPixels } from './compare.mjs';
import { NOW, perform, prepare, restart } from './page.mjs';
import { CACHE } from './reference/simulator.mjs';

const HOST = join(dirname(fileURLToPath(import.meta.url)), 'host');
const SERVER = 'http://localhost:5190';
const FIRST_PORT = 5191;
const MOST = 4;
/** So many pages an Xcode simulator holds, which play their steps at the same time. */
const PAGES = 6;
const DEVICE = 'com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro';
const RUNTIME = 'com.apple.CoreSimulator.SimRuntime.iOS-27-3';
const BUNDLE = 'app.tigerduck.simulator.shoot';
/** Each file that a page loads has them write dozens of lines to the log, which costs more than the page. */
const CHATTY = ['com.apple.WebKit', 'com.apple.network', 'com.apple.CFNetwork', 'com.apple.networkextension', 'com.apple.CFBundle'];

const run = promisify(execFile);
const simctl = async (...args) => (await run('xcrun', ['simctl', ...args])).stdout.trim();
const nameOf = (number) => `web-simulator shoot ${number}`;

const build = createHash('sha256').update([PAGES, ...['Host.swift', 'Info.plist', 'build.sh'].map((file) => readFileSync(join(HOST, file)))].join()).digest('hex').slice(0, 12);
let building;
const hostApp = () => (building ??= (async () => {
  const app = join(CACHE, 'host', `${build}.app`);
  if (existsSync(app)) return app;
  const draft = join(CACHE, 'host', `${randomUUID()}.app`);
  await run(join(HOST, 'build.sh'), [draft]);
  renameSync(draft, app);
  return app;
})());

const listen = (port) => new Promise((done) => {
  const server = createServer();
  server.once('error', () => done(null)).listen(port, '127.0.0.1', () => done(server));
});

/**
 * One Xcode simulator and the host app on it, each of whose pages asks for a command and brings its answer with
 * the next question. Listening on the simulator's port also keeps other runs off it.
 */
async function claim(number) {
  const server = await listen(FIRST_PORT + number - 1);
  if (!server) return null;
  const pages = Array.from({ length: PAGES }, () => ({ question: null, answered: null, arrived: null }));
  server.on('request', async (request, response) => {
    const query = new URL(request.url, SERVER).searchParams;
    const body = Buffer.concat(await request.toArray());
    const page = query.get('build') === build && pages[query.get('page')];
    if (!page) return response.writeHead(409).end();
    page.question = response;
    response.on('close', () => { if (page.question === response) page.question = null; });
    page.arrived?.();
    page.answered?.(body);
  });
  const asks = (page, ms) => page.question ? true : new Promise((done) => {
    const timer = setTimeout(done, ms, false);
    page.arrived = () => { clearTimeout(timer); done(true); };
  });
  let launching;
  const launch = () => (launching ??= (async () => {
    const { devices } = JSON.parse(await simctl('list', 'devices', 'available', '-j'));
    const device = Object.values(devices).flat().find(({ name }) => name === nameOf(number))?.udid ?? await simctl('create', nameOf(number), DEVICE, RUNTIME);
    await simctl('bootstatus', device, '-b');
    await Promise.all(CHATTY.map((name) => simctl('spawn', device, 'log', 'config', '--mode', 'level:off', '--subsystem', name)));
    await simctl('install', device, await hostApp());
    await simctl('launch', '--terminate-running-process', device, BUNDLE, String(FIRST_PORT + number - 1), build, String(PAGES));
  })().finally(() => (launching = undefined)));
  const start = async (page, wait) => {
    if (await asks(page, wait)) return;
    await launch();
    if (!await asks(page, 30_000)) throw new Error(`${nameOf(number)}: the host app does not answer`);
  };
  await start(pages[0], 700);
  const phones = pages.map((page) => ({
    /** Ends when it has loaded its first page. */
    loaded: new Promise((done) => { page.loaded = done; }),
    /** Loads a page, when there is a url, runs a script in it and gives what that returns, or a picture of it after that. */
    async ask(command) {
      await start(page, 3000);
      const body = await new Promise((done) => {
        const timer = setTimeout(done, 60_000, '');
        page.answered = (body) => { clearTimeout(timer); done(body); };
        page.question.end(JSON.stringify(command));
        page.question = null;
      });
      page.answered = null;
      if (!body.length) throw new Error('the page gave no answer');
      if (command.picture && body[0] !== '{'.charCodeAt()) return body;
      const answer = JSON.parse(body);
      if (answer.failed) throw new Error(answer.failed);
      if (command.url) page.loaded();
      return answer;
    },
    async picture(path) {
      const picture = await this.ask({ picture: true, script: `return (${drawn})()` });
      mkdirSync(dirname(path), { recursive: true });
      const draft = `${path}.${process.pid}`;
      writeFileSync(draft, picture);
      renameSync(draft, path);
    },
  }));
  return {
    phones,
    free() {
      server.close();
      server.closeAllConnections();
    },
  };
}

/** Runs in the page: iOS shows a frame while the page draws the next ones. */
async function drawn() {
  for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
}

async function shoot(phone, job, { page, steps: each }) {
  const [lang, theme] = job.variant.split('-');
  // What a step scrolls to may be out of sight at the end, under a sheet, but not in the screens this one comes from.
  const app = [];
  for (const id of job.chain) {
    const reference = `${referenceOf({ ...job, id })}.json`;
    if (existsSync(reference)) app.push(...JSON.parse(readFileSync(reference, 'utf8')));
  }
  const call = (part, ...values) => `(${part})(${values.map((value) => JSON.stringify(value)).join()})`;
  const load = () => phone.ask({ url: `${SERVER}${page}?lang=${lang}&theme=${theme}`, start: call(prepare, NOW), script: 'return "{}"' });
  const play = (steps, last) => phone.ask({ script: `return ${call(perform, steps, lang, app, last)}` });
  const [first, ...others] = each ? [[], ...job.steps.map((step) => [step])] : [job.steps];
  // A page that has shown a screen starts its phone anew far sooner than a new page comes.
  const isKept = phone.isKept && !job.again && await phone.ask({ script: `return ${call(restart, lang, theme)}` }).then(() => true, () => false);
  if (!isKept) await load();
  let answer = await play(first, !others.length);
  // Vite may have rebuilt its packages under the page, or a file may have been half written or swapped for a
  // new one, whose context no provider on the page belongs to.
  if (answer.absent || answer.edited || answer.errors.some((error) => error.includes('above it'))) {
    await load();
    answer = await play(first, !others.length);
  }
  const errors = [...answer.errors];
  for (const [index, next] of others.entries()) {
    if (answer.error) break;
    await phone.picture(`${pathOf('steps', job)}-${index}.png`);
    answer = await play(next, index === others.length - 1);
    errors.push(...answer.errors);
  }
  const shot = pathOf('shots', job);
  await phone.picture(`${shot}.png`);
  writeFileSync(`${shot}.json`, `[\n${answer.elements.map((element) => JSON.stringify(element)).join(',\n')}\n]\n`);
  phone.isKept = !answer.error && !errors.length && !answer.edited;
  return { error: answer.error, errors, isKept };
}

async function stop() {
  const { devices } = JSON.parse(await simctl('list', 'devices', 'available', '-j'));
  for (let number = 1; number <= MOST; number += 1) {
    const device = Object.values(devices).flat().find(({ name, state }) => name === nameOf(number) && state !== 'Shutdown');
    if (!device) continue;
    const server = await listen(FIRST_PORT + number - 1);
    if (server) await simctl('shutdown', device.udid);
    console.log(`${nameOf(number)}: ${server ? 'shut down' : 'in use by another run'}`);
    server?.close();
  }
}

const { values, jobs } = readArguments({
  steps: { type: 'boolean' },
  stop: { type: 'boolean' },
  simulators: { type: 'string', default: '2' },
  page: { type: 'string', default: '/ios/' },
  screens: { type: 'string' },
});
if (values.stop) {
  await stop();
  process.exit();
}

const queue = [...jobs];
const comparisons = [];
const most = Math.min(MOST, Number(values.simulators) || 2);
// One cannot keep up with the pages of two simulators.
const pixels = Array.from({ length: most }, startPixels);
const taken = new Set();

const again = [];
async function work(count) {
  let simulator;
  while (queue.length && !simulator) {
    for (let number = 1; number <= MOST && !simulator; number += 1) {
      if (taken.has(number)) continue;
      taken.add(number);
      simulator = await claim(number);
      if (!simulator) taken.delete(number);
    }
    if (!simulator) await new Promise((done) => setTimeout(done, 200));
  }
  const works = [];
  for (const phone of simulator?.phones.slice(0, count) ?? []) {
    works.push(shootAll(phone));
    // Pages that load at the same time only wait for each other.
    await Promise.race([works.at(-1), phone.loaded]);
  }
  await Promise.all(works);
  simulator?.free();
}

async function shootAll(phone) {
  for (let job; (job = queue.shift());) {
    const began = performance.now();
    let shot;
    try {
      shot = await shoot(phone, job, values);
    } catch (error) {
      // When one page takes the host app down, the others go with it.
      if (!job.again) {
        again.push({ ...job, again: true });
        continue;
      }
      console.log(`${job.id} ${job.variant}: ${error.message}`);
      process.exitCode = 1;
      continue;
    }
    const time = `${((performance.now() - began) / 1000).toFixed(1)} s`;
    const thrown = [...new Set(shot.errors)].map((error) => `page: ${error}`);
    const error = [shot.error, ...thrown].filter(Boolean).join('  ');
    comparisons.push(compareScreen(pixels[comparisons.length % most], job, { diff: values.diff, error }).then(({ pass, text }) => {
      // The last word on a miss has a page of its own, with no other beside it, unless there are few enough for that at once.
      if (!pass && !thrown.length && !job.again && (shot.isKept || jobs.length > most * PAGES)) return void again.push({ ...job, again: true });
      const [line, ...rest] = text.split('\n');
      console.log([`${line}  ${time}`, ...rest].join('\n'));
      if (!pass) process.exitCode = 1;
    }));
  }
}

const round = async (pages) => {
  taken.clear();
  await Promise.all(Array.from({ length: Math.min(most, queue.length) }, () => work(pages)));
  await Promise.all(comparisons);
};
await round(PAGES);
if (queue.push(...again)) await round(1);
pixels.forEach((one) => one.end());
