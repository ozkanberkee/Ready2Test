// node --test _shared/tools/test/mobile-env.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../mobile-env.mjs';

const ready = {
  os: 'win32', sdk: 'C:/sdk', javaMajor: 21, sdkmanager: true, adb: true, emulator: true,
  systemImages: ['google_apis_playstore/x86_64'], avd: 'nobetci-app', avds: ['nobetci-app', 'Personal'],
  devices: ['emulator-5554'], appium: '2.13.1', uiautomator2: true, xcuitest: false,
};

test('a complete Android setup is ready; iOS is skipped outside macOS, not failed', () => {
  const r = evaluate(ready);
  assert.equal(r.androidReady, true);
  assert.equal(r.installNeeded, false);
  assert.deepEqual(r.ios.map((c) => [c.ok, c.skipped]), [[true, true]]);
});

test('a missing piece is reported with its fix; the user is asked before installing', () => {
  const r = evaluate({ ...ready, systemImages: [], uiautomator2: false });
  assert.equal(r.androidReady, false);
  assert.equal(r.installNeeded, true);
  const failed = r.android.filter((c) => !c.ok).map((c) => c.fix);
  assert.ok(failed.some((f) => f.includes('sdkmanager "platforms;android-34"')));
  assert.ok(failed.includes('appium driver install uiautomator2'));
});

test('the named AVD must exist; another AVD of the user does not count and is never reused', () => {
  const r = evaluate({ ...ready, avds: ['Personal'] });
  const avd = r.android.find((c) => c.name.startsWith('AVD'));
  assert.equal(avd.ok, false);
  assert.match(avd.fix, /avdmanager create avd -n nobetci-app/);
  assert.match(avd.fix, /never reuse/);
});

test('a stopped emulator is not an installation gap', () => {
  const r = evaluate({ ...ready, devices: [] });
  assert.equal(r.androidReady, false);
  assert.equal(r.installNeeded, false);
});

test('Appium 1 is not accepted', () => {
  assert.equal(evaluate({ ...ready, appium: '1.22.3' }).androidReady, false);
});

test('on macOS the iOS checks run', () => {
  const r = evaluate({ ...ready, os: 'darwin', xcode: true, xcuitest: false, simulators: [] });
  assert.deepEqual(r.ios.map((c) => c.ok), [true, false, false]);
  assert.equal(r.androidReady, true, 'iOS gaps do not block Android');
});
