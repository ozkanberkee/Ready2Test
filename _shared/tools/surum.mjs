#!/usr/bin/env node
// Kurulu Ready2Test sürümünü yazar: node <skills>/_shared/tools/surum.mjs
// install.sh (junction/symlink) kurulumunda <skills>/VERSION yoktur; Node bu dosyanın gerçek yolunu verir, VERSION
// gerçek kökte (_shared'ın bir üstünde) durur. Plugin kurulumunda da aynı göreli konumdadır.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

console.log(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'VERSION'), 'utf8').trim());
