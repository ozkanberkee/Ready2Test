# Cross-Panel Flows

## Ürün moderasyonu
- Trigger: Satıcı SPA → "Kaydet" (draft) → "Onaya gönder" → durum "Onayda".
- Admin → Ürün Moderasyonu: satır `data-status=pending`, "Onayda"; "Onayla" ya da "Reddet"+gerekçe.
- Satıcı SPA (yeniden yükleme/sekme değişimi sonrası): "Onaylı" ya da "Reddedildi" + `[data-testid=reject-reason]` gerekçe metni.
- Reddedilen → "Düzenle" → "Taslak", gerekçe kaybolur → tekrar gönderilebilir.
- Arada çalışan job: yok (senkron).
- Not: panelden boş gerekçeyle red mümkün → satıcıda gerekçe satırı görünmez (boş string falsy). Çelişki #3.

## Satıcı doğrulama
- Trigger: seller2 (doğrulanmamış) SPA'da "Onaya gönder" → toast hata "Doğrulanmamış satıcı ürün gönderemez".
- Admin → Satıcılar: "Doğrula" → flash "Satıcı doğrulandı".
- Satıcı SPA: aynı buton artık başarılı → "Onayda". Job yok.

## Sipariş ve stok
- Trigger: müşteri (API) `POST /api/orders` → `created`.
- Satıcı SPA → Siparişler: "Yeni" → "Onayla" → "Onaylı". Admin → Siparişler: aynı sipariş "Onaylandı".
- Job: `npm run worker -- --once` → `OrderApproved` → ürün stoğu `-quantity`.
- Satıcı SPA → Ürünlerim: `[data-testid=product-stock]` yeni değer; admin listesi "Stok" kolonu aynı.
- Satıcı "Kargoya ver" → "Kargoda" (admin: "Kargoda"). Ship worker'ı beklemez.
- Stok yetersizliğinde iptal akışı kodda yok → çelişki #4 (`domains/orders/rules.md#r4-stok-düşümü`).
