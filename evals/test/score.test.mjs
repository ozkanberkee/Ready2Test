// node --test evals/test/score.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tests, score, markdown } from '../score.mjs';

const spec = (title, status, { testStatus, steps = [], error } = {}) => ({
  title,
  tests: [{
    status: testStatus ?? (status === 'passed' ? 'expected' : 'unexpected'),
    results: [{ status, steps: steps.map((t) => ({ title: t })), ...(error ? { error: { message: error } } : {}) }],
  }],
});
const results = (specs) => ({ suites: [{ title: 'features/x.feature.spec.js', suites: [{ title: 'Products', specs }] }] });

const KEY = {
  bugs: [
    { id: 'B1', summary: 'price limit', match: ['price[^\\n]*100\\.?000'] },
    { id: 'B2', summary: 'send for approval', match: ['approved[^\\n]*sent for approval'] },
    { id: 'B3', summary: 'no test at all', match: ['shipping'] },
    { id: 'U1', summary: 'optional', match: ['ILLEGAL_TRANSITION'], required: false },
  ],
  falseAlarms: [{ id: 'F1', summary: 'product 404 by design', match: ['product is not found'] }],
};

const TL = tests(results([
  spec('Price upper limit 100.000 is accepted', 'failed'),
  spec('An approved product cannot be sent for approval again', 'passed'),
  spec('A hidden product is not found', 'failed'),
  spec('Unknown behaviour', 'failed', { steps: ['Then error'], error: '\x1b[31mexpected 409 ILLEGAL_TRANSITION\x1b[39m' }),
  spec('Unstable', 'passed', { testStatus: 'flaky' }),
  spec('Skipped', 'skipped'),
]));

test('tests: skipped ones drop out; ANSI is stripped, step and error text take part in matching', () => {
  assert.equal(TL.length, 5);
  assert.ok(TL.find((t) => t.name.includes('Unknown')).text.includes('expected 409 ILLEGAL_TRANSITION'));
});

test('score: found / scenario-green / missed; an upper-case pattern matches', () => {
  const p = score(TL, KEY);
  const d = Object.fromEntries(p.bugs.map((b) => [b.id, b.status]));
  assert.deepEqual(d, { B1: 'found', B2: 'scenario-green', B3: 'missed', U1: 'found' });
  assert.equal(p.summary.found, 2);
});

test('score: false alarms are separate; a red matching no item is listed as unmatched', () => {
  const p = score(TL, { ...KEY, bugs: KEY.bugs.filter((b) => b.id !== 'U1') });
  assert.deepEqual(p.falseAlarms.map((f) => f.id), ['F1']);
  assert.deepEqual(p.unmatched, ['Products › Unknown behaviour']);
  assert.equal(p.summary.flaky, 1);
});

test('score: an answer key written before 0.27.0 (Turkish keys) still works', () => {
  const old = { hatalar: [{ id: 'B1', ozet: 'fiyat', eslesme: ['price'], zorunlu: true }], yanlisAlarmlar: [] };
  assert.equal(score(TL, old).bugs[0].status, 'found');
});

test('markdown: comparison with the previous run and the optional mark', () => {
  const p = score(TL, KEY);
  const md = markdown(p, 'r2', { summary: { ...p.summary, found: 1, missed: 2, falseAlarms: 0, flaky: 0 } });
  assert.match(md, /Found 2\/4 \(previous: 1\)/);
  assert.match(md, /found \(optional\)/);
});
