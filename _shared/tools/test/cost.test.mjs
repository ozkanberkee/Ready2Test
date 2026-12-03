// node --test _shared/tools/test/cost.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sumTranscript, price, fromUsage, costOfFile, CostError } from '../cost.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const tool = join(here, '..', 'cost.mjs');
const PRICES = { date: 't', models: { 'claude-opus-5-5': { input: 4, output: 20, cache_write_5m: 5, cache_write_1h: 8, cache_read: 0.2 } } };
const line = (id, model, usage, type = 'assistant') => JSON.stringify({ type, message: { id, model, usage } });

test('transcript: a message id counts once, user lines and the synthetic model are skipped', () => {
  const u = { input_tokens: 10, output_tokens: 1000, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 300,
    cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 200 } };
  const text = [line('m1', 'claude-opus-5-5', u), line('m1', 'claude-opus-5-5', u), line('m2', 'claude-opus-5-5', u, 'user'),
    line('m3', '<synthetic>', u), 'broken line', ''].join('\n');
  const t = sumTranscript(text)['claude-opus-5-5'];
  assert.deepEqual(t, { input: 10, output: 1000, cache_write_5m: 100, cache_write_1h: 200, cache_read: 1_000_000 });
  const p = price({ 'claude-opus-5-5': t }, PRICES);
  // 10×4 + 1000×20 + 100×5 + 200×8 + 1e6×0.2 = 222140 → /1e6
  assert.equal(p.usd, 0.2221);
});

test('without a TTL breakdown all cache writes count as 5 minutes', () => {
  assert.deepEqual(fromUsage({ cache_creation_input_tokens: 50 }), { input: 0, output: 0, cache_write_5m: 50, cache_write_1h: 0, cache_read: 0 });
});

test('an unknown model is an error, never a silent $0', () => {
  assert.throws(() => price({ 'claude-x': { input: 1, output: 0, cache_write_5m: 0, cache_write_1h: 0, cache_read: 0 } }, PRICES), CostError);
});

test('claude -p output via total_cost_usd; CLI total', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nobetci-cost-'));
  const json = join(dir, 'output.json');
  writeFileSync(json, JSON.stringify({ total_cost_usd: 0.66216 }));
  assert.equal(costOfFile(json, PRICES).usd, 0.6622);
  const jsonl = join(dir, 'a.jsonl');
  writeFileSync(jsonl, line('m1', 'claude-opus-5-5', { output_tokens: 50000 }));
  const prices = join(dir, 'p.json');
  writeFileSync(prices, JSON.stringify(PRICES));
  const r = spawnSync(process.execPath, [tool, json, jsonl, '--prices', prices, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).usd, 1.6622);
  assert.equal(spawnSync(process.execPath, [tool], { encoding: 'utf8' }).status, 2);
  writeFileSync(json, '{}');
  assert.equal(spawnSync(process.execPath, [tool, json, '--prices', prices], { encoding: 'utf8' }).status, 1);
});

test('the shipped price table has every field for every model', () => {
  const shipped = JSON.parse(readFileSync(join(here, '..', '..', 'orchestration', 'prices.json'), 'utf8'));
  for (const [model, p] of Object.entries(shipped.models)) {
    assert.deepEqual(Object.keys(p).sort(), ['cache_read', 'cache_write_1h', 'cache_write_5m', 'input', 'output'], model);
  }
});
