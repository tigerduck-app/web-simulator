import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const xcrun = (...command) => execFileSync('xcrun', command, { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] });

/** Compiles a Swift file for iOS. `run(language, ...arguments)` runs it in an Xcode simulator that shoot.mjs made, started if none is on, and gives what it prints. */
export function inSimulator(source) {
  const devices = Object.values(JSON.parse(xcrun('simctl', 'list', 'devices', 'available', '--json')).devices).flat().filter(({ name }) => name.startsWith('web-simulator shoot'));
  const device = devices.find(({ state }) => state === 'Booted') ?? devices[0];
  if (!device) throw new Error('this project has no Xcode simulator yet; node fidelity/shoot.mjs makes one');
  /** Its own, for two may run at once. */
  const folder = mkdtempSync(join(tmpdir(), 'web-simulator-swift-'));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  const [tool, about] = ['tool', 'about.plist'].map((name) => join(folder, name));
  writeFileSync(about, `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>app.tigerduck.asks</string>
<key>CFBundleLocalizations</key><array><string>zh-Hant</string><string>en</string></array></dict></plist>`);
  xcrun('--sdk', 'iphonesimulator', 'swiftc', '-O', '-target', `arm64-apple-ios${xcrun('--sdk', 'iphonesimulator', '--show-sdk-version').trim()}-simulator`, source,
    '-o', tool, '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__info_plist', '-Xlinker', about);
  // It stays on, for shoot.mjs may use it meanwhile, whose `--stop` shuts it down.
  if (device.state !== 'Booted') xcrun('simctl', 'bootstatus', device.udid, '-b');
  return { folder, run: (language, ...values) => xcrun('simctl', 'spawn', device.udid, tool, ...values, '-AppleLanguages', `(${language})`) };
}
