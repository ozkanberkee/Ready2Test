// node --test _shared/tools/test/hub-denetim.test.mjs — geçici bir hub kurup aracı alt süreç olarak çalıştırır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARAC = join(dirname(fileURLToPath(import.meta.url)), '..', 'hub-denetim.mjs');

function hubKur(feature, step, cfg = '', bilinen = null) {
  const hub = mkdtempSync(join(tmpdir(), 'hub-'));
  const td = join(hub, 'tests', 'x');
  mkdirSync(join(td, 'features'), { recursive: true });
  mkdirSync(join(td, 'steps'), { recursive: true });
  writeFileSync(join(hub, 'projects.yaml'), [
    'projects:',
    '  - name: x', '    type: web', `    local_path: ${hub.replace(/\\/g, '/')}`, '    test_runner: playwright-bdd',
    '    test_dir: tests/x', '    default_branch: main', '    test_env_url: http://localhost:1', '    scenario_language: tr',
  ].join('\n'));
  writeFileSync(join(td, 'features', 'a.feature'), feature);
  writeFileSync(join(td, 'steps', 'a.steps.ts'), step);
  writeFileSync(join(td, 'playwright.config.ts'), cfg);
  if (bilinen) writeFileSync(join(td, 'bilinen-hatalar.json'), JSON.stringify(bilinen));
  const out = join(hub, 'rapor.json');
  try { execFileSync(process.execPath, [ARAC, hub, '--json', out], { stdio: 'pipe' }); } catch { /* hata bulgusu → çıkış 1 */ }
  return JSON.parse(readFileSync(out, 'utf8')).bulgular.map((b) => b.baslik ?? b.bulgu ?? JSON.stringify(b)).join('\n');
}

const STEP = "import { Given, When, Then } from './x';\nGiven('bir ürün var', async () => {});\nThen('ürün görünür', async () => {});\n";

test('Türkçe Gherkin: eksik zorunlu etiket bulunur, kullanılan step "kullanılmıyor" sayılmaz', () => {
  const rapor = hubKur(
    '# language: tr\nÖzellik: Ürünler\n\n  @layer:api @risk:low\n  Senaryo: S1\n    Diyelim ki bir ürün var\n    O zaman ürün görünür\n',
    STEP,
  );
  assert.match(rapor, /Zorunlu etiket eksik: @domain:/);
  assert.doesNotMatch(rapor, /kullanılmayan step/);
});

test('Senaryo taslağı + Örnekler: tablodan gelen adım kullanılmış sayılır', () => {
  const rapor = hubKur(
    '# language: tr\nÖzellik: Ürünler\n\n  @domain:x @layer:api @risk:low\n  Senaryo taslağı: S2\n    Diyelim ki <adim>\n    O zaman ürün görünür\n    Örnekler:\n      | adim |\n      | bir ürün var |\n',
    STEP,
  );
  assert.doesNotMatch(rapor, /kullanılmayan step/);
  assert.doesNotMatch(rapor, /Zorunlu etiket eksik/);
});

test('workers: 1 gerekçesi proje bloğunun başındaki yorumda olabilir', () => {
  const cfg = "export default {\n  projects: [\n    {\n      // tek tüketici işçi: sırayla\n      name: 'async',\n      grep: /@async/,\n      workers: 1,\n    },\n  ],\n};\n";
  const rapor = hubKur('Feature: F\n\n  @domain:x @layer:api @risk:low\n  Scenario: S\n    Given bir ürün var\n    Then ürün görünür\n', STEP, cfg);
  assert.doesNotMatch(rapor, /workers: 1 gerekçesiz/);
});

test('Türkçe "Eğer" (ki olmadan) ve resmi diğer anahtar sözcükler adım sayılır', () => {
  const step = "import { Given, When, Then } from './x';\nGiven('bir ürün var', async () => {});\nWhen('ürün silinir', async () => {});\nThen('ürün görünür', async () => {});\n";
  const rapor = hubKur(
    '# language: tr\nÖzellik: Ürünler\n\n  @domain:x @layer:api @risk:low\n  Senaryo: S\n    Diyelim ki bir ürün var\n    Eğer ürün silinir\n    O zaman ürün görünür\n',
    step,
  );
  assert.doesNotMatch(rapor, /kullanılmayan step/);
});

test('bilinen-hatalar.json: kayıtta olmayan @bug anahtarı ve belirtisiz suite kaydı bulunur', () => {
  const hub = hubKur(
    '# language: tr\nÖzellik: Ürünler\n\n  @domain:x @layer:api @risk:low @bug:X-9\n  Senaryo taslağı: Ürün görünür\n    Diyelim ki <adim>\n    O zaman ürün görünür\n    Örnekler:\n      | adim |\n      | bir ürün var |\n',
    STEP, '', [{ anahtar: 'X-1', kapsam: 'suite' }],
  );
  assert.match(hub, /@bug:X-9 bilinen-hatalar\.json'da yok/);
  assert.match(hub, /X-1: suite kapsamlı kayıtta belirti yok/);
});

test('openapi: üretilmiş dosya yoksa ve spesifikasyon değiştiyse uyarır', async () => {
  const { mkdtempSync: md, mkdirSync: mk, writeFileSync: wf, readFileSync: rf } = await import('node:fs');
  const { execFileSync: ex } = await import('node:child_process');
  const hub = md(join(tmpdir(), 'hub-oa-'));
  const td = join(hub, 'tests', 'x');
  mk(join(td, 'features'), { recursive: true }); mk(join(td, 'steps'), { recursive: true }); mk(join(td, 'lib', 'schemas'), { recursive: true });
  wf(join(hub, 'spec.json'), '{"openapi":"3.0.0","paths":{}}');
  wf(join(hub, 'projects.yaml'), ['projects:', '  - name: x', '    type: api', `    local_path: ${hub.replace(/\\/g, '/')}`, '    test_runner: playwright-bdd',
    '    test_dir: tests/x', '    default_branch: main', '    test_env_url: http://localhost:1', '    scenario_language: tr', '    openapi: spec.json'].join('\n'));
  const calistir = () => { const out = join(hub, 'r.json'); try { ex(process.execPath, [ARAC, hub, '--json', out], { stdio: 'pipe' }); } catch {} return rf(out, 'utf8'); };
  assert.match(calistir(), /openapi.gen.ts yok/);
  ex(process.execPath, [join(dirname(ARAC), 'openapi-zod.mjs'), join(hub, 'spec.json'), '--out', join(td, 'lib', 'schemas', 'openapi.gen.ts')], { stdio: 'pipe' });
  assert.doesNotMatch(calistir(), /openapi\.gen\.ts (yok|spesifikasyonun başka)/);
  wf(join(hub, 'spec.json'), '{"openapi":"3.0.1","paths":{}}');
  assert.match(calistir(), /spesifikasyonun başka bir hâlinden/);
});

test('locator profili: stil sınıfı, yapısal seçici ve gerekçesi ayrılır', async () => {
  const { seciciSinifi, locatorProfili } = await import('../locator-profili.mjs');
  assert.equal(seciciSinifi('p.text-red-600'), 'stil');
  assert.equal(seciciSinifi('div.flex'), 'stil');
  assert.equal(seciciSinifi('div'), 'yapisal');
  assert.equal(seciciSinifi('span:visible'), 'yapisal');
  assert.equal(seciciSinifi('input[name="shipment[source]"]'), 'oznitelik');
  assert.equal(seciciSinifi('#cp-selection-actions'), 'oznitelik');
  assert.equal(seciciSinifi('div.row:not(.datagrid-head)'), 'sinif');
  const p = locatorProfili([['a.ts', [
    "page.getByRole('button', { name: 'Kaydet' });",
    "page.locator('div').filter({ hasText: 'x' }); // yapısal: başlık rolü yok",
    "page.locator('span').last();",
    "page.locator('p.text-red-600');",
  ].join('\n')]]);
  assert.equal(p.sayim.role, 1);
  assert.equal(p.sayim.yapisal, 2);
  assert.deepEqual(p.gerekcesizYapisal, ['a.ts:3']);
  assert.deepEqual(p.stil, ['a.ts:4']);
});
