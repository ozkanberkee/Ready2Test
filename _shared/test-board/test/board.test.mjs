/**
 * Test panosu araçlarının birim testleri. Bağımlılık yok (node:test).
 *
 *   node --test _shared/test-board/test/board.test.mjs
 *
 * (Klasörü değil dosyayı ver: fixtures içindeki .spec.js dosyalarını node test sanıp çalıştırmaya çalışır.)
 *
 * Test verisi (test/fixtures):
 *  - .features-gen/features/merchant-ui.feature.spec.js — gerçek bir playwright-bdd çıktısı (Windows'ta üretildi,
 *    $uri ters eğik çizgili).
 *  - .features-gen/features/ornek.feature.spec.js — elle yazıldı (Linux yolu); kırılan, zaman aşımı, atlanan, manuel,
 *    Outline ve ticket etiketli senaryolar.
 *  - results.json — iki dosyanın Playwright JSON raporu (merchant-ui gerçek koşudan, ornek elle).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildRun } from '../results-to-run.mjs';

const burasi = dirname(fileURLToPath(import.meta.url));
const pano = join(burasi, '..');
const fixtures = join(burasi, 'fixtures');
const gecici = mkdtempSync(join(tmpdir(), 'pano-test-'));

function katalog(...ek) {
  const out = join(gecici, `catalog-${ek.join('-') || 'tum'}.json`);
  execFileSync(process.execPath, [join(pano, 'build-catalog.mjs'), join(fixtures, 'features-gen'), ...ek, '--out', out]);
  return JSON.parse(readFileSync(out, 'utf8'));
}

const KATALOG = katalog();
const RAPOR = JSON.parse(readFileSync(join(fixtures, 'results.json'), 'utf8'));
const bul = (baslik) => KATALOG.scenarios.find((s) => s.title === baslik);
const id = (baslik) => bul(baslik).id;

// ---------- build-catalog ----------

test('katalog: kimlikler platformdan bağımsız (Windows $uri da / ile)', () => {
  for (const s of KATALOG.scenarios) {
    assert.ok(!s.id.includes('\\'), `ters eğik çizgi: ${s.id}`);
    assert.ok(!s.feature.includes('\\'), `ters eğik çizgi: ${s.feature}`);
  }
  assert.equal(id('Admin satıcılar listesini görür'), 'features/merchant-ui.feature:6');
  assert.equal(id('Geçen senaryo'), 'features/ornek.feature:4');
});

test('katalog: senaryo alanları, Outline başlığı, manuel işareti', () => {
  const ex = bul('Tutar sınırları — Example #1');
  assert.ok(ex, 'Outline satırı başlığa describe adıyla birleşmeli');
  assert.equal(ex.pw, 'features/ornek.feature.spec.js:35');
  assert.deepEqual(ex.steps, ['When tutar "0" girilir', 'Then istek reddedilir']);
  assert.equal(ex.featureTitle, 'Örnek akış');
  assert.equal(bul('Manuel senaryo').manual, true);
  assert.equal(bul('Geçen senaryo').manual, false);
  assert.ok(KATALOG.scenarios.some((s) => s.title.startsWith('Satıcılar doğrulama durumuna göre filtrelenir — Example')));
  assert.equal(KATALOG.scenarios.filter((s) => s.feature === 'features/ornek.feature').length, 7);
});

test('katalog: --ticket filtresi (büyük/küçük harf duyarsız)', () => {
  const k = katalog('--ticket', 'qa-1');
  assert.deepEqual(k.scenarios.map((s) => s.title).sort(), ['Geçen senaryo', 'Kırılan senaryo']);
  assert.equal(k.ticket, 'qa-1');
});

test('katalog: CRLF satır sonlu spec dosyaları da okunur', () => {
  const crlf = join(gecici, 'crlf');
  const hedef = join(crlf, '.features-gen', 'features');
  mkdirSync(hedef, { recursive: true });
  const kaynak = join(fixtures, 'features-gen', '.features-gen', 'features');
  for (const ad of readdirSync(kaynak)) {
    writeFileSync(join(hedef, ad), readFileSync(join(kaynak, ad), 'utf8').replace(/\r?\n/g, '\r\n'));
  }
  const out = join(gecici, 'catalog-crlf.json');
  execFileSync(process.execPath, [join(pano, 'build-catalog.mjs'), crlf, '--out', out]);
  assert.equal(JSON.parse(readFileSync(out, 'utf8')).scenarios.length, KATALOG.scenarios.length);
});

// ---------- results-to-run ----------

const RUN = buildRun(KATALOG, RAPOR, 'test', { 'test-results/ornek-ex1/test-finished-1.png': '/_blob/abc' }, {});
const sonuc = (baslik) => RUN.results[id(baslik)];

test('koşu: geçen senaryo, tek curl numarasız', () => {
  const r = sonuc('Geçen senaryo');
  assert.equal(r.s, 'passed');
  assert.deepEqual(r.st, ['p', 'p', 'p']);
  assert.ok(r.req.curl.startsWith('curl -X POST'), 'tek istekte "# 1/1" başlığı olmamalı');
});

test('koşu: kırılan senaryo — adımlar, ANSI temizliği, en fazla 8 curl', () => {
  const r = sonuc('Kırılan senaryo');
  assert.equal(r.s, 'failed');
  assert.deepEqual(r.st, ['p', 'p', 'f']);
  assert.equal(r.e, 'expected 409 but was 200');
  assert.match(r.req.curl, /^# 1\/8\n/);
  assert.equal((r.req.curl.match(/^curl /gm) ?? []).length, 8);
  assert.match(r.req.note, /Son 8 istek gösteriliyor \(toplam 10\)/);
});

test('koşu: adımı işaretlenmemiş kırılan senaryoda ilk adım kırık sayılır', () => {
  const r = sonuc('Adımsız kırılan senaryo');
  assert.equal(r.s, 'failed');
  assert.deepEqual(r.st, ['f', 's']);
});

test('koşu: atlanan senaryo gerekçesini taşır, manuel senaryo sonuçta yok', () => {
  const r = sonuc('Atlanan senaryo');
  assert.equal(r.s, 'skipped');
  assert.deepEqual(r.st, ['s']);
  assert.equal(r.why, 'veri yok: TEST_DB_FILE tanımsız');
  assert.equal(sonuc('Manuel senaryo'), undefined);
});

test('koşu: retry\'da geçen senaryoda son deneme geçerli; görsel URL\'si yoldan eşlenir', () => {
  const r = sonuc('Tutar sınırları — Example #1');
  assert.equal(r.s, 'passed');
  assert.equal(r.img, '/_blob/abc');
  assert.equal(r.fl, true, "retry'da geçen senaryo kararsız (fl) işaretlenmeli");
  assert.equal(sonuc('Geçen senaryo').fl, undefined, 'ilk denemede geçen senaryo kararsız değil');
});

test('koşu: aynı senaryo iki projede farklıysa kırılan kazanır', () => {
  assert.equal(sonuc('Tutar sınırları — Example #2').s, 'failed');
});

test('koşu: istatistik ve ekran görüntüsü listesi', () => {
  const sayilar = Object.values(RUN.results).reduce((a, r) => ({ ...a, [r.s]: (a[r.s] ?? 0) + 1 }), {});
  assert.deepEqual(RUN.stats, { passed: sayilar.passed ?? 0, failed: sayilar.failed ?? 0, skipped: sayilar.skipped ?? 0 });
  assert.equal(RUN.stats.failed, 3);
  assert.equal(RUN.stats.skipped, 1);
  const shots = {};
  buildRun(KATALOG, RAPOR, 'x', {}, shots);
  assert.equal(shots[id('Tutar sınırları — Example #1')], 'test-results/ornek-ex1/test-finished-1.png');
  assert.equal(shots[id('Kırılan senaryo')], undefined);
});

// ---------- board.html ile results-to-run aynı sonucu vermeli ----------

test('pano: board.html içindeki buildRun, results-to-run ile aynı sonucu üretir', () => {
  const html = readFileSync(join(pano, 'board.html'), 'utf8');
  const bas = html.indexOf('  function buildRun(report, label) {');
  const son = html.indexOf('  // ---------- durum hesapları');
  assert.ok(bas > 0 && son > bas, 'board.html içinde buildRun bulunamadı — şablon değişmiş');
  const panoBuildRun = new Function('catalog', `${html.slice(bas, son)}\nreturn buildRun;`)(KATALOG.scenarios);
  const panodan = panoBuildRun(RAPOR, 'test');
  const scriptten = buildRun(KATALOG, RAPOR, 'test');
  const sade = (run) => Object.fromEntries(Object.entries(run.results).map(([k, r]) =>
    [k, { s: r.s, st: r.st, e: r.e, why: r.why, fl: r.fl, curl: r.req?.curl, note: r.req?.note }]));
  assert.deepEqual(sade(panodan), sade(scriptten));
  assert.deepEqual(panodan.stats, scriptten.stats);
});

// ---------- render-board ----------

function panoUret(...arg) {
  const out = join(gecici, `board-${Math.random().toString(36).slice(2)}.html`);
  const stderr = execFileSync(process.execPath, [join(pano, 'render-board.mjs'), ...arg, '--out', out], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { html: readFileSync(out, 'utf8'), stderr };
}

test('pano üretimi: başlık ve komut HTML-kaçışlı, config script içinden kaçamaz', () => {
  const { html } = panoUret('--title', 'A <b>&</b> "B"', '--subtitle', '</script><script>alert(1)</script>',
    '--command', 'npm test && echo "<x>"');
  assert.ok(html.includes('<title>A &lt;b&gt;&amp;&lt;/b&gt; &quot;B&quot;</title>'));
  assert.ok(html.includes('npm test &amp;&amp; echo &quot;&lt;x&gt;&quot;'));
  assert.ok(!html.includes('</script><script>alert(1)'), 'subtitle script etiketini kapatabiliyor');
  assert.ok(!/__BOARD_(TITLE|CONFIG)__|__RUN_COMMAND__/.test(html), 'yer tutucu kaldı');
});

test('pano üretimi: İngilizce sözlüğün her anahtarı şablonda var', () => {
  const sozluk = JSON.parse(readFileSync(join(pano, 'i18n', 'en.json'), 'utf8'));
  const sablon = readFileSync(join(pano, 'board.html'), 'utf8');
  const eksik = Object.keys(sozluk).filter((k) => !k.startsWith('_') && !sablon.includes(k));
  assert.deepEqual(eksik, [], 'şablon değişmiş, i18n/en.json güncellenmeli');
  const { html } = panoUret('--lang', 'en');
  assert.ok(html.includes('Loading scenarios…'));
});

// ---------- izlenebilirlik (tools/izlenebilirlik.mjs) ----------

const izl = await import('../../tools/izlenebilirlik.mjs');
const KB = join(fixtures, 'kb');

test('izlenebilirlik: slug kararlı ve Türkçe karakterleri korur', () => {
  assert.equal(izl.slug('R5 `başka satıcı` siparişi görmez'), 'r5-başka-satıcı-siparişi-görmez');
  assert.equal(izl.slug('  POST /api/orders/:id/cancel '), 'post-api-orders-:id-cancel');
});

test('izlenebilirlik: envanter başlıkları ve geçişleri madde yapar, çelişki bölümünü atlar', () => {
  const ids = izl.envanter(KB).map((m) => m.id);
  assert.deepEqual(ids, [
    'orders/rules/r4-stok-negatif-olamaz',
    'orders/rules/r5-başka-satıcı-siparişi-görmez',
    'orders/states/created->approved',
    'orders/states/approved->shipped',
    'orders/states/yasak:shipped->cancelled',
    'orders/states/yasak:cancelled->approved',
    'ui/admin/orders/sipariş-listesi',
    'ui/cross-panel-flows/sipariş-ve-stok',
  ]);
});

test('izlenebilirlik: matris — kapsanan, bilinçli kapsam dışı, açık, sahipsiz etiket', () => {
  const m = izl.matris(izl.envanter(KB), KATALOG, {
    'ui/admin/orders/sipariş-listesi': 'Salt okunur liste; API testleri kapsıyor',
    'orders/rules/silinmis-kural': 'eski gerekçe',
  });
  assert.deepEqual(m.ozet, { toplam: 8, kapsanan: 2, kapsamDisi: 1, hedefteTest: 0, acik: 5 });
  const madde = (id) => m.maddeler.find((x) => x.id === id);
  assert.deepEqual(madde('orders/rules/r4-stok-negatif-olamaz').senaryolar, [id('Geçen senaryo')]);
  assert.equal(madde('orders/states/yasak:shipped->cancelled').durum, 'kapsandi');
  assert.equal(madde('ui/admin/orders/sipariş-listesi').gerekce, 'Salt okunur liste; API testleri kapsıyor');
  assert.deepEqual(m.sahipsizEtiketler, [{ etiket: '@kb:orders/rules/eski-kural', senaryolar: [id('Kırılan senaryo')] }]);
  assert.deepEqual(m.kapsamDisiFazla, ['orders/rules/silinmis-kural']);
  assert.deepEqual(m.kapsamlar.orders, { toplam: 6, kapsanan: 2, kapsamDisi: 0, hedefteTest: 0, acik: 4 });
});

test('izlenebilirlik: komut satırı kapsama.json yazar, KB commit\'ini taşır', () => {
  const out = join(gecici, 'kapsama.json');
  const katalogYolu = join(gecici, 'catalog-tum.json');
  execFileSync(process.execPath, [join(pano, '..', 'tools', 'izlenebilirlik.mjs'), '--kb', KB, '--catalog', katalogYolu, '--out', out],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  const k = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(k.kbCommit, 'abc1234');
  assert.equal(k.ozet.toplam, 8);
});
