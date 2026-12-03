// node --test _shared/tools/test/kb-drift.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { scopeOf, resolveToken, referenceMap, readMeta, classify, isUnrelated, drift } from '../kb-drift.mjs';

test('knowledge paths map to scopes; ADRs are not scopes', () => {
  assert.equal(scopeOf('domains/orders/rules.md'), 'orders');
  assert.equal(scopeOf('ui/admin/products.md'), 'ui/admin');
  assert.equal(scopeOf('ui/cross-panel-flows.md'), 'ui');
  assert.equal(scopeOf('infrastructure/databases.md'), 'infrastructure');
  assert.equal(scopeOf('index.md'), 'index');
  assert.equal(scopeOf('decisions/adr-0001-outbox.md'), null);
});

test('a token names a repo file by full path or by a path-boundary suffix', () => {
  const files = ['src/api/routes.js', 'src/admin/routes.js', 'src/services/order.service.js', 'src/xorder.service.js'];
  assert.deepEqual(resolveToken('src/api/routes.js', files), ['src/api/routes.js']);
  assert.deepEqual(resolveToken('routes.js', files), ['src/api/routes.js', 'src/admin/routes.js']);
  assert.deepEqual(resolveToken('order.service.js', files), ['src/services/order.service.js']);
});

test('references ignore knowledge-internal links and keep `file:symbol` mentions', () => {
  const repo = ['src/services/order.service.js', 'docs/requirements.md', 'knowledge/domains/orders/rules.md'];
  const refs = referenceMap([{ rel: 'domains/orders/endpoints.md', text: 'Rules: `rules.md#r3`. Code `order.service.js:cancel`, source `docs/requirements.md`.' }], repo);
  assert.deepEqual([...refs.get('orders')].sort(), ['docs/requirements.md', 'src/services/order.service.js']);
});

test('.meta.json is read in both key generations (naming.md)', () => {
  assert.deepEqual(readMeta('{"kaynakCommit":"a","kapsam":"kismi: orders","domainler":{"orders":"b"}}'),
    { sourceCommit: 'a', sourceBranch: null, generated: null, scope: 'kismi: orders', domains: { orders: 'b' } });
  assert.equal(readMeta('{"sourceCommit":"c","domains":{}}').sourceCommit, 'c');
  assert.equal(readMeta(null), null);
});

test('unrelated files never make the knowledge base stale', () => {
  for (const f of ['README.md', '.gitlab-ci.yml', '.github/workflows/ci.yml', 'docs/x/README.md', 'LICENSE', 'knowledge/index.md']) assert.ok(isUnrelated(f), f);
  for (const f of ['src/app.js', 'docs/requirements.md', 'package.json']) assert.ok(!isUnrelated(f), f);
});

test('classify: direct, shared (two domains), absorbed by a refreshed scope, unmapped, unknown base', () => {
  const refs = new Map([
    ['orders', new Set(['src/order.js', 'src/states.js'])],
    ['products', new Set(['src/product.js', 'src/states.js', 'src/limits.js'])],
    ['system', new Set(['src/limits.js'])],
    ['identity', new Set(['src/user.js'])],
  ]);
  const bases = new Map([['orders', 'old'], ['products', 'old'], ['system', 'new'], ['identity', 'gone']]);
  const changedByBase = new Map([
    ['old', ['src/order.js', 'src/states.js', 'src/limits.js', 'src/coupon.js', 'README.md']],
    ['new', []],
  ]);
  const r = classify({ refs, bases, changedByBase, behindByBase: new Map([['old', 4]]) });
  assert.equal(r.scopes.orders.status, 'stale');
  assert.deepEqual(r.scopes.orders.direct, ['src/order.js']);
  assert.deepEqual(r.scopes.orders.shared, ['src/states.js']);
  // limits.js changed since products' base, but system (which also names it) was refreshed after the change → check.
  assert.equal(r.scopes.products.status, 'check');
  assert.deepEqual(r.scopes.products.shared, ['src/limits.js', 'src/states.js']);
  assert.equal(r.scopes.system.status, 'current');
  assert.equal(r.scopes.identity.status, 'unknown');
  assert.deepEqual(r.unmapped, ['src/coupon.js']);
  assert.deepEqual(r.unrelated, ['README.md']);
  assert.equal(r.scopes.orders.behind, 4);
});

const sh = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function put(root, rel, text) { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); }

test('drift on a real repo: current after onboarding, stale after a code change, hints from a merged hub run', () => {
  const root = mkdtempSync(join(tmpdir(), 'kb-drift-'));
  try {
    const repo = join(root, 'app');
    mkdirSync(repo);
    sh(repo, 'init', '-q', '-b', 'main');
    sh(repo, 'config', 'user.email', 't@t.invalid'); sh(repo, 'config', 'user.name', 't');
    put(repo, 'src/order.service.js', 'module.exports = {};\n');
    put(repo, 'src/product.service.js', 'module.exports = {};\n');
    sh(repo, 'add', '.'); sh(repo, 'commit', '-q', '-m', 'code');
    const c1 = sh(repo, 'rev-parse', 'HEAD');
    put(repo, 'knowledge/domains/orders/overview.md', '# Orders\n- Service: `src/order.service.js`\n');
    put(repo, 'knowledge/domains/products/overview.md', '# Products\n- Service: `product.service.js`\n');
    put(repo, 'knowledge/.meta.json', JSON.stringify({ sourceCommit: c1, scope: 'full' }));
    sh(repo, 'add', '.'); sh(repo, 'commit', '-q', '-m', 'kb');
    assert.equal(drift(repo, { ref: 'HEAD' }).status, 'current');

    sh(repo, 'switch', '-q', '-c', 'feature/PROJ-1');
    put(repo, 'src/order.service.js', 'module.exports = { cancel() {} };\n');
    put(repo, 'README.md', 'docs\n');
    sh(repo, 'add', '.'); sh(repo, 'commit', '-q', '-m', 'PROJ-1 cancel');
    const branchCommit = sh(repo, 'rev-parse', 'HEAD');
    sh(repo, 'switch', '-q', 'main'); sh(repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'feature/PROJ-1');

    const hub = join(root, 'hub');
    put(hub, 'runs/PROJ-1/state.json', JSON.stringify({ run: 'PROJ-1', project: 'app', input: { branch: 'feature/PROJ-1' } }));
    put(hub, 'runs/PROJ-1/plan-v2.md', '# plan\n');
    put(hub, 'runs/PROJ-1/plan-v10.md', '# plan\n');
    put(hub, 'runs/PROJ-1/results/01-feature-test.json', JSON.stringify({ outputs: { branch_commit: branchCommit }, feedback: [{ type: 'kb-stale', detail: 'orders: cancel missing' }] }));
    put(hub, 'runs/OTHER-2/state.json', JSON.stringify({ run: 'OTHER-2', project: 'other' }));

    const d = drift(repo, { ref: 'main', hub, project: 'app' });
    assert.equal(d.status, 'stale');
    assert.equal(d.scopes.orders.status, 'stale');
    assert.deepEqual(d.scopes.orders.direct, ['src/order.service.js']);
    assert.equal(d.scopes.orders.behind, 1); // the kb commit and the merge commit do not count
    assert.equal(d.scopes.products.status, 'current');
    assert.deepEqual(d.unrelated, ['README.md']);
    assert.deepEqual(d.hints, [{ run: 'PROJ-1', branch: 'feature/PROJ-1', branchCommit, plan: 'runs/PROJ-1/plan-v10.md', kbStale: ['orders: cancel missing'] }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('drift without knowledge/ says so', () => {
  const repo = mkdtempSync(join(tmpdir(), 'kb-drift-empty-'));
  try {
    sh(repo, 'init', '-q', '-b', 'main');
    sh(repo, 'config', 'user.email', 't@t.invalid'); sh(repo, 'config', 'user.name', 't');
    put(repo, 'a.js', '1\n'); sh(repo, 'add', '.'); sh(repo, 'commit', '-q', '-m', 'a');
    assert.equal(drift(repo, { ref: 'HEAD' }).status, 'no-knowledge-base');
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
