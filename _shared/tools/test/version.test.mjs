// node --test _shared/tools/test/version.test.mjs — one version source: VERSION = plugin.json = first CHANGELOG heading
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('VERSION, plugin.json and CHANGELOG state the same version', () => {
  const version = read('VERSION').trim();
  assert.equal(JSON.parse(read('.claude-plugin/plugin.json')).version, version);
  assert.equal(read('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+)/m)?.[1], version);
});

test('the marketplace entry has the plugin name', () => {
  const plugin = JSON.parse(read('.claude-plugin/plugin.json'));
  const market = JSON.parse(read('.claude-plugin/marketplace.json'));
  assert.ok(market.plugins.some((p) => p.name === plugin.name && p.source === './'));
});
