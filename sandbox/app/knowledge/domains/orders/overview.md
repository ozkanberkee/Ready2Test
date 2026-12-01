# Orders — Overview

- **Purpose**: Müşteri siparişi ve satıcı karşılaması.
- **Responsibilities**: sipariş oluşturma (stok ön kontrolü), satıcı onayı (olay yayını), kargolama, rol bazlı görünürlük.
- **Not Responsible For**: ödeme (yok), iptal uçları (yok), stok düşümünün senkron yapılması (asenkron, worker).
- **Dependencies**: `orders depends_on -> products` (status, price, stock), `orders depends_on -> outbox`.
- **Owned Entities**: Order (`entities.md`).
- **Owned Endpoints**: `/api/orders*` (`endpoints.md`); admin `/admin/orders` salt okunur (`ui/admin/merchants-orders.md`).
- **Published Events**: `OrderApproved` (`events.md`). **Consumed Events**: `OrderApproved` (worker işleyicisi bu domain'de: `src/events/handlers.js`).
- **External Integrations**: yok.

```
ApiRoutes calls -> OrderService.{list,get,create,approve,ship}
OrderService reads -> products
OrderService writes -> orders
OrderService publishes -> OrderApproved
Worker calls -> OrderApprovedHandler
OrderApprovedHandler writes -> products.stock
```
