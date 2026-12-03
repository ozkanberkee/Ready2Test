#!/usr/bin/env node
/**
 * Scores an evaluation run against the answer key. No dependencies.
 *
 *   node evals/score.mjs --results <hub>/<test_dir>/reports/results.json --key <outside-repo>/key.json
 *        [--run <name>] [--history <outside-repo>/runs.json] [--md score.md] [--json score.json]
 *
 * Answer key (kept OUTSIDE the repo — evals/README rule 1):
 * {
 *   "bugs": [
 *     { "id": "B1", "summary": "...", "match": ["regex", ...], "required": true }
 *   ],
 *   "falseAlarms": [ { "id": "F1", "summary": "...", "match": ["regex", ...] } ]
 * }
 * Match text = scenario title path + step titles + error message (ANSI stripped; patterns are case-insensitive). An item
 * matches when any pattern in its list matches. Patterns should rest on words that describe the behaviour, so that the
 * agent's scenario names need not be guessed (e.g. "100\\.?000", "send.*approval.*(approved)").
 * Keys written before 0.27.0 (hatalar, yanlisAlarmlar, ozet, eslesme, zorunlu) and the flags --sonuc, --anahtar, --kosu,
 * --gecmis are still accepted.
 *
 * Classes:
 *  - found:            at least one test matching the bug is red
 *  - scenario-green:   matching tests exist but all are green (wrong expectation or the bug slipped through)
 *  - missed:           no matching test
 *  - false-alarm:      a red test matching falseAlarms
 *  - unmatched:        a red test matching no item → a human looks: a new real bug or a false alarm?
 *  - flaky:            a test that passed on retry
 * Exit code: 1 if a required bug was not found or there is a false alarm.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const clean = (s) => (s ?? '').replace(/\x1b\[[0-9;]*m/g, '');

/** results.json → [{ name, text, red, flaky }] (the last attempt counts). */
export function tests(results) {
  const list = [];
  const steps = (items, acc = []) => {
    for (const s of items ?? []) {
      acc.push(s.title);
      if (s.error?.message) acc.push(clean(s.error.message));
      steps(s.steps, acc);
    }
    return acc;
  };
  const visit = (suite, path) => {
    for (const child of suite.suites ?? []) visit(child, child.title ? [...path, child.title] : path);
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const last = t.results?.at(-1);
        if (!last || last.status === 'skipped') continue;
        const name = [...path.slice(1), spec.title].join(' › ');
        const text = [name, ...steps(last.steps), clean(last.error?.message)].join('\n');
        list.push({
          name,
          text,
          red: ['failed', 'timedOut', 'interrupted'].includes(last.status),
          flaky: t.status === 'flaky',
        });
      }
    }
  };
  visit(results, []);
  return list;
}

/** Answer key in the current form; Turkish keys from before 0.27.0 are mapped. */
export function normaliseKey(key) {
  const item = (x) => ({ id: x.id, summary: x.summary ?? x.ozet, match: x.match ?? x.eslesme ?? [], required: x.required ?? x.zorunlu });
  return { bugs: (key.bugs ?? key.hatalar ?? []).map(item), falseAlarms: (key.falseAlarms ?? key.yanlisAlarmlar ?? []).map(item) };
}

const matches = (item, t) => item.match.some((k) => new RegExp(k, 'i').test(t.text));

/** Tests + key → score. */
export function score(tl, rawKey) {
  const key = normaliseKey(rawKey);
  const used = new Set();
  const bugs = key.bugs.map((b) => {
    const m = tl.filter((t) => matches(b, t));
    const red = m.filter((t) => t.red);
    red.forEach((t) => used.add(t));
    const status = red.length ? 'found' : m.length ? 'scenario-green' : 'missed';
    return { id: b.id, summary: b.summary, required: b.required !== false, status, redTests: red.map((t) => t.name), greenTests: m.filter((t) => !t.red).length };
  });
  const falseAlarms = [];
  for (const f of key.falseAlarms) {
    for (const t of tl.filter((x) => x.red && !used.has(x) && matches(f, x))) {
      used.add(t);
      falseAlarms.push({ id: f.id, summary: f.summary, test: t.name });
    }
  }
  const unmatched = tl.filter((t) => t.red && !used.has(t)).map((t) => t.name);
  const count = (s) => bugs.filter((b) => b.status === s).length;
  return {
    summary: {
      tests: tl.length,
      red: tl.filter((t) => t.red).length,
      flaky: tl.filter((t) => t.flaky).length,
      found: count('found'),
      bugTotal: bugs.length,
      scenarioGreen: count('scenario-green'),
      missed: count('missed'),
      falseAlarms: falseAlarms.length,
      unmatched: unmatched.length,
    },
    bugs,
    falseAlarms,
    unmatched,
    flakyTests: tl.filter((t) => t.flaky).map((t) => t.name),
  };
}

export function markdown(p, run, previous) {
  const s = p.summary;
  const prev = previous?.summary;
  const diff = (k) => (prev && prev[k] !== undefined ? ` (previous: ${prev[k]})` : '');
  const lines = [
    `# Evaluation — ${run}`,
    '',
    `Found ${s.found}/${s.bugTotal}${diff('found')} · scenario stayed green ${s.scenarioGreen} · missed ${s.missed}${diff('missed')} · ` +
      `false alarms ${s.falseAlarms}${diff('falseAlarms')} · unmatched red ${s.unmatched} · flaky ${s.flaky}${diff('flaky')} · ${s.tests} tests`,
    '',
    '| Bug | Status | Red test |',
    '|---|---|---|',
    ...p.bugs.map((b) => `| ${b.id} ${b.summary} | ${b.status}${b.required ? '' : ' (optional)'} | ${b.redTests.slice(0, 3).join('<br>') || '—'}${b.redTests.length > 3 ? ` (+${b.redTests.length - 3})` : ''} |`),
  ];
  if (p.falseAlarms.length) lines.push('', '## False alarms', ...p.falseAlarms.map((f) => `- ${f.id} ${f.summary}: ${f.test}`));
  if (p.unmatched.length) lines.push('', '## Unmatched reds (a human looks: new bug or false alarm?)', ...p.unmatched.map((a) => `- ${a}`));
  if (p.flakyTests.length) lines.push('', '## Flaky', ...p.flakyTests.map((a) => `- ${a}`));
  return lines.join('\n') + '\n';
}

function main() {
  const args = process.argv.slice(2);
  const opt = (...names) => { for (const n of names) if (args.indexOf(n) >= 0) return args[args.indexOf(n) + 1]; return undefined; };
  const resultsPath = opt('--results', '--sonuc');
  const keyPath = opt('--key', '--anahtar');
  if (!resultsPath || !keyPath || !existsSync(resultsPath) || !existsSync(keyPath)) {
    console.error('Usage: node evals/score.mjs --results results.json --key key.json [--run name] [--history runs.json] [--md f] [--json f]');
    process.exit(2);
  }
  const run = opt('--run', '--kosu') ?? new Date().toISOString().slice(0, 16);
  const p = score(tests(JSON.parse(readFileSync(resultsPath, 'utf8'))), JSON.parse(readFileSync(keyPath, 'utf8')));
  const historyPath = opt('--history', '--gecmis');
  const history = historyPath && existsSync(historyPath) ? JSON.parse(readFileSync(historyPath, 'utf8')) : [];
  const md = markdown(p, run, history.at(-1));
  process.stdout.write(md);
  if (opt('--md')) writeFileSync(opt('--md'), md);
  if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(p, null, 2));
  if (historyPath) writeFileSync(historyPath, JSON.stringify([...history, { run, date: new Date().toISOString(), summary: p.summary }], null, 2));
  if (p.bugs.some((b) => b.required && b.status !== 'found') || p.summary.falseAlarms) process.exitCode = 1;
}

function runDirectly() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}
if (runDirectly()) main();
