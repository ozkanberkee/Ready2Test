// node --test _shared/tools/test/surum.test.mjs — sürüm tek kaynaktan: VERSION = plugin.json = CHANGELOG'un ilk başlığı
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const kok = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const oku = (p) => readFileSync(join(kok, p), 'utf8');

test('VERSION, plugin.json ve CHANGELOG aynı sürümü söyler', () => {
  const surum = oku('VERSION').trim();
  assert.equal(JSON.parse(oku('.claude-plugin/plugin.json')).version, surum);
  assert.equal(oku('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+)/m)?.[1], surum);
});

test('marketplace girdisinin adı plugin adıyla aynı', () => {
  const plugin = JSON.parse(oku('.claude-plugin/plugin.json'));
  const pazar = JSON.parse(oku('.claude-plugin/marketplace.json'));
  assert.ok(pazar.plugins.some((p) => p.name === plugin.name && p.source === './'));
});
