# Identity — Entities

## User (`users`)
- **Purpose**: giriş yapan hesap.
- **Fields**: `id`, `email` (UNIQUE, küçük harf saklanır), `password_hash` (`salt:hash`, scrypt 32 byte), `role` (admin|merchant|customer, CHECK), `merchant_id` (yalnızca merchant rolünde dolu).
- **Relationships**: `User belongs_to -> Merchant` (role=merchant); `User has_many -> Token`; `User has_many -> Order` (role=customer, `orders.customer_id`).
- **Business Constraints**: bir satıcı firmasına birden fazla user bağlanabilir (şema izin veriyor; seed'de 1:1).
- **Persistence**: SQLite; oluşturma ucu yok.

## Token (`tokens`)
- **Purpose**: API Bearer token.
- **Fields**: `token` (PK, 48 hex), `user_id`, `expires_at` (ISO, +8 saat).
- **Relationships**: `Token belongs_to -> User`.
- **Business Constraints**: süresi dolan token reddedilir ama silinmez; iptal mekanizması yok; seed tümünü siler.

## Actor (DTO, saklanmaz)
- `{id, email, role, merchantId}` — servislerin yetki kararında kullandığı nesne.
