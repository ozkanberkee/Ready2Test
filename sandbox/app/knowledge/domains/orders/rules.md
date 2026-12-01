# Orders — Rules

## r3-sipariş-anında-stok
- **Rule**: Sipariş anında `quantity ≤ product.stock` olmalı (eşitlik geçer); aksi 409 `INSUFFICIENT_STOCK`.
- **Applies To**: `POST /api/orders`. **Enforced By**: Service (`OrderService.create`).
- Not: stok rezerve edilmez → aynı stoğa karşı birden fazla sipariş oluşturulabilir.

## r4-stok-düşümü
- **Rule (doküman)**: OrderApproved işlenince stok adet kadar düşer; stok hiçbir zaman negatif olamaz; yetmiyorsa sipariş `cancelled`, `cancel_reason = INSUFFICIENT_STOCK`, stok değişmez.
- **Applies To**: `OrderApproved` işleyicisi (`src/events/handlers.js`), Order, Product.stock.
- **Enforced By (kod)**: Worker işleyicisi — yalnızca sipariş hâlâ `approved` ise `stock = stock - quantity`; başka kontrol yok. DB'de CHECK yok.
- Çelişki: `docs/requirements.md` R4 "stok hiçbir zaman negatif olamaz … sipariş `cancelled` olur" diyor, kod (`handlers.js:OrderApproved`) stok kontrolü yapmadan düşüyor → stok **negatife** iner, sipariş `approved` kalır, `INSUFFICIENT_STOCK` iptali hiç üretilmez. Örnek akış: stok 3 → iki ayrı 2 adetlik sipariş (her biri R3'ü geçer) → ikisi de onaylanır → worker → stok −1.
- Çelişki: `src/domain/states.js` `ORDER_TRANSITIONS` `approved -> cancelled`'ı ("yalnızca sistem (stok yetersiz)") tanımlıyor, kod (`handlers.js:OrderApproved`) bu geçişi hiç yapmıyor (kod içi tutarsızlık; `states.md#çelişkiler`).

## toplam
- **Rule**: `total = round(price × quantity × 100) / 100`, sipariş anındaki fiyat. **Enforced By**: Service.

## görünürlük
- `permissions.md`.
