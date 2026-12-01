# Merchant Panel (`/merchant`)

SPA: vanilla JS (`public/merchant/app.js`), tek `#app` kökü, her çizimde `innerHTML` yeniden yazılır (eleman referansları bayatlar).
Veri: `fetch('/api/…')`, `Authorization: Bearer` token `sessionStorage['token']`. Locator: `data-testid` (35 kullanım).

| Ekran | Görünüm | Domain |
|---|---|---|
| Giriş | token yoksa | identity |
| Ürünlerim | `tab-products` (varsayılan) | products → `products.md` |
| Siparişler | `tab-orders` | orders → `orders.md` |

## Giriş
- Route: GET `/merchant` (statik `index.html`) → POST `/api/auth/token`.
- Forms: `[data-testid=login-email]` — type=email — required; `[data-testid=login-password]` — type=password — required; `name` attribute yok. Buton `[data-testid=login-submit]` "Giriş yap". Form `[data-testid=login-form]`.
- Feedback: `[data-testid=login-error]` = API mesajı ("E-posta ya da şifre hatalı"); merchant olmayan rol → "Bu panel yalnızca satıcılar içindir" (token saklanmaz). Boş alan → tarayıcı balonu.

## Çerçeve
- Başlık "Satıcı Paneli"; sekmeler `[data-testid=tab-products]` "Ürünlerim", `[data-testid=tab-orders]` "Siparişler" (`role=tab`, aktif `.active`); sekme değişimi listeyi yeniden yükler.
- Çıkış `[data-testid=logout]` "Çıkış": yalnız `sessionStorage` temizler, sunucuda token geçerli kalır.
- Herhangi bir API 401 → token silinir, giriş ekranı (oturum düşmesi: seed sonrası, 8 saat).
- Toast: `[data-testid=toast]` `.toast-success` (`role=status`) / `.toast-error` (`role=alert`), 6 sn sonra DOM'dan silinir; birden fazla üst üste olabilir.
- Listeler `?pageSize=50` → en yeni 50, sayfalama yok.

## Etiketler
- Kaynak `app.js` `STATUS` (tek sözlük, ürün+sipariş):
  - Ürün: draft "Taslak", pending "Onayda", approved "Onaylı", rejected "Reddedildi"
  - Sipariş: created "Yeni", approved **"Onaylı"** (admin panelinde "Onaylandı"), shipped "Kargoda", cancelled "İptal"

## Cross-panel handoffs
- `../cross-panel-flows.md`.
