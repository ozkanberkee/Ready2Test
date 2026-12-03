#!/usr/bin/env node
/**
 * Knowledge base drift: which parts of a target repo's knowledge/ are behind the code (kb-freshness.md).
 * Deterministic, read-only, no LLM. Used by the test skills (R4), hub-audit and the CI merge job.
 *
 *   node kb-drift.mjs <target-repo> [--ref <rev>] [--hub <hub> [--project <name>]] [--json <out>] [--check]
 *
 * --ref      code state to compare with (default: origin/<default branch>, else HEAD). The knowledge base is read from
 *            the same ref (git show), so a dirty work tree does not change the answer.
 * --hub      also list the hub runs whose branch is merged into --ref after the knowledge base was written, with
 *            their latest plan and kb-stale feedback (hints for the refresh). --project keeps only that project's runs.
 * --check    exit 1 when a scope is stale or a changed file has no place in the knowledge base.
 *
 * Scopes: domains/<d>/ → "<d>", ui/<panel>/ → "ui/<panel>", ui/*.md → "ui", other top-level folders by name, index.md → "index".
 * A changed code file maps to the scopes whose files name it (`src/x.js`, or a unique suffix like `order.service.js`).
 * A changed file is "direct" for a scope (status "stale") unless another domain also names it, or another scope that names
 * it was refreshed after the change: then it is "shared" (status "check"). ADRs (decisions/) are not scopes.
 * Exit: 0 ok · 1 drift with --check · 2 usage / not a git repo.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const git = (repo, args, { allowFail = false } = {}) => {
  try {
    return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 }).trim();
  } catch (e) {
    if (allowFail) return null;
    throw e;
  }
};

/** Files that never make the knowledge base stale (kb-freshness.md → "Kontrol"). */
const UNRELATED = [
  /(^|\/)\.gitignore$/, /(^|\/)\.gitattributes$/, /(^|\/)\.editorconfig$/, /(^|\/)README[^/]*$/i, /(^|\/)LICEN[CS]E[^/]*$/i,
  /(^|\/)CHANGELOG[^/]*$/i, /(^|\/)CLAUDE\.md$/, /(^|\/)AGENTS\.md$/, /^\.gitlab-ci\.yml$/, /^\.gitlab\//, /^\.github\//,
  /^\.vscode\//, /^\.idea\//, /^graphify-out\//, /^knowledge\//,
];
export const isUnrelated = (f) => UNRELATED.some((re) => re.test(f));

const PATH_TOKEN = /(?<![\w/.@-])((?:[\w.-]+\/)*[\w.-]+\.(?:js|mjs|cjs|ts|tsx|jsx|vue|svelte|ejs|hbs|html|twig|php|py|rb|go|java|kt|cs|cshtml|razor|jsp|erb|sql|json|ya?ml|xml|md|prisma|graphql))(?![\w-])/g;

/** Scope id of a knowledge file path relative to knowledge/. */
export function scopeOf(rel) {
  const parts = rel.split('/');
  if (parts.length === 1) return parts[0] === 'index.md' ? 'index' : null;
  if (parts[0] === 'domains') return parts.length >= 3 ? parts[1] : null;
  if (parts[0] === 'ui') return parts.length >= 3 ? `ui/${parts[1]}` : 'ui';
  if (parts[0] === 'decisions') return null; // ADRs record history; they do not go stale
  return parts[0];
}

/** Repo files a path token names: exact path, or a path ending in /<token>. */
export function resolveToken(token, repoFiles) {
  const t = token.replace(/^\.\//, '');
  const hits = repoFiles.filter((f) => f === t || f.endsWith(`/${t}`));
  return hits;
}

/** scope → Set(repo files it names). kbFiles: [{rel, text}]. */
export function referenceMap(kbFiles, repoFiles) {
  const code = repoFiles.filter((f) => !f.startsWith('knowledge/'));
  const map = new Map();
  for (const { rel, text } of kbFiles) {
    const scope = scopeOf(rel);
    if (!scope) continue;
    if (!map.has(scope)) map.set(scope, new Set());
    for (const m of text.matchAll(PATH_TOKEN)) for (const f of resolveToken(m[1], code)) map.get(scope).add(f);
  }
  return map;
}

const DOMAIN_SCOPES_EXCLUDE = /^(ui|ui\/.*|index|system|api|infrastructure|integrations|decisions)$/;
export const isDomain = (scope) => !DOMAIN_SCOPES_EXCLUDE.test(scope);

/** Reads both key generations of .meta.json (naming.md): sourceCommit/kaynakCommit, domains/domainler. */
export function readMeta(raw) {
  if (!raw) return null;
  const m = JSON.parse(raw);
  return {
    sourceCommit: m.sourceCommit ?? m.kaynakCommit ?? null,
    sourceBranch: m.sourceBranch ?? m.kaynakDal ?? null,
    generated: m.generated ?? m.uretildi ?? null,
    scope: m.scope ?? m.kapsam ?? null,
    domains: m.domains ?? m.domainler ?? {},
  };
}

/**
 * Pure classification, testable without git.
 * changedByBase: Map(base → [files changed in base..ref]); bases: Map(scope → base); refs: Map(scope → Set(files)).
 */
export function classify({ refs, bases, changedByBase, behindByBase = new Map() }) {
  const changedFor = (scope) => {
    const base = bases.get(scope) ?? null;
    return base && changedByBase.has(base) ? new Set(changedByBase.get(base).filter((f) => !isUnrelated(f))) : null;
  };
  const named = new Map(); // file → scopes that name it
  for (const [scope, files] of refs) for (const f of files) (named.get(f) ?? named.set(f, []).get(f)).push(scope);
  const scopes = {};
  const allChanged = new Set();
  for (const files of changedByBase.values()) for (const f of files) if (!isUnrelated(f)) allChanged.add(f);
  for (const [scope, files] of refs) {
    const base = bases.get(scope) ?? null;
    const changed = changedFor(scope);
    if (changed === null) {
      scopes[scope] = { base, status: 'unknown', reason: base ? 'base commit not found in the repo' : 'no source commit', direct: [], shared: [] };
      continue;
    }
    const direct = [], shared = [];
    for (const f of [...changed].sort()) {
      if (!files.has(f)) continue;
      const others = (named.get(f) ?? []).filter((o) => o !== scope);
      // Shared: another domain also names the file, a domain owns it while this is a cross-cutting scope, or another
      // scope that names it was refreshed after the change (the knowledge base already knows it).
      const otherDomain = others.some(isDomain);
      const absorbed = others.some((o) => { const c = changedFor(o); return c !== null && !c.has(f); });
      (otherDomain || absorbed ? shared : direct).push(f);
    }
    const status = direct.length ? 'stale' : shared.length ? 'check' : 'current';
    scopes[scope] = { base, behind: behindByBase.get(base) ?? null, status, direct, shared };
  }
  const unmapped = [...allChanged].filter((f) => !named.has(f)).sort();
  const unrelated = [...new Set([...changedByBase.values()].flat().filter(isUnrelated))].filter((f) => !f.startsWith('knowledge/')).sort();
  return { scopes, unmapped, unrelated };
}

function defaultRef(repo) {
  const head = git(repo, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'], { allowFail: true });
  if (head) return head.replace('refs/remotes/', '');
  for (const b of ['origin/main', 'origin/master']) if (git(repo, ['rev-parse', '--verify', '--quiet', b], { allowFail: true })) return b;
  return 'HEAD';
}

const isAncestor = (repo, a, b) => git(repo, ['merge-base', '--is-ancestor', a, b], { allowFail: true }) !== null;

/** Hub runs whose branch commit is in ref but not in the knowledge base's code state. */
export function runHints(hub, repo, ref, kbBase, project) {
  const runsDir = join(hub, 'runs');
  if (!existsSync(runsDir)) return [];
  const hints = [];
  for (const run of readdirSync(runsDir)) {
    const dir = join(runsDir, run);
    const statePath = join(dir, 'state.json');
    if (!existsSync(statePath)) continue;
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    if (project && state.project && state.project !== project) continue;
    const resultsDir = join(dir, 'results');
    const results = existsSync(resultsDir) ? readdirSync(resultsDir).filter((f) => f.endsWith('.json')).sort() : [];
    let branchCommit = null;
    const kbStale = [];
    for (const f of results) {
      const r = JSON.parse(readFileSync(join(resultsDir, f), 'utf8'));
      if (r.outputs?.branch_commit) branchCommit = r.outputs.branch_commit;
      for (const fb of r.feedback ?? []) if (fb.type === 'kb-stale') kbStale.push(fb.detail);
    }
    if (!branchCommit || git(repo, ['cat-file', '-e', `${branchCommit}^{commit}`], { allowFail: true }) === null) continue;
    if (!isAncestor(repo, branchCommit, ref)) continue;
    if (kbBase && isAncestor(repo, branchCommit, kbBase)) continue;
    const plans = readdirSync(dir).filter((f) => /^plan-v\d+\.md$/.test(f)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    hints.push({ run, branch: state.input?.branch ?? null, branchCommit, plan: plans.length ? `runs/${run}/${plans.at(-1)}` : null, kbStale: [...new Set(kbStale)] });
  }
  return hints;
}

export function drift(repo, { ref, hub, project } = {}) {
  if (git(repo, ['rev-parse', '--git-dir'], { allowFail: true }) === null) throw Object.assign(new Error(`not a git repo: ${repo}`), { code: 2 });
  ref = ref ?? defaultRef(repo);
  const refCommit = git(repo, ['rev-parse', `${ref}^{commit}`]);
  const meta = readMeta(git(repo, ['show', `${refCommit}:knowledge/.meta.json`], { allowFail: true }));
  const tree = git(repo, ['ls-tree', '-r', '--name-only', refCommit]).split('\n').filter(Boolean);
  const kbFiles = tree.filter((f) => f.startsWith('knowledge/') && f.endsWith('.md'))
    .map((f) => ({ rel: f.slice('knowledge/'.length), text: git(repo, ['show', `${refCommit}:${f}`]) }));
  const out = { repo: resolve(repo), ref, refCommit, meta, scopes: {}, unmapped: [], unrelated: [], hints: [] };
  if (!kbFiles.length) return { ...out, status: 'no-knowledge-base' };
  const refs = referenceMap(kbFiles, tree);
  const bases = new Map();
  for (const scope of refs.keys()) bases.set(scope, (isDomain(scope) && meta?.domains?.[scope]) || meta?.sourceCommit || null);
  const changedByBase = new Map(), behindByBase = new Map();
  for (const base of new Set(bases.values())) {
    if (!base || git(repo, ['cat-file', '-e', `${base}^{commit}`], { allowFail: true }) === null) continue;
    changedByBase.set(base, (git(repo, ['diff', '--name-only', `${base}..${refCommit}`]) || '').split('\n').filter(Boolean));
    behindByBase.set(base, Number(git(repo, ['rev-list', '--count', `${base}..${refCommit}`, '--', '.', ':!knowledge', ':!CLAUDE.md'])));
  }
  Object.assign(out, classify({ refs, bases, changedByBase, behindByBase }));
  if (hub) out.hints = runHints(hub, repo, refCommit, meta?.sourceCommit ?? null, project);
  const values = Object.values(out.scopes);
  out.status = !meta ? 'unknown' : values.some((s) => s.status === 'stale') || out.unmapped.length ? 'stale'
    : values.some((s) => s.status === 'check' || s.status === 'unknown') ? 'check' : 'current';
  return out;
}

function report(d) {
  const lines = [];
  const short = (c) => (c ? c.slice(0, 7) : '—');
  lines.push(`Knowledge base drift: ${d.repo} @ ${d.ref} (${short(d.refCommit)}) · status: ${d.status}`);
  if (d.status === 'no-knowledge-base') return `${lines[0]}\nNo knowledge/ at this ref: run project-onboarding.`;
  if (!d.meta) lines.push('No knowledge/.meta.json: the source commit is unknown, drift cannot be measured. Refresh recommended.');
  else lines.push(`Source commit ${short(d.meta.sourceCommit)} · scope ${d.meta.scope ?? '—'}`);
  for (const [scope, s] of Object.entries(d.scopes).sort()) {
    if (s.status === 'current') continue;
    lines.push(`  ${s.status.padEnd(7)} ${scope.padEnd(24)} base ${short(s.base)}${s.behind != null ? ` · ${s.behind} code commits behind` : ''}${s.reason ? ` · ${s.reason}` : ''}`);
    for (const f of s.direct) lines.push(`            changed: ${f}`);
    for (const f of s.shared) lines.push(`            shared:  ${f}`);
  }
  const current = Object.entries(d.scopes).filter(([, s]) => s.status === 'current').map(([k]) => k).sort();
  if (current.length) lines.push(`  current: ${current.join(', ')}`);
  if (d.unmapped.length) lines.push(`  Changed files with no place in the knowledge base (new module or route?):`, ...d.unmapped.map((f) => `    ${f}`));
  if (d.unrelated.length) lines.push(`  Unrelated to the code (ignored): ${d.unrelated.length} file(s)`);
  for (const h of d.hints) lines.push(`  Merged run ${h.run} (${h.branch ?? '?'} @ ${short(h.branchCommit)}): plan ${h.plan ?? '—'}${h.kbStale.length ? ` · kb-stale: ${h.kbStale.length}` : ''}`);
  return lines.join('\n');
}

function main(argv) {
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = argv.find((a, i) => !a.startsWith('--') && !['--ref', '--hub', '--project', '--json'].includes(argv[i - 1]));
  if (!repo || argv.includes('--help')) {
    console.error('Usage: node kb-drift.mjs <target-repo> [--ref <rev>] [--hub <hub> [--project <name>]] [--json <out>] [--check]');
    return 2;
  }
  let d;
  try {
    d = drift(repo, { ref: opt('--ref'), hub: opt('--hub'), project: opt('--project') });
  } catch (e) {
    console.error(e.message.split('\n')[0]);
    return e.code === 2 ? 2 : 2;
  }
  if (opt('--json')) writeFileSync(opt('--json'), `${JSON.stringify(d, null, 2)}\n`);
  console.log(report(d));
  return argv.includes('--check') && (d.status === 'stale' || d.status === 'unknown' || d.status === 'no-knowledge-base') ? 1 : 0;
}

function isMain() {
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}
if (isMain()) process.exitCode = main(process.argv.slice(2));
