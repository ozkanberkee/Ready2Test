# Glossary (iş terimleri)

- **Merchant / Satıcı** — ürün satan firma; `verified` bayrağı taşır. Doğrulanmamış satıcı onaya ürün gönderemez.
- **Verification / Doğrulama** — admin'in satıcıyı onaylaması. Geri alınamaz.
- **Product / Ürün** — satıcıya ait katalog kaydı; `(merchant, SKU)` benzersiz.
- **SKU** — satıcı içi stok kodu (büyük harf, rakam, tire).
- **Moderation / Moderasyon** — admin'in `pending` ürünü onaylaması ya da gerekçeyle reddetmesi.
- **Submit / Onaya gönderme** — satıcının ürünü `pending` yapması.
- **Reject reason / Red gerekçesi** — satıcının gördüğü red metni; ürün düzenlenince silinir.
- **Order / Sipariş** — müşterinin tek üründen 1–10 adetlik, tek kalemli siparişi.
- **Customer / Müşteri** — UI'ı yok, yalnızca API kullanır.
- **OrderApproved** — satıcı onayından sonra stok düşümünü tetikleyen olay.
- **Outbox** — olayların yazıldığı tablo; işçi tüketir.
- **Worker / İşçi** — outbox'ı tüketen ayrı process.
- **Actor** — kimliği doğrulanmış kullanıcı `{id, email, role, merchantId}`.

Not: ekranda görünen durum etiketleri panel başına farklıdır → `ui/admin/index.md`, `ui/merchant/index.md`.
