const { getDb } = require('../db');
const v = require('../domain/validate');
const L = require('../domain/limits');
const { PRODUCT_TRANSITIONS, canTransition } = require('../domain/states');
const { forbidden, notFound, illegalTransition, ruleViolation, conflict } = require('../domain/errors');

const toDto = (p) =>
  p && {
    id: p.id,
    merchantId: p.merchant_id,
    sku: p.sku,
    title: p.title,
    price: p.price,
    stock: p.stock,
    status: p.status,
    rejectReason: p.reject_reason,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  };

function row(id) {
  const p = getDb().prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!p) throw notFound('Ürün');
  return p;
}

/** Görünürlük: admin hepsi, satıcı kendi ürünleri, müşteri yalnızca onaylılar. Görünmeyen kayıt 404'tür. */
function visibleRow(actor, id) {
  const p = row(id);
  if (actor.role === 'merchant' && p.merchant_id !== actor.merchantId) throw notFound('Ürün');
  if (actor.role === 'customer' && p.status !== 'approved') throw notFound('Ürün');
  return p;
}

function ownRow(actor, id) {
  if (actor.role !== 'merchant') throw forbidden();
  const p = row(id);
  if (p.merchant_id !== actor.merchantId) throw notFound('Ürün');
  return p;
}

function setStatus(id, status, extra = {}) {
  const sets = ['status = @status', "updated_at = datetime('now')"];
  if ('reject_reason' in extra) sets.push('reject_reason = @reject_reason');
  getDb().prepare(`UPDATE products SET ${sets.join(', ')} WHERE id = @id`).run({ id, status, ...extra });
}

function list(actor, { status, merchantId, page = 1, pageSize = L.pageSize.default } = {}) {
  const where = [];
  const args = {};
  if (actor.role === 'merchant') {
    where.push('merchant_id = @own');
    args.own = actor.merchantId;
  } else if (actor.role === 'customer') {
    where.push("status = 'approved'");
  }
  if (status) {
    where.push('status = @status');
    args.status = status;
  }
  if (merchantId && actor.role === 'admin') {
    where.push('merchant_id = @merchantId');
    args.merchantId = Number(merchantId);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const size = Math.min(Math.max(Number(pageSize) || L.pageSize.default, 1), L.pageSize.max);
  const pg = Math.max(Number(page) || 1, 1);
  const db = getDb();
  const total = db.prepare(`SELECT COUNT(*) c FROM products ${clause}`).get(args).c;
  const items = db
    .prepare(`SELECT * FROM products ${clause} ORDER BY id DESC LIMIT @limit OFFSET @offset`)
    .all({ ...args, limit: size, offset: (pg - 1) * size })
    .map(toDto);
  return { items, page: pg, pageSize: size, total };
}

const get = (actor, id) => toDto(visibleRow(actor, id));

function create(actor, body) {
  if (actor.role !== 'merchant') throw forbidden();
  v.productCreate(body);
  const db = getDb();
  if (db.prepare('SELECT 1 FROM products WHERE merchant_id = ? AND sku = ?').get(actor.merchantId, body.sku)) {
    throw conflict(`SKU "${body.sku}" zaten kullanılıyor`);
  }
  const info = db
    .prepare('INSERT INTO products (merchant_id, sku, title, price, stock) VALUES (?, ?, ?, ?, ?)')
    .run(actor.merchantId, body.sku, body.title.trim(), body.price, body.stock);
  return toDto(row(info.lastInsertRowid));
}

/** Yalnızca draft / rejected düzenlenebilir; reddedilmiş ürün düzenlenince taslağa döner. */
function update(actor, id, body) {
  const p = ownRow(actor, id);
  if (!['draft', 'rejected'].includes(p.status)) throw illegalTransition(p.status, 'draft');
  v.productUpdate(body);
  const next = { title: body.title ?? p.title, price: body.price ?? p.price, stock: body.stock ?? p.stock };
  getDb()
    .prepare(
      "UPDATE products SET title = ?, price = ?, stock = ?, status = 'draft', reject_reason = NULL, updated_at = datetime('now') WHERE id = ?",
    )
    .run(next.title, next.price, next.stock, id);
  return toDto(row(id));
}

function submit(actor, id) {
  const p = ownRow(actor, id);
  if (p.status === 'pending') throw illegalTransition(p.status, 'pending');
  const merchant = getDb().prepare('SELECT verified FROM merchants WHERE id = ?').get(p.merchant_id);
  if (!merchant.verified) throw ruleViolation('MERCHANT_NOT_VERIFIED', 'Doğrulanmamış satıcı ürün gönderemez');
  setStatus(id, 'pending');
  return toDto(row(id));
}

function approve(actor, id) {
  if (actor.role !== 'admin') throw forbidden();
  const p = row(id);
  if (!canTransition(PRODUCT_TRANSITIONS, p.status, 'approved')) throw illegalTransition(p.status, 'approved');
  setStatus(id, 'approved');
  return toDto(row(id));
}

/** API yolu: gerekçe doğrulanır. */
function reject(actor, id, body) {
  if (actor.role !== 'admin') throw forbidden();
  v.rejectReason(body);
  return rejectUnchecked(id, body.reason);
}

/** Durum kontrolü yapar; gerekçe uzunluğunu çağıran doğrular. */
function rejectUnchecked(id, reason) {
  const p = row(id);
  if (!canTransition(PRODUCT_TRANSITIONS, p.status, 'rejected')) throw illegalTransition(p.status, 'rejected');
  setStatus(id, 'rejected', { reject_reason: String(reason ?? '').trim() });
  return toDto(row(id));
}

module.exports = { list, get, create, update, submit, approve, reject, rejectUnchecked, toDto };
