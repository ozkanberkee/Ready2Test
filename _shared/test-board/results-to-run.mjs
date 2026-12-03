#!/usr/bin/env node
/**
 * Turns a Playwright JSON report into one "run" document for the board (see _shared/test-board.md).
 * The output is given to the board's `runs` collection with ArtifactData `set` as `file_path`.
 * The same matching logic also lives inside the board page (when a report file is dropped on it).
 *
 * Usage:
 *   node results-to-run.mjs <catalog.json> <playwright-results.json> [--label "test env"] [--out run.json]
 *        [--shots-out shots.json] [--shot-urls urls.json]
 *
 * Screenshots (when run with PW_SCREENSHOT=on):
 *   --shots-out shots.json  writes the local path of each scenario's last screenshot: {<scenarioId>: <png path>}
 *   --shot-urls urls.json   puts uploaded image URLs on the run (`img` in the result). The key may be the scenario id
 *                           or the png path: {<scenarioId | png path>: "/_blob/<id>"}
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Most curls shown per scenario on the board (the last ones — the failing request is usually last). */
const MAX_CURLS = 8;

export function buildRun(catalog, report, label, shotUrls = {}, shotsOut = null) {
  const byPw = new Map(catalog.scenarios.map((s) => [s.pw, s]));
  const norm = (f) => {
    const i = f.replace(/\\/g, '/').indexOf('features/');
    return i >= 0 ? f.replace(/\\/g, '/').slice(i) : f;
  };
  const flat = (steps, acc = []) => {
    for (const s of steps ?? []) {
      acc.push(s);
      flat(s.steps, acc);
    }
    return acc;
  };
  const rank = { f: 3, s: 1, p: 2 };
  const results = {};
  const visit = (suite) => {
    for (const spec of suite.specs ?? []) {
      const sc = byPw.get(`${norm(spec.file)}:${spec.line}`);
      if (!sc) continue;
      for (const t of spec.tests ?? []) {
        const r = t.results?.[t.results.length - 1];
        if (!r) continue;
        const skipWhy = (t.annotations ?? []).find((a) => a.type === 'skip')?.description;
        const all = flat(r.steps);
        let ptr = 0;
        const st = sc.steps.map((text) => {
          if (r.status === 'skipped') return 's';
          const idx = all.findIndex((x, i) => i >= ptr && x.title === text);
          if (idx < 0) return 's';
          ptr = idx + 1;
          return all[idx].error ? 'f' : 'p';
        });
        const status = r.status === 'skipped' ? 'skipped' : r.status === 'passed' ? 'passed' : 'failed';
        if (status === 'failed' && !st.includes('f')) {
          const firstSkip = st.indexOf('s');
          if (firstSkip >= 0) st[firstSkip] = 'f';
        }
        const shot = [...(r.attachments ?? [])].reverse().find((a) => a.path && /^image\//.test(a.contentType ?? ''))?.path;
        const img = shotUrls[sc.id] ?? (shot ? shotUrls[shot] : undefined);
        // API scenarios: requests the test code attached under the name "curl" (tokens as placeholders) become the board's "Request (curl)" block.
        const curls = (r.attachments ?? [])
          .filter((a) => a.name === 'curl' && a.body)
          .map((a) => Buffer.from(a.body, 'base64').toString('utf8'));
        const req = curls.length
          ? {
              curl: (curls.length > MAX_CURLS ? curls.slice(-MAX_CURLS) : curls)
                .map((c, i, arr) => (arr.length > 1 ? `# ${i + 1}/${arr.length}\n${c}` : c))
                .join('\n\n'),
              note: `${curls.length > MAX_CURLS ? `Showing the last ${MAX_CURLS} requests (${curls.length} in total). ` : ''}Replace the <…_TOKEN> placeholders with your own environment values.`,
            }
          : null;
        const prev = results[sc.id];
        // Passed on retry: an earlier attempt failed (Playwright "flaky") — shown as unstable on the board.
        const fl = status === 'passed' && t.results.slice(0, -1).some((x) => x.status !== 'passed' && x.status !== 'skipped');
        const entry = {
          s: status,
          st,
          d: r.duration,
          ...(fl ? { fl: true } : {}),
          ...(r.error?.message ? { e: String(r.error.message).replace(/\u001b\[[0-9;]*m/g, '').slice(0, 400) } : {}),
          ...(skipWhy ? { why: skipWhy.slice(0, 200) } : {}),
          ...(img ? { img } : {}),
          ...(req ? { req } : {}),
        };
        if (!prev || (rank[entry.s[0]] ?? 0) > (rank[prev.s[0]] ?? 0)) {
          results[sc.id] = entry;
          if (shotsOut) shot ? (shotsOut[sc.id] = shot) : delete shotsOut[sc.id];
        }
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  };
  for (const s of report.suites ?? []) visit(s);
  const stats = { passed: 0, failed: 0, skipped: 0 };
  for (const r of Object.values(results)) stats[r.s] += 1;
  return { at: new Date().toISOString(), label: label ?? '', source: 'claude', stats, results };
}

/** Command line: only when the file is run directly. Tests and other modules may import buildRun. */
function main() {
  const [catalogPath, reportPath, ...rest] = process.argv.slice(2);
  if (!catalogPath || !reportPath) {
    console.error('Usage: node results-to-run.mjs <catalog.json> <results.json> [--label L] [--out run.json]');
    process.exit(1);
  }
  const opt = (n) => {
    const i = rest.indexOf(n);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  const report = JSON.parse(readFileSync(reportPath, 'utf8'));
  const shotUrls = opt('--shot-urls') ? JSON.parse(readFileSync(opt('--shot-urls'), 'utf8')) : {};
  const shotsOut = opt('--shots-out') ? {} : null;
  const run = buildRun(catalog, report, opt('--label'), shotUrls, shotsOut);
  const out = opt('--out') ?? 'run.json';
  writeFileSync(out, JSON.stringify(run));
  if (shotsOut) {
    writeFileSync(opt('--shots-out'), JSON.stringify(shotsOut, null, 1));
    console.log(`screenshots: ${Object.keys(shotsOut).length} scenarios → ${opt('--shots-out')}`);
  }
  const withImg = Object.values(run.results).filter((r) => r.img).length;
  console.log(`run: ${JSON.stringify(run.stats)}${withImg ? ` · with image ${withImg}` : ''} → ${out}`);
}


/** Run directly? With a junction/symlink install (~/.claude/skills/_shared) argv[1] is the link path and
 *  import.meta.url the real path; both are resolved to the real path and compared. */
function runDirectly() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}

if (runDirectly()) {
  main();
}
