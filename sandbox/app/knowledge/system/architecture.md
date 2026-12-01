# Architecture

## Components
- **API server** (`src/server.js`, Express 4) — tek process; 3 yüzey + `GET /health` → `{ok:true}`.
  - `/api` JSON API (`src/api/routes.js`) — Bearer token.
  - `/admin` sunucu-render panel (`src/admin/routes.js`, EJS `src/views/admin`) — session cookie.
  - `/merchant` statik SPA (`public/merchant`), yalnızca `/api` çağırır.
  - `/` → 302 `/admin`; `/static` → `public/`; `/vendor/jquery.min.js`.
- **Services** (`src/services/*.service.js`) — iş kuralları + yetki kontrolü burada; route'lar incedir.
- **Domain** (`src/domain`) — `limits.js` (sabitler), `validate.js`, `states.js` (geçiş tabloları), `errors.js` (AppError).
- **Outbox worker** (`scripts/worker.js`) — ayrı process; sunucu olay işlemez.
- **Seed** (`scripts/seed.js`) — tabloları boşaltıp örnek veri yükler.

## Communication
```
MerchantSPA calls -> ApiRoutes
AdminPanel calls -> AdminRoutes            (form post + HTML fragment ajax)
ApiRoutes calls -> AuthService, MerchantService, ProductService, OrderService
AdminRoutes calls -> AuthService, MerchantService, ProductService, OrderService
OrderService publishes -> OrderApproved    (outbox tablosu)
Worker consumes -> OrderApproved
Worker writes -> products.stock
Services read_write -> SQLite              (getDb singleton)
```
- Admin paneli listeleri sahte `{role:'admin'}` actor'u ile, aksiyonları oturumdaki gerçek actor ile çağırır.

## Technology
- Node ≥20, Express 4, express-session, EJS 7, better-sqlite3 12, jQuery 4 (yalnızca admin).
- Bundler, TypeScript, test framework'ü yok.
- Ortam: `PORT`=3300, `DB_FILE`=`data/sandbox.db`, `SESSION_SECRET` (kodda dev varsayılanı var; gerçek ortamda set edilmeli).
