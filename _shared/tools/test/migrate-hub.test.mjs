// node --test _shared/tools/test/migrate-hub.test.mjs — builds a pre-0.27.0 hub and migrates it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrateHub, migrateProjectsYaml, migrateFeature } from '../migrate-hub.mjs';
import { checkApproval, readState, summary } from '../run-state.mjs';

const digest = (t) => createHash('sha256').update(t).digest('hex');

function oldHub() {
  const hub = mkdtempSync(join(tmpdir(), 'hub-old-'));
  const run = join(hub, 'kosular', 'QA-1');
  mkdirSync(join(run, 'gorevler'), { recursive: true });
  mkdirSync(join(run, 'sonuclar'), { recursive: true });
  mkdirSync(join(hub, 'tests', 'x', 'features'), { recursive: true });
  writeFileSync(join(hub, 'projects.yaml'), [
    'projects:', '  - name: x', '    test_dir: tests/x', '    scenario_language: tr', '    gorsel: true',
    '    performans: { api_p95_ms: 500, sayfa_ms: 2000 }   # SLA', '    orkestrasyon:', '      plan_olayi: jira',
    '      onay_kanali: oturum', '      manuel_kosucu: sor', '      butce: { sure_dk: 30, token: 1000 }', ''].join('\n'));
  const plan = '# plan\r\nA1 bir senaryo\r\n';
  writeFileSync(join(run, 'plan-v1.md'), plan);
  writeFileSync(join(run, 'onarim-v1.md'), 'onarım\n');
  writeFileSync(join(run, 'bekleyen.md'), 'bekleniyor\n');
  writeFileSync(join(run, 'durum.json'), JSON.stringify({
    kosu: 'QA-1', proje: 'x', girdi: { ticket: 'QA-1', dal: 'feature/QA-1', proje: 'x' }, durum: 'onay-bekliyor',
    acildi: 't0', guncellendi: 't1', gecmis: [{ zaman: 't0', onceki: 'alindi', yeni: 'hazirlik' }, { zaman: 't1', onceki: 'plan', yeni: 'onay-bekliyor', neden: 'plan yazıldı' }],
    gorevler: [{ no: 1, isci: 'feature-test', mod: 'plan', dosya: 'gorevler/01-feature-test.json', sonuc_yolu: 'sonuclar/01-feature-test.json', sonuc: 'onay-bekliyor', harcanan: { sure_dk: 2, token: 500, kaynak: 'orkestrator', usd: 0.5 } }],
    sayaclar: { yeniden_plan: 1 }, butce: { sure_dk: 60, token: 300000, isci_cagrisi: 10 }, harcanan: { sure_dk: 2, token: 500, isci_cagrisi: 1, usd: 0.5 },
  }));
  writeFileSync(join(run, 'gorevler', '01-feature-test.json'), JSON.stringify({
    kosu: 'QA-1', gorev: 1, isci: 'feature-test', mod: 'plan', girdi: { ticket: 'QA-1' }, limitler: { duzeltme_turu: 3 },
    sonuc_yolu: 'sonuclar/01-feature-test.json', olusturuldu: 't0',
  }));
  writeFileSync(join(run, 'sonuclar', '01-feature-test.json'), JSON.stringify({
    kosu: 'QA-1', gorev: 1, isci: 'feature-test', durum: 'onay-bekliyor', ozet: 'plan yazıldı',
    ciktilar: { plan: 'plan-v1.md', dal_commit: 'abc1234' }, geri_bildirim: [{ tur: 'ortam-uyumsuz', detay: 'kapalı' }], sorular: [],
  }));
  writeFileSync(join(run, 'kararlar.jsonl'), JSON.stringify({ zaman: 't0', kosu: 'QA-1', durum: 'hazirlik', kural: 'K1', karar: 'test', secim: 'evet', gerekce: 'kod', veren: 'orkestrator', kanit: ['a'] }) + '\n');
  writeFileSync(join(run, 'onaylar.jsonl'), [
    { zaman: 't1', kosu: 'QA-1', konu: 'plan-v1.md', asama: 'onay1', karar: 'onay', veren: 'insan:ayse', kanal: 'oturum', ozet: digest(plan) },
    { zaman: 't2', kosu: 'QA-1', konu: 'plan-v1.md', asama: 'onay2', karar: 'onay', veren: 'insan:ayse', kanal: 'oturum', ozet: digest(plan) },
    { zaman: 't3', kosu: 'QA-1', konu: 'onarim-v1.md', asama: 'onarim', karar: 'red', veren: 'insan:ayse', kanal: 'oturum', ozet: digest('onarım\n'), not: 'hayır' },
  ].map((l) => JSON.stringify(l)).join('\n') + '\n');
  writeFileSync(join(hub, 'tests', 'x', 'bilinen-hatalar.json'), JSON.stringify([{ anahtar: 'B-1', baslik: 'T', kapsam: 'senaryo', kanit: 'kosular/QA-1/bug-A1.md' }]));
  writeFileSync(join(hub, 'tests', 'x', 'a11y-istisnalar.json'), JSON.stringify({ 'color-contrast': { 'seçici': '.x', 'gerekçe': 'r', onaylayan: 'a', tarih: 'd' } }));
  writeFileSync(join(hub, 'tests', 'x', 'kb-kapsam-disi.json'), JSON.stringify({ 'o/states/yasak:a->b': 'hedefte-test: t.js' }));
  writeFileSync(join(hub, 'tests', 'x', 'features', 'a.feature'), '  @gorsel @performans @kb:o/states/yasak:a->b\n  Senaryo: S\n');
  return hub;
}

test('a pre-0.27.0 run is moved and translated; approvals stay valid (digest of the CRLF plan too)', () => {
  const hub = oldHub();
  const { changes } = migrateHub(hub);
  assert.ok(changes.length > 5);
  const dir = join(hub, 'runs', 'QA-1');
  assert.ok(!existsSync(join(hub, 'kosular')));
  for (const f of ['state.json', 'decisions.jsonl', 'approvals.jsonl', 'tasks/01-feature-test.json', 'results/01-feature-test.json', 'pending.md', 'repair-v1.md']) {
    assert.ok(existsSync(join(dir, f)), f);
  }
  const s = readState(dir);
  assert.equal(s.state, 'awaiting-approval');
  assert.deepEqual(s.input, { ticket: 'QA-1', branch: 'feature/QA-1', project: 'x' });
  assert.deepEqual(s.history[1], { time: 't1', from: 'planning', to: 'awaiting-approval', reason: 'plan yazıldı' });
  assert.deepEqual(s.tasks[0], { no: 1, worker: 'feature-test', mode: 'plan', file: 'tasks/01-feature-test.json', result_path: 'results/01-feature-test.json', result: 'awaiting-approval', spent: { minutes: 2, tokens: 500, source: 'orchestrator', usd: 0.5 } });
  assert.deepEqual(s.counters, { replan: 1 });
  assert.deepEqual(s.budget, { minutes: 60, tokens: 300000, worker_calls: 10 });
  assert.equal(checkApproval(dir, 'plan-v1.md', 'approval2').valid, true);
  const repair = checkApproval(dir, 'repair-v1.md', 'repair');
  assert.equal(repair.valid, false);
  assert.match(repair.reason, /reject/);
  const d = JSON.parse(readFileSync(join(dir, 'decisions.jsonl'), 'utf8'));
  assert.deepEqual(d, { time: 't0', run: 'QA-1', state: 'preparing', rule: 'R1', decision: 'test', choice: 'evet', rationale: 'kod', by: 'orchestrator', evidence: ['a'] });
  const r = JSON.parse(readFileSync(join(dir, 'results', '01-feature-test.json'), 'utf8'));
  assert.deepEqual(r, { run: 'QA-1', task: 1, worker: 'feature-test', status: 'awaiting-approval', summary: 'plan yazıldı', outputs: { plan: 'plan-v1.md', branch_commit: 'abc1234' }, feedback: [{ type: 'env-mismatch', detail: 'kapalı' }], questions: [] });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'tasks', '01-feature-test.json'), 'utf8')).limits, { fix_rounds: 3 });
  assert.match(summary(dir), /approval approval2 plan-v1\.md: approve \(human:ayse, session\)/);
});

test('hub files: known bugs, a11y exceptions, out-of-scope list, feature tags, projects.yaml', () => {
  const hub = oldHub();
  migrateHub(hub);
  const td = join(hub, 'tests', 'x');
  assert.deepEqual(JSON.parse(readFileSync(join(td, 'known-bugs.json'), 'utf8')), [{ key: 'B-1', title: 'T', scope: 'scenario', evidence: 'runs/QA-1/bug-A1.md' }]);
  assert.deepEqual(JSON.parse(readFileSync(join(td, 'a11y-exceptions.json'), 'utf8')), { 'color-contrast': { selector: '.x', reason: 'r', approved_by: 'a', date: 'd' } });
  assert.deepEqual(JSON.parse(readFileSync(join(td, 'kb-out-of-scope.json'), 'utf8')), { 'o/states/illegal:a->b': 'tested-in-target: t.js' });
  assert.equal(readFileSync(join(td, 'features', 'a.feature'), 'utf8'), '  @visual @performance @kb:o/states/illegal:a->b\n  Senaryo: S\n');
  const y = readFileSync(join(hub, 'projects.yaml'), 'utf8');
  assert.match(y, /^ {4}visual: true$/m);
  assert.match(y, /^ {4}performance: \{ api_p95_ms: 500, page_ms: 2000 \} {3}# SLA$/m);
  assert.match(y, /^ {4}orchestration:\n {6}plan_event: jira\n {6}approval_channel: session\n {6}manual_runner: ask\n {6}budget: \{ minutes: 30, tokens: 1000 \}$/m);
  assert.match(y, /scenario_language: tr/);
});

test('idempotent: a second run changes nothing', () => {
  const hub = oldHub();
  migrateHub(hub);
  const before = readFileSync(join(hub, 'runs', 'QA-1', 'state.json'), 'utf8');
  assert.deepEqual(migrateHub(hub).changes, []);
  assert.equal(readFileSync(join(hub, 'runs', 'QA-1', 'state.json'), 'utf8'), before);
});

test('pure helpers leave English input alone', () => {
  const y = 'projects:\n  - name: x\n    visual: true\n    orchestration:\n      approval_channel: session\n';
  assert.equal(migrateProjectsYaml(y), y);
  assert.equal(migrateFeature('@visual @kb:a/states/illegal:x->y'), '@visual @kb:a/states/illegal:x->y');
});
