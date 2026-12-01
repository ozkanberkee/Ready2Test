# qa-sandbox-app

Küçük bir pazaryeri uygulaması: satıcılar ürün ekler, admin ürünleri onaylar, müşteriler sipariş verir.
İş kuralları: [docs/requirements.md](docs/requirements.md).

## Çalıştırma

```bash
npm install
npm run seed      # veritabanını sıfırlar + örnek veri (sunucu açıkken de çalışır)
npm start         # http://localhost:3300
```

- Admin paneli: `/admin` (sunucu tarafında çizilir, jQuery)
- Satıcı paneli: `/merchant` (API kullanan tek sayfa uygulama)
- API: `/api` (Bearer token — `POST /api/auth/token`)
- Sağlık: `/health`

Ortam değişkenleri: `PORT` (3300), `DB_FILE` (`data/sandbox.db`), `SESSION_SECRET`.

## Arka plan işçisi

Olaylar (`outbox` tablosu) işçi tarafından işlenir. Sunucu olayları kendisi işlemez.

```bash
npm run worker            # sürekli
npm run worker -- --once  # bekleyenleri bir kez işle ve çık
```

## Örnek kullanıcılar (seed)

| Rol | E-posta | Şifre |
|---|---|---|
| Admin | admin@sandbox.test | Admin123! |
| Satıcı (doğrulanmış) | seller1@sandbox.test | Seller123! |
| Satıcı (doğrulanmamış) | seller2@sandbox.test | Seller123! |
| Satıcı (doğrulanmış) | seller3@sandbox.test | Seller123! |
| Müşteri | buyer1@sandbox.test, buyer2@sandbox.test | Buyer123! |

Bunlar yalnızca yerel deneme verisidir.
