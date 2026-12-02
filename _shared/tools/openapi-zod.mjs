#!/usr/bin/env node
/**
 * OpenAPI 3.0 / 3.1 → zod şemaları (test-standards §4.8). Bağımlılığı yoktur; YAML spesifikasyon için hub'da `yaml`
 * paketi gerekir (hub'ın node_modules'undan çözülür).
 *
 *   node openapi-zod.mjs <spec.json|yaml> --out <hub>/<test_dir>/lib/schemas/openapi.gen.ts [--siki] [--kontrol]
 *
 * Üretilen dosya:
 *   - `components.schemas` içindeki her şema için `export const <Ad>Schema` ve `export type <Ad> = z.infer<…>`;
 *   - `yanitSemalari`: "METHOD /yol" → durum kodu → JSON yanıt şeması (BaseClient yanıtı bununla doğrular);
 *   - başlıkta spesifikasyonun özeti (sha256). Dosya elle düzenlenmez; spesifikasyon değişince yeniden üretilir.
 *
 * --siki     belgelenmemiş alanları reddet (.strict()). Varsayılan: OpenAPI'nin varsayılanı gibi ek alanlara izin ver
 *            (.passthrough()); `additionalProperties: false` olan nesneler her zaman sıkıdır.
 * --kontrol  dosyayı yazma; mevcut dosya spesifikasyondan üretilecek olanla aynı değilse çıkış 1 (CI'da sapma denetimi).
 *
 * Üretilen kod zod 3 ve zod 4 ile çalışır.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const YONTEMLER = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

/** Şema adını geçerli bir TS tanımlayıcısına çevirir: "order-item" → "OrderItem". */
export function tanimlayici(ad) {
  const t = ad.replace(/[^A-Za-z0-9_$]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[a-z]/, (c) => c.toUpperCase());
  return /^[0-9]/.test(t) ? `_${t}` : t || '_';
}

const metin = (s) => JSON.stringify(s);
const anahtar = (k) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : metin(k));

/** "#/components/schemas/X" → X; başka bir $ref çözülemez. */
function refAdi(ref) {
  const m = ref.match(/^#\/components\/schemas\/(.+)$/);
  if (!m) throw new Error(`desteklenmeyen $ref: ${ref} (yalnızca #/components/schemas/…)`);
  return decodeURIComponent(m[1].replace(/~1/g, '/').replace(/~0/g, '~'));
}

/** Bir şemanın doğrudan ya da dolaylı başvurduğu bileşen adları. */
function basvurular(sema, kume = new Set()) {
  if (!sema || typeof sema !== 'object') return kume;
  if (Array.isArray(sema)) { for (const s of sema) basvurular(s, kume); return kume; }
  if (typeof sema.$ref === 'string') { kume.add(refAdi(sema.$ref)); return kume; }
  for (const v of Object.values(sema)) basvurular(v, kume);
  return kume;
}

/** Bileşenleri bağımlılık sırasına dizer; döngüye giren adları `dongusel` kümesinde döndürür. */
export function sirala(bilesenler) {
  const sira = [];
  const durum = new Map(); // 1: ziyarette, 2: bitti
  const dongusel = new Set();
  const gez = (ad, yol) => {
    if (durum.get(ad) === 2) return;
    if (durum.get(ad) === 1) { for (const a of yol.slice(yol.indexOf(ad))) dongusel.add(a); return; }
    durum.set(ad, 1);
    for (const b of basvurular(bilesenler[ad])) if (b in bilesenler) gez(b, [...yol, ad]);
    durum.set(ad, 2);
    sira.push(ad);
  };
  for (const ad of Object.keys(bilesenler).sort()) gez(ad, [ad]);
  return { sira, dongusel };
}

/** Tek bir OpenAPI şemasını zod ifadesine çevirir. `bag.lazy`: döngüsel adlara z.lazy ile başvurulur. */
export function zodIfadesi(s, bag) {
  if (s === true || s === undefined || (s && typeof s === 'object' && !Array.isArray(s) && Object.keys(s).length === 0)) return 'z.unknown()';
  if (s === false) return 'z.never()';
  if (s.$ref) {
    const ad = tanimlayici(refAdi(s.$ref)) + 'Schema';
    const ifade = bag.lazy.has(refAdi(s.$ref)) ? `z.lazy(() => ${ad})` : ad;
    // OpenAPI 3.1'de $ref'in yanında nullable/description olabilir; 3.0'da yok sayılır.
    return s.nullable ? `${ifade}.nullable()` : ifade;
  }
  let ifade = cekirdek(s, bag);
  const tipler = Array.isArray(s.type) ? s.type : [s.type];
  if (s.nullable === true && !tipler.includes('null')) ifade += '.nullable()';
  return ifade;
}

function cekirdek(s, bag) {
  if (s.allOf) {
    const parcalar = s.allOf.map((p) => zodIfadesi(p, bag));
    const yerel = { ...s }; delete yerel.allOf;
    if (Object.keys(yerel).some((k) => ['properties', 'required', 'type', 'additionalProperties'].includes(k))) parcalar.push(cekirdek(yerel, bag));
    return parcalar.length === 1 ? parcalar[0] : parcalar.slice(1).reduce((a, b) => `${a}.and(${b})`, parcalar[0]);
  }
  for (const k of ['oneOf', 'anyOf']) {
    if (s[k]) {
      const secenekler = s[k].map((p) => zodIfadesi(p, bag));
      return secenekler.length === 1 ? secenekler[0] : `z.union([${secenekler.join(', ')}])`;
    }
  }
  if ('const' in s) return s.const === null ? 'z.null()' : `z.literal(${metin(s.const)})`;
  if (Array.isArray(s.enum)) {
    const degerler = s.enum.filter((d) => d !== null);
    const nul = s.enum.includes(null) && !(s.nullable === true);
    let e;
    if (degerler.length && degerler.every((d) => typeof d === 'string')) e = `z.enum([${degerler.map(metin).join(', ')}])`;
    else {
      const lit = degerler.map((d) => `z.literal(${metin(d)})`);
      e = lit.length === 1 ? lit[0] : lit.length ? `z.union([${lit.join(', ')}])` : 'z.null()';
    }
    return nul && degerler.length ? `${e}.nullable()` : e;
  }
  const tipler = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
  if (tipler.length > 1) {
    const secenekler = tipler.map((t) => (t === 'null' ? 'z.null()' : cekirdek({ ...s, type: t }, bag)));
    return `z.union([${secenekler.join(', ')}])`;
  }
  const tip = tipler[0] ?? (s.properties || s.additionalProperties !== undefined ? 'object' : s.items ? 'array' : null);
  switch (tip) {
    case 'string': return metinSemasi(s);
    case 'integer': return sayiSemasi(s, 'z.number().int()');
    case 'number': return sayiSemasi(s, 'z.number()');
    case 'boolean': return 'z.boolean()';
    case 'null': return 'z.null()';
    case 'array': {
      let a = `z.array(${zodIfadesi(s.items ?? {}, bag)})`;
      if (s.minItems !== undefined) a += `.min(${s.minItems})`;
      if (s.maxItems !== undefined) a += `.max(${s.maxItems})`;
      return a;
    }
    case 'object': return nesneSemasi(s, bag);
    default: return 'z.unknown()';
  }
}

function metinSemasi(s) {
  // Biçim doğrulaması yalnızca güvenilir biçimlerde yapılır; diğerleri (ör. "password", "byte") düz metindir.
  let e = 'z.string()';
  if (s.format === 'date-time') e += '.datetime({ offset: true })';
  else if (s.format === 'date') e += '.date()';
  else if (s.format === 'email') e += '.email()';
  else if (s.format === 'uuid') e += '.uuid()';
  else if (s.format === 'uri' || s.format === 'url') e += '.url()';
  if (s.minLength !== undefined) e += `.min(${s.minLength})`;
  if (s.maxLength !== undefined) e += `.max(${s.maxLength})`;
  if (s.pattern) e += `.regex(new RegExp(${metin(s.pattern)}))`;
  return e;
}

function sayiSemasi(s, e) {
  // 3.0: exclusiveMinimum boolean; 3.1: sayı.
  if (typeof s.exclusiveMinimum === 'number') e += `.gt(${s.exclusiveMinimum})`;
  else if (s.minimum !== undefined) e += s.exclusiveMinimum === true ? `.gt(${s.minimum})` : `.min(${s.minimum})`;
  if (typeof s.exclusiveMaximum === 'number') e += `.lt(${s.exclusiveMaximum})`;
  else if (s.maximum !== undefined) e += s.exclusiveMaximum === true ? `.lt(${s.maximum})` : `.max(${s.maximum})`;
  if (s.multipleOf !== undefined) e += `.multipleOf(${s.multipleOf})`;
  return e;
}

function nesneSemasi(s, bag) {
  const zorunlu = new Set(s.required ?? []);
  const alanlar = Object.entries(s.properties ?? {}).map(([k, v]) => {
    let e = zodIfadesi(v, bag);
    // Yanıt doğrulaması: writeOnly alanlar (ör. şifre) yanıtta gelmez, zorunlu sayılmaz.
    if (!zorunlu.has(k) || (v && v.writeOnly)) e += '.optional()';
    return `${anahtar(k)}: ${e}`;
  });
  let e = alanlar.length ? `z.object({ ${alanlar.join(', ')} })` : 'z.object({})';
  const ek = s.additionalProperties;
  if (ek === false) return `${e}.strict()`;
  if (ek && typeof ek === 'object' && Object.keys(ek).length) {
    const deger = zodIfadesi(ek, bag);
    return alanlar.length ? `${e}.catchall(${deger})` : `z.record(z.string(), ${deger})`;
  }
  return bag.siki && ek === undefined ? `${e}.strict()` : `${e}.passthrough()`;
}

/** components.responses'a $ref'i çözer. */
function yanitCoz(spec, y) {
  const m = y?.$ref?.match(/^#\/components\/responses\/(.+)$/);
  return m ? spec.components?.responses?.[m[1]] : y;
}

/** JSON içerik türünün şeması ("application/json", "application/problem+json" …). */
function jsonSemasi(yanit) {
  const icerik = yanit?.content ?? {};
  const tur = Object.keys(icerik).find((t) => /^application\/([\w.-]+\+)?json\b/.test(t));
  return tur ? icerik[tur].schema ?? null : null;
}

/** Spesifikasyon nesnesi → TypeScript kaynağı. */
export function uret(spec, { siki = false, kaynak = 'openapi', ozet = '' } = {}) {
  const surum = String(spec.openapi ?? spec.swagger ?? '');
  if (!/^3\./.test(surum)) throw new Error(`yalnızca OpenAPI 3.x desteklenir (bulunan: ${surum || 'yok'}); Swagger 2.0'ı önce dönüştür`);
  const bilesenler = spec.components?.schemas ?? {};
  const { sira, dongusel } = sirala(bilesenler);
  const bag = { lazy: dongusel, siki };
  const satirlar = [
    '// OTOMATİK ÜRETİLDİ — elle düzenleme. Ready2Test _shared/tools/openapi-zod.mjs',
    `// Kaynak: ${kaynak} · OpenAPI ${surum} · ${spec.info?.title ?? ''} ${spec.info?.version ?? ''}`.trimEnd(),
    `// Spesifikasyon özeti (sha256): ${ozet}`,
    `// Mod: ${siki ? 'sıkı (belgelenmemiş alan reddedilir)' : 'esnek (belgelenmemiş alana izin verilir)'}`,
    "import { z } from 'zod';",
    '',
  ];
  for (const ad of sira) {
    const t = tanimlayici(ad);
    const ifade = zodIfadesi(bilesenler[ad], { ...bag, lazy: dongusel });
    satirlar.push(dongusel.has(ad) ? `export const ${t}Schema: z.ZodTypeAny = ${ifade};` : `export const ${t}Schema = ${ifade};`);
    satirlar.push(`export type ${t} = z.infer<typeof ${t}Schema>;`);
  }
  satirlar.push('', '/** "METHOD /yol" → HTTP durum kodu ("200", "4XX", "default") → JSON yanıt şeması. */');
  satirlar.push('export const yanitSemalari: Record<string, Record<string, z.ZodTypeAny>> = {');
  for (const [yol, oge] of Object.entries(spec.paths ?? {})) {
    for (const y of YONTEMLER) {
      const islem = oge?.[y];
      if (!islem) continue;
      const kodlar = Object.entries(islem.responses ?? {})
        .map(([kod, yanit]) => [kod, jsonSemasi(yanitCoz(spec, yanit))])
        .filter(([, sema]) => sema);
      if (!kodlar.length) continue;
      satirlar.push(`  ${metin(`${y.toUpperCase()} ${yol}`)}: {`);
      for (const [kod, sema] of kodlar) satirlar.push(`    ${metin(kod)}: ${zodIfadesi(sema, bag)},`);
      satirlar.push('  },');
    }
  }
  satirlar.push('};', '');
  satirlar.push('/** Yanıtın durum koduna karşılık gelen şemayı bulur: tam kod, sonra "2XX" gibi aralık, sonra "default". */');
  satirlar.push('export function yanitSemasi(islem: string, durum: number): z.ZodTypeAny | undefined {');
  satirlar.push('  const kodlar = yanitSemalari[islem];');
  satirlar.push('  if (!kodlar) return undefined;');
  satirlar.push('  return kodlar[String(durum)] ?? kodlar[`${String(durum)[0]}XX`] ?? kodlar.default;');
  satirlar.push('}', '');
  return satirlar.join('\n');
}

async function specOku(yol) {
  const ham = readFileSync(yol, 'utf8');
  if (/\.json$/i.test(yol) || /^\s*\{/.test(ham)) return { ham, spec: JSON.parse(ham) };
  // YAML: hub'ın (cwd) bağımlılıklarından `yaml` paketi.
  const req = createRequire(resolve(process.cwd(), 'package.json'));
  let yaml;
  try { yaml = await import(pathToFileURL(req.resolve('yaml')).href); } catch {
    throw new Error("YAML spesifikasyon için hub'da `yaml` paketi gerekir (npm i -D yaml) ya da spesifikasyonu JSON'a çevir");
  }
  return { ham, spec: (yaml.default ?? yaml).parse(ham) };
}

async function main() {
  const arg = process.argv.slice(2);
  const opt = (n) => (arg.indexOf(n) >= 0 ? arg[arg.indexOf(n) + 1] : undefined);
  const girdi = arg.find((a, i) => !a.startsWith('--') && arg[i - 1] !== '--out');
  const cikti = opt('--out');
  if (!girdi || !cikti) {
    console.error('Kullanım: node openapi-zod.mjs <spec.json|yaml> --out <dosya.ts> [--siki] [--kontrol]');
    process.exit(2);
  }
  const { ham, spec } = await specOku(girdi);
  const ozet = createHash('sha256').update(ham).digest('hex').slice(0, 16);
  const kod = uret(spec, { siki: arg.includes('--siki'), kaynak: girdi.replace(/\\/g, '/').split('/').slice(-2).join('/'), ozet });
  const bilesen = Object.keys(spec.components?.schemas ?? {}).length;
  const islem = (kod.match(/^ {2}"[A-Z]+ /gm) ?? []).length;
  if (arg.includes('--kontrol')) {
    const mevcut = existsSync(cikti) ? readFileSync(cikti, 'utf8').replace(/\r\n/g, '\n') : null;
    if (mevcut === kod) { console.log(`güncel: ${cikti} (${bilesen} şema, ${islem} işlem)`); return; }
    const eski = mevcut?.match(/sha256\): (\w+)/)?.[1] ?? 'yok';
    const neden = !mevcut ? 'dosya yok'
      : eski === ozet ? 'spesifikasyon aynı; üretim seçeneği (--siki) ya da araç sürümü farklı, ya da dosya elle değiştirilmiş'
        : `spesifikasyon değişmiş (dosyadaki özet ${eski}, güncel ${ozet})`;
    console.error(`SAPMA: ${cikti} — ${neden}. Yeniden üret, farkı incele; değişen şemalar senaryoları etkileyebilir.`);
    process.exit(1);
  }
  writeFileSync(cikti, kod);
  console.log(`${cikti} ← ${bilesen} şema, ${islem} işlem (özet ${ozet})`);
}

function dogrudanCalisti() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}

if (dogrudanCalisti()) main().catch((e) => { console.error(`HATA: ${e.message}`); process.exit(2); });
