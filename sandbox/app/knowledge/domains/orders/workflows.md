# Orders — Workflows

## Sipariş karşılama
- **Trigger**: müşteri `POST /api/orders`.
- **Flow**:
  1. Create → `created` (R3 ön kontrolü, stok değişmez).
  2. Satıcı approve (SPA "Onayla") → `approved` + outbox `OrderApproved`.
  3. Worker (`npm run worker [-- --once]`) → işleyici → `products.stock -= quantity`.
  4. Satıcı ship (SPA "Kargoya ver") → `shipped`.
- **External Calls**: yok.
- **Database Changes**: `orders` insert/status; `outbox` insert + `processed_at`; `products.stock`.
- **Events**: `OrderApproved` (`events.md`).
- **Failure Conditions**: 403 rol; 404 görünmez/başkasının; 409 PRODUCT_NOT_AVAILABLE / INSUFFICIENT_STOCK / ILLEGAL_TRANSITION; 422 validation. Worker'da stok yetersizliği hata üretmez (`rules.md#r4-stok-düşümü`).
- **Zamanlama**: 2. ve 3. adım arasında stok eski değerdedir; worker çalışmadan ship yapılabilir (ship stok/olay durumuna bakmaz).
