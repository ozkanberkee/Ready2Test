// node --test _shared/tools/test/kirik-siniflandir.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siniflandir, locatorBul, kiriklar, grupla } from '../kirik-siniflandir.mjs';

// Playwright 1.5x mesaj biçimleri (ANSI renkleri dahil, gerçek çıktıdan kısaltılmış).
const M = {
  eylemYok: "Error: locator.click: Timeout 10000ms exceeded.\nCall log:\n\x1b[2m  - waiting for getByTestId('order-submit')\x1b[22m\n",
  strict: "Error: locator.click: Error: strict mode violation: getByRole('button', { name: 'Kaydet' }) resolved to 2 elements:\n    1) <button>Kaydet</button>\n",
  gorunurYok: "Error: expect(locator).toBeVisible() failed\n\nLocator: getByTestId('toast')\nExpected: visible\nTimeout: 5000ms\nError: element(s) not found\n\nCall log:\n  - Expect \"toBeVisible\" with timeout 5000ms\n  - waiting for getByTestId('toast')\n",
  metinFarkli: "Error: expect(locator).toHaveText(expected) failed\n\nLocator:  getByRole('alert')\nExpected: \"Sipariş oluşturuldu\"\nReceived: \"Hata\"\nCall log:\n  - waiting for getByRole('alert')\n    9 × locator resolved to <div role=\"alert\">Hata</div>\n",
  pasif: "Error: locator.click: Timeout 5000ms exceeded.\nCall log:\n  - waiting for getByRole('button', { name: 'Onayla' })\n    - locator resolved to <button disabled>Onayla</button>\n  - attempting click action\n    - element is not enabled\n",
  degerFarkli: 'Error: expect(received).toBe(expected) // Object.is equality\n\nExpected: 5\nReceived: 3',
  httpKurulum: 'Error: HTTP status (201 bekleniyordu) — gövde: {"error":{"code":"VALIDATION_FAILED"}}\n\nexpect(received).toBe(expected) // Object.is equality\n\nExpected: 201\nReceived: 422',
  baglanti: 'Error: apiRequestContext.post: connect ECONNREFUSED 127.0.0.1:3300',
  kod: "TypeError: this.page.siparisFormu is not a function",
};

test('eylem öğeyi bulamazsa locator-yok, locator çıkarılır', () => {
  assert.equal(siniflandir(M.eylemYok, 'When'), 'locator-yok');
  assert.equal(locatorBul(M.eylemYok), "getByTestId('order-submit')");
});

test('strict mode locator-belirsiz', () => {
  assert.equal(siniflandir(M.strict, 'When'), 'locator-belirsiz');
  assert.equal(locatorBul(M.strict), "getByRole('button', { name: 'Kaydet' })");
});

test('olumlu assertion öğeyi bulamazsa şüpheli: bug da olabilir, değişen locator da', () => {
  assert.equal(siniflandir(M.gorunurYok, 'Then'), 'locator-supheli');
});

test('öğe bulunup değeri farklıysa assertion (§10 B) — asla iyileştirilmez', () => {
  assert.equal(siniflandir(M.metinFarkli, 'Then'), 'assertion');
  assert.equal(siniflandir(M.degerFarkli, 'Then'), 'assertion');
});

test('öğe bulundu ama pasifse etkileşim (davranış değişmiş olabilir)', () => {
  assert.equal(siniflandir(M.pasif, 'When'), 'etkilesim');
});

test('Given adımında HTTP kırılması kurulum, Then adımında assertion', () => {
  assert.equal(siniflandir(M.httpKurulum, 'Given'), 'kurulum');
  assert.equal(siniflandir(M.httpKurulum, 'Then'), 'assertion');
});

test('bağlantı reddi ortam, çalışma hatası kod', () => {
  assert.equal(siniflandir(M.baglanti, 'Given'), 'ortam');
  assert.equal(siniflandir(M.kod, 'When'), 'kod');
});

const sonuc = (testler, errors = []) => ({
  errors,
  suites: [{ title: 'features/siparis.feature.spec.js', suites: [{ title: 'Sipariş', specs: testler }] }],
});
const spec = (title, status, steps, extra = {}) => ({
  title, file: 'features/siparis.feature.spec.js', line: 10,
  tests: [{ projectName: 'ui', status: extra.testStatus ?? (status === 'passed' ? 'expected' : 'unexpected'), results: [{ status, steps, attachments: extra.attachments ?? [] }] }],
});

test('kiriklar: "And" önceki anahtar sözcüğü alır; flaky ve yükleme hataları ayrı', () => {
  const liste = kiriklar(sonuc([
    spec('Sipariş verilir', 'failed', [
      { title: 'Given bir ürün var', duration: 3 },
      { title: 'When sipariş formunu doldurur', duration: 5 },
      { title: 'And siparişi gönderir', duration: 10000, error: { message: M.eylemYok } },
    ], { attachments: [{ name: 'error-context', path: 'test-results/x/error-context.md' }] }),
    spec('Sipariş listelenir', 'passed', [{ title: 'Given x', duration: 1 }], { testStatus: 'flaky' }),
    spec('Yeşil', 'passed', [{ title: 'Given x', duration: 1 }]),
  ], [{ message: 'SyntaxError: Unexpected token', location: { file: 'steps/a.steps.ts' } }]));
  assert.equal(liste.length, 3);
  const [kirik, flaky, yukleme] = liste;
  assert.deepEqual(kirik.adim, { anahtar: 'When', baslik: 'And siparişi gönderir' });
  assert.equal(kirik.sinif, 'locator-yok');
  assert.equal(kirik.uygunluk, 'aday');
  assert.equal(kirik.errorContext, 'test-results/x/error-context.md');
  assert.equal(flaky.sinif, 'flaky');
  assert.equal(yukleme.sinif, 'kod');
});

test('grupla: aynı kırık locator tek grupta, adaylar önce', () => {
  const adim = (m, k = 'When') => [{ title: `${k} adım`, duration: 1, error: { message: m } }];
  const liste = kiriklar(sonuc([
    spec('a', 'failed', adim(M.degerFarkli, 'Then')),
    spec('b', 'failed', adim(M.eylemYok)),
    spec('c', 'failed', adim(M.eylemYok)),
  ]));
  const g = grupla(liste);
  assert.equal(g[0].sinif, 'locator-yok');
  assert.equal(g[0].testler.length, 2);
  assert.equal(g[1].uygunluk, 'hayir');
});

test('Türkçe anahtar sözcükler tanınır; Given kurulumundaki her beklenti kırığı kurulum sayılır', async () => {
  const { anahtarBul } = await import('../kirik-siniflandir.mjs');
  assert.equal(anahtarBul('Diyelim ki bir sipariş vardır'), 'Given');
  assert.equal(anahtarBul('Eğer ki sipariş iptal edilir'), 'When');
  assert.equal(anahtarBul('O zaman sipariş "İptal" olur'), 'Then');
  assert.equal(anahtarBul('Ve stok geri döner'), 'And');
  assert.equal(siniflandir('Error: fatura oluşturma\n\nexpect(received).toBeTruthy()', 'Given'), 'kurulum');
  assert.equal(siniflandir(M.degerFarkli, 'Then'), 'assertion');
});

test('bilinen hata: @bug etiketi önce, yoksa suite kapsamlı kaydın belirtisi', async () => {
  const { bilinenEsle, bilinenleriOku } = await import('../kirik-siniflandir.mjs');
  const bilinen = bilinenleriOku([
    { anahtar: 'X-2', kapsam: 'suite', belirti: 'sipariş oluşturma: .*500' },
    { anahtar: 'X-4', kapsam: 'senaryo' },
  ]);
  assert.equal(bilinenEsle({ mesaj: 'herhangi' }, ['domain:a', 'bug:X-4'], bilinen), 'X-4');
  assert.equal(bilinenEsle({ mesaj: 'Error: sipariş oluşturma: {"error":"500"}' }, ['domain:a'], bilinen), 'X-2');
  assert.equal(bilinenEsle({ mesaj: 'Error: başka' }, [], bilinen), null);
});
