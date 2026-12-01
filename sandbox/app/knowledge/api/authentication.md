# API Authentication

## Token alma — `POST /api/auth/token` (açık uç)
- Input: `{email, password}`. Biri eksik/boş → 422 VALIDATION_FAILED, details `[{field:'email'|'password', rule:'required'}]` (ikisi de eksikse ikisi).
- E-posta `toLowerCase()` ile aranır → büyük/küçük harf duyarsız (doğrulandı).
- Yanlış e-posta/şifre → 401 UNAUTHENTICATED "E-posta ya da şifre hatalı".
- Başarı → 201 `{accessToken, expiresAt, role}`. Her rol token alabilir (rol filtrelemesi panelde).
- Token: 48 hex karakter rastgele, `tokens` tablosunda, TTL 8 saat (`config.tokenTtlHours`). Logout/iptal ucu yok.
- Şifre: scrypt + rastgele salt (`salt:hash`).

## Korunan uçlar
- Header: `Authorization: Bearer <token>`. Eksik, bozuk, bilinmeyen ya da süresi dolmuş → 401 UNAUTHENTICATED "Kimlik doğrulama gerekli".
- `requireAuth` 404 yakalayıcısından önce çalışır → token'sız bilinmeyen `/api/*` yolu 401, token'lı 404 (doğrulandı).
- `GET /api/me` → actor `{id, email, role, merchantId}` (merchantId admin/müşteride `null`).

## Yetki
- `requireRole('admin')` yalnızca `/merchants*` uçlarında; diğer rol kontrolleri servis katmanında → 403 FORBIDDEN.
- Rol matrisi: `domains/*/permissions.md`.

## Admin paneli (API dışı)
- Session cookie `sandbox.sid` (express-session, bellek store → sunucu yeniden başlayınca oturumlar düşer).
- Detay: `domains/identity/endpoints.md#admin-oturumu`.
