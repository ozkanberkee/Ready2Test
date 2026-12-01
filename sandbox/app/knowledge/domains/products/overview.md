# Products — Overview

- **Purpose**: Satıcı kataloğu ve admin moderasyonu.
- **Responsibilities**: ürün oluşturma/düzenleme, onaya gönderme, admin onay/red, rol bazlı görünürlük.
- **Not Responsible For**: stok düşümü (orders + worker), satıcı doğrulama (merchants).
- **Dependencies**: `products depends_on -> merchants` (verified, R1), `products depends_on -> domain/states, domain/validate, domain/limits`.
- **Owned Entities**: Product (`entities.md`).
- **Owned Endpoints**: `/api/products*` (`endpoints.md`); admin `/admin/products*` (`ui/admin/products.md`).
- **Published Events**: yok. **Consumed Events**: yok (stok, `OrderApproved` işleyicisi tarafından doğrudan `products` tablosuna yazılır).
- **External Integrations**: yok.

```
ApiRoutes calls -> ProductService.{list,get,create,update,submit,approve,reject}
AdminRoutes calls -> ProductService.{list,get,approve,rejectUnchecked}
ProductService reads -> merchants.verified
ProductService writes -> products
OrderApprovedHandler writes -> products.stock
OrderService reads -> products (status, stock, price)
```
