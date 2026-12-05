// node --test _shared/tools/test/classify-failures.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, findLocator, failures, group, findKeyword, matchKnownBug, readKnownBugs } from '../classify-failures.mjs';

// Playwright 1.5x message formats (ANSI colours included, shortened from real output).
const M = {
  actionMissing: "Error: locator.click: Timeout 10000ms exceeded.\nCall log:\n\x1b[2m  - waiting for getByTestId('order-submit')\x1b[22m\n",
  strict: "Error: locator.click: Error: strict mode violation: getByRole('button', { name: 'Save' }) resolved to 2 elements:\n    1) <button>Save</button>\n",
  notVisible: "Error: expect(locator).toBeVisible() failed\n\nLocator: getByTestId('toast')\nExpected: visible\nTimeout: 5000ms\nError: element(s) not found\n\nCall log:\n  - Expect \"toBeVisible\" with timeout 5000ms\n  - waiting for getByTestId('toast')\n",
  textDiffers: "Error: expect(locator).toHaveText(expected) failed\n\nLocator:  getByRole('alert')\nExpected: \"Order created\"\nReceived: \"Error\"\nCall log:\n  - waiting for getByRole('alert')\n    9 × locator resolved to <div role=\"alert\">Error</div>\n",
  disabled: "Error: locator.click: Timeout 5000ms exceeded.\nCall log:\n  - waiting for getByRole('button', { name: 'Approve' })\n    - locator resolved to <button disabled>Approve</button>\n  - attempting click action\n    - element is not enabled\n",
  valueDiffers: 'Error: expect(received).toBe(expected) // Object.is equality\n\nExpected: 5\nReceived: 3',
  httpSetup: 'Error: HTTP status (expected 201) — body: {"error":{"code":"VALIDATION_FAILED"}}\n\nexpect(received).toBe(expected) // Object.is equality\n\nExpected: 201\nReceived: 422',
  refused: 'Error: apiRequestContext.post: connect ECONNREFUSED 127.0.0.1:3300',
  code: 'TypeError: this.page.orderForm is not a function',
};

test('an action that never finds its element is locator-missing; the locator is extracted', () => {
  assert.equal(classify(M.actionMissing, 'When'), 'locator-missing');
  assert.equal(findLocator(M.actionMissing), "getByTestId('order-submit')");
});

test('strict mode is locator-ambiguous', () => {
  assert.equal(classify(M.strict, 'When'), 'locator-ambiguous');
  assert.equal(findLocator(M.strict), "getByRole('button', { name: 'Save' })");
});

test('a positive assertion that finds no element is suspect: a bug or a changed locator', () => {
  assert.equal(classify(M.notVisible, 'Then'), 'locator-suspect');
});

test('an element found with a different value is an assertion (§10 B) — never healed', () => {
  assert.equal(classify(M.textDiffers, 'Then'), 'assertion');
  assert.equal(classify(M.valueDiffers, 'Then'), 'assertion');
});

test('an element found but disabled is interaction (the behaviour may have changed)', () => {
  assert.equal(classify(M.disabled, 'When'), 'interaction');
});

test('an HTTP failure in a Given step is setup, in a Then step an assertion', () => {
  assert.equal(classify(M.httpSetup, 'Given'), 'setup');
  assert.equal(classify(M.httpSetup, 'Then'), 'assertion');
});

test('connection refused is environment, a runtime error is code', () => {
  assert.equal(classify(M.refused, 'Given'), 'environment');
  assert.equal(classify(M.code, 'When'), 'code');
  assert.equal(classify('Error: ön kontrol başarısız', 'Given'), 'environment');
});

const results = (tests, errors = []) => ({
  errors,
  suites: [{ title: 'features/order.feature.spec.js', suites: [{ title: 'Order', specs: tests }] }],
});
const spec = (title, status, steps, extra = {}) => ({
  title, file: 'features/order.feature.spec.js', line: 10,
  tests: [{ projectName: 'ui', status: extra.testStatus ?? (status === 'passed' ? 'expected' : 'unexpected'), results: [{ status, steps, attachments: extra.attachments ?? [] }] }],
});

test('failures: "And" takes the previous keyword; flaky and load errors are separate', () => {
  const list = failures(results([
    spec('An order is placed', 'failed', [
      { title: 'Given a product exists', duration: 3 },
      { title: 'When the order form is filled', duration: 5 },
      { title: 'And the order is submitted', duration: 10000, error: { message: M.actionMissing } },
    ], { attachments: [{ name: 'error-context', path: 'test-results/x/error-context.md' }] }),
    spec('Orders are listed', 'passed', [{ title: 'Given x', duration: 1 }], { testStatus: 'flaky' }),
    spec('Green', 'passed', [{ title: 'Given x', duration: 1 }]),
  ], [{ message: 'SyntaxError: Unexpected token', location: { file: 'steps/a.steps.ts' } }]));
  assert.equal(list.length, 3);
  const [failed, flaky, load] = list;
  assert.deepEqual(failed.step, { keyword: 'When', title: 'And the order is submitted' });
  assert.equal(failed.class, 'locator-missing');
  assert.equal(failed.eligibility, 'candidate');
  assert.equal(failed.errorContext, 'test-results/x/error-context.md');
  assert.equal(flaky.class, 'flaky');
  assert.equal(load.class, 'code');
});

test('group: failures of one locator form one group; candidates first', () => {
  const step = (m, k = 'When') => [{ title: `${k} step`, duration: 1, error: { message: m } }];
  const list = failures(results([
    spec('a', 'failed', step(M.valueDiffers, 'Then')),
    spec('b', 'failed', step(M.actionMissing)),
    spec('c', 'failed', step(M.actionMissing)),
  ]));
  const g = group(list);
  assert.equal(g[0].class, 'locator-missing');
  assert.equal(g[0].tests.length, 2);
  assert.equal(g[1].eligibility, 'no');
});

test('Turkish keywords are recognised; any expectation failure in a Given setup counts as setup', () => {
  assert.equal(findKeyword('Diyelim ki bir sipariş vardır'), 'Given');
  assert.equal(findKeyword('Eğer ki sipariş iptal edilir'), 'When');
  assert.equal(findKeyword('O zaman sipariş "İptal" olur'), 'Then');
  assert.equal(findKeyword('Ve stok geri döner'), 'And');
  assert.equal(classify('Error: creating the invoice\n\nexpect(received).toBeTruthy()', 'Given'), 'setup');
  assert.equal(classify(M.valueDiffers, 'Then'), 'assertion');
});

test('known bug: the @bug tag first, otherwise the symptom of a suite-scoped record', () => {
  const known = readKnownBugs([
    { key: 'X-2', scope: 'suite', symptom: 'creating the order: .*500' },
    { key: 'X-4', scope: 'scenario' },
  ]);
  assert.equal(matchKnownBug({ message: 'anything' }, ['domain:a', 'bug:X-4'], known), 'X-4');
  assert.equal(matchKnownBug({ message: 'Error: creating the order: {"error":"500"}' }, ['domain:a'], known), 'X-2');
  assert.equal(matchKnownBug({ message: 'Error: other' }, [], known), null);
});

// Mobile hubs (templates/mobile, WebdriverIO + Appium). Messages from the template helpers and raw WebdriverIO.
const MOBILE = {
  actionMissing: 'Error: Mobile action failed: element not shown within 30000ms\nLocator: android=new UiSelector().resourceIdMatches("(.*:id/)?login-view-submit")',
  notShown: 'Error: Mobile expectation failed: element not shown within 30000ms\nLocator: ~rooms-list-view',
  stillShown: 'Error: Mobile expectation failed: element still shown after 2000ms\nLocator: ~message-composer-input',
  textDiffers: 'Error: Mobile expectation failed: text was "Saved", expected "Sent"\nLocator: ~status',
  rawWdio: 'Error: element ("~workspace-view-login") still not displayed after 30000ms',
  rawClick: 'Error: Can\'t call click on element with selector "~login-view-submit" because element wasn\'t found',
  noSession: 'WebDriverError: Could not start a new session. Response code 500. Message: Could not find a connected Android device in 20000ms',
};

test('mobile: a missing element in an action is locator-missing; the selector is extracted', () => {
  assert.equal(classify(MOBILE.actionMissing, 'When'), 'locator-missing');
  assert.equal(findLocator(MOBILE.actionMissing), 'android=new UiSelector().resourceIdMatches("(.*:id/)?login-view-submit")');
  assert.equal(classify(MOBILE.rawWdio, 'When'), 'locator-missing');
  assert.equal(findLocator(MOBILE.rawWdio), '~workspace-view-login');
  assert.equal(classify(MOBILE.rawClick, 'When'), 'locator-missing');
  assert.equal(findLocator(MOBILE.rawClick), '~login-view-submit');
});

test('mobile: an element that never shows in a Then is suspect; still shown or wrong text is an assertion', () => {
  assert.equal(classify(MOBILE.notShown, 'Then'), 'locator-suspect');
  assert.equal(classify(MOBILE.stillShown, 'Then'), 'assertion');
  assert.equal(classify(MOBILE.textDiffers, 'Then'), 'assertion');
  assert.equal(classify(MOBILE.textDiffers, 'Given'), 'setup');
});

test('mobile: an Appium session that cannot start is environment', () => {
  assert.equal(classify(MOBILE.noSession, 'Given'), 'environment');
});
