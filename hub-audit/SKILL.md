---
name: hub-audit
description: Audits an existing test hub (the folder with projects.yaml and the playwright-bdd suites created by project-test / feature-test) against the Nöbetçi standards and produces a prioritized findings report — missing mandatory tags, @domain tags that no longer match the knowledge base, duplicate or unused step definitions, credentials in feature files, environment-wide resets, URLs or direct HTTP in steps, stale quarantine, missing scaffold parts (preflight, sweep, ESLint rules), and an outdated ai_qa_skills_version. Read-only: it never edits the hub; fixes go through project-test as GÜNCELLE items. Use when a user wants a health check of a hub, before upgrading a hub to a newer skills version, or before putting a hub into CI.
---

# hub-audit

Bir test hub'ının sağlık kontrolü. Hub = bu skill'in çalıştırıldığı dizin (`pwd`), içinde `projects.yaml` bulunur.

**Hub'da hiçbir dosya değiştirilmez.** Tek çıktı rapordur (`<hub>/reports/denetim-<tarih>.md`, `reports/` zaten
`.gitignore`'da). Düzeltmeler kullanıcı isterse `project-test` ile GÜNCELLE maddeleri olarak yapılır; böylece onay
akışı ve standartlar aynı kalır.

`<skills>` = bu skill klasörünün bir üstü (install.sh ile kurulduysa `~/.claude/skills`, plugin olarak kurulduysa plugin kökü); `_shared/` oradadır. Kurulu sürüm: `node <skills>/_shared/tools/version.mjs` (junction kurulumunda `<skills>/VERSION` dosyası yoktur).

**İşçi modu:** `orchestrator` bir görev dosyası verdiyse (`../_shared/orchestration/contract.md`) yalnızca `apply`
modu vardır: adımlar aynen yapılır, rapor yolu `outputs.report`'a, öncelik sırasına göre bulgu sayıları `summary`'e yazılır,
sonuç `done`. Düzeltme önerileri `suggestion` geri bildirimi olur; denetim hiçbir şeyi düzeltmez.

## Adımlar

### 1. Kayıt ve sürüm

- `projects.yaml`'ı doğrula: `python <skills>/_shared/tools/validate-projects.py projects.yaml` (bkz.
  `../_shared/scaffold-bootstrap.md`). Geçersizse hataları rapora yaz ve devam et; denetim diğer kontrolleri yine yapar.
- Hub sürümü (`ai_qa_skills_version`) ile skill sürümü (`node <skills>/_shared/tools/version.mjs`) farklıysa, `CHANGELOG.md`'de aradaki
  sürümlerin **Hub'a etkisi** maddelerini listele; her madde için hub'da karşılanıp karşılanmadığını kontrol et.

### 2. Statik denetim (araç)

```bash
node <skills>/_shared/tools/hub-check.mjs . --json <scratch>/denetim.json
```

Aracın kontrolleri (kural referanslarıyla birlikte raporlar; aynı bulguyu tek satırda toplar):

| Kontrol | Kural |
|---|---|
| Her senaryoda `@domain` / `@layer` / `@risk` (Feature etiketleri dahil) | test-standards §9 |
| `@domain` değeri hedef projenin `knowledge/domains/` id'leriyle aynı mı | §9 |
| Kopya step tanımı; hiçbir senaryoda (Outline Examples'ı açılarak) kullanılmayan step | test-plan-approval D |
| `.env` değerlerinin feature / kod dosyalarında geçmesi (değerler yazdırılmaz) | §3, §4.11 |
| Ortamın tamamını sıfırlayan komut; seed eden `globalSetup` (çağrılmayan dosyadaki ölü kod ayrı) | §7 kural 8 |
| Step'te URL, `page.goto`, servis örnekleme; `waitForTimeout`, `test.only`, XPath | §4.13, §5.2–5.4, §12 |
| `@blocked` sebepsiz; `@quarantine` süresi (hub git deposuysa `git blame` ile) | test-board, §11 |
| Mobil hub (`type: mobile` ya da `webdriverio`): `@platform` etiketi; `pause` beklemesi; indeks / sınıf adı locator'ı; metin locator'ı oranı (bütçe %25); doğrulanmamış iOS kimliği sayısı (`// ios: unverified`) | mobile.md §7–§9 |
| Preflight, sweep, ESLint step kuralları, `BRANCH_ONLY_TICKETS`, `workers: 1` gerekçesi, `.gitignore` | §7.2, §7 kural 9, §12, scaffold-bootstrap |
| CI tanımı (GitLab / GitHub Actions) var mı; varsa doctor ve sweep adımları (`.gitlab-ci.yml`'in `include: local:` ile aldığı dosyalar, ör. orkestratör işi `.gitlab/nobetci.yml`, dahil) | §7.2, §7 kural 9, scaffold-bootstrap |

### 3. Yargı gerektiren kontroller (sen yaparsın)

Araç metin eşleştirir; şunları sen okuyup değerlendir. Her biri için yalnızca gerçekten gördüğün örnekleri yaz,
emin olmadığını "şüpheli" diye işaretle:

1. **Anlamca kopya step'ler:** Farklı yazılmış ama aynı ön koşulu kuran step'ler ("giriş yapmış kullanıcı" /
   "oturum açmış kullanıcı"). Step tanım listesinden aday çiftleri çıkar, gövdelerine bakarak doğrula.
2. **Doğrulamasız Then:** Gövdesinde `expect` (ya da projenin assertion yardımcısı) olmayan Then step'leri (§3).
3. **Step metninde teknik detay:** Selector, HTTP metodu, status kodu, tablo adı gibi detaylar (§3; iş dili kuralı).
4. **Page object / servis içinde assertion** (§4.5, §5.4) ve `BaseClient`'tan türemeyen servisler (§4.4).
5. **Önek:** Senaryoların yarattığı kayıtlarda insan-okunur bir alan `test-` önekli mi (builder'lar; §7 kural 9).
6. **`@manual` senaryolar:** Tetikleme notu ve somut beklenen sonuç var mı (§2.2).
7. **İzlenebilirlik:** `node <skills>/_shared/tools/traceability.mjs` ile kapsama oranı, açık maddeler ve sahipsiz `@kb` etiketleri (KB değişmiş). Hub'da hiç `@kb` etiketi yoksa "eski hub: izlenebilirlik ölçülemiyor" uyarısı.
8. **Bilgi tabanı güncelliği:** `node <skills>/_shared/tools/kb-drift.mjs <local_path> --hub . --project <ad>`
   (`../_shared/kb-freshness.md`). Rapora kapsam başına durum (`stale` / `check` / `unknown`), değişen dosyalar,
   `unmapped` listesi ve birleşmiş koşu ipuçları yazılır. `stale` kapsam uyarıdır; hub'da `merge` olayı işi
   (`nobetci-kb`) yoksa bilgi olarak "bayatlık yalnızca test yazılırken yakalanıyor" eklenir.

### 4. Rapor

`reports/denetim-<YYYY-MM-DD>.md` dosyasına yaz ve kullanıcıya özetle. Yapı:

```markdown
# Hub denetimi — <hub> (<tarih>)
Hub sürümü <x> · skill sürümü <y> · <N> hata, <M> uyarı, <K> bilgi

## Önce düzeltilmesi gerekenler (hata)
| Bulgu | Kural | Yer | Öneri |
## Uyarılar
## Bilgi
## Sürüm yükseltme maddeleri (CHANGELOG "Hub'a etkisi")
| Sürüm | Madde | Hub'da durum (karşılanmış / eksik) |
## Yargı gerektiren bulgular
```

Kapanışta kullanıcıya: kaç bulgu, en kritik üçü ve "düzeltmeleri `project-test` ile GÜNCELLE planı olarak
hazırlayayım mı?" sorusu. Kullanıcı isterse aynı oturumda `project-test` akışına geçilir; hub-audit kendisi düzeltmez.

## Notlar

- Araç hub dışında yalnızca hedef projenin `knowledge/domains/` klasör adlarını okur; hedef repoya yazmaz.
- `.env` değerleri yalnızca karşılaştırma için okunur, rapora ya da sohbete hiçbir zaman yazılmaz (yalnızca
  değişken adı).
- Çıkış kodu 1 = en az bir "hata" seviyesinde bulgu. Hub'ın kendi CI'ında Nöbetçi deposu yoksa bu adım
  yerel/geliştirici kontrolü olarak kalır.
