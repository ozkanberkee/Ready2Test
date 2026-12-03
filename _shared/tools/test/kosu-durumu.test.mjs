// node --test _shared/tools/test/kosu-durumu.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  kosuAc, gecis, kararYaz, onayYaz, onayGecerli, gorevYaz, sonucKaydet, sonucDogrula, say, durumOku, harcamaYaz,
  KosuHatasi, ISCILER, SONUC_DURUMLARI, GERI_BILDIRIM, MODLAR,
} from '../kosu-durumu.mjs';

const burasi = dirname(fileURLToPath(import.meta.url));
const hub = () => mkdtempSync(join(tmpdir(), 'nobetci-kosu-'));
const hataKodu = (fn, kod, desen) => assert.throws(fn, (e) => e instanceof KosuHatasi && e.kod === kod && (!desen || desen.test(e.message)));
const sonucYaz = (dir, yol, s) => writeFileSync(join(dir, yol), JSON.stringify(s));

/** Plan → Onay 1 → Onay 2 adımlarını geçmiş bir koşu. */
function onayliKosu() {
  const dir = kosuAc(hub(), 'PROJ-1', { proje: 'shop-api' });
  gecis(dir, 'hazirlik'); gecis(dir, 'plan');
  const { gorev } = gorevYaz(dir, { isci: 'feature-test', mod: 'plan', girdi: { ticket: 'PROJ-1' } });
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\n- A1\n');
  sonucYaz(dir, gorev.sonuc_yolu, { kosu: 'PROJ-1', gorev: 1, isci: 'feature-test', durum: 'onay-bekliyor', ozet: '1 senaryo', ciktilar: { plan: 'plan-v1.md' } });
  sonucKaydet(dir, gorev.sonuc_yolu);
  gecis(dir, 'onay-bekliyor');
  onayYaz(dir, { konu: 'plan-v1.md', asama: 'onay1', karar: 'onay', veren: 'insan:qa', kanal: 'oturum' });
  onayYaz(dir, { konu: 'plan-v1.md', asama: 'onay2', karar: 'onay', veren: 'insan:qa', kanal: 'oturum' });
  return dir;
}

test('koşu açılır, klasörler ve boş günlükler oluşur; aynı koşu ikinci kez açılmaz', () => {
  const h = hub();
  const dir = kosuAc(h, 'PROJ-1', { butce: { token: 1000 } });
  const d = durumOku(dir);
  assert.equal(d.durum, 'alindi');
  assert.deepEqual(d.butce, { sure_dk: 60, token: 1000, isci_cagrisi: 10 });
  assert.equal(readFileSync(join(dir, 'kararlar.jsonl'), 'utf8'), '');
  hataKodu(() => kosuAc(h, 'PROJ-1'), 1, /zaten var/);
  hataKodu(() => kosuAc(h, '../kacak'), 1, /geçersiz koşu adı/);
});

test('durum makinesi geçersiz geçişi reddeder; her durumdan durdurulabilir; kapandı sondur', () => {
  const dir = kosuAc(hub(), 'K');
  hataKodu(() => gecis(dir, 'uygulama'), 1, /alindi → uygulama/);
  gecis(dir, 'hazirlik');
  gecis(dir, 'durduruldu', { neden: 'bütçe' });
  hataKodu(() => gecis(dir, 'plan'), 1);
  gecis(dir, 'kapandi');
  hataKodu(() => gecis(dir, 'durduruldu'), 1, /kapandı/);
  assert.equal(durumOku(dir).gecmis.length, 3);
  // Yeniden açılış: yalnızca hazırlığa ve gerekçeyle.
  hataKodu(() => gecis(dir, 'hazirlik'), 1, /--neden/);
  gecis(dir, 'hazirlik', { neden: 'yeniden açılış: 57ca3bf→a1b2c3d' });
  assert.equal(durumOku(dir).durum, 'hazirlik');
});

test('karar kural kimliği, gerekçe ve veren ister', () => {
  const dir = kosuAc(hub(), 'K');
  const k = kararYaz(dir, { kural: 'K12', karar: 'kirmizi-yonlendir', secim: 'insan', gerekce: 'assertion', veren: 'arac', kanit: ['reports/results.json#A4'] });
  assert.equal(k.durum, 'alindi');
  assert.equal(kararYaz(dir, { kural: 'K18', karar: 'plan-guncel', secim: 'devam', gerekce: 'dal değişmedi', veren: 'arac' }).kural, 'K18');
  hataKodu(() => kararYaz(dir, { kural: 'K19', karar: 'x', secim: 'y', gerekce: 'z', veren: 'arac' }), 1, /K1–K18/);
  hataKodu(() => kararYaz(dir, { kural: 'K1', karar: 'x', secim: 'y', gerekce: '', veren: 'arac' }), 1, /gerekce/);
  hataKodu(() => kararYaz(dir, { kural: 'K1', karar: 'x', secim: 'y', gerekce: 'z', veren: 'ajan' }), 1, /veren/);
  assert.equal(readFileSync(join(dir, 'kararlar.jsonl'), 'utf8').trim().split('\n').length, 2);
});

test('onayı yalnızca insan verir; Onay 2, Onay 1 olmadan kaydedilmez', () => {
  const dir = kosuAc(hub(), 'K');
  writeFileSync(join(dir, 'plan-v1.md'), 'plan');
  hataKodu(() => onayYaz(dir, { konu: 'plan-v1.md', asama: 'onay1', karar: 'onay', veren: 'orkestrator', kanal: 'oturum' }), 1, /insan/);
  hataKodu(() => onayYaz(dir, { konu: 'plan-v1.md', asama: 'onay2', karar: 'onay', veren: 'insan:qa', kanal: 'oturum' }), 1, /Onay 1/);
  hataKodu(() => onayYaz(dir, { konu: '../x.md', asama: 'onay1', karar: 'onay', veren: 'insan:qa', kanal: 'oturum' }), 1, /göreli/);
  const o = onayYaz(dir, { konu: 'plan-v1.md', asama: 'onay1', karar: 'onay', veren: 'insan:qa', kanal: 'jira' });
  assert.match(o.ozet, /^[0-9a-f]{64}$/);
});

test('onay dosyanın özetine bağlıdır: plan sonradan değişirse ya da son karar red ise geçersizdir', () => {
  const dir = onayliKosu();
  assert.equal(onayGecerli(dir, 'plan-v1.md', 'onay2').gecerli, true);
  appendFileSync(join(dir, 'plan-v1.md'), '- A2 (onaysız ekleme)\n');
  assert.match(onayGecerli(dir, 'plan-v1.md', 'onay2').neden, /değişti/);
  const dir2 = onayliKosu();
  onayYaz(dir2, { konu: 'plan-v1.md', asama: 'onay2', karar: 'red', veren: 'insan:lead', kanal: 'oturum' });
  assert.match(onayGecerli(dir2, 'plan-v1.md', 'onay2').neden, /red/);
});

test('uygula görevi geçerli onay olmadan yazılmaz; onaylıysa plan özeti göreve geçer', () => {
  const dir = kosuAc(hub(), 'K');
  hataKodu(() => gorevYaz(dir, { isci: 'feature-test', mod: 'uygula' }), 1, /onaylı plan/);
  hataKodu(() => gorevYaz(dir, { isci: 'project-onboarding', mod: 'uygula' }), 1, /onaylı plan/);
  writeFileSync(join(dir, 'kb-plan-v1.md'), '- domains/orders/rules.md (güncellenecek)\n');
  onayYaz(dir, { konu: 'kb-plan-v1.md', asama: 'onay1', karar: 'onay', veren: 'insan:qa', kanal: 'oturum' });
  hataKodu(() => gorevYaz(dir, { isci: 'project-onboarding', mod: 'uygula', onayliPlan: 'kb-plan-v1.md' }), 1, /kb-yenile kaydı yok/);
  hataKodu(() => gorevYaz(dir, { isci: 'hub-audit', mod: 'plan' }), 1, /yalnızca uygula/);
  const onayli = onayliKosu();
  gecis(onayli, 'uygulama');
  const { gorev } = gorevYaz(onayli, { isci: 'feature-test', mod: 'uygula', onayliPlan: 'plan-v1.md', limitler: { sure_dk: 25 } });
  assert.equal(gorev.gorev, 2);
  assert.equal(gorev.sonuc_yolu, 'sonuclar/02-feature-test.json');
  assert.deepEqual(gorev.limitler, { duzeltme_turu: 3, sure_dk: 25 });
  assert.match(gorev.onay_ozeti, /^[0-9a-f]{64}$/);
  hataKodu(() => gorevYaz(onayli, { isci: 'hub-audit', mod: 'uygula' }), 1, /açık görev/);
});

test('sonuç sözleşmeye uymazsa kaydedilmez; uyarsa harcanan bütçeye eklenir', () => {
  const dir = onayliKosu();
  gecis(dir, 'uygulama');
  const { gorev } = gorevYaz(dir, { isci: 'feature-test', mod: 'uygula', onayliPlan: 'plan-v1.md' });
  sonucYaz(dir, gorev.sonuc_yolu, { kosu: 'PROJ-1', gorev: 2, isci: 'feature-test', durum: 'insan-gerek', ozet: 'x', geri_bildirim: [{ tur: 'assertion', senaryo: 'A4' }] });
  hataKodu(() => sonucKaydet(dir, gorev.sonuc_yolu), 1, /beklenen eksik/);
  sonucYaz(dir, gorev.sonuc_yolu, {
    kosu: 'PROJ-1', gorev: 2, isci: 'feature-test', durum: 'insan-gerek', ozet: '1 kırmızı',
    ciktilar: { yazilan_senaryolar: ['A4'] },
    geri_bildirim: [{ tur: 'assertion', senaryo: 'A4', beklenen: '409', gelen: '200', kaynak: 'rules.md#iptal' }],
    harcanan: { sure_dk: 18, token: 142000 },
  });
  assert.equal(sonucKaydet(dir, gorev.sonuc_yolu).durum, 'insan-gerek');
  const d = durumOku(dir);
  assert.deepEqual(d.harcanan, { sure_dk: 18, token: 142000, isci_cagrisi: 2 });
  assert.equal(d.gorevler[1].sonuc, 'insan-gerek');
  hataKodu(() => sonucKaydet(dir, gorev.sonuc_yolu), 1, /zaten/);
});

test('sonucDogrula: görevle uyuşmazlık, eksik plan, boş insan-gerek ve bilinmeyen tür yakalanır', () => {
  const gorev = { kosu: 'K', gorev: 1, isci: 'feature-test', mod: 'uygula' };
  const h = sonucDogrula({ kosu: 'X', gorev: 1, isci: 'test-heal', durum: 'onay-bekliyor', ozet: 'x', geri_bildirim: [{ tur: 'neden' }] }, gorev);
  assert.ok(h.some((x) => /kosu X/.test(x)));
  assert.ok(h.some((x) => /isci test-heal/.test(x)));
  assert.ok(h.some((x) => /yalnızca plan modundan/.test(x)));
  assert.ok(h.some((x) => /ciktilar.plan/.test(x)));
  assert.ok(h.some((x) => /tur bilinmiyor/.test(x)));
  assert.ok(sonucDogrula({ kosu: 'K', gorev: 1, isci: 'feature-test', durum: 'insan-gerek', ozet: 'x' }, gorev).some((x) => /boş olamaz/.test(x)));
  assert.deepEqual(sonucDogrula({ kosu: 'K', gorev: 1, isci: 'feature-test', durum: 'tamam', ozet: 'x' }, gorev), []);
});

test('bütçe dolunca yeni görev verilmez (çıkış kodu 3)', () => {
  const dir = kosuAc(hub(), 'K', { butce: { isci_cagrisi: 1 } });
  const { gorev } = gorevYaz(dir, { isci: 'hub-audit', mod: 'uygula' });
  sonucYaz(dir, gorev.sonuc_yolu, { kosu: 'K', gorev: 1, isci: 'hub-audit', durum: 'tamam', ozet: '3 bulgu' });
  sonucKaydet(dir, gorev.sonuc_yolu);
  hataKodu(() => gorevYaz(dir, { isci: 'hub-audit', mod: 'uygula' }), 3, /isci_cagrisi 1\/1/);
});

test('sayaç varsayılan limiti politika tablosundan alır; aşılınca kod 3', () => {
  const dir = kosuAc(hub(), 'K');
  assert.equal(say(dir, 'yeniden_plan').deger, 1);
  assert.equal(say(dir, 'yeniden_plan').deger, 2);
  hataKodu(() => say(dir, 'yeniden_plan'), 3, /2\/2/);
  assert.equal(say(dir, 'duzeltme_turu:A4', 1).deger, 1);
  hataKodu(() => say(dir, 'duzeltme_turu:A4', 1), 3);
  assert.equal(say(dir, 'serbest').limit, null);
});

test('şemalardaki listeler araçtakilerle aynı', () => {
  const sema = (ad) => JSON.parse(readFileSync(join(burasi, '..', '..', 'schemas', ad), 'utf8'));
  const g = sema('gorev.schema.json'); const s = sema('sonuc.schema.json');
  assert.deepEqual(g.properties.isci.enum, ISCILER);
  assert.deepEqual(g.properties.mod.enum, MODLAR);
  assert.deepEqual(s.properties.isci.enum, ISCILER);
  assert.deepEqual(s.properties.durum.enum, SONUC_DURUMLARI);
  assert.deepEqual(s.properties.geri_bildirim.items.properties.tur.enum, Object.keys(GERI_BILDIRIM));
});

test('CLI: aç, geçersiz geçiş 1, kullanım 2, bütçe 3 ile çıkar', () => {
  const arac = join(burasi, '..', 'kosu-durumu.mjs');
  const kos = (...a) => spawnSync(process.execPath, [arac, ...a], { encoding: 'utf8' });
  const h = hub();
  const ac = kos('ac', h, 'CLI-1', '--butce', '{"isci_cagrisi":0}');
  assert.equal(ac.status, 0, ac.stderr);
  const dir = ac.stdout.trim();
  assert.equal(kos('gecis', dir, 'rapor').status, 1);
  assert.equal(kos('gecis', dir).status, 2);
  assert.equal(kos('gorev', dir, '--isci', 'hub-audit', '--mod', 'uygula').status, 3);
  assert.match(kos('goster', dir).stdout, /CLI-1 · durum: alindi/);
});

test('harcama: orkestratör ölçümü bir kez sayılır, işçi bildirdiyse reddedilir', () => {
  const dir = kosuAc(hub(), 'PROJ-9', { proje: 'shop-api' });
  gecis(dir, 'hazirlik'); gecis(dir, 'plan');
  const { gorev } = gorevYaz(dir, { isci: 'feature-test', mod: 'plan' });
  hataKodu(() => harcamaYaz(dir, 1, { token: 10 }), 1, /açık/);
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\n');
  sonucYaz(dir, gorev.sonuc_yolu, { kosu: 'PROJ-9', gorev: 1, isci: 'feature-test', durum: 'onay-bekliyor', ozet: 'x', ciktilar: { plan: 'plan-v1.md' } });
  sonucKaydet(dir, gorev.sonuc_yolu);
  const h = harcamaYaz(dir, 1, { token: 98000, sureDk: 5 });
  assert.deepEqual(h.toplam, { sure_dk: 5, token: 98000, isci_cagrisi: 1 });
  hataKodu(() => harcamaYaz(dir, 1, { token: 1 }), 1, /zaten kayıtlı \(orkestrator\)/);
  hataKodu(() => harcamaYaz(dir, 2, { token: 1 }), 1, /görev yok/);

  gecis(dir, 'onay-bekliyor'); gecis(dir, 'plan');
  const g2 = gorevYaz(dir, { isci: 'feature-test', mod: 'plan' }).gorev;
  writeFileSync(join(dir, 'plan-v2.md'), '# Plan\n');
  sonucYaz(dir, g2.sonuc_yolu, { kosu: 'PROJ-9', gorev: 2, isci: 'feature-test', durum: 'onay-bekliyor', ozet: 'x', ciktilar: { plan: 'plan-v2.md' }, harcanan: { token: 500 } });
  sonucKaydet(dir, g2.sonuc_yolu);
  hataKodu(() => harcamaYaz(dir, 2, { token: 1 }), 1, /zaten kayıtlı \(isci\)/);
  assert.equal(durumOku(dir).harcanan.token, 98500);
  hataKodu(() => harcamaYaz(dir, 1, {}), 2);
  hataKodu(() => harcamaYaz(dir, 1, { usd: -1 }), 2);
  // Dolar sonradan eklenebilir, bir kez; token/süre ikinci kez yazılamaz.
  assert.equal(harcamaYaz(dir, 1, { usd: 0.49 }).toplam.usd, 0.49);
  hataKodu(() => harcamaYaz(dir, 1, { usd: 0.1 }), 1, /zaten kayıtlı/);
  assert.equal(harcamaYaz(dir, 2, { usd: 0.25 }).toplam.usd, 0.74);
});

test('onay özeti satır sonundan bağımsız (CRLF checkout onayı bozmaz)', () => {
  const dir = kosuAc(hub(), 'PROJ-8', { proje: 'shop-api' });
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\n- A1\n');
  onayYaz(dir, { konu: 'plan-v1.md', asama: 'onay1', karar: 'onay', veren: 'insan:test', kanal: 'oturum' });
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\r\n- A1\r\n');
  assert.equal(onayGecerli(dir, 'plan-v1.md', 'onay1').gecerli, true);
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\r\n- A2\r\n');
  assert.equal(onayGecerli(dir, 'plan-v1.md', 'onay1').gecerli, false);

  // Eski kayıt: CRLF dosyanın ham bayt özeti; CI'da dosya LF çıkar.
  const crlf = '# Plan\r\n- B1\r\n';
  const eski = createHash('sha256').update(crlf).digest('hex');
  appendFileSync(join(dir, 'onaylar.jsonl'), JSON.stringify({ konu: 'plan-v2.md', asama: 'onay2', karar: 'onay', veren: 'insan:test', kanal: 'oturum', ozet: eski }) + '\n');
  writeFileSync(join(dir, 'plan-v2.md'), crlf.replace(/\r\n/g, '\n'));
  assert.equal(onayGecerli(dir, 'plan-v2.md', 'onay2').gecerli, true);
});
