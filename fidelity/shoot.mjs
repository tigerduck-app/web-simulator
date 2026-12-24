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
import { CACHE } from './reference/simulator.mjs';

const HOST = join(dirname(fileURLToPath(import.meta.url)), 'host');
const SERVER = 'http://localhost:5190';
const FIRST_PORT = 5191;
const MOST = 4;
const DEVICE = 'com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro';
const RUNTIME = 'com.apple.CoreSimulator.SimRuntime.iOS-27-3';
const BUNDLE = 'app.tigerduck.simulator.shoot';
const NOW = Date.parse('2026-12-15T09:41:00+08:00');

const run = promisify(execFile);
const simctl = async (...args) => (await run('xcrun', ['simctl', ...args])).stdout.trim();
const nameOf = (number) => `web-simulator shoot ${number}`;

const build = createHash('sha256').update(['Host.swift', 'Info.plist', 'build.sh'].map((file) => readFileSync(join(HOST, file))).join()).digest('hex').slice(0, 12);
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
 * One Xcode simulator and the host app on it, which asks for a command and brings its answer with
 * the next question. Listening on the simulator's port also keeps other runs off it.
 */
async function claim(number) {
  const server = await listen(FIRST_PORT + number - 1);
  if (!server) return null;
  const phone = { device: '', question: null, answered: null, arrived: null };
  server.on('request', async (request, response) => {
    const query = new URL(request.url, SERVER).searchParams;
    let body = '';
    for await (const chunk of request) body += chunk;
    if (query.get('build') !== build) return response.writeHead(409).end();
    phone.device = query.get('device');
    phone.question = response;
    response.on('close', () => { if (phone.question === response) phone.question = null; });
    phone.arrived?.();
    phone.answered?.(body);
  });
  const asks = (ms) => phone.question ? true : new Promise((done) => {
    const timer = setTimeout(done, ms, false);
    phone.arrived = () => { clearTimeout(timer); done(true); };
  });
  const start = async (wait) => {
    if (await asks(wait)) return;
    const { devices } = JSON.parse(await simctl('list', 'devices', 'available', '-j'));
    const device = Object.values(devices).flat().find(({ name }) => name === nameOf(number))?.udid ?? await simctl('create', nameOf(number), DEVICE, RUNTIME);
    await simctl('bootstatus', device, '-b');
    await simctl('install', device, await hostApp());
    await simctl('launch', '--terminate-running-process', device, BUNDLE, String(FIRST_PORT + number - 1), build);
    if (!await asks(30_000)) throw new Error(`${nameOf(number)}: the host app does not answer`);
  };
  await start(700);
  return {
    /** Loads a page, when there is a url, and runs a script in it. */
    async ask(command) {
      await start(3000);
      const text = await new Promise((done) => {
        const timer = setTimeout(done, 60_000, '');
        phone.answered = (body) => { clearTimeout(timer); done(body); };
        phone.question.end(JSON.stringify(command));
        phone.question = null;
      });
      phone.answered = null;
      if (!text) throw new Error('the page gave no answer');
      const answer = JSON.parse(text);
      if (answer.failed) throw new Error(answer.failed);
      return answer;
    },
    async picture(path) {
      mkdirSync(dirname(path), { recursive: true });
      const draft = `${path}.${process.pid}`;
      await simctl('io', phone.device, 'screenshot', '--type=png', '--mask=ignored', draft);
      renameSync(draft, path);
    },
    free() {
      server.close();
      server.closeAllConnections();
    },
  };
}

/** Runs in the page before its own scripts. */
function prepare(now) {
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.dataset.instant = '';

  // shortcut: Intl.DateTimeFormat's format() without a date still tells the real time.
  const RealDate = Date;
  window.Date = new Proxy(RealDate, {
    construct: (target, args, self) => Reflect.construct(target, args.length ? args : [now], self),
    apply: () => new RealDate(now).toString(),
    get: (target, key) => (key === 'now' ? () => now : Reflect.get(target, key)),
  });
  RealDate.prototype.constructor = window.Date;

  const errors = window.__errors = [];
  addEventListener('error', ({ message, filename, lineno, target }) => {
    errors.push(message ? `${message} (${filename}:${lineno})` : `could not load ${target.src ?? target.href}`);
  }, true);
  addEventListener('unhandledrejection', ({ reason }) => errors.push(`unhandled: ${reason?.message ?? reason}`));
  const report = console.error;
  console.error = (...args) => {
    const [text, ...rest] = args;
    errors.push([String(text).replace(/%[sdioO]/g, () => rest.shift()), ...rest].join(' '));
    report.apply(console, args);
  };

  // An edit made during a shot must not change the page under it.
  window.WebSocket = class extends WebSocket {
    constructor(url, protocols) {
      super(url, protocols);
      if (protocols === 'vite-hmr') this.addEventListener('message', (event) => JSON.parse(event.data).type !== 'connected' && event.stopImmediatePropagation());
    }
  };
}

/** Runs in the page: plays steps and tells what the screen then holds. */
async function perform(steps, lang, app, last) {
  const errors = window.__errors;
  for (let i = 0; !window.__simulator && i < (errors.length ? 20 : 200); i += 1) await new Promise((done) => setTimeout(done, 50));
  const simulator = window.__simulator;
  let error = simulator ? undefined : 'the page did not set window.__simulator';
  if (simulator) {
    try {
      await simulator.settled();
      await simulator.play(steps, { lang, instant: true, app });
    } catch (reason) {
      error = reason.message;
    }
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
    await simulator.settled();
    // What leaves by itself, as a toast does, stays for the picture.
    if (last) for (let timer = setTimeout(() => {}); timer > 0; timer -= 1) clearTimeout(timer);
    // A page that never rests has its picture taken all the same.
    const end = performance.now() + 3000;
    while (!window.__glassRests?.() && performance.now() < end) await new Promise(requestAnimationFrame);
  }
  // A module that does not compile fails without saying why, and Vite's reply does.
  if (errors.length) {
    await Promise.all(performance.getEntriesByType('resource').map(async ({ name }) => {
      const response = await fetch(name).catch(() => null);
      if (response && !response.ok) errors.push((await response.text()).match(/"message":"(.*?)","stack"/)?.[1] ?? `${name}: ${response.status}`);
    }));
  }
  return JSON.stringify({ error, absent: !simulator, errors: errors.splice(0), elements: simulator?.elements() ?? [] });
}

async function shoot(phone, job, { page, steps: each }) {
  const [lang, theme] = job.variant.split('-');
  // What a step scrolls to may be out of sight at the end, under a sheet, but not in the screens this one comes from.
  const app = [];
  for (const id of job.chain) {
    const reference = `${referenceOf({ ...job, id })}.json`;
    if (existsSync(reference)) app.push(...JSON.parse(readFileSync(reference, 'utf8')));
  }
  const play = (steps, last, url) => phone.ask({
    url,
    start: `(${prepare})(${NOW})`,
    script: `return (${perform})(${[steps, lang, app, last].map((value) => JSON.stringify(value)).join()})`,
  });
  const url = `${SERVER}${page}?lang=${lang}&theme=${theme}`;
  const [first, ...others] = each ? [[], ...job.steps.map((step) => [step])] : [job.steps];
  let answer = await play(first, !others.length, url);
  // Vite may have rebuilt its packages under the page, or a file may have been half written or swapped for a
  // new one, whose context no provider on the page belongs to.
  if (answer.absent || answer.errors.some((error) => error.includes('above it'))) answer = await play(first, !others.length, url);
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
  return { error: answer.error, errors };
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

const pixels = startPixels();
const queue = [...jobs];
const comparisons = [];
const most = Math.min(MOST, Number(values.simulators) || 2);
const taken = new Set();

const again = [];
async function work() {
  let phone;
  while (queue.length && !phone) {
    for (let number = 1; number <= MOST && !phone; number += 1) {
      if (taken.has(number)) continue;
      taken.add(number);
      phone = await claim(number);
      if (!phone) taken.delete(number);
    }
    if (!phone) await new Promise((done) => setTimeout(done, 200));
  }
  for (let job; (job = queue.shift());) {
    const began = performance.now();
    let shot;
    try {
      shot = await shoot(phone, job, values);
    } catch (error) {
      console.log(`${job.id} ${job.variant}: ${error.message}`);
      process.exitCode = 1;
      continue;
    }
    const time = `${((performance.now() - began) / 1000).toFixed(1)} s`;
    comparisons.push(compareScreen(pixels, job, { diff: values.diff, error: shot.error }).then(({ pass, text }) => {
      // The Xcode simulator now and then draws its black island into a picture. A second picture tells it from a difference of ours.
      if (!pass && !job.again && text.includes(' at 176,0 ')) return void again.push({ ...job, again: true });
      const [line, ...rest] = text.split('\n');
      console.log([`${line}  ${time}`, ...rest, ...new Set(shot.errors.map((error) => `    page: ${error}`))].join('\n'));
      if (!pass) process.exitCode = 1;
    }));
  }
  phone?.free();
}

const round = async () => {
  taken.clear();
  await Promise.all(Array.from({ length: Math.min(most, queue.length) }, work));
  await Promise.all(comparisons);
};
await round();
if (queue.push(...again)) await round();
pixels.end();
