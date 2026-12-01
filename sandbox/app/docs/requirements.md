# Pazaryeri Sandbox — Ürün Gereksinimleri

Bu doküman ürün ekibinin onayladığı iş kurallarıdır. Kod bu kurallara uymak zorundadır.

## Roller
- **Admin**: Tüm satıcıları, ürünleri ve siparişleri görür. Satıcı doğrular, ürün onaylar/reddeder. Admin paneli (`/admin`) yalnızca admin içindir.
- **Satıcı (merchant)**: Yalnızca kendi ürünlerini ve kendi ürünlerine gelen siparişleri görür/yönetir. Satıcı paneli (`/merchant`).
- **Müşteri (customer)**: Yalnızca onaylı ürünleri görür, sipariş verir, yalnızca kendi siparişlerini görür. Arayüzü yok, API kullanır.

## Satıcı
- Yeni satıcı **doğrulanmamış** başlar. Doğrulamayı admin yapar (geri alınamaz).
- **R1** Doğrulanmamış satıcı ürün oluşturabilir ama ürününü onaya **gönderemez**.

## Ürün
- Alanlar: başlık 3–100 karakter; SKU 3–32 karakter, `A-Z 0-9 -` ve satıcı içinde benzersiz;
  fiyat 0,01–100.000 TL (**her iki sınır dahil**); stok 0–10.000 tam sayı.
- Durumlar: `draft` (taslak) → `pending` (onayda) → `approved` (onaylı) | `rejected` (reddedildi).
- Geçişler:
  - `draft → pending`: satıcı onaya gönderir (R1 geçerli).
  - `pending → approved`: admin onaylar.
  - `pending → rejected`: admin reddeder; **red gerekçesi zorunlu, 10–500 karakter** (R2). Panelden ve API'dan aynı kural.
  - `rejected → draft`: satıcı ürünü düzenleyince taslağa döner, gerekçe silinir.
- Bunların dışındaki her geçiş **yasaktır** (ör. onaylı ürün tekrar onaya gönderilemez, reddedilen ürün düzenlenmeden tekrar gönderilemez).
- Ürün yalnızca `draft` ve `rejected` durumunda düzenlenebilir.

## Sipariş
- Müşteri onaylı bir üründen 1–10 adet sipariş verir. Sipariş anında stok yeterli olmalı (R3). Toplam = fiyat × adet.
- Durumlar: `created` → `approved` → `shipped`; `cancelled`.
- `created → approved`: ürünün satıcısı onaylar. Onay **OrderApproved** olayını yayınlar.
- **R4** OrderApproved işlenince stok adet kadar düşer. **Stok hiçbir zaman negatif olamaz**: işlem anında stok yetmiyorsa
  sipariş `cancelled` olur, iptal sebebi `INSUFFICIENT_STOCK` yazılır, stok değişmez.
- `approved → shipped`: satıcı kargoya verir.
- Olaylar arka plan işçisi tarafından işlenir (`npm run worker`). Test ortamında işçi sürekli çalışmaz; tek sefer `npm run worker -- --once`.

## Görünürlük / yetki
- **R5** Satıcı başka satıcının ürününü ya da siparişini göremez, değiştiremez (liste ve detay dahil).
- Müşteri başkasının siparişini göremez.

## API hata sözleşmesi
Tüm hatalar `{"error": {"code": "...", "message": "...", "details": [...]}}` biçimindedir.
`401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `422 VALIDATION_FAILED` (details: `[{field, rule}]`),
`409 ILLEGAL_TRANSITION`, `409 RULE_VIOLATION` (details: `[{rule}]`), `409 CONFLICT`.
