#!/usr/bin/env node
/**
 * Orkestratör koşusunun kaydı: durum makinesi, görev ve sonuç dosyaları, karar ve onay günlüğü, sayaçlar, bütçe.
 * Sözleşme: _shared/orkestrasyon/sozlesme.md · kurallar: _shared/orkestrasyon/politika.md. Bağımlılığı yoktur.
 *
 *   node kosu-durumu.mjs ac <hub> <koşu> [--proje <ad>] [--girdi <json>] [--butce <json>]
 *   node kosu-durumu.mjs gecis <koşu-dizini> <durum> [--neden "<metin>"]
 *   node kosu-durumu.mjs karar <koşu-dizini> --json <json>
 *   node kosu-durumu.mjs onay <koşu-dizini> --konu <dosya|ad> --asama <aşama> --karar onay|red --veren insan:<ad> --kanal oturum|jira|github [--not "<metin>"]
 *   node kosu-durumu.mjs onay-dogrula <koşu-dizini> --konu <dosya|ad> --asama <aşama>
 *   node kosu-durumu.mjs gorev <koşu-dizini> --isci <işçi> --mod plan|uygula [--girdi <json>] [--onayli-plan <dosya>] [--duzeltme-turu N] [--sure-dk N]
 *   node kosu-durumu.mjs sonuc <koşu-dizini> <sonuc-yolu>
 *   node kosu-durumu.mjs harcama <koşu-dizini> --gorev <no> [--token N] [--sure-dk N] [--usd N]   (orkestratörün ölçtüğü)
 *   node kosu-durumu.mjs say <koşu-dizini> <sayaç> [--limit N]
 *   node kosu-durumu.mjs goster <koşu-dizini> [--json]
 *
 * <json> değeri doğrudan JSON ya da @dosya-yolu olabilir (kabuk tırnaklama sorunlarından kaçmak için).
 * Çıkış kodu: 0 tamam · 1 doğrulama ya da geçersiz geçiş · 2 kullanım · 3 limit ya da bütçe doldu (politika K17).
 */
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, appendFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, normalize, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ISCILER = ['project-onboarding', 'feature-test', 'project-test', 'test-heal', 'hub-audit'];
export const MODLAR = ['plan', 'uygula'];
export const SONUC_DURUMLARI = ['tamam', 'onay-bekliyor', 'insan-gerek', 'bekliyor', 'basarisiz'];
export const GERI_BILDIRIM = {
  'kb-eski': ['detay'], 'ortam-uyumsuz': ['detay'], 'locator-yok': ['senaryo', 'detay'], kirmizi: ['detay'],
  assertion: ['senaryo', 'beklenen', 'gelen'], 'kanit-yetersiz': ['detay'], 'kapsam-belirsiz': ['detay'],
  'on-kosul-eksik': ['detay'], butce: ['detay'], oneri: ['detay'],
};
export const ONAY_ASAMALARI = ['onay1', 'onay2', 'onarim', 'kb-yenile', 'manuel', 'bug', 'karantina', 'yayin'];
export const KANALLAR = ['oturum', 'jira', 'github'];
/** Durum makinesi (politika.md → "Koşu durumları"). Son durum dışındaki her durumdan `durduruldu`'ya geçilebilir. */
export const GECISLER = {
  alindi: ['hazirlik'],
  hazirlik: ['bekliyor', 'plan', 'uygulama', 'kapandi'],
  bekliyor: ['hazirlik'],
  plan: ['onay-bekliyor', 'insan-karari', 'bekliyor'],
  'onay-bekliyor': ['plan', 'uygulama', 'kapandi'],
  uygulama: ['triyaj', 'rapor', 'bekliyor', 'insan-karari'],
  triyaj: ['uygulama', 'plan', 'insan-karari', 'rapor'],
  'insan-karari': ['hazirlik', 'plan', 'uygulama', 'rapor', 'kapandi'],
  rapor: ['yayin-onayi', 'kapandi'],
  'yayin-onayi': ['kapandi'],
  durduruldu: ['hazirlik', 'kapandi'],
  kapandi: ['hazirlik'], // yeniden açılış: kapalı koşuya dal ilerledikten sonra olay geldi (politika → Tetikleyiciler)
};
export const VARSAYILAN_BUTCE = { sure_dk: 60, token: 300000, isci_cagrisi: 10 };
export const VARSAYILAN_LIMITLER = { yeniden_plan: 2, ortam_kontrol: 4, on_kontrol_tekrar: 1, duzeltme_turu: 3 };
/** `uygula` görevinden önce geçerli olması gereken onay (işçi → aşama). */
const GEREKEN_ONAY = { 'feature-test': 'onay2', 'project-test': 'onay2', 'test-heal': 'onarim', 'project-onboarding': 'kb-yenile' };

export class KosuHatasi extends Error {
  constructor(mesaj, kod = 1) { super(mesaj); this.kod = kod; }
}

const KOSU_ADI = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const iki = (n) => String(n).padStart(2, '0');
/** Yerel saat, ofsetli ISO (toISOString UTC verir). */
export function simdi(d = new Date()) {
  const o = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}T${iki(d.getHours())}:${iki(d.getMinutes())}:${iki(d.getSeconds())}${o >= 0 ? '+' : '-'}${iki(Math.floor(Math.abs(o) / 60))}:${iki(Math.abs(o) % 60)}`;
}
const jsonOku = (p) => JSON.parse(readFileSync(p, 'utf8'));
function jsonYaz(p, veri) {
  const gecici = `${p}.${process.pid}.tmp`;
  writeFileSync(gecici, JSON.stringify(veri, null, 2) + '\n');
  renameSync(gecici, p);
}
const satirEkle = (p, veri) => appendFileSync(p, JSON.stringify(veri) + '\n');
const satirlar = (p) => (existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((s) => JSON.parse(s)) : []);
/** Koşu klasörüne göre güvenli göreli yol: mutlak yol ve `..` yok. */
function icYol(dir, yol) {
  if (typeof yol !== 'string' || !yol || isAbsolute(yol) || /^[A-Za-z]:/.test(yol) || normalize(yol).split(/[\\/]/).includes('..')) {
    throw new KosuHatasi(`geçersiz yol (koşu klasörüne göre göreli olmalı): ${yol}`);
  }
  return join(dir, yol);
}
/** Onaylanan dosyanın özeti. Satır sonu normalleştirilir: Windows'ta git CRLF ile çıkarınca onay geçersiz sayılmasın. */
export const ozetAl = (p) => createHash('sha256').update(readFileSync(p, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

export function durumOku(dir) {
  const p = join(dir, 'durum.json');
  if (!existsSync(p)) throw new KosuHatasi(`koşu bulunamadı: ${dir}`);
  return jsonOku(p);
}
const durumYaz = (dir, d) => { d.guncellendi = simdi(); jsonYaz(join(dir, 'durum.json'), d); };

export function kosuAc(hub, kosu, { proje, girdi = {}, butce = {} } = {}) {
  if (!KOSU_ADI.test(kosu)) throw new KosuHatasi(`geçersiz koşu adı: ${kosu} (harf, rakam, . _ -)`);
  const dir = join(hub, 'kosular', kosu);
  if (existsSync(join(dir, 'durum.json'))) throw new KosuHatasi(`koşu zaten var: ${dir} — sürdürmek için orkestrator devam`);
  for (const alt of ['gorevler', 'sonuclar']) mkdirSync(join(dir, alt), { recursive: true });
  const z = simdi();
  durumYaz(dir, {
    kosu, ...(proje ? { proje } : {}), girdi, durum: 'alindi', acildi: z, guncellendi: z, gecmis: [],
    gorevler: [], sayaclar: {}, butce: { ...VARSAYILAN_BUTCE, ...butce }, harcanan: { sure_dk: 0, token: 0, isci_cagrisi: 0 },
  });
  for (const f of ['kararlar.jsonl', 'onaylar.jsonl']) if (!existsSync(join(dir, f))) writeFileSync(join(dir, f), '');
  return dir;
}

export function gecis(dir, yeni, { neden } = {}) {
  const d = durumOku(dir);
  // Kapalı koşu yalnızca yeniden açılır (kapandi → hazirlik, gerekçeyle); durdurulamaz.
  const izinli = d.durum === 'kapandi' ? GECISLER.kapandi : [...GECISLER[d.durum], ...(d.durum !== 'durduruldu' ? ['durduruldu'] : [])];
  if (!(yeni in GECISLER)) throw new KosuHatasi(`bilinmeyen durum: ${yeni} (${Object.keys(GECISLER).join(', ')})`);
  if (!izinli.includes(yeni)) throw new KosuHatasi(`geçersiz geçiş: ${d.durum} → ${yeni} (izinli: ${izinli.join(', ')}${d.durum === 'kapandi' ? '; koşu kapandı, yalnızca yeniden açılır' : ''})`);
  if (d.durum === 'kapandi' && !neden) throw new KosuHatasi('kapalı koşu yeniden açılırken --neden gerekli (ör. "yeniden açılış: 57ca3bf→a1b2c3d")');
  d.gecmis.push({ zaman: simdi(), onceki: d.durum, yeni, ...(neden ? { neden } : {}) });
  d.durum = yeni;
  durumYaz(dir, d);
  return d;
}

const VEREN = /^(arac|orkestrator|insan:\S+)$/;
export function kararYaz(dir, k) {
  const d = durumOku(dir);
  const eksik = ['kural', 'karar', 'secim', 'gerekce', 'veren'].filter((a) => typeof k[a] !== 'string' || !k[a].trim());
  if (eksik.length) throw new KosuHatasi(`karar alanları eksik: ${eksik.join(', ')}`);
  if (!/^K([1-9]|1[0-8])$/.test(k.kural)) throw new KosuHatasi(`kural K1–K18 olmalı (politika.md): ${k.kural}`);
  if (!VEREN.test(k.veren)) throw new KosuHatasi(`veren: arac | orkestrator | insan:<ad> — ${k.veren}`);
  if (k.kanit !== undefined && !(Array.isArray(k.kanit) && k.kanit.every((x) => typeof x === 'string'))) throw new KosuHatasi('kanit bir metin listesi olmalı');
  const satir = { zaman: simdi(), kosu: d.kosu, durum: d.durum, ...k };
  satirEkle(join(dir, 'kararlar.jsonl'), satir);
  return satir;
}

export function onayYaz(dir, { konu, asama, karar, veren, kanal, not }) {
  const d = durumOku(dir);
  if (!ONAY_ASAMALARI.includes(asama)) throw new KosuHatasi(`aşama: ${ONAY_ASAMALARI.join(' | ')} — ${asama}`);
  if (!['onay', 'red'].includes(karar)) throw new KosuHatasi(`karar: onay | red — ${karar}`);
  if (!/^insan:\S+$/.test(veren ?? '')) throw new KosuHatasi('onayı yalnızca bir insan verir: veren insan:<ad> olmalı (test-plan-approval, test-heal 4)');
  if (!KANALLAR.includes(kanal)) throw new KosuHatasi(`kanal: ${KANALLAR.join(' | ')} — ${kanal}`);
  if (typeof konu !== 'string' || !konu) throw new KosuHatasi('konu gerekli');
  const dosyaMi = /\.(md|json)$/.test(konu);
  const p = dosyaMi ? icYol(dir, konu) : null;
  if (dosyaMi && !existsSync(p)) throw new KosuHatasi(`onaylanacak dosya yok: ${konu}`);
  if (asama === 'onay2' && karar === 'onay' && !satirlar(join(dir, 'onaylar.jsonl')).some((o) => o.asama === 'onay1' && o.karar === 'onay')) {
    throw new KosuHatasi('Onay 2, bu koşuda verilmiş bir Onay 1 olmadan kaydedilemez (test-plan-approval A → C)');
  }
  const satir = { zaman: simdi(), kosu: d.kosu, konu, asama, karar, veren, kanal, ...(p ? { ozet: ozetAl(p) } : {}), ...(not ? { not } : {}) };
  satirEkle(join(dir, 'onaylar.jsonl'), satir);
  return satir;
}

/** Konunun bu aşamadaki son onay kaydı "onay" mı ve dosya o günden beri değişmedi mi? */
export function onayGecerli(dir, konu, asama) {
  const son = satirlar(join(dir, 'onaylar.jsonl')).filter((o) => o.konu === konu && o.asama === asama).at(-1);
  if (!son) return { gecerli: false, neden: `${konu} için ${asama} kaydı yok` };
  if (son.karar !== 'onay') return { gecerli: false, neden: `${konu} ${asama}: son karar red (${son.veren})` };
  if (son.ozet) {
    const p = icYol(dir, konu);
    if (!existsSync(p)) return { gecerli: false, neden: `${konu} artık yok` };
    // 0.26.0 öncesi kayıtlar ham bayt özetiyle yazıldı; Windows'ta CRLF'li dosya CI'da (Linux) LF çıkar.
    // Bu yüzden normalleştirilmiş içeriğin LF ve CRLF biçimlerinin özetleri de kabul edilir.
    const lf = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    const adaylar = [lf, lf.replace(/\n/g, '\r\n')].map((m) => createHash('sha256').update(m).digest('hex'));
    if (!adaylar.includes(son.ozet)) return { gecerli: false, neden: `${konu} onaydan sonra değişti; yeniden onay gerekir` };
  }
  return { gecerli: true, ozet: son.ozet, veren: son.veren };
}

function butceKontrol(d) {
  for (const a of Object.keys(d.butce)) {
    if ((d.harcanan[a] ?? 0) >= d.butce[a]) throw new KosuHatasi(`bütçe doldu: ${a} ${d.harcanan[a]}/${d.butce[a]} (politika K17)`, 3);
  }
}

export function gorevYaz(dir, { isci, mod, girdi = {}, onayliPlan, limitler = {} }) {
  const d = durumOku(dir);
  if (['kapandi', 'durduruldu'].includes(d.durum)) throw new KosuHatasi(`koşu ${d.durum}; yeni görev verilemez`);
  if (!ISCILER.includes(isci)) throw new KosuHatasi(`işçi: ${ISCILER.join(' | ')} — ${isci}`);
  if (!MODLAR.includes(mod)) throw new KosuHatasi(`mod: plan | uygula — ${mod}`);
  if (mod === 'plan' && isci === 'hub-audit') throw new KosuHatasi('hub-audit yalnızca uygula modunda çalışır');
  const acik = d.gorevler.find((g) => g.sonuc === null);
  if (acik) throw new KosuHatasi(`açık görev var: ${acik.dosya} — önce sonucunu kaydet`);
  butceKontrol(d);
  const gorev = {
    kosu: d.kosu, gorev: d.gorevler.length + 1, isci, mod, girdi,
    limitler: { duzeltme_turu: VARSAYILAN_LIMITLER.duzeltme_turu, ...limitler },
  };
  const gereken = mod === 'uygula' ? GEREKEN_ONAY[isci] : null;
  if (gereken) {
    if (!onayliPlan) throw new KosuHatasi(`${isci} uygula görevi onaylı plan ister (--onayli-plan)`);
    const o = onayGecerli(dir, onayliPlan, gereken);
    if (!o.gecerli) throw new KosuHatasi(`plan onaylı değil: ${o.neden}`);
    gorev.onayli_plan = onayliPlan;
    gorev.onay_ozeti = o.ozet;
  }
  const ad = `${iki(gorev.gorev)}-${isci}.json`;
  gorev.sonuc_yolu = `sonuclar/${ad}`;
  gorev.olusturuldu = simdi();
  jsonYaz(join(dir, 'gorevler', ad), gorev);
  d.gorevler.push({ no: gorev.gorev, isci, mod, dosya: `gorevler/${ad}`, sonuc_yolu: gorev.sonuc_yolu, sonuc: null });
  d.harcanan.isci_cagrisi += 1;
  durumYaz(dir, d);
  return { yol: join(dir, 'gorevler', ad), gorev };
}

/** Sonucu sözleşmeye göre denetler; hata listesi döner (boşsa geçerli). */
export function sonucDogrula(s, gorev, dir) {
  const h = [];
  if (!s || typeof s !== 'object' || Array.isArray(s)) return ['sonuç bir JSON nesnesi olmalı'];
  for (const a of ['kosu', 'gorev', 'isci', 'durum', 'ozet']) if (s[a] === undefined || s[a] === '') h.push(`${a} eksik`);
  if (gorev) {
    if (s.kosu !== gorev.kosu) h.push(`kosu ${s.kosu} ≠ görev ${gorev.kosu}`);
    if (s.gorev !== gorev.gorev) h.push(`gorev ${s.gorev} ≠ ${gorev.gorev}`);
    if (s.isci !== gorev.isci) h.push(`isci ${s.isci} ≠ ${gorev.isci}`);
  }
  if (s.durum !== undefined && !SONUC_DURUMLARI.includes(s.durum)) h.push(`durum: ${SONUC_DURUMLARI.join(' | ')} — ${s.durum}`);
  const gb = s.geri_bildirim ?? [];
  if (!Array.isArray(gb)) h.push('geri_bildirim bir liste olmalı');
  else gb.forEach((g, i) => {
    if (!(g?.tur in GERI_BILDIRIM)) { h.push(`geri_bildirim[${i}].tur bilinmiyor: ${g?.tur}`); return; }
    for (const a of GERI_BILDIRIM[g.tur]) if (typeof g[a] !== 'string' || !g[a]) h.push(`geri_bildirim[${i}] (${g.tur}): ${a} eksik`);
  });
  const sorular = s.sorular ?? [];
  if (!Array.isArray(sorular) || !sorular.every((x) => typeof x === 'string' && x)) h.push('sorular bir metin listesi olmalı');
  if (s.durum === 'insan-gerek' && !(gb.length || sorular.length)) h.push('insan-gerek: geri_bildirim ya da sorular boş olamaz');
  if (s.durum === 'onay-bekliyor') {
    if (gorev && gorev.mod !== 'plan') h.push('onay-bekliyor yalnızca plan modundan döner');
    if (typeof s.ciktilar?.plan !== 'string') h.push('onay-bekliyor: ciktilar.plan gerekli');
    else if (dir) { try { if (!existsSync(icYol(dir, s.ciktilar.plan))) h.push(`plan dosyası yok: ${s.ciktilar.plan}`); } catch (e) { h.push(e.message); } }
  }
  const y = s.ciktilar?.yazilan_senaryolar;
  if (y !== undefined && !(Array.isArray(y) && y.every((x) => typeof x === 'string'))) h.push('ciktilar.yazilan_senaryolar bir metin listesi olmalı');
  for (const [a, tip] of [['sure_dk', 'number'], ['token', 'number']]) {
    const v = s.harcanan?.[a];
    if (v !== undefined && (typeof v !== tip || v < 0)) h.push(`harcanan.${a} negatif olmayan sayı olmalı`);
  }
  return h;
}

export function sonucKaydet(dir, yol) {
  const d = durumOku(dir);
  const kayit = d.gorevler.find((g) => g.sonuc_yolu === normalize(yol).replace(/\\/g, '/'));
  if (!kayit) throw new KosuHatasi(`bu yol hiçbir görevin sonuc_yolu değil: ${yol}`);
  if (kayit.sonuc !== null) throw new KosuHatasi(`${yol} zaten kaydedildi (${kayit.sonuc})`);
  const p = icYol(dir, yol);
  if (!existsSync(p)) throw new KosuHatasi(`sonuç dosyası yok: ${yol}`);
  let s;
  try { s = jsonOku(p); } catch (e) { throw new KosuHatasi(`sonuç JSON değil: ${e.message}`); }
  const hatalar = sonucDogrula(s, jsonOku(join(dir, kayit.dosya)), dir);
  if (hatalar.length) throw new KosuHatasi(`sonuç sözleşmeye uymuyor:\n  - ${hatalar.join('\n  - ')}`);
  kayit.sonuc = s.durum;
  if (s.harcanan && (s.harcanan.sure_dk !== undefined || s.harcanan.token !== undefined)) {
    kayit.harcanan = { sure_dk: s.harcanan.sure_dk ?? 0, token: s.harcanan.token ?? 0, kaynak: 'isci' };
  }
  d.harcanan.sure_dk += s.harcanan?.sure_dk ?? 0;
  d.harcanan.token += s.harcanan?.token ?? 0;
  durumYaz(dir, d);
  return s;
}

/**
 * Orkestratörün ölçtüğü harcamayı (alt ajanın token ve süre kullanımı) görev kaydına ve bütçeye yazar.
 * İşçi sonuçta `harcanan` bildirdiyse ya da görev zaten ölçüldüyse reddeder: aynı harcama iki kez sayılmaz.
 */
export function harcamaYaz(dir, no, { token, sureDk, usd } = {}) {
  for (const [ad, v] of [['token', token], ['sure-dk', sureDk], ['usd', usd]]) {
    if (v !== undefined && !(Number.isFinite(v) && v >= 0)) throw new KosuHatasi(`--${ad} negatif olmayan sayı olmalı`, 2);
  }
  if (token === undefined && sureDk === undefined && usd === undefined) throw new KosuHatasi('--token, --sure-dk ya da --usd gerekli', 2);
  const d = durumOku(dir);
  const kayit = d.gorevler.find((g) => g.no === no);
  if (!kayit) throw new KosuHatasi(`görev yok: ${no}`);
  if (kayit.sonuc === null) throw new KosuHatasi(`görev ${no} açık; harcama sonuç kaydından sonra yazılır`);
  const ekle = (u) => { kayit.harcanan.usd = u; d.harcanan.usd = Math.round(((d.harcanan.usd ?? 0) + u) * 1e4) / 1e4; };
  if (kayit.harcanan) {
    // Token/süre kaydı var ama dolar yoksa yalnızca dolar eklenebilir (maliyet-hesapla sonradan çalıştırıldıysa).
    if (usd === undefined || token !== undefined || sureDk !== undefined || kayit.harcanan.usd !== undefined) {
      throw new KosuHatasi(`görev ${no} harcaması zaten kayıtlı (${kayit.harcanan.kaynak})`);
    }
    ekle(usd);
  } else {
    kayit.harcanan = { sure_dk: sureDk ?? 0, token: token ?? 0, kaynak: 'orkestrator' };
    d.harcanan.sure_dk += sureDk ?? 0;
    d.harcanan.token += token ?? 0;
    if (usd !== undefined) ekle(usd);
  }
  durumYaz(dir, d);
  return { no, ...kayit.harcanan, toplam: { ...d.harcanan } };
}

export function say(dir, ad, limit) {
  if (!/^[a-z0-9_:.-]+$/i.test(ad)) throw new KosuHatasi(`geçersiz sayaç adı: ${ad}`);
  const d = durumOku(dir);
  const sinir = limit ?? VARSAYILAN_LIMITLER[ad.split(':')[0]];
  const yeni = (d.sayaclar[ad] ?? 0) + 1;
  if (sinir !== undefined && yeni > sinir) throw new KosuHatasi(`limit doldu: ${ad} ${yeni - 1}/${sinir} (politika K17)`, 3);
  d.sayaclar[ad] = yeni;
  durumYaz(dir, d);
  return { ad, deger: yeni, limit: sinir ?? null };
}

export function ozet(dir) {
  const d = durumOku(dir);
  const k = satirlar(join(dir, 'kararlar.jsonl'));
  const o = satirlar(join(dir, 'onaylar.jsonl'));
  const b = Object.keys(d.butce).map((a) => `${a} ${d.harcanan[a] ?? 0}/${d.butce[a]}`).join(' · ') +
    (d.harcanan.usd !== undefined && d.butce.usd === undefined ? ` · usd ${d.harcanan.usd}` : '');
  const satir = [`${d.kosu}${d.proje ? ` (${d.proje})` : ''} · durum: ${d.durum} · bütçe: ${b}`];
  for (const g of d.gorevler) satir.push(`  görev ${iki(g.no)} ${g.isci} [${g.mod}] → ${g.sonuc ?? 'açık'}`);
  if (Object.keys(d.sayaclar).length) satir.push(`  sayaçlar: ${Object.entries(d.sayaclar).map(([a, v]) => `${a}=${v}`).join(', ')}`);
  for (const x of k.slice(-5)) satir.push(`  karar ${x.kural}: ${x.karar} → ${x.secim} (${x.veren})`);
  for (const x of o.slice(-3)) satir.push(`  onay ${x.asama} ${x.konu}: ${x.karar} (${x.veren}, ${x.kanal})`);
  return satir.join('\n');
}

function arg(liste, ad) {
  const i = liste.indexOf(ad);
  return i >= 0 ? liste[i + 1] : undefined;
}
function jsonArg(deger, ad) {
  if (deger === undefined) return undefined;
  try { return JSON.parse(deger.startsWith('@') ? readFileSync(deger.slice(1), 'utf8') : deger); } catch (e) { throw new KosuHatasi(`${ad} geçerli JSON değil: ${e.message}`, 2); }
}
const sayiArg = (v) => (v === undefined ? undefined : Number.parseInt(v, 10));

function main() {
  const [komut, hedef, ...a] = process.argv.slice(2);
  const kullanim = () => {
    console.error([
      'Kullanım: node kosu-durumu.mjs <komut> …',
      '  ac <hub> <koşu> [--proje ad] [--girdi json] [--butce json]',
      '  gecis <koşu-dizini> <durum> [--neden metin]',
      '  karar <koşu-dizini> --json json',
      '  onay <koşu-dizini> --konu k --asama a --karar onay|red --veren insan:<ad> --kanal oturum|jira|github [--not metin]',
      '  onay-dogrula <koşu-dizini> --konu k --asama a',
      '  gorev <koşu-dizini> --isci i --mod plan|uygula [--girdi json] [--onayli-plan dosya] [--duzeltme-turu N] [--sure-dk N]',
      '  sonuc <koşu-dizini> <sonuc-yolu>',
      '  harcama <koşu-dizini> --gorev <no> [--token N] [--sure-dk N] [--usd N]',
      '  say <koşu-dizini> <sayaç> [--limit N]',
      '  goster <koşu-dizini> [--json]',
      'json: doğrudan JSON ya da @dosya. Çıkış: 0 tamam · 1 doğrulama · 2 kullanım · 3 limit/bütçe.',
    ].join('\n'));
    process.exit(2);
  };
  if (!komut || !hedef) kullanim();
  const dir = resolve(hedef);
  try {
    switch (komut) {
      case 'ac': {
        if (!a[0]) kullanim();
        const d = kosuAc(dir, a[0], { proje: arg(a, '--proje'), girdi: jsonArg(arg(a, '--girdi'), '--girdi'), butce: jsonArg(arg(a, '--butce'), '--butce') });
        console.log(d);
        break;
      }
      case 'gecis': if (!a[0]) kullanim(); console.log(`durum: ${gecis(dir, a[0], { neden: arg(a, '--neden') }).durum}`); break;
      case 'karar': console.log(JSON.stringify(kararYaz(dir, jsonArg(arg(a, '--json'), '--json') ?? {}))); break;
      case 'onay': console.log(JSON.stringify(onayYaz(dir, { konu: arg(a, '--konu'), asama: arg(a, '--asama'), karar: arg(a, '--karar'), veren: arg(a, '--veren'), kanal: arg(a, '--kanal'), not: arg(a, '--not') }))); break;
      case 'onay-dogrula': {
        const o = onayGecerli(dir, arg(a, '--konu'), arg(a, '--asama'));
        console.log(o.gecerli ? `geçerli (${o.veren})` : `geçersiz: ${o.neden}`);
        if (!o.gecerli) process.exitCode = 1;
        break;
      }
      case 'gorev': {
        const limitler = Object.fromEntries([['duzeltme_turu', sayiArg(arg(a, '--duzeltme-turu'))], ['sure_dk', sayiArg(arg(a, '--sure-dk'))]].filter(([, v]) => v !== undefined));
        console.log(gorevYaz(dir, { isci: arg(a, '--isci'), mod: arg(a, '--mod'), girdi: jsonArg(arg(a, '--girdi'), '--girdi'), onayliPlan: arg(a, '--onayli-plan'), limitler }).yol);
        break;
      }
      case 'sonuc': { if (!a[0]) kullanim(); const s = sonucKaydet(dir, a[0]); console.log(`kaydedildi: ${s.isci} → ${s.durum} · ${s.ozet}`); break; }
      case 'harcama': {
        const no = sayiArg(arg(a, '--gorev'));
        if (!no) kullanim();
        const sayi = (v) => (v === undefined ? undefined : Number(v));
        const h = harcamaYaz(dir, no, { token: sayiArg(arg(a, '--token')), sureDk: sayi(arg(a, '--sure-dk')), usd: sayi(arg(a, '--usd')) });
        const usd = (x) => (x === undefined ? '' : `, ${x} $`);
        console.log(`görev ${h.no}: +${h.token} token, +${h.sure_dk} dk${usd(h.usd)} → toplam ${h.toplam.token} token, ${h.toplam.sure_dk} dk${usd(h.toplam.usd)}`);
        break;
      }
      case 'say': { if (!a[0]) kullanim(); const s = say(dir, a[0], sayiArg(arg(a, '--limit'))); console.log(`${s.ad} = ${s.deger}${s.limit !== null ? `/${s.limit}` : ''}`); break; }
      case 'goster': console.log(a.includes('--json') ? JSON.stringify(durumOku(dir), null, 2) : ozet(dir)); break;
      default: kullanim();
    }
  } catch (e) {
    if (!(e instanceof KosuHatasi)) throw e;
    console.error(`HATA: ${e.message}`);
    process.exit(e.kod);
  }
}

/** Doğrudan çalıştırıldı mı? (junction/symlink kurulumu için gerçek yollar karşılaştırılır — kirik-siniflandir.mjs ile aynı) */
function dogrudanCalisti() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}

if (dogrudanCalisti()) main();
