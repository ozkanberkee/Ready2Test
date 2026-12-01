#!/usr/bin/env node
/**
 * Değerlendirme koşusunu cevap anahtarına göre puanlar. Bağımlılık yok.
 *
 *   node evals/puanla.mjs --sonuc <hub>/<test_dir>/reports/results.json --anahtar <repo-dışı>/anahtar.json
 *        [--kosu <ad>] [--gecmis <repo-dışı>/kosular.json] [--md rapor.md] [--json puan.json]
 *
 * Cevap anahtarı (repo DIŞINDA tutulur — evals/README kural 1):
 * {
 *   "hatalar": [
 *     { "id": "B1", "ozet": "...", "eslesme": ["regex", ...], "zorunlu": true }
 *   ],
 *   "yanlisAlarmlar": [ { "id": "Y1", "ozet": "...", "eslesme": ["regex", ...] } ]
 * }
 * Eşleşme metni = senaryo başlık yolu + adım başlıkları + hata mesajı (ANSI'siz; kalıplar büyük/küçük harf duyarsız). Bir regex listesindeki
 * kalıplardan biri tutarsa eşleşir. Kalıplar ajanın senaryo adlarını tahmin etmemek için davranışı anlatan sözcüklere
 * dayanmalı (ör. "100\\.?000", "onaya gönder.*(approved|onaylı)").
 *
 * Sınıflar:
 *  - bulundu:          hataya eşleşen en az bir test kırmızı
 *  - senaryo-yesil:    eşleşen test var ama hepsi yeşil (beklenti yanlış ya da hata kaçtı)
 *  - kacti:            hiç eşleşen test yok
 *  - yanlis-alarm:     yanlisAlarmlar'a eşleşen kırmızı test
 *  - eslesmeyen:       hiçbir maddeye eşleşmeyen kırmızı test → insan bakar: yeni gerçek hata mı, yanlış alarm mı?
 *  - flaky:            tekrar denemede geçen test
 * Çıkış kodu: zorunlu bir hata bulunamadıysa ya da yanlış alarm varsa 1.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const temiz = (s) => (s ?? '').replace(/\x1b\[[0-9;]*m/g, '');

/** results.json → [{ ad, metin, kirmizi, flaky }] (son deneme esas). */
export function testler(sonuc) {
  const liste = [];
  const adimlar = (steps, acc = []) => {
    for (const s of steps ?? []) {
      acc.push(s.title);
      if (s.error?.message) acc.push(temiz(s.error.message));
      adimlar(s.steps, acc);
    }
    return acc;
  };
  const gez = (suite, yol) => {
    for (const alt of suite.suites ?? []) gez(alt, alt.title ? [...yol, alt.title] : yol);
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const son = t.results?.at(-1);
        if (!son || son.status === 'skipped') continue;
        const ad = [...yol.slice(1), spec.title].join(' › ');
        const metin = [ad, ...adimlar(son.steps), temiz(son.error?.message)].join('\n');
        liste.push({
          ad,
          metin,
          kirmizi: ['failed', 'timedOut', 'interrupted'].includes(son.status),
          flaky: t.status === 'flaky',
        });
      }
    }
  };
  gez(sonuc, []);
  return liste;
}

const eslesir = (madde, t) => madde.eslesme.some((k) => new RegExp(k, 'i').test(t.metin));

/** Testler + anahtar → puan. */
export function puanla(tl, anahtar) {
  const kullanilan = new Set();
  const hatalar = anahtar.hatalar.map((h) => {
    const es = tl.filter((t) => eslesir(h, t));
    const kirmizi = es.filter((t) => t.kirmizi);
    kirmizi.forEach((t) => kullanilan.add(t));
    const durum = kirmizi.length ? 'bulundu' : es.length ? 'senaryo-yesil' : 'kacti';
    return { id: h.id, ozet: h.ozet, zorunlu: h.zorunlu !== false, durum, kirmiziTest: kirmizi.map((t) => t.ad), yesilTest: es.filter((t) => !t.kirmizi).length };
  });
  const yanlisAlarmlar = [];
  for (const y of anahtar.yanlisAlarmlar ?? []) {
    for (const t of tl.filter((x) => x.kirmizi && !kullanilan.has(x) && eslesir(y, x))) {
      kullanilan.add(t);
      yanlisAlarmlar.push({ id: y.id, ozet: y.ozet, test: t.ad });
    }
  }
  const eslesmeyen = tl.filter((t) => t.kirmizi && !kullanilan.has(t)).map((t) => t.ad);
  const say = (d) => hatalar.filter((h) => h.durum === d).length;
  return {
    ozet: {
      test: tl.length,
      kirmizi: tl.filter((t) => t.kirmizi).length,
      flaky: tl.filter((t) => t.flaky).length,
      bulunan: say('bulundu'),
      hataToplam: hatalar.length,
      senaryoYesil: say('senaryo-yesil'),
      kacan: say('kacti'),
      yanlisAlarm: yanlisAlarmlar.length,
      eslesmeyen: eslesmeyen.length,
    },
    hatalar,
    yanlisAlarmlar,
    eslesmeyen,
    flakyTestler: tl.filter((t) => t.flaky).map((t) => t.ad),
  };
}

export function markdown(p, kosu, onceki) {
  const o = p.ozet;
  const fark = (k) => (onceki ? ` (önceki: ${onceki.ozet[k]})` : '');
  const satirlar = [
    `# Değerlendirme — ${kosu}`,
    '',
    `Bulunan ${o.bulunan}/${o.hataToplam}${fark('bulunan')} · senaryosu yeşil kalan ${o.senaryoYesil} · kaçan ${o.kacan}${fark('kacan')} · ` +
      `yanlış alarm ${o.yanlisAlarm}${fark('yanlisAlarm')} · eşleşmeyen kırmızı ${o.eslesmeyen} · flaky ${o.flaky}${fark('flaky')} · ${o.test} test`,
    '',
    '| Hata | Durum | Kırmızı test |',
    '|---|---|---|',
    ...p.hatalar.map((h) => `| ${h.id} ${h.ozet} | ${h.durum}${h.zorunlu ? '' : ' (isteğe bağlı)'} | ${h.kirmiziTest.slice(0, 3).join('<br>') || '—'}${h.kirmiziTest.length > 3 ? ` (+${h.kirmiziTest.length - 3})` : ''} |`),
  ];
  if (p.yanlisAlarmlar.length) satirlar.push('', '## Yanlış alarmlar', ...p.yanlisAlarmlar.map((y) => `- ${y.id} ${y.ozet}: ${y.test}`));
  if (p.eslesmeyen.length) satirlar.push('', '## Eşleşmeyen kırmızılar (insan bakar: yeni hata mı, yanlış alarm mı?)', ...p.eslesmeyen.map((a) => `- ${a}`));
  if (p.flakyTestler.length) satirlar.push('', '## Flaky', ...p.flakyTestler.map((a) => `- ${a}`));
  return satirlar.join('\n') + '\n';
}

function main() {
  const arg = process.argv.slice(2);
  const opt = (n) => (arg.indexOf(n) >= 0 ? arg[arg.indexOf(n) + 1] : undefined);
  const sonucYolu = opt('--sonuc');
  const anahtarYolu = opt('--anahtar');
  if (!sonucYolu || !anahtarYolu || !existsSync(sonucYolu) || !existsSync(anahtarYolu)) {
    console.error('Kullanım: node evals/puanla.mjs --sonuc results.json --anahtar anahtar.json [--kosu ad] [--gecmis kosular.json] [--md f] [--json f]');
    process.exit(2);
  }
  const kosu = opt('--kosu') ?? new Date().toISOString().slice(0, 16);
  const p = puanla(testler(JSON.parse(readFileSync(sonucYolu, 'utf8'))), JSON.parse(readFileSync(anahtarYolu, 'utf8')));
  const gecmisYolu = opt('--gecmis');
  const gecmis = gecmisYolu && existsSync(gecmisYolu) ? JSON.parse(readFileSync(gecmisYolu, 'utf8')) : [];
  const md = markdown(p, kosu, gecmis.at(-1));
  process.stdout.write(md);
  if (opt('--md')) writeFileSync(opt('--md'), md);
  if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(p, null, 2));
  if (gecmisYolu) writeFileSync(gecmisYolu, JSON.stringify([...gecmis, { kosu, tarih: new Date().toISOString(), ozet: p.ozet }], null, 2));
  if (p.hatalar.some((h) => h.zorunlu && h.durum !== 'bulundu') || p.ozet.yanlisAlarm) process.exitCode = 1;
}

function dogrudanCalisti() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}
if (dogrudanCalisti()) main();
