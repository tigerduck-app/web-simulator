// The Android emulator the reference shots are taken on, driven over adb. It never touches another one: the serial is fixed.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

export const ROOT = join(import.meta.dirname, '../..');
/** Beside the iOS simulator's, which has the same folders one level up. */
export const CACHE = join(ROOT, '.cache/android');
export const VARIANTS = ['zh-light', 'zh-dark', 'en-light', 'en-dark'];
export const WIDTH = 412;
export const HEIGHT = 915;
export const SCALE = 3;
/** The version of the app the shots show, and the commit they were taken at while it has no tag yet. */
export const version = () => readFileSync(join(CACHE, 'reference/version'), 'utf8').trim();

export const SDK = process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk');
export const AVD = 'web-simulator-android';
export const PORT = 5584;
export const SERIAL = `emulator-${PORT}`;
export const APP = 'org.ntust.app.tigerduck';
const NOW = '2026-12-15T09:41';
export const LANGUAGES = { zh: 'zh-TW', en: 'en-US' };

const run = promisify(execFile);
export const pause = (ms) => new Promise((done) => setTimeout(done, ms));
export const adb = async (...args) => (await run(join(SDK, 'platform-tools/adb'), ['-s', SERIAL, ...args], { maxBuffer: 1 << 26 })).stdout.trim();
/** The words are joined into one line for the emulator's shell. */
export const shell = (...words) => adb('shell', words.join(' '));

/** Whether the serial is this tool's own emulator and not one that someone else put on its port. */
export async function isOurs() {
  const name = await adb('emu', 'avd', 'name').catch(() => '');
  return name.split('\n')[0].trim() === AVD;
}

/** Held until this process ends: two at once would clear each other's state of the app. Another one's is waited for. */
export function lock() {
  mkdirSync(CACHE, { recursive: true });
  // The emulator is one for all checkouts of this repository, and so is its lock.
  const holder = spawn('lockf', ['-k', join(tmpdir(), `${AVD}.lock`), 'sh', '-c', 'echo; cat'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const waits = setTimeout(() => console.log('waiting for another run on the reference device'), 1000);
  return new Promise((done) => holder.stdout.once('data', () => {
    clearTimeout(waits);
    holder.unref();
    for (const pipe of [holder.stdin, holder.stdout]) pipe.unref();
    done();
  }));
}

/** Starts the reference device, unless it runs. It does without a window, sound and more than two of the Mac's cores. */
export async function boot() {
  if (await isOurs()) return;
  if (await adb('get-state').catch(() => '')) throw new Error(`port ${PORT} has another emulator`);
  spawn(join(SDK, 'emulator/emulator'), ['-avd', AVD, '-port', String(PORT), '-cores', '2', '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot'], { detached: true, stdio: 'ignore' }).unref();
  for (let tries = 0; await shell('getprop sys.boot_completed').catch(() => '') !== '1'; tries += 1) {
    if (tries > 180) throw new Error('the emulator does not start');
    await pause(1000);
  }
  // Its keyboard would greet the first field with a lesson in writing by hand.
  await shell('svc wifi disable; svc data disable; settings put secure stylus_handwriting_enabled 0');
  await pause(5000);
}

/** The status bar's icons, from the left: nothing where a second Wi-Fi sign would be, then full bars of both kinds. */
async function hasRightBar() {
  const { stdout } = await run(join(SDK, 'platform-tools/adb'), ['-s', SERIAL, 'exec-out', 'screencap'], { encoding: 'buffer', maxBuffer: 1 << 26 });
  // Its width, height and two numbers more stand before four bytes for each pixel.
  const at = (x, y) => stdout.readUInt8(16 + 4 * (Math.round(y * SCALE) * WIDTH * SCALE + Math.round(x * SCALE)));
  const ground = at(200, 12);
  const isInk = (x, y) => Math.abs(at(x, y) - ground) > 100;
  const area = Array.from({ length: 24 }, (_, i) => isInk(286 + i, 16.5));
  return !area.includes(true) && isInk(320.3, 16.5) && [335.6, 340.3, 345, 350].every((x) => isInk(x, 16));
}

/** A frozen clock in the app, and Android's demo mode in the status bar: full bars, a full battery, no notifications. */
export async function freeze() {
  await shell(`am broadcast -a ${APP}.debug.SET_CLOCK -n ${APP}/${APP}.debug.DebugClockReceiver --es at ${NOW}`);
  // The emulator's own signal comes and goes, and shows through the demo's.
  await adb('emu', 'gsm', 'signal-profile', '4');
  await shell('settings put global sysui_demo_allowed 1');
  const demo = (command, extras = '') => shell(`am broadcast -a com.android.systemui.demo -e command ${command} ${extras}`);
  const show = async () => {
    await demo('enter');
    await demo('clock', '-e hhmm 0941');
    await demo('battery', '-e level 100 -e plugged false -e powersave false');
    await demo('network', '-e airplane hide');
    await demo('network', '-e wifi show -e level 4 -e fully true');
    await demo('network', '-e mobile show -e datatype none -e level 4 -e fully true');
    await demo('notifications', '-e visible false');
    await pause(300);
  };
  if (await hasRightBar()) return demo('clock', '-e hhmm 0941');
  // It sometimes shows an icon twice, and the bars only once it has drawn itself for the other look.
  for (let tries = 0; ; tries += 1) {
    if (tries > 6) throw new Error("the status bar's icons do not come right");
    if (tries) await demo('exit');
    await show();
    const look = (await shell('cmd uimode night')).includes('yes') ? ['no', 'yes'] : ['yes', 'no'];
    for (const one of look) {
      await shell(`cmd uimode night ${one}`);
      await pause(700);
    }
    if (await hasRightBar()) return;
  }
}

/** Starts the app anew in a language and theme. */
export async function start(variant) {
  const [lang, theme] = variant.split('-');
  await shell(`am force-stop ${APP}`);
  await shell(`cmd uimode night ${theme === 'dark' ? 'yes' : 'no'}`);
  await shell(`cmd locale set-app-locales ${APP} --user 0 --locales ${LANGUAGES[lang]}`);
  await shell(`am start -W -n ${APP}/.MainActivity`);
}

const ENTITIES = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' };
const plain = (text) => text.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code)).replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all).replace(/\s+/g, ' ').trim();

/** Android's accessibility tree, as `uiautomator` writes it. */
async function tree() {
  for (let tries = 0; tries < 4; tries += 1) {
    const said = await shell('uiautomator dump /sdcard/tree.xml').catch((error) => error.message);
    if (!said.includes('dumped to')) {
      await pause(500);
      continue;
    }
    const xml = await adb('exec-out', 'cat', '/sdcard/tree.xml');
    const root = { children: [], attributes: {} };
    const open = [root];
    for (const [, closes, body, single] of xml.matchAll(/<(\/)?node\b([^>]*?)(\/)?>/g)) {
      if (closes) open.pop();
      else {
        const node = { children: [], attributes: Object.fromEntries([...body.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, plain(value)])) };
        open.at(-1).children.push(node);
        if (!single) open.push(node);
      }
    }
    return root;
  }
  throw new Error('uiautomator gives no tree');
}

const textsIn = (node) => {
  const own = node.attributes['content-desc'] || node.attributes.text;
  return [own, ...node.children.flatMap(textsIn)].filter(Boolean);
};
const KINDS = { EditText: 'field', CheckBox: 'switch', Switch: 'switch', SeekBar: 'slider', ImageView: 'image' };

/**
 * What the screen shows, in the form of the reference shots' .json: a control carries the texts in it, joined as TalkBack reads
 * them, and those texts follow it as elements of their own.
 */
export async function elements() {
  const found = [];
  const walk = (node, control) => {
    const { attributes: at } = node;
    const [left, top, right, bottom] = (at.bounds ?? '').match(/-?\d+/g)?.map((side) => side / SCALE) ?? [0, 0, 0, 0];
    const named = KINDS[at.class?.split('.').at(-1)];
    const presses = at.clickable === 'true' || at['long-clickable'] === 'true';
    const own = at.password === 'true' ? '•'.repeat(at.text.length) : at['content-desc'] || at.text;
    const kind = named ?? (presses ? 'button' : own ? 'text' : undefined);
    // One that is described by the very text in it says it once.
    const label = kind === 'button' || kind === 'switch' ? [...new Set(textsIn(node))].join(', ') : own;
    // What a sheet leaves of the page takes a tap for a close, and Android lists it as large as the screen, sheet and all.
    const isUnderSheet = label === 'Close' || label === '關閉' ? left === 0 && top === 0 : false;
    // A chip is a button with a switch in it that has no name of its own.
    const isPart = named === 'switch' && !label && control !== undefined;
    if (kind && !isUnderSheet && !isPart && at.package === APP && right > left && bottom > top) {
      const round = (value) => Math.round(value * 100) / 100;
      // Only the items of the bar at the foot of the screen are as tall as that there.
      const isTab = kind === 'button' && top > HEIGHT - 120 && bottom - top > 56;
      found.push({
        kind: isTab ? 'tab' : kind,
        label: label ?? '',
        value: at.checkable === 'true' ? String(Number(at.checked === 'true')) : '',
        frame: [left, top, right - left, bottom - top].map(round),
        enabled: at.enabled === 'true',
        selected: at.selected === 'true',
        ...(control && { in: control }),
      });
    }
    node.children.forEach((child) => walk(child, presses ? label : control));
  };
  walk(await tree());
  return found;
}

/** The element whose label fits, waited for. */
export async function find({ label, match = 'equals', kind, index = 0 }, ms = 8000) {
  const fits = { equals: (text) => text === label, prefix: (text) => text.startsWith(label), contains: (text) => text.includes(label) }[match];
  const end = Date.now() + ms;
  for (;;) {
    const all = await elements();
    const one = all.filter((element) => fits(element.label) && (!kind || element.kind === kind))[index];
    if (one) return one;
    if (Date.now() > end) throw new Error(`no ${kind ?? 'element'} "${label}" on the screen, which has: ${all.map((element) => element.label).filter(Boolean).join(' | ')}`);
    await pause(200);
  }
}

const px = (value) => Math.round(value * SCALE);
const middle = ({ frame: [x, y, w, h] }) => [x + w / 2, y + h / 2];
export const tapAt = ([x, y]) => shell(`input tap ${px(x)} ${px(y)}`);
/** A finger that stays is a swipe to where it is. */
export const holdAt = ([x, y], ms) => shell(`input swipe ${px(x)} ${px(y)} ${px(x)} ${px(y)} ${ms}`);
const DRAG_MOVES = 6;
/** The app takes a finger for a drag once it has gone 8 dp. */
const STARTS = 9;
/**
 * Goes just far enough to be a drag, rests, goes on and rests before it lifts. Android gives an app a finger's place as it reckons it
 * for the frame, so without the rests a drag ends some points off, each time elsewhere.
 */
export function dragFrom([x, y], [toX, toY]) {
  const far = Math.hypot(toX - x, toY - y);
  const event = (name, share) => `input motionevent ${name} ${px(x + (toX - x) * share)} ${px(y + (toY - y) * share)}`;
  const first = Math.min(1, STARTS / far);
  const moves = Array.from({ length: DRAG_MOVES }, (_, i) => event('MOVE', first + ((1 - first) * (i + 1)) / DRAG_MOVES));
  return shell([event('DOWN', 0), 'sleep 0.1', event('MOVE', first), 'sleep 0.1', event('MOVE', first), 'sleep 0.1', ...moves, 'sleep 0.15', event('MOVE', 1), 'sleep 0.05', event('UP', 1)].join('; '));
}
const tap = async (target) => tapAt(middle(await find(target)));

/** Between these heights scrollTo leaves an element. */
const [HIGHEST, LOWEST] = [100, 800];
const DIRECTIONS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

const TIME = /^(.* )?(\d\d):(\d\d)$/;
const POINTS_PER_MINUTE = 0.9;
/** Has the time machine stand at `wanted`, a time in the class it stands in: a drag ends up to 8 dp off, for the app takes that much of its start for none. */
async function nudge(at, wanted) {
  const minutes = (label) => Number(label.match(TIME)[2]) * 60 + Number(label.match(TIME)[3]);
  for (let tries = 0; tries < 12; tries += 1) {
    const now = (await elements()).find(({ kind, label }) => kind === 'text' && TIME.test(label) && !label.includes(' - '))?.label;
    if (now === wanted) return;
    if (!now) break;
    const off = (minutes(wanted) - minutes(now)) * POINTS_PER_MINUTE;
    await dragFrom(at, [at[0] - off - Math.sign(off) * 8, at[1]]);
    await pause(300);
  }
  throw new Error(`the time machine does not come to stand at ${wanted}`);
}

/** Performs one step of `screens/`, its targets as `plainStep` leaves them, their keys looked up in `strings`. */
export async function perform(step, strings) {
  const target = (value) => (value.key ? { ...value, label: strings[value.key] } : value);
  if ('tab' in step) await tap({ label: strings[step.tab], match: 'contains', kind: 'tab' });
  else if ('tap' in step) await tap(target(step.tap));
  else if ('hold' in step) await holdAt(middle(await find(target(step.hold))), 1000);
  else if ('press' in step) await holdAt(middle(await find(target(step.press))), step.ms);
  else if ('at' in step) await (step.ms ? holdAt(step.at, step.ms) : tapAt(step.at));
  else if ('drag' in step) await dragFrom(step.drag, step.to);
  else if ('swipe' in step) {
    const [x, y] = middle(await find(target(step.swipe)));
    const [dx, dy] = DIRECTIONS[step.dir];
    await dragFrom([x, y], [x + dx * step.by, y + dy * step.by]);
  } else if ('scrollTo' in step) {
    for (let tries = 0; ; tries += 1) {
      const all = await elements();
      const { label, match = 'equals', kind } = target(step.scrollTo);
      const one = all.find((element) => (match === 'equals' ? element.label === label : element.label.includes(label)) && (!kind || element.kind === kind));
      if (one && one.frame[1] >= HIGHEST && one.frame[1] + one.frame[3] <= LOWEST) break;
      if (tries > 15) throw new Error(`cannot scroll to ${label}`);
      const by = one && one.frame[1] < HIGHEST ? 200 : -200;
      await dragFrom([206, 460], [206, 460 + by]);
      await pause(300);
    }
  } else if ('type' in step) {
    await tap(target(step.into));
    await pause(500);
    await shell(`input text '${step.type.replaceAll(' ', '%s')}'`);
  } else if ('back' in step) await shell('input keyevent BACK');
  else if (step.nudge) await nudge(step.nudge, target(step.waitFor).label);
  else if ('waitFor' in step) await find(target(step.waitFor));
  else if ('wait' in step) await pause(step.wait);
  else throw new Error(`no such step on Android: ${JSON.stringify(step)}`);
  await pause(600);
}
export { tap };

/** The app keeps the demo account in the language it was signed in with, the classmate's name for one, so it is signed in once in each. */
const stateOf = (lang) => `state-${lang}.tar`;

/** Keeps the app's files as they are after its sign-in, and puts them back, so that every screen starts from the same. */
export async function saveState(lang) {
  await shell(`am force-stop ${APP}`);
  await shell(`run-as ${APP} sh -c 'tar cf - files databases shared_prefs no_backup' > /data/local/tmp/${stateOf(lang)}`);
  await adb('pull', `/data/local/tmp/${stateOf(lang)}`, join(CACHE, stateOf(lang)));
}

/** Leaves the app stopped, and without what it keeps. */
export async function wipe() {
  await shell(`am force-stop ${APP}`);
  await shell(`run-as ${APP} rm -rf files databases shared_prefs no_backup`);
}

export async function restoreState(lang) {
  const [kept, there] = [join(CACHE, stateOf(lang)), `/data/local/tmp/${stateOf(lang)}`];
  if (!existsSync(kept)) throw new Error('no state of the signed-in app: run android/fidelity/setup.mjs');
  if (!await shell(`ls ${there}`).catch(() => '')) await adb('push', kept, there);
  await shell(`chmod 644 ${there}`);
  await wipe();
  await shell(`run-as ${APP} tar xf ${there}`);
}

export async function picture(path) {
  mkdirSync(dirname(path), { recursive: true });
  const { stdout } = await run(join(SDK, 'platform-tools/adb'), ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { encoding: 'buffer', maxBuffer: 1 << 26 });
  writeFileSync(path, stdout);
}

/** Waits until two pictures in a row are the same. */
export async function still(path) {
  let last;
  for (let tries = 0; tries < 12; tries += 1) {
    await picture(path);
    const now = createHash('sha256').update(readFileSync(path)).digest('hex');
    if (now === last) return;
    last = now;
    await pause(300);
  }
  throw new Error('the app never rests');
}
