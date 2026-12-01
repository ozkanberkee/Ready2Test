# Orders — Events

## OrderApproved
- **Publisher**: `OrderService.approve` (status=approved ile aynı transaction, outbox'a yazılır).
- **Consumers**: `handlers.OrderApproved` (`src/events/handlers.js`), `scripts/worker.js` üzerinden.
- **Payload Summary**: `{orderId, productId, quantity}`.
- **Consumer davranışı**: sipariş yoksa ya da `approved` değilse no-op; aksi halde `products.stock -= quantity`, `updated_at` güncellenir. Stok kontrolü yok → `rules.md#r4-stok-düşümü`.
- **Teslim**: her olay bir kez işlenir; hata olursa `error` yazılır, retry yok (`infrastructure/messaging.md`).

```
OrderService publishes -> OrderApproved
OrderApproved consumed_by -> OrderApprovedHandler
OrderApprovedHandler writes -> Product.stock
```
