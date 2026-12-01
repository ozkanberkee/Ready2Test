// node --test _shared/tools/test/hub-denetim.test.mjs — geçici bir hub kurup aracı alt süreç olarak çalıştırır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARAC = join(dirname(fileURLToPath(import.meta.url)), '..', 'hub-denetim.mjs');

function hubKur(feature, step, cfg = '') {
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
