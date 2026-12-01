# Admin — Satıcılar ve Siparişler

## Satıcılar
- Route: GET `/admin/merchants` — Controller: `admin/routes.js` — Template: `src/views/admin/merchants.ejs`
- Data: `MerchantService.list({verified})`, tümü (sayfalama yok), id ASC.
- Filters: `select#filter-verified` — `""` "Tümü", `yes` "Doğrulanmış", `no` "Doğrulanmamış"; "Filtrele".
- Table: `#merchants-table`, `tr[data-id]`; kolonlar #, Ad, E-posta, Durum ("Doğrulanmış"/"Doğrulanmamış"), aksiyon. Boş → "Kayıt yok".
- Actions: "Doğrula" → POST `/admin/merchants/:id/verify` → `MerchantService.verify` — locator: `tr[data-id=X] [data-action=verify]` — yalnız doğrulanmamış satırda.
- Feedback: flash "Satıcı doğrulandı"; yok olan ya da sayı olmayan id → "Satıcı bulunamadı" (error; doğrulandı). Yönlendirme varsayılanı `/admin/merchants`.
- Test data: seed satıcı #2 Ege Seramik doğrulanmamış (tek). Doğrulama geri alınamaz → testte seed ile sıfırla.
- States: `domains/merchants/states.md`.

## Siparişler (salt okunur)
- Route: GET `/admin/orders` — Controller: `admin/routes.js` — Template: `src/views/admin/orders.ejs`
- Data: `OrderService.list({role:'admin'}, {status, pageSize:50})` → en yeni 50; "Toplam N sipariş".
- Filters: `select#filter-order-status` — `""` "Tüm durumlar", created/approved/shipped/cancelled → "Yeni"/"Onaylandı"/"Kargoda"/"İptal".
- Table: `#orders-table`, `tr[data-id][data-status]`; kolonlar #, Ürün (`#<productId>`), Satıcı (`#<merchantId>`), Adet, Toplam (2 hane), Durum (`span.badge` etiket), İptal sebebi. Boş → "Kayıt yok".
- Actions: yok.
- Test data: seed'de sipariş yok → API ile müşteri olarak oluştur.
- States: `domains/orders/states.md`.
