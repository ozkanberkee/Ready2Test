# Merchants — States

## Merchant.verified
- **States**: `unverified (0)` → `verified (1)`
- **Transitions**: `unverified -> verified` (admin doğrular); `verified -> verified` (idempotent, hata yok)
- **Illegal Transitions**: `verified -> unverified` — uç yok, kodla imkânsız.
- **Guards**: actor.role = admin; satıcı mevcut (yoksa 404).
- Görünen etiket (yalnızca admin paneli): "Doğrulanmış" / "Doğrulanmamış"; ürün detay parçasında "(doğrulanmış)" / "(doğrulanmamış)".
