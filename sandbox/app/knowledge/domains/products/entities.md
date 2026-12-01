# Products — Entities

## Product (`products`)
- **Purpose**: satıcıya ait satılabilir kalem.
- **Fields**: `id`, `merchant_id`, `sku`, `title`, `price` (REAL), `stock` (INTEGER), `status` (varsayılan `draft`), `reject_reason` (NULL olabilir), `created_at`, `updated_at`.
- **DTO**: `{id, merchantId, sku, title, price, stock, status, rejectReason, createdAt, updatedAt}`.
- **Relationships**: `Product belongs_to -> Merchant`; `Product has_many -> Order`.
- **Business Constraints**: alan sınırları `validation.md`; durumlar `states.md`; kurallar `rules.md`.
- **Persistence**: SQLite; `UNIQUE (merchant_id, sku)` (farklı satıcılar aynı SKU'yu kullanabilir). Silme ucu yok.
- **Mutability**: `sku` oluşturulduktan sonra değiştirilemez (PATCH yok sayar); `merchant_id` actor'dan gelir, body'den alınmaz.
