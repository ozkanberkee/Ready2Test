# Products — Endpoints

Authentication: bkz. `api/authentication.md`. Permission matrisi: `permissions.md`. Hata kodları: `api/errors.md`.
Kontrol sırası her uçta: **rol (403) → kayıt/sahiplik (404) → durum (409) / doğrulama (422)** — sıra aşağıda belirtilmiştir.

## GET /api/products
- Input: `?status`, `?merchantId` (yalnız admin'de uygulanır), `?page`, `?pageSize` → `system/conventions.md#liste-sayfalama`.
- Output: `{items: Product[], page, pageSize, total}`; kapsam `permissions.md`.

## GET /api/products/:id
- Output: Product. Görünmeyen → 404 "Ürün bulunamadı".

## POST /api/products
- Purpose: taslak ürün oluştur. Input: `{title, sku, price, stock}`.
- Sıra: rol≠merchant 403 → validation 422 → SKU tekrarı 409 CONFLICT → 201 Product (`status: draft`, title trim'lenmiş).
- Business Rules: `rules.md#sku-benzersizliği`, `validation.md`.

## PATCH /api/products/:id
- Input: `{title?, price?, stock?}` (diğer alanlar yok sayılır). Boş body `{}` geçerli.
- Sıra: 403 → 404 → durum draft/rejected değilse 409 ILLEGAL_TRANSITION (`<status>`→`draft`) → validation 422 → 200.
- Etki: `status = draft`, `reject_reason = NULL` (`rules.md#düzenleme`).

## POST /api/products/:id/submit
- Sıra: 403 → 404 → `pending` ise 409 ILLEGAL_TRANSITION → satıcı doğrulanmamışsa 409 RULE_VIOLATION `MERCHANT_NOT_VERIFIED` → 200 `pending`.
- Business Rules: `rules.md#r1-doğrulanmamış-satıcı`, `states.md#çelişkiler`.

## POST /api/products/:id/approve
- Sıra: rol≠admin 403 → 404 → durum≠pending 409 → 200 `approved`.

## POST /api/products/:id/reject
- Input: `{reason}`.
- Sıra: rol≠admin 403 → validation 422 (kayıttan **önce**: yok olan id'de de geçersiz gerekçe 422 verir) → 404 → durum≠pending 409 → 200 `rejected`, `rejectReason` trim'lenmiş.
- Business Rules: `rules.md#r2-red-gerekçesi`.
