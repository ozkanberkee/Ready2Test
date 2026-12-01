# Identity — Overview

- **Purpose**: Kullanıcı kimliği, rol ve oturum/token yönetimi.
- **Responsibilities**: şifre doğrulama (scrypt), API token üretimi/çözümleme, admin session, actor nesnesi üretme.
- **Not Responsible For**: kullanıcı kaydı/şifre değişimi (uç yok; kullanıcılar yalnızca seed ile), satıcı doğrulama (merchants).
- **Dependencies**: `identity depends_on -> SQLite`, `identity reads -> merchants` (user.merchant_id).
- **Owned Entities**: User, Token (`entities.md`).
- **Owned Endpoints**: `POST /api/auth/token`, `GET /api/me`, admin `/admin/login`, `/admin/logout` (`endpoints.md`).
- **Published / Consumed Events**: yok.
- **External Integrations**: yok.

```
ApiRoutes.requireAuth calls -> AuthService.actorFromToken
AdminRoutes.requireAdmin calls -> AuthService.actorById
AuthService writes -> tokens
SeedScript calls -> AuthService.hashPassword
```
