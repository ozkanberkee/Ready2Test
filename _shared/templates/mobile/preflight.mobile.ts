import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';
// .env is loaded relative to this file (<test_dir>/lib/support → <test_dir>/.env), not to the cwd.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * TEMPLATE — nobetci/_shared/templates/mobile/preflight.mobile.ts → <hub>/<test_dir>/lib/support/preflight.ts
 * Environment pre-check of a mobile hub (Playwright globalSetup; _shared/mobile.md §10, test-standards §7.2).
 * If Android is not ready no test runs and a single "Environment not ready" message with the fix comes out.
 * iOS is checked only on macOS; elsewhere its checks are "skipped" (iOS scenarios are written but not run).
 * It starts nothing: the emulator and Appium are started by the commands in the README.
 *
 * The only hub-specific part is the HUB block. The result goes to reports/preflight.json (states, never values).
 */
const HUB = {
  name: '<hub-name>',
  /** Missing → the run does not start. iOS variables are required only on macOS. */
  required: ['API_BASE_URL', 'APP_SERVER_URL'],
  // APK_PATH / IOS_APP_PATH are checked per platform (file exists).
  requiredIos: ['IOS_APP_PATH'],
  /** Missing → only the related scenarios are skipped as "no data"; a warning, the run goes on. */
  optional: [] as string[],
  /** Backend API addresses whose reachability is checked (env keys). */
  urls: ['API_BASE_URL'],
  /**
   * Server version the app accepts (_shared/mobile.md §5): the app may reject an unsupported server.
   * e.g. { path: '/api/info', field: 'version', supported: '^8\\.9\\.' } — null when the app has no such limit.
   */
  serverVersion: null as { path: string; field: string; supported: string } | null,
};

type Check = { name: string; ok: boolean; warn?: boolean; skipped?: boolean; detail: string; fix?: string };

const appiumUrl = () => process.env.APPIUM_URL || 'http://127.0.0.1:4723';

async function reach(key: string): Promise<Check> {
  const url = process.env[key];
  if (!url) return { name: `${key} reachable`, ok: false, detail: 'not set' };
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    return { name: `${key} reachable`, ok: res.status < 500, detail: `${new URL(url).host} → HTTP ${res.status}`, fix: res.status < 500 ? undefined : 'The server does not respond; tell the environment owner.' };
  } catch (e) {
    return { name: `${key} reachable`, ok: false, detail: (e as Error).message, fix: 'Start the server / check the address.' };
  }
}

async function appium(): Promise<Check> {
  try {
    const res = await fetch(`${appiumUrl()}/status`, { signal: AbortSignal.timeout(10_000) });
    const body = (await res.json()) as { value?: { ready?: boolean; build?: { version?: string } } };
    return { name: 'Appium server', ok: res.ok && body.value?.ready !== false, detail: `version ${body.value?.build?.version ?? '?'}` };
  } catch (e) {
    return { name: 'Appium server', ok: false, detail: (e as Error).message, fix: 'appium --address 127.0.0.1 --port 4723 (see README)' };
  }
}

function adbPath() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  return sdk && fs.existsSync(path.join(sdk, 'platform-tools', exe)) ? path.join(sdk, 'platform-tools', exe) : 'adb';
}

function androidDevice(): Check {
  const udid = process.env.ANDROID_DEVICE || 'emulator-5554';
  const r = spawnSync(adbPath(), ['devices'], { encoding: 'utf8', timeout: 15_000 });
  if (r.error) return { name: 'Android device', ok: false, detail: `adb not found (${r.error.message})`, fix: 'Set ANDROID_HOME to the Android SDK' };
  const online = (r.stdout ?? '').split('\n').some((l) => l.trim().split(/\s+/).join(' ') === `${udid} device`);
  return { name: 'Android device', ok: online, detail: online ? `${udid} online` : `${udid} not in "adb devices"`, fix: online ? undefined : 'emulator -avd <hub AVD> -no-snapshot-save -no-boot-anim (see README)' };
}

function iosSimulator(): Check {
  const name = process.env.IOS_DEVICE_NAME || 'iPhone 15';
  const r = spawnSync('xcrun', ['simctl', 'list', 'devices', 'booted'], { encoding: 'utf8', timeout: 15_000 });
  const booted = !r.error && (r.stdout ?? '').includes(name);
  return { name: 'iOS simulator', ok: booted, detail: booted ? `${name} booted` : `${name} not booted`, fix: booted ? undefined : `xcrun simctl boot "${name}"` };
}

function file(key: string): Check {
  const p = process.env[key];
  const ok = Boolean(p && fs.existsSync(p));
  return { name: `${key} exists`, ok, detail: ok ? path.basename(p!) : p ? 'file not found' : 'not set', fix: ok ? undefined : 'Put the app build in place and set its path in .env (see README "App build")' };
}

async function serverVersion(): Promise<Check | null> {
  const sv = HUB.serverVersion;
  if (!sv || !process.env.API_BASE_URL) return null;
  try {
    const res = await fetch(new URL(sv.path, process.env.API_BASE_URL), { signal: AbortSignal.timeout(15_000) });
    const v = String(((await res.json()) as Record<string, unknown>)[sv.field] ?? '');
    const ok = new RegExp(sv.supported).test(v);
    return { name: 'Server version supported by the app', ok, detail: `server ${v || '?'}, supported ${sv.supported}`, fix: ok ? undefined : 'Use a server version the app supports (README "Environment")' };
  } catch (e) {
    return { name: 'Server version supported by the app', ok: false, detail: (e as Error).message };
  }
}

export default async function preflight() {
  // Same rule as playwright.config.ts: iOS runs only on macOS, and only when MOBILE_PLATFORMS includes it
  // (default on macOS: android,ios; elsewhere: android).
  const onMac = process.platform === 'darwin';
  const platforms = (process.env.MOBILE_PLATFORMS || (onMac ? 'android,ios' : 'android')).split(',').map((s) => s.trim());
  const runIos = onMac && platforms.includes('ios');
  const checks: Check[] = [];
  const missing = HUB.required.filter((k) => !process.env[k]);
  checks.push({ name: 'Required variables', ok: missing.length === 0, detail: missing.length ? `missing: ${missing.join(', ')}` : 'all set', fix: missing.length ? 'Fill them in .env (see .env.example)' : undefined });
  const optionalMissing = HUB.optional.filter((k) => !process.env[k]);
  if (optionalMissing.length) checks.push({ name: 'Optional variables', ok: true, warn: true, detail: `missing: ${optionalMissing.join(', ')} (related scenarios are skipped)` });
  checks.push(await appium());
  if (platforms.includes('android')) checks.push(androidDevice(), file('APK_PATH'));
  for (const k of HUB.urls) checks.push(await reach(k));
  const sv = await serverVersion();
  if (sv) checks.push(sv);
  if (runIos) {
    const iosMissing = HUB.requiredIos.filter((k) => !process.env[k]);
    checks.push({ name: 'iOS variables', ok: iosMissing.length === 0, detail: iosMissing.length ? `missing: ${iosMissing.join(', ')}` : 'all set' }, iosSimulator(), file('IOS_APP_PATH'));
  } else {
    checks.push({ name: 'iOS', ok: true, skipped: true, detail: onMac ? 'skipped: MOBILE_PLATFORMS excludes ios' : 'skipped: macOS required; iOS scenarios are not run on this machine' });
  }

  fs.mkdirSync('reports', { recursive: true });
  fs.writeFileSync('reports/preflight.json', JSON.stringify({ hub: HUB.name, at: new Date().toISOString(), checks }, null, 2));
  const failed = checks.filter((c) => !c.ok);
  for (const c of checks) console.log(`  ${c.skipped ? '-' : c.ok ? (c.warn ? '!' : '✓') : '✗'} ${c.name}: ${c.detail}`);
  if (failed.length) {
    throw new Error(`Environment not ready (${failed.length} check(s) failed):\n${failed.map((c) => `- ${c.name}: ${c.detail}${c.fix ? ` → ${c.fix}` : ''}`).join('\n')}`);
  }
}
