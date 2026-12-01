# API Errors

Zarf: `{"error": {"code", "message", "details": []}}` — `details` yoksa `[]`. Üreten: `src/api/routes.js` hata middleware'i.

| HTTP | code | details | Kaynak |
|---|---|---|---|
| 401 | UNAUTHENTICATED | [] | token yok/geçersiz, yanlış giriş |
| 403 | FORBIDDEN | [] | rol uygun değil |
| 404 | NOT_FOUND | [] | kayıt yok / görünmüyor; bilinmeyen uç ("Uç nokta bulunamadı") |
| 422 | VALIDATION_FAILED | `[{field, rule}]` — tüm hatalı alanlar, kural sırasıyla | `domains/*/validation.md` |
| 409 | ILLEGAL_TRANSITION | `[{from, to}]` | mesaj: `"<from>" durumundan "<to>" durumuna geçilemez` |
| 409 | RULE_VIOLATION | `[{rule}]` | `MERCHANT_NOT_VERIFIED`, `PRODUCT_NOT_AVAILABLE`, `INSUFFICIENT_STOCK` |
| 409 | CONFLICT | [] | SKU tekrarı: `SKU "<sku>" zaten kullanılıyor` |
| 400 | BAD_REQUEST | [] | kodda tanımlı ama ulaşılamıyor (bkz. çelişki) |
| 500 | INTERNAL | [] | beklenmeyen hata, "Beklenmeyen hata" |

- `rule` değerleri: `required`, `type`, `minLength`, `maxLength`, `pattern`, `min`, `max`.
- Görünmeyen kayıt (başka satıcının ürünü, müşteriye onaysız ürün) 403 değil **404** döner.

## Çelişkiler
- Çelişki: `docs/requirements.md` "Tüm hatalar `{error:{…}}` biçimindedir" diyor, kod (`src/server.js` — `express.json()` router dışında) geçersiz JSON'da Express varsayılan **HTML 400** dönüyor; routes.js'teki `BAD_REQUEST` dalı hiç çalışmıyor (doğrulandı).
- Çelişki: aynı doküman yalnızca 401/403/404/422/409 listeliyor; kod ondalık `pageSize`/`page` ve tekrarlanan/nesne `status` query param'ı için 500 INTERNAL dönüyor (`product.service.js:list`, `order.service.js:list`; doğrulandı; `system/conventions.md#liste-sayfalama`).
