#!/usr/bin/env node
/**
 * board.html şablonunu bir hub/ticket için doldurur (bkz. _shared/test-board.md).
 *
 * Kullanım:
 *   node render-board.mjs --title "<proje> Test Panosu" --subtitle "project-test · <hub>" \
 *        --command "cd <hub>/<test_dir> && npx bddgen && npx playwright test" [--lang tr|en] \
 *        [--issue-url "https://<site>.atlassian.net/browse/{key}"] [--bilinen <hub>/<test_dir>/bilinen-hatalar.json] --out board.html
 *
 * --issue-url: @bug:<KEY> etiketleri ve notlardaki kayıt numaraları bu adrese link olur ({key} yerine numara gelir).
 *
 * --lang: panonun arayüz dili; projects.yaml'daki scenario_language ile aynı verilir (varsayılan tr).
 *         Şablon Türkçe yazılır; başka dil için i18n/<lang>.json sözlüğü uygulanır.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const title = opt('--title', 'Test Panosu');
const subtitle = opt('--subtitle', '');
const command = opt('--command', 'npx bddgen && npx playwright test');
const out = opt('--out', 'board.html');
const lang = opt('--lang', 'tr');
const issueUrl = opt('--issue-url', '');
const bilinenYol = opt('--bilinen', '');
const bilinen = bilinenYol && existsSync(bilinenYol)
  ? JSON.parse(readFileSync(bilinenYol, 'utf8')).map(({ anahtar, baslik, kapsam, belirti }) => ({ anahtar, baslik, kapsam, belirti }))
  : [];

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const here = dirname(fileURLToPath(import.meta.url));
let tpl = readFileSync(join(here, 'board.html'), 'utf8');
if (lang !== 'tr') {
  const dictPath = join(here, 'i18n', `${lang}.json`);
  if (!existsSync(dictPath)) {
    console.warn(`uyarı: i18n/${lang}.json yok — pano Türkçe üretildi`);
  } else {
    const dict = JSON.parse(readFileSync(dictPath, 'utf8'));
    const keys = Object.keys(dict).filter((k) => !k.startsWith('_')).sort((a, b) => b.length - a.length);
    const missing = keys.filter((k) => !tpl.includes(k));
    for (const k of keys) tpl = tpl.replaceAll(k, dict[k]);
    if (missing.length) console.warn(`uyarı: sözlükteki ${missing.length} metin şablonda bulunamadı (şablon değişmiş olabilir):\n  ` + missing.join('\n  '));
  }
}
const html = tpl
  .replaceAll('__BOARD_TITLE__', esc(title))
  .replace('__RUN_COMMAND__', esc(command))
  .replace('__BOARD_CONFIG__', JSON.stringify({ subtitle, ...(issueUrl ? { issueUrl } : {}), ...(bilinen.length ? { bilinen } : {}) }).replace(/</g, '\\u003c'));
writeFileSync(out, html);
console.log(`pano → ${out}`);
