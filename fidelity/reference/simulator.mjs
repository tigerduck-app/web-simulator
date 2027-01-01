import { execFile, spawn } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';

export const ROOT = join(import.meta.dirname, '../..');
export const CACHE = join(ROOT, '.cache');
export const VARIANTS = ['zh-light', 'zh-dark', 'en-light', 'en-dark'];
export const version = () => readFileSync(join(CACHE, 'reference/version'), 'utf8').trim();
export const stateOf = (variant) => join(CACHE, 'state', variant);

const BUNDLE = 'org.ntust.app.TigerDuck';
const METADATA = '.com.apple.mobile_container_manager.metadata.plist';
const PRODUCTS = join(CACHE, 'dd/Build/Products');
const LANGUAGES = { zh: ['zh-Hant', 'zh_TW'], en: ['en', 'en_US'] };
const STATUS_BAR = [
  '--time', '2026-12-15T09:41:00.000+08:00', '--dataNetwork', 'wifi', '--wifiMode', 'active', '--wifiBars', '3',
  '--cellularMode', 'active', '--cellularBars', '4', '--batteryState', 'discharging', '--batteryLevel', '100',
];

/** They only load the Mac: a simulator with them is busy for minutes after each start. */
const UNNEEDED = [
  'amsengagementd', 'assistantd', 'assistant_cdmd', 'assistant_service', 'chronod', 'corespeechd', 'corespotlightservice',
  'fitnessintelligenced', 'gamed', 'generativeexperiencesd', 'healthappd', 'healthd', 'homed', 'hybridsearchd',
  'intelligencecontextd', 'intelligenceflowd', 'intelligenceplatformd', 'intelligencetasksd', 'knowledgeconstructiond',
  'mediaanalysisd', 'newsd', 'photoanalysisd', 'searchd', 'siriactionsd', 'siriinferenced', 'siriknowledged', 'sirittsd',
  'spotlightknowledged', 'spotlightknowledged.updater', 'suggestd', 'tipsd', 'weatherd',
];

const run = promisify(execFile);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const simctl = async (...args) => (await run('xcrun', ['simctl', ...args])).stdout.trim();
const nameOf = (variant) => `web-simulator ${variant}`;

/** What Xcode knows of the simulator of that name, if there is one. */
export async function deviceOf(name) {
  const { devices } = JSON.parse(await simctl('list', '-j', 'devices', 'available'));
  return Object.values(devices).flat().find((device) => device.name === name);
}

/** Whether there still was such a process. */
const signal = (pid, name) => {
  try {
    return process.kill(pid, name);
  } catch {
    return false;
  }
};

const launchdOf = async (udid) => (await run('pgrep', ['-f', `launchd_sim.*${udid}`])).stdout.trim().split('\n');

/** Copies the keychain, where the app keeps its sign-ins, to or from the variant's state. The simulator must be off. */
function copyKeychain({ dataPath }, variant, save) {
  const live = join(dataPath, 'Library/Keychains'), kept = join(stateOf(variant), 'keychain');
  const [from, to] = save ? [live, kept] : [kept, live];
  // A state from before the keychain was kept has none.
  if (!existsSync(from)) return;
  mkdirSync(to, { recursive: true });
  for (const file of ['keychain-2-debug.db', 'keychain-2-debug.db-shm', 'keychain-2-debug.db-wal']) {
    rmSync(join(to, file), { force: true });
    if (existsSync(join(from, file))) cpSync(join(from, file), join(to, file), { preserveTimestamps: true });
  }
}

/** Where a simulator that is on keeps the app's files, and what runs its services. */
async function placesOf(udid) {
  const launchd = (await launchdOf(udid)).join();
  const data = await simctl('get_app_container', udid, BUNDLE, 'data');
  // simctl does not find the app group of a build that is not signed.
  const groups = join(data, '../../../Shared/AppGroup');
  const idOf = async (folder) => (await run('plutil', ['-extract', 'MCMMetadataIdentifier', 'raw', join(groups, folder, METADATA)])).stdout.trim();
  const ids = await Promise.all(readdirSync(groups).map(async (folder) => [join(groups, folder), await idOf(folder).catch(() => '')]));
  const group = ids.find(([, id]) => id === `group.${BUNDLE}`)?.[0];
  if (!group) throw new Error('no app group container');
  return { launchd, data, group };
}

/** Copies the app's containers to or from the variant's state. */
async function copyState(udid, variant, { launchd, data, group }, save) {
  await simctl('terminate', udid, BUNDLE).catch(() => {});
  // The preferences service holds what the app set last. Ended this way it writes all of it, also the
  // switch that lets XCTest read the app, before the files are copied.
  const services = (await run('pgrep', ['-P', launchd, '-x', 'cfprefsd']).catch(() => ({ stdout: '' }))).stdout.split('\n').filter(Boolean).map(Number);
  for (const pid of services) signal(pid, 'SIGTERM');
  // It has written after half a second, but may stay for five more.
  for (const end = Date.now() + 500; services.some((pid) => signal(pid, Date.now() < end ? 0 : 'SIGKILL')); await pause(5));
  for (const [name, live] of [['data', data], ['group', group]]) {
    const kept = join(stateOf(variant), name);
    const [from, to] = save ? [live, kept] : [kept, live];
    mkdirSync(to, { recursive: true });
    const contents = (folder) => readdirSync(folder).filter((file) => file !== METADATA);
    for (const file of contents(to)) rmSync(join(to, file), { recursive: true, force: true });
    for (const file of contents(from)) cpSync(join(from, file), join(to, file), { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
  }
}

/** Held until the returned function is called or this process ends. */
function lock(name) {
  mkdirSync(join(CACHE, 'state'), { recursive: true });
  const holder = spawn('lockf', ['-k', join(CACHE, 'state', `${name}.lock`), 'sh', '-c', 'echo; cat'], { stdio: ['pipe', 'pipe', 'inherit'] });
  return new Promise((resolve) => holder.stdout.once('data', () => resolve(() => holder.stdin.end())));
}

/** One simulator starts at a time, and the next waits until its services are quiet, two minutes at most. */
async function boot(udid) {
  const release = await lock('boot');
  try {
    await simctl('bootstatus', udid, '-b');
    const launchd = await launchdOf(udid);
    for (let tries = 0; tries < 60; tries += 1) {
      await pause(2000);
      const processes = (await run('ps', ['-Ao', 'ppid=,pcpu='])).stdout.trim().split('\n').map((line) => line.trim().split(/\s+/));
      if (processes.reduce((sum, [parent, cpu]) => sum + (launchd.includes(parent) ? Number(cpu) : 0), 0) < 40) break;
    }
  } finally {
    release();
  }
}

/** Runs `work(udid)` on the variant's simulator, which is on only meanwhile. */
export async function withSimulator(variant, work) {
  const release = await lock(variant);
  try {
    const device = await deviceOf(nameOf(variant));
    if (!device || !existsSync(join(stateOf(variant), 'version'))) throw new Error(`run fidelity/reference/setup.sh first: ${variant} is not ready`);
    if (device.state === 'Booted') await simctl('shutdown', device.udid);
    copyKeychain(device, variant, false);
    try {
      await boot(device.udid);
      await simctl('status_bar', device.udid, 'override', ...STATUS_BAR);
      // A test cannot change it: the app hears of a new look only without XCTest attached.
      await simctl('ui', device.udid, 'appearance', variant.split('-')[1]);
      // Not while a test starts: XCTest's switch for reading the app would be lost with the service that is told of it.
      await copyState(device.udid, variant, await placesOf(device.udid), false);
      return await work(device.udid);
    } finally {
      await simctl('shutdown', device.udid);
    }
  } finally {
    release();
  }
}

/** Makes the variant's simulator from nothing and signs in, unless that is done for this version. */
export async function prepare(variant) {
  const release = await lock(variant);
  try {
    const done = join(stateOf(variant), 'version');
    const device = await deviceOf(nameOf(variant));
    if (device && existsSync(done) && readFileSync(done, 'utf8') === version()) return;
    const udid = device?.udid ?? await simctl('create', nameOf(variant), 'iPhone 18 Pro', 'iOS27.3');
    if (device?.state === 'Booted') await simctl('shutdown', udid);
    await simctl('erase', udid);
    rmSync(stateOf(variant), { recursive: true, force: true });
    const [language, look] = variant.split('-');
    await boot(udid);
    await simctl('spawn', udid, 'defaults', 'write', '-g', 'AppleLanguages', '-array', LANGUAGES[language][0]);
    await simctl('spawn', udid, 'defaults', 'write', '-g', 'AppleLocale', LANGUAGES[language][1]);
    await simctl('ui', udid, 'appearance', look);
    for (const name of UNNEEDED) await simctl('spawn', udid, 'launchctl', 'disable', `user/foreground/com.apple.${name}`);
    await simctl('shutdown', udid);
    await boot(udid);
    let error = 'the test did not run';
    await runTest(udid, variant, 'testPrepare', { output: stateOf(variant), screens: [] }, (line) => {
      if (line.screen) error = line.error;
    });
    if (!error) {
      await copyState(udid, variant, await placesOf(udid), true);
      // The app makes this half a second after the mailbox opens and counts it as storage: a sign-in ends before that or after.
      for (const end of ['', '-wal', '-shm', '-journal']) rmSync(join(stateOf(variant), `data/Library/Caches/SchoolMail/search-index.sqlite${end}`), { force: true });
      // Neither iOS's question for the camera nor the keyboard's introduction belongs to a screen.
      await simctl('privacy', udid, 'grant', 'camera', BUNDLE);
      await simctl('spawn', udid, 'defaults', 'write', 'com.apple.keyboard.preferences', 'DidShowContinuousPathIntroduction', '-bool', 'true');
    }
    await simctl('shutdown', udid);
    if (error) throw new Error(`${variant}: ${error}`);
    copyKeychain(await deviceOf(nameOf(variant)), variant, true);
    writeFileSync(done, version());
  } finally {
    release();
  }
}

/** Runs one method of SimulatorReferenceTests and gives `onLine` each line it reports. */
export async function runTest(udid, variant, test, plan, onLine) {
  const folder = join(CACHE, 'runs', variant);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  mkdirSync(plan.output, { recursive: true });
  const path = join(folder, 'plan.json');
  writeFileSync(path, JSON.stringify({ variant, ...plan }));
  const tests = readdirSync(PRODUCTS).find((name) => name.endsWith('.xctestrun'));
  const log = join(folder, 'xcodebuild.log');
  let started = false, places;
  // A simulator that has just started sometimes cannot launch the test runner yet.
  for (let tries = 0; tries < 3 && !started; tries += 1) {
    if (tries) await pause(5000);
    const child = spawn('nice', [
      '-n', '15', 'xcodebuild', 'test-without-building', '-xctestrun', join(PRODUCTS, tests), '-destination', `id=${udid}`,
      '-derivedDataPath', folder, `-only-testing:TigerDuckUITests/SimulatorReferenceTests/${test}`,
      '-parallel-testing-enabled', 'NO', '-collect-test-diagnostics', 'never',
    ], { env: { ...process.env, TEST_RUNNER_PLAN: path }, stdio: ['ignore', 'pipe', 'pipe'] });
    writeFileSync(log, '');
    child.stderr.on('data', (data) => appendFileSync(log, data));
    for await (const line of createInterface({ input: child.stdout })) {
      appendFileSync(log, `${line}\n`);
      const report = line.indexOf('[reference] ');
      if (report < 0) continue;
      started = true;
      const said = JSON.parse(line.slice(report + 12));
      if (said.open === undefined) {
        onLine(said);
        continue;
      }
      places ??= await placesOf(udid);
      await copyState(udid, variant, places, false);
      await run('xcrun', ['simctl', 'launch', udid, BUNDLE, ...said.open], { env: { ...process.env, SIMCTL_CHILD_TZ: 'Asia/Taipei' } });
      writeFileSync(join(plan.output, 'opened'), '');
    }
  }
}
