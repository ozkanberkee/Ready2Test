// node --test _shared/tools/test/traceability.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCatalog, matrix } from '../traceability.mjs';

const FENCE = '```';
const PLAN = [
  '## Kapsam — shop / orders',
  '',
  '### YENİ — orders',
  `${FENCE}gherkin`,
  'Feature: Orders',
  '',
  '  @domain:orders @layer:api @risk:high @kb:orders/rules/r1-cancel-window',
  '  Scenario: An order is cancelled within the window',
  '    Given an order placed now',
  '    When the customer cancels it',
  '    Then the order is cancelled',
  '',
  '  # Otomasyon: otomatik — state change',
  '  @domain:orders @layer:api @risk:high',
  '  @kb:orders/states/illegal:shipped->cancelled',
  '  Scenario Outline: A shipped order cannot be cancelled by <role>',
  '    Given a shipped order',
  '    When <role> cancels it',
  '    Then it is rejected',
  FENCE,
  '',
  'Text between blocks with @kb:orders/rules/not-a-tag is ignored.',
  '',
  `${FENCE}gherkin`,
  '@domain:orders @layer:ui @risk:low',
  'Feature: Order list',
  '  @kb:orders/endpoints/list-orders',
  '  Scenario: The list shows the order',
  '    Then it is listed',
  FENCE,
].join('\n');

test('planCatalog reads the gherkin blocks of a plan: scenario tags, multi-line tags, feature tags', () => {
  const c = planCatalog(PLAN);
  assert.deepEqual(c.scenarios.map((s) => s.title), [
    'An order is cancelled within the window', 'A shipped order cannot be cancelled by <role>', 'The list shows the order',
  ]);
  assert.ok(c.scenarios[1].tags.includes('@kb:orders/states/illegal:shipped->cancelled'));
  assert.ok(c.scenarios[2].tags.includes('@layer:ui'), 'feature-line tags apply to the scenario');
  assert.ok(!c.scenarios.some((s) => s.tags.includes('@kb:orders/rules/not-a-tag')), 'prose outside blocks is ignored');
});

test('a plan catalog gives the same coverage matrix as a catalog of written scenarios', () => {
  const items = [
    { id: 'orders/rules/r1-cancel-window', scope: 'orders' },
    { id: 'orders/states/illegal:shipped->cancelled', scope: 'orders' },
    { id: 'orders/rules/r2-refund', scope: 'orders' },
  ];
  const m = matrix(items, planCatalog(PLAN), { 'orders/rules/r2-refund': 'covered by the payment plan' });
  assert.deepEqual(m.summary, { total: 3, covered: 2, outOfScope: 1, testedInTarget: 0, open: 0 });
  assert.deepEqual(m.orphanTags.map((o) => o.tag), ['@kb:orders/endpoints/list-orders']);
});
