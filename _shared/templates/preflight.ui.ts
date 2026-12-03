import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
// .env is loaded relative to this file (<test_dir>/lib/support → <test_dir>/.env), not to the cwd.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * TEMPLATE — nobetci/_shared/templates/preflight.ui.ts → <hub>/tests/lib/support/preflight.ts
 * Environment pre-check (Playwright globalSetup) — confirms the environment is ready before the run starts.
 * If it is not, no test runs; a single "Environment not ready" message with a fix comes out
 * (a dropped VPN, a wrong URL or a missing variable should not show up as dozens of red tests).
 * Credentials are already verified by the setup project's first step; this checks the network/environment layer.
 *
 * The only hub-specific part is the HUB block below; the rest of the file is the same in every hub.
 * The result is written to reports/preflight.json. Password/URI values are never written.
 */
const HUB = {
  name: '<hub-name>',
  /** Missing → the run does not start. */
  required: ['TEST_ENV_BASE_URL', 'TEST_USERNAME', 'TEST_PASSWORD'],
  /** Missing → only the related scenarios are skipped as "no data" — a warning, the run goes on. */
  optional: ['TEST_DATABASE_URL'],
  /** Panel addresses whose reachability is checked (env keys); optional ones are checked when set. */
  urls: ['TEST_ENV_BASE_URL'],
  /**
   * Test database check — the same env key as projects.yaml `test_db_env`. Without a test DB `db: null`.
   * driver: 'mongodb' | 'pg' | 'mysql2' | 'mssql' | 'sqlite' — the chosen driver package is installed as a dev
   * dependency (sqlite: a file path; no extra package). Drivers that are not installed are never loaded.
   */
  db: null as { env: string; driver: Driver } | null, // e.g. { env: 'TEST_DATABASE_URL', driver: 'mongodb' }
};

type Driver = 'mongodb' | 'pg' | 'mysql2' | 'mssql' | 'sqlite';

type Check = { name: string; ok: boolean; warn?: boolean; detail: string; fix?: string };

async function reach(key: string): Promise<Check> {
  const url = process.env[key];
  if (!url) return { name: `${key} reachable`, ok: false, detail: 'not set' };
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    const ok = res.status < 500;
    return { name: `${key} reachable`, ok, detail: `${new URL(url).host} → HTTP ${res.status}`, fix: ok ? undefined : 'The panel does not respond; tell the environment owner.' };
  } catch (e) {
    return { name: `${key} reachable`, ok: false, detail: (e as Error).message, fix: 'Check the network/VPN connection and the address.' };
  }
}

/** The package name comes from a variable so that drivers that are not installed do not fail `tsc` type checks either. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (name: string): Promise<any> => import(name);

/** Connects with the chosen driver and sends a cheap ping; the driver package is loaded only here, dynamically. */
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
      try { await c.query('select 1'); return 'connected'; } finally { await c.end().catch(() => {}); }
    }
    case 'mssql': {
      const sql = (await load('mssql')).default;
      const pool = await sql.connect(uri);
      try { await pool.request().query('select 1'); return 'connected'; } finally { await pool.close().catch(() => {}); }
    }
    case 'sqlite': {
      const file = uri.replace(/^(sqlite|file):(\/\/)?/, '');
      if (!fs.existsSync(file)) throw new Error(`file not found: ${path.basename(file)}`);
      return `file: ${path.basename(file)}`;
    }
  }
}

async function database(): Promise<Check | null> {
  if (!HUB.db) return null;
  const { env, driver } = HUB.db;
  const uri = process.env[env];
  if (!uri) return { name: 'Test database', ok: true, warn: true, detail: `${env} not set — scenarios that prepare data are skipped` };
  if (/prod/i.test(uri)) return { name: 'Test database', ok: false, detail: `${env} contains "prod"`, fix: 'Only a test database may be used.' };
  try {
    return { name: 'Test database', ok: true, detail: `connected (${driver}, ${await ping(driver, uri)})` };
  } catch (e) {
    const msg = (e as Error).message.split('\n')[0];
    const notInstalled = /Cannot find (module|package)/i.test(msg);
    return { name: 'Test database', ok: false, detail: msg,
      fix: notInstalled ? `the "${driver}" driver is not installed: npm i -D ${driver}` : `Check the ${env} value and network/VPN access.` };
  }
}

export default async function preflight(): Promise<void> {
  const checks: Check[] = [];
  const missing = HUB.required.filter((k) => !process.env[k]);
  checks.push(missing.length
    ? { name: 'Required variables', ok: false, detail: `missing: ${missing.join(', ')}`, fix: 'Add them to tests/.env (local) or the CI variables; list: tests/.env.example.' }
    : { name: 'Required variables', ok: true, detail: `${HUB.required.length} variables set` });
  const absent = HUB.optional.filter((k) => !process.env[k]);
  if (absent.length) checks.push({ name: 'Optional variables', ok: true, warn: true, detail: `not set (related scenarios are skipped): ${absent.join(', ')}` });
  for (const key of HUB.urls) if (process.env[key] || HUB.required.includes(key)) checks.push(await reach(key));
  const db = await database();
  if (db) checks.push(db);

  const report = { at: new Date().toISOString(), hub: HUB.name, ok: checks.every((c) => c.ok), checks };
  const out = path.resolve(__dirname, '../../reports');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'preflight.json'), JSON.stringify(report, null, 2));

  const lines = checks.map((c) => `  ${c.ok ? (c.warn ? '!' : '✓') : '✗'} ${c.name}: ${c.detail}${!c.ok && c.fix ? `\n      → ${c.fix}` : ''}`);
  console.log(`\nEnvironment pre-check (${HUB.name})\n${lines.join('\n')}\n`);
  if (!report.ok) {
    throw new Error(`Environment not ready — ${checks.filter((c) => !c.ok).length} checks failed; no tests were run (details: reports/preflight.json).`);
  }
}
