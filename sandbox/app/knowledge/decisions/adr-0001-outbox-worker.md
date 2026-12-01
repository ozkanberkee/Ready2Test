# ADR-0001 — Stok düşümü için outbox + ayrı işçi

Durum: koddan çıkarıldı (repo'da yazılı ADR yok).

- **Problem**: Sipariş onayı stok düşümünü tetiklemeli; onay isteği ile stok işlemi ayrışmalı ama olay kaybolmamalı.
- **Decision**: `orders.approve` durum değişikliği ile `OrderApproved` outbox kaydını tek transaction'da yazar; `scripts/worker.js` ayrı process olarak outbox'ı tüketir.
- **Reason**: Olay ile durum değişikliği atomik; sunucu dış kuyruk altyapısı gerektirmez (aynı SQLite).
- **Consequences**:
  - Stok düşümü asenkron → onaydan hemen sonra stok değişmemiş görünür.
  - İşçi çalışmazsa stok hiç düşmez; testte `npm run worker -- --once` gerekir.
  - Retry yok; hata alan olay `error` ile işlenmiş sayılır.
  - Stok kontrolü işleyicide yapılmadığından R4 karşılanmıyor (`domains/orders/rules.md#r4-stok-düşümü`).
