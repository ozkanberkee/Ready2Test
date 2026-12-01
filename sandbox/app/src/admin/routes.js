const express = require('express');
const auth = require('../services/auth.service');
const merchants = require('../services/merchant.service');
const products = require('../services/product.service');
const orders = require('../services/order.service');
const { AppError } = require('../domain/errors');

const router = express.Router();
const ADMIN = { role: 'admin' };

function flash(req, type, text) {
  req.session.flash = { type, text };
}

function requireAdmin(req, res, next) {
  const actor = req.session.userId && auth.actorById(req.session.userId);
  if (!actor || actor.role !== 'admin') return res.redirect('/admin/login');
  req.actor = actor;
  res.locals.actor = actor;
  next();
}

const back = (req, fallback) => {
  const ref = req.get('referer');
  return ref && ref.includes('/admin/') ? ref : fallback;
};

/** Servis hatasını kullanıcıya flash mesajı olarak gösterir. */
function attempt(req, fn, okText) {
  try {
    fn();
    flash(req, 'success', okText);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    flash(req, 'error', e.message);
  }
}

router.get('/login', (req, res) => res.render('admin/login', { error: null, email: '' }));
router.post('/login', (req, res) => {
  const actor = auth.login(req.body.email, req.body.password);
  if (!actor || actor.role !== 'admin') {
    return res.status(401).render('admin/login', { error: 'E-posta ya da şifre hatalı', email: req.body.email || '' });
  }
  req.session.userId = actor.id;
  res.redirect('/admin/products');
});
router.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/admin/login')));

router.use(requireAdmin);
router.get('/', (_req, res) => res.redirect('/admin/products'));

// Ürün moderasyonu
router.get('/products', (req, res) => {
  const { status = '', merchant = '' } = req.query;
  const page = products.list(ADMIN, { status: status || undefined, merchantId: merchant || undefined, pageSize: 50 });
  res.render('admin/products', { page, merchants: merchants.list(), filters: { status, merchant } });
});

router.get('/products/:id/fragment', (req, res) => {
  try {
    const p = products.get(ADMIN, Number(req.params.id));
    res.render('admin/partials/product-detail', { p, merchant: merchants.get(p.merchantId) });
  } catch {
    res.status(404).send('<p class="muted">Ürün bulunamadı</p>');
  }
});

router.post('/products/:id/approve', (req, res) => {
  attempt(req, () => products.approve(req.actor, Number(req.params.id)), 'Ürün onaylandı');
  res.redirect(back(req, '/admin/products'));
});

router.post('/products/:id/reject', (req, res) => {
  attempt(req, () => products.rejectUnchecked(Number(req.params.id), req.body.reason), 'Ürün reddedildi');
  res.redirect(back(req, '/admin/products'));
});

router.post('/products/bulk-approve', (req, res) => {
  const ids = [].concat(req.body.ids || []).map(Number);
  if (!ids.length) {
    flash(req, 'error', 'Ürün seçilmedi');
    return res.redirect(back(req, '/admin/products'));
  }
  let ok = 0;
  const failed = [];
  for (const pid of ids) {
    try {
      products.approve(req.actor, pid);
      ok++;
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      failed.push(pid);
    }
  }
  flash(req, failed.length ? 'error' : 'success',
    failed.length ? `${ok} ürün onaylandı, ${failed.length} ürün onaylanamadı (#${failed.join(', #')})` : `${ok} ürün onaylandı`);
  res.redirect(back(req, '/admin/products'));
});

router.get('/products.csv', (req, res) => {
  const rows = products.list(ADMIN, { pageSize: 50 }).items;
  res.type('text/csv').attachment('urunler.csv');
  res.send(['id,sku,title,price,stock,status', ...rows.map((p) => [p.id, p.sku, JSON.stringify(p.title), p.price, p.stock, p.status].join(','))].join('\n'));
});

// Satıcılar
router.get('/merchants', (req, res) => {
  const { verified = '' } = req.query;
  res.render('admin/merchants', { list: merchants.list({ verified }), filters: { verified } });
});
router.post('/merchants/:id/verify', (req, res) => {
  attempt(req, () => merchants.verify(req.actor, Number(req.params.id)), 'Satıcı doğrulandı');
  res.redirect(back(req, '/admin/merchants'));
});

// Siparişler (salt okunur)
router.get('/orders', (req, res) => {
  const { status = '' } = req.query;
  res.render('admin/orders', { page: orders.list(ADMIN, { status: status || undefined, pageSize: 50 }), filters: { status } });
});

module.exports = router;
