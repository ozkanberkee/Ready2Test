# Identity — Roles / Permissions

Rol tabanlı; izin tablosu yok, kontroller kodda. Roller: admin (moderasyon, satıcı doğrulama, tüm verilere okuma), merchant (kendi ürünleri ve siparişleri), customer (onaylı ürünleri görme, sipariş). Domain bazlı matris: `domains/merchants/endpoints.md`, `domains/products/permissions.md`, `domains/orders/permissions.md`.

## Admin paneli erişimi
- Purpose: `/admin` paneline giriş. Required By: `role=admin`.
- Admin olmayan geçerli kullanıcı → 401 + "E-posta ya da şifre hatalı"; oturumsuz `/admin/*` → 302 `/admin/login` (`endpoints.md#admin-oturumu`).

## Satıcı paneli erişimi
- Purpose: `/merchant` SPA. Required By: `role=merchant` (yalnızca istemci tarafında).
- Admin/müşteri token alabilir ama SPA reddeder ("Bu panel yalnızca satıcılar içindir"); API tarafında engel yok.

## API erişimi
- Purpose: `/api` (Bearer token). Required By: her rol (token alma açık uç).
- Müşterinin arayüzü yok, yalnızca API.
