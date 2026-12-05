import type { Driver } from '../fixtures';

/**
 * TEMPLATE — nobetci/_shared/templates/mobile/base.screen.ts → <hub>/<test_dir>/lib/screens/base.screen.ts
 * Element lookup shared by the screen objects (_shared/mobile.md §7). The platform difference lives here:
 * a screen object names an element once and it is found on Android and iOS.
 *
 *   byTestId     Android resource-id (with or without "<package>:id/"), iOS accessibilityIdentifier.
 *                React Native testID is found this way on both platforms.
 *   byA11yLabel  Android content-desc, iOS label. For icon buttons without a test id.
 *   byText       visible text. Only for dialogs, alerts and checked messages; the text comes from the app's own strings.
 *
 * An id that differs per platform is given as { android, ios }. An iOS id read from the code but not yet run on a
 * device carries "// ios: unverified" on its line. No XPath, index, coordinates or class names.
 */
export type Platform = 'android' | 'ios';
export type PlatformValue = string | { android: string; ios: string };
export type El = ReturnType<Driver['$']>;

export const WAIT_MS = Number(process.env.MOBILE_WAIT_MS || 30_000);

const regex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const javaString = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const predicateString = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

export abstract class BaseScreen {
  constructor(protected readonly d: Driver) {}

  protected get platform(): Platform { return this.d.isIOS ? 'ios' : 'android'; }
  private pick(v: PlatformValue) { return typeof v === 'string' ? v : v[this.platform]; }

  protected byTestId(id: PlatformValue): El {
    const v = this.pick(id);
    return this.d.isIOS
      ? this.d.$(`~${v}`)
      : this.d.$(`android=new UiSelector().resourceIdMatches("${javaString(`(.*:id/)?${regex(v)}`)}")`);
  }

  protected byA11yLabel(label: PlatformValue): El {
    const v = this.pick(label);
    return this.d.isIOS ? this.d.$(`-ios predicate string:label == "${predicateString(v)}"`) : this.d.$(`~${v}`);
  }

  protected byText(text: PlatformValue): El {
    const v = this.pick(text);
    return this.d.isIOS
      ? this.d.$(`-ios predicate string:label == "${predicateString(v)}" OR value == "${predicateString(v)}"`)
      : this.d.$(`android=new UiSelector().text("${javaString(v)}")`);
  }

  /** Waits until the element is shown, then taps it. A missing element fails as "Mobile action failed" (test-heal). */
  protected async tap(el: El) {
    await shownOrThrow(el, 'Mobile action failed');
    await el.click();
  }

  protected async type(el: El, value: string) {
    await shownOrThrow(el, 'Mobile action failed');
    await el.setValue(value);
  }
}

export async function selectorOf(el: El): Promise<string> {
  return String((await el).selector ?? 'unknown');
}

async function shownOrThrow(el: El, prefix: string, timeout = WAIT_MS) {
  const ok = await el.waitForDisplayed({ timeout }).then(() => true, () => false);
  if (!ok) throw new Error(`${prefix}: element not shown within ${timeout}ms\nLocator: ${await selectorOf(el)}`);
}
