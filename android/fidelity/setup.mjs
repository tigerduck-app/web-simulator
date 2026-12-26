#!/usr/bin/env node
// Makes the reference device and signs the app in to its demo account: setup.mjs <the app's checkout, built with :app:assemblePlayDebug>
// It uses the system image and tools the Android SDK here already has and downloads nothing. Run it again after each new build of the app.
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { adb, APP, AVD, boot, CACHE, elements, find, freeze, LANGUAGES, lock, pause, ROOT, saveState, SDK, shell, tap, tapAt, wipe } from './device.mjs';

const IMAGE = 'system-images;android-37.1;google_apis_playstore_ps16k;arm64-v8a';
/** 412 x 915 dp at three pixels each, no cutout, and little room, for it holds one app. */
const HARDWARE = {
  'hw.lcd.width': 1236, 'hw.lcd.height': 2745, 'hw.lcd.density': 480, 'hw.mainKeys': 'no', 'hw.keyboard': 'yes', 'hw.ramSize': 3072, 'hw.gpu.enabled': 'yes', 'hw.gpu.mode': 'host',
  'hw.sdCard': 'no', 'hw.audioInput': 'no', 'hw.audioOutput': 'no', 'hw.camera.back': 'none', showDeviceFrame: 'no', 'disk.dataPartition.size': '4G', 'vm.heapSize': '512M',
};

await lock();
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
await boot();

// The demo account needs no server, and `boot` leaves it none, for then every shot is the same.
await shell('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0');
await adb('install', '-r', apk);

const texts = (name) => {
  const { shared, android } = JSON.parse(readFileSync(join(repo, `app-translation/source/${name}.json`), 'utf8'));
  return { ...shared, ...android };
};
const TEXTS = { en: texts('en'), zh: texts('zh-Hant') };

await shell(`pm clear ${APP}`);
for (const lang of ['en', 'zh']) {
  await signIn(TEXTS[lang], LANGUAGES[lang]);
  await saveState(lang);
}

mkdirSync(join(CACHE, 'reference'), { recursive: true });
writeFileSync(join(CACHE, 'reference/version'), readFileSync(join(repo, 'app/build.gradle.kts'), 'utf8').match(/versionName = "([^"]+)"/)[1]);
mkdirSync(join(CACHE, 'fonts'), { recursive: true });
for (const font of ['Roboto-Regular.ttf', 'NotoSansCJK-Regular.ttc']) await adb('pull', `/system/fonts/${font}`, join(CACHE, 'fonts', font));
execFileSync(process.execPath, [join(ROOT, 'android/demo/sync.mjs'), repo], { stdio: 'inherit' });
execFileSync('uv', ['run', '--quiet', '--no-project', '--with', 'fonttools', 'python', join(import.meta.dirname, 'fonts.py')], { stdio: 'inherit' });
console.log('the reference device is ready: node android/fidelity/capture.mjs');

/** Goes through the first run of the app and signs in to its demo account. */
async function signIn(t, tag) {
  // Its files alone: to clear the app would take its key too, without which the state kept before is lost.
  await wipe();
  await shell(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
  await shell(`appops set ${APP} SCHEDULE_EXACT_ALARM allow`);
  await shell(`dumpsys deviceidle whitelist +${APP}`);
  await shell(`cmd locale set-app-locales ${APP} --user 0 --locales ${tag}`);
  await shell(`am start -W -n ${APP}/.MainActivity`);

  /** The page's own button at its foot. The arrows beside the dots have the same name and are square. */
  async function next() {
    await pause(1200);
    const button = (await elements()).find(({ kind, label, frame }) => kind === 'button' && label === t.action_next && frame[2] > 100);
    if (!button) throw new Error('this page of the first run has no Next');
    await tapAt([button.frame[0] + button.frame[2] / 2, button.frame[1] + button.frame[3] / 2]);
  }
  const typed = (text) => shell(`input text '${text.replaceAll("'", "'\\''")}'`);

  await find({ label: t.onboarding_welcome_title });
  // The clock first: the demo account moves its dates to the day it signs in on.
  await freeze();
  await next();
  await find({ label: t.onboarding_privacy_title });
  for (const { frame: [x, y, w, h] } of (await elements()).filter(({ kind, frame }) => kind === 'switch' && frame[0] < 100)) await tapAt([x + w / 2, y + h / 2]);
  await next();
  for (const page of [t.onboarding_sync_title, t.onboarding_flavor_play_title]) {
    await find({ label: page });
    await next();
  }
  await tap({ label: t.sign_in_student_id });
  await pause(1000);
  await typed(demo.studentId);
  await tap({ label: t.sign_in_password, kind: 'text' });
  await pause(1000);
  await typed(demo['school-password']);
  await shell('input keyevent ENTER');
  await find({ label: t.onboarding_permissions_title }, 15_000);
  await shell('input swipe 600 2100 600 900 300');
  await next();
  await find({ label: t.onboarding_ready_title });
  await tap({ label: t.onboarding_start_button, kind: 'button' });
  await find({ label: t.home_time_slider_title });
  await pause(3000);
  await letPictures(t);
}

/** The library's pass is black in a picture until the switch that the debug build has for that is on, at the foot of Settings. */
async function letPictures(t) {
  await tap({ label: t.feature_more_short, kind: 'tab' });
  await tap({ label: t.feature_settings, kind: 'button' });
  await pause(1500);
  const label = 'Disable screen-capture protection';
  for (let tries = 0; tries < 12 && !(await elements()).some((one) => one.label.includes(label)); tries += 1) await shell('input swipe 600 2000 600 500 200');
  await pause(500);
  await tap({ label, match: 'contains' });
  await pause(1500);
}
