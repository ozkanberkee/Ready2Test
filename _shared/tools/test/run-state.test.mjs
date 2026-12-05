// node --test _shared/tools/test/run-state.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  openRun, transition, decide, approve, checkApproval, createTask, recordResult, validateResult, count, readState, recordSpend,
  RunError, WORKERS, RESULT_STATES, FEEDBACK, MODES,
} from '../run-state.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const hub = () => mkdtempSync(join(tmpdir(), 'nobetci-run-'));
const throwsCode = (fn, code, pattern) => assert.throws(fn, (e) => e instanceof RunError && e.code === code && (!pattern || pattern.test(e.message)));
const writeResult = (dir, path, r) => writeFileSync(join(dir, path), JSON.stringify(r));

/** A run that has passed plan → approval 1 → approval 2. */
function approvedRun() {
  const dir = openRun(hub(), 'PROJ-1', { project: 'shop-api' });
  transition(dir, 'preparing'); transition(dir, 'planning');
  const { task } = createTask(dir, { worker: 'feature-test', mode: 'plan', input: { ticket: 'PROJ-1' } });
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\n- A1\n');
  writeResult(dir, task.result_path, { run: 'PROJ-1', task: 1, worker: 'feature-test', status: 'awaiting-approval', summary: '1 scenario', outputs: { plan: 'plan-v1.md' } });
  recordResult(dir, task.result_path);
  transition(dir, 'awaiting-approval');
  approve(dir, { subject: 'plan-v1.md', stage: 'approval1', decision: 'approve', by: 'human:qa', channel: 'session' });
  approve(dir, { subject: 'plan-v1.md', stage: 'approval2', decision: 'approve', by: 'human:qa', channel: 'session' });
  return dir;
}

test('opening a run creates folders and empty logs; the same run cannot be opened twice', () => {
  const h = hub();
  const dir = openRun(h, 'PROJ-1', { budget: { tokens: 1000 } });
  const s = readState(dir);
  assert.equal(s.state, 'received');
  assert.deepEqual(s.budget, { minutes: 60, tokens: 1000, worker_calls: 10 });
  assert.equal(readFileSync(join(dir, 'decisions.jsonl'), 'utf8'), '');
  throwsCode(() => openRun(h, 'PROJ-1'), 1, /already exists/);
  throwsCode(() => openRun(h, '../escape'), 1, /invalid run name/);
});

test('after approval 2 a run can wait for the environment (R5) without an apply task', () => {
  const dir = approvedRun();
  transition(dir, 'waiting', { reason: 'R5: environment does not run the branch' });
  transition(dir, 'preparing', { reason: 'deploy event' });
  transition(dir, 'applying', { reason: 'R18 ok, R5 ok' });
});

test('the state machine rejects invalid transitions; any state can stop; closed is final except reopen', () => {
  const dir = openRun(hub(), 'K');
  throwsCode(() => transition(dir, 'applying'), 1, /received → applying/);
  transition(dir, 'preparing');
  transition(dir, 'stopped', { reason: 'budget' });
  throwsCode(() => transition(dir, 'planning'), 1);
  transition(dir, 'closed');
  throwsCode(() => transition(dir, 'stopped'), 1, /closed/);
  assert.equal(readState(dir).history.length, 3);
  // Reopen: only to preparing, and only with a reason.
  throwsCode(() => transition(dir, 'preparing'), 1, /--reason/);
  transition(dir, 'preparing', { reason: 'reopen: 57ca3bf→a1b2c3d' });
  assert.equal(readState(dir).state, 'preparing');
});

test('a decision needs a rule id, a rationale and who decided', () => {
  const dir = openRun(hub(), 'K');
  const d = decide(dir, { rule: 'R12', decision: 'route-red', choice: 'human', rationale: 'assertion', by: 'tool', evidence: ['reports/results.json#A4'] });
  assert.equal(d.state, 'received');
  assert.equal(decide(dir, { rule: 'R18', decision: 'plan-current', choice: 'continue', rationale: 'branch unchanged', by: 'tool' }).rule, 'R18');
  assert.equal(decide(dir, { rule: 'R19', decision: 'kb-drift', choice: 'refresh', rationale: 'orders stale', by: 'tool' }).rule, 'R19');
  throwsCode(() => decide(dir, { rule: 'R20', decision: 'x', choice: 'y', rationale: 'z', by: 'tool' }), 1, /R1–R19/);
  throwsCode(() => decide(dir, { rule: 'R1', decision: 'x', choice: 'y', rationale: '', by: 'tool' }), 1, /rationale/);
  throwsCode(() => decide(dir, { rule: 'R1', decision: 'x', choice: 'y', rationale: 'z', by: 'agent' }), 1, /by/);
  assert.equal(readFileSync(join(dir, 'decisions.jsonl'), 'utf8').trim().split('\n').length, 3);
});

test('only a human approves; approval 2 needs approval 1', () => {
  const dir = openRun(hub(), 'K');
  writeFileSync(join(dir, 'plan-v1.md'), 'plan');
  throwsCode(() => approve(dir, { subject: 'plan-v1.md', stage: 'approval1', decision: 'approve', by: 'orchestrator', channel: 'session' }), 1, /human/);
  throwsCode(() => approve(dir, { subject: 'plan-v1.md', stage: 'approval2', decision: 'approve', by: 'human:qa', channel: 'session' }), 1, /approval 1/);
  throwsCode(() => approve(dir, { subject: '../x.md', stage: 'approval1', decision: 'approve', by: 'human:qa', channel: 'session' }), 1, /relative/);
  const a = approve(dir, { subject: 'plan-v1.md', stage: 'approval1', decision: 'approve', by: 'human:qa', channel: 'jira' });
  assert.match(a.digest, /^[0-9a-f]{64}$/);
});

test('an approval is bound to the file digest: invalid if the plan changes or the last decision is reject', () => {
  const dir = approvedRun();
  assert.equal(checkApproval(dir, 'plan-v1.md', 'approval2').valid, true);
  appendFileSync(join(dir, 'plan-v1.md'), '- A2 (unapproved addition)\n');
  assert.match(checkApproval(dir, 'plan-v1.md', 'approval2').reason, /changed/);
  const dir2 = approvedRun();
  approve(dir2, { subject: 'plan-v1.md', stage: 'approval2', decision: 'reject', by: 'human:lead', channel: 'session' });
  assert.match(checkApproval(dir2, 'plan-v1.md', 'approval2').reason, /reject/);
});

test('an apply task needs a valid approval; the plan digest is copied into the task', () => {
  const dir = openRun(hub(), 'K');
  throwsCode(() => createTask(dir, { worker: 'feature-test', mode: 'apply' }), 1, /approved plan/);
  throwsCode(() => createTask(dir, { worker: 'project-onboarding', mode: 'apply' }), 1, /approved plan/);
  writeFileSync(join(dir, 'kb-plan-v1.md'), '- domains/orders/rules.md (to update)\n');
  approve(dir, { subject: 'kb-plan-v1.md', stage: 'approval1', decision: 'approve', by: 'human:qa', channel: 'session' });
  throwsCode(() => createTask(dir, { worker: 'project-onboarding', mode: 'apply', approvedPlan: 'kb-plan-v1.md' }), 1, /no kb-refresh record/);
  throwsCode(() => createTask(dir, { worker: 'hub-audit', mode: 'plan' }), 1, /apply mode only/);
  const ok = approvedRun();
  transition(ok, 'applying');
  const { task } = createTask(ok, { worker: 'feature-test', mode: 'apply', approvedPlan: 'plan-v1.md', limits: { minutes: 25 } });
  assert.equal(task.task, 2);
  assert.equal(task.result_path, 'results/02-feature-test.json');
  assert.deepEqual(task.limits, { fix_rounds: 3, minutes: 25 });
  assert.match(task.approval_digest, /^[0-9a-f]{64}$/);
  throwsCode(() => createTask(ok, { worker: 'hub-audit', mode: 'apply' }), 1, /task is open/);
});

test('a result that breaks the contract is not recorded; a valid one adds its spend to the budget', () => {
  const dir = approvedRun();
  transition(dir, 'applying');
  const { task } = createTask(dir, { worker: 'feature-test', mode: 'apply', approvedPlan: 'plan-v1.md' });
  writeResult(dir, task.result_path, { run: 'PROJ-1', task: 2, worker: 'feature-test', status: 'needs-human', summary: 'x', feedback: [{ type: 'assertion', scenario: 'A4' }] });
  throwsCode(() => recordResult(dir, task.result_path), 1, /expected missing/);
  writeResult(dir, task.result_path, {
    run: 'PROJ-1', task: 2, worker: 'feature-test', status: 'needs-human', summary: '1 red',
    outputs: { written_scenarios: ['A4'] },
    feedback: [{ type: 'assertion', scenario: 'A4', expected: '409', actual: '200', source: 'rules.md#cancel' }],
    spent: { minutes: 18, tokens: 142000 },
  });
  assert.equal(recordResult(dir, task.result_path).status, 'needs-human');
  const s = readState(dir);
  assert.deepEqual(s.spent, { minutes: 18, tokens: 142000, worker_calls: 2 });
  assert.equal(s.tasks[1].result, 'needs-human');
  throwsCode(() => recordResult(dir, task.result_path), 1, /already/);
});

test('validateResult: task mismatch, missing plan, empty needs-human and unknown type are caught', () => {
  const task = { run: 'K', task: 1, worker: 'feature-test', mode: 'apply' };
  const e = validateResult({ run: 'X', task: 1, worker: 'test-heal', status: 'awaiting-approval', summary: 'x', feedback: [{ type: 'why' }] }, task);
  assert.ok(e.some((x) => /run X/.test(x)));
  assert.ok(e.some((x) => /worker test-heal/.test(x)));
  assert.ok(e.some((x) => /only from plan mode/.test(x)));
  assert.ok(e.some((x) => /outputs.plan/.test(x)));
  assert.ok(e.some((x) => /type unknown/.test(x)));
  assert.ok(validateResult({ run: 'K', task: 1, worker: 'feature-test', status: 'needs-human', summary: 'x' }, task).some((x) => /must not be empty/.test(x)));
  assert.deepEqual(validateResult({ run: 'K', task: 1, worker: 'feature-test', status: 'done', summary: 'x' }, task), []);
});

test('no new task once the budget is exhausted (exit code 3)', () => {
  const dir = openRun(hub(), 'K', { budget: { worker_calls: 1 } });
  const { task } = createTask(dir, { worker: 'hub-audit', mode: 'apply' });
  writeResult(dir, task.result_path, { run: 'K', task: 1, worker: 'hub-audit', status: 'done', summary: '3 findings' });
  recordResult(dir, task.result_path);
  throwsCode(() => createTask(dir, { worker: 'hub-audit', mode: 'apply' }), 3, /worker_calls 1\/1/);
});

test('a counter takes its default limit from the policy table; exceeding it exits 3', () => {
  const dir = openRun(hub(), 'K');
  assert.equal(count(dir, 'replan').value, 1);
  assert.equal(count(dir, 'replan').value, 2);
  throwsCode(() => count(dir, 'replan'), 3, /2\/2/);
  assert.equal(count(dir, 'fix_rounds:A4', 1).value, 1);
  throwsCode(() => count(dir, 'fix_rounds:A4', 1), 3);
  assert.equal(count(dir, 'free').limit, null);
});

test('the lists in the schemas match the tool', () => {
  const schema = (name) => JSON.parse(readFileSync(join(here, '..', '..', 'schemas', name), 'utf8'));
  const t = schema('task.schema.json'); const r = schema('result.schema.json');
  assert.deepEqual(t.properties.worker.enum, WORKERS);
  assert.deepEqual(t.properties.mode.enum, MODES);
  assert.deepEqual(r.properties.worker.enum, WORKERS);
  assert.deepEqual(r.properties.status.enum, RESULT_STATES);
  assert.deepEqual(r.properties.feedback.items.properties.type.enum, Object.keys(FEEDBACK));
});

test('CLI: open; invalid transition exits 1, usage 2, budget 3', () => {
  const tool = join(here, '..', 'run-state.mjs');
  const run = (...a) => spawnSync(process.execPath, [tool, ...a], { encoding: 'utf8' });
  const h = hub();
  const opened = run('open', h, 'CLI-1', '--budget', '{"worker_calls":0}');
  assert.equal(opened.status, 0, opened.stderr);
  const dir = opened.stdout.trim();
  assert.equal(run('transition', dir, 'reporting').status, 1);
  assert.equal(run('transition', dir).status, 2);
  assert.equal(run('task', dir, '--worker', 'hub-audit', '--mode', 'apply').status, 3);
  assert.match(run('show', dir).stdout, /CLI-1 · state: received/);
});

test('spend: an orchestrator measurement counts once; refused if the worker reported it', () => {
  const dir = openRun(hub(), 'PROJ-9', { project: 'shop-api' });
  transition(dir, 'preparing'); transition(dir, 'planning');
  const { task } = createTask(dir, { worker: 'feature-test', mode: 'plan' });
  throwsCode(() => recordSpend(dir, 1, { tokens: 10 }), 1, /open/);
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\n');
  writeResult(dir, task.result_path, { run: 'PROJ-9', task: 1, worker: 'feature-test', status: 'awaiting-approval', summary: 'x', outputs: { plan: 'plan-v1.md' } });
  recordResult(dir, task.result_path);
  const h = recordSpend(dir, 1, { tokens: 98000, minutes: 5 });
  assert.deepEqual(h.total, { minutes: 5, tokens: 98000, worker_calls: 1 });
  throwsCode(() => recordSpend(dir, 1, { tokens: 1 }), 1, /already recorded \(orchestrator\)/);
  throwsCode(() => recordSpend(dir, 2, { tokens: 1 }), 1, /no such task/);

  transition(dir, 'awaiting-approval'); transition(dir, 'planning');
  const t2 = createTask(dir, { worker: 'feature-test', mode: 'plan' }).task;
  writeFileSync(join(dir, 'plan-v2.md'), '# Plan\n');
  writeResult(dir, t2.result_path, { run: 'PROJ-9', task: 2, worker: 'feature-test', status: 'awaiting-approval', summary: 'x', outputs: { plan: 'plan-v2.md' }, spent: { tokens: 500 } });
  recordResult(dir, t2.result_path);
  throwsCode(() => recordSpend(dir, 2, { tokens: 1 }), 1, /already recorded \(worker\)/);
  assert.equal(readState(dir).spent.tokens, 98500);
  throwsCode(() => recordSpend(dir, 1, {}), 2);
  throwsCode(() => recordSpend(dir, 1, { usd: -1 }), 2);
  // Dollars may be added later, once; tokens/minutes cannot be written twice.
  assert.equal(recordSpend(dir, 1, { usd: 0.49 }).total.usd, 0.49);
  throwsCode(() => recordSpend(dir, 1, { usd: 0.1 }), 1, /already recorded/);
  assert.equal(recordSpend(dir, 2, { usd: 0.25 }).total.usd, 0.74);
});

test('the approval digest ignores line endings (a CRLF checkout keeps the approval)', () => {
  const dir = openRun(hub(), 'PROJ-8', { project: 'shop-api' });
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\n- A1\n');
  approve(dir, { subject: 'plan-v1.md', stage: 'approval1', decision: 'approve', by: 'human:test', channel: 'session' });
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\r\n- A1\r\n');
  assert.equal(checkApproval(dir, 'plan-v1.md', 'approval1').valid, true);
  writeFileSync(join(dir, 'plan-v1.md'), '# Plan\r\n- A2\r\n');
  assert.equal(checkApproval(dir, 'plan-v1.md', 'approval1').valid, false);

  // Old record: raw byte digest of a CRLF file; in CI the file is checked out as LF.
  const crlf = '# Plan\r\n- B1\r\n';
  const old = createHash('sha256').update(crlf).digest('hex');
  appendFileSync(join(dir, 'approvals.jsonl'), JSON.stringify({ subject: 'plan-v2.md', stage: 'approval2', decision: 'approve', by: 'human:test', channel: 'session', digest: old }) + '\n');
  writeFileSync(join(dir, 'plan-v2.md'), crlf.replace(/\r\n/g, '\n'));
  assert.equal(checkApproval(dir, 'plan-v2.md', 'approval2').valid, true);
});

test('plan-auditor: apply only, needs no approval (it reviews the plan before approval 1); audit_round defaults to 2', () => {
  const dir = openRun(hub(), 'K');
  throwsCode(() => createTask(dir, { worker: 'plan-auditor', mode: 'plan' }), 1, /plan-auditor runs in apply mode only/);
  const { task } = createTask(dir, { worker: 'plan-auditor', mode: 'apply', input: { target: 'plan', plan: 'plan-v1.md', project: 'x', round: 1 } });
  assert.equal(task.worker, 'plan-auditor');
  assert.equal(task.approved_plan, undefined);
  assert.equal(count(dir, 'audit_round').value, 1);
  assert.equal(count(dir, 'audit_round').value, 2);
  throwsCode(() => count(dir, 'audit_round'), 3, /2\/2/);
});
