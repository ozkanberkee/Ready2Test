const { getDb } = require('../db');
const v = require('../domain/validate');
const L = require('../domain/limits');
const { ORDER_TRANSITIONS, canTransition } = require('../domain/states');
const { forbidden, notFound, illegalTransition, ruleViolation } = require('../domain/errors');
const outbox = require('../events/outbox');

const toDto = (o) =>
  o && {
    id: o.id,
    customerId: o.customer_id,
    productId: o.product_id,
    merchantId: o.merchant_id,
    quantity: o.quantity,
    total: o.total,
    status: o.status,
    cancelReason: o.cancel_reason,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };

function row(id) {
  const o = getDb().prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!o) throw notFound('Sipariş');
  return o;
}

/** Liste kapsamı: müşteri kendi siparişleri, satıcı kendi ürünlerinin siparişleri, admin hepsi. */
function scope(actor) {
  if (actor.role === 'customer') return { sql: 'customer_id = @scopeId', args: { scopeId: actor.id } };
  if (actor.role === 'merchant') return { sql: 'merchant_id = @scopeId', args: { scopeId: actor.merchantId } };
  return { sql: '1 = 1', args: {} };
}

function canView(actor, o) {
  if (actor.role === 'admin') return true;
  if (actor.role === 'customer') return o.customer_id === actor.id;
  return actor.role === 'merchant';
}

function ownMerchantRow(actor, id) {
  if (actor.role !== 'merchant') throw forbidden();
  const o = row(id);
  if (o.merchant_id !== actor.merchantId) throw notFound('Sipariş');
  return o;
}

function setStatus(id, status, cancelReason = null) {
  getDb()
    .prepare("UPDATE orders SET status = ?, cancel_reason = ?, updated_at = datetime('now') WHERE id = ?")
    .run(status, cancelReason, id);
}

function list(actor, { status, page = 1, pageSize = L.pageSize.default } = {}) {
  const s = scope(actor);
  const where = [s.sql];
  const args = { ...s.args };
  if (status) {
    where.push('status = @status');
    args.status = status;
  }
  const clause = `WHERE ${where.join(' AND ')}`;
  const size = Math.min(Math.max(Number(pageSize) || L.pageSize.default, 1), L.pageSize.max);
  const pg = Math.max(Number(page) || 1, 1);
  const db = getDb();
  const total = db.prepare(`SELECT COUNT(*) c FROM orders ${clause}`).get(args).c;
  const items = db
    .prepare(`SELECT * FROM orders ${clause} ORDER BY id DESC LIMIT @limit OFFSET @offset`)
    .all({ ...args, limit: size, offset: (pg - 1) * size })
    .map(toDto);
  return { items, page: pg, pageSize: size, total };
}

function get(actor, id) {
  const o = row(id);
  if (!canView(actor, o)) throw notFound('Sipariş');
  return toDto(o);
}

function create(actor, body) {
  if (actor.role !== 'customer') throw forbidden();
  v.orderCreate(body);
  const p = getDb().prepare('SELECT * FROM products WHERE id = ?').get(body.productId);
  if (!p || p.status !== 'approved') throw ruleViolation('PRODUCT_NOT_AVAILABLE', 'Ürün satışta değil');
  if (body.quantity > p.stock) throw ruleViolation('INSUFFICIENT_STOCK', 'Stok yetersiz');
  const total = Math.round(p.price * body.quantity * 100) / 100;
  const info = getDb()
    .prepare('INSERT INTO orders (customer_id, product_id, merchant_id, quantity, total) VALUES (?, ?, ?, ?, ?)')
    .run(actor.id, p.id, p.merchant_id, body.quantity, total);
  return toDto(row(info.lastInsertRowid));
}

function approve(actor, id) {
  const o = ownMerchantRow(actor, id);
  if (!canTransition(ORDER_TRANSITIONS, o.status, 'approved')) throw illegalTransition(o.status, 'approved');
  getDb().transaction(() => {
    setStatus(id, 'approved');
    outbox.publish('OrderApproved', { orderId: o.id, productId: o.product_id, quantity: o.quantity });
  })();
  return toDto(row(id));
}

function ship(actor, id) {
  const o = ownMerchantRow(actor, id);
  if (!canTransition(ORDER_TRANSITIONS, o.status, 'shipped')) throw illegalTransition(o.status, 'shipped');
  setStatus(id, 'shipped');
  return toDto(row(id));
}

module.exports = { list, get, create, approve, ship, setStatus, row, toDto };
