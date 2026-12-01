# Orders — States

## Order.status
- **States**: `created` → `approved` → `shipped`; `cancelled`
- **Transitions** (`src/domain/states.js` ORDER_TRANSITIONS):
  - `created -> approved` (ürünün satıcısı; OrderApproved yayınlar)
  - `approved -> shipped` (ürünün satıcısı)
  - `approved -> cancelled` (dokümana göre sistem, stok yetersizliğinde — R4; kodda hiçbir yol kullanmıyor, bkz. Çelişkiler)
- **Illegal Transitions** (API'den denenebilenler): `created -> shipped`, `shipped -> approved`
- **Guards**: actor.role = merchant ve `order.merchant_id = actor.merchantId`.
- Beklenen hata: 409 ILLEGAL_TRANSITION `[{from, to}]`.
- Etiketler panel başına: `ui/admin/index.md#etiketler`, `ui/merchant/index.md#etiketler`.

## Notlar
- Aynı duruma geçiş de yasak: `approved` siparişi tekrar onaylamak, `shipped` siparişi tekrar kargolamak → 409.
- `shipped` ve `cancelled` terminal. `cancelled`'a ulaşan kod yolu olmadığından `cancelled -> approved` / `cancelled -> shipped` denenemez; `cancel_reason` hep NULL.
- İptal/silme ucu yok.

## Çelişkiler
- Çelişki: `docs/requirements.md` R4 "stok yetmiyorsa sipariş `cancelled` olur" diyor ve `ORDER_TRANSITIONS` `approved -> cancelled`'ı tanımlıyor, kod (`handlers.js:OrderApproved`, `order.service.js`) bu geçişi hiçbir yolda yapmıyor (kod içi tutarsızlık + doküman). Bkz. `rules.md#r4-stok-düşümü`.
