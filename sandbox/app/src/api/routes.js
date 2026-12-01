const express = require('express');
const auth = require('../services/auth.service');
const merchants = require('../services/merchant.service');
const products = require('../services/product.service');
const orders = require('../services/order.service');
const { AppError, unauthenticated, forbidden, validation } = require('../domain/errors');

const router = express.Router();

/** Bearer token zorunlu. */
function requireAuth(req, _res, next) {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
  const actor = m && auth.actorFromToken(m[1]);
  if (!actor) return next(unauthenticated());
  req.actor = actor;
  next();
}

const requireRole = (...roles) => (req, _res, next) => (roles.includes(req.actor.role) ? next() : next(forbidden()));
const id = (req) => Number(req.params.id);
const wrap = (fn) => (req, res, next) => {
  try {
    const out = fn(req, res);
    if (out !== undefined) res.json(out);
  } catch (e) {
    next(e);
  }
};

router.post('/auth/token', wrap((req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw validation([!email && { field: 'email', rule: 'required' }, !password && { field: 'password', rule: 'required' }].filter(Boolean));
  const actor = auth.login(email, password);
  if (!actor) throw new AppError(401, 'UNAUTHENTICATED', 'E-posta ya da şifre hatalı');
  res.status(201);
  return { ...auth.issueToken(actor.id), role: actor.role };
}));

router.use(requireAuth);

router.get('/me', wrap((req) => req.actor));

// Satıcılar (admin)
router.get('/merchants', requireRole('admin'), wrap((req) => merchants.list(req.query)));
router.get('/merchants/:id', requireRole('admin'), wrap((req) => merchants.get(id(req))));
router.post('/merchants/:id/verify', requireRole('admin'), wrap((req) => merchants.verify(req.actor, id(req))));

// Ürünler
router.get('/products', wrap((req) => products.list(req.actor, req.query)));
router.get('/products/:id', wrap((req) => products.get(req.actor, id(req))));
router.post('/products', wrap((req, res) => {
  res.status(201);
  return products.create(req.actor, req.body || {});
}));
router.patch('/products/:id', wrap((req) => products.update(req.actor, id(req), req.body || {})));
router.post('/products/:id/submit', wrap((req) => products.submit(req.actor, id(req))));
router.post('/products/:id/approve', wrap((req) => products.approve(req.actor, id(req))));
router.post('/products/:id/reject', wrap((req) => products.reject(req.actor, id(req), req.body || {})));

// Siparişler
router.get('/orders', wrap((req) => orders.list(req.actor, req.query)));
router.get('/orders/:id', wrap((req) => orders.get(req.actor, id(req))));
router.post('/orders', wrap((req, res) => {
  res.status(201);
  return orders.create(req.actor, req.body || {});
}));
router.post('/orders/:id/approve', wrap((req) => orders.approve(req.actor, id(req))));
router.post('/orders/:id/ship', wrap((req) => orders.ship(req.actor, id(req))));

router.use((_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Uç nokta bulunamadı')));

// Hata zarfı
// eslint-disable-next-line no-unused-vars
router.use((err, _req, res, _next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details ?? [] } });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Geçersiz JSON', details: [] } });
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Beklenmeyen hata', details: [] } });
});

module.exports = router;
