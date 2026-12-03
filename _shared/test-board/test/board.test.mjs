/**
 * Unit tests for the test board tools. No dependencies (node:test).
 *
 *   node --test _shared/test-board/test/board.test.mjs
 *
 * (Pass the file, not the folder: node would try to run the .spec.js files under fixtures as tests.)
 *
 * Test data (test/fixtures):
 *  - .features-gen/features/merchant-ui.feature.spec.js — real playwright-bdd output (generated on Windows,
 *    $uri with backslashes).
 *  - .features-gen/features/sample.feature.spec.js — hand-written (Linux path); failed, timed-out, skipped, manual,
 *    Outline and ticket-tagged scenarios. Its scenario texts are Turkish on purpose: hubs before 0.27.0 must still work.
 *  - results.json — Playwright JSON report of both files (merchant-ui from a real run, sample by hand).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildRun } from '../results-to-run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const boardDir = join(here, '..');
const fixtures = join(here, 'fixtures');
const tmp = mkdtempSync(join(tmpdir(), 'board-test-'));

function catalog(...extra) {
  const out = join(tmp, `catalog-${extra.join('-') || 'all'}.json`);
  execFileSync(process.execPath, [join(boardDir, 'build-catalog.mjs'), join(fixtures, 'features-gen'), ...extra, '--out', out]);
  return JSON.parse(readFileSync(out, 'utf8'));
}

const CATALOG = catalog();
const REPORT = JSON.parse(readFileSync(join(fixtures, 'results.json'), 'utf8'));
const find = (title) => CATALOG.scenarios.find((s) => s.title === title);
const id = (title) => find(title).id;

// ---------- build-catalog ----------

test('catalog: ids do not depend on the platform (Windows $uri also with /)', () => {
  for (const s of CATALOG.scenarios) {
    assert.ok(!s.id.includes('\\'), `backslash: ${s.id}`);
    assert.ok(!s.feature.includes('\\'), `backslash: ${s.feature}`);
  }
  assert.equal(id('Admin satıcılar listesini görür'), 'features/merchant-ui.feature:6');
  assert.equal(id('Geçen senaryo'), 'features/sample.feature:4');
});

test('catalog: scenario fields, Outline title, manual flag', () => {
  const ex = find('Tutar sınırları — Example #1');
  assert.ok(ex, 'an Outline row must be joined to its describe title');
  assert.equal(ex.pw, 'features/sample.feature.spec.js:35');
  assert.deepEqual(ex.steps, ['When tutar "0" girilir', 'Then istek reddedilir']);
  assert.equal(ex.featureTitle, 'Örnek akış');
  assert.equal(find('Manuel senaryo').manual, true);
  assert.equal(find('Geçen senaryo').manual, false);
  assert.ok(CATALOG.scenarios.some((s) => s.title.startsWith('Satıcılar doğrulama durumuna göre filtrelenir — Example')));
  assert.equal(CATALOG.scenarios.filter((s) => s.feature === 'features/sample.feature').length, 7);
});

test('catalog: --ticket filter (case-insensitive)', () => {
  const k = catalog('--ticket', 'qa-1');
  assert.deepEqual(k.scenarios.map((s) => s.title).sort(), ['Geçen senaryo', 'Kırılan senaryo']);
  assert.equal(k.ticket, 'qa-1');
});

test('catalog: spec files with CRLF line endings are read too', () => {
  const crlf = join(tmp, 'crlf');
  const target = join(crlf, '.features-gen', 'features');
  mkdirSync(target, { recursive: true });
  const source = join(fixtures, 'features-gen', '.features-gen', 'features');
  for (const name of readdirSync(source)) {
    writeFileSync(join(target, name), readFileSync(join(source, name), 'utf8').replace(/\r?\n/g, '\r\n'));
  }
  const out = join(tmp, 'catalog-crlf.json');
  execFileSync(process.execPath, [join(boardDir, 'build-catalog.mjs'), crlf, '--out', out]);
  assert.equal(JSON.parse(readFileSync(out, 'utf8')).scenarios.length, CATALOG.scenarios.length);
});

// ---------- results-to-run ----------

const RUN = buildRun(CATALOG, REPORT, 'test', { 'test-results/sample-ex1/test-finished-1.png': '/_blob/abc' }, {});
const result = (title) => RUN.results[id(title)];

test('run: passed scenario, a single curl without numbering', () => {
  const r = result('Geçen senaryo');
  assert.equal(r.s, 'passed');
  assert.deepEqual(r.st, ['p', 'p', 'p']);
  assert.ok(r.req.curl.startsWith('curl -X POST'), 'a single request must not get a "# 1/1" header');
});

test('run: failed scenario — steps, ANSI stripped, at most 8 curls', () => {
  const r = result('Kırılan senaryo');
  assert.equal(r.s, 'failed');
  assert.deepEqual(r.st, ['p', 'p', 'f']);
  assert.equal(r.e, 'expected 409 but was 200');
  assert.match(r.req.curl, /^# 1\/8\n/);
  assert.equal((r.req.curl.match(/^curl /gm) ?? []).length, 8);
  assert.match(r.req.note, /Showing the last 8 requests \(10 in total\)/);
});

test('run: in a failed scenario without marked steps the first step counts as failed', () => {
  const r = result('Adımsız kırılan senaryo');
  assert.equal(r.s, 'failed');
  assert.deepEqual(r.st, ['f', 's']);
});

test('run: a skipped scenario carries its reason, a manual scenario has no result', () => {
  const r = result('Atlanan senaryo');
  assert.equal(r.s, 'skipped');
  assert.deepEqual(r.st, ['s']);
  assert.equal(r.why, 'veri yok: TEST_DB_FILE tanımsız');
  assert.equal(result('Manuel senaryo'), undefined);
});

test('run: for a scenario that passed on retry the last attempt counts; the image URL is matched by path', () => {
  const r = result('Tutar sınırları — Example #1');
  assert.equal(r.s, 'passed');
  assert.equal(r.img, '/_blob/abc');
  assert.equal(r.fl, true, 'a scenario that passed on retry must be marked flaky (fl)');
  assert.equal(result('Geçen senaryo').fl, undefined, 'a scenario that passed on the first attempt is not flaky');
});

test('run: when the same scenario differs between two projects, failed wins', () => {
  assert.equal(result('Tutar sınırları — Example #2').s, 'failed');
});

test('run: stats and screenshot list', () => {
  const counts = Object.values(RUN.results).reduce((a, r) => ({ ...a, [r.s]: (a[r.s] ?? 0) + 1 }), {});
  assert.deepEqual(RUN.stats, { passed: counts.passed ?? 0, failed: counts.failed ?? 0, skipped: counts.skipped ?? 0 });
  assert.equal(RUN.stats.failed, 3);
  assert.equal(RUN.stats.skipped, 1);
  const shots = {};
  buildRun(CATALOG, REPORT, 'x', {}, shots);
  assert.equal(shots[id('Tutar sınırları — Example #1')], 'test-results/sample-ex1/test-finished-1.png');
  assert.equal(shots[id('Kırılan senaryo')], undefined);
});

// ---------- board.html must give the same result as results-to-run ----------

test('board: buildRun inside board.html gives the same result as results-to-run', () => {
  const html = readFileSync(join(boardDir, 'board.html'), 'utf8');
  const start = html.indexOf('  function buildRun(report, label) {');
  const end = html.indexOf('  // ---------- state');
  assert.ok(start > 0 && end > start, 'buildRun not found in board.html — the template changed');
  const boardBuildRun = new Function('catalog', `${html.slice(start, end)}\nreturn buildRun;`)(CATALOG.scenarios);
  const fromBoard = boardBuildRun(REPORT, 'test');
  const fromScript = buildRun(CATALOG, REPORT, 'test');
  const plain = (run) => Object.fromEntries(Object.entries(run.results).map(([k, r]) =>
    [k, { s: r.s, st: r.st, e: r.e, why: r.why, fl: r.fl, curl: r.req?.curl, note: r.req?.note }]));
  assert.deepEqual(plain(fromBoard), plain(fromScript));
  assert.deepEqual(fromBoard.stats, fromScript.stats);
});

// ---------- render-board ----------

function renderBoard(...args) {
  const out = join(tmp, `board-${Math.random().toString(36).slice(2)}.html`);
  const stderr = execFileSync(process.execPath, [join(boardDir, 'render-board.mjs'), ...args, '--out', out], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { html: readFileSync(out, 'utf8'), stderr };
}

test('render: title and command are HTML-escaped, the config cannot escape the script', () => {
  const { html } = renderBoard('--title', 'A <b>&</b> "B"', '--subtitle', '</script><script>alert(1)</script>',
    '--command', 'npm test && echo "<x>"');
  assert.ok(html.includes('<title>A &lt;b&gt;&amp;&lt;/b&gt; &quot;B&quot;</title>'));
  assert.ok(html.includes('npm test &amp;&amp; echo &quot;&lt;x&gt;&quot;'));
  assert.ok(!html.includes('</script><script>alert(1)'), 'subtitle can close the script tag');
  assert.ok(!/__BOARD_(TITLE|CONFIG)__|__RUN_COMMAND__/.test(html), 'a placeholder is left');
});

test('render: every key of the English dictionary is in the template; English is the default', () => {
  const dict = JSON.parse(readFileSync(join(boardDir, 'i18n', 'en.json'), 'utf8'));
  const template = readFileSync(join(boardDir, 'board.html'), 'utf8');
  const missing = Object.keys(dict).filter((k) => !k.startsWith('_') && !template.includes(k));
  assert.deepEqual(missing, [], 'the template changed; update i18n/en.json');
  assert.ok(renderBoard().html.includes('Loading scenarios…'));
  assert.ok(renderBoard('--lang', 'tr').html.includes('Senaryolar yükleniyor…'));
});

test('render: known-bugs.json goes into the config with English keys (Turkish keys before 0.27.0 too)', () => {
  const known = join(tmp, 'known-bugs.json');
  writeFileSync(known, JSON.stringify([{ key: 'X-1', title: 'T', scope: 'suite', symptom: 's' }, { anahtar: 'X-2', baslik: 'U', kapsam: 'scenario' }]));
  const { html } = renderBoard('--known', known);
  assert.match(html, /"knownBugs":\[\{"key":"X-1","title":"T","scope":"suite","symptom":"s"\},\{"key":"X-2","title":"U","scope":"scenario"\}\]/);
});

// ---------- traceability (tools/traceability.mjs) ----------

const tr = await import('../../tools/traceability.mjs');
const KB = join(fixtures, 'kb');

test('traceability: slug is stable and keeps Turkish characters', () => {
  assert.equal(tr.slug('R5 `başka satıcı` siparişi görmez'), 'r5-başka-satıcı-siparişi-görmez');
  assert.equal(tr.slug('  POST /api/orders/:id/cancel '), 'post-api-orders-:id-cancel');
});

test('traceability: the inventory makes items of headings and transitions, skips the conflicts section', () => {
  const ids = tr.inventory(KB).map((m) => m.id);
  assert.deepEqual(ids, [
    'orders/rules/r4-stok-negatif-olamaz',
    'orders/rules/r5-başka-satıcı-siparişi-görmez',
    'orders/states/created->approved',
    'orders/states/approved->shipped',
    'orders/states/illegal:shipped->cancelled',
    'orders/states/illegal:cancelled->approved',
    'ui/admin/orders/sipariş-listesi',
    'ui/cross-panel-flows/sipariş-ve-stok',
  ]);
});

test('traceability: matrix — covered, deliberately out of scope, open, orphan tag; the old yasak: tag still matches', () => {
  const m = tr.matrix(tr.inventory(KB), CATALOG, {
    'ui/admin/orders/sipariş-listesi': 'Read-only list; the API tests cover it',
    'orders/rules/deleted-rule': 'old reason',
  });
  assert.deepEqual(m.summary, { total: 8, covered: 2, outOfScope: 1, testedInTarget: 0, open: 5 });
  const item = (x) => m.items.find((i) => i.id === x);
  assert.deepEqual(item('orders/rules/r4-stok-negatif-olamaz').scenarios, [id('Geçen senaryo')]);
  assert.equal(item('orders/states/illegal:shipped->cancelled').status, 'covered');
  assert.equal(item('ui/admin/orders/sipariş-listesi').reason, 'Read-only list; the API tests cover it');
  assert.deepEqual(m.orphanTags, [{ tag: '@kb:orders/rules/eski-kural', scenarios: [id('Kırılan senaryo')] }]);
  assert.deepEqual(m.extraOutOfScope, ['orders/rules/deleted-rule']);
  assert.deepEqual(m.scopes.orders, { total: 6, covered: 2, outOfScope: 0, testedInTarget: 0, open: 4 });
});

test('traceability: tested-in-target reasons are counted (and the old hedefte-test: prefix)', () => {
  const m = tr.matrix(tr.inventory(KB), { scenarios: [] }, {
    'orders/rules/r4-stok-negatif-olamaz': 'tested-in-target: test/stock.test.js',
    'orders/rules/r5-başka-satıcı-siparişi-görmez': 'hedefte-test: test/scope.test.js',
  });
  assert.equal(m.summary.testedInTarget, 2);
});

test('traceability: the command line writes coverage.json and carries the KB commit', () => {
  const out = join(tmp, 'coverage.json');
  const catalogPath = join(tmp, 'catalog-all.json');
  execFileSync(process.execPath, [join(boardDir, '..', 'tools', 'traceability.mjs'), '--kb', KB, '--catalog', catalogPath, '--out', out],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  const k = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(k.kbCommit, 'abc1234');
  assert.equal(k.summary.total, 8);
});
