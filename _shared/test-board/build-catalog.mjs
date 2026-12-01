#!/usr/bin/env node
/**
 * Test panosu kataloğu üretir (bkz. _shared/test-board.md).
 *
 * playwright-bdd'nin ürettiği `.features-gen/**\/*.spec.js` dosyalarından her senaryoyu (Outline satırları dahil)
 * adımlarıyla birlikte çıkarır. Senaryo kimliği `<feature uri>:<pickleLine>` — Gherkin'deki satır numarasıdır,
 * Outline'da her Examples satırı ayrı kimlik alır.
 *
 * Kullanım:
 *   node build-catalog.mjs <hub>/tests [--ticket PROJ-123] [--out catalog.json]
 *   (önce hub'da `npx bddgen` çalışmış olmalı)
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const testsDir = args[0];
if (!testsDir) {
  console.error('Kullanım: node build-catalog.mjs <hub>/tests [--ticket ID] [--out catalog.json]');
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
  // CRLF'yi tolere et (Windows'ta core.autocrlf ile dönüşmüş dosyalar): aksi halde blok eşleşmez ve dosya sessizce atlanır.
  const src = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const lines = src.split('\n');
  const uriHam = src.match(/\$uri:\s*\[\(\{\}, use\) => use\((['"])(.+?)\1\)/)?.[2];
  // Kimlik platformdan bağımsız olmalı: Windows'ta playwright-bdd 'features\\x.feature' yazar. Önce JS kaçışını çöz,
  // sonra ayıracı '/' yap; aksi halde Windows'ta ve Linux CI'da aynı senaryo farklı kimlik alır.
  const uri = uriHam && unescape(uriHam).replace(/\\/g, '/');
  const dataBlock = src.match(/const bddFileData = \[ \/\/ bdd-data-start\n([\s\S]*?)\n\]; \/\/ bdd-data-end/);
  if (!uri || !dataBlock) {
    console.warn(`uyarı: ${relative(genDir, file)} okunamadı (${!uri ? '$uri' : 'bdd-data'} bulunamadı) — playwright-bdd çıktı biçimi değişmiş olabilir`);
    continue;
  }
  const data = JSON.parse(`[${dataBlock[1].trim().replace(/,\s*$/, '')}]`);
  const featureTitle = unescape(lines.find((l) => /^test\.describe\(/.test(l))?.match(titleRe)?.[2] ?? uri);
  const specRel = relative(genDir, file).split('\\').join('/'); // ör. features/x.feature.spec.js

  for (const d of data) {
    const line = lines[d.pwTestLine - 1] ?? '';
    const indent = line.search(/\S/);
    let title = unescape(line.match(titleRe)?.[2] ?? `satır ${d.pwTestLine}`);
    // Outline: en yakın, daha az girintili test.describe başlığı (feature describe'ı hariç)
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
console.log(`${scenarios.length} senaryo (${manual} @manual) → ${out}`);
