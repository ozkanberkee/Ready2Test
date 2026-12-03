/**
 * TEMPLATE — nobetci/_shared/templates/a11y.ts → <hub>/<test_dir>/lib/support/a11y.ts
 * Accessibility check (test-standards §14). Installed by the scaffold when `projects.yaml` → `a11y` is on.
 * Dependency: `@axe-core/playwright` (dev dependency).
 *
 * Usage (in the step layer — page objects hold no assertions, §5.4):
 *   const result = await checkAccessibility(page, testInfo, { scope: '#main' });
 *   expect(result.blocking, summarise(result.blocking)).toEqual([]);
 *
 * Rules:
 *  - Only impacts at or above `threshold` (default: serious → serious + critical) fail the test; lower impacts are
 *    added to the report (a testInfo attachment) and do not turn it red.
 *  - Exceptions only through `<test_dir>/a11y-exceptions.json`: { "<rule-id>": { "selector": "<css>", "reason": "…",
 *    "approved_by": "<name>", "date": "YYYY-MM-DD" } }. An exception without a selector (turning a rule off entirely) is
 *    not accepted.
 *  - The page state after an interaction (an open modal, an error message) can be checked separately; the check is
 *    always made in the screen state the scenario shows.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';

type Impact = 'minor' | 'moderate' | 'serious' | 'critical';
const ORDER: Impact[] = ['minor', 'moderate', 'serious', 'critical'];

export type Violation = { rule: string; impact: Impact; description: string; help: string; nodes: string[] };
export type A11yResult = { blocking: Violation[]; other: Violation[]; exceptionsApplied: string[] };

type Exception = { selector: string; reason: string; approved_by: string; date: string };
const exceptionFile = path.resolve(__dirname, '../../a11y-exceptions.json');

function exceptions(): Record<string, Exception> {
  if (!fs.existsSync(exceptionFile)) return {};
  const raw = JSON.parse(fs.readFileSync(exceptionFile, 'utf8')) as Record<string, Exception>;
  for (const [rule, ex] of Object.entries(raw)) {
    if (!ex.selector || !ex.reason || !ex.approved_by) {
      throw new Error(`a11y-exceptions.json: "${rule}" needs selector, reason and approved_by`);
    }
  }
  return raw;
}

export async function checkAccessibility(
  page: Page,
  testInfo: TestInfo,
  options: { scope?: string; tags?: string[]; threshold?: Impact } = {},
): Promise<A11yResult> {
  const threshold = options.threshold ?? (process.env.A11Y_THRESHOLD as Impact | undefined) ?? 'serious';
  const ex = exceptions();
  let builder = new AxeBuilder({ page }).withTags(options.tags ?? ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (options.scope) builder = builder.include(options.scope);
  for (const e of Object.values(ex)) builder = builder.exclude(e.selector);
  const axe = await builder.analyze();

  const violations: Violation[] = axe.violations.map((v) => ({
    rule: v.id,
    impact: (v.impact ?? 'minor') as Impact,
    description: v.description,
    help: v.helpUrl,
    nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 10),
  }));
  const blocks = (v: Violation) => ORDER.indexOf(v.impact) >= ORDER.indexOf(threshold);
  const report: A11yResult = {
    blocking: violations.filter(blocks),
    other: violations.filter((v) => !blocks(v)),
    exceptionsApplied: Object.keys(ex),
  };
  await testInfo.attach('a11y', { body: JSON.stringify({ url: page.url(), threshold, ...report }, null, 2), contentType: 'application/json' });
  return report;
}

/** Assertion message: rule, impact and the first nodes — so a red test says what to fix. */
export function summarise(violations: Violation[]): string {
  if (!violations.length) return 'no accessibility violations';
  return violations.map((v) => `${v.impact} ${v.rule}: ${v.description} → ${v.nodes.slice(0, 3).join(', ')}`).join('\n');
}
