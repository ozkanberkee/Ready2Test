# Merchant — Siparişler

## Sipariş listesi
- Route: SPA sekmesi `orders` → GET `/api/orders?pageSize=50` — Kod: `app.js` `renderOrders`/`bindOrders`
- Data: yalnız `merchant_id` = kendi siparişler, en yeni 50.
- Table `[data-testid=orders-table]`; satır `[data-testid=order-row][data-id]`; kolonlar `#id`, Ürün `#productId`, Adet, Toplam (2 hane), Durum `[data-testid=order-status]` (etiket, `index.md#etiketler`) + iptal sebebi `span.muted` (test-id yok; pratikte hep boş). Boş → "Sipariş yok".
- Actions:
  - "Onayla" `[data-testid=approve-order][data-id]` — yalnız `created` → POST `/api/orders/:id/approve` → toast "Sipariş onaylandı".
  - "Kargoya ver" `[data-testid=ship-order][data-id]` — yalnız `approved` → POST `/api/orders/:id/ship` → toast "Sipariş kargoya verildi".
  - Hata → toast API mesajı.
- Async: onay `OrderApproved` üretir; stok düşümü worker sonrası görünür (Ürünlerim sekmesine dönünce yeniden yüklenir) → `../cross-panel-flows.md#sipariş-ve-stok`.
- Test data: seed'de sipariş yok → müşteri token'ı ile `POST /api/orders` (ürün #1 → seller1, #6 → seller3).
- States: `domains/orders/states.md`.
