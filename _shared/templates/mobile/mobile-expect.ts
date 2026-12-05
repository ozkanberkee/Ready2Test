import { WAIT_MS, selectorOf, type El } from '../screens/base.screen';

/**
 * TEMPLATE — nobetci/_shared/templates/mobile/mobile-expect.ts → <hub>/<test_dir>/lib/support/mobile-expect.ts
 * Waiting assertions for mobile steps (_shared/mobile.md §8). They retry until the timeout; a step never reads a
 * value once and asserts a boolean. Messages carry a "Locator:" line that classify-failures.mjs reads:
 *   "Mobile expectation failed: element not shown"   → locator-suspect (element missing: changed id or broken behaviour)
 *   "Mobile expectation failed: element still shown" → assertion
 *   "Mobile expectation failed: text was"            → assertion
 * A rejection is never proven by absence alone: assert the rejection's own sign first, then expectHidden.
 */
export async function expectShown(el: El, timeout = WAIT_MS) {
  const ok = await el.waitForDisplayed({ timeout }).then(() => true, () => false);
  if (!ok) throw new Error(`Mobile expectation failed: element not shown within ${timeout}ms\nLocator: ${await selectorOf(el)}`);
}

export async function expectHidden(el: El, timeout = WAIT_MS) {
  const ok = await el.waitForDisplayed({ timeout, reverse: true }).then(() => true, () => false);
  if (!ok) throw new Error(`Mobile expectation failed: element still shown after ${timeout}ms\nLocator: ${await selectorOf(el)}`);
}

export async function expectText(el: El, expected: string, timeout = WAIT_MS) {
  await expectShown(el, timeout);
  let last = '';
  const ok = await el.waitUntil(async () => (last = await el.getText()) === expected, { timeout, interval: 500 }).then(() => true, () => false);
  if (!ok) throw new Error(`Mobile expectation failed: text was "${last}", expected "${expected}"\nLocator: ${await selectorOf(el)}`);
}
