# Ortak Prosedür: Bilgi tabanı güncelliği

`project-onboarding` yazar; `project-test`, `feature-test`, `hub-audit`, `orchestrator` ve CI birleşme işi okur. Bu
dosya bir skill değildir.

Bilgi tabanı (`knowledge/`) koddan üretilir ve zamanla geride kalır. Geride kalmış bir bilgi tabanından türetilen
senaryolar, uygulamada olmayan hatalar için kırmızı yanar ya da yeni davranışı hiç test etmez. Eski bilgi ancak bir
test kırıldığında fark edilmesin diye bilgi tabanı hangi koddan üretildiğini kaydeder; bayatlık iki yerde yakalanır:

1. **Test yazılırken** (aşağıdaki "Kontrol"): plan sunulmadan önce.
2. **Kod varsayılan dala birleşince** ("Birleşmede yenileme"): bayatlık bir sonraki test yazımını beklemeden
   yenileme MR'ı olarak gelir.

## `knowledge/.meta.json` (onboarding yazar)

```json
{
  "sourceCommit": "27a7ee1c4f…",
  "sourceBranch": "main",
  "generated": "2026-12-01",
  "scope": "full",
  "domainIdRule": "ana tablo adı, kebab-case, koddaki tekillik/çoğullukla",
  "domains": { "orders": "27a7ee1c4f…", "products": "1b2c3d4e5f…" }
}
```

- `sourceCommit`: bilgi tabanının yazıldığı andaki `git rev-parse HEAD` (tam hash). Onboarding commit yapmaz; kullanıcı
  bilgi tabanını sonradan commit etse de anlamlı olan, içeriğin hangi kod durumuna göre yazıldığıdır. HEAD bir önceki
  bilgi tabanı commit'i olsa bile HEAD yazılır: karşılaştırma `knowledge/` ve `CLAUDE.md`'yi zaten dışarıda bıraktığı
  için sonuç, kodu son değiştiren commit'le aynıdır.
- `scope`: `full` (tüm repo analiz edildi) ya da `partial: <domain listesi>` (yalnızca bazı domain'ler yenilendi).
- `domains`: domain başına o domain'in yazıldığı commit. Kısmi yenilemede yalnızca yenilenen domain'lerin değeri
  değişir; diğerleri eski commit'inde kalır. Alan yoksa her domain `sourceCommit`'e göre ölçülür.
- Çalışma ağacında commit edilmemiş kod değişikliği varken üretildiyse `"dirtyWorkTree": true` yazılır.
- 0.27.0 öncesi anahtarlar (`kaynakCommit`, `kaynakDal`, `uretildi`, `kapsam`, `domainler`, `kirliCalismaAgaci`;
  değerler `tam` / `kismi:`) okunmaya devam eder (`docs/naming.md`). Onboarding bir sonraki yazımda yeni anahtarlara geçer.

## Ölçüm aracı

```bash
node <skills>/_shared/tools/kb-drift.mjs <local_path> [--ref <rev>] [--hub <hub> --project <ad>] [--json <dosya>] [--check]
```

Salt okunur, LLM kullanmaz. `--ref` verilmezse `origin/<default_branch>`. Bilgi tabanı da aynı ref'ten okunur (çalışma
ağacındaki commit edilmemiş değişiklikler sonucu değiştirmez). Çıktı kapsam (scope) başınadır:

- Kapsamlar: `domains/<d>/` → `<d>`, `ui/<panel>/` → `ui/<panel>`, `ui/*.md` → `ui`, diğer üst klasörler adıyla
  (`system`, `api`, `infrastructure`, `integrations`), `index.md` → `index`. ADR'ler (`decisions/`) tarihtir, kapsam değildir.
- Değişen bir kod dosyası, onu anan kapsamlara bağlanır. Anma = bilgi tabanı dosyasında geçen dosya yolu (`src/x.js`)
  ya da yol sonu (`order.service.js:cancel`). Bilgi tabanının kendi iç linkleri (`rules.md#…`) sayılmaz.
- Kapsam durumu:
  - `current`: andığı dosyaların hiçbiri değişmedi.
  - `stale`: andığı ve yalnızca kendisinin sahiplendiği bir dosya değişti (`direct`).
  - `check`: değişen dosyayı başka bir domain de anıyor ya da onu anan başka bir kapsam değişiklikten sonra yenilendi
    (`shared`). Değişiklik bu kapsamı etkilemiyor olabilir; yenilemede bakılır, tek başına yenileme gerektirmez.
  - `unknown`: kaynak commit yok ya da repoda bulunamıyor (rebase / force push).
- `unmapped`: hiçbir kapsamın anmadığı değişen dosyalar (yeni modül, yeni route). Bilgi tabanında karşılığı yoktur.
- `unrelated`: kodla ilgisiz dosyalar (`.gitignore`, `README*`, `LICENSE*`, `CHANGELOG*`, CI tanımları, IDE ayarları,
  `CLAUDE.md`, `AGENTS.md`); sayılmaz. Commit sayısı (`behind`) da yalnızca kod değiştiren commit'leri sayar.
- `--hub`: varsayılan dala bilgi tabanı yazıldıktan sonra birleşmiş hub koşularını (`runs/<run>/`) listeler: dalın
  commit'i, son plan dosyası ve işçilerin `kb-stale` geri bildirimleri. Bunlar yenilemenin ipuçlarıdır: feature-test
  planlarındaki "Stale referanslar" bölümü, dal birleşince bilgi tabanında neyin değişeceğini zaten yazar.
- `--check`: `stale`, `unknown` ya da bilgi tabanı yoksa çıkış kodu 1.

## Kontrol (test skill'leri, plan sunmadan önce)

Hedef repoda `kb-drift.mjs <local_path>` çalıştırılır. feature-test'te karşılaştırma noktası default branch değil,
dalın ayrıldığı noktadır: `--ref $(git merge-base origin/<default_branch> origin/<branch>)`. Dalın kendi değişiklikleri
zaten diff'tir; bilgi tabanı ile ayrılma noktası arasındaki fark ise "dal dışı eskime"dir.

| Durum | Planda ne olur |
|---|---|
| `.meta.json` yok (`status: unknown`, `meta: null`) | Plan başına: "Bilgi tabanının üretildiği commit bilinmiyor — güncellik ölçülemedi; onboarding refresh önerilir." |
| Kapsamdaki domain `unknown` | Aynı uyarı + "kaynak commit bulunamadı". |
| Kapsamdaki domain'ler `current` | Tek satır: `Bilgi tabanı: güncel (<kısa hash>)`. |
| Kapsamdaki domain'ler yalnızca `check` | Tek satır: `Bilgi tabanı: N commit geride; ortak dosyalar değişti (<liste>), kapsamı etkilemiyor olabilir`. |
| Kapsamdaki bir domain `stale` | Plan başında ayrı blok: domain → değişen dosyalar. O domain'in senaryoları "KB eski olabilir" notuyla işaretlenir; beklentisi değişen dosyalara dayanan senaryolar için kod okunarak doğrulanana kadar kesin beklenti yazılmaz (test-standards §1 kural 6 ile aynı ilke). Onboarding refresh önerilir. |
| `unmapped` dolu | "Bilgi tabanında karşılığı olmayan değişiklik" listesi; senaryo üretilmez (test-standards §1 kural 4). |

Kontrol plan sunumunu durdurmaz; kararı kullanıcı verir: önce onboarding refresh mi, yoksa uyarılarla devam mı.
Kırmızı bir test §10'a göre sınıflandırılırken bu blok "stale knowledge base" ihtimalinin kanıtı olarak kullanılır.

## Birleşmede yenileme (CI, `merge` olayı)

Hedef reponun varsayılan dalına her push'ta hub'a `NOBETCI_EVENT=merge` gelir (şablon:
`templates/orchestrator-gitlab-ci.yml` → `nobetci-kb` işi; GitHub: `orchestrator-github-actions.yml` → `kb` işi).

1. İş hedef repoyu klonlar ve `kb-drift.mjs --hub . --project <ad> --json kb-drift.json` çalıştırır. Durum `current`
   ya da yalnızca `check` ise iş biter, Claude başlamaz, maliyet yoktur.
2. `stale` ya da `unmapped` varsa `project-onboarding` başsız yenileme modunda çalışır (onboarding → "Başsız yenileme"):
   yalnızca `stale` kapsamlar ve `unmapped` dosyalar yenilenir, ipuçları (`hints`) okunur.
3. İş, yazılan `knowledge/` değişikliklerini hedef repoda `nobetci/kb-refresh` dalına commit edip MR/PR açar.
   **MR'ı birleştirmek yenilemenin onayıdır**; iş varsayılan dala yazmaz. Dal her seferinde güncel varsayılan daldan
   yeniden kurulur ve zorla push edilir: birleşmemiş önceki yenileme kaybolmaz, çünkü `.meta.json` hâlâ eski commit'i
   gösterdiği için yeni koşu aynı değişiklikleri de kapsar. Böylece hep tek açık yenileme MR'ı olur.
4. MR açıklaması onboarding'in yazdığı özettir: yenilenen kapsamlar, değişen maddeler, yeni ve kapanan çelişkiler.

Bu iş hedef repoya **dal yazma** yetkisi ister (`TARGET_KB_PUSH_TOKEN`, varsayılan dal korumalı). Ekip bunu istemiyorsa
`nobetci-kb` işi eklenmez; bayatlık yine "Kontrol" ile test yazılırken yakalanır ve hub-audit raporunda görünür.
