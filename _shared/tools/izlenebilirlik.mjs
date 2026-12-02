#!/usr/bin/env node
/**
 * İzlenebilirlik matrisi: bilgi tabanındaki her test edilebilir madde → onu kapsayan senaryolar.
 *
 *   node izlenebilirlik.mjs --kb <hedef>/knowledge --catalog catalog.json [--kapsam-disi <hub>/<test_dir>/kb-kapsam-disi.json]
 *        [--out kapsama.json]
 *
 * Madde envanteri (bkz. test-standards §9 `@kb:` ve project-onboarding "Kesinlik"):
 *  - domains/<d>/{rules,endpoints,validation,events,workflows,permissions}.md  → her `## başlık` bir madde
 *  - domains/<d>/states.md   → her `` `a -> b` `` geçişi; "Illegal" satırlarındakiler `yasak:` önekiyle
 *  - ui/<panel>/<alan>.md     → her `## ekran`;  ui/cross-panel-flows.md → her `## akış`
 *  "Çelişkiler", "Notlar", "Kaynak", "Etiketler" başlıkları madde değildir.
 * Kimlik: `<kapsam>/<dosya>/<slug>`; slug = başlık, küçük harf (tr), boşluk → '-', harf/rakam/-/_/:/./> dışı atılır.
 * Senaryo bağlantısı: senaryonun `@kb:<kimlik>` etiketi (bir senaryo birden çok madde kapsayabilir).
 * Bilinçli kapsam dışı: kb-kapsam-disi.json = { "<kimlik>": "<gerekçe>" }. Gerekçe "hedefte-test: <dosya>" ile
 * başlıyorsa madde hedef repodaki testlerle kapsanmıştır ve özette ayrıca sayılır.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MADDE_DOSYALARI = ['rules', 'endpoints', 'validation', 'events', 'workflows', 'permissions'];
const MADDE_OLMAYAN = /^(çelişki(ler)?|celiski(ler)?|notlar|kaynak|etiketler|genel|özet|ozet)(\s|:|$)/i;
const oku = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

export function slug(metin) {
  return metin
    .replace(/İ/g, 'i').toLowerCase() // 'tr' yerel kuralı 'API'yi 'apı' yapardı
    .replace(/`/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}\-_:.>/]/gu, '')
    .replace(/\//g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    // Başlık sonundaki noktalama (ör. "## R3 İptal penceresi.") kimliğe girmez; etiket sonundaki nokta cümle sonu sanılır.
    .replace(/[-.:]+$/, '');
}

function basliklar(dosya) {
  return oku(dosya).split('\n')
    .map((l) => l.match(/^##\s+(.+?)\s*$/))
    .filter(Boolean)
    .map((m) => m[1])
    .filter((b) => !MADDE_OLMAYAN.test(b));
}

/** Bilgi tabanından test edilebilir madde listesi. */
export function envanter(kb) {
  const maddeler = [];
  const ekle = (kapsam, dosya, baslik, tur, anahtar = slug(baslik)) =>
    maddeler.push({ id: `${kapsam}/${dosya}/${anahtar}`, kapsam, dosya, baslik: baslik.replace(/`/g, ''), tur });

  const domainKok = join(kb, 'domains');
  if (existsSync(domainKok)) {
    for (const d of readdirSync(domainKok).sort()) {
      if (!statSync(join(domainKok, d)).isDirectory()) continue;
      for (const ad of MADDE_DOSYALARI) {
        const p = join(domainKok, d, `${ad}.md`);
        if (existsSync(p)) basliklar(p).forEach((b) => ekle(d, ad, b, ad));
      }
      const st = join(domainKok, d, 'states.md');
      if (existsSync(st)) {
        const gorulen = new Set();
        let celiskide = false;
        for (const satir of oku(st).split('\n')) {
          if (/^##\s/.test(satir)) celiskide = MADDE_OLMAYAN.test(satir.replace(/^##\s+/, ''));
          if (celiskide) continue;
          const yasak = /illegal|yasak/i.test(satir);
          for (const m of satir.matchAll(/`([\w-]+)\s*->\s*([\w-]+)`/g)) {
            if (m[1] === m[2]) continue; // durum değiştirmeyen "geçiş" madde değildir
            const anahtar = `${yasak ? 'yasak:' : ''}${m[1]}->${m[2]}`;
            if (gorulen.has(anahtar)) continue;
            gorulen.add(anahtar);
            ekle(d, 'states', `${yasak ? 'Yasak: ' : ''}${m[1]} → ${m[2]}`, yasak ? 'yasak-gecis' : 'gecis', anahtar);
          }
        }
      }
    }
  }
  const uiKok = join(kb, 'ui');
  if (existsSync(uiKok)) {
    for (const panel of readdirSync(uiKok).sort()) {
      const pp = join(uiKok, panel);
      if (statSync(pp).isDirectory()) {
        for (const ad of readdirSync(pp).sort()) {
          if (!ad.endsWith('.md') || ad === 'index.md') continue;
          basliklar(join(pp, ad)).forEach((b) => ekle(`ui/${panel}`, ad.slice(0, -3), b, 'ekran'));
        }
      } else if (panel === 'cross-panel-flows.md') {
        basliklar(pp).forEach((b) => ekle('ui', 'cross-panel-flows', b, 'panel-akisi'));
      }
    }
  }
  return maddeler;
}

/** Envanter + katalog → matris. */
export function matris(maddeler, katalog, kapsamDisi = {}) {
  const kapsayan = new Map();
  const etiketler = new Map();
  for (const sc of katalog.scenarios) {
    for (const t of sc.tags.filter((x) => x.startsWith('@kb:'))) {
      const id = t.slice(4);
      if (!etiketler.has(id)) etiketler.set(id, []);
      etiketler.get(id).push(sc.id);
    }
  }
  const idler = new Set(maddeler.map((m) => m.id));
  const satirlar = maddeler.map((m) => {
    const sc = etiketler.get(m.id) ?? [];
    const durum = sc.length ? 'kapsandi' : kapsamDisi[m.id] ? 'kapsam-disi' : 'acik';
    kapsayan.set(m.id, sc);
    return { ...m, senaryolar: sc, durum, ...(durum === 'kapsam-disi' ? { gerekce: kapsamDisi[m.id] } : {}) };
  });
  const say = (liste) => ({
    toplam: liste.length,
    kapsanan: liste.filter((m) => m.durum === 'kapsandi').length,
    kapsamDisi: liste.filter((m) => m.durum === 'kapsam-disi').length,
    // Kapsam dışının alt kümesi: hedef repodaki kendi testleriyle kapsanan madde (gerekçe "hedefte-test: <dosya>").
    hedefteTest: liste.filter((m) => m.durum === 'kapsam-disi' && /^hedefte-test:/i.test(m.gerekce ?? '')).length,
    acik: liste.filter((m) => m.durum === 'acik').length,
  });
  const kapsamlar = {};
  for (const m of satirlar) (kapsamlar[m.kapsam] ??= []).push(m);
  return {
    ozet: say(satirlar),
    kapsamlar: Object.fromEntries(Object.entries(kapsamlar).map(([k, v]) => [k, say(v)])),
    maddeler: satirlar,
    // Bilgi tabanında artık olmayan maddeyi gösteren etiket: KB yeniden üretilmiş ya da başlık değişmiş olabilir.
    sahipsizEtiketler: [...etiketler].filter(([id]) => !idler.has(id)).map(([id, sc]) => ({ etiket: `@kb:${id}`, senaryolar: sc })),
    kapsamDisiFazla: Object.keys(kapsamDisi).filter((id) => !idler.has(id)),
  };
}

function main() {
  const arg = process.argv.slice(2);
  const opt = (n) => (arg.indexOf(n) >= 0 ? arg[arg.indexOf(n) + 1] : undefined);
  const kb = opt('--kb');
  const katalogYolu = opt('--catalog');
  if (!kb || !katalogYolu || !existsSync(kb) || !existsSync(katalogYolu)) {
    console.error('Kullanım: node izlenebilirlik.mjs --kb <knowledge> --catalog catalog.json [--kapsam-disi dosya.json] [--out kapsama.json]');
    process.exit(2);
  }
  const kapsamDisi = opt('--kapsam-disi') && existsSync(opt('--kapsam-disi')) ? JSON.parse(oku(opt('--kapsam-disi'))) : {};
  const meta = existsSync(join(kb, '.meta.json')) ? JSON.parse(oku(join(kb, '.meta.json'))) : {};
  const sonuc = {
    uretildi: new Date().toISOString(),
    kbCommit: meta.kaynakCommit ?? null,
    ...matris(envanter(kb), JSON.parse(oku(katalogYolu)), kapsamDisi),
  };
  const out = opt('--out') ?? 'kapsama.json';
  writeFileSync(out, JSON.stringify(sonuc));
  const o = sonuc.ozet;
  const yuzde = (s) => (s.toplam ? Math.round(((s.kapsanan + s.kapsamDisi) / s.toplam) * 100) : 0);
  console.log(`kapsama: ${o.kapsanan}/${o.toplam} madde senaryoyla, ${o.kapsamDisi} bilinçli kapsam dışı (${o.hedefteTest} hedef repoda test edilmiş), ${o.acik} açık (%${yuzde(o)}) → ${out}`);
  for (const [k, s] of Object.entries(sonuc.kapsamlar)) console.log(`  ${k.padEnd(24)} ${s.kapsanan}/${s.toplam}  açık ${s.acik}`);
  if (sonuc.sahipsizEtiketler.length) console.warn(`uyarı: bilgi tabanında karşılığı olmayan ${sonuc.sahipsizEtiketler.length} @kb etiketi (KB değişmiş olabilir)`);
  if (sonuc.kapsamDisiFazla.length) console.warn(`uyarı: kapsam dışı listesinde KB'de olmayan ${sonuc.kapsamDisiFazla.length} kimlik`);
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
