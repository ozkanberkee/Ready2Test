# Ready2Test

> Çalışma sürüyor. Bu README geçici; ayrıntılı tanıtım ve vaka çalışması eklenecek.

Yapay zekâ ajanlarıyla yürütülen QA çalışmasını **ölçmek ve yönetmek** için araçlar: bilinen hatalar içeren bir
deneme uygulaması ve değerlendirme protokolü, test hub'ı denetimi ve onarımı, kırık testleri sınıflandırma,
bilgi tabanı → senaryo izlenebilirliği ve test panosu.

Araçlar Claude Code skill'leriyle üretilmiş playwright-bdd test hub'ları üzerinde çalışır (hub = `projects.yaml` ve
`<test_dir>` altındaki `.feature` / step dosyaları). Kuralların bölüm numaraları (`test-standards §10` gibi) bu
araçların birlikte kullanıldığı test standardına atıftır.

## İçerik

| Klasör | Ne |
|---|---|
| `project-onboarding/` | Skill: herhangi bir repo için `knowledge/` bilgi tabanı üretir (domain'ler, kurallar, durumlar, ekranlar, açık çelişkiler). |
| `project-test/` | Skill: bilgi tabanından tüm proje ya da seçili domain'ler için Gherkin planı, onay, playwright-bdd kodu ve koşu. |
| `feature-test/` | Skill: bir dalın / MR / PR'ın farkından etki analizi ve test planı (Jira'lı ya da Jira'sız). |
| `_shared/*.md` | Test standardı, plan onay akışı, hub kurulumu, pano ve bilgi tabanı güncelliği prosedürleri. |
| `sandbox/app` | Deneme uygulaması: Express + SQLite API, EJS/jQuery admin paneli, `data-testid`'li satıcı SPA'sı, outbox işçisi. Bilerek bırakılmış hatalar içerir (liste repoda değildir). |
| `sandbox/branches` | Özellik dalı (QA-101) patch olarak; dal modundaki testleri denemek için. |
| `evals/` | Değerlendirme protokolü: koşu ve değerlendirme oturumlarının ayrılması, ipucu sızdırmayan aktarım, puanlama. |
| `hub-audit/` | Skill: bir test hub'ını standartlara göre denetler, öncelikli bulgu raporu üretir (salt okunur). |
| `test-heal/` | Skill: UI değişikliğiyle kırılan testlerden yalnızca testin kendi hatası olanları kanıt ve onayla onarır; assertion'a dokunmaz, "sessiz yeşilleri" bulur. |
| `_shared/tools/` | `hub-denetim.mjs` (statik hub denetimi), `kirik-siniflandir.mjs` (Playwright sonuçlarındaki kırıkları sınıflar ve gruplar), `izlenebilirlik.mjs` (bilgi tabanı maddesi → senaryo matrisi), `projects-dogrula.py` + `schemas/` (registry doğrulama), `openapi-zod.mjs` (OpenAPI 3.x → zod yanıt şemaları + sapma denetimi), `gherkin-anahtar.mjs` (TR+EN Gherkin anahtar sözcükleri), `locator-profili.mjs` (locator dayanıklılık profili), `surum.mjs` (kurulu sürüm). |
| `_shared/test-board/` | Test panosu: senaryo kataloğu, koşu sonuçları, koşu karşılaştırması, kararsız test işareti, kapsama paneli. |
| `_shared/templates/` | Hub şablonları: ortam ön kontrolü, kalan veri temizleyici (sweep), ESLint step kuralları, GitLab CI ve GitHub Actions. |

## Kurulum

Plugin olarak: `claude plugin marketplace add ozkanberkee/Ready2Test` ve `claude plugin install ready2test@ready2test`.
Gereksinimler: Claude Code, Node.js 20+ (araçlar bağımlılıksızdır; hub'lar kendi `package.json`'ıyla kurulur),
Python 3 + PyYAML + jsonschema (yalnızca `projects.yaml` doğrulaması için, isteğe bağlı).
Geliştirme için: `./install.sh` (skill'leri `~/.claude/skills` altına bağlar). İkisinden birini kullanın.
`project-onboarding`, kurulu ise [Graphify](https://pypi.org/project/graphifyy/) skill'inden yararlanır; o ayrı bir
açık kaynak projedir ve bu depoya dahil değildir.

## Katkıda bulunanlar

- Çekirdek skill'lerin (project-onboarding, project-test, feature-test) ve test standardının ilk sürümü: coskunates
- Sonraki geliştirmeler, deneme uygulaması, değerlendirme düzeni, hub-audit, test-heal, araçlar ve pano: berke.ozkan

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
