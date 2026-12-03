/**
 * TEMPLATE — nobetci/_shared/templates/performance.ts → <hub>/<test_dir>/lib/support/performance.ts
 * Performance thresholds (test-standards §16). Installed by the scaffold when `projects.yaml` → `performance` is set.
 *
 * Rules:
 *  - Thresholds come from `projects.yaml` (or env); the test author never invents them. No threshold, no scenario.
 *  - One measurement decides nothing: the request is sent `repeat` times in sequence (default 10), the first warm-up
 *    measurement is dropped, median and p95 are computed; the threshold applies to p95. Measurements are attached to
 *    the test (for trends).
 *  - @performance scenarios are not measured under parallel load: separate command (`npm run test:performance`),
 *    `workers: 1`.
 *  - Only read requests are measured, only in the test environment; this is not a load test (no concurrent users).
 */
import type { Page, TestInfo } from '@playwright/test';

export type Measurement = { samples: number[]; median: number; p95: number; threshold: number };

const percentile = (values: number[], p: number) => {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};

export async function measureDuration(
  name: string,
  work: () => Promise<unknown>,
  threshold: number,
  testInfo: TestInfo,
  repeat = Number(process.env.PERF_REPEAT ?? 10),
): Promise<Measurement> {
  await work(); // warm-up: connection setup, caches — not measured
  const samples: number[] = [];
  for (let i = 0; i < repeat; i++) {
    const t0 = performance.now();
    await work();
    samples.push(Math.round(performance.now() - t0));
  }
  const result = { samples, median: percentile(samples, 50), p95: percentile(samples, 95), threshold };
  await testInfo.attach(`performance-${name}`, { body: JSON.stringify(result), contentType: 'application/json' });
  return result;
}

/** Page load time: Navigation Timing `loadEventEnd` (ms). `open` is the page object's open method (no URL in steps, §4.13). */
export async function pageLoadTime(page: Page, open: () => Promise<unknown>): Promise<number> {
  await open();
  await page.waitForLoadState('load');
  return page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    return Math.round(n.loadEventEnd - n.startTime);
  });
}
