import { defineConfig, type PlaywrightTestProject } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

/**
 * TEMPLATE — nobetci/_shared/templates/mobile/playwright.config.mobile.ts → <hub>/<test_dir>/playwright.config.ts
 * Mobile hub (_shared/mobile.md §6): a Playwright project per platform, chosen by the @platform tag.
 * - android runs on every OS with an emulator.
 * - ios is defined only on macOS (Xcode + simulator). Elsewhere iOS scenarios are written but not run, and are
 *   reported as "not run: macOS required", never as passed or failed.
 * This file reads no required variable (test-standards §7.2 rule 1): the pre-check reports missing ones.
 */
const testDir = defineBddConfig({
  features: 'features/**/*.feature',
  steps: ['steps/**/*.ts', 'lib/fixtures.ts'],
  missingSteps: 'fail-on-run',
});

const BRANCH_ONLY_TICKETS: string[] = []; // feature-test adds, removed when the branch is merged
function grepInvertFor(include = process.env.INCLUDE_TICKETS ?? '') {
  const inc = new Set(include.split(',').map((s) => s.trim()).filter(Boolean));
  const tickets = BRANCH_ONLY_TICKETS.filter((t) => !inc.has(t)).map((t) => `@ticket:${t}`);
  return new RegExp(['@manual', '@blocked', '@quarantine', ...tickets].join('|'));
}
const ONLY_TICKETS = (process.env.ONLY_TICKETS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
function grepFor(tag: string): RegExp {
  const ticket = ONLY_TICKETS.length ? `(?=.*@ticket:(?:${ONLY_TICKETS.join('|')})(?:\\s|$))` : '';
  return new RegExp(`^${ticket}(?=.*${tag}(?:\\s|$))`);
}

const projects: PlaywrightTestProject[] = [];
// MOBILE_PLATFORMS narrows the run (default on macOS: android,ios; elsewhere: android). Same rule in the pre-check.
const PLATFORMS = (process.env.MOBILE_PLATFORMS || (process.platform === 'darwin' ? 'android,ios' : 'android')).split(',').map((s) => s.trim());
if (PLATFORMS.includes('android')) {
  projects.push({ name: 'android', grep: grepFor('@platform:android'), grepInvert: grepInvertFor() });
}
if (process.platform === 'darwin' && PLATFORMS.includes('ios')) {
  projects.push({ name: 'ios', grep: grepFor('@platform:ios'), grepInvert: grepInvertFor() });
}

export default defineConfig({
  testDir,
  projects,
  // One emulator/simulator, one Appium session at a time. Parallel runs need one device per worker (not in this version).
  workers: 1,
  // No retries: mobile flakiness must stay visible (test-standards §11).
  retries: 0,
  // A scenario includes reinstalling the app (~5–10 s) and UI login (~15 s).
  timeout: 180_000,
  globalSetup: './lib/support/preflight.ts',
  reporter: [['list'], ['json', { outputFile: process.env.HUB_RESULTS_FILE ?? 'reports/results.json' }]],
});
