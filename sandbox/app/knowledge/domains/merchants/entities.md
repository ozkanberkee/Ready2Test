# Merchants — Entities

## Merchant (`merchants`)
- **Purpose**: ürün sahibi firma.
- **Fields**: `id`, `name`, `email` (UNIQUE), `verified` (0/1, varsayılan 0), `created_at`.
- **DTO**: `{id, name, email, verified: boolean, createdAt}`.
- **Relationships**: `Merchant has_many -> Product`; `Merchant has_many -> Order` (`orders.merchant_id`, denormalize); `Merchant has_many -> User` (role=merchant).
- **Business Constraints**: `rules.md`, durumlar `states.md`.
- **Persistence**: SQLite; oluşturma/düzenleme/silme ucu yok.
