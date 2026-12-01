# Orders — Permissions

Enforced By: Service (`scope`, `canView`, `ownMerchantRow`). Admin paneli siparişleri yalnızca okur.

## list
- Purpose: sipariş listeleme (`GET /api/orders`). Required By: her rol.
- admin: hepsi · merchant: `merchant_id` = kendi · customer: yalnızca kendi.

## get
- Purpose: sipariş detayı (`GET /api/orders/:id`). Required By: her rol.
- admin: hepsi · merchant: **herhangi bir sipariş** (bkz. Çelişki) · customer: kendi; başkasının → 404.

## create
- Purpose: sipariş verme (`POST /api/orders`). Required By: customer.
- admin, merchant → 403.

## approve
- Purpose: sipariş onayı (`POST /api/orders/:id/approve`). Required By: merchant, kendi ürününün siparişi.
- Başka satıcının siparişi → 404 · admin, customer → 403.

## ship
- Purpose: kargolama (`POST /api/orders/:id/ship`). Required By: merchant, kendi ürününün siparişi.
- Başka satıcının siparişi → 404 · admin, customer → 403.

## Çelişki
- Çelişki: `docs/requirements.md` R5 "Satıcı başka satıcının ürününü ya da siparişini göremez (liste ve detay dahil)" diyor, kod (`order.service.js:canView`) merchant rolü için her siparişte `true` döner → `GET /api/orders/:id` başka satıcının siparişini 200 ile döndürür (doğrulandı). Liste (`scope`) ve approve/ship (`ownMerchantRow`) doğru kapsamlı.
