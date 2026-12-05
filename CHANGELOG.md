# Değişiklik günlüğü

> 0.11.1 ve öncesi `ai-qa-skills` adlı gizli depoda geliştirildi; Nöbetçi o deponun devamıdır (graphify kopyası hariç).

Sürüm numarası `VERSION` dosyasındadır; her sürüm bir git etiketiyle (`v0.7.0`) işaretlidir.
Hub'lar kendilerini kuran ya da en son güncelleyen sürümü `projects.yaml` → `ai_qa_skills_version` alanında tutar.

Her sürümdeki **Hub'a etkisi** bölümü, o sürümden önce kurulmuş bir hub'da ne yapılması gerektiğini söyler.
`project-test` hub'ın sürümü daha eskiyse aradaki tüm sürümlerin bu maddelerini plana GÜNCELLE olarak ekler
(bkz. `_shared/scaffold-bootstrap.md` → "Sürüm yükseltme"). Maddesi olmayan sürüm hub'da değişiklik gerektirmez.

Sürümleme: davranışı ya da hub'dan beklenenleri değiştiren her değişiklik minör sürümü artırır (0.x → 0.x+1);
yalnızca düzeltme ve belge değişikliği yamayı artırır (0.x.y → 0.x.y+1). Sürüm `VERSION` ve
`.claude-plugin/plugin.json` → `version` alanında birlikte değişir (`_shared/tools/test/version.test.mjs` denetler).

## 0.31.0 — 2026-12-05

Plan denetçisi. Test planı kullanıcıya gösterilmeden önce, planı yazanın bağlamını görmeyen bir alt ajan tarafından
denetlenir; yazılan kod da koşudan önce bir kez denetlenir. Denetçi onay vermez, planı değiştirmez; bulgular yazarın
girdisidir ve yanıtları kullanıcıya gösterilir.

- **`plan-auditor/`** (yeni skill).
  - Plan kontrolleri P1–P16: KB kapsamı, negatif ve sınır değer senaryoları, Then gücü (değişen durum yeniden
    okunur), reddin kendi işaretiyle doğrulanması, beklenen değerin KB dayanağı, açık çelişkiler, mock ya da yanlış
    katman yüzünden kırılamayan senaryo, katman seçimi, veri izolasyonu, `@manual` kararı, tekrar, Gherkin dili,
    etiketler, risk sırası, mobil kuralları, kararsızlık riski.
  - Kod kontrolleri C1–C7: doğrulamasız ya da yalnızca durum koduna bakan Then, step metniyle gövde uyuşmazlığı,
    anlık okuma ve sabit bekleme, page object içinde doğrulama, temizlik ve `test-` öneki, davranışı etkisizleştiren
    mock, locator kuralları.
  - Önem: kritik / önemli / küçük. Rapor `runs/<koşu>/audit-vN.md` ve `audit-code-vN.md`.
- **`_shared/test-plan-approval.md`**: A.1 (plan denetimi; en çok 2 tur; yazar `## Denetim yanıtları` tablosuyla
  `düzeltildi` / `gerekçeyle bırakıldı` / `itiraz` yanıtı verir; kritik bulgu bırakılamaz) ve D.1 (kod denetimi, tek
  tur; kritik bulgu E'den önce düzeltilir). Plan artık `runs/<koşu>/plan-vN.md` olarak dosyaya yazılır.
- **Orkestratör**: R20 kuralı; `plan-auditor` işçisi (yalnızca `apply`); `audit_round` sınırı (2 / koşu);
  `input.audit`, `input.code_audit`, `outputs.audit`. Kullanıcının istediği değişiklikle yazılan planlar yeniden
  denetlenmez. Bir koşuda denetim 1–3 işçi görevi ekler; `worker_calls` bütçesi buna göre ayarlanmalıdır.
- **`traceability.mjs --plan <plan.md> [--scope a,b]`**: henüz `.feature` olarak yazılmamış bir planın ```gherkin
  bloklarından KB kapsamını ölçer (denetçinin P1 kontrolü).

### Hub'a etkisi

- Hub'da değişiklik gerekmez. Planlar artık `runs/<koşu>/` altına yazılır; hub `.gitignore`'unda `runs/` yoksa
  plan ve denetim raporları commit'e açıktır (orkestratör kayıtları zaten burada).
- Orkestratör bütçesinde `worker_calls` tanımlıysa denetim görevleri için 3 görev pay bırakın.

## 0.30.0 — 2026-12-05

Mobil uygulama desteği (Android). Rocket.Chat Android 4.79 ile yapılan denemede 5 senaryo 10 koşuda 50/50 yeşil kaldı:
flaky %0, kararlı locator %90, oturum medyan 6.8 sn. Bu sürümdeki kurallar bu denemeden çıktı.

- **`_shared/mobile.md`** (yeni): `type: mobile` projelerin ortak prosedürü.
  - Yığın: Appium 2 (UiAutomator2 / XCUITest) + WebdriverIO + playwright-bdd.
  - Platform durumu: Android koşulur. iOS senaryoları ve locator'ları yazılır, koşu yalnızca macOS'ta.
    macOS dışında `ios` projesi tanımlanmaz; iOS senaryoları "koşulmadı" sayılır, yeşil ya da kırmızı değil.
  - Ortam kurulumu: JDK, SDK command-line tools, sistem imajı, hub'a ait AVD (`nobetci-<proje>`), Appium ve sürücü.
    Yalnızca kullanıcının açık onayıyla yapılır; kullanıcının kendi AVD'lerine dokunulmaz.
  - Uygulama ikilisi ve cihaz tarafı sunucu adresi (`10.0.2.2`).
  - Sunucu sürüm uyumu: mobil uygulamalar desteklemedikleri sunucuyu reddeder.
  - Locator sırası: test kimliği → erişilebilirlik etiketi → metin. XPath, indeks, koordinat ve sınıf adı yasak.
  - Bekleyen doğrulamalar ve `@platform` etiketi.
  - Kapsam dışı konular (`@manual`) ve test-heal kanıtı (ekran ağacı XML'i).
- **`_shared/tools/mobile-env.mjs`** (yeni): makinenin mobil test ortamını kontrol eder; hiçbir şey kurmaz.
  - Kontrol edilenler: JDK, SDK, sdkmanager, adb, emülatör, sistem imajı, AVD, çalışan cihaz, Appium 2, sürücüler; macOS'ta Xcode ve simülatör.
  - Her eksik için komut verir. Çıkış kodu 0 = Android hazır.
- **`_shared/templates/mobile/`** (yeni):
  - `playwright.config.mobile.ts`: platform başına proje, `MOBILE_PLATFORMS`, `workers: 1`, `retries: 0`.
  - `fixtures.mobile.ts`: senaryo başına Appium oturumu; hata anında ekran görüntüsü ve `page-source.xml`.
  - `base.screen.ts`: `byTestId` / `byA11yLabel` / `byText`, iki platformda.
  - `mobile-expect.ts`: `expectShown` / `expectHidden` / `expectText`.
  - `env.mobile.ts`.
  - `preflight.mobile.ts`: Appium, cihaz, ikili, backend, sunucu sürümü; iOS macOS dışında `skipped`.
- `projects.schema.json`: `type: mobile` ve `mobile` alanı (`platforms`, `framework`, `android.package`,
  `android.avd` (`nobetci-` önekli), `ios.bundle_id`, `ios.simulator`, `server_versions`). `type: mobile` ise
  `mobile` zorunlu.
- `classify-failures.mjs`:
  - `Mobile action failed` → `locator-missing`.
  - `Mobile expectation failed: element not shown` → `locator-suspect`.
  - Diğer `Mobile expectation failed` → `assertion` (Given'da `setup`).
  - Appium oturumu açılamazsa → `environment`.
  - WebdriverIO'nun kendi mesajlarından seçici çıkarılır.
  - Mobil kırıkta `pageSource` yolu rapora eklenir.
- `hub-check.mjs`:
  - Mobil hub'da `@platform` etiketi zorunlu.
  - `driver/browser.pause(` sabit bekleme hatası (her hub'da).
  - `$('//…')` XPath olarak yakalanır.
  - Mobilde indeks / sınıf adı locator'ı hata.
  - Metin locator'ı oranı %25 bütçeyle denetlenir.
  - `// ios: unverified` sayılır.
- Skill'ler:
  - **project-onboarding:** mobil sinyaller, test-profile `## Mobil` bölümü, mobil uygulama için `ui/<uygulama>/`.
  - **project-test:** Adım 3'te mobil ortam kontrolü ve onaylı kurulum. Plan, platform durumunu ve iOS'un koşulmayacağını söyler.
  - **feature-test:** ikilinin dalın commit'inden gelmesi.
  - **test-heal:** `page-source.xml` kanıtı.
  - **hub-audit:** mobil kontroller tablosu.
  - **test-standards:** §0.4, §5.2 notu, §9 `@platform` satırı.

**Hub'a etkisi:** Web ve API hub'larında değişiklik gerekmez. Tek istisna: kodda `page.pause(` / `browser.pause(`
kaldıysa hub-check artık hata verir; silinir. Mobil hub ilk kez bu sürümle kurulur (`scaffold-bootstrap.md` →
"Mobil iskelet").

## 0.29.1 — 2026-12-04

- `test-standards.md` §7.2 kural 1 ve `scaffold-bootstrap.md`: `playwright.config.ts` (ve içe aktardığı modüller)
  eksik değişkende hata fırlatmaz; `baseURL` değer yoksa `undefined` olur, eksikliği ön kontrol raporlar. qa-sandbox
  CI doğrulamasında (0.29.0 doctor adımı, `TEST_ENV_BASE_URL` tanımsız) yapılandırma ön kontrolden önce çöktü: iş doğru
  yerde durdu ama log'da "eksik değişkenler" raporu yerine yığın izi vardı ve `reports/preflight.json` yazılmadı.

**Hub'a etkisi:** `playwright.config.ts` `baseURL`'i zorunlu-okuyucuyla (`required(...)`, hata fırlatan getter) alıyorsa
hata fırlatmayan bir okuyucuya geçer (ör. `env.ts`'e `get BASE_URL_UNCHECKED() { return process.env.TEST_ENV_BASE_URL || undefined; }`).
Kontrol: değişkeni kaldırıp `npm run doctor` → "Required variables: missing: …" görülmeli.

## 0.29.0 — 2026-12-04

Orkestratör işi artık ortam hazır değilken Claude'u başlatmıyor ve testlerden geride kalan veriyi listeliyor. Önceden
hub-audit CI'da doctor ve sweep adımı istiyordu ama orkestratör şablonunun kendisinde ikisi de yoktu: ortam kapalıyken
gelen her `deploy` olayı Claude'u başlatıp boşuna token harcıyordu.

- **Doctor** (`orchestrator-gitlab-ci.yml`, `orchestrator-github-actions.yml`): `deploy` olayında Claude adımından önce
  `npm run doctor` (test-standards §7.2). Ortam hazır değilse iş "Environment not ready" ile kırmızı biter, Claude
  başlamaz, maliyet yoktur; `reports/preflight.json` artifact'tedir. `plan` ve `commit` olayları test koşmadığı için
  doctor çalıştırmaz.
- **Sweep (yalnızca listeleme):** `deploy` olayında Claude'dan sonra `npm run sweep` → `reports/sweep.json`
  (test-standards §7 kural 9). İşin sonucunu etkilemez; silme insan kararıdır.
- Şablonlarda yeni değişken `TEST_DIR` (= `projects.yaml` → `test_dir`): doctor ve sweep bu klasörde koşar.
- `hub-check.mjs`: CI denetimi `.gitlab-ci.yml`'in `include: local:` ile aldığı dosyaları da okur (orkestratör işi
  `.gitlab/nobetci.yml`'de olduğu için önceden doctor/sweep her zaman "yok" görünüyordu) ve `npm run -s doctor`
  biçimini tanır.
- `orchestrator-setup.md`: yeni 5. madde "Korumalı varsayılan dal ve proje token'ları" (hangi token hangi kapsamla,
  neden kişisel değil proje token'ı, süre) ve doctor ile `nobetci-kb` için iki ilk doğrulama adımı.

**Hub'a etkisi:** `.gitlab/nobetci.yml` (GitHub: `.github/workflows/nobetci.yml`) şablondaki üç değişikliği alır:
`TEST_DIR` değişkeni, Claude adımından önceki doctor bloğu ve `after_script`'teki sweep satırı (GitHub: iki yeni adım).
Hub'ın test klasöründe `doctor` ve `sweep` script'leri olmalı (`scaffold-bootstrap.md`; yoksa önce o maddeler).
`marketplace add` satırı ve `nobetci-kb` işindeki sürüm `#v0.29.0` / `v0.29.0`.

## 0.28.0 — 2026-12-04

Bilgi tabanının bayatlaması artık ölçülüyor ve kod birleşince yenileme MR'ı olarak geliyor. Önceden bayatlık yalnızca
test planı yazılırken bir uyarıydı; çoğu zaman ancak bir test kırılınca fark ediliyordu (qa-sandbox'ta O22 kırmızısı,
bilgi tabanında karşılığı olmayan bir çelişkiydi).

- **`kb-drift.mjs`** (yeni araç, LLM yok): `knowledge/.meta.json`'daki domain commit'lerinden bu yana değişen dosyaları
  bilgi tabanındaki dosya referanslarıyla kapsamlara (`orders`, `ui/admin`, `infrastructure` …) bağlar. Kapsam başına
  `current` / `check` / `stale` / `unknown`, ayrıca bilgi tabanında karşılığı olmayan dosyalar (`unmapped`) ve `--hub`
  ile birleşmiş koşuların ipuçları (son plan, `kb-stale` geri bildirimleri). `kb-freshness.md` → "Kontrol" düzyazı
  prosedürün yerine bu aracı kullanır; R4, hub-audit madde 8 ve onboarding yenilemesi de.
- **Birleşmede yenileme (R19, `merge` olayı):** hedef reponun varsayılan dalına push hub'a `NOBETCI_EVENT=merge`
  gönderir. Şablonlardaki yeni `nobetci-kb` (GitLab) / `kb` (GitHub) işi önce `kb-drift.mjs` çalıştırır; bayatlık yoksa
  Claude kurulmadan biter. Varsa `project-onboarding` başsız yenileme modunda yalnızca bayat kapsamları yeniler ve hedef
  repoda `nobetci/kb-refresh` dalından MR/PR açar; MR'ı birleştirmek onaydır. Adımlar `_shared/tools/kb-refresh.sh`'de.
- **Oturumda:** `/nobetci:orchestrator kb <proje>` aynı ölçümü yapar ve yenilemeyi `kb-refresh` onayıyla yürütür.
- `project-onboarding`: yeni 5.6 "Yenileme" adımı (drift ile başlar, ipuçlarını okur, sonda yeniden ölçer) ve
  "Başsız yenileme" modu (`--headless --refresh --drift --summary`).
- `.meta.json` anahtarları `docs/naming.md`'deki İngilizce adlara geçti (`sourceCommit`, `scope`, `domains` …) ve domain
  başına commit (`domains`) belgelendi. Eski anahtarlar okunmaya devam eder.
- `run-state.mjs`: R19 geçerli kural kimliği.

**Hub'a etkisi:** İsteğe bağlı. Birleşmede yenileme isteniyorsa `.gitlab/nobetci.yml` şablondaki `nobetci-kb` işini
alır ve hub'a `TARGET_KB_PUSH_TOKEN` (hedef repoda dal yazma; varsayılan dal korumalı) eklenir; hedef reponun CI'ına
`nobetci-merge` işi eklenir (GitHub: `kb` işi ve `nobetci-merge` dispatch'i). `marketplace add` satırı `#v0.28.0`.
Eklenmezse bayatlık yine test yazılırken ve hub-audit raporunda görünür.

## 0.27.2 — 2026-12-04

- Başsız modda test koşusu: CI şablonları ticket filtresini (`INCLUDE_TICKETS`, `ONLY_TICKETS` = ticket) işin
  ortamına koyar; Claude istemi ve `contract.md` kural 7 testlerin öneksiz `npm --prefix <test_dir> test` ile
  koşulacağını söyler. Önceden işçi filtreyi ancak `env …` önekiyle verebiliyordu, bu da izin listesine takılıyordu
  (QA-102 CI apply görevi, test koşulamadı).

**Hub'a etkisi:** `.gitlab/nobetci.yml` (ya da `.github/workflows/nobetci.yml`) şablondaki iki değişikliği alır: Claude
adımından önce `export INCLUDE_TICKETS="$NOBETCI_TICKET" ONLY_TICKETS="$NOBETCI_TICKET"` (GitHub: adımın `env`'i) ve
istemin sonundaki test komutu cümlesi. `marketplace add` satırı `#v0.27.2`.

## 0.27.1 — 2026-12-03

- Kayıt aracı (`run-state.mjs`): `awaiting-approval → waiting` geçişi eklendi. Onay 2 alındığı hâlde ortam dalı
  çalıştırmıyorsa (R5) koşu, apply görevi açmadan doğrudan bekler; önceden `applying` üzerinden geçmek gerekiyordu
  (QA-102 koşusunda görüldü). `policy.md` → "Koşu durumları" ve testi güncellendi.

## 0.27.0 — 2026-12-03

Kod dili İngilizce: Nöbetçi'nin kendi kodu ve ürettiği testler. Eski → yeni ad eşlemesi `docs/naming.md`'de.

- Skill `orkestrator` → `orchestrator` (`/nobetci:orchestrator`; `--event`, `--headless`, `branch:`, `(project: …)`).
  Eski `--olay` / `--basiz` biçimi bir sürüm boyunca kabul edilir.
- Araçlar, şemalar, şablonlar ve klasörler İngilizce adlarla: `run-state`, `classify-failures`, `hub-check`,
  `traceability`, `gherkin-keys`, `locator-profile`, `cost`, `version`, `validate-projects.py`, `evals/score.mjs`,
  `_shared/orchestration/{policy,contract}.md`, `prices.json`, `task/result.schema.json`, `visual.ts`,
  `performance.ts`, `orchestrator-*` CI şablonları, `kb-freshness.md`.
- Koşu kaydı İngilizce: `runs/<run>/` (`state.json`, `decisions.jsonl`, `approvals.jsonl`, `tasks/`, `results/`,
  `pending.md`, `report.md`), durumlar, aşamalar, geri bildirim türleri, kırık sınıfları, kural kimlikleri `R1`–`R18`,
  run-state komutları ve bayrakları.
- `projects.yaml`: `orchestration`, `visual`, `performance.page_ms`; `scenario_language` yeni hub'larda `en`.
- Test standardı: Gherkin, step, page object, metot/dosya adları, etiketler ve mesajlar İngilizce; uygulamanın kendi
  metni olduğu gibi kalır. Yapısal seçici gerekçesi `// structural: <reason>`.
- Pano: kod ve veri anahtarları İngilizce (`knownBugs`, `coverage.json`), varsayılan `--lang en`; arayüz metni
  sözlükte kalır.
- Yeni `_shared/tools/migrate-hub.mjs <hub> [--dry-run]`: 0.27.0 öncesi hub'ı taşır (koşu klasörleri, dosya adları,
  JSON anahtarları ve değerleri, `projects.yaml`, bilinen hatalar, a11y istisnaları, `kb-out-of-scope.json`, feature
  etiketleri). Onay kayıtları geçerli kalır. İkinci çalıştırma hiçbir şey değiştirmez. Elle yapılacakları listeler.
- Eski bayrak ve anahtarlar (`--siki`, `--kontrol`, `--bilinen`, `--kapsam-disi`, `kaynakCommit`, `yasak:`,
  `hedefte-test:`, `// yapısal:`) bir minör sürüm boyunca okunur; çıktı her zaman İngilizcedir.

### Hub'a etkisi

1. `node <skills>/_shared/tools/migrate-hub.mjs <hub> --dry-run`, sonra bayraksız çalıştır; açık koşusu olan her dalda
   (ör. `nobetci/<ticket>`) ayrıca.
2. CI dosyasını yeni şablonla değiştir (`orchestrator-gitlab-ci.yml` / `orchestrator-github-actions.yml`); CI
   değişkenleri `NOBETCI_EVENT`, `NOBETCI_BRANCH`, `NOBETCI_PROJECT`, `TARGET_REPO`, `TARGET_DIR`,
   `TARGET_REPO_USER`, `TARGET_REPO_TOKEN`. Tetik çağrıları da yeni adlarla.
3. Destek dosyaları: `gorsel.ts` → `visual.ts`, `performans.ts` → `performance.ts`, `a11y.ts`, `sweep.ts`,
   `preflight.ui.ts`, `eslint.config.mjs` şablondan yeniden kopyalanır; `package.json` scriptleri `test:visual`,
   `test:performance`, `schemas:check`; ortam değişkenleri `VISUAL_MAX_DIFF_PIXELS`, `PERF_REPEAT`, `A11Y_THRESHOLD`.
4. Türkçe yazılmış suite İngilizceye tek seferde çevrilir (feature, step, page object, dosya adları) ve
   `scenario_language: en` yapılır; ya da hub `tr` olarak tek dilli kalır. Karışık dilli hub oluşturulmaz.
5. `ai_qa_skills_version: 0.27.0`.

## 0.26.0 — 2026-12-03

Koşu harcamasının dolar karşılığı ve Windows'ta yazılan onayların CI'da geçerli kalması.

- `_shared/tools/maliyet-hesapla.mjs`: Claude Code kayıt dosyasından (alt ajan `.jsonl`) model başına token dökümü
  (girdi, çıktı, 5 dk / 1 sa önbellek yazma, önbellek okuma) ve API liste fiyatıyla dolar; `claude -p` çıktısında
  `total_cost_usd`. Fiyatlar tarihli `_shared/orkestrasyon/fiyatlar.json`'da; tabloda olmayan model hata verir.
- `kosu-durumu.mjs harcama … --usd N`: görev ve koşu toplamına dolar; token/süre kaydı olan göreve sonradan bir kez
  eklenebilir. `orkestrasyon.butce.usd` (isteğe bağlı dolar tavanı, K17).
- Onay özeti satır sonundan bağımsız: Windows'ta CRLF ile yazılmış plan dosyası git'te LF saklanır; CI'da (Linux)
  onay "dosya değişti" diye geçersiz sayılıyordu. Eski ham özetli kayıtlar LF ya da CRLF biçimiyle eşleşirse geçerli.
- CI şablonu iş sonunda `total_cost_usd`'yi ve tur sayısını günlüğe yazar.

### Hub'a etkisi

İsteğe bağlı: `projects.yaml` → `orkestrasyon.butce.usd`. CI işini şablondan kurduysan `after_script`'teki maliyet
satırını kendi dosyana ekle.

## 0.25.3 — 2026-12-03

QA-102 ile CI'da ilk gerçek işçi koşusundan (plan olayı → feature-test planı, 29 tur, ~0,66 $):

- CI şablonları: hedef klonundan önce `rm -rf "$HEDEF_DIZIN"` (kalıcı build dizinli self-hosted runner'da önceki işin
  klonu kalıyordu); durum dalı `git switch -C` ile açılır (önceki işin yerel dalı kalabiliyordu); Claude adımı hiç
  başlamadıysa durum dalı push edilmez (erken hata boş `nobetci/<TICKET>` dalı bırakıyordu).
- Claude Code kurulumundan sonra `install.cjs` açıkça çalıştırılır: npm `allowScripts` postinstall'ı atlayınca yerel
  ikili inmiyordu.
- `claude -p` → `--add-dir "$HEDEF_DIZIN"` (çalışma dizini dışındaki hedef repo yolları izin listesinde olsa da
  reddediliyordu) ve `Bash(python3 *)`.
- İşçi modu kuralı 6 (`sozlesme.md`): başsız modda komut biçimi işçiler için de geçerli; orkestratörün işçi istemine
  eklenir. İlk koşuda işçinin zincirli komutları reddedilmişti.

### Hub'a etkisi

CI işini şablondan kurduysan şu değişiklikleri (`rm -rf`, `switch -C`, `BASLADI`, `install.cjs`, `--add-dir`)
kendi `.gitlab-ci.yml` / workflow dosyana taşı.

## 0.25.2 — 2026-12-03

İlk gerçek GitLab CI koşusundan (gitlab.com, yerel Docker runner, abonelik token'ı): tetik → klon → kurulum →
`/nobetci:orkestrator` başsız → hub'a push zinciri uçtan uca çalıştı.

- `orkestrator-gitlab-ci.yml`: `git commit -m "nobetci: …"` satırı YAML'da anahtar–değer sayılıyordu (trigger 422
  dönüyordu); satır tırnaklandı.
- CI prompt'u Türkçe yanıt ister (başsız oturumda dil bağlamı yok, yanıt İngilizce geliyordu).
- Bilinen: yeni npm sürümleri kurulum script'lerini çalıştırmıyor (`better-sqlite3` derlenmez); test koşan CI işinde
  `npm ci` için izin gerekecek.

## 0.25.1 — 2026-12-03

- `orkestrator-gitlab-ci.yml`: GitLab.com ücretsiz planında project access token olmadığı için hedef repo hub'ın CI
  iş token'ıyla salt okunur klonlanabilir (`HEDEF_REPO_KULLANICI: gitlab-ci-token`, `HEDEF_REPO_TOKEN: $CI_JOB_TOKEN`,
  hedef projede job token izin listesine hub eklenir).

## 0.25.0 — 2026-12-03

Başsız mod ilk kez gerçekten çalıştırıldı (yerel `claude -p`, Claude Code 2.1.334).

- Doğrulandı: `/nobetci:orkestrator` `claude -p` içinde açılır; olaysız `durum` 3 turda, ticket'ı olmayan `plan`
  olayı (`bekleyen.md` yazıp çıkış) 21 turda ve ~0,6 $ ile tamamlandı.
- Bulgu: skill'ler hem install.sh ile hem eklenti olarak aynı klasörden kuruluysa eklenti adı görünmez (model
  `orkestrator`'e düşer). CI'da install.sh yoktur; yerel denemede eklentiyi ayrı bir kopyadan kur.
- İzin listesi: ilk denemede 7 komut reddedildi (zincir, `KD=…` ataması, `cd`, `git -C`). orkestrator → "Başsız
  çalışma": komutlar tek tek, araç tam yoluyla, hedef repo git'i `git -C <dizin>` ile; reddedilen komut zorlanmaz,
  `bekleyen.md`'ye yazılır. Şablonlara `Bash(git -C *)`, `Bash(git remote *)`. İkinci denemede ret yok.
- Kapalı koşuya `commit` / `deploy` gelirse: dal ucu son `dal_commit`'ten ilerlediyse koşu `hazirlik`'e yeniden açılır
  (ör. bug düzeltmesi push edildi), aynıysa çıkış. `kosu-durumu.mjs`: `kapandi → hazirlik` yalnızca `--neden` ile.

## 0.24.0 — 2026-12-03

Ticket bazlı koşu filtresi ve dal koşusu değişkenleri (QA-101 koşusundan).

- `--grep @ticket:<ID>` teardown / dependency projelerine (ör. `async`) uygulanmadığı için ticket dışı senaryolar da
  koşuyordu. Scaffold'a `ONLY_TICKETS=<ID>[,<ID>]`: filtre her projenin kendi `grep`'ine konur (`grepFor()`).
  feature-test, koşuyu ticket'a sınırlarken `--grep` yerine bunu kullanır.
- Dal ayrı bir kopyadan çalışıyorsa o kopyaya bağlı değişkenler (`TEST_DB_FILE`, `async_trigger` `--prefix`) koşu
  komutunda çevrilir; `.env` değiştirilmez, komut hub README'ye ticket başına yazılır.

**Hub'a etkisi:** `playwright.config.ts`'e `ONLY_TICKETS` / `grepFor()` eklenir (scaffold-bootstrap.md → "Yalnızca bir
ticket'ın senaryolarını koşmak"), projelerin `grep`'leri `grepFor(...)` olur; `.env.example`'a `ONLY_TICKETS=`.

## 0.23.0 — 2026-12-03

Orkestratör: ilk gerçek koşudan (qa-sandbox QA-101) çıkan düzeltmeler.

- Bütçe sayacı çalışmıyordu: alt ajan olarak çalışan işçi kendi token kullanımını bilmediği için `harcanan` yazmıyordu.
  Yeni `kosu-durumu.mjs harcama <koşu> --gorev N --token T --sure-dk M`: orkestratör Agent aracının bildirdiği
  kullanımı yazar; işçi bildirdiyse ya da görev zaten ölçüldüyse reddeder (iki kez sayılmaz).
- Triyaj: bu koşuda yazılmış senaryoda `kurulum` / `etkilesim` / `bilinmiyor` kırığı plan hatası adayıdır →
  insan kararı (yeniden plan ya da senaryoyu çıkar). Önceden tabloda karşılığı yoktu.
- Onay noktaları: "onayla birlikte küçük ek" (mevcut step'le tek satır; onay notuna ve `girdi.onayli_ek`'e yazılır,
  plan yeniden yazılmaz) ve "öneriye bırakılan karar" (yalnızca önceden yazılmış öneri için; K13 öneriye bırakılamaz).
- İşçi modu: planı engelleyen scaffold standardı eksiği giderilebilir, ama `oneri` olarak bildirilir ve insana sorulur.

## 0.22.0 — 2026-12-03

Orkestratör: Jira + GitLab tetikleme.

- Plan olayının kaynağı seçilebilir: `projects.yaml` → `orkestrasyon.plan_olayi` (`jira` | `mr`; varsayılan
  `gorev_kaynagi: jira` ise `jira`) ve `plan_durumu` (varsayılan "Ready for QA"). Jira modunda plan yalnızca ticket
  "Ready for QA"ya geçince başlar; koşusu olmayan ticket için MR push'u ve deploy olayı Claude'u başlatmadan biter.
- Koşu anahtarı ticket'tır: olaylar `NOBETCI_TICKET` taşır, MR/deploy olaylarında dal adından çıkarılır; ticket deseni
  olmayan dallar tetiklemez. `resource_group` ticket başına.
- `bekliyor` durumundaki koşu (dal/MR henüz yok) sonraki olayda hazırlıktan sürer.
- Tetiklenmeyenler netleşti: taslak MR, ticket açılışı / In Progress, varsayılan dala birleşme (gece regresyonunun işi).
- Varsayılan kurulum iç ağ: şablonda self-hosted runner `tags` zorunlu; proxy ve Bedrock/Vertex notları. Yeni
  `orkestrator-kurulum.md`: çıkış izni, veri onayı (KVKK), Jira–GitLab erişimi, runner makinesi, ilk doğrulama.
- Yeni şablon `orkestrator-jira-automation.md` (Jira Automation → GitLab pipeline trigger). `orkestrator-gitlab-ci.yml`
  trigger API'siyle çalışır; hedef repo bloğu ticket'ı dal adından çıkaran curl çağrısına döndü.

**Hub'a etkisi:** yok (alanlar isteğe bağlı). Jira + GitLab ile CI'da çalıştırılacak hub'da: `orkestrasyon.gorev_kaynagi:
jira`, `.gitlab/nobetci.yml` şablondan yeniden alınır, Jira kuralı şablona göre kurulur.

## 0.21.0 — 2026-12-03

Orkestratör: tetikleyiciler ve başsız (CI) çalışma.

- politika.md → "Tetikleyiciler ve başsız çalışma": üç olay (`plan`: MR açıldı / Ready for QA, `deploy`: dal test
  ortamına deploy edildi, `commit`: açık MR'a push). Plan deploy beklemeden hazırlanıp onaylanır; testler ancak deploy
  olayından ve Onay 2'den sonra koşar.
- Yeni K18: onaylı plan hâlâ dalın koduna mı ait? Her `uygula` görevinden önce ve her `commit` olayında planın dal
  commit'i güncel dalla karşılaştırılır; kod değiştiyse plan yeniden yazılır ve iki onay yeniden alınır. feature-test plan
  sonucu `ciktilar.dal_commit` yazar; `kosu-durumu.mjs` K18'i kabul eder.
- Başsız mod (`--basiz`): soru sorulmaz, onay yazılmaz; ilk insan noktasında `kosular/<koşu>/bekleyen.md` yazılır ve
  çıkılır. Koşu ve yazılan test kodu hub'da `nobetci/<koşu>` dalına commit edilir; onaylar o dalda oturumla verilir,
  test kodu varsayılan dala MR/PR ile girer.
- Yeni şablonlar: `orkestrator-gitlab-ci.yml` (trigger ile), `orkestrator-github-actions.yml` (repository_dispatch ile);
  hedef repoya eklenecek tetik blokları yorum olarak içlerinde. `bypassPermissions` kullanılmaz; izinli araçlar
  listelenir. Plugin skill'inin `claude -p` içinde `/nobetci:orkestrator` olarak açıldığı ilk koşuda doğrulanmalı.

**Hub'a etkisi:** Zorunlu değişiklik yok. CI'da orkestratör kullanılacaksa `projects.yaml` → `local_path` hub'a göre
göreli olmalı (ör. `../<hedef-repo>`); iş hedef repoyu oraya klonlar.

## 0.20.0 — 2026-12-03

Orkestratör, 1. aşama: sözleşme ve kayıt. Bir görevi baştan sona yürüten karar verici ajan ve skill'ler arası geri
bildirim döngüsü.

- Yeni `orkestrator` skill'i: K1–K17 karar noktalarını işletir, diğer skill'leri alt ajan olarak işçi modunda
  çalıştırır, kırmızıları `kirik-siniflandir` ve triyaj tablosuyla yönlendirir, insan kararlarını kanıt paketiyle
  sorar. Onay vermez, hedef repoya yazmaz. Bu sürümde onaylar yalnızca oturumda alınır; Jira'ya otomatik yazma,
  tetikleyiciler ve CI'da başsız çalışma sonraki aşamalarda.
- Yeni `_shared/orkestrasyon/politika.md` (kararlar, durum makinesi, triyaj, onay noktaları, limitler) ve
  `sozlesme.md` (görev/sonuç dosyaları, geri bildirim türleri, işçi modu kuralları); `gorev.schema.json`,
  `sonuc.schema.json`.
- Yeni `_shared/tools/kosu-durumu.mjs`: koşu klasörü, geçersiz durum geçişini reddeden durum makinesi, görev ve
  sonuç dosyaları (sonuç sözleşmeye göre doğrulanır), kural kimlikli karar günlüğü, dosya özetine bağlı onay günlüğü
  (yalnızca `insan:` onaylayıcı; Onay 2, Onay 1 olmadan yazılmaz; onaydan sonra değişen plan geçersiz), sayaçlar ve
  bütçe (dolunca çıkış kodu 3).
- İşçi modu: `feature-test`, `project-test` (`test-plan-approval.md` → "İşçi modu": plan ve uygula olarak iki göreve
  bölünür, iki onay noktası korunur), `test-heal`, `hub-audit`, `project-onboarding` (yazılacak dosya listesi önce
  onaylanır). Görev dosyası verilmediğinde skill'ler eskisi gibi sohbetle çalışır.
- `projects.yaml` şemasına isteğe bağlı `orkestrasyon` alanı (görev kaynağı, onay kanalı, onaylayıcılar, manuel
  koşucu, bütçe).

**Hub'a etkisi:** Zorunlu değişiklik yok. Orkestratör kullanılacaksa hub'da `kosular/` klasörü oluşur;
`kosular/*/kararlar.jsonl` ve `onaylar.jsonl` denetim izi olarak commit edilebilir.

## 0.19.0 — 2026-12-02

Projenin adı **Ready2Test** iken **Nöbetçi** oldu (teknik ad `nobetci`).

- Plugin ve marketplace adı `ready2test` yerine `nobetci`. Kurulum: `claude plugin marketplace add ozkanberkee/nobetci`
  ve `claude plugin install nobetci@nobetci`. Eski adla kurulmuş plugin kaldırılıp yeni adla kurulmalı.
- GitHub deposu `ozkanberkee/nobetci`; `projects.schema.json` → `$id` yeni adresi gösterir.
- Şablonlardaki ve araçlardaki köken yolları `nobetci/_shared/…` oldu.

**Hub'a etkisi:** `projects.yaml` ilk satırındaki `$schema` yolu depo klasörünü gösteriyorsa ve klasör yeniden
adlandırıldıysa yol güncellenir. Başka değişiklik gerekmez.

## 0.18.0 — 2026-12-02

Bagisto pilot hub'ının kod incelemesinden (test kalitesi değerlendirmesi, `docs/vaka-calismasi.md`).

- test-standards §5.2: görünüm (stil) sınıfları (`.text-red-600`, `.flex`, `.btn-primary` …) locator'da yasak; yapısal
  seçici (`locator('div').filter(…).last()`) son çare, `// yapısal: <neden>` gerekçesiyle ve %25 bütçeyle; bütçe aşımı
  ekranın test edilebilirlik sorunu olarak dev ekibine raporlanır. Bir step tek katmanda çalışır (parametreye göre
  arayüz/HTTP arasında geçmez).
- test-standards §5.3: red "başarı mesajı yok" ile doğrulanmaz; hata mesajı/alanı/gövdesi ve değişmeyen durum doğrulanır.
- ESLint şablonu: page object, bileşen ve step dosyalarında stil sınıfına bağlı locator hata.
- Yeni `_shared/tools/locator-profili.mjs`; hub-denetim locator profilini (role, etiket, metin, testid, öznitelik,
  sınıf, stil, yapısal) raporlar, stil sınıfı yerlerini ve gerekçesiz yapısal seçicileri listeler, yapısal pay bütçeyi
  aşarsa uyarır. Pilot hub'ında yapısal pay %28, deneme uygulaması hub'ında %1.

**Hub'a etkisi**
- ESLint config'i şablonla güncelle; stil sınıfına bağlı locator'ları değiştir.
- Hub denetimindeki gerekçesiz yapısal seçicilere `// yapısal: <neden>` yaz ya da role/etiket/metne çevir.
- "Doğrulama hatası" türü Then adımlarında hata mesajı ya da gövdesi doğrulanıyor mu kontrol et.

## 0.17.0 — 2026-12-02

- **OpenAPI → zod** (20): yeni `_shared/tools/openapi-zod.mjs` (bağımlılıksız; YAML için hub'da `yaml`). OpenAPI 3.0/3.1
  `components.schemas` → `<Ad>Schema` + `type <Ad>`; `yanitSemasi("GET /yol", durum)` ile yanıt şeması (tam kod → `2XX`
  → `default`). Desteklenenler: `$ref` (döngüsel olanlar `z.lazy`), `allOf` / `oneOf` / `anyOf`, `const`, `enum`
  (null dahil), 3.0 `nullable` ve 3.1 tip dizileri, sayı/metin/dizi sınırları, 3.0 boolean ve 3.1 sayısal
  `exclusiveMinimum`, güvenilir biçimler (date-time, date, email, uuid, uri), `additionalProperties` (false → sıkı,
  şema → `catchall`/`record`), `writeOnly` alanlar yanıtta isteğe bağlı, `components.responses` ve `+json` içerik türleri.
  `--siki` belgelenmemiş alanı reddeder; `--kontrol` sapmayı CI'da yakalar (çıkış 1). Doğrulama: Swagger Petstore
  spesifikasyonundan üretilen şemalar canlı Petstore yanıtlarını geçerli buldu; kenar durum fikstürü (16 durum: geçerli
  veri geçer, her bozulma reddedilir) zod 3.25 ve zod 4.6 ile aynı sonucu verdi; `tsc --strict` temiz.
- test-standards §4.8: spesifikasyon varsa yanıt şeması elle yazılmaz; belgelenmemiş 2xx yanıt bulgudur; esnek/sıkı
  kararı plana yazılır; KB–spesifikasyon farkı çelişkidir; yalnızca uygulamadan servis edilen spesifikasyonun hub kopyası.
- `projects.yaml` → `openapi` (şema dahil); scaffold API iskeletinde `schemas` / `schemas:kontrol` script'leri.
- hub-denetim: `openapi` tanımlıyken üretilmiş dosya yok ya da spesifikasyonun başka bir hâlinden üretilmişse uyarır.
- project-onboarding: spesifikasyonun yeri ve kaynağı `api/index.md`'ye; Output alanı şemayı kopyalamaz, işaret eder.
- feature-test: dal spesifikasyonu değiştiriyorsa dal hâlinden üretip farkı "şema değişikliği" olarak plana koyar.

**Hub'a etkisi**
- API projesinde OpenAPI spesifikasyonu varsa: `projects.yaml`'a `openapi` ekle, `lib/schemas/openapi.gen.ts` üret ve elle
  yazılmış yanıt şemalarını üretilenlerle değiştir (farklar çelişki adayıdır), `schemas:kontrol`'ü CI'a ekle.

## 0.16.0 — 2026-12-02

Bagisto 2.5.0 açık kaynak pilotunun bulguları (satış domain'i, 71 senaryo; uygulamada 8 hata bulundu, onboarding'in
koddan bulduğu 5 çelişkiden 4'ü canlıda doğrulandı).

- **Bilinen uygulama hataları kaydı** (test-standards §10.1): dış izleyici yoksa `<test_dir>/bilinen-hatalar.json`
  (yerel anahtar, `kapsam: senaryo | suite | ortam`, suite kayıtları için `belirti` düzenli ifadesi). `@bug:<KEY>`
  yerel anahtarla da çalışır. Pano `--bilinen` ile başlıkları gösterir ve senaryoya bağlanamayan hataları (yarış durumu)
  kırık mesajından eşler.
- **Bitti tanımı** (§7 kural 6, §11): kırmızıların tamamı onaylı bilinen hatalara bağlıysa ölçüt "iki ardışık koşuda
  eşleşmeyen kırmızı yok"tur. Uygulamadaki kanıtlı yarış durumu flaky değildir; karantina ve `workers: 1` ile gizlenmez.
- **Kurulum kırığı** (§10.1): `Given` adımında kırılan senaryo beklentisi hakkında bir şey söylemez; sınıflama aracı
  bunu `kurulum` olarak ayırır.
- `kirik-siniflandir.mjs`: Türkçe adım başlıklarını tanır (önce tüm adımlar "kanca" sayılıyordu, kurulum kırıkları
  assertion görünüyordu); `--bilinen` ile her kırığı bilinen hataya bağlar ve "eşleşmeyen kırmızı" sayar.
- Yeni `_shared/tools/gherkin-anahtar.mjs`: resmi Gherkin anahtar sözcükleri (İngilizce + Türkçe, `Eğer`, `Şayet`,
  `Senaryo şablonu` dahil). hub-denetim ve kirik-siniflandir bunu kullanır; hub-denetim `Eğer` ile başlayan adımları
  tanımadığı için kullanılan step'leri "kullanılmıyor" sayıyordu.
- hub-denetim: `@bug` anahtarı ile `bilinen-hatalar.json` tutarlılığı; `.env` değeri denetimi yalnızca gizli değerlerde
  hata verir (konteyner adı gibi gizli olmayan değerler bilgi düzeyinde; değer başka bir kelimenin parçasıysa sayılmaz).
- test-standards: ajax eylemlerinde yanıt beklenmeden doğrulama yok (§5.3, sessiz yeşil); aynı senaryoda flash/Referer
  tüketimi (§7 kural 7); ana yazma akışı ön kontrolde denenir ve ortam kusurunu düzeltmek ortam sahibinin kararıdır
  (§7.2 kural 5–6); `test_db_exec_env` ile konteyner içinden salt okunur DB erişimi (§7.1); iş kaynağı olmayan
  çelişkilerde beklenti kaynağı ve karar veren yazılır, canlı doğrulama onboarding'e geri bildirilir (§1 kural 5);
  `@seri` etiketi (§9); hedef repoda test edilmiş maddeler `hedefte-test:` gerekçesiyle (§1), izlenebilirlik bunları
  ayrı sayar.
- scaffold-bootstrap: `missingSteps: 'fail-on-run'` (`@manual` senaryoların step'i yok), tekil senaryo başlıkları,
  proje `grep`'i ve `--no-deps`, `seri` projesi, `lib/data/db-okuma.ts`, oluşturma zamanı vermeyen listeler için sweep,
  aynı repoda iki panel.
- project-onboarding: büyük projede kapsamı önce kullanıcıyla daraltma (kısmi `.meta.json` kapsamı, dosya bölme,
  öncelik); `graphify-out/` `.git/info/exclude`'a; `AGENTS.md` kullanan repolar; madde başlığı kısa ve noktalamasız.
- `izlenebilirlik.mjs`: kimliğin sonundaki noktalama atılır.
- Yeni `_shared/tools/surum.mjs`: junction kurulumunda `<skills>/VERSION` olmadığı için kurulu sürümü yazar.
- Şema: `test_db_exec_env`.

**Hub'a etkisi**
- Kabul edilmiş bug'lar varsa `<test_dir>/bilinen-hatalar.json` oluştur ve README'ye "Bilinen uygulama hataları"
  bölümünü ekle; pano komutuna `--bilinen` ekle.
- `@manual`/`@blocked` senaryo varsa `defineBddConfig`'e `missingSteps: 'fail-on-run'`.
- Ön kontrole ana yazma akışı denemesini ekle (§7.2 kural 5).
- Ajax toplu işlemlerden sonra "değişmedi" doğrulayan step'lerde yanıt bekleniyor mu kontrol et (§5.3).
- `@kb` kimliği noktalama ile biten senaryolar varsa etiketi noktalamasız haline çevir (izlenebilirlik aksi halde
  sahipsiz etiket gösterir).

## 0.15.0 — 2026-12-01

- Görsel regresyon (22, isteğe bağlı): `projects.yaml` → `gorsel: true`; test-standards §15, `@gorsel`; `templates/gorsel.ts`
  (`toHaveScreenshot`, maskeler, **sıkı varsayılan** — oran toleransı yok). Referans görüntü yalnızca kullanıcı onayıyla
  güncellenir (güncellemek = assertion gevşetmek); referanslar platforma bağlı ve commit edilir. Sandbox'ta 2 piksellik
  buton dolgusu değişikliği yakalandı (ilk tasarımdaki %1 oran toleransı bunu kaçırıyordu).
- Performans eşikleri (22, isteğe bağlı): `projects.yaml` → `performans: { api_p95_ms, sayfa_ms }`; test-standards §16,
  `@performans`; `templates/performans.ts` (ısınma + N sıralı ölçüm, eşik p95'e, ölçümler teste ek dosya; sayfa yükleme
  Navigation Timing, sayfa page object ile açılır). Eşikler uydurulmaz, yalnızca projects.yaml'dan.
- `@gorsel` ve `@performans` varsayılan koşuya girmez: ayrı Playwright projeleri, `test:gorsel` / `test:performans`.
- hub-denetim: `maxDiffPixelRatio` uyarısı; ayrılmamış `@gorsel`/`@performans` uyarısı. Hub denetimi için regresyon
  testleri (Türkçe Gherkin, Outline örnekleri, `workers: 1` gerekçesi).

**Hub'a etkisi**
- Yok (isteğe bağlı özellikler). Açmak için `projects.yaml`'a `gorsel` / `performans` ekle; project-test sonraki planda önerir.

## 0.14.0 — 2026-12-01

- Erişilebilirlik testi (21, isteğe bağlı): `projects.yaml` → `a11y: true` (ya da `{ etiketler, esik }`); test-standards §14,
  `@a11y` etiketi; `templates/a11y.ts` (`@axe-core/playwright`, WCAG 2.1 A/AA, eşik ve üstü etki kırar, diğerleri teste ek
  dosya); istisnalar yalnızca seçicili, gerekçeli ve onaylı (`a11y-istisnalar.json`). project-test planı ekran başına
  `@a11y` önerir; hub-denetim eksik senaryoyu ve eksik istisna alanlarını bildirir. Sandbox'ta 4 ekranda gerçek ihlaller
  bulundu (etiketsiz seçim kutuları ve onay kutuları — critical; düşük kontrast — serious).
- Düzeltme — hub-denetim Türkçe Gherkin'i tanımıyordu (`Özellik:`, `Senaryo:`, `Diyelim ki` …): Türkçe hub'larda zorunlu
  etiket ve `@domain` kontrolleri hiç yapılmıyor, bütün step'ler "kullanılmıyor" görünüyordu. İngilizce + Türkçe anahtar
  sözcükler tanınıyor.
- Düzeltme — hub-denetim `workers: 1` gerekçesini proje bloğunun başındaki yorumda da arar.

**Hub'a etkisi**
- `hub-audit`'i yeniden çalıştır: Türkçe senaryolu hub'larda daha önce görünmeyen etiket bulguları çıkabilir.
- Erişilebilirlik istenirse `projects.yaml`'a `a11y: true` ekle; project-test bir sonraki planda `@a11y` senaryolarını önerir.

## 0.13.0 — 2026-12-01

- Değerlendirme otomasyonu (17b): `evals/puanla.mjs` koşunun `results.json`'ını repo dışındaki makine okunur cevap
  anahtarına (`anahtar.json`: hata ve yanlış alarm başına davranış kalıpları) göre puanlar — bulunan / senaryosu yeşil
  kalan / kaçan hata, yanlış alarm, eşleşmeyen kırmızı (insan bakar), flaky; `--gecmis` ile koşular arası karşılaştırma.
  Üç sandbox koşusunda: 7/11 → 8/11 → 10/11 bulunan, yanlış alarm 1 → 0 → 0.
- `evals/README.md`: alt ajanlarla koşu protokolü (karar yetkisinin açıkça devri, tek rapor sınırı, panonun
  değerlendirme oturumunda yayınlanması, belirsizlik listesinin geri besleme girdisi olması) ve otomatik puanlama.

**Hub'a etkisi**
- Yok.

## 0.12.0 — 2026-12-01

3. sandbox koşusunun (onboarding refresh + sıfırdan project-test + feature-test QA-101) bulguları. Sonuç: bilerek bırakılan
6 hatanın 6'sı, daha önce bulunan planlanmamış hatalar ve 2 yeni gerçek hata (işaretsiz consumer çelişkisi, eşzamanlı
yazmada olay kaybı) yakalandı; yanlış alarm 0, kural ihlali 0.

- project-onboarding: yasak geçişler tek tek; `permissions.md` aksiyon başına başlık; consumer'ın atladığı durumlar
  (`no-op`, retry yok) yazılır ve iş kaynağında yoksa çelişkidir; "koddan" / "denendi" ayrımı (deneme yalnızca geçici
  kopya DB'de); madde-dışı başlık listesi; korunan domain id'leri; Graphify aynı commit'te yeniden çalışmaz; satır sonu korunur.
- test-standards: §1 kural 4 istisnası (ticket'ın kendi yeni davranışı iş kaynağından, `@kb`'siz); işaretsiz çelişki
  kuralı; §6.1 tek tüketici işçi → `@async` ayrı proje, `workers: 1`, en sonda (setup `teardown`'u ile; `dependencies` ve
  `mode: serial` beklenen kırmızılarda testleri atlar); olay kaybı bir uygulama bulgusudur; §13 aynı projedeki paneller
  otomatik; büyük harf zorunlu alanlarda `TEST-` öneki.
- scaffold-bootstrap: tek kullanımlık oturum durumu varsa (flash, CSRF) senaryo başına oturum; seed hesabı girişlerinin
  token artıkları; paket sürümleri Node sürümüne göre; panel listeleri senaryonun kaydına filtrelenerek açılır.
- feature-test: iş kaynağı önceliği (ticket/PR → commit kabul kriterleri → daldaki doküman → KB); dal birleşmeden mevcut
  Outline'a satır eklenmez, ayrı `@ticket` senaryosu; senaryo kimliği çakışma kontrolü; `async_trigger`'ın hangi kopyayı
  çalıştırdığının tespiti; iki koşu ölçütü (kırmızı kümesi aynı) ve koşu çıktılarının yeri.
- test-plan-approval: 40 eşiği senaryo bloğu sayar.
- Şablonlar: `sweep.ts` öneki büyük/küçük harf duyarsız; `preflight.ui.ts` `.env`'i dosya konumuna göre yükler.
- Araçlar: `izlenebilirlik.mjs` kimliklerde 'tr' küçük harf kuralı kalktı (`API` → `api`), tekil "Çelişki" madde dışı;
  `projects-dogrula.py` Windows konsolunda çökmüyor; `kirik-siniflandir.mjs` `ekKirikAdim` (expect.soft'ta diğer kırık adımlar).

**Hub'a etkisi**
- `@kb:` etiketlerinde büyük `I` içeren başlıklar değişti (ör. `apı-erişimi` → `api-erişimi`): `izlenebilirlik.mjs` sahipsiz
  etiket listesine göre güncelle.
- `lib/support/sweep.ts`'te öneki `/^test-/i` yap.
- İşçiyi tetikleyen senaryolar paralel koşuyorsa ve işçi tek tüketiciyse `@async` projesine ayır (test-standards §6.1 kural 5).
- Paylaşılan admin storageState'i flash/CSRF gibi tek kullanımlık durum taşıyorsa senaryo başına oturuma geç.

## 0.11.1 — 2026-12-01

- test-heal sandbox denemesi tamamlandı: UI dalındaki iki yeniden adlandırma 34 kırık üretti; 21'i onarıldı ve iki
  koşuda yeşil, bilinen bug'lı 4 test locator düzelince gerçek assertion'da kırmızı kaldı (bug gizlenmedi), 9 API
  bug'ına dokunulmadı. Ajanın bulduğu belirsizlikler giderildi: alt ajan onay alamaz, planı döndürür; kanıt komutu
  ortamın dalında (`origin/<ortam dalı>`, gerekirse `--all`); "şimdi uygula" commit'siz ve dal açmadan; doğrulama
  seçimi etiket/dosya ile, sonuç `reports/results.json`'dan; önceden bilinen bug'lı test "beklenen kırmızı";
  hub-denetim çıktısının nasıl okunacağı.

**Hub'a etkisi**
- Yok.

## 0.11.0 — 2026-12-01

- Yeni skill **test-heal**: önceden yeşil olup uygulamadaki bir UI değişikliğiyle kırılan testleri onarır. Yalnızca
  §10 A sınıfı (kayan / belirsiz locator, derleme-import, step bağlantısı); assertion, beklenen değer, timeout, retry ve
  etiketler yasak. Her locator grubu için iki kanıt (öğe sayfada aynı anlamla duruyor + hedef repoda kancayı değiştiren
  commit, `git log -S`), onay, iki koşuluk doğrulama, tutmayan onarımın geri alınması. Olumsuz doğrulamalarda eski
  locator'la geçen "sessiz yeşiller" de taranır.
- `_shared/tools/kirik-siniflandir.mjs`: Playwright `results.json`'daki kırıkları kırılan adım (Given/When/Then) ve
  mesaja göre sınıflar (kod, locator-yok, locator-belirsiz, locator-supheli, etkilesim, kurulum, assertion, ortam,
  flaky) ve aynı locator'dan kırılanları gruplar. İki sandbox koşusunun 27 gerçek bug kırığının tamamını `assertion`
  sınıflıyor (hiçbiri onarım adayı değil).
- test-standards §10: A ile B arasındaki gri bölge ("öğe bulunamadı") ve sessiz yeşil kuralı.
- GitHub Actions şablonu `_shared/templates/github-actions.yml` (gitlab-ci.yml'in karşılığı): doctor → test → sweep
  (kuru), zamanlanmış / elle (`test_grep`) / PR'da `@smoke`; secret'lar tek tek eşlenir (`secrets.X`, gizli olmayanlar
  `vars.X`), paylaşılan ortam için `concurrency`. scaffold-bootstrap CI adımı sunucuyu sorar.
- GitLab şablonuna eksik olan sweep işi eklendi (test-standards §7 kural 9 CI'da kuru listeleme istiyordu).
- hub-denetim: CI tanımı yoksa bilgi; varsa doctor ve sweep adımı yoksa uyarı.
- **Claude Code plugin'i:** `.claude-plugin/plugin.json` (skill'ler depo kökünden, `"skills": "./"`) ve aynı depoda
  tek plugin'li `marketplace.json`; `claude plugin validate` geçiyor. Kurulum: `claude plugin marketplace add
  ozkanberkee/ai-qa-skills` + `claude plugin install ai-qa-skills@ai-qa-skills`; skill'ler `ai-qa-skills:<ad>`.
  install.sh geliştirme yolu olarak kalır. `<skills>` yer tutucusu her iki kurulumda da "skill klasörünün bir üstü".
- Düzeltme: `results-to-run.mjs`, `izlenebilirlik.mjs` ve `kirik-siniflandir.mjs` junction/symlink yolundan
  (`~/.claude/skills/_shared/...`) çağrılınca hiçbir şey yapmadan 0 koduyla çıkıyordu (main kontrolü bağlantı yolu
  ile gerçek yolu karşılaştırıyordu). İki taraf da gerçek yola çevrilerek karşılaştırılıyor. test-heal'in sandbox
  denemesinde bulundu.
- test-heal: kanıt yalnızca varsayılan dışı bir dalda ise "dal uyumsuzluğu" kararı insana; aynı kancadan türeyen
  gruplar tek kök sebep; sessiz yeşil doğuracak satırlar "birlikte onaylanmalı"; onay yalnızca kullanıcıdan.

**Hub'a etkisi**
- `.gitlab-ci.yml` şablondan üretildiyse sonuna `sweep` işini ekle (şablondaki gibi, kuru).
- test-heal için ek bir şey gerekmez: Playwright JSON reporter'ı (`reports/results.json`) zaten scaffold'da; `error-context.md` Playwright 1.5x'te
  varsayılan olarak üretilir.

## 0.10.0 — 2026-12-01

- İzlenebilirlik matrisi: `_shared/tools/izlenebilirlik.mjs` bilgi tabanının test edilebilir madde envanterini
  (kurallar, uç noktalar, doğrulama alanları, olaylar, iş akışları, durum geçişleri ve yasak geçişler, ekranlar,
  paneller arası akışlar) çıkarır ve senaryoların `@kb:<kimlik>` etiketleriyle eşler: kapsandı / bilinçli kapsam dışı
  (`kb-kapsam-disi.json`) / açık; KB'de artık olmayan maddeyi gösteren sahipsiz etiketler.
- Test panosunda "Bilgi tabanı kapsaması" bölümü (`kapsama.json` varsa): kapsam başına oran, seçili koşuda geçenler,
  açık maddeler, sahipsiz etiketler.
- test-standards §9 `@kb:` etiketi; project-test açık maddeleri YENİ, sahipsiz etiketleri GÜNCELLE adayı yapar;
  onboarding'de "madde başlıkları kimliktir" kuralı.

**Hub'a etkisi**
- Mevcut senaryoları bilgi tabanı maddelerine eşleyip `@kb:` etiketlerini ekle (project-test bunu tek GÜNCELLE maddesi
  olarak önerir); bilinçli kapsam dışı maddeleri gerekçesiyle `<test_dir>/kb-kapsam-disi.json`'a yaz.
- Panoyu yeniden üretirken `kapsama.json`'ı da yayınla.

## 0.9.0 — 2026-12-01

- Yeni skill **hub-audit**: mevcut bir hub'ı standartlara göre tarar ve öncelikli bulgu raporu üretir (salt okunur;
  düzeltmeler project-test ile). Statik kısmı `_shared/tools/hub-denetim.mjs` (bağımlılık yok): zorunlu etiketler,
  KB ile uyuşmayan `@domain`, kopya / kullanılmayan step (Outline Examples açılarak), feature ve kodda `.env` değerleri,
  ortam sıfırlaması (ölü kod ayrı), step'te URL / `page.goto` / servis örnekleme, karantina süresi, eksik scaffold
  parçaları, hub sürümü.

**Hub'a etkisi**
- Yok (yeni araç). Yükseltmeden önce `hub-audit` çalıştırmak, eksik "Hub'a etkisi" maddelerini listeler.

## 0.8.0 — 2026-12-01

- Test panosu: koşu karşılaştırması (varsayılan bir önceki koşu; yeni kırılan / düzelen sayıları, filtre ve kart
  rozetleri), kararsızlık işareti (retry'da geçen ya da son 10 koşuda hem geçip hem kırılan), senaryo başına son 10
  koşunun geçmişi (geçme oranı, ortalama süre), dosyaya / domain'e göre gruplama ve grup başına geçme oranı.
- Koşu belgesinde yeni alan `fl` (retry'da geçti); `results-to-run.mjs` ve panodaki eşleştirme birlikte güncellendi.
- Düzeltme: pano `hidden` özniteliğini kendi CSS'iyle de uyguluyor (gizli büyütme katmanı tıklamaları engelleyebiliyordu).

**Hub'a etkisi**
- Mevcut panoyu yeni şablonla yeniden yayınla (`render-board.mjs`, aynı URL); eski koşular okunmaya devam eder,
  `fl` yalnızca bundan sonra işlenen koşularda bulunur.

## 0.7.0 — 2026-12-01

- Bilgi tabanı güncelliği: onboarding `knowledge/.meta.json` yazar (kaynak commit, dal, tarih, kapsam); test
  skill'leri plan öncesi bilgi tabanının kaç commit geride olduğunu ve kapsamdaki domain'lere dokunan değişiklikleri
  raporlar (`_shared/bilgi-tabani-guncelligi.md`).
- Kalan test verisi temizleyici: `templates/sweep.ts`, test-standards §7 kural 9.
- `projects.yaml` için JSON Schema (`_shared/schemas/projects.schema.json`) ve doğrulama aracı
  (`_shared/tools/projects-dogrula.py`); skill'ler her okumada doğrular.
- Bu değişiklik günlüğü, `VERSION` ve `ai_qa_skills_version` alanı.
- feature-test MR/PR modu: `!123` (GitLab) / `#123` (GitHub) ya da URL ile başlar; kod `pull/<n>/head` /
  `merge-requests/<n>/head` ref'inden alınır, CLI ya da token gerekmez.
- Test panosu araçlarının birim testleri (`_shared/test-board/test/`, `node --test`); `board.html` ile
  `results-to-run.mjs`'in aynı sonucu verdiği de test ediliyor. `results-to-run.mjs` artık import edilebilir.
- Düzeltme: pano senaryo kimlikleri Windows'ta ters eğik çizgili (`features\x.feature:12`) üretiliyordu; artık her
  platformda `features/x.feature:12`.

**Hub'a etkisi**
- `projects.yaml`'ın ilk satırına şema başlığını ekle, `ai_qa_skills_version: 0.7.0` yaz, doğrulamadan geçir.
- `lib/support/sweep.ts` + `npm run sweep` kur; kayıt türlerini `HUB.temizleyiciler`'e yaz.
- Senaryoların yarattığı kayıtların en az bir insan-okunur alanı `test-` önekli değilse önekli yap.
- Hedef projede `knowledge/.meta.json` yoksa plana "onboarding refresh önerilir" notu düş.
- Panosu Windows'ta üretilmiş hub'larda katalog yeniden üretilince senaryo kimlikleri değişir: eski koşular ve elle
  işaretler yeni senaryolarla eşleşmez (pano onları "koşmadı" gösterir). Kimlik yükseltmesi için katalog yenilendikten
  sonra son koşuyu bir kez yeniden işle (`results-to-run.mjs`); elle işaretler yeniden yapılır.

## 0.6.0 — 2026-11-30 / 2026-12-01

- Dala özel ticket'lar: `BRANCH_ONLY_TICKETS` + `INCLUDE_TICKETS`; feature-test birleşmemiş dalın ticket'ını
  listeye ekler, project-test birleşmiş olanı çıkarmayı önerir.
- Onboarding: domain id'leri kararlı (mevcut KB > verilen hub etiketleri > belirleyici kural); git işlemi yapılmaz.
- test-standards §3: bağımsız sonuçlar birbirini gizlemez (`expect.soft` ya da ayrı senaryo); kimlik bilgisi feature
  dosyalarına ve `Examples` tablolarına yazılmaz.

**Hub'a etkisi**
- `playwright.config.ts`'e `BRANCH_ONLY_TICKETS` / `grepInvertFor()` kalıbını ekle; `.env.example`'a `INCLUDE_TICKETS=`.
- `.feature` dosyalarında şifre/token/gerçek hesap varsa rol anahtarına çevir.
- Hub'daki `@domain:` etiketleri bilgi tabanının id'leriyle uyuşmuyorsa tek bir GÜNCELLE maddesiyle düzelt.

## 0.5.1 — 2026-11-30

- graphify skill'i 0.9.123'e güncellendi (platformdan bağımsız bash sürümü).

## 0.5.0 — 2026-11-30

- Onboarding kesinlik kuralları: kenar davranışı koddan birebir, etiketler panel başına, HTML form kısıtları,
  doküman ↔ kod çelişkileri ve `index.md` "Açık çelişkiler" listesi. test-standards §1 kural 5 ve 6.
- test-standards §7 kural 8: ortamın tamamını sıfırlayan işlem yasak; `test_env_exclusive` istisnası.
- feature-test Adım 7.5: test ortamının dalı çalıştırdığını doğrulama (`build_probe`, kimliksiz ve kimlikli yoklama);
  `ASYNC_TRIGGER` ile dala özel işçi komutu.
- ESLint şablonu (`templates/eslint.config.mjs`): step katmanında URL, doğrudan HTTP, servis örnekleme, `page.goto` yasak.
- Skill değerlendirme protokolü (`evals/`).

**Hub'a etkisi**
- Koşu başında hedefin seed/reset komutu çalışıyorsa kaldır; senaryolar kendi verisini kurup silsin.
- `eslint.config.mjs`'i şablonla güncelle, `npm run lint` hatalarını düzelt.
- Async tetikleme helper'ı `ASYNC_TRIGGER` env değişkenini dikkate alsın.

## 0.4.0 — 2026-11-30

- feature-test hedef repoda checkout yapmaz (`origin/...` diff, `git show`, geçici worktree).
- feature-test Jira'sız dal modu.
- Preflight şablonu sürücüden bağımsız (mongodb / pg / mysql2 / mssql / sqlite).

**Hub'a etkisi**
- `lib/support/preflight.ts` doğrudan `mongodb` import ediyorsa şablonun `HUB.db` kalıbına geçir.

## 0.3.1 — 2026-11-30

- Windows kurulumu: `install.sh` directory junction kullanır. Prosedürlerdeki bozuk bölüm atıfları düzeltildi.

## 0.3.0 — 2026-11-27

- Test panosunda UI ⇄ API geçişi, API test kalıpları (BaseClient, Service, Builder, şema, Flow), curl yakalama,
  ortam ön kontrolü (preflight) ve GitLab CI şablonu.

## 0.2.0 — 2026-11-26

- Proje profiline göre test yaklaşımı (R/V/K/L), UI-ağırlıklı projeler (`knowledge/ui/`), test panosu.

## 0.1.0 — 2026-10-30

- İlk sürüm: project-onboarding, graphify, feature-test, project-test ve ortak prosedürler.
