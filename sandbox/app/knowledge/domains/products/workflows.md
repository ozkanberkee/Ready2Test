# Products — Workflows

## Ürün yaşam döngüsü (moderasyon)
- **Trigger**: satıcı `POST /api/products` (SPA "Kaydet").
- **Flow**:
  1. Create → `draft`.
  2. Satıcı submit → `pending` (R1: `rules.md#r1-doğrulanmamış-satıcı`).
  3. Admin approve (API ya da panel tekli/toplu) → `approved` → müşteriye görünür, sipariş alınabilir.
  4. ya da Admin reject + gerekçe → `rejected` (R2: `rules.md#r2-red-gerekçesi`).
  5. Satıcı PATCH → `draft`, gerekçe silinir → 2'ye döner.
- **External Calls**: yok. **Events**: yok.
- **Database Changes**: `products.status`, `reject_reason`, `updated_at`.
- **Failure Conditions**: 403 rol; 404 sahiplik; 409 ILLEGAL_TRANSITION; 409 MERCHANT_NOT_VERIFIED; 422 validation; 409 CONFLICT (SKU).

## Toplu onay (yalnız admin paneli)
- **Trigger**: `POST /admin/products/bulk-approve` (`ids` çoklu).
- **Flow**: her id ayrı `ProductService.approve`; hatalılar toplanır, başarılılar commit edilir (tümü-ya-da-hiç değil).
- **Failure Conditions**: id listesi boş → "Ürün seçilmedi"; pending olmayan/olmayan id → başarısız listesine. Mesajlar `ui/admin/products.md`.
