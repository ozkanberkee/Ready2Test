# Products — Rules

## r1-doğrulanmamış-satıcı
- **Rule**: Doğrulanmamış satıcı ürün **oluşturabilir** ama onaya **gönderemez** → 409 RULE_VIOLATION `MERCHANT_NOT_VERIFIED`, "Doğrulanmamış satıcı ürün gönderemez".
- **Applies To**: `POST /api/products/:id/submit`. Kontrol `pending` kontrolünden sonra.
- **Enforced By**: Service (`ProductService.submit`). Doğrulama ürünün satıcısına (`products.merchant_id`) bakar.

## r2-red-gerekçesi
- **Rule**: Red için gerekçe zorunlu, 10–500 karakter (`validation.md#reason`); panelden ve API'dan aynı kural (doküman).
- **Applies To**: `POST /api/products/:id/reject`, `POST /admin/products/:id/reject`.
- **Enforced By**: Service — yalnızca API yolunda (`ProductService.reject` → `validate.rejectReason`).
- Çelişki: `docs/requirements.md` "Panelden ve API'dan aynı kural" diyor, kod (`src/admin/routes.js` → `ProductService.rejectUnchecked`) panelde uzunluk kontrolü **yapmıyor**: boş, 10 karakterden kısa ve 500 karakterden uzun gerekçe kabul edilir, trim'lenip kaydedilir (boş → `""`, 600 karakter → kaydedilir; doğrulandı). Panel modalındaki ipucu "Gerekçe en az 10 karakter olmalıdır" da kodla çelişiyor; textarea'da HTML kısıtı yok.

## düzenleme
- **Rule**: Yalnızca `draft`/`rejected` düzenlenebilir; düzenleme sonrası durum `draft`, `reject_reason` NULL. Değişmeyen alanlar eski değeri korur.
- **Applies To**: `PATCH /api/products/:id`. **Enforced By**: Service (`ProductService.update`).
- Çelişki: `product.service.js:create` başlığı trim'leyip saklıyor, kod (`product.service.js:update`) PATCH'te ham saklıyor → `"  abc  "` PATCH sonrası `"  abc  "` döner (doğrulandı; kod içi tutarsızlık).

## sku-benzersizliği
- **Rule**: SKU satıcı içinde benzersiz → 409 CONFLICT `SKU "<sku>" zaten kullanılıyor`. Farklı satıcıda aynı SKU serbest. Karşılaştırma birebir (pattern zaten büyük harf zorunlu).
- **Enforced By**: Service (ön kontrol) + DB `UNIQUE(merchant_id, sku)`.

## görünürlük
- `permissions.md`. Görünmeyen kayıt 404 (403 değil) — R5.

## Stok
- Ürün stoğu yalnızca PATCH ve `OrderApproved` işleyicisi ile değişir → `domains/orders/rules.md#r4-stok-düşümü`.
