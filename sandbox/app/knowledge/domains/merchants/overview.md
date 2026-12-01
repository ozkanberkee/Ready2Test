# Merchants — Overview

- **Purpose**: Satıcı firmalarının kaydı ve doğrulanması.
- **Responsibilities**: satıcı listeleme/detay, admin doğrulaması (geri alınamaz).
- **Not Responsible For**: satıcı oluşturma (uç yok, yalnızca seed), satıcı kullanıcıları (identity), ürün gönderme kuralı uygulaması (products — R1'i okur).
- **Dependencies**: `MerchantService depends_on -> SQLite`.
- **Owned Entities**: Merchant (`entities.md`).
- **Owned Endpoints**: `GET /api/merchants`, `GET /api/merchants/:id`, `POST /api/merchants/:id/verify`; admin `/admin/merchants*` (`endpoints.md`).
- **Published / Consumed Events**: yok.
- **External Integrations**: yok.

```
ProductService.submit reads -> Merchant.verified
AdminProductsScreen reads -> MerchantService.list   (filtre + satıcı adı)
MerchantService writes -> merchants
```
