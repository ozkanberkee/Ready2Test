#!/usr/bin/env node
/**
 * Migrates a hub written before 0.27.0 to the English names (docs/naming.md). Idempotent: running it again changes
 * nothing. No dependencies.
 *
 *   node migrate-hub.mjs <hub> [--dry-run]
 *
 * What it changes:
 *  - kosular/<run>/ → runs/<run>/: durum.json → state.json, kararlar.jsonl → decisions.jsonl, onaylar.jsonl →
 *    approvals.jsonl, gorevler/ → tasks/, sonuclar/ → results/, kiriklar.json → failures.json, bekleyen.md → pending.md,
 *    rapor.md → report.md, onarim-vN.md → repair-vN.md; every JSON key and value inside (states, stages, rule ids
 *    K→R, approvers insan:→human:). Approved files keep their content, so approval digests stay valid.
 *  - <test_dir>/bilinen-hatalar.json → known-bugs.json, a11y-istisnalar.json → a11y-exceptions.json,
 *    kb-kapsam-disi.json → kb-out-of-scope.json (keys translated).
 *  - projects.yaml: Turkish keys and enum values (line by line; comments are kept).
 *  - .feature files: tags @gorsel → @visual, @performans → @performance, @kb:…/yasak: → @kb:…/illegal:.
 * What it reports but does not change (code — done by hand or by project-test as UPDATE items):
 *  - lib/support/gorsel.ts / performans.ts, package.json scripts (test:gorsel, schemas:kontrol, --siki/--kontrol),
 *    CI files using NOBETCI_OLAY / HEDEF_* / kosular/, Turkish Gherkin (scenario_language: tr stays valid).
 *
 * Exit: 0 ok (with or without changes) · 2 usage.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATES = {
  alindi: 'received', hazirlik: 'preparing', bekliyor: 'waiting', plan: 'planning', 'onay-bekliyor': 'awaiting-approval',
  uygulama: 'applying', triyaj: 'triage', 'insan-karari': 'human-decision', rapor: 'reporting', 'yayin-onayi': 'awaiting-publish',
  kapandi: 'closed', durduruldu: 'stopped',
};
const STAGES = { onay1: 'approval1', onay2: 'approval2', onarim: 'repair', 'kb-yenile': 'kb-refresh', manuel: 'manual', karantina: 'quarantine', yayin: 'publish' };
const RESULT_STATES = { tamam: 'done', 'onay-bekliyor': 'awaiting-approval', 'insan-gerek': 'needs-human', bekliyor: 'waiting', basarisiz: 'failed' };
const FEEDBACK = {
  'kb-eski': 'kb-stale', 'ortam-uyumsuz': 'env-mismatch', 'locator-yok': 'locator-missing', kirmizi: 'red', 'kanit-yetersiz': 'weak-evidence',
  'kapsam-belirsiz': 'unclear-scope', 'on-kosul-eksik': 'missing-precondition', butce: 'budget', oneri: 'suggestion',
};
const MODES = { uygula: 'apply' };
const CHANNELS = { oturum: 'session' };
const DECISIONS = { onay: 'approve', red: 'reject' };
const COUNTERS = { yeniden_plan: 'replan', ortam_kontrol: 'env_check', on_kontrol_tekrar: 'precheck_retry', duzeltme_turu: 'fix_rounds' };
const SPEND_SOURCE = { isci: 'worker', orkestrator: 'orchestrator' };
const KEYS = {
  // state.json
  kosu: 'run', proje: 'project', girdi: 'input', durum: 'state', acildi: 'opened', guncellendi: 'updated', gecmis: 'history',
  gorevler: 'tasks', sayaclar: 'counters', butce: 'budget', harcanan: 'spent', zaman: 'time', onceki: 'from', yeni: 'to', neden: 'reason',
  isci: 'worker', mod: 'mode', dosya: 'file', sonuc_yolu: 'result_path', sonuc: 'result', kaynak: 'source',
  sure_dk: 'minutes', token: 'tokens', isci_cagrisi: 'worker_calls',
  // task / result
  gorev: 'task', onayli_plan: 'approved_plan', onay_ozeti: 'approval_digest', limitler: 'limits', olusturuldu: 'created',
  ozet: 'summary', ciktilar: 'outputs', geri_bildirim: 'feedback', sorular: 'questions',
  dal_commit: 'branch_commit', sonuclar: 'results', kiriklar: 'failures', yazilan_senaryolar: 'written_scenarios',
  degisen_dosyalar: 'changed_files', rapor: 'report', pano: 'board',
  tur: 'type', detay: 'detail', senaryo: 'scenario', adim: 'step', beklenen: 'expected', gelen: 'actual', kanit: 'evidence',
  // input (free-form; the common keys)
  ek_senaryolar: 'extra_scenarios', kararlar: 'decisions', degisiklik: 'change', basiz: 'headless', onayli_ek: 'approved_extra',
  onceki_plan: 'previous_plan', dal: 'branch',
  // decision / approval
  kural: 'rule', karar: 'decision', secim: 'choice', gerekce: 'rationale', veren: 'by',
  konu: 'subject', asama: 'stage', kanal: 'channel', not: 'note',
  ...COUNTERS,
};

const renameFile = (name) => name
  .replace(/^onarim-v(\d+)\.md$/, 'repair-v$1.md')
  .replace(/^kiriklar\.json$/, 'failures.json')
  .replace(/^bekleyen\.md$/, 'pending.md')
  .replace(/^rapor\.md$/, 'report.md');
const renamePath = (p) => typeof p === 'string'
  ? p.replace(/^kosular\//, 'runs/').replace(/(^|\/)gorevler\//, '$1tasks/').replace(/(^|\/)sonuclar\//, '$1results/')
    .split('/').map((seg, i, all) => (i === all.length - 1 ? renameFile(seg) : seg)).join('/')
  : p;
const by = (v) => (typeof v === 'string' ? v.replace(/^insan:/, 'human:').replace(/^arac$/, 'tool').replace(/^orkestrator$/, 'orchestrator') : v);

/** Renames keys recursively; `values` maps a value by its (new) key. */
function mapKeys(x, values = {}, keyMap = KEYS) {
  if (Array.isArray(x)) return x.map((v) => mapKeys(v, values, keyMap));
  if (!x || typeof x !== 'object') return x;
  const out = {};
  for (const [k, v] of Object.entries(x)) {
    const nk = keyMap[k] ?? k;
    const mapped = mapKeys(v, values, keyMap);
    out[nk] = values[nk] ? values[nk](mapped) : mapped;
  }
  return out;
}
const lookup = (table) => (v) => (typeof v === 'string' && table[v] ? table[v] : v);
const rule = (v) => (typeof v === 'string' ? v.replace(/^K(\d+)$/, 'R$1') : v);

export function migrateState(s) {
  const out = mapKeys(s, {
    state: lookup(STATES), from: lookup(STATES), to: lookup(STATES), mode: lookup(MODES), result: lookup(RESULT_STATES),
    source: lookup(SPEND_SOURCE), file: renamePath, result_path: renamePath,
  });
  if (out.counters) out.counters = mapKeys(out.counters, {}, COUNTERS);
  return out;
}
export const migrateDecision = (d) => mapKeys(d, { rule, by, state: lookup(STATES) });
/** Approval line; its `ozet` is the sha256 digest of the approved file (not a summary). */
export function migrateApproval(a) {
  const { ozet, ...rest } = a;
  const m = mapKeys(rest, {
    stage: lookup(STAGES), decision: lookup(DECISIONS), channel: lookup(CHANNELS), by,
    subject: (v) => lookup({ manuel: 'manual', yayin: 'publish' })(renamePath(v)),
  });
  if (ozet !== undefined && m.digest === undefined) m.digest = ozet;
  return m;
}
export const migrateTask = (t) => mapKeys(t, { mode: lookup(MODES), result_path: renamePath, approved_plan: renamePath });
export const migrateResult = (r) => mapKeys(r, {
  status: lookup(RESULT_STATES), type: lookup(FEEDBACK), plan: renamePath, failures: renamePath, report: renamePath,
});
/** Result files use `durum` for the result status (not the run state) and `ozet` for the summary. */
export function migrateResultFile(r) {
  const pre = { ...r };
  if ('durum' in pre) { pre.status = pre.durum; delete pre.durum; }
  return migrateResult(pre);
}

export function migrateKnownBugs(list) {
  return list.map((b) => mapKeys(b, { scope: lookup({ senaryo: 'scenario', ortam: 'environment' }), evidence: renamePath },
    { anahtar: 'key', baslik: 'title', kapsam: 'scope', belirti: 'symptom', kanit: 'evidence', kod: 'code', tarih: 'date' }));
}
export function migrateA11yExceptions(obj) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, mapKeys(v, {}, { 'seçici': 'selector', 'gerekçe': 'reason', onaylayan: 'approved_by', tarih: 'date' })]));
}
export function migrateOutOfScope(obj) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.replace(/\/yasak:/, '/illegal:'), typeof v === 'string' ? v.replace(/^hedefte-test:/i, 'tested-in-target:') : v]));
}

/** projects.yaml, line by line (keeps comments and layout). */
export function migrateProjectsYaml(text) {
  const keys = {
    orkestrasyon: 'orchestration', tetik: 'triggers', plan_olayi: 'plan_event', plan_durumu: 'plan_status', gorev_kaynagi: 'task_source',
    onay_kanali: 'approval_channel', onaylayicilar: 'approvers', manuel_kosucu: 'manual_runner', butce: 'budget',
    sure_dk: 'minutes', token: 'tokens', isci_cagrisi: 'worker_calls', gorsel: 'visual', performans: 'performance', sayfa_ms: 'page_ms',
    etiketler: 'tags', esik: 'threshold',
  };
  const values = { approval_channel: { oturum: 'session' }, manual_runner: { ajan: 'agent', uzman: 'expert', sor: 'ask' } };
  return text.split(/(\r?\n)/).map((line) => {
    const m = line.match(/^(\s*-?\s*)([A-Za-z_]+)(\s*:)(.*)$/);
    if (!m || !(m[2] in keys)) return line;
    const nk = keys[m[2]];
    let rest = m[4];
    const vm = rest.match(/^(\s*)([a-z]+)(\s*(#.*)?)$/);
    if (vm && values[nk]?.[vm[2]]) rest = `${vm[1]}${values[nk][vm[2]]}${vm[3]}`;
    return `${m[1]}${nk}${m[3]}${rest}`;
  }).map((line) => line.replace(/([{,]\s*)([A-Za-z_]+)(\s*:)/g, (all, pre, k, colon) => (k in keys ? `${pre}${keys[k]}${colon}` : all)))
    .join('');
}

export function migrateFeature(text) {
  return text
    .replace(/@gorsel\b/g, '@visual')
    .replace(/@performans\b/g, '@performance')
    .replace(/(@kb:[^\s]*\/)yasak:/g, '$1illegal:');
}

// ---------- file system ----------

export function migrateHub(hub, { dryRun = false } = {}) {
  const changes = [];
  const manual = [];
  const write = (p, text) => { changes.push(`write ${rel(p)}`); if (!dryRun) writeFileSync(p, text); };
  const move = (a, b) => { changes.push(`move ${rel(a)} → ${rel(b)}`); if (!dryRun) renameSync(a, b); };
  const rel = (p) => p.slice(hub.length + 1).replace(/\\/g, '/');
  const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const lines = (p) => readFileSync(p, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const rewriteJson = (p, fn) => { const before = json(p); const after = fn(before); if (!same(before, after)) write(p, JSON.stringify(after, null, 2) + '\n'); };
  const rewriteLines = (p, fn) => {
    const before = lines(p); const after = before.map(fn);
    if (!same(before, after)) write(p, after.map((l) => JSON.stringify(l)).join('\n') + (after.length ? '\n' : ''));
  };

  // 1. kosular/ → runs/
  const oldRoot = join(hub, 'kosular');
  const newRoot = join(hub, 'runs');
  if (existsSync(oldRoot)) {
    if (!existsSync(newRoot)) { changes.push('mkdir runs/'); if (!dryRun) mkdirSync(newRoot); }
    for (const run of readdirSync(oldRoot)) {
      const from = join(oldRoot, run);
      const to = join(newRoot, run);
      if (!statSync(from).isDirectory()) continue;
      if (existsSync(to)) { manual.push(`runs/${run} and kosular/${run} both exist — merge by hand`); continue; }
      move(from, to);
    }
    if (!dryRun && readdirSync(oldRoot).length === 0) { changes.push('remove empty kosular/'); rmdirSync(oldRoot); }
  }
  const runRoot = dryRun && !existsSync(newRoot) ? oldRoot : newRoot;
  if (existsSync(runRoot)) {
    for (const run of readdirSync(runRoot)) {
      const dir = join(runRoot, run);
      if (!statSync(dir).isDirectory()) continue;
      for (const [a, b] of [['durum.json', 'state.json'], ['kararlar.jsonl', 'decisions.jsonl'], ['onaylar.jsonl', 'approvals.jsonl'], ['gorevler', 'tasks'], ['sonuclar', 'results']]) {
        if (existsSync(join(dir, a)) && !existsSync(join(dir, b))) move(join(dir, a), join(dir, b));
      }
      for (const f of readdirSync(dir)) {
        const nf = renameFile(f);
        if (nf !== f && !existsSync(join(dir, nf))) move(join(dir, f), join(dir, nf));
      }
      if (dryRun) continue;
      const at = (f) => join(dir, f);
      if (existsSync(at('state.json'))) rewriteJson(at('state.json'), migrateState);
      if (existsSync(at('decisions.jsonl'))) rewriteLines(at('decisions.jsonl'), migrateDecision);
      if (existsSync(at('approvals.jsonl'))) rewriteLines(at('approvals.jsonl'), migrateApproval);
      for (const [sub, fn] of [['tasks', migrateTask], ['results', migrateResultFile]]) {
        if (!existsSync(at(sub))) continue;
        for (const f of readdirSync(at(sub)).filter((x) => x.endsWith('.json'))) rewriteJson(join(at(sub), f), fn);
      }
    }
  }

  // 2. projects.yaml and per-project files
  const py = join(hub, 'projects.yaml');
  const testDirs = [];
  if (existsSync(py)) {
    const text = readFileSync(py, 'utf8');
    const next = migrateProjectsYaml(text);
    if (next !== text) write(py, next);
    for (const m of text.matchAll(/^\s*test_dir:\s*["']?([^"'\s#]+)/gm)) testDirs.push(m[1]);
    if (/scenario_language:\s*tr\b/.test(text)) manual.push('projects.yaml: scenario_language is tr — new hubs use en; translating existing scenarios is a separate, approved step');
  }
  for (const td of [...new Set(testDirs)]) {
    const base = join(hub, td);
    if (!existsSync(base)) continue;
    const pairs = [['bilinen-hatalar.json', 'known-bugs.json', migrateKnownBugs], ['a11y-istisnalar.json', 'a11y-exceptions.json', migrateA11yExceptions],
      ['kb-kapsam-disi.json', 'kb-out-of-scope.json', migrateOutOfScope]];
    for (const [a, b, fn] of pairs) {
      if (existsSync(join(base, a)) && !existsSync(join(base, b))) move(join(base, a), join(base, b));
      const target = existsSync(join(base, b)) ? join(base, b) : join(base, a);
      if (!dryRun && existsSync(target)) rewriteJson(target, fn);
    }
    const walk = (d) => readdirSync(d).flatMap((n) => {
      if (['node_modules', '.features-gen', 'reports', 'test-results', 'playwright-report'].includes(n)) return [];
      const p = join(d, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
    for (const f of walk(base)) {
      if (f.endsWith('.feature')) {
        const text = readFileSync(f, 'utf8');
        const next = migrateFeature(text);
        if (next !== text) write(f, next);
      } else if (/[\\/]lib[\\/]support[\\/](gorsel|performans)\.ts$/.test(f)) {
        manual.push(`${rel(f)}: replace with the 0.27.0 template (_shared/templates/visual.ts / performance.ts) and update imports`);
      } else if (/[\\/]package\.json$/.test(f) && /test:gorsel|test:performans|schemas:kontrol|--kontrol|--siki/.test(readFileSync(f, 'utf8'))) {
        manual.push(`${rel(f)}: rename scripts test:gorsel → test:visual, test:performans → test:performance, schemas:kontrol → schemas:check, flags --kontrol → --check, --siki → --strict`);
      }
    }
  }

  // 3. CI files (reported only: they hold secrets' names and runner settings)
  for (const ci of ['.gitlab/nobetci.yml', '.github/workflows/nobetci.yml']) {
    const p = join(hub, ci);
    if (existsSync(p) && /NOBETCI_OLAY|HEDEF_|kosular\/|orkestrator/.test(readFileSync(p, 'utf8'))) {
      manual.push(`${ci}: replace with _shared/templates/${ci.includes('gitlab') ? 'orchestrator-gitlab-ci.yml' : 'orchestrator-github-actions.yml'} (variables renamed: NOBETCI_EVENT/BRANCH/PROJECT, TARGET_*); update the trigger callers too`);
    }
  }
  return { changes, manual };
}

function main() {
  const args = process.argv.slice(2);
  const hub = args.find((a) => !a.startsWith('--'));
  if (!hub || !existsSync(join(hub, 'projects.yaml'))) {
    console.error('Usage: node migrate-hub.mjs <hub> [--dry-run]   (<hub> must contain projects.yaml)');
    process.exit(2);
  }
  const { changes, manual } = migrateHub(resolve(hub), { dryRun: args.includes('--dry-run') });
  console.log(changes.length ? changes.join('\n') : 'nothing to migrate');
  if (manual.length) console.log(`\nTo do by hand:\n- ${manual.join('\n- ')}`);
}

function runDirectly() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}

if (runDirectly()) main();
