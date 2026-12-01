# Orders — Validation

Kaynak: `src/domain/validate.js:orderCreate`. Hatalar birlikte döner (sıra: productId, quantity). "required" = `undefined`, `null`, `""`.

## productId
- Type: integer (JSON sayı) · Constraints: 1 ≤ v ≤ `Number.MAX_SAFE_INTEGER` · Applies To: `POST /api/orders`
- Edge: verilmemiş / `null` / `""` → `required`; `"1"` (string) / `1.5` → `type`; `0`, negatif → `min`; `2^53` (9007199254740992) → `max` (doğrulandı); var olmayan id → doğrulamayı geçer, sonra 409 `PRODUCT_NOT_AVAILABLE` (doğrulandı).

## quantity
- Type: integer · Constraints: 1 ≤ v ≤ 10 (dahil) · Applies To: `POST /api/orders`
- Edge: verilmemiş / `null` / `""` → `required`; `"2"` / `1.5` → `type`; `0`, negatif → `min`; `1` geçer; `10` geçer (doğrulandı); `11` → `max`. Stok ön kontrolü doğrulamadan sonra (`rules.md#r3-sipariş-anında-stok`).
