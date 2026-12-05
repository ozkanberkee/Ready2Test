---
name: project-test
description: Given a project name and, optionally, a description of specific domains/sections, generates or updates a Gherkin (Given/When/Then) BDD test plan for that project — the whole project if no scope is given, or only the named domains if the user specifies one. Reads the target project's knowledge base (its /knowledge directory from project-onboarding, or a legacy CLAUDE.md/knowledge-graph.yaml), compares against existing hub test coverage to find gaps, proposes scenarios for human approval, lets the user add their own test cases with a mandatory final re-approval of the merged plan, then writes/updates .feature files + playwright-bdd step definitions and runs them in this hub. Test code always lives in this hub, never in the target project's own repo. Use when a user wants test coverage generated for a whole project or a specific domain/section, not tied to a single Jira ticket's diff — for that, see the sibling `feature-test` skill instead.
---

# Project / Domain Coverage → Test

**Kapsam notu:** Bu skill **hub-agnostic**'tir — path hardcoded değildir. "Hub", bu skill'in çalıştırıldığı **mevcut çalışma dizinidir (cwd)**: `<hub>` = `pwd`. Farklı hub'larda (örn. bir takım için `merchant-hub/`, başka bir takım için `catalog-hub/`) bağımsız registry ve test suite'leriyle kullanılabilir. Hedef projelerin repoları sadece okunur (bkz. KRİTİK KURAL).

Bu skill proje adına özel hiçbir mantık içermez — herhangi bir onboard edilmiş projeye karşı çalıştırılabilir. `feature-test` ile aynı hub konvansiyonlarını (scaffold, dosya yerleşimi, onay akışı) paylaşır; tek fark girdi ve kapsam belirleme yöntemidir — bir Jira ticket'ın diff'i yerine, doğrudan proje veya kullanıcının belirttiği domain(ler) baz alınır.

**KRİTİK KURAL — dosyaların nerede yaşadığı:**
- Hedef projenin reposu (`local_path`) **her zaman ve istisnasız sadece okunur**. **Hiçbir dosya — test kodu dahil, knowledge base güncellemesi dahil — hedef projenin reposuna asla yazılmaz.**
- Tüm test kodu (scaffold + spec dosyaları) çalıştırıldığın hub'ın (`pwd`) kendi içinde, `<hub>/<test_dir>/` altında yaşar (`test_dir`, `projects.yaml`'da **hub'a göre relatif** bir path).

## Girdi

- Proje adı (`<hub>/projects.yaml`'dan `local_path`/`test_runner`/`test_dir`/`test_env_url` çözülür)
- **Opsiyonel** kapsam açıklaması: hangi domain(ler)/bölüm(ler) için test yazılacağı
  - **Boş bırakılırsa veya "tüm proje" denirse** → knowledge base'teki tüm domainler kapsama alınır.
  - **Bir açıklama girilirse** → sadece o açıklamayla eşleşen domain(ler) kapsama alınır.
- Registry: `<hub>/projects.yaml` (`<hub>` = `pwd`)

**İşçi modu:** `orchestrator` bir görev dosyası verdiyse girdi o dosyanın `input` alanıdır (`proje`, `scope`) ve
`../_shared/orchestration/contract.md` → "İşçi modu kuralları" ile `../_shared/test-plan-approval.md` → "İşçi modu"
geçerlidir. Bu skill'e özgü eşlemeler: Adım 2'de kapsam belirsiz → `AskUserQuestion` yerine `unclear-scope` ve
`questions`'da domain listesi (ve "Tüm proje"); registry ya da bilgi tabanı eksik → `missing-precondition`, `failed`;
Adım 1.6'da kapsamı etkileyen geride kalma → `kb-stale` (plan yine yazılır); stabil locator olmadığı için `@blocked`
kalan her ekran → `locator-missing`.

## Ön koşullar

- **Registry doğrulaması:** `<hub>/projects.yaml` varsa önce şemaya göre doğrula (`../_shared/scaffold-bootstrap.md` → `projects.yaml` şeması, `../_shared/tools/validate-projects.py`); geçersizse dur ve hataları göster.
- **Registry kontrolü:** `<hub>/projects.yaml` yoksa, bu dizin henüz hub olarak kurulmamış demektir. Kullanıcıya sor: "Bu dizini test hub'ı olarak mı kullanmak istiyorsun?" — evet ise boş bir `projects.yaml` iskeleti oluştur (şema ve opsiyonel UI alanları: `../_shared/scaffold-bootstrap.md` → `projects.yaml` şeması) ve ilk proje girdisini kullanıcıdan isteyerek doldur (en azından `local_path` gerekli). Proje adı verilip registry'de karşılığı bulunamazsa (registry zaten varsa) aynı şekilde yeni bir girdi eklemeyi teklif et — otomatik tahmin etme, `local_path` mutlaka kullanıcıdan alınır.
- Hedef projenin knowledge base formatını tespit et:
  - **Yeni format**: `<local_path>/knowledge/index.md` var mı?
  - **Eski format**: `<local_path>/.claude/skills/test-context/knowledge-graph.yaml` var mı?
  - İkisi de yoksa dur: "Bu proje henüz onboard edilmemiş — önce genel `project-onboarding` skill'ini bu projenin reposuna karşı çalıştır."
  - İkisi de varsa yeni formatı (`knowledge/`) tercih et, eskiyi yok say.

## Adımlar

### 1. Proje path'lerini çöz

`projects.yaml`'dan oku:
- `local_path` — hedef projenin reposu (**sadece okunacak**)
- `test_dir` — hub'a göre relatif test klasörü (test kodunun **yazılacağı** yer: `<hub>/<test_dir>`)
- `test_runner`, `test_env_url`

`local_path` yoksa net hata ver: "Proje local'de bulunamadı — önce clone et ya da `projects.yaml`'ı güncelle." Otomatik clone yapılmaz.

### 1.5 Proje profilini oku

`<local_path>/knowledge/system/test-profile.md`'yi oku ve `test-standards.md` §0'a göre profili
(R/V/K/L, §0.1) ve §0.2 tablosundan katman, locator, test verisi, dış servis izolasyonu ve asenkron yaklaşımı seç; karma projede kapsamdaki ekranların modül satırını kullan. Dosya
yoksa kodu tarayarak (manifest dosyaları, şablon/komponent klasörleri) profili geçici olarak çıkar ve plana
"test-profile.md yok — onboarding refresh önerilir" notu düş.

**Mobil proje** (`type: mobile`) için `../_shared/mobile.md` de okunur ve plan buna göre kurulur:
- Planın başında hangi platformların koşacağı yazılır: bu makinede Android; iOS yalnızca macOS'ta.
- Her UI senaryosu `@platform` etiketiyle gelir.
- iOS senaryoları yazılır ve "koşulmadı: macOS gerekli" diye ayrı sayılır.

### 1.6 Bilgi tabanının güncelliğini kontrol et

`../_shared/kb-freshness.md` → "Kontrol". Sonuç planın başına yazılır (güncel / N commit geride /
kapsamı etkileyen değişiklikler). Kapsam henüz belirlenmediyse kontrol Adım 2'den sonra domain eşlemesiyle tamamlanır.

### 2. Kapsamı belirle

1. `knowledge/index.md`'den (ya da eski formatta `knowledge-graph.yaml`'dan) domain listesini oku.
2. Kullanıcı bu turda bir kapsam açıklaması verdiyse, bunu domain listesiyle eşleştirmeye çalış (isim/anahtar kelime bazlı). `knowledge/ui/` varsa açıklamayı ekran adlarıyla da eşleştir (ör. "ürün moderasyonu", "toplu import") — eşleşen ekranın domain'i kapsama girer, kapsam o ekranlarla sınırlandırılabilir. Tek bir domain net şekilde eşleşiyorsa onunla devam et.
3. Eşleşme belirsizse (birden fazla aday, ya da hiç açıklama verilmemişse) `AskUserQuestion` ile domain listesini seçenek olarak sun — çoklu seçime izin ver, bir de **"Tüm proje"** seçeneği ekle.
4. "Tüm proje" seçildiyse ya da açıklama hiç verilmediyse: knowledge base'teki **tüm domainler** kapsama girer.
5. Kapsam netleşmeden Adım 3'e geçme.

### 3. Test scaffold durumunu kontrol et — greenfield ise hub içinde bootstrap et

Bkz. `../_shared/scaffold-bootstrap.md`.

**Mobil projede ortam kurulumu bu adımın parçasıdır** (`scaffold-bootstrap.md` → "Mobil iskelet",
`../_shared/mobile.md` §4):
1. Hub zaten kuruluysa bile her çalıştırmada `node ../_shared/tools/mobile-env.mjs --avd <mobile.android.avd>` koşulur.
2. Eksik kurulum (SDK, sistem imajı, AVD, Appium, sürücü) kullanıcıya komutları, tahmini disk ve süresiyle gösterilir.
3. Kurulum yalnızca açık onayla yapılır. Kullanıcının kendi AVD'lerine dokunulmaz.
4. Emülatör ve Appium kapalıysa README'deki komutlarla başlatılması önerilir. Başlatmak da onayla yapılır.
5. Uygulama ikilisi (APK / `.app`) yoksa kullanıcıdan istenir.

Android hazır değilse plan yine yazılır ve onaya sunulur. E adımı ortam hazır olunca koşar; plan bunu açıkça söyler.

**İşçi modunda** kurulum yapılmaz. Eksikler `missing-precondition` ile, `mobile-env.mjs` çıktısıyla birlikte döner.

### 4. Kapsamdaki her domain için coverage analizi

Her kapsamdaki domain için:
1. `knowledge/domains/<domain>/overview.md`, `entities.md`, `endpoints.md`, `workflows.md` (varsa) dosyalarını oku — domain'in sorumlu olduğu işlevlerin tam listesini çıkar.
2. Domain'in `rules.md`, `states.md`, `validation.md` dosyaları varsa (hepsi opsiyonel) bunları da oku:
   - `rules.md` — her kuralın hem "olumlu" (kural sağlanınca beklenen davranış) hem "ihlal" (kural çiğnenince red-case) senaryosunun kapsanıp kapsanmadığını kontrol et.
   - `states.md` — her state transition ve Illegal Transition için ayrı senaryo adayı işaretle.
   - `validation.md` — her alan için boundary/regex/required senaryosu adayı işaretle.
3. **`knowledge/ui/` varsa** domain'e bağlı ekranları bul (`ui/<panel>/index.md`'deki domain sütunu) ve her
   ekranın `<area>.md` bloğunu oku — Actions/Forms/Filters/Feedback/Async/Test data maddeleri §1 UI seviyesi
   tablosuna göre senaryo adayı olur. Projede `ui_primary: true` ise bu birincil kaynaktır (`test-standards.md`
   §2.1). Kapsamdaki ekranlara dokunan `ui/cross-panel-flows.md` akışlarını da aday olarak işaretle (§13).
   `projects.yaml` → `a11y` açıksa kapsamdaki her ekran için bir `@a11y` senaryosu da adaydır (§14); `visual` açıksa
   düzeni kararlı kritik ekranlar `@visual` (§15), `performance` tanımlıysa ana liste uçları ve sayfaları `@performance`
   (§16, eşik yalnızca `projects.yaml`'dan) adaydır.
   Mevcut hub senaryolarından "liste görünür" tipinde olup aynı ekranın aksiyonlarını kapsamayanları
   **GÜNCELLE/YENİ** olarak işaretle — ekran yalnızca liste kontrolüyle "kapsandı" sayılmaz.
   Mobil uygulamada `ui/<uygulama>/` ekranları aynı şekilde aday olur.
   - Locator'ı `none stable` olan ekran `@blocked:locator` olur.
   - Ekran nesnesine yazılacak kimlikler plana konur: Android ve iOS ayrıysa ikisi de; iOS'unki `// ios: unverified`.
   - Push, biyometri ve kamera `@manual` olur (`mobile.md` §11).
4. Hub'daki mevcut `.feature` dosyalarını tara (`ls <hub>/<test_dir>/features/`) — bu domain'e ait hangi senaryoların zaten yazılı olduğunu belirle.
   - İzlenebilirlik matrisini çıkar (`npx bddgen` sonrası katalog + `node ../_shared/tools/traceability.mjs --kb <local_path>/knowledge --catalog <katalog> --out-of-scope <test_dir>/kb-out-of-scope.json`). **Açık** maddeler doğrudan YENİ adaylarıdır; sahipsiz `@kb` etiketleri (KB'de artık olmayan madde) GÜNCELLE adayıdır. Hub'da hiç `@kb` etiketi yoksa (eski hub) mevcut senaryoları maddelere eşleyip etiket eklemek tek bir GÜNCELLE maddesi olarak önerilir.
   - Hub'daki `@domain:` etiketleri knowledge base'teki domain id'leriyle birebir eşleşmiyorsa (ör. KB yeniden üretilip id
     değişmişse) bunu planın başında tek bir GÜNCELLE maddesi olarak öner (etiketler, kaynak yolları, çapalar) ve
     id değişikliğini "onboarding: domain id'leri korunmalı" notuyla raporla.
   - `BRANCH_ONLY_TICKETS` listesindeki bir ticket'ın dalı default branch'e birleşmişse (hedef repoda
     `git branch -r --merged origin/<default_branch>` ya da davranış KB'de var) listeden çıkarılmasını öner.
5. Domain'in işlev listesi (1-3'teki tüm kural/state/validation adayları dahil) ile mevcut senaryoları karşılaştır: hangi işlevler için hiç senaryo yok (**YENİ**), hangi mevcut senaryo domain'deki güncel davranışı artık tam yansıtmıyor (**GÜNCELLE** — ör. knowledge base'te bir workflow değişmiş ama `.feature` eski kalmış), hangileri zaten yeterli (**DEĞİŞİKLİK GEREKMEZ**).
6. Netleşmeyen noktalar için Graphify'ı sorgula: `graphify query "<domain/endpoint adı> nasıl çalışır"`.
7. Knowledge base'te stale/eksik bir referans tespit edersen sadece plana not düş — **hedef projenin knowledge base'inde hiçbir güncelleme yapılmaz**. Bu, ayrı bir `project-onboarding` refresh çalıştırması olmalı, bu skill'in işi değil.
8. **API katmanı:** Domain'in `endpoints.md` dosyası varsa (ya da proje profilinde V = API / R = yok ise) her endpoint
   `test-standards.md` §4.1 minimumuyla API senaryosu adayı olur ve `@layer:api` etiketi alır. `ui_primary: true`
   projelerde de API karşılığı olan davranışlar (ör. ayrı bir tedarikçi/entegrasyon API'si) API'dan yazılır (§2.1).
   Plan, her domain için **UI ve API adaylarını ayrı listeler** ve API tarafı için yazılacak/güncellenecek
   `XxxService`, `XxxBuilder`, `XxxSchema` dosyalarını belirtir (§4.4–§4.14). Hub'da API iskeleti yoksa
   `scaffold-bootstrap.md` → "API iskeleti" maddesine göre ilk API senaryosuyla birlikte kurulur.

Kapsamda birden fazla domain varsa, her biri için ayrı bir YENİ/GÜNCELLE/DEĞİŞİKLİK GEREKMEZ bloğu üret, hepsini tek bir plan altında birleştirip sun (bkz. Adım 6).

### 5. Hedef projenin kendi test suite'ini tara (varsa)

Hub'daki `.feature` dosyalarına ek olarak, `local_path` içinde **sadece okuma** amacıyla mevcut
test dizinlerini tespit et (yaygın konvansiyonlar: `tests/`, `test/`, `spec/`, `__tests__/`,
`src/**/*.test.*`, `src/**/*.spec.*`). Bulursan, kapsamdaki domain'lerle ilgili test dosyası/test
adı var mı diye ara (dosya adı + `grep` ile fonksiyon/endpoint adı eşleştirmesi yeterli). Bulunanları
Adım 4'teki DEĞİŞİKLİK GEREKMEZ değerlendirmesine "hedef repoda zaten test edilmiş" notu olarak
ekle — amaç, hub'da zaten kapsanmış bir davranışı tekrar üretmemek. Hiç test dizini bulunamazsa
bu adımı atla. Bu maddeler onaydan sonra `kb-out-of-scope.json`'a `"tested-in-target: <test dosyası>"` gerekçesiyle
yazılır; izlenebilirlikte "hedefte test edildi" olarak ayrı sayılır (test-standards §1).

Hedef reponun testleri çoğunlukla **süreç içi** (in-process) çalışır: kendi test veritabanında, sahte kuyruk/mail ile.
Bunlar mantığı doğrular, kurulu ortamın (dosya izinleri, servis yapılandırması, eşzamanlılık) davranışını değil;
hub senaryoları ise ortamda koşar. "Hedefte test edilmiş" kararı mantık kuralları için verilir; ortam davranışına
dayanan maddeler (yan etkiler, eşzamanlı istek, mail/log altyapısı) yine hub'da kapsanır.

### 6. Onay → kullanıcı case'i → son onay → yaz → çalıştır

Bkz. `../_shared/test-plan-approval.md` (A→E adımları). Bağlam başlığı: `Kapsam — <proje> / <domain(ler) ya da "Tüm Proje">`. Plan kullanıcıya gösterilmeden önce bağımsız denetçiden geçer (A.1, `plan-auditor`); kod yazıldıktan sonra E'den önce kod denetimi yapılır (D.1).

E adımında kırmızılar `node <skills>/_shared/tools/classify-failures.mjs reports/results.json [--known <test_dir>/known-bugs.json]`
ile sınıflanır: `setup` kırıkları "beklenti tutmadı" kırmızılarından ayrı raporlanır. Kullanıcı bir bulguyu bug olarak
kabul ederse kayıt `known-bugs.json`'a ve README'ye girer; bitti tanımı iki ardışık koşuda "eşleşmeyen kırmızı 0"dır
(test-standards §7 kural 6, §10.1, §11).

API ve UI senaryoları aynı test panosuna işlenir; pano `@layer:api` / `@layer:ui` etiketine göre **UI testleri ⇄ API testleri**
geçiş düğmesiyle ayrı görüntülenir (bkz. `../_shared/test-board.md`). Bu yüzden her senaryoda `@layer` etiketi zorunludur (§9).

## Notlar

- Bu skill idempotent değildir (her çalıştırma yeni bir coverage analizi) ama hub'daki test dosyaları kümülatif olmalı — var olan testleri asla silme, sadece ekle/güncelle.
- "Tüm proje" kapsamı çok sayıda domain içeriyorsa plan uzun olabilir — hiçbir domain'i sessizce atlama, kapsam dışında bırakılan bir şey varsa kullanıcıya açıkça belirt.
- Hedef projenin reposuna hiçbir şey (kod veya dokümantasyon) yazılmaz; test kodu her zaman `<hub>/<test_dir>/` altındadır.