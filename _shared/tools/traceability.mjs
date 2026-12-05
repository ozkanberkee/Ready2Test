#!/usr/bin/env node
/**
 * Traceability matrix: every testable item in the knowledge base → the scenarios that cover it.
 *
 *   node traceability.mjs --kb <target>/knowledge --catalog catalog.json [--out-of-scope <hub>/<test_dir>/kb-out-of-scope.json]
 *        [--out coverage.json]
 *   node traceability.mjs --kb <target>/knowledge --plan runs/<run>/plan-vN.md [--scope <domain>[,<domain>]] …
 *        A plan not yet written as .feature files (plan-auditor): its ```gherkin blocks are the catalog.
 *        --scope limits the inventory to the plan's domains (otherwise every KB item counts).
 *
 * Item inventory (see test-standards §9 `@kb:` and project-onboarding "Precision"):
 *  - domains/<d>/{rules,endpoints,validation,events,workflows,permissions}.md  → every `## heading` is an item
 *  - domains/<d>/states.md   → every `` `a -> b` `` transition; those on "Illegal" lines get the `illegal:` prefix
 *  - ui/<panel>/<area>.md     → every `## screen`;  ui/cross-panel-flows.md → every `## flow`
 *  "Conflicts", "Notes", "Source", "Tags" headings (and their Turkish forms) are not items.
 * Id: `<scope>/<file>/<slug>`; slug = heading, lower case, spaces → '-', anything but letters/digits/-/_/:/./> dropped.
 * Scenario link: the scenario's `@kb:<id>` tag (one scenario may cover several items).
 * Deliberately out of scope: kb-out-of-scope.json = { "<id>": "<reason>" }. A reason starting with
 * "tested-in-target: <file>" means the item is covered by the target repo's own tests and is counted separately.
 *
 * Hubs before 0.27.0: `kb-kapsam-disi.json`, `--kapsam-disi`, the `yasak:` prefix and "hedefte-test:" are still read.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ITEM_FILES = ['rules', 'endpoints', 'validation', 'events', 'workflows', 'permissions'];
const NOT_ITEM = /^(conflicts?|notes|sources?|tags|general|summary|overview|çelişki(ler)?|celiski(ler)?|notlar|kaynak|etiketler|genel|özet|ozet)(\s|:|$)/i;
const TESTED_IN_TARGET = /^(tested-in-target|hedefte-test):/i;
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

export function slug(text) {
  return text
    .replace(/İ/g, 'i').toLowerCase() // the 'tr' locale rule would turn 'API' into 'apı'
    .replace(/`/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}\-_:.>/]/gu, '')
    .replace(/\//g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    // Trailing punctuation (e.g. "## R3 Cancel window.") is not part of the id; a trailing dot in a tag reads as a full stop.
    .replace(/[-.:]+$/, '');
}

function headings(file) {
  return read(file).split('\n')
    .map((l) => l.match(/^##\s+(.+?)\s*$/))
    .filter(Boolean)
    .map((m) => m[1])
    .filter((h) => !NOT_ITEM.test(h));
}

/** List of testable items in the knowledge base. */
export function inventory(kb) {
  const items = [];
  const add = (scope, file, heading, kind, key = slug(heading)) =>
    items.push({ id: `${scope}/${file}/${key}`, scope, file, heading: heading.replace(/`/g, ''), kind });

  const domainRoot = join(kb, 'domains');
  if (existsSync(domainRoot)) {
    for (const d of readdirSync(domainRoot).sort()) {
      if (!statSync(join(domainRoot, d)).isDirectory()) continue;
      for (const name of ITEM_FILES) {
        const p = join(domainRoot, d, `${name}.md`);
        if (existsSync(p)) headings(p).forEach((h) => add(d, name, h, name));
      }
      const st = join(domainRoot, d, 'states.md');
      if (existsSync(st)) {
        const seen = new Set();
        let skipped = false;
        for (const line of read(st).split('\n')) {
          if (/^##\s/.test(line)) skipped = NOT_ITEM.test(line.replace(/^##\s+/, ''));
          if (skipped) continue;
          const illegal = /illegal|yasak/i.test(line);
          for (const m of line.matchAll(/`([\w-]+)\s*->\s*([\w-]+)`/g)) {
            if (m[1] === m[2]) continue; // a "transition" that keeps the state is not an item
            const key = `${illegal ? 'illegal:' : ''}${m[1]}->${m[2]}`;
            if (seen.has(key)) continue;
            seen.add(key);
            add(d, 'states', `${illegal ? 'Illegal: ' : ''}${m[1]} → ${m[2]}`, illegal ? 'illegal-transition' : 'transition', key);
          }
        }
      }
    }
  }
  const uiRoot = join(kb, 'ui');
  if (existsSync(uiRoot)) {
    for (const panel of readdirSync(uiRoot).sort()) {
      const pp = join(uiRoot, panel);
      if (statSync(pp).isDirectory()) {
        for (const name of readdirSync(pp).sort()) {
          if (!name.endsWith('.md') || name === 'index.md') continue;
          headings(join(pp, name)).forEach((h) => add(`ui/${panel}`, name.slice(0, -3), h, 'screen'));
        }
      } else if (panel === 'cross-panel-flows.md') {
        headings(pp).forEach((h) => add('ui', 'cross-panel-flows', h, 'panel-flow'));
      }
    }
  }
  return items;
}

/** Tag id as written before 0.27.0 (`yasak:a->b`) → current id (`illegal:a->b`). */
const normaliseId = (id) => id.replace(/\/yasak:/, '/illegal:');

/** Inventory + catalog → matrix. */
export function matrix(items, catalog, outOfScope = {}) {
  const oos = Object.fromEntries(Object.entries(outOfScope).map(([k, v]) => [normaliseId(k), v]));
  const tags = new Map();
  for (const sc of catalog.scenarios) {
    for (const t of sc.tags.filter((x) => x.startsWith('@kb:'))) {
      const id = normaliseId(t.slice(4));
      if (!tags.has(id)) tags.set(id, []);
      tags.get(id).push(sc.id);
    }
  }
  const ids = new Set(items.map((m) => m.id));
  const rows = items.map((m) => {
    const sc = tags.get(m.id) ?? [];
    const status = sc.length ? 'covered' : oos[m.id] ? 'out-of-scope' : 'open';
    return { ...m, scenarios: sc, status, ...(status === 'out-of-scope' ? { reason: oos[m.id] } : {}) };
  });
  const count = (list) => ({
    total: list.length,
    covered: list.filter((m) => m.status === 'covered').length,
    outOfScope: list.filter((m) => m.status === 'out-of-scope').length,
    // Subset of out of scope: items covered by the target repo's own tests (reason "tested-in-target: <file>").
    testedInTarget: list.filter((m) => m.status === 'out-of-scope' && TESTED_IN_TARGET.test(m.reason ?? '')).length,
    open: list.filter((m) => m.status === 'open').length,
  });
  const scopes = {};
  for (const m of rows) (scopes[m.scope] ??= []).push(m);
  return {
    summary: count(rows),
    scopes: Object.fromEntries(Object.entries(scopes).map(([k, v]) => [k, count(v)])),
    items: rows,
    // A tag pointing at an item no longer in the knowledge base: the KB was regenerated or a heading changed.
    orphanTags: [...tags].filter(([id]) => !ids.has(id)).map(([id, sc]) => ({ tag: `@kb:${id}`, scenarios: sc })),
    extraOutOfScope: Object.keys(oos).filter((id) => !ids.has(id)),
  };
}

/**
 * A plan file (markdown with ```gherkin blocks, test-plan-approval A) → catalog. Feature-line tags apply to every
 * scenario of the block; tag lines directly above a Scenario belong to it. Ids: `plan:<n> <title>`.
 */
export function planCatalog(text) {
  const scenarios = [];
  const blocks = text.replace(/\r\n/g, '\n').match(/```gherkin\n[\s\S]*?```/g) ?? [];
  for (const block of blocks) {
    let featureTags = [];
    let pending = [];
    for (const raw of block.split('\n').slice(1, -1)) {
      const t = raw.trim();
      if (t.startsWith('@')) { pending.push(...t.split(/\s+/).filter((x) => x.startsWith('@'))); continue; }
      if (/^(Feature|Özellik|İşlev):/i.test(t)) { featureTags = pending; pending = []; continue; }
      const m = t.match(/^(Scenario Outline|Scenario Template|Scenario|Example|Senaryo Taslağı|Senaryo):\s*(.*)$/i);
      if (m) {
        scenarios.push({ id: `plan:${scenarios.length + 1} ${m[2]}`, title: m[2], tags: [...featureTags, ...pending] });
        pending = [];
      } else if (t && !t.startsWith('#')) {
        pending = [];
      }
    }
  }
  return { scenarios };
}

function main() {
  const args = process.argv.slice(2);
  const opt = (n) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
  const kb = opt('--kb');
  const catalogPath = opt('--catalog');
  const planPath = opt('--plan');
  const source = catalogPath ?? planPath;
  if (!kb || !source || !existsSync(kb) || !existsSync(source)) {
    console.error('Usage: node traceability.mjs --kb <knowledge> (--catalog catalog.json | --plan plan.md [--scope a,b]) [--out-of-scope file.json] [--out coverage.json]');
    process.exit(2);
  }
  const catalog = catalogPath ? JSON.parse(read(catalogPath)) : planCatalog(read(planPath));
  const scope = (opt('--scope') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const items = inventory(kb).filter((m) => !scope.length || scope.includes(m.scope));
  const oosPath = opt('--out-of-scope') ?? opt('--kapsam-disi');
  const outOfScope = oosPath && existsSync(oosPath) ? JSON.parse(read(oosPath)) : {};
  const meta = existsSync(join(kb, '.meta.json')) ? JSON.parse(read(join(kb, '.meta.json'))) : {};
  const result = {
    generated: new Date().toISOString(),
    kbCommit: meta.sourceCommit ?? meta.kaynakCommit ?? null,
    ...matrix(items, catalog, outOfScope),
  };
  const out = opt('--out') ?? 'coverage.json';
  writeFileSync(out, JSON.stringify(result));
  const s = result.summary;
  const pct = (x) => (x.total ? Math.round(((x.covered + x.outOfScope) / x.total) * 100) : 0);
  console.log(`coverage: ${s.covered}/${s.total} items by scenarios, ${s.outOfScope} deliberately out of scope (${s.testedInTarget} tested in the target repo), ${s.open} open (${pct(s)}%) → ${out}`);
  for (const [k, x] of Object.entries(result.scopes)) console.log(`  ${k.padEnd(24)} ${x.covered}/${x.total}  open ${x.open}`);
  if (result.orphanTags.length) console.warn(`warning: ${result.orphanTags.length} @kb tags have no item in the knowledge base (the KB may have changed)`);
  if (result.extraOutOfScope.length) console.warn(`warning: ${result.extraOutOfScope.length} ids in the out-of-scope list are not in the KB`);
}

/** Run directly? With a junction/symlink install (~/.claude/skills/_shared) argv[1] is the link path and
 *  import.meta.url the real path; both are resolved to the real path and compared. */
function runDirectly() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}

if (runDirectly()) main();
