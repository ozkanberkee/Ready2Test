import { test as base, createBdd } from 'playwright-bdd';
import { writeFileSync } from 'node:fs';
import { remote } from 'webdriverio';
import { env } from './support/env';

/**
 * TEMPLATE — nobetci/_shared/templates/mobile/fixtures.mobile.ts → <hub>/<test_dir>/lib/fixtures.ts
 * Fixtures of a mobile hub (_shared/mobile.md §6):
 * - app (test): an Appium session for the Playwright project's platform (android | ios). The app's data is cleared,
 *   so every scenario starts from a fresh install. On failure the screenshot and the page source (UI tree XML) are
 *   attached: test-heal reads the XML the way it reads the aria snapshot on the web.
 * - screens (test): the hub's screen objects bound to the session. <HUB> fills them in.
 * - The hub's API fixtures (test-standards §4.6) and test data fixtures are added next to these.
 */
export type Driver = WebdriverIO.Browser;
export type MobilePlatform = 'android' | 'ios';

function capabilities(platform: MobilePlatform): WebdriverIO.Capabilities {
  const common = {
    'appium:noReset': false, // clear the app's data: every scenario starts from a fresh install
    'appium:newCommandTimeout': 120,
    'appium:language': 'en', // fixed device language: byText reads the app's English strings
  };
  if (platform === 'android') {
    return {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:udid': env.ANDROID_DEVICE,
      'appium:app': env.APK_PATH,
      'appium:autoGrantPermissions': true,
      'appium:locale': 'US',
      ...common,
    };
  }
  return {
    platformName: 'iOS',
    'appium:automationName': 'XCUITest',
    'appium:deviceName': env.IOS_DEVICE_NAME,
    ...(env.IOS_PLATFORM_VERSION ? { 'appium:platformVersion': env.IOS_PLATFORM_VERSION } : {}),
    'appium:app': env.IOS_APP_PATH,
    'appium:autoAcceptAlerts': true,
    'appium:locale': 'en_US',
    ...common,
  };
}

type TestFixtures = {
  app: Driver;
  // screens: { login: LoginScreen; … };   <HUB>
};

export const test = base.extend<TestFixtures>({
  app: async ({}, use, testInfo) => {
    const platform = testInfo.project.name as MobilePlatform;
    if (platform !== 'android' && platform !== 'ios') throw new Error(`Missing precondition: unknown mobile project "${platform}" (android | ios)`);
    const u = new URL(env.APPIUM_URL);
    const driver = await remote({
      hostname: u.hostname, port: Number(u.port || 4723), path: '/', logLevel: 'warn',
      capabilities: capabilities(platform),
    });
    try {
      await use(driver);
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach('screenshot', { body: Buffer.from(await driver.takeScreenshot(), 'base64'), contentType: 'image/png' }).catch(() => {});
        // Written as a file (test-results/<test>/page-source.xml) so that test-heal can read it.
        const xml = testInfo.outputPath('page-source.xml');
        await driver.getPageSource().then((src) => writeFileSync(xml, src)).then(() =>
          testInfo.attach('page-source', { path: xml, contentType: 'application/xml' })).catch(() => {});
      }
    } finally {
      await driver.deleteSession().catch(() => {});
    }
  },
  // screens: async ({ app }, use) => { await use({ login: new LoginScreen(app) }); },   <HUB>
});

export const { Given, When, Then } = createBdd(test);
