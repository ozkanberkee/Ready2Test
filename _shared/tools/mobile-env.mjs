#!/usr/bin/env node
/**
 * Mobile test environment check (_shared/mobile.md §4). Installs nothing: it reports what is ready, what is missing
 * and the command for each missing step. Installing software or creating an AVD needs the user's explicit approval.
 *
 *   node mobile-env.mjs [--avd <name>] [--json <out.json>]
 *
 * Exit codes: 0 = Android ready, 1 = something is missing for Android, 2 = tool error.
 * iOS is checked only on macOS; elsewhere it is reported as "skipped" (not an error).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync, realpathSync } from 'node:fs';
import { homedir, platform as osPlatform } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_LEVEL = '34';
const ABI = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64';
export const SYSTEM_IMAGE = `system-images;android-${API_LEVEL};google_apis;${ABI}`;

function run(cmd, args = []) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 30_000, shell: process.platform === 'win32' });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
}

function sdkRoot(env, os) {
  const fromEnv = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
  if (fromEnv) return fromEnv;
  const guesses = {
    win32: env.LOCALAPPDATA ? [join(env.LOCALAPPDATA, 'Android', 'Sdk')] : [],
    darwin: [join(homedir(), 'Library', 'Android', 'sdk')],
    linux: [join(homedir(), 'Android', 'Sdk')],
  }[os] ?? [];
  return guesses.find((g) => existsSync(g)) ?? null;
}

/** Collects the raw state of the machine. Only reads; every command is a query. */
export function detect({ avd, env = process.env, os = osPlatform() } = {}) {
  const exe = (name) => (os === 'win32' ? { bat: `${name}.bat`, exe: `${name}.exe` } : { bat: name, exe: name });
  const sdk = sdkRoot(env, os);
  const at = (...p) => (sdk ? join(sdk, ...p) : null);
  const java = run('java', ['-version']);
  const javaMajor = Number(java.out.match(/version "(\d+)/)?.[1] ?? 0);
  const sdkmanager = at('cmdline-tools', 'latest', 'bin', exe('sdkmanager').bat);
  const adb = at('platform-tools', exe('adb').exe);
  const emulator = at('emulator', exe('emulator').exe);
  // Any image flavour of the API level counts (google_apis, google_apis_playstore, default).
  const imagesDir = at('system-images', `android-${API_LEVEL}`);
  const images = imagesDir && existsSync(imagesDir) ? readdirSync(imagesDir).filter((f) => existsSync(join(imagesDir, f, ABI))).map((f) => `${f}/${ABI}`) : [];
  const avdHome = env.ANDROID_AVD_HOME || join(homedir(), '.android', 'avd');
  const avds = existsSync(avdHome) ? readdirSync(avdHome).filter((f) => f.endsWith('.ini')).map((f) => f.slice(0, -4)) : [];
  const devices = adb && existsSync(adb)
    ? run(adb, ['devices']).out.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((p) => p[1] === 'device').map((p) => p[0])
    : [];
  const appium = run('appium', ['--version']);
  const drivers = appium.ok ? run('appium', ['driver', 'list', '--installed']).out : '';
  const state = {
    os, sdk, javaMajor,
    sdkmanager: Boolean(sdkmanager && existsSync(sdkmanager)),
    adb: Boolean(adb && existsSync(adb)),
    emulator: Boolean(emulator && existsSync(emulator)),
    systemImages: images,
    avd: avd ?? null, avds, devices,
    appium: appium.ok ? appium.out.split('\n').pop() : null,
    uiautomator2: /uiautomator2/i.test(drivers),
    xcuitest: /xcuitest/i.test(drivers),
  };
  if (os === 'darwin') {
    state.xcode = run('xcode-select', ['-p']).ok;
    const booted = run('xcrun', ['simctl', 'list', 'devices', 'booted']);
    state.simulators = booted.ok ? booted.out.split('\n').filter((l) => /\(Booted\)/.test(l)).map((l) => l.trim()) : [];
  }
  return state;
}

/** Raw state → checks with a fix command for every missing step. Pure; tested. */
export function evaluate(state) {
  const sdk = state.sdk ?? '<SDK>';
  const avd = state.avd ?? 'nobetci-<project>';
  const android = [
    { name: 'JDK 17+', ok: state.javaMajor >= 17, detail: state.javaMajor ? `java ${state.javaMajor}` : 'java not found', fix: 'Install a JDK 17+ (e.g. Eclipse Temurin) and put it on PATH' },
    { name: 'Android SDK root', ok: Boolean(state.sdk), detail: state.sdk ?? 'ANDROID_HOME / ANDROID_SDK_ROOT not set, default location empty', fix: 'Choose an SDK folder and set ANDROID_HOME to it' },
    { name: 'Command-line tools (sdkmanager)', ok: state.sdkmanager, detail: state.sdkmanager ? 'found' : 'missing', fix: `Download "command-line tools only" from developer.android.com/studio, verify its SHA-256, unzip to ${sdk}/cmdline-tools/latest` },
    { name: 'platform-tools (adb)', ok: state.adb, detail: state.adb ? 'found' : 'missing', fix: 'sdkmanager "platform-tools"' },
    { name: 'Emulator', ok: state.emulator, detail: state.emulator ? 'found' : 'missing', fix: 'sdkmanager "emulator"' },
    { name: `System image (android-${API_LEVEL}, ${ABI})`, ok: state.systemImages.length > 0, detail: state.systemImages.length ? state.systemImages.join(', ') : 'missing (~1.5 GB)', fix: `sdkmanager "platforms;android-${API_LEVEL}" "${SYSTEM_IMAGE}"` },
    { name: `AVD ${avd}`, ok: state.avd ? state.avds.includes(state.avd) : state.avds.length > 0, detail: state.avds.length ? `AVDs: ${state.avds.join(', ')}` : 'no AVD', fix: `avdmanager create avd -n ${avd} -k "${SYSTEM_IMAGE}" -d pixel_6, then hw.keyboard=yes in its config.ini (never reuse or change the user's own AVDs)` },
    { name: 'Device running', ok: state.devices.length > 0, detail: state.devices.length ? state.devices.join(', ') : 'no device in "adb devices"', fix: `emulator -avd ${avd} -no-snapshot-save -no-boot-anim`, start: true },
    { name: 'Appium 2', ok: Boolean(state.appium) && /^2\./.test(state.appium), detail: state.appium ?? 'not installed', fix: 'npm i -g appium@2' },
    { name: 'UiAutomator2 driver', ok: state.uiautomator2, detail: state.uiautomator2 ? 'installed' : 'missing', fix: 'appium driver install uiautomator2' },
  ];
  const ios = state.os !== 'darwin'
    ? [{ name: 'iOS', ok: true, skipped: true, detail: 'skipped: macOS required (iOS scenarios are written but not run here)' }]
    : [
        { name: 'Xcode', ok: Boolean(state.xcode), detail: state.xcode ? 'found' : 'missing', fix: 'Install Xcode from the App Store, then xcode-select --install and sudo xcodebuild -license accept' },
        { name: 'XCUITest driver', ok: state.xcuitest, detail: state.xcuitest ? 'installed' : 'missing', fix: 'appium driver install xcuitest' },
        { name: 'Simulator booted', ok: (state.simulators ?? []).length > 0, detail: (state.simulators ?? []).join('; ') || 'none booted', fix: 'xcrun simctl boot "<device name>" (or open the Simulator app)', start: true },
      ];
  // A device that is merely not started is not an installation gap: the README tells how to start it.
  const missing = android.filter((c) => !c.ok && !c.start);
  return { android, ios, androidReady: android.every((c) => c.ok), installNeeded: missing.length > 0 };
}

function main(argv) {
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const state = detect({ avd: opt('--avd') });
  const result = { state, ...evaluate(state) };
  const line = (c) => `  ${c.skipped ? '-' : c.ok ? '✓' : '✗'} ${c.name}: ${c.detail}${!c.ok && c.fix ? `\n      fix: ${c.fix}` : ''}`;
  console.log(`Android\n${result.android.map(line).join('\n')}\niOS\n${result.ios.map(line).join('\n')}`);
  console.log(result.androidReady ? '\nAndroid: ready' : `\nAndroid: not ready${result.installNeeded ? ' (installation needed: ask the user first)' : ' (start the device)'}`);
  const out = opt('--json');
  if (out) writeFileSync(out, JSON.stringify(result, null, 2));
  return result.androidReady ? 0 : 1;
}

const isMain = (() => { try { return realpathSync(resolve(process.argv[1] ?? '')) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) {
  try { process.exit(main(process.argv.slice(2))); } catch (e) { console.error(e.message); process.exit(2); }
}
