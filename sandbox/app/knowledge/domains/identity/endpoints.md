# Identity — Endpoints

## POST /api/auth/token
- Purpose: token al. Authentication: yok. Permission: herkes.
- Input/Output/Hatalar: `api/authentication.md#token-alma`.
- Calls: `AuthService.login` → `AuthService.issueToken`.

## GET /api/me
- Purpose: mevcut actor. Authentication: bkz. `api/authentication.md`. Permission: her rol.
- Output: `{id, email, role, merchantId}`.

## Admin oturumu
- `GET /admin/login` → giriş formu (`ui/admin/index.md#giriş`).
- `POST /admin/login` (urlencoded `email`, `password`):
  - Kullanıcı yok / şifre yanlış / rol admin değil → **401** + form tekrar çizilir, mesaj "E-posta ya da şifre hatalı", e-posta alanı korunur.
  - Başarı → `session.userId` set, 302 `/admin/products`.
- `POST /admin/logout` → session yok edilir, 302 `/admin/login`.
- Diğer tüm `/admin/*` (login hariç): `requireAdmin` — session yok ya da kullanıcı artık admin değil → 302 `/admin/login` (401 değil).
- Calls: `AuthService.login`, `AuthService.actorById`.
