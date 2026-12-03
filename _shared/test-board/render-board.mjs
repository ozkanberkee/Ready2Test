#!/usr/bin/env node
/**
 * Fills the board.html template for a hub/ticket (see _shared/test-board.md).
 *
 * Usage:
 *   node render-board.mjs --title "<project> Test Board" --subtitle "project-test · <hub>" \
 *        --command "cd <hub>/<test_dir> && npx bddgen && npx playwright test" [--lang en|tr] \
 *        [--issue-url "https://<site>.atlassian.net/browse/{key}"] [--known <hub>/<test_dir>/known-bugs.json] --out board.html
 *
 * --issue-url: @bug:<KEY> tags and issue keys in notes link to this address ({key} is replaced by the key).
 *
 * --lang: the board's UI language; pass the same value as scenario_language in projects.yaml (default en).
 *         The template is written in Turkish; for any other language the i18n/<lang>.json dictionary is applied.
 *
 * Before 0.27.0: `--bilinen` and Turkish record keys (anahtar/baslik/kapsam/belirti) are still accepted.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const title = opt('--title', 'Test Board');
const subtitle = opt('--subtitle', '');
const command = opt('--command', 'npx bddgen && npx playwright test');
const out = opt('--out', 'board.html');
const lang = opt('--lang', 'en');
const issueUrl = opt('--issue-url', '');
const knownPath = opt('--known', opt('--bilinen', ''));
const knownBugs = knownPath && existsSync(knownPath)
  ? JSON.parse(readFileSync(knownPath, 'utf8')).map((b) => ({
      key: b.key ?? b.anahtar,
      title: b.title ?? b.baslik,
      scope: b.scope ?? b.kapsam,
      symptom: b.symptom ?? b.belirti,
    }))
  : [];

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const here = dirname(fileURLToPath(import.meta.url));
let tpl = readFileSync(join(here, 'board.html'), 'utf8');
if (lang !== 'tr') {
  const dictPath = join(here, 'i18n', `${lang}.json`);
  if (!existsSync(dictPath)) {
    console.warn(`warning: i18n/${lang}.json not found — the board was rendered in Turkish`);
  } else {
    const dict = JSON.parse(readFileSync(dictPath, 'utf8'));
    const keys = Object.keys(dict).filter((k) => !k.startsWith('_')).sort((a, b) => b.length - a.length);
    const missing = keys.filter((k) => !tpl.includes(k));
    for (const k of keys) tpl = tpl.replaceAll(k, dict[k]);
    if (missing.length) console.warn(`warning: ${missing.length} dictionary texts were not found in the template (it may have changed):\n  ` + missing.join('\n  '));
  }
}
const html = tpl
  .replaceAll('__BOARD_TITLE__', esc(title))
  .replace('__RUN_COMMAND__', esc(command))
  .replace('__BOARD_CONFIG__', JSON.stringify({ subtitle, ...(issueUrl ? { issueUrl } : {}), ...(knownBugs.length ? { knownBugs } : {}) }).replace(/</g, '\\u003c'));
writeFileSync(out, html);
console.log(`board → ${out}`);
