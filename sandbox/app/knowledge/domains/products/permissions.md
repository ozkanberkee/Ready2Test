# Products — Permissions

Enforced By: Service (`visibleRow`, `ownRow`, rol kontrolleri); API route'unda rol middleware'i yok. Görünmeyen kayıt 404 (403 değil). Admin paneli admin satırlarını kullanır (`ui/admin/products.md`).

## list
- Purpose: ürün listeleme (`GET /api/products`). Required By: her rol.
- admin: hepsi (+`merchantId` filtresi) · merchant: yalnızca kendi ürünleri · customer: yalnızca `approved`.
- Müşteri `?status=draft` verirse filtre `approved` ile AND'lenir → boş liste. Merchant/customer `?merchantId` yok sayılır.

## get
- Purpose: ürün detayı (`GET /api/products/:id`). Required By: her rol.
- admin: hepsi · merchant: kendi; başkasının → 404 · customer: `approved`; diğer → 404.

## create
- Purpose: ürün oluşturma (`POST /api/products`). Required By: merchant (kendi adına).
- admin, customer → 403.

## update
- Purpose: ürün düzenleme (`PATCH /api/products/:id`). Required By: merchant, kendi ürünü.
- Başka satıcının ürünü → 404 · admin, customer → 403.

## submit
- Purpose: onaya gönderme (`POST /api/products/:id/submit`). Required By: merchant, kendi ürünü.
- Başka satıcının ürünü → 404 · admin, customer → 403.

## approve
- Purpose: ürün onaylama (`POST /api/products/:id/approve`, panel tekli/toplu). Required By: admin.
- merchant, customer → 403.

## reject
- Purpose: ürün reddetme (`POST /api/products/:id/reject`, panel modalı). Required By: admin.
- merchant, customer → 403.
