# Admin — Ürün Moderasyonu

## Ürün listesi
- Route: GET `/admin/products` — Controller: `admin/routes.js` (products list) — Template: `src/views/admin/products.ejs`
- Purpose: tüm ürünleri görmek, pending olanları onaylamak/reddetmek.
- Data: `ProductService.list({role:'admin'}, {status, merchantId, pageSize:50})` → yalnızca en yeni 50 (id DESC), sayfalama yok. Alt bilgi "Toplam N ürün" (filtre sonrası toplam).
- Filters (GET form): `select#filter-status` (`""` "Tüm durumlar", draft/pending/approved/rejected → etiketler `index.md#etiketler`), `select#filter-merchant` (`""` "Tüm satıcılar" + satıcı adları, value=id), buton "Filtrele" (id yok — `form.filters button[type=submit]`). Query: `?status=&merchant=`.
- Table: `#products-table`, satır `tr[data-id][data-status]`; kolonlar: checkbox, #, SKU, Başlık (link), Satıcı adı, Fiyat (2 hane), Stok, Durum (`span.badge.badge-<status>` etiket), aksiyonlar. Boş → `td.empty` "Kayıt yok".
- Actions:
  - "Onayla" → POST `/admin/products/:id/approve` → `ProductService.approve` — locator: `tr[data-id=X] [data-action=approve]` — yalnızca `pending` satırlarda.
  - "Reddet" → reddet modalını açar — locator: `tr[data-id=X] [data-action=reject]` (`.open-reject`) — yalnızca `pending`.
  - Toplu: `input[name=ids][value=X]`, `#select-all`; `#bulk-approve` "Seçilenleri onayla" seçim yokken `disabled`; `#selected-count` "N seçili".
  - "CSV" (`a.btn` href `/admin/products.csv`) → `urunler.csv`, başlık `id,sku,title,price,stock,status`, en yeni 50, **filtreleri yok sayar**, title JSON-tırnaklı.
  - Başlık linki `.detail-link[data-id]` → ajax GET `/admin/products/:id/fragment` (HTML) → `aside#detail-panel`.
- Forms: Onayla butonu `#bulk-form` içinde submit+`formaction` → seçili `ids` de gönderilir, route yok sayar.
- Feedback (flash): "Ürün onaylandı"; "Ürün reddedildi"; toplu: "`N` ürün onaylandı" (success) ya da "`N` ürün onaylandı, `M` ürün onaylanamadı (#a, #b)" (error; sayı olmayan id listede "#NaN" görünür — doğrudan POST'ta, doğrulandı); boş seçim "Ürün seçilmedi" (UI buton disabled olduğundan yalnız doğrudan POST'ta); hata → servis mesajı.
- Async: yok.
- Test data: seed #2, #7 `pending`; #1, #6 `approved`; #3, #5 `draft`; #4 `rejected`.
- States: pending → approved / rejected (`domains/products/states.md`).

## Reddet modalı
- `#reject-modal` (hidden), `form#reject-form` (action JS ile `/admin/products/:id/reject`), `textarea[name=reason]` (açılışta temizlenir, odaklanır).
- Forms: `reason` — textarea — zorunlu değil — client-side kural yok — HTML kısıtları: yok (required/minlength/maxlength yok). Sunucu boş, <10 ve >500 karakteri kabul eder (600 karakter doğrulandı).
- İpucu metni `p.hint`: "Gerekçe en az 10 karakter olmalıdır; satıcı bu metni görür." — sunucu uygulamıyor (Çelişki: `domains/products/rules.md#r2-red-gerekçesi`).
- Butonlar: `.modal-cancel` "Vazgeç" (kapatır), `#reject-confirm` "Reddet".
- Route: POST `/admin/products/:id/reject` → `ProductService.rejectUnchecked` (yalnız durum kontrolü). Flash "Ürün reddedildi" ya da geçiş hatası.

## Ürün detay paneli
- Route: GET `/admin/products/:id/fragment` — Template: `partials/product-detail.ejs`. Hata/yok → 404 `<p class="muted">Ürün bulunamadı</p>`.
- İçerik: `.detail[data-id]`, `h2` başlık, SKU, Satıcı + "(doğrulanmış)"/"(doğrulanmamış)", Fiyat "x.xx TL", Stok, Durum (ham kod), `dd.reject-reason` (varsa), Güncellendi.
- Kapat: `.detail-close` (aria-label "Kapat") → panel gizlenir, içi boşaltılır.
