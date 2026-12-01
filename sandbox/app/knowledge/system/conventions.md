# Conventions

## JSON / DTO
- API camelCase döner (`merchantId`, `rejectReason`, `cancelReason`, `createdAt`); DB snake_case.
- Tarihler SQLite `datetime('now')` metni (UTC, `YYYY-MM-DD HH:MM:SS`); token `expiresAt` ISO-8601.
- Para `REAL` (TL); yuvarlama yalnızca sipariş toplamında: `round(price*qty*100)/100`.
- Oluşturma 201 (`POST /auth/token`, `/products`, `/orders`); diğer başarılar 200.

## Path param `:id`
- `Number(req.params.id)`. Sayı olmayan (`abc`) ya da ondalık (`1.5`) → kayıt bulunamaz → 404 NOT_FOUND (doğrulandı).
- Rol kontrolü kayıt aramasından önce: yanlış rol → 403 (kayıt var ya da yok).

## Liste sayfalama (`GET /products`, `GET /orders`)
Kod: `size = min(max(Number(pageSize) || 20, 1), 50)`, `page = max(Number(page) || 1, 1)`, `OFFSET (page-1)*size`.
Yanıt: `{items, page, pageSize, total}`; `total` = filtre sonrası toplam.

| girdi | pageSize sonucu | page sonucu |
|---|---|---|
| verilmemiş / boş / `0` / `abc` | 20 | 1 |
| negatif (`-5`) | 1 | 1 |
| alt sınır `1` | 1 | 1 |
| üst sınır `50` | 50 | — |
| üst+1 `51` | 50 | — |
| ondalık (`2.5`) | **500 INTERNAL** (SQLite datatype mismatch; doğrulandı) | `page: 1.5` döner; offset tamsayıysa (size çift) çalışır, değilse 500 (doğrulandı) |
| son sayfadan sonrası (`999`) | — | `items: []`, `total` doğru |

- `Number()` semantiği: `1e1` → 10, ` 5` (baştaki boşluk) → 5.
- Sıralama sabit `id DESC`; parametreyle değişmez.
- `status` filtresi birebir eşleşme; bilinmeyen değer → boş liste (hata yok). Tekrarlanan (`?status=a&status=b`) ya da nesne (`?status[x]=a`) → **500 INTERNAL** (dizi/nesne SQLite'a bağlanamıyor; doğrulandı) → `api/errors.md#çelişkiler`.
- `merchantId` (yalnız admin, `GET /products`): `Number(merchantId)`; `abc`, `0`, `1.5` → boş liste, hata yok (doğrulandı). Boş string → filtre yok. Merchant/customer'da yok sayılır.
- Admin paneli listeleri sabit `pageSize: 50`, sayfalama UI'ı yok → yalnızca en yeni 50 kayıt görünür.

## İstek gövdesi
- `/api` yalnızca `Content-Type: application/json` gövdeyi okur. Başka Content-Type (ör. `text/plain`) → gövde yok sayılır → zorunlu alanlar `required` ile 422 (doğrulandı).
- JSON dizi gövde (`[]`) → alanlar `undefined` → `required` (doğrulandı). Bozuk JSON → `api/errors.md#çelişkiler`.

## Hata
- Zarf ve kodlar: `api/errors.md`. Servisler `AppError` fırlatır; admin paneli bunu flash mesajına çevirir (`ui/admin/index.md`).
