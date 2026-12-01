const path = require('node:path');
const express = require('express');
const session = require('express-session');
const config = require('./config');
const { getDb } = require('./db');

const STATUS = { draft: 'Taslak', pending: 'Onayda', approved: 'Onaylı', rejected: 'Reddedildi' };
const ORDER_STATUS = { created: 'Yeni', approved: 'Onaylandı', shipped: 'Kargoda', cancelled: 'İptal' };

function createApp() {
  getDb();
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.locals.statusLabel = (s) => STATUS[s] || s;
  app.locals.orderStatusLabel = (s) => ORDER_STATUS[s] || s;

  app.use('/static', express.static(path.join(__dirname, '..', 'public')));
  app.get('/vendor/jquery.min.js', (_req, res) =>
    res.sendFile(path.join(__dirname, '..', 'node_modules', 'jquery', 'dist', 'jquery.min.js')));

  app.get('/health', (_req, res) => res.json({ ok: true }));

  app.use('/api', express.json(), require('./api/routes'));

  app.use(
    '/admin',
    express.urlencoded({ extended: false }),
    session({ secret: config.sessionSecret, resave: false, saveUninitialized: false, name: 'sandbox.sid' }),
    (req, res, next) => {
      res.locals.flash = req.session.flash || null;
      delete req.session.flash;
      res.locals.actor = null;
      next();
    },
    require('./admin/routes'),
  );

  app.get(['/merchant', '/merchant/'], (_req, res) =>
    res.sendFile(path.join(__dirname, '..', 'public', 'merchant', 'index.html')));
  app.get('/', (_req, res) => res.redirect('/admin'));
  return app;
}

if (require.main === module) {
  createApp().listen(config.port, () => {
    console.log(`Sandbox: http://localhost:${config.port}  (admin: /admin, satıcı: /merchant, API: /api)`);
  });
}

module.exports = { createApp };
