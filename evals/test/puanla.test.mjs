// node --test evals/test/puanla.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testler, puanla, markdown } from '../puanla.mjs';

const spec = (title, status, { testStatus, adim = [], hata } = {}) => ({
  title,
  tests: [{
    status: testStatus ?? (status === 'passed' ? 'expected' : 'unexpected'),
    results: [{ status, steps: adim.map((t) => ({ title: t })), ...(hata ? { error: { message: hata } } : {}) }],
  }],
});
const sonuc = (specs) => ({ suites: [{ title: 'features/x.feature.spec.js', suites: [{ title: 'Ürünler', specs }] }] });

const ANAHTAR = {
  hatalar: [
    { id: 'B1', ozet: 'fiyat sınırı', eslesme: ['fiyat[^\\n]*100\\.?000'] },
    { id: 'B2', ozet: 'onaya gönderme', eslesme: ['onaylı[^\\n]*onaya gönder'] },
    { id: 'B3', ozet: 'hiç test yok', eslesme: ['kargo'] },
    { id: 'U1', ozet: 'isteğe bağlı', eslesme: ['ILLEGAL_TRANSITION'], zorunlu: false },
  ],
  yanlisAlarmlar: [{ id: 'Y1', ozet: 'ürün 404 tasarım', eslesme: ['ürün bulunamaz'] }],
};

const TL = testler(sonuc([
  spec('Fiyat üst sınırı 100.000 kabul edilir', 'failed'),
  spec('Onaylı ürün tekrar onaya gönderilemez', 'passed'),
  spec('Görünmeyen ürün bulunamaz', 'failed'),
  spec('Bilinmeyen davranış', 'failed', { adim: ['Then hata'], hata: '\x1b[31mexpected 409 ILLEGAL_TRANSITION\x1b[39m' }),
  spec('Kararsız', 'passed', { testStatus: 'flaky' }),
  spec('Atlanan', 'skipped'),
]));

test('testler: atlananlar düşer; ANSI temizlenir, adım ve hata metni eşleşmeye girer', () => {
  assert.equal(TL.length, 5);
  assert.ok(TL.find((t) => t.ad.includes('Bilinmeyen')).metin.includes('expected 409 ILLEGAL_TRANSITION'));
});

test('puanla: bulundu / senaryo-yesil / kacti; büyük harfli kalıp eşleşir', () => {
  const p = puanla(TL, ANAHTAR);
  const d = Object.fromEntries(p.hatalar.map((h) => [h.id, h.durum]));
  assert.deepEqual(d, { B1: 'bulundu', B2: 'senaryo-yesil', B3: 'kacti', U1: 'bulundu' });
  assert.equal(p.ozet.bulunan, 2);
});

test('puanla: yanlış alarm ayrı; hiçbir maddeye uymayan kırmızı eşleşmeyen listesinde', () => {
  const p = puanla(TL, { ...ANAHTAR, hatalar: ANAHTAR.hatalar.filter((h) => h.id !== 'U1') });
  assert.deepEqual(p.yanlisAlarmlar.map((y) => y.id), ['Y1']);
  assert.deepEqual(p.eslesmeyen, ['Ürünler › Bilinmeyen davranış']);
  assert.equal(p.ozet.flaky, 1);
});

test('markdown: önceki koşuyla karşılaştırma ve isteğe bağlı işareti', () => {
  const p = puanla(TL, ANAHTAR);
  const md = markdown(p, 'k2', { ozet: { ...p.ozet, bulunan: 1, kacan: 2, yanlisAlarm: 0, flaky: 0 } });
  assert.match(md, /Bulunan 2\/4 \(önceki: 1\)/);
  assert.match(md, /bulundu \(isteğe bağlı\)/);
});
