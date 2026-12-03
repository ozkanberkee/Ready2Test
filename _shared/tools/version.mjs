#!/usr/bin/env node
// Prints the installed Nöbetçi version: node <skills>/_shared/tools/version.mjs
// With an install.sh (junction/symlink) install there is no <skills>/VERSION; Node gives this file's real path and
// VERSION sits at the real root (one level above _shared). A plugin install has the same relative layout.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

console.log(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'VERSION'), 'utf8').trim());
