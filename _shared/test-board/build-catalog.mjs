#!/usr/bin/env node
/**
 * Builds the test board catalog (see _shared/test-board.md).
 *
 * Extracts every scenario (Outline rows included) with its steps from the `.features-gen/**\/*.spec.js` files that
 * playwright-bdd generates. Scenario id is `<feature uri>:<pickleLine>` — the line number in the Gherkin file;
 * every Examples row of an Outline gets its own id.
 *
 * Usage:
 *   node build-catalog.mjs <hub>/tests [--ticket PROJ-123] [--out catalog.json]
 *   (run `npx bddgen` in the hub first)
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const testsDir = args[0];
if (!testsDir) {
  console.error('Usage: node build-catalog.mjs <hub>/tests [--ticket ID] [--out catalog.json]');
  process.exit(1);
}
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const ticket = opt('--ticket');
const out = opt('--out') ?? 'catalog.json';
const genDir = join(testsDir, '.features-gen');

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.spec.js') ? [p] : [];
  });
}

const unescape = (s) => s.replace(/\\(['"`\\])/g, '$1');
const titleRe = /test(?:\.describe)?\((['"`])((?:\\.|(?!\1).)*)\1/;

const scenarios = [];
for (const file of walk(genDir).sort()) {
  // Tolerate CRLF (files converted by core.autocrlf on Windows): otherwise the block does not match and the file is skipped silently.
  const src = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const lines = src.split('\n');
  const rawUri = src.match(/\$uri:\s*\[\(\{\}, use\) => use\((['"])(.+?)\1\)/)?.[2];
  // The id must not depend on the platform: on Windows playwright-bdd writes 'features\\x.feature'. Undo the JS escape
  // first, then make the separator '/'; otherwise the same scenario gets different ids on Windows and in Linux CI.
  const uri = rawUri && unescape(rawUri).replace(/\\/g, '/');
  const dataBlock = src.match(/const bddFileData = \[ \/\/ bdd-data-start\n([\s\S]*?)\n\]; \/\/ bdd-data-end/);
  if (!uri || !dataBlock) {
    console.warn(`warning: could not read ${relative(genDir, file)} (${!uri ? '$uri' : 'bdd-data'} not found) — the playwright-bdd output format may have changed`);
    continue;
  }
  const data = JSON.parse(`[${dataBlock[1].trim().replace(/,\s*$/, '')}]`);
  const featureTitle = unescape(lines.find((l) => /^test\.describe\(/.test(l))?.match(titleRe)?.[2] ?? uri);
  const specRel = relative(genDir, file).split('\\').join('/'); // e.g. features/x.feature.spec.js

  for (const d of data) {
    const line = lines[d.pwTestLine - 1] ?? '';
    const indent = line.search(/\S/);
    let title = unescape(line.match(titleRe)?.[2] ?? `line ${d.pwTestLine}`);
    // Outline: the nearest less-indented test.describe title (not the feature describe)
    for (let i = d.pwTestLine - 2; i >= 0; i--) {
      const l = lines[i];
      const ind = l.search(/\S/);
      if (ind >= 0 && ind < indent && /test\.describe\(/.test(l)) {
        if (ind > 0) title = `${unescape(l.match(titleRe)?.[2] ?? '')} — ${title}`;
        break;
      }
    }
    if (ticket && !d.tags.some((t) => t.toLowerCase() === `@ticket:${ticket}`.toLowerCase())) continue;
    scenarios.push({
      id: `${uri}:${d.pickleLine}`,
      feature: uri,
      featureTitle,
      title,
      pw: `${specRel}:${d.pwTestLine}`,
      tags: d.tags,
      manual: d.tags.includes('@manual'),
      steps: d.steps.map((s) => s.textWithKeyword),
    });
  }
}

writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), ticket: ticket ?? null, scenarios }, null, 0));
const manual = scenarios.filter((s) => s.manual).length;
console.log(`${scenarios.length} scenarios (${manual} @manual) → ${out}`);
