# Merchant — Ürünlerim

## Yeni ürün formu
- Route: SPA sekmesi `products` → POST `/api/products` — Kod: `app.js` `renderProducts`/`bindProducts`
- Forms (`[data-testid=product-form]`):
  - `title` — `[data-testid=product-title]` — text — HTML kısıtı yok
  - `sku` — `[data-testid=product-sku]` — text — HTML kısıtı yok
  - `price` — `[data-testid=product-price]` — type=number, step=0.01 — min/max/required yok
  - `stock` — `[data-testid=product-stock-input]` — type=number, step yok (varsayılan 1) — min/max/required yok
  - Buton `[data-testid=create-product]` "Kaydet".
- Client davranışı: price/stock boşsa `undefined` gönderilir → sunucu `required`; dolu ise `Number()`. Title/SKU olduğu gibi.
- Tarayıcı kısıtları: price'ta 2'den fazla ondalık (örn. `10.005`) ve stock'ta ondalık (`1.5`) → tarayıcı balonu, istek gitmez. Sayı olmayan metin number input'ta boş değer verir → "Zorunlu".
- Feedback:
  - Başarı: toast "Ürün kaydedildi", form temizlenir, liste yenilenir.
  - Hata: toast = API mesajı ("Geçersiz alanlar var", `SKU "X" zaten kullanılıyor`, …); alan hataları `[data-testid=error-<field>]` (`error-title`, `error-sku`, `error-price`, `error-stock`), metinler: required "Zorunlu", minLength "Çok kısa", maxLength "Çok uzun", pattern "Geçersiz biçim", min "Çok küçük", max "Çok büyük", type "Geçersiz değer". Girilen değerler korunur.
- Sunucu kuralları: `domains/products/validation.md` (fiyat 100000 → "Çok büyük", çelişki #1).

## Ürün listesi
- Data: GET `/api/products?pageSize=50` (yalnız kendi ürünleri).
- Table `[data-testid=products-table]`; satır `[data-testid=product-row][data-id][data-sku]`; kolonlar SKU, Başlık, Fiyat (2 hane), Stok `[data-testid=product-stock]`, Durum `[data-testid=product-status]` (etiket), gerekçe `[data-testid=reject-reason]` (varsa). Boş → "Henüz ürün yok".
- Actions:
  - "Onaya gönder" `[data-testid=submit-product][data-id]` — yalnız `draft` → POST submit → toast "Ürün onaya gönderildi" ya da hata mesajı (doğrulanmamış satıcı: "Doğrulanmamış satıcı ürün gönderemez").
  - "Düzenle" `[data-testid=edit-product][data-id]` — `draft` ve `rejected` → `window.prompt('Yeni başlık', mevcut)` (native dialog; iptal → işlem yok) → PATCH `{title}` → toast "Ürün güncellendi". Yalnız başlık düzenlenir; rejected → draft olur, gerekçe kaybolur.
- Test data: seller1 (m1, doğrulanmış) → #3 draft, #4 rejected; seller2 (m2, doğrulanmamış) → #5 draft (submit R1 hatası).
- States: `domains/products/states.md`.
