/**
 * TEMPLATE — nobetci/_shared/templates/visual.ts → <hub>/<test_dir>/lib/support/visual.ts
 * Visual regression (test-standards §15). Installed by the scaffold when `projects.yaml` → `visual` is on.
 *
 * Usage (in the step layer):
 *   await compareScreenshot(page, 'admin-login', { mask: [page.locator('.clock')] });
 *
 * Rules:
 *  - The baseline is produced the first time, or after a deliberate design change, only with the user's approval:
 *    `npm run test:visual -- --update-snapshots`. Updating a baseline to turn a red visual test green is the same as
 *    loosening an assertion (§10 ABSOLUTE BAN) — a human reviews the diff first.
 *  - Baselines depend on the platform (fonts, anti-aliasing). They are compared in the environment they were made in
 *    (the CI image); `snapshotPathTemplate` keeps the platform in the path.
 *  - Changing content (dates, times, ids, run-scoped test data, counters) is masked; a screen that cannot be masked is
 *    not suitable for a visual test.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export async function compareScreenshot(
  page: Page,
  name: string,
  options: { mask?: Locator[]; fullPage?: boolean; maxDiffPixels?: number } = {},
) {
  // Keep the text caret, animations and web font loading from producing diffs.
  await page.evaluate(() => document.fonts?.ready);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: options.fullPage ?? true,
    animations: 'disabled',
    caret: 'hide',
    mask: options.mask ?? [],
    // Strict by default: no pixel tolerance (only Playwright's per-pixel colour threshold). A ratio tolerance
    // (e.g. 1%) forgives thousands of pixels on a full page and misses small shifts; if needed, give a pixel count.
    maxDiffPixels: options.maxDiffPixels ?? Number(process.env.VISUAL_MAX_DIFF_PIXELS ?? 0),
  });
}
