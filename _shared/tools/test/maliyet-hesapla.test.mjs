// node --test _shared/tools/test/maliyet-hesapla.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { kayitTopla, fiyatla, usageCevir, dosyaHesapla, MaliyetHatasi } from '../maliyet-hesapla.mjs';

const burasi = dirname(fileURLToPath(import.meta.url));
const arac = join(burasi, '..', 'maliyet-hesapla.mjs');
const FIYAT = { tarih: 't', modeller: { 'claude-opus-5-5': { girdi: 4, cikti: 20, onbellek_yazma_5dk: 5, onbellek_yazma_1sa: 8, onbellek_okuma: 0.2 } } };
const satir = (id, model, usage, type = 'assistant') => JSON.stringify({ type, message: { id, model, usage } });

test('kayıt: mesaj kimliği bir kez sayılır, kullanıcı satırları ve sentetik model atlanır', () => {
  const u = { input_tokens: 10, output_tokens: 1000, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 300,
    cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 200 } };
  const metin = [satir('m1', 'claude-opus-5-5', u), satir('m1', 'claude-opus-5-5', u), satir('m2', 'claude-opus-5-5', u, 'user'),
    satir('m3', '<synthetic>', u), 'bozuk satır', ''].join('\n');
  const t = kayitTopla(metin)['claude-opus-5-5'];
  assert.deepEqual(t, { girdi: 10, cikti: 1000, onbellek_yazma_5dk: 100, onbellek_yazma_1sa: 200, onbellek_okuma: 1_000_000 });
  const f = fiyatla({ 'claude-opus-5-5': t }, FIYAT);
  // 10×4 + 1000×20 + 100×5 + 200×8 + 1e6×0.2 = 222140 → /1e6
  assert.equal(f.usd, 0.2221);
});

test('TTL dökümü yoksa tüm önbellek yazması 5 dk sayılır', () => {
  assert.deepEqual(usageCevir({ cache_creation_input_tokens: 50 }), { girdi: 0, cikti: 0, onbellek_yazma_5dk: 50, onbellek_yazma_1sa: 0, onbellek_okuma: 0 });
});

test('bilinmeyen model hata verir, sessizce 0 $ sayılmaz', () => {
  assert.throws(() => fiyatla({ 'claude-x': { girdi: 1, cikti: 0, onbellek_yazma_5dk: 0, onbellek_yazma_1sa: 0, onbellek_okuma: 0 } }, FIYAT), MaliyetHatasi);
});

test('claude -p çıktısı total_cost_usd ile; CLI toplamı', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nobetci-maliyet-'));
  const json = join(dir, 'cikti.json');
  writeFileSync(json, JSON.stringify({ total_cost_usd: 0.66216 }));
  assert.equal(dosyaHesapla(json, FIYAT).usd, 0.6622);
  const jsonl = join(dir, 'a.jsonl');
  writeFileSync(jsonl, satir('m1', 'claude-opus-5-5', { output_tokens: 50000 }));
  const fiyat = join(dir, 'f.json');
  writeFileSync(fiyat, JSON.stringify(FIYAT));
  const r = spawnSync(process.execPath, [arac, json, jsonl, '--fiyatlar', fiyat, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).usd, 1.6622);
  assert.equal(spawnSync(process.execPath, [arac], { encoding: 'utf8' }).status, 2);
  writeFileSync(json, '{}');
  assert.equal(spawnSync(process.execPath, [arac, json, '--fiyatlar', fiyat], { encoding: 'utf8' }).status, 1);
});
