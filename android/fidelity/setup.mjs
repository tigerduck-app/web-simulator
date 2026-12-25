#!/usr/bin/env node
// Makes the reference device and signs the app in to its demo account: setup.mjs <the app's checkout, built with :app:assemblePlayDebug>
// It uses the system image and tools the Android SDK here already has and downloads nothing. Run it again after each new build of the app.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { adb, APP, AVD, CACHE, elements, find, freeze, isOurs, pause, PORT, ROOT, saveState, SDK, shell, tap, tapAt } from './device.mjs';

const IMAGE = 'system-images;android-37.1;google_apis_playstore_ps16k;arm64-v8a';
/** 412 x 915 dp at three pixels each, no cutout, and little room, for it holds one app. */
const HARDWARE = {
  'hw.lcd.width': 1236, 'hw.lcd.height': 2745, 'hw.lcd.density': 480, 'hw.mainKeys': 'no', 'hw.keyboard': 'yes', 'hw.ramSize': 3072, 'hw.gpu.enabled': 'yes', 'hw.gpu.mode': 'host',
  'hw.sdCard': 'no', 'hw.audioInput': 'no', 'hw.audioOutput': 'no', 'hw.camera.back': 'none', showDeviceFrame: 'no', 'disk.dataPartition.size': '4G', 'vm.heapSize': '512M',
};

const repo = process.argv[2];
if (!repo) throw new Error('name the checkout of tigerduck-app-android');
// The app's Gradle puts what it builds outside the checkout.
const outputs = [join(repo, 'app/build'), join(homedir(), '.tigerduck-build/checkouts', relative(homedir(), repo), 'app')];
const apk = outputs.flatMap((folder) => globSync(join(folder, 'outputs/apk/play/debug/*.apk')))[0];
if (!apk) throw new Error('no debug build of the Play edition: ./gradlew :app:assemblePlayDebug');
const demo = JSON.parse(readFileSync(join(repo, 'app/src/main/assets/demo.json'), 'utf8'));

const avd = join(homedir(), '.android/avd', `${AVD}.avd`);
if (!existsSync(avd)) {
  execFileSync(join(SDK, 'cmdline-tools/latest/bin/avdmanager'), ['create', 'avd', '-n', AVD, '-k', IMAGE], { input: 'no\n', stdio: ['pipe', 'ignore', 'inherit'] });
  const file = join(avd, 'config.ini');
  const kept = readFileSync(file, 'utf8').split('\n').filter((line) => line && !(line.split('=')[0] in HARDWARE) && !line.startsWith('sdcard.'));
  writeFileSync(file, `${[...kept, ...Object.entries(HARDWARE).map((pair) => pair.join('='))].join('\n')}\n`);
}
if (!await isOurs()) {
  if (await adb('get-state').catch(() => '')) throw new Error(`port ${PORT} has another emulator`);
  spawn(join(SDK, 'emulator/emulator'), ['-avd', AVD, '-port', String(PORT), '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot'], { detached: true, stdio: 'ignore' }).unref();
}
for (let tries = 0; await shell('getprop sys.boot_completed').catch(() => '') !== '1'; tries += 1) {
  if (tries > 180) throw new Error('the emulator does not start');
  await pause(1000);
}

// The demo account needs no server, and without one every shot is the same.
await shell('svc wifi disable; svc data disable');
await shell('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0');
await adb('install', '-r', apk);
await shell(`pm clear ${APP}`);
await shell(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
await shell(`appops set ${APP} SCHEDULE_EXACT_ALARM allow`);
await shell(`dumpsys deviceidle whitelist +${APP}`);
await shell(`cmd locale set-app-locales ${APP} --user 0 --locales en-US`);
await shell(`am start -W -n ${APP}/.MainActivity`);

/** The page's own button at its foot. The arrows beside the dots have the same name and are square. */
async function next() {
  await pause(1200);
  const button = (await elements()).find(({ kind, label, frame }) => kind === 'button' && label === 'Next' && frame[2] > 100);
  if (!button) throw new Error('this page of the first run has no Next');
  await tapAt([button.frame[0] + button.frame[2] / 2, button.frame[1] + button.frame[3] / 2]);
}
const typed = (text) => shell(`input text '${text.replaceAll("'", "'\\''")}'`);

await find({ label: 'Welcome to TigerDuck' });
// The clock first: the demo account moves its dates to the day it signs in on.
await freeze();
await next();
await find({ label: 'Privacy & terms' });
for (const { frame: [x, y, w, h] } of (await elements()).filter(({ kind, frame }) => kind === 'switch' && frame[0] < 100)) await tapAt([x + w / 2, y + h / 2]);
await next();
for (const page of ['TigerSync', 'Wear OS support']) {
  await find({ label: page });
  await next();
}
await tap({ label: 'Student ID' });
await pause(1000);
await typed(demo.studentId);
await tap({ label: 'Password', kind: 'text' });
await pause(1000);
await typed(demo['school-password']);
await shell('input keyevent ENTER');
await find({ label: 'Notification & reminder permissions' }, 15_000);
await shell('input swipe 600 2100 600 900 300');
await next();
await find({ label: "You're all set!" });
await tap({ label: 'Start using TigerDuck', kind: 'button' });
await find({ label: 'Time machine' });
await pause(3000);
await saveState();

mkdirSync(join(CACHE, 'reference'), { recursive: true });
writeFileSync(join(CACHE, 'reference/version'), readFileSync(join(repo, 'app/build.gradle.kts'), 'utf8').match(/versionName = "([^"]+)"/)[1]);
mkdirSync(join(CACHE, 'fonts'), { recursive: true });
for (const font of ['Roboto-Regular.ttf', 'NotoSansCJK-Regular.ttc']) await adb('pull', `/system/fonts/${font}`, join(CACHE, 'fonts', font));
execFileSync(process.execPath, [join(ROOT, 'android/demo/sync.mjs'), repo], { stdio: 'inherit' });
execFileSync('uv', ['run', '--quiet', '--no-project', '--with', 'fonttools', 'python', join(import.meta.dirname, 'fonts.py')], { stdio: 'inherit' });
console.log('the reference device is ready: node android/fidelity/capture.mjs');
