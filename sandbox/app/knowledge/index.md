# qa-sandbox-app — Knowledge Index

Küçük pazaryeri: satıcı ürün ekler → admin onaylar → müşteri sipariş verir → satıcı onaylar/kargolar.
Kaynak gereksinim: `docs/requirements.md` (R1–R5). Bu KB kodla karşılaştırılarak yazıldı — kaynak commit `bdf555c` (2026-12-01; kod `27a7ee1` ile aynı). Güncellik kaydı: `.meta.json`.

## Domains
- identity — kullanıcı, rol, token, admin oturumu → `domains/identity/`
- merchants — satıcı kaydı ve doğrulama → `domains/merchants/`
- products — katalog, moderasyon state machine → `domains/products/`
- orders — sipariş, OrderApproved olayı, stok düşümü → `domains/orders/`
- Domain id kuralı: mevcut id'ler korunur; yeni domain → sahip olduğu ana tablo adı, kebab-case, koddaki tekillik/çoğullukla.

## System
- Mimari: `system/architecture.md` · Terimler: `system/glossary.md`
- Ortak konvansiyonlar (sayfalama, query param, `:id` param, DTO): `system/conventions.md`
- Test profili + seed verisi: `system/test-profile.md`

## Infrastructure
- SQLite: `infrastructure/databases.md` · Outbox/işçi: `infrastructure/messaging.md`
- Yok: cache, dosya depolama, dış entegrasyon, API versiyonlama.

## API
- Kimlik doğrulama: `api/authentication.md` · Hata zarfı: `api/errors.md`

## UI (iki panel, farklı teknoloji)
- Admin (SSR, EJS+jQuery): `ui/admin/index.md`
- Satıcı (SPA, `/api` kullanır): `ui/merchant/index.md`
- Paneller arası akışlar: `ui/cross-panel-flows.md`

## Decisions
- `decisions/adr-0001-outbox-worker.md` · `decisions/adr-0002-two-panels.md` (koddan çıkarıldı, repo'da ADR yok)

## Açık çelişkiler
1. Fiyat üst sınırı 100.000 dahil mi → `domains/products/validation.md#price`
2. Onaya gönderme geçiş tablosunu atlıyor (approved/rejected → pending) → `domains/products/states.md#çelişkiler`
3. Panelden red gerekçesi doğrulanmıyor — boş, <10 ve >500 karakter kabul (R2) → `domains/products/rules.md#r2-red-gerekçesi`
4. Stok negatife düşebiliyor, INSUFFICIENT_STOCK iptali yok (R4) → `domains/orders/rules.md#r4-stok-düşümü`
5. Satıcı başka satıcının sipariş detayını görebiliyor (R5) → `domains/orders/permissions.md#çelişki`
6. Her hata zarf/kod sözleşmesine uymuyor (geçersiz JSON → HTML 400; ondalık sayfalama ve dizi/nesne query param → 500) → `api/errors.md#çelişkiler`
7. Kod içi: başlık oluşturmada trim'leniyor, PATCH'te trim'lenmiyor → `domains/products/rules.md#düzenleme`
8. Kod içi: `approved -> cancelled` geçiş tablosunda var, hiçbir kod yolu kullanmıyor → `domains/orders/states.md#çelişkiler`
