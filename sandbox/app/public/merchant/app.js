/* Satıcı paneli — API'yı kullanan küçük bir SPA (framework yok). Token sessionStorage'da tutulur. */
(function () {
  var app = document.getElementById('app');
  var state = { tab: 'products', products: [], orders: [], errors: {}, form: {} };

  var STATUS = { draft: 'Taslak', pending: 'Onayda', approved: 'Onaylı', rejected: 'Reddedildi',
    created: 'Yeni', shipped: 'Kargoda', cancelled: 'İptal' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function api(method, path, body) {
    var headers = { 'Content-Type': 'application/json' };
    var token = sessionStorage.getItem('token');
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch('/api' + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) {
            if (res.status === 401 && path !== '/auth/token') { sessionStorage.removeItem('token'); render(); }
            throw data.error || { message: 'Hata' };
          }
          return data;
        });
      });
  }

  function toast(type, text) {
    var el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.setAttribute('data-testid', 'toast');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 6000);
  }

  // --- Giriş ---
  function renderLogin(error) {
    app.innerHTML =
      '<form class="login-box" data-testid="login-form" style="margin:80px auto">' +
      '<h1>Satıcı Paneli</h1>' +
      (error ? '<div class="flash flash-error" data-testid="login-error">' + esc(error) + '</div>' : '') +
      '<label>E-posta <input type="email" data-testid="login-email" required></label>' +
      '<label>Şifre <input type="password" data-testid="login-password" required></label>' +
      '<button type="submit" data-testid="login-submit">Giriş yap</button></form>';
    app.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      api('POST', '/auth/token', {
        email: app.querySelector('[data-testid=login-email]').value,
        password: app.querySelector('[data-testid=login-password]').value,
      }).then(function (r) {
        if (r.role !== 'merchant') return renderLogin('Bu panel yalnızca satıcılar içindir');
        sessionStorage.setItem('token', r.accessToken);
        render();
      }).catch(function (err) { renderLogin(err.message); });
    });
  }

  // --- Ürünler ---
  function productRow(p) {
    var actions = '';
    if (p.status === 'draft') actions += '<button data-testid="submit-product" data-id="' + p.id + '">Onaya gönder</button>';
    if (p.status === 'draft' || p.status === 'rejected') actions += ' <button data-testid="edit-product" data-id="' + p.id + '">Düzenle</button>';
    return '<tr data-testid="product-row" data-id="' + p.id + '" data-sku="' + esc(p.sku) + '">' +
      '<td>' + esc(p.sku) + '</td><td>' + esc(p.title) + '</td><td>' + p.price.toFixed(2) + '</td>' +
      '<td data-testid="product-stock">' + p.stock + '</td>' +
      '<td><span class="badge badge-' + p.status + '" data-testid="product-status">' + STATUS[p.status] + '</span>' +
      (p.rejectReason ? '<div class="muted" data-testid="reject-reason">' + esc(p.rejectReason) + '</div>' : '') + '</td>' +
      '<td>' + actions + '</td></tr>';
  }

  function fieldErr(name) {
    var r = state.errors[name];
    return r ? '<span class="field-error" data-testid="error-' + name + '">' + esc(r) + '</span>' : '';
  }

  var RULE_TEXT = { required: 'Zorunlu', minLength: 'Çok kısa', maxLength: 'Çok uzun', pattern: 'Geçersiz biçim',
    min: 'Çok küçük', max: 'Çok büyük', type: 'Geçersiz değer' };

  function renderProducts() {
    return '<div class="card"><h2>Yeni ürün</h2><form class="form-row" data-testid="product-form">' +
      '<label>Başlık<input name="title" data-testid="product-title" value="' + esc(state.form.title) + '">' + fieldErr('title') + '</label>' +
      '<label>SKU<input name="sku" data-testid="product-sku" value="' + esc(state.form.sku) + '">' + fieldErr('sku') + '</label>' +
      '<label>Fiyat (TL)<input name="price" type="number" step="0.01" data-testid="product-price" value="' + esc(state.form.price) + '">' + fieldErr('price') + '</label>' +
      '<label>Stok<input name="stock" type="number" data-testid="product-stock-input" value="' + esc(state.form.stock) + '">' + fieldErr('stock') + '</label>' +
      '<button type="submit" data-testid="create-product">Kaydet</button></form></div>' +
      '<table class="grid" data-testid="products-table"><thead><tr><th>SKU</th><th>Başlık</th><th>Fiyat</th><th>Stok</th><th>Durum</th><th></th></tr></thead><tbody>' +
      (state.products.length ? state.products.map(productRow).join('') : '<tr><td colspan="6" class="empty">Henüz ürün yok</td></tr>') +
      '</tbody></table>';
  }

  function bindProducts() {
    var form = app.querySelector('[data-testid=product-form]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      state.form = { title: f.title.value, sku: f.sku.value, price: f.price.value, stock: f.stock.value };
      api('POST', '/products', {
        title: f.title.value, sku: f.sku.value,
        price: f.price.value === '' ? undefined : Number(f.price.value),
        stock: f.stock.value === '' ? undefined : Number(f.stock.value),
      }).then(function () {
        state.errors = {};
        state.form = {};
        toast('success', 'Ürün kaydedildi');
        load();
      }).catch(function (err) {
        state.errors = {};
        (err.details || []).forEach(function (d) { if (d.field) state.errors[d.field] = RULE_TEXT[d.rule] || d.rule; });
        toast('error', err.message);
        draw();
      });
    });
    app.querySelectorAll('[data-testid=submit-product]').forEach(function (b) {
      b.addEventListener('click', function () {
        api('POST', '/products/' + b.dataset.id + '/submit')
          .then(function () { toast('success', 'Ürün onaya gönderildi'); load(); })
          .catch(function (err) { toast('error', err.message); });
      });
    });
    app.querySelectorAll('[data-testid=edit-product]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = state.products.find(function (x) { return String(x.id) === b.dataset.id; });
        var title = prompt('Yeni başlık', p.title);
        if (title === null) return;
        api('PATCH', '/products/' + p.id, { title: title })
          .then(function () { toast('success', 'Ürün güncellendi'); load(); })
          .catch(function (err) { toast('error', err.message); });
      });
    });
  }

  // --- Siparişler ---
  function orderRow(o) {
    var actions = '';
    if (o.status === 'created') actions = '<button data-testid="approve-order" data-id="' + o.id + '">Onayla</button>';
    if (o.status === 'approved') actions = '<button data-testid="ship-order" data-id="' + o.id + '">Kargoya ver</button>';
    return '<tr data-testid="order-row" data-id="' + o.id + '"><td>#' + o.id + '</td><td>#' + o.productId + '</td><td>' + o.quantity +
      '</td><td>' + o.total.toFixed(2) + '</td><td><span class="badge badge-' + o.status + '" data-testid="order-status">' +
      STATUS[o.status] + '</span>' + (o.cancelReason ? ' <span class="muted">' + esc(o.cancelReason) + '</span>' : '') +
      '</td><td>' + actions + '</td></tr>';
  }

  function renderOrders() {
    return '<table class="grid" data-testid="orders-table"><thead><tr><th>#</th><th>Ürün</th><th>Adet</th><th>Toplam</th><th>Durum</th><th></th></tr></thead><tbody>' +
      (state.orders.length ? state.orders.map(orderRow).join('') : '<tr><td colspan="6" class="empty">Sipariş yok</td></tr>') +
      '</tbody></table>';
  }

  function bindOrders() {
    [['approve-order', 'approve', 'Sipariş onaylandı'], ['ship-order', 'ship', 'Sipariş kargoya verildi']].forEach(function (a) {
      app.querySelectorAll('[data-testid=' + a[0] + ']').forEach(function (b) {
        b.addEventListener('click', function () {
          api('POST', '/orders/' + b.dataset.id + '/' + a[1])
            .then(function () { toast('success', a[2]); load(); })
            .catch(function (err) { toast('error', err.message); });
        });
      });
    });
  }

  // --- Çerçeve ---
  function draw() {
    app.innerHTML =
      '<header class="topbar"><span class="brand">Satıcı Paneli</span>' +
      '<button data-testid="logout" style="margin-left:auto">Çıkış</button></header><main>' +
      '<div class="tabs" role="tablist">' +
      '<button role="tab" data-tab="products" data-testid="tab-products" class="' + (state.tab === 'products' ? 'active' : '') + '">Ürünlerim</button>' +
      '<button role="tab" data-tab="orders" data-testid="tab-orders" class="' + (state.tab === 'orders' ? 'active' : '') + '">Siparişler</button></div>' +
      (state.tab === 'products' ? renderProducts() : renderOrders()) + '</main>';
    app.querySelector('[data-testid=logout]').addEventListener('click', function () {
      sessionStorage.removeItem('token');
      render();
    });
    app.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { state.tab = b.dataset.tab; state.errors = {}; load(); });
    });
    if (state.tab === 'products') bindProducts(); else bindOrders();
  }

  function load() {
    var path = state.tab === 'products' ? '/products?pageSize=50' : '/orders?pageSize=50';
    api('GET', path).then(function (r) {
      state[state.tab] = r.items;
      draw();
    }).catch(function (err) { toast('error', err.message); });
  }

  function render() {
    if (!sessionStorage.getItem('token')) return renderLogin();
    load();
  }

  render();
})();
