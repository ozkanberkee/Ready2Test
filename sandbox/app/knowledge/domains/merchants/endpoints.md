# Merchants — Endpoints

Authentication: bkz. `api/authentication.md`. Tüm API uçları `requireRole('admin')` → diğer roller 403.

## GET /api/merchants
- Input: `?verified=yes|no` — başka her değer (boş, `true`, `1`) filtre uygulamaz, tümünü döner.
- Output: Merchant DTO dizisi (sayfalama **yok**, `id ASC`).

## GET /api/merchants/:id
- Output: Merchant DTO. Yok → 404 "Satıcı bulunamadı". `:id` kuralı: `system/conventions.md#path-param-id`.

## POST /api/merchants/:id/verify
- Purpose: satıcıyı doğrula. Output: güncel DTO (`verified: true`).
- Business Rules: `rules.md#doğrulama`. Yok → 404.
- Calls: `MerchantService.verify`.

## Admin paneli
- `GET /admin/merchants`, `POST /admin/merchants/:id/verify` → `ui/admin/merchants-orders.md`.
