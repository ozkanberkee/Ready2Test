# Nöbetçi

**Testleriniz sizin yerinize nöbette.**

> Çalışma sürüyor. Bu README geçici; ayrıntılı tanıtım ve vaka çalışması eklenecek.

Yapay zekâ ajanlarıyla yürütülen QA çalışmasını **ölçmek ve yönetmek** için araçlar: bilinen hatalar içeren bir
deneme uygulaması ve değerlendirme protokolü, test hub'ı denetimi ve onarımı, kırık testleri sınıflandırma,
bilgi tabanı → senaryo izlenebilirliği ve test panosu.

Araçlar Claude Code skill'leriyle üretilmiş playwright-bdd test hub'ları üzerinde çalışır (hub = `projects.yaml` ve
`<test_dir>` altındaki `.feature` / step dosyaları). Kuralların bölüm numaraları (`test-standards §10` gibi) bu
araçların birlikte kullanıldığı test standardına atıftır.

**Kod dili İngilizce:** Nöbetçi'nin ürettiği ve içerdiği kod (Gherkin senaryoları, step ve page object'ler, araçlar,
dosya adları, JSON/YAML anahtarları, mesajlar) İngilizcedir; plan, rapor ve sohbet kullanıcının dilindedir. Eski
(Türkçe) adlardan yenilerine eşleme: [docs/naming.md](docs/naming.md); 0.27.0 öncesi hub'lar
`node _shared/tools/migrate-hub.mjs <hub>` ile taşınır.

## İçerik

| Klasör | Ne |
|---|---|
| `project-onboarding/` | Skill: herhangi bir repo için `knowledge/` bilgi tabanı üretir (domain'ler, kurallar, durumlar, ekranlar, açık çelişkiler). |
| `project-test/` | Skill: bilgi tabanından tüm proje ya da seçili domain'ler için Gherkin planı, onay, playwright-bdd kodu ve koşu. |
| `feature-test/` | Skill: bir dalın / MR / PR'ın farkından etki analizi ve test planı (Jira'lı ya da Jira'sız). |
| `_shared/*.md` | Test standardı, plan onay akışı, hub kurulumu, pano ve bilgi tabanı güncelliği prosedürleri. |
| `_shared/mobile.md` | Mobil uygulama testleri: Appium + WebdriverIO + playwright-bdd yığını, emülatör ve SDK kurulumu, locator ve bekleme kuralları, `@platform` etiketi. Android koşulur; iOS senaryoları yazılır, koşu yalnızca macOS'ta. |
| `sandbox/app` | Deneme uygulaması: Express + SQLite API, EJS/jQuery admin paneli, `data-testid`'li satıcı SPA'sı, outbox işçisi. Bilerek bırakılmış hatalar içerir (liste repoda değildir). |
| `sandbox/branches` | Özellik dalı (QA-101) patch olarak; dal modundaki testleri denemek için. |
| `evals/` | Değerlendirme protokolü: koşu ve değerlendirme oturumlarının ayrılması, ipucu sızdırmayan aktarım, puanlama. |
| `hub-audit/` | Skill: bir test hub'ını standartlara göre denetler, öncelikli bulgu raporu üretir (salt okunur). |
| `plan-auditor/` | Skill: test planını onaydan önce, yazılan kodu koşudan önce temiz bağlamlı bir alt ajanla denetler; plana dokunmaz, onay vermez. Rapor `runs/<koşu>/audit-vN.md`. |
| `test-heal/` | Skill: UI değişikliğiyle kırılan testlerden yalnızca testin kendi hatası olanları kanıt ve onayla onarır; assertion'a dokunmaz, "sessiz yeşilleri" bulur. |
| `orchestrator/` | Skill: bir görevi (ticket, dal, MR, proje kapsamı) baştan sona yürüten karar verici. Diğer skill'leri işçi olarak görev/sonuç dosyalarıyla çalıştırır, kırmızıları test hatası ya da ürün hatası olarak yönlendirir, insan kararlarını kanıtla sorar ve her kararı gerekçesiyle `runs/<run>/`'ya kaydeder. |
| `_shared/orchestration/` | Orkestratörün karar politikası (R1–R19, durumlar, triyaj, onay noktaları, tetikleyiciler, limitler) ve orkestratör ↔ işçi sözleşmesi. |
| `_shared/tools/` | `hub-check.mjs` (statik hub denetimi), `classify-failures.mjs` (Playwright sonuçlarındaki kırıkları sınıflar ve gruplar), `traceability.mjs` (bilgi tabanı maddesi → senaryo matrisi; `--plan` ile henüz yazılmamış bir planın kapsamı), `validate-projects.py` + `schemas/` (registry doğrulama), `openapi-zod.mjs` (OpenAPI 3.x → zod yanıt şemaları + sapma denetimi), `gherkin-keys.mjs` (TR+EN Gherkin anahtar sözcükleri), `run-state.mjs` (orkestratör koşusunun durumu, görev/sonuç dosyaları, karar ve onay günlüğü, bütçe), `locator-profile.mjs` (locator dayanıklılık profili), `mobile-env.mjs` (mobil ortam kontrolü: SDK, AVD, Appium, sürücüler; kurulum yapmaz), `version.mjs` (kurulu sürüm), `kb-drift.mjs` (bilgi tabanının hangi kapsamlarının koddan geride kaldığı) + `kb-refresh.sh` (birleşmede bilgi tabanı yenileme MR'ı, CI). |
| `_shared/test-board/` | Test panosu: senaryo kataloğu, koşu sonuçları, koşu karşılaştırması, kararsız test işareti, kapsama paneli. |
| `_shared/templates/` | Hub şablonları: ortam ön kontrolü, mobil hub iskeleti (`mobile/`: config, fixture, ekran nesnesi tabanı, bekleyen doğrulamalar, ön kontrol), kalan veri temizleyici (sweep), ESLint step kuralları, GitLab CI ve GitHub Actions; orkestratörü olaylarla başsız çalıştıran `orchestrator-gitlab-ci.yml`, `orchestrator-github-actions.yml` Jira "Ready for QA" kuralı `orchestrator-jira-automation.md` ve iç ağ kurulum kontrol listesi `orchestrator-setup.md`. |

## Kurulum

Plugin olarak: `claude plugin marketplace add ozkanberkee/nobetci` ve `claude plugin install nobetci@nobetci`.
Gereksinimler: Claude Code, Node.js 20+ (araçlar bağımlılıksızdır; hub'lar kendi `package.json`'ıyla kurulur),
Python 3 + PyYAML + jsonschema (yalnızca `projects.yaml` doğrulaması için, isteğe bağlı).
Geliştirme için: `./install.sh` (skill'leri `~/.claude/skills` altına bağlar). İkisinden birini kullanın.
`project-onboarding`, kurulu ise [Graphify](https://pypi.org/project/graphifyy/) skill'inden yararlanır; o ayrı bir
açık kaynak projedir ve bu depoya dahil değildir.

## Geliştiren

berke.ozkan

## Testler

```bash
node --test _shared/test-board/test/board.test.mjs _shared/tools/test/ evals/test/
```

Bağımlılık yok (Node 20+).

## Deneme uygulamasını çalıştırma

```bash
cd sandbox/app
npm install
npm run seed      # yerel deneme verisi
npm start         # http://localhost:3300
```

Özellik dalı için: uygulamayı bir git deposu olarak başlatıp `git am ../branches/QA-101-siparis-iptal/*.patch`
ile ayrı bir dala uygulayın.

## Vaka çalışması

Araç nasıl ölçüldü, ölçüm onu nasıl değiştirdi ve açık kaynak bir projede (Bagisto) ne buldu:
[docs/vaka-calismasi.md](docs/vaka-calismasi.md).

## Lisans

MIT — bkz. [LICENSE](LICENSE). Üçüncü taraf parçalar ve lisansları: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
