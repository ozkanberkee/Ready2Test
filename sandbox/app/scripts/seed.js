#!/usr/bin/env node
/**
 * Veritabanını sıfırlar ve örnek veriyi yükler.  npm run seed
 * Dosyayı silmez, tabloları boşaltır — sunucu çalışırken de güvenle çalıştırılabilir.
 * Yalnızca yerel/test veritabanı içindir; DB_FILE yolu "prod" içeriyorsa çalışmaz.
 */
const { dbFile } = require('../src/config');

if (/prod/i.test(dbFile)) {
  console.error('DB_FILE "prod" içeriyor — seed çalıştırılmadı.');
  process.exit(1);
}

const { getDb } = require('../src/db');
const { hashPassword } = require('../src/services/auth.service');

const db = getDb();
db.transaction(() => {
  for (const t of ['outbox', 'orders', 'products', 'tokens', 'users', 'merchants']) db.prepare(`DELETE FROM ${t}`).run();
  db.prepare('DELETE FROM sqlite_sequence').run();
})();
const merchant = db.prepare('INSERT INTO merchants (name, email, verified) VALUES (?, ?, ?)');
const user = db.prepare('INSERT INTO users (email, password_hash, role, merchant_id) VALUES (?, ?, ?, ?)');
const product = db.prepare(
  'INSERT INTO products (merchant_id, sku, title, price, stock, status, reject_reason) VALUES (?, ?, ?, ?, ?, ?, ?)',
);

db.transaction(() => {
  const m1 = merchant.run('Anadolu Tekstil', 'info@anadolutekstil.test', 1).lastInsertRowid;
  const m2 = merchant.run('Ege Seramik', 'info@egeseramik.test', 0).lastInsertRowid;
  const m3 = merchant.run('Karadeniz Çay', 'info@karadenizcay.test', 1).lastInsertRowid;

  user.run('admin@sandbox.test', hashPassword('Admin123!'), 'admin', null);
  user.run('seller1@sandbox.test', hashPassword('Seller123!'), 'merchant', m1);
  user.run('seller2@sandbox.test', hashPassword('Seller123!'), 'merchant', m2);
  user.run('seller3@sandbox.test', hashPassword('Seller123!'), 'merchant', m3);
  user.run('buyer1@sandbox.test', hashPassword('Buyer123!'), 'customer', null);
  user.run('buyer2@sandbox.test', hashPassword('Buyer123!'), 'customer', null);

  product.run(m1, 'AT-HAVLU-01', 'Pamuklu banyo havlusu', 249.9, 40, 'approved', null);
  product.run(m1, 'AT-NEVRESIM-02', 'Çift kişilik nevresim takımı', 899, 12, 'pending', null);
  product.run(m1, 'AT-PESTEMAL-03', 'Peştemal', 179.5, 0, 'draft', null);
  product.run(m1, 'AT-BORNOZ-04', 'Bornoz', 650, 5, 'rejected', 'Görseller ürünle uyuşmuyor, lütfen güncelleyin.');
  product.run(m2, 'ES-KUPA-01', 'El yapımı kupa', 120, 30, 'draft', null);
  product.run(m3, 'KC-SIYAH-01', 'Rize siyah çay 1 kg', 210, 100, 'approved', null);
  product.run(m3, 'KC-YESIL-02', 'Yeşil çay 500 g', 150, 3, 'pending', null);
})();

console.log(`Seed tamam → ${dbFile}`);
