# Products — Validation

Kaynak: `src/domain/validate.js` + `limits.js`. Tüm hatalı alanlar birlikte döner (`[{field, rule}]`, sıra: title, sku, price, stock). Kural sırası alan içinde: required → type → min/minLength → max/maxLength → pattern.
"required" = `undefined`, `null` ya da `""`. PATCH'te alan verilmemişse (`undefined`) atlanır, `null` / `""` → `required`. Gövde JSON değilse ya da Content-Type JSON değilse → `system/conventions.md#istek-gövdesi`.

## title
- Type: string · Constraints: trim'li uzunluk ≥3, ham uzunluk ≤100 · Applies To: create (zorunlu), PATCH (opsiyonel)
- Edge: verilmemiş / `null` / `""` → `required` (PATCH'te verilmemiş → atlanır); sayı → `type`; `"ab"` / `"  ab  "` / `"   "` → `minLength`; `"abc"` geçer; 100 karakter geçer; 101 → `maxLength`; 99 karakter + baş/son boşluk ile >100 ham → `maxLength` (trim'li hali sığsa bile). Create trim'leyip saklar; PATCH `"  abc  "` → 200, ham saklar (doğrulandı; `rules.md#düzenleme`).

## sku
- Type: string · Constraints: trim'li uzunluk ≥3, ham ≤32, `^[A-Z0-9-]+$`, satıcı içinde benzersiz (409) · Applies To: create
- Edge: verilmemiş / `null` / `""` → `required`; sayı → `type`; `"AB"` → `minLength` (doğrulandı); `" ABC "` → `pattern` (boşluk; doğrulandı); küçük harf / `_` → `pattern`; `"ABC"` geçer; 32 geçer; 33 → `maxLength`; PATCH'te gönderilirse yok sayılır (200, SKU değişmez; doğrulandı).

## price
- Type: number (JSON sayı) · Constraints: `v < 0.01` → `min`; `v >= 100000` → `max` · Applies To: create (zorunlu), PATCH (opsiyonel)
- Edge: verilmemiş / `null` / `""` → `required`; `"10"` (string) → `type`; `0`, negatif, `0.001` → `min`; `0.01` geçer (doğrulandı); `99999.99` geçer; **`100000` → `max`** (create ve PATCH; doğrulandı); `100000.01` → `max`; ondalık hane sayısı sınırsız (API yuvarlamaz).
- Çelişki: `docs/requirements.md` "0,01–100.000 TL (her iki sınır dahil)" ve `limits.js` yorumu "her iki sınır dahil" diyor, kod (`validate.js:price`) `>=` ile 100000'i reddediyor.

## stock
- Type: integer · Constraints: 0 ≤ v ≤ 10000 (dahil) · Applies To: create (zorunlu), PATCH (opsiyonel)
- Edge: verilmemiş / `null` / `""` → `required`; `1.5` / `"5"` → `type` (`1.0` JSON'da tam sayıdır, geçer); `-1` → `min`; `0` geçer; `10000` geçer (doğrulandı); `10001` → `max`.

## reason
- Type: string · Constraints: trim'li uzunluk ≥10, ham ≤500 · Applies To: `POST /api/products/:id/reject` (panel yolu doğrulamaz → `rules.md#r2-red-gerekçesi`)
- Edge: verilmemiş / `null` / `""` → `required`; sayı → `type`; 9 anlamlı karakter + boşluklar → `minLength` (doğrulandı); 10 geçer; 500 geçer; 501 ham → `maxLength` (doğrulandı). Trim'lenip saklanır. Doğrulama kayıt aramasından önce: olmayan id + geçersiz gerekçe → 422 (doğrulandı).
