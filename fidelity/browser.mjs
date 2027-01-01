// Goes through the simulator's screens in headless browsers on the Mac, for texts.mjs and changed.mjs. chrome.mjs tests the same build.
import { extname } from 'node:path';
import { build } from 'vite';
import { NOW, perform, prepare } from './page.mjs';

/** Nothing is there: the browser gets the build from here and all else is missing. Some of what a page may do, it may only at a safe address. */
export const ORIGIN = 'https://simulator.invalid';
const PAGE = '/ios/index.html';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.avif': 'image/avif', '.webp': 'image/webp', '.woff2': 'font/woff2' };
/** The pages of one browser share a process for the network and one for the graphics. */
const BROWSERS = 6;
const PAGES = 4;

/**
 * Runs in the page before its own scripts. Time goes by with the frames, only while a screen is on its way and nothing is being
 * fetched: how busy the computer is then changes nothing. What a step waits for comes as soon as nothing moves.
 */
function keepTime(pictures) {
  const FRAME = 1000 / 60;
  const nextFrame = window.requestAnimationFrame.bind(window);
  const wait = window.setTimeout.bind(window);
  const timers = new Map();
  let now = 0;
  let count = 0;
  let goesOn = false;
  let isDrawing = false;
  /** A step waits until then at most. */
  let until = 0;
  let still = 0;
  let fetching = 0;
  performance.now = () => now;
  Object.defineProperty(Event.prototype, 'timeStamp', { get: () => now });
  window.requestAnimationFrame = (run) => nextFrame(() => run(now));
  window.setTimeout = (run, ms, ...args) => {
    timers.set(count += 1, { run: () => run(...args), due: now + (Number(ms) || 0) });
    return count;
  };
  // A countdown stands still.
  window.setInterval = () => 0;
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);

  const isFetching = () => document.readyState !== 'complete' || document.querySelector('.nav-loading') || [...document.images].some(({ complete }) => !complete);
  const isMoving = () => window.__busy > 0 || document.getAnimations().some(({ playState, effect }) => playState === 'running' && effect.getComputedTiming().endTime !== Infinity);
  const tick = () => {
    nextFrame(tick);
    if (!goesOn) return;
    // What never comes must not stop it for good.
    fetching = isFetching() ? fetching + 1 : 0;
    if (fetching && fetching < 1200) return;
    now += FRAME;
    // What leaves by itself stays for the picture, however long that takes.
    if (isDrawing) for (const timer of timers.values()) timer.due += FRAME;
    still = isMoving() ? 0 : still + 1;
    if (still > 2) now = Math.max(now, Math.min(until, ...[...timers.values()].map(({ due }) => due)));
    for (const [id, { run }] of [...timers].filter(([, { due }]) => due <= now).sort(([, a], [, b]) => a.due - b.due)) if (timers.delete(id)) run();
  };
  nextFrame(tick);

  let simulator;
  Object.defineProperty(window, '__simulator', {
    get: () => simulator,
    set: (own) => {
      const play = async (steps, options) => {
        for (const step of steps) {
          until = now + (step.wait ?? step.ms ?? (step.hold ? 1000 : 0));
          await own.play([step], { ...options, brisk: true });
        }
      };
      simulator = { ...own, play };
    },
  });

  // Every page and picture there is would come in the background.
  if (!navigator.connection?.saveData) Object.defineProperty(navigator, 'connection', { value: { saveData: true } });

  /** Takes the graphics processor from the glass, or gives it back, one after the other. */
  let lend;
  const { getContext } = OffscreenCanvas.prototype;
  OffscreenCanvas.prototype.getContext = function (kind, ...rest) {
    if (kind !== 'webgl2') return getContext.call(this, kind, ...rest);
    // Without this the glass is that of theme.css, which costs nothing.
    if (!pictures) return null;
    const context = getContext.call(this, kind, ...rest);
    const control = context.getExtension('WEBGL_lose_context');
    let isThere = true;
    let last = Promise.resolve();
    lend = (wanted) => (last = last.then(async () => {
      if (wanted === isThere) return;
      isThere = wanted;
      const told = new Promise((done) => this.addEventListener(wanted ? 'webglcontextrestored' : 'webglcontextlost', done, { once: true }));
      if (wanted) control.restoreContext();
      else control.loseContext();
      await told;
      // It cannot be asked for in the event that took it away.
      await new Promise(nextFrame);
    }));
    lend(false);
    return context;
  };

  /**
   * The glass is drawn only when a screen stands, all of it from what the page then shows. To follow the way there took most of the
   * time, and what it had drawn on the way, in places that differ from time to time, showed in the last bit of a colour.
   */
  const drawGlass = async () => {
    // For a second it takes what has moved for a layer of its own.
    now += 1000;
    for (const timer of timers.values()) timer.due += 1000;
    await Promise.all([...document.querySelectorAll('.sf')].map(({ style }) => Object.assign(new Image(), { crossOrigin: '', src: style.maskImage.slice(5, -2) }).decode().catch(() => {})));
    while (!window.__glassRests) await new Promise(nextFrame);
    await lend(true);
    do await new Promise(nextFrame); while (!window.__glassRests());
  };

  const stand = async (perform, ...args) => {
    isDrawing = false;
    await lend?.(false);
    const answer = JSON.parse(await perform(...args));
    isDrawing = pictures;
    if (pictures && !answer.error) await drawGlass();
    return answer;
  };
  /** Time goes on until the screen stands. */
  window.__go = async (...args) => {
    goesOn = true;
    const answer = await Promise.race([stand(...args), new Promise((done, fail) => wait(() => fail(new Error('the page does not come to rest')), 30_000))]);
    goesOn = false;
    return answer;
  };
}

/**
 * The page as a tree of this repo has it, by the path of each file. This takes two seconds, and a dev server minutes to bring its modules
 * to so many pages. `configFile`: that of another platform.
 */
export async function filesOf(root, configFile) {
  const { output } = await build({ root, configFile, logLevel: 'warn', build: { write: false, copyPublicDir: false, reportCompressedSize: false, chunkSizeWarningLimit: Infinity } });
  const files = new Map(output.map(({ fileName, code, source }) => [`/${fileName}`, code ?? source]));
  // WebKit does not wait for a style before it runs a module, and the lines of a text are measured once.
  for (const [path, page] of files) if (path.endsWith('.html')) files.set(path, String(page).replace(/<link rel="stylesheet"[^>]* href="([^"]+)">/g, (_, path) => `<style>${files.get(path)}</style>`));
  return files;
}

/** Gives a page the file it asks for. `change`: what to make of a text first. */
export function answer(route, files, change = (text) => text) {
  const path = decodeURIComponent(new URL(route.request().url()).pathname).replace(/\/$/, '/index.html');
  const file = files.get(path);
  if (file === undefined) return route.fulfill({ status: 404 });
  return route.fulfill({ contentType: TYPES[extname(path)] ?? 'text/plain', body: typeof file === 'string' ? change(file, path) : Buffer.from(file) });
}

const isBeginOf = (some, all) => some.length <= all.length && some.every((step, i) => step === all[i]);

/** The screens by the ways they lie on, the nearest first, and as few ways as there are. */
export function waysOf(jobs) {
  const left = new Set(jobs.map((job) => ({ job, steps: job.steps.map((step) => JSON.stringify(step)) })).sort((a, b) => b.steps.length - a.steps.length));
  const ways = [];
  for (const last of left) {
    const way = [...left].filter(({ job, steps }) => job.variant === last.job.variant && isBeginOf(steps, last.steps));
    way.forEach((one) => left.delete(one));
    ways.push(way.reverse().map(({ job }) => job));
  }
  return ways;
}

/**
 * Opens the screens of the page in `root`, those that lie on the way to another in passing, and calls `arrive(job, answer)` at each.
 * `answer` is what `perform` gives, with a `picture` if there are to be `pictures`.
 */
export async function visit(launch, root, jobs, arrive, { pictures = false } = {}) {
  const files = await filesOf(root);
  const queue = waysOf(jobs);
  const browsers = await Promise.all(Array.from({ length: BROWSERS }, launch));
  await Promise.all(Array.from({ length: BROWSERS * PAGES }, async (_, i) => {
    const context = await browsers[i % BROWSERS].newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: pictures ? 3 : 1 });
    // For half a second after one image changed its size, WebKit draws all of them worse, unless they ask for the best.
    const head = `<head><script>(${prepare})(${NOW});(${keepTime})(${pictures})</script>${pictures ? '<style>:root { image-rendering: optimizeQuality }</style>' : ''}`;
    await context.route(/./, (route) => answer(route, files, (text, path) => (path === PAGE ? text.replace('<head>', () => head) : text)));
    // A new page for each way would start a process each time.
    let page = await context.newPage();
    const open = async ({ steps, variant, app = [] }, done) => {
      const answer = await page.evaluate(`window.__go(${perform}, ${[steps.slice(done), variant.slice(0, 2), app].map((value) => JSON.stringify(value)).join()})`);
      if (pictures && !answer.error) answer.picture = await page.screenshot({ scale: 'device', animations: 'allow' });
      return answer;
    };
    for (let way; (way = queue.shift());) {
      const [lang, theme] = way[0].variant.split('-');
      let arrived = 0;
      // One page in thousands gets stuck: what fails is tried once more on a page loaded for it.
      for (let tries = 1; arrived < way.length; tries += 1) {
        if (tries > 1) {
          await page.close();
          page = await context.newPage();
        }
        let done = 0;
        let error = await page.goto(`${ORIGIN}${PAGE}?lang=${lang}&theme=${theme}`).then(() => undefined, String);
        for (const [i, job] of way.entries()) {
          // What a failed step leaves behind is no way to the next screen.
          const answer = error ? { errors: [], elements: [] } : await open(job, done).catch((reason) => ({ error: String(reason).split('\n')[0], errors: [], elements: [] }));
          error ??= answer.error;
          if (error && tries < 2) break;
          done = job.steps.length;
          if (i < arrived) continue;
          await arrive(job, { ...answer, error });
          arrived += 1;
        }
      }
    }
  }));
  await Promise.all(browsers.map((browser) => browser.close()));
}
