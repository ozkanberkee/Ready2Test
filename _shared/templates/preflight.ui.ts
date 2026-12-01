import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
// .env cwd'ye göre değil, bu dosyanın yerine göre (<test_dir>/lib/support → <test_dir>/.env) yüklenir.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * ŞABLON — Ready2Test/_shared/templates/preflight.ui.ts → <hub>/tests/lib/support/preflight.ts
 * Ortam ön kontrolü (Playwright globalSetup) — koşu başlamadan ortamın hazır olduğunu doğrular.
 * Hazır değilse testler hiç koşmaz; tek bir "Ortam hazır değil" mesajı ve düzeltme önerisi çıkar
 * (VPN kopması, yanlış URL, eksik değişken onlarca kırmızı test olarak görünmesin).
 * Giriş bilgilerinin doğruluğunu setup projesi zaten ilk adımda doğrular; burada ağ/ortam katmanı kontrol edilir.
 *
 * Hub'a özel kısım yalnızca aşağıdaki HUB bloğudur; dosyanın geri kalanı hub'lar arasında aynıdır.
 * Sonuç reports/preflight.json'a yazılır. Şifre/URI değerleri asla yazılmaz.
 */
const HUB = {
  name: '<hub-adı>',
  /** Eksikse koşu başlamaz. */
  required: ['TEST_ENV_BASE_URL', 'TEST_USERNAME', 'TEST_PASSWORD'],
  /** Eksikse yalnızca ilgili senaryolar "veri yok" olarak atlanır — uyarı verilir, koşu durmaz. */
  optional: ['TEST_DATABASE_URL'],
  /** Erişimi kontrol edilecek panel adresleri (env anahtarı); opsiyonel olanlar tanımlıysa kontrol edilir. */
  urls: ['TEST_ENV_BASE_URL'],
  /**
   * Test veritabanı kontrolü — projects.yaml `test_db_env` ile aynı env anahtarı. Test DB yoksa `db: null`.
   * driver: 'mongodb' | 'pg' | 'mysql2' | 'mssql' | 'sqlite' — seçilen sürücü paketi dev dependency olarak kurulur
   * (sqlite: dosya yolu; ek paket gerekmez). Kurulmayan sürücüler hiç yüklenmez.
   */
  db: null as { env: string; driver: Driver } | null, // ör. { env: 'TEST_DATABASE_URL', driver: 'mongodb' }
};

type Driver = 'mongodb' | 'pg' | 'mysql2' | 'mssql' | 'sqlite';

type Check = { name: string; ok: boolean; warn?: boolean; detail: string; fix?: string };

async function reach(key: string): Promise<Check> {
  const url = process.env[key];
  if (!url) return { name: `${key} erişimi`, ok: false, detail: 'tanımlı değil' };
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    const ok = res.status < 500;
    return { name: `${key} erişimi`, ok, detail: `${new URL(url).host} → HTTP ${res.status}`, fix: ok ? undefined : 'Panel yanıt vermiyor; ortam sorumlusuna bildirin.' };
  } catch (e) {
    return { name: `${key} erişimi`, ok: false, detail: (e as Error).message, fix: 'Ağ/VPN bağlantısını ve adresi kontrol edin.' };
  }
}

/** Paket adı değişkenden verilir ki kurulu olmayan sürücüler `tsc` tip kontrolünde de hata üretmesin. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (name: string): Promise<any> => import(name);

/** Seçilen sürücüyle bağlanıp ucuz bir ping atar; sürücü paketi yalnızca burada, dinamik olarak yüklenir. */
async function ping(driver: Driver, uri: string): Promise<string> {
  switch (driver) {
    case 'mongodb': {
      const { MongoClient } = await load('mongodb');
      const c = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
      try { await c.connect(); await c.db().command({ ping: 1 }); return `db: ${c.db().databaseName}`; } finally { await c.close().catch(() => {}); }
    }
    case 'pg': {
      const { Client } = (await load('pg')).default;
      const c = new Client({ connectionString: uri, connectionTimeoutMillis: 15_000 });
      try { await c.connect(); await c.query('select 1'); return `db: ${c.database}`; } finally { await c.end().catch(() => {}); }
    }
    case 'mysql2': {
      const mysql = await load('mysql2/promise');
      const c = await mysql.createConnection({ uri, connectTimeout: 15_000 });
      try { await c.query('select 1'); return 'bağlandı'; } finally { await c.end().catch(() => {}); }
    }
    case 'mssql': {
      const sql = (await load('mssql')).default;
      const pool = await sql.connect(uri);
      try { await pool.request().query('select 1'); return 'bağlandı'; } finally { await pool.close().catch(() => {}); }
    }
    case 'sqlite': {
      const file = uri.replace(/^(sqlite|file):(\/\/)?/, '');
      if (!fs.existsSync(file)) throw new Error(`dosya yok: ${path.basename(file)}`);
      return `dosya: ${path.basename(file)}`;
    }
  }
}

async function database(): Promise<Check | null> {
  if (!HUB.db) return null;
  const { env, driver } = HUB.db;
  const uri = process.env[env];
  if (!uri) return { name: 'Test veritabanı', ok: true, warn: true, detail: `${env} yok — veri hazırlayan senaryolar atlanır` };
  if (/prod/i.test(uri)) return { name: 'Test veritabanı', ok: false, detail: `${env} "prod" içeriyor`, fix: 'Yalnızca test veritabanı kullanılabilir.' };
  try {
    return { name: 'Test veritabanı', ok: true, detail: `bağlandı (${driver}, ${await ping(driver, uri)})` };
  } catch (e) {
    const msg = (e as Error).message.split('\n')[0];
    const notInstalled = /Cannot find (module|package)/i.test(msg);
    return { name: 'Test veritabanı', ok: false, detail: msg,
      fix: notInstalled ? `"${driver}" sürücüsü kurulu değil: npm i -D ${driver}` : `${env} değerini ve ağ/VPN erişimini kontrol edin.` };
  }
}

export default async function preflight(): Promise<void> {
  const checks: Check[] = [];
  const missing = HUB.required.filter((k) => !process.env[k]);
  checks.push(missing.length
    ? { name: 'Zorunlu değişkenler', ok: false, detail: `eksik: ${missing.join(', ')}`, fix: 'tests/.env (yerel) ya da CI değişkenlerine ekleyin; liste: tests/.env.example.' }
    : { name: 'Zorunlu değişkenler', ok: true, detail: `${HUB.required.length} değişken tanımlı` });
  const absent = HUB.optional.filter((k) => !process.env[k]);
  if (absent.length) checks.push({ name: 'Opsiyonel değişkenler', ok: true, warn: true, detail: `tanımsız (ilgili senaryolar atlanır): ${absent.join(', ')}` });
  for (const key of HUB.urls) if (process.env[key] || HUB.required.includes(key)) checks.push(await reach(key));
  const db = await database();
  if (db) checks.push(db);

  const report = { at: new Date().toISOString(), hub: HUB.name, ok: checks.every((c) => c.ok), checks };
  const out = path.resolve(__dirname, '../../reports');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'preflight.json'), JSON.stringify(report, null, 2));

  const lines = checks.map((c) => `  ${c.ok ? (c.warn ? '!' : '✓') : '✗'} ${c.name}: ${c.detail}${!c.ok && c.fix ? `\n      → ${c.fix}` : ''}`);
  console.log(`\nOrtam ön kontrolü (${HUB.name})\n${lines.join('\n')}\n`);
  if (!report.ok) {
    throw new Error(`Ortam hazır değil — ${checks.filter((c) => !c.ok).length} kontrol başarısız; testler koşulmadı (ayrıntı: reports/preflight.json).`);
  }
}
