#!/usr/bin/env node
/**
 * Kırmızı testleri test-standards §10'a göre sınıflandırır (test-heal'in 1. adımı). Bağımlılığı yoktur.
 *
 *   node kirik-siniflandir.mjs <results.json> [--json cikti.json] [--bilinen <hub>/<test_dir>/bilinen-hatalar.json]
 *
 * Girdi: Playwright JSON reporter çıktısı (hub'da reports/results.json).
 * Her kırmızı test için: kırılan adım (Given/When/Then, "And" önceki anahtar sözcüğü alır), sınıf, mesajdaki
 * locator, error-context.md (sayfanın aria snapshot'ı) yolu ve iyileştirme uygunluğu.
 *
 * Sınıflar ve uygunluk:
 *   kod              derleme/çalışma hatası, eksik modül, tanımsız fonksiyon    → aday
 *   locator-yok      eylem (click/fill/...) öğeyi hiç bulamadı                   → aday
 *   locator-belirsiz strict mode: locator birden çok öğeye çözüldü              → aday
 *   locator-supheli  olumlu assertion öğeyi bulamadı; öğe değişmiş de olabilir,
 *                    davranış bozulmuş da (mesaj hiç gösterilmiyor)              → kanit
 *   etkilesim        öğe bulundu ama görünmez/pasif/kaplanmış                    → kanit
 *   kurulum          Given adımında HTTP/veri kurulumu kırıldı                   → kanit
 *   assertion        değer/durum beklentisi tutmadı (§10 B)                      → hayir
 *   ortam            bağlantı reddi, DNS, ön kontrol                             → dur
 *   flaky            tekrar denemede geçti (§11)                                 → hayir
 *   bilinmiyor       yukarıdakilere uymadı                                       → kanit
 *
 * Bilinen hatalar (test-standards §10.1): senaryonun `@bug:<KEY>` etiketi ya da bilinen-hatalar.json'daki
 * `kapsam: "suite"` kaydının `belirti` düzenli ifadesi kırığı açıklıyorsa kırık `bilinenHata` alır. Özet satırı
 * "eşleşmeyen" kırmızıları sayar; iki ardışık koşuda eşleşmeyen kırmızı yoksa bitti tanımı karşılanır (§7 kural 6).
 * Gherkin anahtar sözcükleri İngilizce ve Türkçe tanınır (gherkin-anahtar.mjs).
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { adimAnahtari } from './gherkin-anahtar.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ANSI = /\x1b\[[0-9;]*m/g;
const temiz = (s) => (s ?? '').replace(ANSI, '');

export const UYGUNLUK = {
  kod: 'aday', 'locator-yok': 'aday', 'locator-belirsiz': 'aday',
  'locator-supheli': 'kanit', etkilesim: 'kanit', kurulum: 'kanit', bilinmiyor: 'kanit',
  assertion: 'hayir', flaky: 'hayir', ortam: 'dur',
};

/** Hata mesajından locator ifadesini çıkarır. */
export function locatorBul(mesaj) {
  const m = temiz(mesaj);
  const satir = m.match(/^Locator:\s+(.+)$/m) ?? m.match(/waiting for (.+)$/m) ?? m.match(/strict mode violation: (.+?) resolved to/);
  return satir ? satir[1].trim() : null;
}

/** Tek hata mesajı + kırılan adımın anahtar sözcüğü → sınıf. */
export function siniflandir(mesaj, anahtar) {
  const m = temiz(mesaj);
  if (/ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|net::ERR_|getaddrinfo|socket hang up|preflight|ön kontrol/i.test(m)) return 'ortam';
  if (/strict mode violation/.test(m)) return 'locator-belirsiz';
  if (/SyntaxError|ReferenceError|is not a function|is not defined|Cannot find module|Cannot read propert|is not a constructor/.test(m)) return 'kod';
  const bulunamadi = /element\(s\) not found|<element\(s\) not found>/.test(m);
  const cozuldu = /resolved to \d+ element|locator resolved to/.test(m);
  const beklenti = /expect(\.soft)?\(|toHave|toBe|toEqual|toContain|toMatch/.test(m);
  if (beklenti) {
    if (bulunamadi && !cozuldu) return 'locator-supheli';
    // Given adımı senaryonun kurulumudur: oradaki beklenti, senaryonun doğruladığı davranış değil, kurulumun
    // başarı kontrolüdür (ör. "sipariş oluşturma 201 dönmeli"). Kurulum kırığı ayrı sınıflanır (§10.1).
    return anahtar === 'Given' ? 'kurulum' : 'assertion';
  }
  if (/^(locator|page|frame)\.\w+: Timeout \d+ms exceeded/m.test(m) || /waiting for (get|locator)/.test(m)) {
    if (/not visible|not enabled|not editable|intercepts pointer events|not stable|detached/.test(m)) return 'etkilesim';
    return cozuldu ? 'etkilesim' : 'locator-yok';
  }
  if (anahtar === 'Given') return 'kurulum';
  return 'bilinmiyor';
}

// Gherkin anahtar sözcüğü → İngilizce karşılığı (scenario_language: tr hub'ları Türkçe anahtar sözcük kullanır).
export const anahtarBul = adimAnahtari;

function adimlar(steps) {
  // playwright-bdd adımları test.step başlıkları; "And/But" önceki ana anahtar sözcüğü alır.
  let son = null;
  const cikti = [];
  const gez = (liste) => {
    for (const s of liste ?? []) {
      const k = anahtarBul(s.title);
      if (k) {
        son = k === 'And' || k === 'But' ? son : k;
        cikti.push({ baslik: s.title, anahtar: son, hata: s.error });
      } else if (s.steps) gez(s.steps);
      else if (s.error) cikti.push({ baslik: s.title, anahtar: 'kanca', hata: s.error });
    }
  };
  gez(steps);
  return cikti;
}

/** bilinen-hatalar.json → { suite: [{anahtar, belirti: RegExp}] }. Biçim: [{anahtar, baslik, kapsam, belirti?, kanit, kod}] */
export function bilinenleriOku(kayitlar) {
  return {
    suite: (kayitlar ?? []).filter((k) => k.kapsam === 'suite' && k.belirti).map((k) => ({ anahtar: k.anahtar, belirti: new RegExp(k.belirti, 'i') })),
  };
}

/** Kırığı açıklayan bilinen hata: önce senaryonun @bug etiketi, sonra suite kapsamlı kayıtların belirtisi. */
export function bilinenEsle(kirik, etiketler, bilinen) {
  const bug = (etiketler ?? []).map((t) => t.replace(/^@/, '')).find((t) => t.startsWith('bug:'));
  if (bug) return bug.slice(4);
  return bilinen?.suite.find((b) => b.belirti.test(kirik.mesaj))?.anahtar ?? null;
}

/** results.json nesnesi → kırık listesi. */
export function kiriklar(sonuc, bilinen = null) {
  const liste = [];
  const gez = (suite, yol) => {
    for (const alt of suite.suites ?? []) gez(alt, alt.title ? [...yol, alt.title] : yol);
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const sonDeneme = test.results?.at(-1);
        if (!sonDeneme) continue;
        const ad = [...yol, spec.title].filter(Boolean);
        const temel = { ad: ad.slice(1).join(' › '), dosya: spec.file, satir: spec.line, proje: test.projectName };
        if (test.status === 'flaky') {
          liste.push({ ...temel, sinif: 'flaky', uygunluk: UYGUNLUK.flaky, adim: null, locator: null, mesaj: 'tekrar denemede geçti' });
          continue;
        }
        if (!['failed', 'timedOut', 'interrupted'].includes(sonDeneme.status)) continue;
        const ad_ = adimlar(sonDeneme.steps);
        const kirilan = ad_.find((a) => a.hata) ?? null;
        const mesaj = temiz(kirilan?.hata?.message ?? sonDeneme.error?.message ?? sonDeneme.errors?.[0]?.message ?? '');
        const anahtar = kirilan?.anahtar ?? null;
        const sinif = sonDeneme.status === 'timedOut' && !mesaj ? 'bilinmiyor' : siniflandir(mesaj, anahtar);
        const baglam = (sonDeneme.attachments ?? []).find((a) => a.name === 'error-context')?.path ?? null;
        const kayit = {
          ...temel,
          sinif,
          uygunluk: UYGUNLUK[sinif],
          adim: kirilan ? { anahtar, baslik: kirilan.baslik } : null,
          // expect.soft: aynı senaryoda birden çok adım kırılabilir; ilk kırılan sınıflanır, diğerleri sayılır
          ekKirikAdim: Math.max(0, ad_.filter((a) => a.hata).length - 1),
          locator: locatorBul(mesaj),
          kod: sonDeneme.error?.location ? `${sonDeneme.error.location.file}:${sonDeneme.error.location.line}` : null,
          errorContext: baglam,
          mesaj: mesaj.split('\n').slice(0, 6).join('\n'),
        };
        kayit.bilinenHata = bilinenEsle({ mesaj }, spec.tags, bilinen);
        liste.push(kayit);
      }
    }
  };
  gez(sonuc, []);
  // Test yüklenemediyse (söz dizimi, import) Playwright hatayı en üst düzeyde verir.
  for (const e of sonuc.errors ?? []) {
    const mesaj = temiz(e.message);
    liste.push({ ad: '(yükleme)', dosya: e.location?.file ?? null, sinif: 'kod', uygunluk: 'aday', adim: null, locator: null, mesaj: mesaj.split('\n').slice(0, 6).join('\n') });
  }
  return liste;
}

/** Aynı locator'dan kırılanları toplar: tek bir UI değişikliği çoğu zaman onlarca testi birden kırar. */
export function grupla(liste) {
  const gruplar = new Map();
  for (const k of liste) {
    const anahtar = `${k.sinif}|${k.locator ?? k.mesaj.split('\n')[0]}`;
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, { sinif: k.sinif, uygunluk: k.uygunluk, locator: k.locator, ilkMesaj: k.mesaj.split('\n')[0], testler: [] });
    gruplar.get(anahtar).testler.push(k);
  }
  const sira = { aday: 0, kanit: 1, dur: 2, hayir: 3 };
  return [...gruplar.values()].sort((a, b) => sira[a.uygunluk] - sira[b.uygunluk] || b.testler.length - a.testler.length);
}

function main() {
  const [yol, ...arg] = process.argv.slice(2);
  if (!yol) {
    console.error('Kullanım: node kirik-siniflandir.mjs <results.json> [--json cikti.json]');
    process.exit(2);
  }
  const b = arg.indexOf('--bilinen');
  const bilinen = b >= 0 ? bilinenleriOku(JSON.parse(readFileSync(arg[b + 1], 'utf8'))) : null;
  const liste = kiriklar(JSON.parse(readFileSync(yol, 'utf8')), bilinen);
  const gruplar = grupla(liste);
  const i = arg.indexOf('--json');
  if (i >= 0) writeFileSync(arg[i + 1], JSON.stringify({ kiriklar: liste, gruplar }, null, 2));
  const say = (u) => liste.filter((k) => k.uygunluk === u).length;
  console.log(`${liste.length} kırık · iyileştirme adayı ${say('aday')} · kanıt gerekli ${say('kanit')} · insana (assertion/flaky) ${say('hayir')} · ortam ${say('dur')}`);
  const eslesmeyen = liste.filter((k) => !k.bilinenHata && k.sinif !== 'flaky');
  console.log(`bilinen hataya bağlı ${liste.length - eslesmeyen.length - liste.filter((k) => k.sinif === 'flaky').length} · eşleşmeyen kırmızı ${eslesmeyen.length}`);
  for (const g of gruplar) {
    const adim = g.testler[0].adim ? `${g.testler[0].adim.anahtar}` : '-';
    console.log(`\n[${g.uygunluk}] ${g.sinif} · ${g.testler.length} test · adım ${adim}`);
    console.log(`  ${g.locator ? `locator: ${g.locator}` : g.ilkMesaj.slice(0, 140)}`);
    for (const t of g.testler.slice(0, 5)) console.log(`  - ${t.ad}${t.bilinenHata ? `  [${t.bilinenHata}]` : ''}`);
    if (g.testler.length > 5) console.log(`  … +${g.testler.length - 5}`);
  }
  if (say('dur')) process.exitCode = 3;
}


/** Doğrudan çalıştırıldı mı? Junction/symlink ile kurulumda (~/.claude/skills/_shared) argv[1] bağlantı yolunu,
 *  import.meta.url gerçek yolu verir; ikisi de gerçek yola çevrilip karşılaştırılır. */
function dogrudanCalisti() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}

if (dogrudanCalisti()) main();
