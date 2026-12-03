#!/usr/bin/env node
/**
 * Computes the token breakdown and its US dollar equivalent at API list prices from Claude Code transcripts (session or
 * subagent .jsonl) or from `claude -p --output-format json` output. No dependencies.
 *
 *   node cost.mjs <transcript.jsonl|output.json>… [--prices <prices.json>] [--json]
 *
 * - .jsonl: `message.usage` of `type: "assistant"` lines is summed. One message id may appear on several lines
 *   (stream chunks); every message is counted once.
 * - .json (`claude -p` output): `total_cost_usd` is taken as is (Claude Code's own figure).
 *
 * Default price table: ../orchestration/prices.json. A model missing from the table is an error (never a silent $0).
 * Exit: 0 ok · 1 unknown model or unreadable file · 2 usage.
 * The orchestrator records the result with `run-state.mjs spend <run> --task N --usd <total>`.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export class CostError extends Error {
  constructor(message, code = 1) { super(message); this.code = code; }
}

const DEFAULT_PRICES = join(dirname(fileURLToPath(import.meta.url)), '..', 'orchestration', 'prices.json');
const FIELDS = ['input', 'output', 'cache_write_5m', 'cache_write_1h', 'cache_read'];
const round = (x) => Math.round(x * 1e4) / 1e4;

/** Maps a usage object to the price fields. Without a 5m / 1h split all cache writes count as 5m. */
export function fromUsage(u = {}) {
  const write = u.cache_creation_input_tokens ?? 0;
  const oneHour = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return {
    input: u.input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    cache_write_5m: u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? 0) : write - oneHour,
    cache_write_1h: oneHour,
    cache_read: u.cache_read_input_tokens ?? 0,
  };
}

/** Token totals per model from .jsonl lines. */
export function sumTranscript(text) {
  const models = {};
  const seen = new Set();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    const m = d?.message;
    if (d?.type !== 'assistant' || !m?.usage) continue;
    if (m.id) { if (seen.has(m.id)) continue; seen.add(m.id); }
    if (m.model === '<synthetic>') continue;
    const t = (models[m.model] ??= Object.fromEntries(FIELDS.map((a) => [a, 0])));
    const c = fromUsage(m.usage);
    for (const a of FIELDS) t[a] += c[a];
  }
  return models;
}

export function price(models, prices) {
  const rows = [];
  let total = 0;
  for (const [model, t] of Object.entries(models)) {
    const p = prices.models[model];
    if (!p) throw new CostError(`not in the price table: ${model} — add it to prices.json (date: ${prices.date})`);
    const items = Object.fromEntries(FIELDS.map((a) => [a, round((t[a] * p[a]) / 1e6)]));
    const usd = round(Object.values(items).reduce((x, y) => x + y, 0));
    total += usd;
    rows.push({ model, tokens: t, usd_items: items, usd });
  }
  return { models: rows, usd: round(total), price_date: prices.date };
}

export function costOfFile(path, prices) {
  let text;
  try { text = readFileSync(path, 'utf8'); } catch (e) { throw new CostError(`cannot read: ${path} (${e.code ?? e.message})`); }
  if (path.endsWith('.json')) {
    let d;
    try { d = JSON.parse(text); } catch { throw new CostError(`not JSON: ${path}`); }
    if (typeof d.total_cost_usd !== 'number') throw new CostError(`no total_cost_usd: ${path} (is it claude -p --output-format json output?)`);
    return { file: path, source: 'claude-p', usd: round(d.total_cost_usd), models: [] };
  }
  return { file: path, source: 'transcript', ...price(sumTranscript(text), prices) };
}

function main() {
  const a = process.argv.slice(2);
  let i = a.indexOf('--prices');
  if (i < 0) i = a.indexOf('--fiyatlar'); // before 0.27.0
  const pricePath = i >= 0 ? a[i + 1] : DEFAULT_PRICES;
  const json = a.includes('--json');
  const files = a.filter((x, j) => !x.startsWith('--') && !(i >= 0 && j === i + 1));
  if (!files.length || (i >= 0 && !pricePath)) {
    console.error('Usage: node cost.mjs <transcript.jsonl|output.json>… [--prices <prices.json>] [--json]');
    process.exit(2);
  }
  try {
    const prices = JSON.parse(readFileSync(pricePath, 'utf8'));
    const results = files.map((f) => costOfFile(f, prices));
    const usd = round(results.reduce((x, s) => x + s.usd, 0));
    if (json) { console.log(JSON.stringify({ usd, price_date: prices.date, files: results }, null, 2)); return; }
    for (const s of results) {
      console.log(`${s.file}: $${s.usd}${s.source === 'claude-p' ? ' (claude -p total_cost_usd)' : ''}`);
      for (const m of s.models) {
        const t = m.tokens;
        console.log(`  ${m.model}: input ${t.input} · output ${t.output} · cache write ${t.cache_write_5m}+${t.cache_write_1h}(1h) · read ${t.cache_read} → $${m.usd}`);
      }
    }
    console.log(`total: $${usd} (API list price, ${prices.date})`);
  } catch (e) {
    if (e instanceof CostError) { console.error(`ERROR: ${e.message}`); process.exit(e.code); }
    throw e;
  }
}

function runDirectly() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}

if (runDirectly()) main();
