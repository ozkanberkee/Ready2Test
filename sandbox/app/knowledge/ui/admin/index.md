# Admin Panel (`/admin`)

SSR: Express + EJS (`src/views/admin`), jQuery (`public/admin/admin.js`). Session cookie `sandbox.sid`. Yalnızca `role=admin`.
Locator stili: legacy (`#id`, `[name]`, `[data-action]`, `tr[data-id][data-status]`); `data-testid` yok.

| Ekran | URL | Dosya | Domain |
|---|---|---|---|
| Giriş | GET/POST `/admin/login` | `login.ejs` | identity |
| Ürün Moderasyonu | GET `/admin/products` | `products.ejs` (+ `partials/product-detail.ejs`) | products → `products.md` |
| Satıcılar | GET `/admin/merchants` | `merchants.ejs` | merchants → `merchants-orders.md` |
| Siparişler | GET `/admin/orders` | `orders.ejs` | orders → `merchants-orders.md` |

## Giriş
- Route: GET/POST `/admin/login` — `admin/routes.js` — Template: `login.ejs`
- Forms: `input[name=email]` — type=email — required; `input[name=password]` — type=password — required; HTML kısıtı başka yok. Buton `#login-submit` "Giriş yap".
- Feedback: hata `#login-error` "E-posta ya da şifre hatalı" (HTTP 401; admin olmayan geçerli kullanıcıda da aynı). Başarı → `/admin/products`.
- Boş alan / geçersiz e-posta biçimi → tarayıcı balonu, istek gitmez.

## Ortak çerçeve (`partials/header.ejs`)
- Nav linkleri (metin): "Ürün Moderasyonu", "Satıcılar", "Siparişler" (aktifte `a.active`). Oturum e-postası `.logout .muted`. Çıkış `#logout-btn` "Çıkış" → POST `/admin/logout`.
- Flash: `#flash.flash-success | .flash-error`, metni servis/route'tan; 8 sn sonra `faded` sınıfı alır, DOM'da kalır.
- Aksiyon sonrası yönlendirme: Referer `/admin/` içeriyorsa ona, yoksa ekranın varsayılanına (PRG; flash bir kez gösterilir).
- Servis hataları flash'a `AppError.message` olarak düşer (örn. `"approved" durumundan "approved" durumuna geçilemez`). AppError olmayan hata → Express 500.

## Etiketler
- Kaynak `src/server.js` (`statusLabel`, `orderStatusLabel`):
  - Ürün: draft → "Taslak", pending → "Onayda", approved → "Onaylı", rejected → "Reddedildi"
  - Sipariş: created → "Yeni", approved → "Onaylandı", shipped → "Kargoda", cancelled → "İptal"
- İstisna: ürün detay parçası durum rozetinde **ham kodu** gösterir (`pending`), etiketi değil.

## Cross-panel handoffs
- Ürün onay/red → satıcı SPA'da durum + gerekçe görünür; satıcı doğrulama → satıcının submit'i açılır. Ayrıntı: `../cross-panel-flows.md`.
