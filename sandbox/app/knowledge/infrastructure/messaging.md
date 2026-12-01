# Messaging — Transactional Outbox

## Outbox tablosu
- Alanlar: `id`, `type`, `payload` (JSON metin), `created_at`, `processed_at` (NULL = bekliyor), `error`.
- Yazan: `src/events/outbox.js` `publish(type, payload)` — çağıranın transaction'ı içinde.
- Olay kataloğu: `domains/orders/events.md` (tek olay: `OrderApproved`).

## Worker (`scripts/worker.js`)
- `npm run worker` → 2 sn aralıkla sürekli; `npm run worker -- --once` → bekleyenleri bir kez işler, "`N olay işlendi`" yazar, çıkar.
- `drain()`: `processed_at IS NULL` kayıtları `id` sırasıyla işler.
  - İşleyici varsa kendi transaction'ında çalışır → `processed_at` set, `error` NULL.
  - İşleyici yoksa → `processed_at` set, `error = "işleyici yok: <type>"`.
  - İşleyici hata fırlatırsa → transaction geri alınır, `processed_at` set, `error = <mesaj>`.
- **Retry yok**: hata alan olay işlenmiş sayılır, tekrar denenmez.
- İdempotency anahtarı yok; her olay bir kez çekilir (tek işçi varsayımı).

```
Worker reads -> outbox
Worker calls -> handlers.OrderApproved
Worker writes -> outbox.processed_at, outbox.error
```

## Test ortamı
- Sunucu olay işlemez; işçi otomatik çalışmaz. Olay etkisi için `--once` elle çalıştırılır (aynı `DB_FILE`).
