// node --test _shared/tools/test/hub-check.test.mjs — builds a temporary hub and runs the tool as a child process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectorClass, locatorProfile } from '../locator-profile.mjs';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), '..', 'hub-check.mjs');

function buildHub(feature, step, cfg = '', knownBugs = null, language = 'en', files = {}) {
  const hub = mkdtempSync(join(tmpdir(), 'hub-'));
  const td = join(hub, 'tests', 'x');
  mkdirSync(join(td, 'features'), { recursive: true });
  mkdirSync(join(td, 'steps'), { recursive: true });
  writeFileSync(join(hub, 'projects.yaml'), [
    'projects:',
    '  - name: x', '    type: web', `    local_path: ${hub.replace(/\\/g, '/')}`, '    test_runner: playwright-bdd',
    '    test_dir: tests/x', '    default_branch: main', '    test_env_url: http://localhost:1', `    scenario_language: ${language}`,
  ].join('\n'));
  writeFileSync(join(td, 'features', 'a.feature'), feature);
  writeFileSync(join(td, 'steps', 'a.steps.ts'), step);
  writeFileSync(join(td, 'playwright.config.ts'), cfg);
  if (knownBugs) writeFileSync(join(td, 'known-bugs.json'), JSON.stringify(knownBugs));
  for (const [rel, text] of Object.entries(files)) { mkdirSync(dirname(join(hub, rel)), { recursive: true }); writeFileSync(join(hub, rel), text); }
  const out = join(hub, 'report.json');
  try { execFileSync(process.execPath, [TOOL, hub, '--json', out], { stdio: 'pipe' }); } catch { /* error finding → exit 1 */ }
  return JSON.parse(readFileSync(out, 'utf8')).findings.map((f) => JSON.stringify(f)).join('\n');
}

const STEP = "import { Given, When, Then } from './x';\nGiven('a product exists', async () => {});\nThen('the product is visible', async () => {});\n";

test('a missing required tag is found; a used step is not reported as unused', () => {
  const report = buildHub(
    'Feature: Products\n\n  @layer:api @risk:low\n  Scenario: S1\n    Given a product exists\n    Then the product is visible\n',
    STEP,
  );
  assert.match(report, /Required tag missing: @domain:/);
  assert.doesNotMatch(report, /Step not used/);
});

test('Scenario Outline + Examples: a step coming from the table counts as used', () => {
  const report = buildHub(
    'Feature: Products\n\n  @domain:x @layer:api @risk:low\n  Scenario Outline: S2\n    Given <step>\n    Then the product is visible\n    Examples:\n      | step |\n      | a product exists |\n',
    STEP,
  );
  assert.doesNotMatch(report, /Step not used/);
  assert.doesNotMatch(report, /Required tag missing/);
});

test('CI: doctor and sweep are found in a file the .gitlab-ci.yml includes (orchestrator job)', () => {
  const F = 'Feature: F\n\n  @domain:x @layer:api @risk:low\n  Scenario: S\n    Given a product exists\n    Then the product is visible\n';
  const root = 'stages: [nobetci]\ninclude:\n  - local: .gitlab/nobetci.yml\n';
  const bare = buildHub(F, STEP, '', null, 'en', { '.gitlab-ci.yml': root, '.gitlab/nobetci.yml': 'nobetci:\n  script: [claude -p x]\n' });
  assert.match(bare, /does not run the preflight \(doctor\)/);
  assert.match(bare, /does not run the sweep/);
  const full = buildHub(F, STEP, '', null, 'en', {
    '.gitlab-ci.yml': root,
    '.gitlab/nobetci.yml': 'nobetci:\n  script:\n    - (cd "$TEST_DIR" && npm run -s doctor)\n  after_script:\n    - (cd "$TEST_DIR" && npm run -s sweep) || true\n',
  });
  assert.doesNotMatch(full, /does not run the preflight/);
  assert.doesNotMatch(full, /does not run the sweep/);
});

test('the reason for workers: 1 may be a comment at the start of the project block', () => {
  const cfg = "export default {\n  projects: [\n    {\n      // single consumer worker: run in order\n      name: 'async',\n      grep: /@async/,\n      workers: 1,\n    },\n  ],\n};\n";
  const report = buildHub('Feature: F\n\n  @domain:x @layer:api @risk:low\n  Scenario: S\n    Given a product exists\n    Then the product is visible\n', STEP, cfg);
  assert.doesNotMatch(report, /workers: 1 without a reason/);
});

test('Turkish Gherkin (hubs before 0.27.0): "Eğer" without "ki" and other official keywords count as steps', () => {
  const step = "import { Given, When, Then } from './x';\nGiven('bir ürün var', async () => {});\nWhen('ürün silinir', async () => {});\nThen('ürün görünür', async () => {});\n";
  const report = buildHub(
    '# language: tr\nÖzellik: Ürünler\n\n  @domain:x @layer:api @risk:low\n  Senaryo: S\n    Diyelim ki bir ürün var\n    Eğer ürün silinir\n    O zaman ürün görünür\n',
    step, '', null, 'tr',
  );
  assert.doesNotMatch(report, /Step not used/);
});

test('known-bugs.json: an @bug key missing from the register and a suite record without symptom are found', () => {
  const report = buildHub(
    'Feature: Products\n\n  @domain:x @layer:api @risk:low @bug:X-9\n  Scenario Outline: Product is visible\n    Given <step>\n    Then the product is visible\n    Examples:\n      | step |\n      | a product exists |\n',
    STEP, '', [{ key: 'X-1', scope: 'suite' }],
  );
  assert.match(report, /@bug:X-9 is not in known-bugs\.json/);
  assert.match(report, /X-1: suite-scoped record has no symptom/);
});

test('pre-0.27.0 file names are reported with the migration command', () => {
  const hub = mkdtempSync(join(tmpdir(), 'hub-old-'));
  mkdirSync(join(hub, 'kosular'), { recursive: true });
  mkdirSync(join(hub, 'tests', 'x', 'features'), { recursive: true });
  writeFileSync(join(hub, 'projects.yaml'), 'projects:\n  - name: x\n    test_dir: tests/x\n');
  const out = join(hub, 'r.json');
  try { execFileSync(process.execPath, [TOOL, hub, '--json', out], { stdio: 'pipe' }); } catch { /* exit 1 */ }
  assert.match(readFileSync(out, 'utf8'), /migrate-hub\.mjs/);
});

test('openapi: warns when the generated file is missing and when the spec changed', () => {
  const hub = mkdtempSync(join(tmpdir(), 'hub-oa-'));
  const td = join(hub, 'tests', 'x');
  mkdirSync(join(td, 'features'), { recursive: true }); mkdirSync(join(td, 'steps'), { recursive: true }); mkdirSync(join(td, 'lib', 'schemas'), { recursive: true });
  writeFileSync(join(hub, 'spec.json'), '{"openapi":"3.0.0","paths":{}}');
  writeFileSync(join(hub, 'projects.yaml'), ['projects:', '  - name: x', '    type: api', `    local_path: ${hub.replace(/\\/g, '/')}`, '    test_runner: playwright-bdd',
    '    test_dir: tests/x', '    default_branch: main', '    test_env_url: http://localhost:1', '    scenario_language: en', '    openapi: spec.json'].join('\n'));
  const run = () => { const out = join(hub, 'r.json'); try { execFileSync(process.execPath, [TOOL, hub, '--json', out], { stdio: 'pipe' }); } catch { /* exit 1 */ } return readFileSync(out, 'utf8'); };
  assert.match(run(), /openapi.gen.ts is missing/);
  execFileSync(process.execPath, [join(dirname(TOOL), 'openapi-zod.mjs'), join(hub, 'spec.json'), '--out', join(td, 'lib', 'schemas', 'openapi.gen.ts')], { stdio: 'pipe' });
  assert.doesNotMatch(run(), /openapi\.gen\.ts (is missing|was generated from another)/);
  writeFileSync(join(hub, 'spec.json'), '{"openapi":"3.0.1","paths":{}}');
  assert.match(run(), /generated from another version of the spec/);
});

test('locator profile: styling class, structural selector and its justification are told apart', () => {
  assert.equal(selectorClass('p.text-red-600'), 'style');
  assert.equal(selectorClass('div.flex'), 'style');
  assert.equal(selectorClass('div'), 'structural');
  assert.equal(selectorClass('span:visible'), 'structural');
  assert.equal(selectorClass('input[name="shipment[source]"]'), 'attribute');
  assert.equal(selectorClass('#cp-selection-actions'), 'attribute');
  assert.equal(selectorClass('div.row:not(.datagrid-head)'), 'class');
  const p = locatorProfile([['a.ts', [
    "page.getByRole('button', { name: 'Save' });",
    "page.locator('div').filter({ hasText: 'x' }); // structural: the heading has no role",
    "page.locator('span').last();",
    "page.locator('p.text-red-600');",
  ].join('\n')]]);
  assert.equal(p.counts.role, 1);
  assert.equal(p.counts.structural, 2);
  assert.deepEqual(p.unjustifiedStructural, ['a.ts:3']);
  assert.deepEqual(p.style, ['a.ts:4']);
});

test('mobile hub: @platform is required; pause, index and class-name locators are errors; text locators are budgeted', () => {
  const report = buildHub(
    'Feature: Login\n\n  @domain:auth @layer:ui @risk:high\n  Scenario: S1\n    Given a product exists\n    Then the product is visible\n',
    STEP, '', null, 'en', {
      'tests/x/package.json': '{ "devDependencies": { "webdriverio": "^9.0.0" } }',
      'tests/x/lib/screens/login.screen.ts': [
        "export class LoginScreen extends BaseScreen {",
        "  a() { return this.byText('Welcome'); }",
        "  b() { return this.byText('Oops'); }",
        "  c() { return this.byTestId('login-submit'); } // ios: unverified",
        "  d() { return this.d.$('android=new UiSelector().className(\"x\").instance(2)'); }",
        "  async e() { await this.d.pause(2000); }",
        "}",
      ].join('\n'),
    });
  assert.match(report, /Required tag missing: @platform:android/);
  assert.match(report, /Fixed wait \(pause\)/);
  assert.match(report, /Index or class-name locator/);
  assert.match(report, /"warning".*Mobile locator profile: test id 1, accessibility label 0, text 2/);
  assert.match(report, /iOS locators not yet run on a device: 1/);
});

test('web hub: no @platform requirement', () => {
  const report = buildHub('Feature: P\n\n  @domain:x @layer:api @risk:low\n  Scenario: S1\n    Given a product exists\n    Then the product is visible\n', STEP);
  assert.doesNotMatch(report, /@platform/);
});
