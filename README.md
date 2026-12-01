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
| `sandbox/app` | Deneme uygulaması: Express + SQLite API, EJS/jQuery admin paneli, `data-testid`'li satıcı SPA'sı, outbox işçisi. Bilerek bırakılmış hatalar içerir (liste repoda değildir). |
| `sandbox/branches` | Özellik dalı (QA-101) patch olarak; dal modundaki testleri denemek için. |
| `evals/` | Değerlendirme protokolü: koşu ve değerlendirme oturumlarının ayrılması, ipucu sızdırmayan aktarım, puanlama. |
| `hub-audit/` | Skill: bir test hub'ını standartlara göre denetler, öncelikli bulgu raporu üretir (salt okunur). |
| `test-heal/` | Skill: UI değişikliğiyle kırılan testlerden yalnızca testin kendi hatası olanları kanıt ve onayla onarır; assertion'a dokunmaz, "sessiz yeşilleri" bulur. |
| `_shared/tools/` | `hub-denetim.mjs` (statik hub denetimi), `kirik-siniflandir.mjs` (Playwright sonuçlarındaki kırıkları sınıflar ve gruplar), `izlenebilirlik.mjs` (bilgi tabanı maddesi → senaryo matrisi), `projects-dogrula.py` + `schemas/` (registry doğrulama). |
| `_shared/test-board/` | Test panosu: senaryo kataloğu, koşu sonuçları, koşu karşılaştırması, kararsız test işareti, kapsama paneli. |
| `_shared/templates/` | Hub şablonları: ortam ön kontrolü, kalan veri temizleyici (sweep), ESLint step kuralları, GitLab CI ve GitHub Actions. |

## Testler

```bash
node --test _shared/test-board/test/board.test.mjs _shared/tools/test/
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
