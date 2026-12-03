#!/usr/bin/env node
/**
 * Claude Code kayıt dosyalarından (oturum ya da alt ajan .jsonl) ya da `claude -p --output-format json` çıktısından
 * token dökümünü ve API liste fiyatıyla dolar karşılığını hesaplar. Bağımlılığı yoktur.
 *
 *   node maliyet-hesapla.mjs <kayit.jsonl|cikti.json>… [--fiyatlar <fiyatlar.json>] [--json]
 *
 * - .jsonl: `type: "assistant"` satırlarındaki `message.usage` toplanır. Aynı mesaj kimliği birden çok satırda
 *   (akış parçaları) geçebilir; her mesaj bir kez sayılır.
 * - .json (`claude -p` çıktısı): `total_cost_usd` olduğu gibi alınır (Claude Code'un kendi hesabı).
 *
 * Fiyat tablosu varsayılan: ../orkestrasyon/fiyatlar.json. Tabloda olmayan model hata verir (sessiz 0 $ yok).
 * Çıkış: 0 tamam · 1 bilinmeyen model ya da okunamayan dosya · 2 kullanım.
 * Orkestratör sonucu `kosu-durumu.mjs harcama <koşu> --gorev N --usd <toplam>` ile kaydeder.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export class MaliyetHatasi extends Error {
  constructor(mesaj, kod = 1) { super(mesaj); this.kod = kod; }
}

const VARSAYILAN_FIYATLAR = join(dirname(fileURLToPath(import.meta.url)), '..', 'orkestrasyon', 'fiyatlar.json');
const ALANLAR = ['girdi', 'cikti', 'onbellek_yazma_5dk', 'onbellek_yazma_1sa', 'onbellek_okuma'];
const yuvarla = (x) => Math.round(x * 1e4) / 1e4;

/** Bir usage nesnesini fiyat alanlarına çevirir. 5 dk / 1 sa ayrımı yoksa tüm yazma 5 dk sayılır. */
export function usageCevir(u = {}) {
  const yazma = u.cache_creation_input_tokens ?? 0;
  const bir = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return {
    girdi: u.input_tokens ?? 0,
    cikti: u.output_tokens ?? 0,
    onbellek_yazma_5dk: u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? 0) : yazma - bir,
    onbellek_yazma_1sa: bir,
    onbellek_okuma: u.cache_read_input_tokens ?? 0,
  };
}

/** .jsonl satırlarından model başına token toplamı. */
export function kayitTopla(metin) {
  const modeller = {};
  const gorulen = new Set();
  for (const satir of metin.split('\n')) {
    if (!satir.trim()) continue;
    let d;
    try { d = JSON.parse(satir); } catch { continue; }
    const m = d?.message;
    if (d?.type !== 'assistant' || !m?.usage) continue;
    if (m.id) { if (gorulen.has(m.id)) continue; gorulen.add(m.id); }
    if (m.model === '<synthetic>') continue;
    const t = (modeller[m.model] ??= Object.fromEntries(ALANLAR.map((a) => [a, 0])));
    const c = usageCevir(m.usage);
    for (const a of ALANLAR) t[a] += c[a];
  }
  return modeller;
}

export function fiyatla(modeller, fiyatlar) {
  const satirlar = [];
  let toplam = 0;
  for (const [model, t] of Object.entries(modeller)) {
    const f = fiyatlar.modeller[model];
    if (!f) throw new MaliyetHatasi(`fiyat tablosunda yok: ${model} — fiyatlar.json'a ekle (tarih: ${fiyatlar.tarih})`);
    const kalem = Object.fromEntries(ALANLAR.map((a) => [a, yuvarla((t[a] * f[a]) / 1e6)]));
    const usd = yuvarla(Object.values(kalem).reduce((x, y) => x + y, 0));
    toplam += usd;
    satirlar.push({ model, token: t, usd_kalem: kalem, usd });
  }
  return { modeller: satirlar, usd: yuvarla(toplam), fiyat_tarihi: fiyatlar.tarih };
}

export function dosyaHesapla(yol, fiyatlar) {
  let metin;
  try { metin = readFileSync(yol, 'utf8'); } catch (e) { throw new MaliyetHatasi(`okunamadı: ${yol} (${e.code ?? e.message})`); }
  if (yol.endsWith('.json')) {
    let d;
    try { d = JSON.parse(metin); } catch { throw new MaliyetHatasi(`JSON değil: ${yol}`); }
    if (typeof d.total_cost_usd !== 'number') throw new MaliyetHatasi(`total_cost_usd yok: ${yol} (claude -p --output-format json çıktısı mı?)`);
    return { dosya: yol, kaynak: 'claude-p', usd: yuvarla(d.total_cost_usd), modeller: [] };
  }
  return { dosya: yol, kaynak: 'kayit', ...fiyatla(kayitTopla(metin), fiyatlar) };
}

function main() {
  const a = process.argv.slice(2);
  const i = a.indexOf('--fiyatlar');
  const fiyatYolu = i >= 0 ? a[i + 1] : VARSAYILAN_FIYATLAR;
  const json = a.includes('--json');
  const dosyalar = a.filter((x, j) => !x.startsWith('--') && !(i >= 0 && j === i + 1));
  if (!dosyalar.length || (i >= 0 && !fiyatYolu)) {
    console.error('Kullanım: node maliyet-hesapla.mjs <kayit.jsonl|cikti.json>… [--fiyatlar <fiyatlar.json>] [--json]');
    process.exit(2);
  }
  try {
    const fiyatlar = JSON.parse(readFileSync(fiyatYolu, 'utf8'));
    const sonuclar = dosyalar.map((d) => dosyaHesapla(d, fiyatlar));
    const usd = yuvarla(sonuclar.reduce((x, s) => x + s.usd, 0));
    if (json) { console.log(JSON.stringify({ usd, fiyat_tarihi: fiyatlar.tarih, dosyalar: sonuclar }, null, 2)); return; }
    for (const s of sonuclar) {
      console.log(`${s.dosya}: ${s.usd} $${s.kaynak === 'claude-p' ? ' (claude -p total_cost_usd)' : ''}`);
      for (const m of s.modeller) {
        const t = m.token;
        console.log(`  ${m.model}: girdi ${t.girdi} · çıktı ${t.cikti} · önbellek yazma ${t.onbellek_yazma_5dk}+${t.onbellek_yazma_1sa}(1sa) · okuma ${t.onbellek_okuma} → ${m.usd} $`);
      }
    }
    console.log(`toplam: ${usd} $ (API liste fiyatı, ${fiyatlar.tarih})`);
  } catch (e) {
    if (e instanceof MaliyetHatasi) { console.error(`HATA: ${e.message}`); process.exit(e.kod); }
    throw e;
  }
}

function dogrudanCalisti() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}

if (dogrudanCalisti()) main();
