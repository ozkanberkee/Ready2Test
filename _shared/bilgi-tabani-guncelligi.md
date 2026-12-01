# Ortak Prosedür: Bilgi tabanı güncelliği

`project-onboarding` yazar, `project-test` ve `feature-test` okur. Bu dosya bir skill değildir.

Bilgi tabanı (`knowledge/`) koddan üretilir ve zamanla geride kalır. Geride kalmış bir bilgi tabanından türetilen
senaryolar, uygulamada olmayan hatalar için kırmızı yanar ya da yeni davranışı hiç test etmez. Eski bilgi ancak bir
test kırıldığında fark edilmesin diye bilgi tabanı hangi koddan üretildiğini kaydeder; test skill'leri plan sunmadan
önce bunu kontrol eder.

## `knowledge/.meta.json` (onboarding yazar)

```json
{
  "kaynakCommit": "27a7ee1c4f…",
  "kaynakDal": "main",
  "uretildi": "2026-12-01",
  "kapsam": "tam",
  "domainIdKurali": "ana tablo adı, kebab-case, koddaki tekillik/çoğullukla"
}
```

- `kaynakCommit`: bilgi tabanının yazıldığı andaki `git rev-parse HEAD` (tam hash). Onboarding commit yapmaz; kullanıcı
  bilgi tabanını sonradan commit etse de anlamlı olan, içeriğin hangi kod durumuna göre yazıldığıdır. HEAD bir önceki
  bilgi tabanı commit'i olsa bile HEAD yazılır: karşılaştırma `knowledge/` ve `CLAUDE.md`'yi zaten dışarıda bıraktığı
  için sonuç, kodu son değiştiren commit'le aynıdır.
- `kapsam`: `tam` (tüm repo analiz edildi) ya da `kismi: <domain listesi>` (yalnızca bazı domain'ler yenilendi).
  Kısmi yenilemede yenilenmeyen domain'lerin eski commit'i `domainler` alanında tutulur:
  `"domainler": {"orders": "<commit>", "products": "<commit>"}`.
- Çalışma ağacında commit edilmemiş kod değişikliği varken üretildiyse `"kirliCalismaAgaci": true` yazılır.

## Kontrol (test skill'leri, plan sunmadan önce)

Hedef repoda, salt okunur:

```bash
git rev-list --count <kaynakCommit>..origin/<default_branch>                  # kaç commit geride
git diff --name-only <kaynakCommit>..origin/<default_branch> -- . ':!knowledge' ':!CLAUDE.md'   # değişen dosyalar
```

feature-test'te karşılaştırma noktası default branch değil, dalın ayrıldığı noktadır:
`git merge-base origin/<default_branch> origin/<branch>`. Dalın kendi değişiklikleri zaten diff'tir; bilgi tabanı ile
ayrılma noktası arasındaki fark ise "dal dışı eskime"dir.

Kodla ilgisi olmayan dosyalar (`.gitignore`, `README*`, CI tanımları, IDE ayarları, lisans) değişiklik sayılmaz;
"kodla ilgisiz" diye ayrıca sayılır ve eskime hesabına girmez. Commit sayısı tek başına ölçü değildir: yalnızca bu
tür dosyaları değiştiren commit'ler varsa sonuç "kapsamı etkileyen değişiklik yok"tur.

Değişen dosyalar, bilgi tabanındaki dosya referanslarıyla (`entities.md`, `endpoints.md`, `ui/**` içindeki
`Controller:` / `Template:` yolları) eşleştirilip domain'lere bağlanır.

| Durum | Planda ne olur |
|---|---|
| `.meta.json` yok | Plan başına: "Bilgi tabanının üretildiği commit bilinmiyor — güncellik ölçülemedi; onboarding refresh önerilir." |
| `kaynakCommit` hedef repoda yok (rebase / force push) | Aynı uyarı + "kaynak commit bulunamadı". |
| 0 commit geride | Tek satır: `Bilgi tabanı: güncel (<kısa hash>)`. |
| Geride ama değişen dosyalar kapsamdaki domain'lere dokunmuyor | Tek satır: `Bilgi tabanı: N commit geride, kapsamı etkileyen değişiklik yok`. |
| Kapsamdaki bir domain'e dokunan değişiklik var | Plan başında ayrı blok: domain → değişen dosyalar. O domain'in senaryoları "KB eski olabilir" notuyla işaretlenir; beklentisi değişen dosyalara dayanan senaryolar için kod okunarak doğrulanana kadar kesin beklenti yazılmaz (test-standards §1 kural 6 ile aynı ilke). Onboarding refresh önerilir. |
| Eşleşmeyen değişen dosya var (yeni modül, yeni route) | "Bilgi tabanında karşılığı olmayan değişiklik" listesi; senaryo üretilmez (test-standards §1 kural 4). |

Kontrol plan sunumunu durdurmaz; kararı kullanıcı verir: önce onboarding refresh mi, yoksa uyarılarla devam mı.
Kırmızı bir test §10'a göre sınıflandırılırken bu blok "stale knowledge base" ihtimalinin kanıtı olarak kullanılır.
