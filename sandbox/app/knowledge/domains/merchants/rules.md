# Merchants — Rules

## doğrulama
- **Rule**: Doğrulama yalnızca admin tarafından yapılır ve geri alınamaz. Zaten doğrulanmış satıcıyı tekrar doğrulamak **hata değil**, 200 ile idempotent döner.
- **Applies To**: Merchant, `POST /api/merchants/:id/verify`, `POST /admin/merchants/:id/verify`.
- **Reason**: `docs/requirements.md` "Doğrulamayı admin yapar (geri alınamaz)".
- **Enforced By**: Service (`MerchantService.verify` — rol kontrolü + yalnızca `verified=1` yazan UPDATE; geri alma ucu yok).

## R1 bağlantısı
- Doğrulanmamış satıcının ürün göndermesi engeli products domain'inde: `domains/products/rules.md#r1-doğrulanmamış-satıcı`.
