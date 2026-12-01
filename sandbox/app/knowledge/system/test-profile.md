# Test Profile

## Stack
- Backend: Node ≥20 + Express 4     - Frontend: EJS + jQuery (admin), framework'süz vanilla JS SPA (satıcı)
- Auth: API → opak Bearer token (8 saat, DB'de); admin → session cookie `sandbox.sid`   - Async: outbox tablosu + ayrı işçi   - DB: SQLite (better-sqlite3, WAL)
- Mevcut testler: yok

## Sınıflandırma (test-standards §0.1)
- R (çizim): hibrit — karma proje, modüllere bak      - V (veri): API (`/api`, OpenAPI yok) + sayfa (admin form post)
- K (kayıt): API + seed (`npm run seed`)               - L (locator): test-id (satıcı) / legacy (admin)
- Kanıt: `src/views/admin/*.ejs` + `public/admin/admin.js` (jQuery, form post, `/fragment` HTML ajax); `public/merchant/app.js` fetch → `/api`; `data-testid` 35 kullanım (28 farklı test-id + dinamik `error-<field>`) yalnızca `app.js`'te, admin'de 0.

## Modüller
- Admin paneli (`/admin`): R=sunucu V=sayfa K=seed L=legacy (`#id`, `[name]`, `[data-action]`, `tr[data-id][data-status]`)
- Satıcı paneli (`/merchant`): R=istemci V=API K=API L=test-id
- Müşteri: UI yok; yalnızca API.

## Test yaklaşımı (test-standards §0.2)
- Birincil katman: API (tüm kurallar servislerde, API'den erişilebilir)   - ui_primary önerisi: false
- Locator: satıcı → `data-testid`; admin → `#id` / `[data-action]` / `tr[data-id]` (stabil, test-id yok)
- Test verisi: `npm run seed` ile sıfırla (sunucu açıkken güvenli; `DB_FILE` yolu "prod" içeriyorsa reddeder). Senaryoya özel kayıt API ile (satıcı token'ı → ürün, müşteri token'ı → sipariş, admin token'ı → onay/red).
- Dış servis / ağ: dış bağımlılık yok, mock gerekmez.
- Asenkron: işçi test ortamında çalışmaz → stok etkisini kontrol etmeden önce aynı `DB_FILE` ile `npm run worker -- --once`. Sonuç `outbox.processed_at` / `outbox.error`'da görülür.

## Seed verisi (şifreler: `README.md` "Örnek kullanıcılar")
- Satıcılar: #1 Anadolu Tekstil (doğrulanmış) · #2 Ege Seramik (doğrulanmamış) · #3 Karadeniz Çay (doğrulanmış)
- Kullanıcılar (`@sandbox.test`): #1 admin · #2 seller1→m1 · #3 seller2→m2 · #4 seller3→m3 · #5 buyer1 · #6 buyer2
- Ürünler: #1 AT-HAVLU-01 approved stok 40 (m1) · #2 AT-NEVRESIM-02 pending 12 (m1) · #3 AT-PESTEMAL-03 draft 0 (m1) · #4 AT-BORNOZ-04 rejected 5 + gerekçe (m1) · #5 ES-KUPA-01 draft 30 (m2) · #6 KC-SIYAH-01 approved 100 (m3) · #7 KC-YESIL-02 pending 3 (m3)
- Sipariş ve outbox kaydı yok.

## Riskler / notlar
- Admin panelinde `data-testid` yok → eklenmesi önerilir; mevcut id/attribute kancaları şimdilik yeterli.
- Seed tüm token'ları siler → seed sonrası API token'ları geçersiz (401).
- 8 açık çelişki (`index.md`, 2'si kod içi) → beklenen sonuç ürün kararı ister.
- Tekrarlanan/nesne query param'ı (`?status=a&status=b`) ve ondalık sayfalama 500 döner → negatif API testlerinde beklenti `api/errors.md#çelişkiler`.
- Admin POST formlarında CSRF token yok → aksiyonlar doğrudan POST ile tetiklenebilir.
