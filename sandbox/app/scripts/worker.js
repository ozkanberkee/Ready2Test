#!/usr/bin/env node
/**
 * Outbox işçisi. Bekleyen olayları sırayla işler.
 *   npm run worker            → sürekli (2 sn aralıkla)
 *   npm run worker -- --once  → bekleyenleri bir kez işler ve çıkar (test ortamı)
 */
const { getDb } = require('../src/db');
const outbox = require('../src/events/outbox');
const handlers = require('../src/events/handlers');

function drain() {
  let n = 0;
  for (const e of outbox.pending()) {
    const handler = handlers[e.type];
    try {
      if (handler) getDb().transaction(() => handler(e.payload))();
      outbox.markProcessed(e.id, handler ? null : `işleyici yok: ${e.type}`);
    } catch (err) {
      outbox.markProcessed(e.id, err.message);
    }
    n++;
  }
  return n;
}

if (process.argv.includes('--once')) {
  console.log(`${drain()} olay işlendi`);
} else {
  console.log('İşçi çalışıyor (Ctrl+C ile durdur)');
  setInterval(() => {
    const n = drain();
    if (n) console.log(`${n} olay işlendi`);
  }, 2000);
}
