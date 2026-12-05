#!/usr/bin/env node
/**
 * Orchestrator run record: state machine, task and result files, decision and approval logs, counters, budget.
 * Contract: _shared/orchestration/contract.md · rules: _shared/orchestration/policy.md. No dependencies.
 *
 *   node run-state.mjs open <hub> <run> [--project <name>] [--input <json>] [--budget <json>]
 *   node run-state.mjs transition <run-dir> <state> [--reason "<text>"]
 *   node run-state.mjs decide <run-dir> --json <json>
 *   node run-state.mjs approve <run-dir> --subject <file|name> --stage <stage> --decision approve|reject --by human:<name> --channel session|jira|github [--note "<text>"]
 *   node run-state.mjs check-approval <run-dir> --subject <file|name> --stage <stage>
 *   node run-state.mjs task <run-dir> --worker <worker> --mode plan|apply [--input <json>] [--approved-plan <file>] [--fix-rounds N] [--minutes N]
 *   node run-state.mjs result <run-dir> <result-path>
 *   node run-state.mjs spend <run-dir> --task <no> [--tokens N] [--minutes N] [--usd N]   (measured by the orchestrator)
 *   node run-state.mjs count <run-dir> <counter> [--limit N]
 *   node run-state.mjs show <run-dir> [--json]
 *
 * A <json> value is inline JSON or @file-path (avoids shell quoting problems).
 * Exit code: 0 ok · 1 validation or invalid transition · 2 usage · 3 limit or budget exhausted (policy R17).
 */
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, appendFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, normalize, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WORKERS = ['project-onboarding', 'feature-test', 'project-test', 'test-heal', 'hub-audit', 'plan-auditor'];
export const MODES = ['plan', 'apply'];
export const RESULT_STATES = ['done', 'awaiting-approval', 'needs-human', 'waiting', 'failed'];
/** Feedback type → required fields. */
export const FEEDBACK = {
  'kb-stale': ['detail'], 'env-mismatch': ['detail'], 'locator-missing': ['scenario', 'detail'], red: ['detail'],
  assertion: ['scenario', 'expected', 'actual'], 'weak-evidence': ['detail'], 'unclear-scope': ['detail'],
  'missing-precondition': ['detail'], budget: ['detail'], suggestion: ['detail'],
};
export const APPROVAL_STAGES = ['approval1', 'approval2', 'repair', 'kb-refresh', 'manual', 'bug', 'quarantine', 'publish'];
export const CHANNELS = ['session', 'jira', 'github'];
/** State machine (policy.md → "Run states"). Every state except the final one may go to `stopped`. */
export const TRANSITIONS = {
  received: ['preparing'],
  preparing: ['waiting', 'planning', 'applying', 'closed'],
  waiting: ['preparing'],
  planning: ['awaiting-approval', 'human-decision', 'waiting'],
  'awaiting-approval': ['planning', 'applying', 'waiting', 'closed'], // waiting: approval 2 given but R18/R5 not ready
  applying: ['triage', 'reporting', 'waiting', 'human-decision'],
  triage: ['applying', 'planning', 'human-decision', 'reporting'],
  'human-decision': ['preparing', 'planning', 'applying', 'reporting', 'closed'],
  reporting: ['awaiting-publish', 'closed'],
  'awaiting-publish': ['closed'],
  stopped: ['preparing', 'closed'],
  closed: ['preparing'], // reopen: an event arrived for a closed run after its branch moved (policy → Triggers)
};
export const DEFAULT_BUDGET = { minutes: 60, tokens: 300000, worker_calls: 10 };
export const DEFAULT_LIMITS = { replan: 2, env_check: 4, precheck_retry: 1, fix_rounds: 3, audit_round: 2 };
/** Approval that must be valid before an `apply` task (worker → stage). */
const REQUIRED_APPROVAL = { 'feature-test': 'approval2', 'project-test': 'approval2', 'test-heal': 'repair', 'project-onboarding': 'kb-refresh' };

export class RunError extends Error {
  constructor(message, code = 1) { super(message); this.code = code; }
}

const RUN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const pad2 = (n) => String(n).padStart(2, '0');
/** Local time as ISO with offset (toISOString gives UTC). */
export function now(d = new Date()) {
  const o = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}${o >= 0 ? '+' : '-'}${pad2(Math.floor(Math.abs(o) / 60))}:${pad2(Math.abs(o) % 60)}`;
}
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
function writeJson(p, data) {
  const tmp = `${p}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  renameSync(tmp, p);
}
const appendLine = (p, data) => appendFileSync(p, JSON.stringify(data) + '\n');
const readLines = (p) => (existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((s) => JSON.parse(s)) : []);
/** Safe path relative to the run folder: no absolute path, no `..`. */
function innerPath(dir, path) {
  if (typeof path !== 'string' || !path || isAbsolute(path) || /^[A-Za-z]:/.test(path) || normalize(path).split(/[\\/]/).includes('..')) {
    throw new RunError(`invalid path (must be relative to the run folder): ${path}`);
  }
  return join(dir, path);
}
/** Digest of an approved file. Line endings are normalized so a CRLF checkout on Windows does not void an approval. */
export const digestOf = (p) => createHash('sha256').update(readFileSync(p, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

export function readState(dir) {
  const p = join(dir, 'state.json');
  if (!existsSync(p)) throw new RunError(`run not found: ${dir}`);
  return readJson(p);
}
const writeState = (dir, s) => { s.updated = now(); writeJson(join(dir, 'state.json'), s); };

export function openRun(hub, run, { project, input = {}, budget = {} } = {}) {
  if (!RUN_NAME.test(run)) throw new RunError(`invalid run name: ${run} (letters, digits, . _ -)`);
  const dir = join(hub, 'runs', run);
  if (existsSync(join(dir, 'state.json'))) throw new RunError(`run already exists: ${dir} — use "orchestrator resume" to continue`);
  for (const sub of ['tasks', 'results']) mkdirSync(join(dir, sub), { recursive: true });
  const t = now();
  writeState(dir, {
    run, ...(project ? { project } : {}), input, state: 'received', opened: t, updated: t, history: [],
    tasks: [], counters: {}, budget: { ...DEFAULT_BUDGET, ...budget }, spent: { minutes: 0, tokens: 0, worker_calls: 0 },
  });
  for (const f of ['decisions.jsonl', 'approvals.jsonl']) if (!existsSync(join(dir, f))) writeFileSync(join(dir, f), '');
  return dir;
}

export function transition(dir, to, { reason } = {}) {
  const s = readState(dir);
  // A closed run can only be reopened (closed → preparing, with a reason); it cannot be stopped.
  const allowed = s.state === 'closed' ? TRANSITIONS.closed : [...TRANSITIONS[s.state], ...(s.state !== 'stopped' ? ['stopped'] : [])];
  if (!(to in TRANSITIONS)) throw new RunError(`unknown state: ${to} (${Object.keys(TRANSITIONS).join(', ')})`);
  if (!allowed.includes(to)) throw new RunError(`invalid transition: ${s.state} → ${to} (allowed: ${allowed.join(', ')}${s.state === 'closed' ? '; the run is closed and can only be reopened' : ''})`);
  if (s.state === 'closed' && !reason) throw new RunError('reopening a closed run needs --reason (e.g. "reopen: 57ca3bf→a1b2c3d")');
  s.history.push({ time: now(), from: s.state, to, ...(reason ? { reason } : {}) });
  s.state = to;
  writeState(dir, s);
  return s;
}

const BY = /^(tool|orchestrator|human:\S+)$/;
export function decide(dir, d) {
  const s = readState(dir);
  const missing = ['rule', 'decision', 'choice', 'rationale', 'by'].filter((k) => typeof d[k] !== 'string' || !d[k].trim());
  if (missing.length) throw new RunError(`decision fields missing: ${missing.join(', ')}`);
  if (!/^R([1-9]|1[0-9])$/.test(d.rule)) throw new RunError(`rule must be R1–R19 (policy.md): ${d.rule}`);
  if (!BY.test(d.by)) throw new RunError(`by: tool | orchestrator | human:<name> — ${d.by}`);
  if (d.evidence !== undefined && !(Array.isArray(d.evidence) && d.evidence.every((x) => typeof x === 'string'))) throw new RunError('evidence must be a list of strings');
  const line = { time: now(), run: s.run, state: s.state, ...d };
  appendLine(join(dir, 'decisions.jsonl'), line);
  return line;
}

export function approve(dir, { subject, stage, decision, by, channel, note }) {
  const s = readState(dir);
  if (!APPROVAL_STAGES.includes(stage)) throw new RunError(`stage: ${APPROVAL_STAGES.join(' | ')} — ${stage}`);
  if (!['approve', 'reject'].includes(decision)) throw new RunError(`decision: approve | reject — ${decision}`);
  if (!/^human:\S+$/.test(by ?? '')) throw new RunError('only a human approves: by must be human:<name> (test-plan-approval, test-heal 4)');
  if (!CHANNELS.includes(channel)) throw new RunError(`channel: ${CHANNELS.join(' | ')} — ${channel}`);
  if (typeof subject !== 'string' || !subject) throw new RunError('subject is required');
  const isFile = /\.(md|json)$/.test(subject);
  const p = isFile ? innerPath(dir, subject) : null;
  if (isFile && !existsSync(p)) throw new RunError(`file to approve does not exist: ${subject}`);
  if (stage === 'approval2' && decision === 'approve' && !readLines(join(dir, 'approvals.jsonl')).some((o) => o.stage === 'approval1' && o.decision === 'approve')) {
    throw new RunError('approval 2 cannot be recorded without an approval 1 in this run (test-plan-approval A → C)');
  }
  const line = { time: now(), run: s.run, subject, stage, decision, by, channel, ...(p ? { digest: digestOf(p) } : {}), ...(note ? { note } : {}) };
  appendLine(join(dir, 'approvals.jsonl'), line);
  return line;
}

/** Is the latest record for this subject and stage an approval, and is the file unchanged since? */
export function checkApproval(dir, subject, stage) {
  const last = readLines(join(dir, 'approvals.jsonl')).filter((o) => o.subject === subject && o.stage === stage).at(-1);
  if (!last) return { valid: false, reason: `no ${stage} record for ${subject}` };
  if (last.decision !== 'approve') return { valid: false, reason: `${subject} ${stage}: last decision is reject (${last.by})` };
  if (last.digest) {
    const p = innerPath(dir, subject);
    if (!existsSync(p)) return { valid: false, reason: `${subject} no longer exists` };
    // Records before 0.26.0 hold the raw byte digest; a CRLF file written on Windows is checked out as LF in CI (Linux).
    // So the digests of both the LF and CRLF forms of the normalized content are accepted.
    const lf = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    const candidates = [lf, lf.replace(/\n/g, '\r\n')].map((m) => createHash('sha256').update(m).digest('hex'));
    if (!candidates.includes(last.digest)) return { valid: false, reason: `${subject} changed after approval; approve again` };
  }
  return { valid: true, digest: last.digest, by: last.by };
}

function checkBudget(s) {
  for (const k of Object.keys(s.budget)) {
    if ((s.spent[k] ?? 0) >= s.budget[k]) throw new RunError(`budget exhausted: ${k} ${s.spent[k]}/${s.budget[k]} (policy R17)`, 3);
  }
}

export function createTask(dir, { worker, mode, input = {}, approvedPlan, limits = {} }) {
  const s = readState(dir);
  if (['closed', 'stopped'].includes(s.state)) throw new RunError(`run is ${s.state}; no new task`);
  if (!WORKERS.includes(worker)) throw new RunError(`worker: ${WORKERS.join(' | ')} — ${worker}`);
  if (!MODES.includes(mode)) throw new RunError(`mode: plan | apply — ${mode}`);
  if (mode === 'plan' && ['hub-audit', 'plan-auditor'].includes(worker)) throw new RunError(`${worker} runs in apply mode only`);
  const open = s.tasks.find((t) => t.result === null);
  if (open) throw new RunError(`a task is open: ${open.file} — record its result first`);
  checkBudget(s);
  const task = {
    run: s.run, task: s.tasks.length + 1, worker, mode, input,
    limits: { fix_rounds: DEFAULT_LIMITS.fix_rounds, ...limits },
  };
  const required = mode === 'apply' ? REQUIRED_APPROVAL[worker] : null;
  if (required) {
    if (!approvedPlan) throw new RunError(`${worker} apply task needs an approved plan (--approved-plan)`);
    const a = checkApproval(dir, approvedPlan, required);
    if (!a.valid) throw new RunError(`plan not approved: ${a.reason}`);
    task.approved_plan = approvedPlan;
    task.approval_digest = a.digest;
  }
  const name = `${pad2(task.task)}-${worker}.json`;
  task.result_path = `results/${name}`;
  task.created = now();
  writeJson(join(dir, 'tasks', name), task);
  s.tasks.push({ no: task.task, worker, mode, file: `tasks/${name}`, result_path: task.result_path, result: null });
  s.spent.worker_calls += 1;
  writeState(dir, s);
  return { path: join(dir, 'tasks', name), task };
}

/** Checks a result against the contract; returns a list of errors (empty when valid). */
export function validateResult(r, task, dir) {
  const e = [];
  if (!r || typeof r !== 'object' || Array.isArray(r)) return ['result must be a JSON object'];
  for (const k of ['run', 'task', 'worker', 'status', 'summary']) if (r[k] === undefined || r[k] === '') e.push(`${k} missing`);
  if (task) {
    if (r.run !== task.run) e.push(`run ${r.run} ≠ task ${task.run}`);
    if (r.task !== task.task) e.push(`task ${r.task} ≠ ${task.task}`);
    if (r.worker !== task.worker) e.push(`worker ${r.worker} ≠ ${task.worker}`);
  }
  if (r.status !== undefined && !RESULT_STATES.includes(r.status)) e.push(`status: ${RESULT_STATES.join(' | ')} — ${r.status}`);
  const fb = r.feedback ?? [];
  if (!Array.isArray(fb)) e.push('feedback must be a list');
  else fb.forEach((f, i) => {
    if (!(f?.type in FEEDBACK)) { e.push(`feedback[${i}].type unknown: ${f?.type}`); return; }
    for (const k of FEEDBACK[f.type]) if (typeof f[k] !== 'string' || !f[k]) e.push(`feedback[${i}] (${f.type}): ${k} missing`);
  });
  const questions = r.questions ?? [];
  if (!Array.isArray(questions) || !questions.every((x) => typeof x === 'string' && x)) e.push('questions must be a list of strings');
  if (r.status === 'needs-human' && !(fb.length || questions.length)) e.push('needs-human: feedback or questions must not be empty');
  if (r.status === 'awaiting-approval') {
    if (task && task.mode !== 'plan') e.push('awaiting-approval is returned only from plan mode');
    if (typeof r.outputs?.plan !== 'string') e.push('awaiting-approval: outputs.plan is required');
    else if (dir) { try { if (!existsSync(innerPath(dir, r.outputs.plan))) e.push(`plan file does not exist: ${r.outputs.plan}`); } catch (err) { e.push(err.message); } }
  }
  const w = r.outputs?.written_scenarios;
  if (w !== undefined && !(Array.isArray(w) && w.every((x) => typeof x === 'string'))) e.push('outputs.written_scenarios must be a list of strings');
  for (const k of ['minutes', 'tokens']) {
    const v = r.spent?.[k];
    if (v !== undefined && (typeof v !== 'number' || v < 0)) e.push(`spent.${k} must be a non-negative number`);
  }
  return e;
}

export function recordResult(dir, path) {
  const s = readState(dir);
  const entry = s.tasks.find((t) => t.result_path === normalize(path).replace(/\\/g, '/'));
  if (!entry) throw new RunError(`not the result_path of any task: ${path}`);
  if (entry.result !== null) throw new RunError(`${path} already recorded (${entry.result})`);
  const p = innerPath(dir, path);
  if (!existsSync(p)) throw new RunError(`result file does not exist: ${path}`);
  let r;
  try { r = readJson(p); } catch (err) { throw new RunError(`result is not JSON: ${err.message}`); }
  const errors = validateResult(r, readJson(join(dir, entry.file)), dir);
  if (errors.length) throw new RunError(`result does not match the contract:\n  - ${errors.join('\n  - ')}`);
  entry.result = r.status;
  if (r.spent && (r.spent.minutes !== undefined || r.spent.tokens !== undefined)) {
    entry.spent = { minutes: r.spent.minutes ?? 0, tokens: r.spent.tokens ?? 0, source: 'worker' };
  }
  s.spent.minutes += r.spent?.minutes ?? 0;
  s.spent.tokens += r.spent?.tokens ?? 0;
  writeState(dir, s);
  return r;
}

/**
 * Records spend measured by the orchestrator (a subagent's tokens and time) on the task and in the budget.
 * Refuses when the worker reported `spent` itself or the task was already measured: spend is never counted twice.
 */
export function recordSpend(dir, no, { tokens, minutes, usd } = {}) {
  for (const [name, v] of [['tokens', tokens], ['minutes', minutes], ['usd', usd]]) {
    if (v !== undefined && !(Number.isFinite(v) && v >= 0)) throw new RunError(`--${name} must be a non-negative number`, 2);
  }
  if (tokens === undefined && minutes === undefined && usd === undefined) throw new RunError('--tokens, --minutes or --usd is required', 2);
  const s = readState(dir);
  const entry = s.tasks.find((t) => t.no === no);
  if (!entry) throw new RunError(`no such task: ${no}`);
  if (entry.result === null) throw new RunError(`task ${no} is open; spend is recorded after its result`);
  const addUsd = (u) => { entry.spent.usd = u; s.spent.usd = Math.round(((s.spent.usd ?? 0) + u) * 1e4) / 1e4; };
  if (entry.spent) {
    // Tokens/minutes are recorded but no dollars: dollars alone may be added (cost.mjs was run afterwards).
    if (usd === undefined || tokens !== undefined || minutes !== undefined || entry.spent.usd !== undefined) {
      throw new RunError(`task ${no} spend already recorded (${entry.spent.source})`);
    }
    addUsd(usd);
  } else {
    entry.spent = { minutes: minutes ?? 0, tokens: tokens ?? 0, source: 'orchestrator' };
    s.spent.minutes += minutes ?? 0;
    s.spent.tokens += tokens ?? 0;
    if (usd !== undefined) addUsd(usd);
  }
  writeState(dir, s);
  return { no, ...entry.spent, total: { ...s.spent } };
}

export function count(dir, name, limit) {
  if (!/^[a-z0-9_:.-]+$/i.test(name)) throw new RunError(`invalid counter name: ${name}`);
  const s = readState(dir);
  const max = limit ?? DEFAULT_LIMITS[name.split(':')[0]];
  const next = (s.counters[name] ?? 0) + 1;
  if (max !== undefined && next > max) throw new RunError(`limit reached: ${name} ${next - 1}/${max} (policy R17)`, 3);
  s.counters[name] = next;
  writeState(dir, s);
  return { name, value: next, limit: max ?? null };
}

export function summary(dir) {
  const s = readState(dir);
  const d = readLines(join(dir, 'decisions.jsonl'));
  const a = readLines(join(dir, 'approvals.jsonl'));
  const b = Object.keys(s.budget).map((k) => `${k} ${s.spent[k] ?? 0}/${s.budget[k]}`).join(' · ') +
    (s.spent.usd !== undefined && s.budget.usd === undefined ? ` · usd ${s.spent.usd}` : '');
  const out = [`${s.run}${s.project ? ` (${s.project})` : ''} · state: ${s.state} · budget: ${b}`];
  for (const t of s.tasks) out.push(`  task ${pad2(t.no)} ${t.worker} [${t.mode}] → ${t.result ?? 'open'}`);
  if (Object.keys(s.counters).length) out.push(`  counters: ${Object.entries(s.counters).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  for (const x of d.slice(-5)) out.push(`  decision ${x.rule}: ${x.decision} → ${x.choice} (${x.by})`);
  for (const x of a.slice(-3)) out.push(`  approval ${x.stage} ${x.subject}: ${x.decision} (${x.by}, ${x.channel})`);
  return out.join('\n');
}

function arg(list, name) {
  const i = list.indexOf(name);
  return i >= 0 ? list[i + 1] : undefined;
}
function jsonArg(value, name) {
  if (value === undefined) return undefined;
  try { return JSON.parse(value.startsWith('@') ? readFileSync(value.slice(1), 'utf8') : value); } catch (e) { throw new RunError(`${name} is not valid JSON: ${e.message}`, 2); }
}
const intArg = (v) => (v === undefined ? undefined : Number.parseInt(v, 10));
const numArg = (v) => (v === undefined ? undefined : Number(v));

function main() {
  const [command, target, ...a] = process.argv.slice(2);
  const usage = () => {
    console.error([
      'Usage: node run-state.mjs <command> …',
      '  open <hub> <run> [--project name] [--input json] [--budget json]',
      '  transition <run-dir> <state> [--reason text]',
      '  decide <run-dir> --json json',
      '  approve <run-dir> --subject s --stage st --decision approve|reject --by human:<name> --channel session|jira|github [--note text]',
      '  check-approval <run-dir> --subject s --stage st',
      '  task <run-dir> --worker w --mode plan|apply [--input json] [--approved-plan file] [--fix-rounds N] [--minutes N]',
      '  result <run-dir> <result-path>',
      '  spend <run-dir> --task <no> [--tokens N] [--minutes N] [--usd N]',
      '  count <run-dir> <counter> [--limit N]',
      '  show <run-dir> [--json]',
      'json: inline JSON or @file. Exit: 0 ok · 1 validation · 2 usage · 3 limit/budget.',
    ].join('\n'));
    process.exit(2);
  };
  if (!command || !target) usage();
  const dir = resolve(target);
  try {
    switch (command) {
      case 'open': {
        if (!a[0]) usage();
        console.log(openRun(dir, a[0], { project: arg(a, '--project'), input: jsonArg(arg(a, '--input'), '--input'), budget: jsonArg(arg(a, '--budget'), '--budget') }));
        break;
      }
      case 'transition': if (!a[0]) usage(); console.log(`state: ${transition(dir, a[0], { reason: arg(a, '--reason') }).state}`); break;
      case 'decide': console.log(JSON.stringify(decide(dir, jsonArg(arg(a, '--json'), '--json') ?? {}))); break;
      case 'approve': console.log(JSON.stringify(approve(dir, { subject: arg(a, '--subject'), stage: arg(a, '--stage'), decision: arg(a, '--decision'), by: arg(a, '--by'), channel: arg(a, '--channel'), note: arg(a, '--note') }))); break;
      case 'check-approval': {
        const r = checkApproval(dir, arg(a, '--subject'), arg(a, '--stage'));
        console.log(r.valid ? `valid (${r.by})` : `invalid: ${r.reason}`);
        if (!r.valid) process.exitCode = 1;
        break;
      }
      case 'task': {
        const limits = Object.fromEntries([['fix_rounds', intArg(arg(a, '--fix-rounds'))], ['minutes', intArg(arg(a, '--minutes'))]].filter(([, v]) => v !== undefined));
        console.log(createTask(dir, { worker: arg(a, '--worker'), mode: arg(a, '--mode'), input: jsonArg(arg(a, '--input'), '--input'), approvedPlan: arg(a, '--approved-plan'), limits }).path);
        break;
      }
      case 'result': { if (!a[0]) usage(); const r = recordResult(dir, a[0]); console.log(`recorded: ${r.worker} → ${r.status} · ${r.summary}`); break; }
      case 'spend': {
        const no = intArg(arg(a, '--task'));
        if (!no) usage();
        const h = recordSpend(dir, no, { tokens: intArg(arg(a, '--tokens')), minutes: numArg(arg(a, '--minutes')), usd: numArg(arg(a, '--usd')) });
        const usd = (x) => (x === undefined ? '' : `, $${x}`);
        console.log(`task ${h.no}: +${h.tokens} tokens, +${h.minutes} min${usd(h.usd)} → total ${h.total.tokens} tokens, ${h.total.minutes} min${usd(h.total.usd)}`);
        break;
      }
      case 'count': { if (!a[0]) usage(); const c = count(dir, a[0], intArg(arg(a, '--limit'))); console.log(`${c.name} = ${c.value}${c.limit !== null ? `/${c.limit}` : ''}`); break; }
      case 'show': console.log(a.includes('--json') ? JSON.stringify(readState(dir), null, 2) : summary(dir)); break;
      default: usage();
    }
  } catch (e) {
    if (!(e instanceof RunError)) throw e;
    console.error(`ERROR: ${e.message}`);
    process.exit(e.code);
  }
}

/** Run directly? (real paths are compared for junction/symlink installs — same as classify-failures.mjs) */
function isMain() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}

if (isMain()) main();
