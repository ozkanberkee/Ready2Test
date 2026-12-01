# ADR-0002 — İki farklı panel teknolojisi

Durum: koddan çıkarıldı (repo'da yazılı ADR yok).

- **Problem**: Admin ve satıcı farklı iş yüzeylerine ihtiyaç duyuyor; müşteri yalnızca API kullanıyor.
- **Decision**: Admin paneli sunucu-render (EJS + jQuery, form post, session); satıcı paneli `/api` üzerinde vanilla JS SPA (Bearer token, `sessionStorage`).
- **Reason**: Kod içinde gerekçe yazılı değil; sandbox iki farklı UI test stilini (legacy SSR ve API tabanlı SPA) temsil ediyor.
- **Consequences**:
  - Aynı servisler iki yoldan çağrılıyor ve yollar ayrışabiliyor: admin red aksiyonu `rejectUnchecked` kullanıyor, API `reject` (`domains/products/rules.md#r2-red-gerekçesi`).
  - Durum etiketleri panel başına ayrı sözlükte (`src/server.js` vs `public/merchant/app.js`) → etiketler farklı.
  - Admin panelinde test-id yok, satıcı panelinde var.
