#!/usr/bin/env node
/**
 * Classifies red tests by test-standards §10 (step 1 of test-heal). No dependencies.
 *
 *   node classify-failures.mjs <results.json> [--json out.json] [--known <hub>/<test_dir>/known-bugs.json]
 *
 * Input: Playwright JSON reporter output (reports/results.json in the hub).
 * For every red test: the failed step (Given/When/Then; "And" takes the previous keyword), class, the locator in
 * the message, the error-context.md path (the page's aria snapshot; on mobile also pageSource, the UI tree XML) and
 * whether it may be healed.
 *
 * Classes and eligibility:
 *   code               compile/runtime error, missing module, undefined function     → candidate
 *   locator-missing    an action (click/fill/...) never found the element            → candidate
 *   locator-ambiguous  strict mode: the locator resolved to several elements         → candidate
 *   locator-suspect    a positive assertion did not find the element; the element
 *                      may have changed or the behaviour broke (message never shown)  → evidence
 *   interaction        element found but hidden/disabled/covered                     → evidence
 *   setup              HTTP/data setup failed in a Given step                        → evidence
 *   assertion          a value/state expectation did not hold (§10 B)                → no
 *   environment        connection refused, DNS, preflight                            → stop
 *   flaky              passed on retry (§11)                                         → no
 *   unknown            none of the above                                             → evidence
 *
 * Known bugs (test-standards §10.1): if the scenario's `@bug:<KEY>` tag, or the `symptom` regex of a
 * `scope: "suite"` record in known-bugs.json, explains a failure, the failure gets `knownBug`. The summary line
 * counts "unmatched" reds; no unmatched red in two consecutive runs meets the definition of done (§7 rule 6).
 * Gherkin keywords are recognised in English and Turkish (gherkin-keys.mjs).
 * Mobile hubs (_shared/mobile.md): "Mobile action failed" → locator-missing, "Mobile expectation failed: element not
 * shown" → locator-suspect, other "Mobile expectation failed" → assertion; an Appium session that cannot start → environment.
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { stepKeyword } from './gherkin-keys.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ANSI = /\x1b\[[0-9;]*m/g;
const clean = (s) => (s ?? '').replace(ANSI, '');

export const ELIGIBILITY = {
  code: 'candidate', 'locator-missing': 'candidate', 'locator-ambiguous': 'candidate',
  'locator-suspect': 'evidence', interaction: 'evidence', setup: 'evidence', unknown: 'evidence',
  assertion: 'no', flaky: 'no', environment: 'stop',
};

/** Extracts the locator expression from an error message. */
export function findLocator(message) {
  const m = clean(message);
  const line = m.match(/^Locator:\s+(.+)$/m) ?? m.match(/waiting for (.+)$/m) ?? m.match(/strict mode violation: (.+?) resolved to/)
    // WebdriverIO / Appium (mobile hubs, _shared/mobile.md §8)
    ?? m.match(/element \("(.+?)"\) still not displayed/) ?? m.match(/with selector "(.+?)" because element wasn't found/);
  return line ? line[1].trim() : null;
}

/** One error message + the keyword of the failed step → class. */
export function classify(message, keyword) {
  const m = clean(message);
  // "ön kontrol" matches the preflight message of hubs scaffolded before 0.27.0.
  if (/ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|net::ERR_|getaddrinfo|socket hang up|preflight|ön kontrol/i.test(m)) return 'environment';
  // Appium could not open a session (no device, no driver, app not installable): the environment, not the test.
  if (/Environment not ready|Could not start a new session|session not created|Could not find a connected Android device|No device connected/i.test(m)) return 'environment';
  // Mobile hubs (templates/mobile): action helpers and waiting assertions name their failure; raw WebdriverIO too.
  if (/Mobile action failed: element not shown/.test(m) || /still not displayed after \d+ms|because element wasn't found/.test(m)) return 'locator-missing';
  if (/Mobile expectation failed: element not shown/.test(m)) return 'locator-suspect';
  if (/Mobile expectation failed:/.test(m)) return keyword === 'Given' ? 'setup' : 'assertion';
  if (/strict mode violation/.test(m)) return 'locator-ambiguous';
  if (/SyntaxError|ReferenceError|is not a function|is not defined|Cannot find module|Cannot read propert|is not a constructor/.test(m)) return 'code';
  const notFound = /element\(s\) not found|<element\(s\) not found>/.test(m);
  const resolved = /resolved to \d+ element|locator resolved to/.test(m);
  const expectation = /expect(\.soft)?\(|toHave|toBe|toEqual|toContain|toMatch/.test(m);
  if (expectation) {
    if (notFound && !resolved) return 'locator-suspect';
    // A Given step is the scenario's setup: an expectation there checks that setup succeeded (e.g. "creating the
    // order returns 201"), not the behaviour under test. Setup failures are classified separately (§10.1).
    return keyword === 'Given' ? 'setup' : 'assertion';
  }
  if (/^(locator|page|frame)\.\w+: Timeout \d+ms exceeded/m.test(m) || /waiting for (get|locator)/.test(m)) {
    if (/not visible|not enabled|not editable|intercepts pointer events|not stable|detached/.test(m)) return 'interaction';
    return resolved ? 'interaction' : 'locator-missing';
  }
  if (keyword === 'Given') return 'setup';
  return 'unknown';
}

// Gherkin keyword → its English form (hubs with scenario_language: tr use Turkish keywords).
export const findKeyword = stepKeyword;

function steps(list) {
  // playwright-bdd steps are test.step titles; "And/But" take the previous main keyword.
  let last = null;
  const out = [];
  const walk = (items) => {
    for (const s of items ?? []) {
      const k = findKeyword(s.title);
      if (k) {
        last = k === 'And' || k === 'But' ? last : k;
        out.push({ title: s.title, keyword: last, error: s.error });
      } else if (s.steps) walk(s.steps);
      else if (s.error) out.push({ title: s.title, keyword: 'hook', error: s.error });
    }
  };
  walk(list);
  return out;
}

/** known-bugs.json → { suite: [{key, symptom: RegExp}] }. Format: [{key, title, scope, symptom?, evidence, code}] */
export function readKnownBugs(records) {
  return {
    suite: (records ?? []).filter((r) => r.scope === 'suite' && r.symptom).map((r) => ({ key: r.key, symptom: new RegExp(r.symptom, 'i') })),
  };
}

/** The known bug that explains a failure: first the scenario's @bug tag, then the symptom of suite-scoped records. */
export function matchKnownBug(failure, tags, known) {
  const bug = (tags ?? []).map((t) => t.replace(/^@/, '')).find((t) => t.startsWith('bug:'));
  if (bug) return bug.slice(4);
  return known?.suite.find((b) => b.symptom.test(failure.message))?.key ?? null;
}

/** results.json object → list of failures. */
export function failures(results, known = null) {
  const list = [];
  const walk = (suite, path) => {
    for (const sub of suite.suites ?? []) walk(sub, sub.title ? [...path, sub.title] : path);
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const last = test.results?.at(-1);
        if (!last) continue;
        const name = [...path, spec.title].filter(Boolean);
        const base = { name: name.slice(1).join(' › '), file: spec.file, line: spec.line, project: test.projectName };
        if (test.status === 'flaky') {
          list.push({ ...base, class: 'flaky', eligibility: ELIGIBILITY.flaky, step: null, locator: null, message: 'passed on retry' });
          continue;
        }
        if (!['failed', 'timedOut', 'interrupted'].includes(last.status)) continue;
        const all = steps(last.steps);
        const failed = all.find((s) => s.error) ?? null;
        const message = clean(failed?.error?.message ?? last.error?.message ?? last.errors?.[0]?.message ?? '');
        const keyword = failed?.keyword ?? null;
        const cls = last.status === 'timedOut' && !message ? 'unknown' : classify(message, keyword);
        const context = (last.attachments ?? []).find((a) => a.name === 'error-context')?.path ?? null;
        // Mobile hubs attach the UI tree as a file (templates/mobile/fixtures.mobile.ts); test-heal reads it.
        const pageSource = (last.attachments ?? []).find((a) => a.name === 'page-source')?.path ?? null;
        const entry = {
          ...base,
          class: cls,
          eligibility: ELIGIBILITY[cls],
          step: failed ? { keyword, title: failed.title } : null,
          // expect.soft: several steps of one scenario may fail; the first is classified, the rest are counted
          extraFailedSteps: Math.max(0, all.filter((s) => s.error).length - 1),
          locator: findLocator(message),
          code: last.error?.location ? `${last.error.location.file}:${last.error.location.line}` : null,
          errorContext: context,
          ...(pageSource ? { pageSource } : {}),
          message: message.split('\n').slice(0, 6).join('\n'),
        };
        entry.knownBug = matchKnownBug({ message }, spec.tags, known);
        list.push(entry);
      }
    }
  };
  walk(results, []);
  // When a test cannot load (syntax, import), Playwright reports the error at the top level.
  for (const e of results.errors ?? []) {
    const message = clean(e.message);
    list.push({ name: '(load)', file: e.location?.file ?? null, class: 'code', eligibility: 'candidate', step: null, locator: null, message: message.split('\n').slice(0, 6).join('\n') });
  }
  return list;
}

/** Groups failures by locator: one UI change often breaks dozens of tests at once. */
export function group(list) {
  const groups = new Map();
  for (const f of list) {
    const key = `${f.class}|${f.locator ?? f.message.split('\n')[0]}`;
    if (!groups.has(key)) groups.set(key, { class: f.class, eligibility: f.eligibility, locator: f.locator, firstMessage: f.message.split('\n')[0], tests: [] });
    groups.get(key).tests.push(f);
  }
  const order = { candidate: 0, evidence: 1, stop: 2, no: 3 };
  return [...groups.values()].sort((a, b) => order[a.eligibility] - order[b.eligibility] || b.tests.length - a.tests.length);
}

function main() {
  const [path, ...args] = process.argv.slice(2);
  if (!path) {
    console.error('Usage: node classify-failures.mjs <results.json> [--json out.json] [--known known-bugs.json]');
    process.exit(2);
  }
  const k = args.indexOf('--known');
  const known = k >= 0 ? readKnownBugs(JSON.parse(readFileSync(args[k + 1], 'utf8'))) : null;
  const list = failures(JSON.parse(readFileSync(path, 'utf8')), known);
  const groups = group(list);
  const j = args.indexOf('--json');
  if (j >= 0) writeFileSync(args[j + 1], JSON.stringify({ failures: list, groups }, null, 2));
  const n = (e) => list.filter((f) => f.eligibility === e).length;
  console.log(`${list.length} failures · heal candidates ${n('candidate')} · needs evidence ${n('evidence')} · to a human (assertion/flaky) ${n('no')} · environment ${n('stop')}`);
  const unmatched = list.filter((f) => !f.knownBug && f.class !== 'flaky');
  console.log(`linked to a known bug ${list.length - unmatched.length - list.filter((f) => f.class === 'flaky').length} · unmatched reds ${unmatched.length}`);
  for (const g of groups) {
    const step = g.tests[0].step ? `${g.tests[0].step.keyword}` : '-';
    console.log(`\n[${g.eligibility}] ${g.class} · ${g.tests.length} tests · step ${step}`);
    console.log(`  ${g.locator ? `locator: ${g.locator}` : g.firstMessage.slice(0, 140)}`);
    for (const t of g.tests.slice(0, 5)) console.log(`  - ${t.name}${t.knownBug ? `  [${t.knownBug}]` : ''}`);
    if (g.tests.length > 5) console.log(`  … +${g.tests.length - 5}`);
  }
  if (n('stop')) process.exitCode = 3;
}

/** Run directly? With a junction/symlink install (~/.claude/skills/_shared) argv[1] is the link path and
 *  import.meta.url the real path; both are resolved to real paths and compared. */
function isMain() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}

if (isMain()) main();
