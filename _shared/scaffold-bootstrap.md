# Ortak Prosedür: Test Scaffold Bootstrap

`<skills>` = bu dosyanın bulunduğu `_shared/` klasörünün bir üstü (install.sh ile `~/.claude/skills`, plugin olarak kurulduysa plugin kökü).

`feature-test` ve `project-test` skill'leri tarafından ortak kullanılır — bu dosyanın kendisi bir skill değildir, sadece referans alınan bir prosedürdür.

## `projects.yaml` şeması

Zorunlu: `name`, `type` (`web`/`api`/`mobile`; `mobile` ise `mobile` alanı da zorunludur), `local_path`, `test_runner`, `test_dir`, `default_branch`, `test_env_url`, `scenario_language`.

Resmi tanım: `schemas/projects.schema.json`. Skill `projects.yaml` oluştururken ilk satıra
`# yaml-language-server: $schema=<nobetci yolu>/_shared/schemas/projects.schema.json` yazar (VS Code / IntelliJ
eksik ya da yanlış alanı anında gösterir). Her okumada dosya doğrulanır: `python <skills>/_shared/tools/validate-projects.py
<hub>/projects.yaml` (PyYAML + jsonschema gerekir; yoksa aynı kurallar elle kontrol edilir). Geçersizse skill durur ve
hataları gösterir — tahminle düzeltmez. Özellikle: `*_env` alanlarına değer değil env değişkeni ADI yazılır,
`test_env_url` "prod" içeremez, `test_dir` hub'ın dışına çıkamaz.

Opsiyonel (UI-ağırlıklı projeler için, bkz. `test-standards.md`):

| Alan | Anlamı | Kullanıldığı yer |
|---|---|---|
| `ui_primary: true` | İş mantığı ayrı API yerine panel controller'larında; UI birincil test katmanı | §2.1 |
| `ui_panel: <ad>` | Projenin `knowledge/ui/<ad>/` klasörü (ör. `admin`) — bir repo birden çok panel barındırıyorsa | §1 UI, §5.1 |
| `mobile` | `type: mobile` projelerde zorunludur. Alanlar: `platforms: [android, ios]`, `framework`, `android: { package, avd: nobetci-<proje> }`, `ios: { bundle_id, simulator }`, `server_versions` (uygulamanın kabul ettiği sunucu sürümleri, regex). Makineye özgü değerler (APK yolu, cihaz) `.env`'de durur. `test_env_url` uygulamanın backend'idir, hub'ın gördüğü adresle yazılır | `mobile.md` |
| `async_trigger` | Job/consumer tetikleme komut şablonu, örn. `docker compose exec app {command}` ya da `kubectl exec -n <ns> deploy/<app> -- {command}`; `{command}` projenin iş/kuyruk komutudur (ör. Laravel `php artisan queue:work --once`, Symfony `php bin/console messenger:consume <kuyruk> --limit=1`, Rails `bin/rails solid_queue:start`, Celery `celery -A <app> call <task>`, Node `npm run job -- <ad>`). Değer yerine env var adı da olabilir | §6.1 |
| `build_probe` | Test ortamının çalıştırdığı commit'i veren uç, ör. `{ path: /version, field: commit }` — feature-test ortamın dalı çalıştırdığını bununla doğrular | feature-test Adım 7.5 |
| `openapi` | Hedef repodaki OpenAPI 3.x spesifikasyonunun `local_path`'e göre yolu (ör. `docs/openapi.yaml`); yanıt şemaları buradan üretilir. Spesifikasyon yalnızca uygulamadan servis ediliyorsa hub'daki kopyanın yolu (`hub:` önekiyle, ör. `hub:tests/x/lib/schemas/openapi.kaynak.json`) | §4.8 |
| `test_db_env` | Test DB bağlantı string'ini tutan env var adı (ör. `TEST_DATABASE_URL`) — değer asla yaml'a yazılmaz | §7.1 |
| `test_db_exec_env` | DB yalnızca konteyner içinden erişilebiliyorsa sorgu komutunu tutan env var adı (ör. `TEST_DB_EXEC` = `docker exec <konteyner> mysql -N <db> -e`); varsayılan salt okunur | §7.1 |
| `test_env_exclusive: true` | Test ortamı yalnızca bu hub'a ait; koşu başında tek seferlik ortam sıfırlamasına izin verir. Yalnızca kullanıcı açıkça söylerse yazılır | §7 kural 8 |
| `test_board_url` / `test_boards` | project-test panosu URL'si / ticket → pano URL eşlemesi | `test-board.md` |
| `a11y` | `true` ya da `{ tags: [wcag2a, wcag2aa, …], threshold: serious \| critical }` — erişilebilirlik senaryoları (`@a11y`) üretilir; scaffold `@axe-core/playwright` ve `lib/support/a11y.ts` kurar | §14 |
| `visual: true` | Görsel regresyon senaryoları (`@visual`); scaffold `visual` projesi, `test:visual` script'i, `snapshotPathTemplate` (`{platform}`) ve `lib/support/visual.ts` kurar | §15 |
| `performance` | `{ api_p95_ms: <ms>, page_ms: <ms> }` — eşikler (ürün kararı); scaffold `performance` projesi (`workers: 1`), `test:performance` script'i ve `lib/support/performance.ts` kurar | §16 |
| `related_projects` | Paneller arası akışlarda diğer panellerin proje adları (aynı ya da başka hub'ın `projects.yaml`'ından, `<hub-path>#<name>` formatı) | §13 |
| `orchestration` | `orchestrator` ayarları: `task_source` (jira \| github), `triggers`, `plan_event` (jira \| mr), `plan_status`, `approval_channel` (session \| jira \| github), `approvers`, `manual_runner` (agent \| expert \| ask), `budget` (`minutes`, `tokens`, `worker_calls`, `usd`). Yoksa orkestratör elle çalışır, onayları oturumda alır, varsayılan bütçeyi kullanır | `orchestration/policy.md` |

Bu kontrol tamamen **hub tarafında**, hedef proje dosyalarına bakılmadan yapılır: `<hub>/<test_dir>/package.json` yoksa greenfield'dır, bootstrap gerekir.

Test senaryoları **Gherkin (Given/When/Then)** olarak yazılır ve `playwright-bdd` ile gerçekten çalıştırılır — sadece dokümantasyon amaçlı değil, executable.

1. `test_env_url` `projects.yaml`'da yoksa kullanıcıdan iste (test ortamının base URL'i).
2. `<hub>/<test_dir>/` altında şu iskeleti oluştur (API projesi ise Playwright `request` fixture ile, web projesi ise standart Playwright):
   - `package.json` (`@playwright/test` + `playwright-bdd` + `typescript` dev dependency; `"test": "bddgen && playwright test"`, `"test:report": "playwright show-report"` scriptleri)
   - `playwright.config.ts` — `playwright-bdd`'nin `defineBddConfig({ features: 'features/**/*.feature', steps: 'steps/**/*.ts' })` çıktısı `testDir` olarak kullanılır, `baseURL` = `TEST_ENV_BASE_URL` env var'dan, eksikse hata fırlatmadan okunur (`undefined`; eksikliği ön kontrol raporlar, `test-standards.md` §7.2 kural 1) (tam API için bootstrap sırasında `playwright-bdd`'nin güncel dokümantasyonunu — npm sayfası/README — kontrol et, versiyon/API zamanla değişebilir). `defineBddConfig`'in varsayılan çıktı dizini (`.features-gen/`) `bddgen` tarafından her çalıştırmada yeniden üretilir — `.gitignore`'a eklenir.
     `@manual` / `@blocked` senaryoların step tanımı yoktur; `bddgen`'in bunlar için hata vermemesi için
     `defineBddConfig({ …, missingSteps: 'fail-on-run' })` kullanılır (koşturulmayan senaryo derlemeyi durdurmaz,
     koşturulan bir senaryonun eksik step'i yine kırmızı olur). Aynı feature dosyasında iki senaryo
     aynı başlığı taşıyamaz; `Scenario Outline` başlığında `<sütun>` kullanılıyorsa o sütunun değerleri satırlar arasında
     tekil olmalıdır (yer tutucusuz başlıkta playwright-bdd satırları "Example #n" diye ayırır). İkisinde de ihlal
     Playwright'ta "duplicate test title" hatasıdır.
   - **Projeler ve alt küme koşturma:** proje `grep`'i komut satırındaki `--grep`'i daraltır, ezilmez — `npm test --
     --grep X` yalnızca projenin seçtiği senaryolar içinde arar. Teardown/dependency ile bağlı projeler (`async`,
     `seri`) `--project varsayilan` ile bile koşar; tek senaryo ya da tek proje denemesi için `--no-deps` eklenir.
     README'nin "Çalıştırma" bölümüne bu iki not yazılır.
   - `@seri` senaryo varsa (global ayar değiştiren): `grep: /@seri/`, `workers: 1` ve gerekçe yorumuyla ayrı `seri`
     projesi; varsayılan proje `grepInvert`'e `@seri` ekler; bağlama `@async` ile aynıdır (`test-standards.md` §6.1, §9).
   - `tsconfig.json`
   - `eslint.config.mjs` — `templates/eslint.config.mjs`'den kopyalanır (Playwright kuralları + step katmanı yasakları, `test-standards.md` §12); `package.json`'a `"lint": "eslint ."` ve `"typecheck": "tsc --noEmit"` script'leri, dev dependency olarak `eslint`, `typescript-eslint`, `eslint-plugin-playwright` eklenir. Mevcut bir hub'da yoksa ya da eskiyse şablonla güncellenmesi önerilir.
   - **Henüz birleşmemiş dallara ait senaryolar:** `playwright.config.ts`'de bir `BRANCH_ONLY_TICKETS` listesi tutulur ve
     `grepInvert`'e eklenir; default branch koşuları bu ticket'ların senaryolarını dışarıda bırakır. Dal koşusunda
     `INCLUDE_TICKETS=<ID>[,<ID>]` env değişkeni ilgili ticket'ı o koşu için içeri alır. Komut satırındaki
     `--grep-invert` projelerin config'ten aldığı `grepInvert`'i **ezmez**; bu yüzden env ile yapılır.
     ```ts
     const BRANCH_ONLY_TICKETS: string[] = []; // feature-test ekler, dal birleşince çıkarılır
     function grepInvertFor(include = process.env.INCLUDE_TICKETS ?? '') {
       const inc = new Set(include.split(',').map((s) => s.trim()).filter(Boolean));
       const tickets = BRANCH_ONLY_TICKETS.filter((t) => !inc.has(t)).map((t) => `@ticket:${t}`);
       return new RegExp(['@manual', '@blocked', '@quarantine', ...tickets].join('|'));
     }
     // projects[].grepInvert ya da kök grepInvert: grepInvertFor()
     ```
     `.env.example`'a `INCLUDE_TICKETS=` (değersiz, açıklamalı) eklenir.
   - **Yalnızca bir ticket'ın senaryolarını koşmak** (feature-test E adımı, orkestratör): `ONLY_TICKETS=<ID>[,<ID>]`.
     Komut satırındaki `--grep`, teardown ya da dependency olarak koşan projelere (ör. `async`) **uygulanmaz**; ticket
     dışı senaryolar da koşar. Filtre bu yüzden her projenin kendi `grep`'ine konur:
     ```ts
     const ONLY_TICKETS = (process.env.ONLY_TICKETS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
     function grepFor(etiket?: string): RegExp | undefined {
       const ticket = ONLY_TICKETS.length ? `(?=.*@ticket:(?:${ONLY_TICKETS.join('|')})(?:\\s|$))` : '';
       if (!etiket && !ticket) return undefined;
       return new RegExp(`^${ticket}${etiket ? `(?=.*${etiket})` : ''}`);
     }
     // projects[].grep: ana proje grepFor(), etiketli projeler grepFor('@async') vb.
     ```
     Dal koşusu: `INCLUDE_TICKETS=<ID> ONLY_TICKETS=<ID> npm test`. Doğrulama: `npx playwright test --list` yalnızca
     ticket senaryolarını (ve setup'ı) listeler.
   - **Dal koşusunda ortam değişkenleri:** dal ayrı bir kopyadan çalışıyorsa, o kopyaya bağlı her değişken
     (`TEST_DB_FILE`, `async_trigger`'ın `--prefix`'i) koşu komutunda dalın kopyasına çevrilir; `.env` değiştirilmez.
     Komut hub README'nin "Henüz birleşmemiş dallar" bölümüne ticket başına yazılır.
   - Reporter listesine `['json', { outputFile: 'reports/results.json' }]` eklenir (test panosu için, bkz. `test-board.md`); `reports/` `.gitignore`'a eklenir. Panoda senaryo başına ekran görüntüsü için `use: { screenshot: process.env.PW_SCREENSHOT === 'on' ? 'on' : 'off' }` eklenir (varsayılan kapalı; koşu `PW_SCREENSHOT=on` ile).
   - `.env.example` (`TEST_ENV_BASE_URL=`, gerekiyorsa auth credential env var adları — gerçek değerleri asla dosyaya yazma)
   - `README.md` — kısa çalıştırma talimatı + bu test projesinin hedef projenin reposundan ayrı, hub'da yaşadığına dair açık not + Gherkin/step konvansiyonu
   - `features/` alt klasörü (`.feature` dosyaları buraya — bir dosya = bir domain/endpoint, aynı `tests/` için kullanılan isimlendirme mantığı)
   - `steps/` alt klasörü (step definition `.ts` dosyaları — domain başına bir dosya, Given/When/Then implementasyonları burada)
   - `lib/` alt klasörü (BDD olmayan paylaşılan yardımcılar — `steps/**/*.ts` glob'una girip playwright-bdd tarafından step dosyası sanılmasın diye)
   - **Paket sürümleri hedef Node sürümüne göre seçilir** (`node -v`): ESLint 10, faker 10 ve benzeri yeni ana sürümler Node ≥20.19/22 ister; yalnızca ESM olan paketler (ör. nanoid 5) Playwright'ın CJS dönüşümüyle çalışmaz — CJS sürümü (nanoid 3) kullanılır. Bilinen açığı olan sürüm kurulmaz; gerekmiyorsa paket eklenmez. Sapmalar README'ye yazılır.
   - **Ön kontrol şablonu** (`templates/preflight.ui.ts`) `.env`'i `playwright.config.ts`'in klasörüne göre yükler (cwd'ye göre değil) ve API projelerinde §7.2'nin istediği rol başına token kontrolü eklenir.
   - **Panel listeleri sınırlıysa** (ör. "en yeni 50") paralel koşuda test kaydı pencereden düşebilir: page object listeyi senaryonun kendi kaydına daraltan filtreyle açar.
   - Auth gerektiren bir proje ise: `setup/<isim>.setup.ts` + `playwright.config.ts`'de `dependencies` ile bağlanan bir `"setup"` projesi, `storageState` dosyası (`.auth/` altında, `.gitignore`'a eklenir) — login tek seferlik yapılır, senaryolar arasında paylaşılır (özellikle OTP gibi tek kullanımlık doğrulama adımları varsa bu zorunludur). **İstisna:** oturuma bağlı tek kullanımlık durum varsa (flash mesajı, CSRF token'ı, sepet, seçili filtre) paylaşılan oturum paralel senaryoların birbirinin durumunu tüketmesine yol açar (§7 kural 7). O zaman her senaryo kendi oturumunu bir fixture'da açar ve teardown'da çıkış yapar; setup projesi yalnızca girişin çalıştığını doğrular. Seed hesaplarıyla yapılan girişlerin bıraktığı token/oturum artıkları (önek taşımadıkları için sweep görmez) yanıttan okunup teardown'da silinir; silinemiyorsa README'de "bilinen artık" olarak yazılır.
   - **Kalan veri temizleyici:** `templates/sweep.ts` → `lib/support/sweep.ts`; `package.json`'a `"sweep": "tsx lib/support/sweep.ts"` ve dev dependency `tsx`. Hub'a özel kısım yalnızca `HUB.temizleyiciler` (kayıt türü başına `bul` / `sil`, mevcut servis ve test-db yardımcılarıyla). Bkz. `test-standards.md` §7 kural 9. Liste oluşturma zamanı vermiyorsa (bazı DataGrid'ler) `bul` zamanı kayıt adındaki run kimliğinden çıkarır (`test-<runId>-…`, `runId` zaman damgasıyla başlar); o da yoksa kayıt türü README'de "yaş filtresiz — yalnızca `--no-age` ile görünür" diye işaretlenir. Hedef uygulamanın silme ucu olmayan kayıtları (sipariş, fatura) "bilinen artık" olarak README'ye yazılır.
   - **Bilinen hatalar:** ilk kabul edilen bug'la birlikte `<test_dir>/known-bugs.json` (`[]` ile başlar) ve README'de "Bilinen uygulama hataları" bölümü oluşturulur; pano `--known` ile bu dosyayı okur (`test-standards.md` §10.1).
   - **Ortam ön kontrolü (zorunlu):** `lib/support/preflight.ts` + `playwright.config.ts`'de `globalSetup: './lib/support/preflight.ts'` + `package.json`'da `"doctor": "playwright test --grep @preflight-only --pass-with-no-tests"`. Koşu başlamadan zorunlu değişkenleri, panel/API adreslerinin erişimini, test DB bağlantısını (adı `prod` içeriyorsa reddeder), API projelerinde rol başına token'ları ve senaryoların dayandığı test verisini doğrular; biri başarısızsa testler hiç koşmaz ve tek bir "Ortam hazır değil" mesajı ile düzeltme önerisi çıkar. Sonuç `reports/preflight.json`'a yazılır (değerler değil, yalnızca durum). UI hub'ları için genel şablon: `templates/preflight.ui.ts` (yalnızca baştaki `HUB` bloğu hub'a göre doldurulur). Ayrıntı: `test-standards.md` §7.2.
   - **CI/CD (hub bir git sunucusuna alınırken):** sunucu kullanıcıya sorulur. GitLab → hub köküne `templates/gitlab-ci.yml`'den `.gitlab-ci.yml` (runner tag'i kullanıcıdan). GitHub → `templates/github-actions.yml`'den `.github/workflows/qa-hub.yml` (`runs-on`: test ortamı iç ağdaysa self-hosted runner etiketi kullanıcıdan; `# <ENV_MAP>` bloğu `tests/.env.example`'dan üretilir: gizli değerler `secrets.X`, gizli olmayanlar `vars.X`, yalnızca adlar). İkisinde de `<PLAYWRIGHT_VERSION>` = `tests/package-lock.json`'daki `@playwright/test` sürümü; akış doctor → test → sweep (kuru). Ardından `CI.md` yazılır: `tests/.env.example`'daki her değişken için *Zorunlu/Opsiyonel* ve *Masked* önerisi (yalnızca adlar, değer asla), zamanlama ve elle koşu adımları. Push'tan önce: `.gitignore`'da `.env*` (`!.env.example`), `.auth/`, `reports/`, `test-results/`, `playwright-report/`, `.features-gen/`, `.qa-backup/` ve kanıt klasörleri bulunur; commit edilecek dosyalarda — `.feature` dosyaları ve `Examples` tabloları dahil — `.env` değerleri aranır (değerler ekrana basılmadan), eşleşme varsa push yapılmaz ve eşleşen satırlar rol anahtarına çevrilir (`test-standards.md` §3). Sunucuda proje açma ve push kullanıcı onayıyla yapılır.
   - `visual` / `performance` tanımlıysa: ayrı Playwright projeleri (`grep: /@visual/`, `grep: /@performance/` + `workers: 1`); varsayılan proje(ler) `grepInvert`'e `@visual|@performance` ekler; `npm test` yalnızca varsayılan projeyi koşar (`playwright test --project <ad>`), `test:visual` / `test:performance` ayrı script'tir. Görsel referans klasörü (`gorsel-referans/`) `.gitignore`'a **eklenmez** — commit edilir.
   - `a11y` tanımlıysa: dev dependency `@axe-core/playwright`, `templates/a11y.ts` → `lib/support/a11y.ts`; istisna dosyası yalnızca ilk onaylı istisnada oluşturulur.
   - `ui_primary`/`async_trigger`/`test_db_env`/`related_projects` tanımlıysa ek iskelet:
     - `lib/async/trigger.ts` — `async_trigger` şablonunu çalıştıran helper (yalnızca test ortamı; komut çıktısı rapora eklenir). `ASYNC_TRIGGER` env değişkeni tanımlıysa `projects.yaml`'daki değerin yerine o kullanılır (dala özel koşular için — feature-test Adım 7.5); `.env.example`'da değersiz ve açıklamalı olarak durur.
     - `lib/data/seed.ts` — `test_db_env`'deki bağlantıyla kayıt ekleme/klon/geri alma helper'ı (yalnızca kendi kaydına dokunur; hedefin toplu reset/seed komutunu çağırmaz — `test-standards.md` §7 kural 8) (projenin DB sürücüsü — `pg`, `mysql2`, `mongodb`, `mssql` vb. — dev dependency olarak eklenir). Bağlantı adı/host'u `prod` içeriyorsa çalışmayı reddeder.
     - `lib/data/db-okuma.ts` — `test_db_exec_env` tanımlıysa: env'deki komutla tek bir `SELECT` çalıştırır, sonucu satırlara ayırır; `SELECT` dışı ifadeyi ve birden çok ifadeyi reddeder. Komut ve çıktıdaki kimlik bilgisi rapora yazılmaz.
     - `related_projects` için her panel ayrı bir setup projesi + ayrı `.auth/<panel>.json` storageState. Aynı repoda iki panel varsa (ör. admin + vitrin) tek bir `projects.yaml` kaydı yeterlidir; paneller `ui_panel` yerine `knowledge/ui/<panel>/` klasörlerinden okunur ve her panel kendi setup projesini ve storageState'ini alır.
   - **Mobil iskelet** (`type: mobile`; kurallar `mobile.md`). Web iskeletinin yerine geçer: tarayıcı, `baseURL`,
     `storageState` ve `page` fixture'ı yoktur. Sırayla:
     1. **Ortam kontrolü ve kurulumu** (`mobile.md` §4).
        - `node <skills>/_shared/tools/mobile-env.mjs --avd nobetci-<proje>` çalıştırılır.
        - Eksik varsa liste, komutlar, tahmini disk ve süre kullanıcıya gösterilir. Kurulum yalnızca açık onayla yapılır.
        - Kullanıcının kendi AVD'lerine dokunulmaz.
        - Kurulum bitince araç yeniden koşar. Android "ready" olmadan senaryo yazımına geçilir ama koşturulmaz; plan bunu söyler.
        - iOS: macOS dışında kurulum yapılmaz. Araç `skipped` der; iOS senaryoları yine yazılır.
     2. **Uygulama ikilisi ve sunucu** (`mobile.md` §5).
        - APK ve `.app` kullanıcıdan alınır.
        - Hash, sürüm ve paket kimliği README'ye yazılır.
        - Cihaz tarafı sunucu adresi `.env`'e girer (`APP_SERVER_URL`).
        - Sunucunun uygulamayla uyumlu sürümde olduğu doğrulanır.
     3. **Dosyalar** `templates/mobile/`'dan:
        - `playwright.config.mobile.ts` → `playwright.config.ts`
        - `fixtures.mobile.ts` → `lib/fixtures.ts`
        - `base.screen.ts` → `lib/screens/base.screen.ts`
        - `mobile-expect.ts` → `lib/support/mobile-expect.ts`
        - `env.mobile.ts` → `lib/support/env.ts`
        - `preflight.mobile.ts` → `lib/support/preflight.ts` (yalnızca `HUB` bloğu doldurulur)
     4. **`package.json`.**
        - `"type": "module"` yazılmaz; hub CommonJS'tir. ESM yazılırsa şablondaki `__dirname` çalışmaz.
        - Dev dependency'ler: `@playwright/test`, `playwright-bdd`, `webdriverio`, `dotenv`, `nanoid@3`, `tsx`, `typescript`, `@types/node`.
        - Script'ler: `test` (`bddgen && playwright test`), `doctor`, `typecheck`, `lint`, `sweep`.
        - Appium sunucusu ve sürücüleri hub'a değil makineye kurulur.
     5. **`.env.example`:**
        - `API_BASE_URL`
        - `APP_SERVER_URL` (Android emülatörü `http://10.0.2.2:<port>`, iOS simülatörü `http://localhost:<port>`)
        - `APPIUM_URL`
        - `ANDROID_DEVICE`
        - `APK_PATH`
        - `IOS_APP_PATH`, `IOS_DEVICE_NAME`, `IOS_PLATFORM_VERSION` (macOS)
        - `MOBILE_PLATFORMS` (boş: macOS'ta `android,ios`, başka yerde `android`)
        - Rol başına giriş değişkenlerinin adları
     6. **README "Ortam" bölümü:**
        - AVD adı.
        - Emülatör ve Appium başlatma komutları.
        - Uygulama ikilisinin kaynağı ve hash'i.
        - Sunucu sürümü ve neden o sürüm.
        - "iOS: yazıldı, koşulmadı (macOS gerekli)" notu.
     7. Ekran nesneleri `lib/screens/<ekran>.screen.ts`, `BaseScreen`'den türer (`mobile.md` §7). Uygulamanın konuştuğu
        API için aşağıdaki API iskeleti aynen kurulur; test verisi ve sunucu tarafı doğrulama oradan yapılır.
   - **API iskeleti** — kapsamda API senaryosu varsa (`test-standards.md` §4.4–§4.14), ilk API senaryosuyla birlikte:
     - Dev dependency: `zod`, `@faker-js/faker`, `nanoid` (proje başka bir şema doğrulayıcı kullanıyorsa onun yerine o).
     - `lib/clients/base.client.ts` (`BaseClient`), `lib/services/`, `lib/models/`, `lib/schemas/`, `lib/builders/`, `lib/flows/`.
     - `openapi` tanımlıysa: `lib/schemas/openapi.gen.ts` `tools/openapi-zod.mjs` ile üretilir (elle şema yazılmaz);
       `package.json`'a `"schemas": "node <skills>/_shared/tools/openapi-zod.mjs <spec> --out lib/schemas/openapi.gen.ts"`
       ve `"schemas:check": "… --check"`; spesifikasyon YAML ise dev dependency `yaml`. CI'da test işinden önce
       `npm run schemas:check` koşar. `BaseClient` yanıtı `responseSchema(islem, durum)` ile doğrular (§4.8 kural 2).
     - `lib/support/curl.ts` — `recordCurl(ctx, headers)`: fixture'daki her `APIRequestContext`'i sarar, atılan her isteği `curl` adlı test eki olarak kaydeder; token/şifre değerlerini yer tutucuya çevirir. Panoda her API senaryosunun altındaki "İstek (curl)" bloğu bu eklerden üretilir (`test-board.md`).
     - `lib/support/env.ts` — `TEST_ENV` ile `.env.<ortam>` okur, yoksa `.env`'e düşer; zorunlu değişken eksikse ve prod hedefliyse durur.
     - `lib/support/api-auth.ts` + `lib/fixtures.ts`'te worker-scoped `api` context'i (token bir kez alınır, `extraHTTPHeaders`); cookie oturumlu panellerde mevcut `storageState` kullanılır.
     - `.env.example`'a `TEST_ENV=`, `API_BASE_URL=` ve rol başına credential değişken adları (değersiz) eklenir.
3. Bootstrap taslağı da yazmadan önce kullanıcıya gösterilir — test planı onay adımıyla (bkz. `test-plan-approval.md`) birleştirilebilir, tek onayda hem scaffold hem test planı sunulabilir.

## Sürüm yükseltme

Skill'in sürümü Nöbetçi kökündeki `VERSION` dosyasındadır (kurulu sürüm: `node <skills>/_shared/tools/version.mjs` —
junction kurulumunda `<skills>/VERSION` yoktur). Hub kurulurken `projects.yaml`'a
`ai_qa_skills_version: <VERSION>` yazılır. Mevcut bir hub'da çalışırken:

- Alan yoksa hub 0.7.0'dan önce kurulmuştur; sürümü bilinmiyor kabul edilir.
- Hub'ın sürümü `VERSION`'dan eskiyse `CHANGELOG.md`'de aradaki sürümlerin **Hub'a etkisi** maddeleri okunur ve plan
  taslağına (A adımı) "Standart güncellemeleri" başlığı altında GÜNCELLE maddeleri olarak eklenir; sürümü bilinmeyen
  hub'da tüm maddeler kontrol edilir ve hub'da zaten karşılanmış olanlar "DEĞİŞİKLİK GEREKMEZ" sayılır.
- Kullanıcı onayladığı maddeler uygulandıktan sonra `ai_qa_skills_version` güncellenir; reddedilen madde varsa sürüm
  yükseltilmez ve plana nedeni yazılır.

Zaten bir scaffold varsa (hub'da `<test_dir>` altında `package.json` mevcutsa) bu adım atlanır, mevcut konvansiyona uyulur — plain Playwright (`tests/`) ile daha önce bootstrap edilmiş projeler geriye dönük olarak Gherkin'e taşınmaz, sadece bundan sonra ilk kez bootstrap edilen projeler bu konvansiyonu kullanır.