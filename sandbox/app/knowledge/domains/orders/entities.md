# Orders — Entities

## Order (`orders`)
- **Purpose**: tek ürün, tek kalemli müşteri siparişi.
- **Fields**: `id`, `customer_id` (users.id), `product_id`, `merchant_id` (üründen kopyalanır), `quantity`, `total` (REAL), `status` (varsayılan `created`), `cancel_reason`, `created_at`, `updated_at`.
- **DTO**: `{id, customerId, productId, merchantId, quantity, total, status, cancelReason, createdAt, updatedAt}`.
- **Relationships**: `Order belongs_to -> User(customer)`; `Order belongs_to -> Product`; `Order belongs_to -> Merchant` (denormalize, kapsam filtresi için).
- **Business Constraints**: `total = round(price × quantity × 100) / 100` sipariş anındaki fiyatla, sonradan değişmez. Kurallar `rules.md`, durumlar `states.md`.
- **Persistence**: SQLite; silme/iptal ucu yok. Index yalnızca PK.
