---
name: feature-test
description: Given a Jira ticket ID (or, without Jira, a branch name or a GitLab MR / GitHub PR number) and a project name, finds the ticket's branch, diffs it against the default branch, uses the target project's knowledge base (its /knowledge directory from the general project-onboarding skill, or a legacy CLAUDE.md/knowledge-graph.yaml) to determine which domains/endpoints are affected, proposes a Gherkin (Given/When/Then) test plan for human approval, lets the user add their own test cases and re-approves the merged plan, then writes/updates .feature files + playwright-bdd step definitions and runs them. Bootstraps a Playwright+playwright-bdd scaffold on the first run against a greenfield (test-less) project. Test code always lives in this hub, never in the target project's own repo. Use when a user gives a Jira ticket code, a feature branch name or an MR/PR number and wants test impact analysis and/or generated BDD tests for the corresponding change. For whole-project or domain-scoped (non-ticket) test generation, see the sibling `project-test` skill instead.
---

# Feature → Diff → Test

**Kapsam notu:** Bu skill **hub-agnostic**'tir — path hardcoded değildir. "Hub", bu skill'in çalıştırıldığı **mevcut çalışma dizinidir (cwd)**: `<hub>` = `pwd`. Farklı hub'larda (örn. bir takım için `merchant-hub/`, başka bir takım için `catalog-hub/`) bağımsız registry ve test suite'leriyle kullanılabilir. Hedef projelerin repoları sadece okunur (bkz. KRİTİK KURAL).

Bu skill proje adına özel hiçbir mantık içermez — herhangi bir onboard edilmiş projeye karşı çalıştırılabilir. Hedef projenin bir knowledge base'i olmalı — ya genel `project-onboarding` skill'inin ürettiği `knowledge/` dizini (güncel format), ya da eski `CLAUDE.md` + `.claude/skills/test-context/knowledge-graph.yaml` çifti (bazı projelerde hâlâ bu formatta, geriye dönük destekleniyor). Hiçbiri yoksa önce `project-onboarding` çalıştırılmalı.

**KRİTİK KURAL — dosyaların nerede yaşadığı:**
- Hedef projenin reposu (`local_path`) **her zaman ve istisnasız sadece okunur**: git fetch/diff/show yapılır (checkout yok, bkz. Adım 4), knowledge base (`knowledge/**` veya eski `knowledge-graph.yaml`/`CLAUDE.md`) okunur. **Hiçbir dosya — test kodu dahil, knowledge base güncellemesi dahil — hedef projenin reposuna asla yazılmaz.**
- Tüm test kodu (scaffold + spec dosyaları) çalıştırıldığın hub'ın (`pwd`) kendi içinde, `<hub>/<test_dir>/` altında yaşar (`test_dir`, `projects.yaml`'da **hub'a göre relatif** bir path, örn. `projects/merchant-api`).

## Girdi

- **Ya** Jira ticket ID (örn. `PROJ-123`) — **Jira modu**
- **Ya da** dal adı (örn. `feature/QA-101-siparis-iptal`) — **dal modu** (Jira yok/erişilemiyor/ekip Jira kullanmıyor).
  Kullanıcı yalnızca dal adı verdiyse ya da "Jira'sız" dediyse dal modu seçilir; ticket ID verildiyse Jira modu.
- **Ya da** merge/pull request: `!123` (GitLab MR), `#123` ya da `PR 123` (GitHub PR) ya da MR/PR URL'si — **MR/PR modu**.
  Numara ve platform URL'den ya da işaretten çıkarılır; belirsizse (`123` tek başına) kullanıcıya sorulur.
- Proje adı (`<hub>/projects.yaml`'dan `local_path`/`default_branch`/`test_runner`/`test_dir`/`test_env_url` çözülür)
- Registry: `<hub>/projects.yaml` (`<hub>` = `pwd`)

**İşçi modu:** `orchestrator` bir görev dosyası verdiyse girdi o dosyanın `input` alanıdır ve
`../_shared/orchestration/contract.md` → "İşçi modu kuralları" ile `../_shared/test-plan-approval.md` → "İşçi modu"
geçerlidir. Bu skill'e özgü eşlemeler: belirsiz MR/PR numarası ya da birden çok eşleşen dal → `unclear-scope`
(`questions`'da adaylar); dal ya da ref yok → `waiting`; `.env` / registry / bilgi tabanı eksik → `missing-precondition`,
`failed`; bilgi tabanı kapsamı etkileyen commit'lerin gerisinde → `kb-stale` (plan yine yazılır); Adım 7.5'te ortam
doğrulanamadı → `env-mismatch` (`plan` modunda plan yine yazılır; `apply` modunda koşu yapılmaz, sonuç `waiting`);
iş kaynakları çelişiyor → `unclear-scope`. `plan` modunun sonucu `outputs.branch_commit`'e planın dayandığı
`origin/<branch>` commit'ini (tam hash) yazar; orkestratör onaylı planın eskiyip eskimediğini bununla anlar (R18).

## Ön koşullar

- **Registry doğrulaması:** `<hub>/projects.yaml` varsa önce şemaya göre doğrula (`../_shared/scaffold-bootstrap.md` → `projects.yaml` şeması, `../_shared/tools/validate-projects.py`); geçersizse dur ve hataları göster.
- **Registry kontrolü:** `<hub>/projects.yaml` yoksa, bu dizin henüz hub olarak kurulmamış demektir. Kullanıcıya sor: "Bu dizini test hub'ı olarak mı kullanmak istiyorsun?" — evet ise boş bir `projects.yaml` iskeleti oluştur (şema ve opsiyonel UI alanları: `../_shared/scaffold-bootstrap.md` → `projects.yaml` şeması) ve ilk proje girdisini kullanıcıdan isteyerek doldur (en azından `local_path` gerekli — diğerleri sonradan `../_shared/scaffold-bootstrap.md` sırasında tamamlanabilir). `.gitignore`'da `.env` yoksa ekle. Proje adı verilip `projects.yaml`'da karşılığı bulunamazsa (registry zaten varsa) aynı şekilde yeni bir girdi eklemeyi teklif et — otomatik tahmin etme, `local_path` mutlaka kullanıcıdan alınır.
- **(Yalnızca Jira modu)** Jira erişim bilgileri `<hub>/.env` dosyasında tutulur (kullanıcı kendi editörüyle doldurur, token asla chat'e yazılmaz/yapıştırılmaz/echo edilmez). Adım 1'den önce yükle:
  ```bash
  set -a; source .env; set +a
  ```
  Yükledikten sonra `JIRA_BASE_URL` ve `JIRA_API_TOKEN` boşsa (henüz doldurulmamış) dur, kullanıcıya `.env` dosyasını kendisinin doldurması gerektiğini söyle — değerleri hiçbir zaman senin adına isteme/görüntüleme. `.env` hiç yoksa `.env.example`'dan bir taslak oluştur (`JIRA_BASE_URL=`, `JIRA_EMAIL=`, `JIRA_API_TOKEN=`) ve kullanıcıdan doldurmasını iste.
- Hedef projenin knowledge base formatını tespit et:
  - **Yeni format**: `<local_path>/knowledge/index.md` var mı?
  - **Eski format**: `<local_path>/.claude/skills/test-context/knowledge-graph.yaml` var mı?
  - İkisi de yoksa dur: "Bu proje henüz onboard edilmemiş — önce genel `project-onboarding` skill'ini bu projenin reposuna karşı çalıştır."
  - İkisi de varsa yeni formatı (`knowledge/`) tercih et, eskiyi yok say.

## Adımlar

### 1. Değişikliğin bağlamını çek

**Dal modu:** Jira'ya hiç gidilmez, `.env` Jira alanları aranmaz. Bağlam daldan çıkarılır (hedef repoda, read-only):
`git log --format='%s%n%b' origin/<default_branch>..origin/<branch>` — commit mesajları ticket açıklamasının
yerine geçer. Etiket kimliği: dal adında `[A-Z][A-Z0-9]+-\d+` deseni varsa o (ör. `QA-101`), yoksa kullanıcıya
sorulur. Senaryolar yine `@ticket:<kimlik>` alır (pano filtrelemesi aynı kalır); planın başına
"Kaynak: dal modu — ticket açıklaması yok, kabul kriterleri commit mesajlarından ve diff'ten çıkarıldı" notu yazılır.
Adım 3 atlanır (dal zaten verildi); `origin/<branch>` yoksa dur ve kullanıcıya dalın push edilip edilmediğini sor.

**MR/PR modu:** Jira'ya gidilmez. MR/PR'ın kodu numarasından, platformun özel ref'i ile alınır — CLI ya da token
gerekmez, fork'tan açılmış PR'larda da çalışır (hedef repoda, yalnızca uzak-izleme ref'i yazılır; çalışma kopyası ve
dallar değişmez):

```bash
git fetch origin pull/<n>/head:refs/remotes/origin/pr/<n>                 # GitHub
git fetch origin merge-requests/<n>/head:refs/remotes/origin/mr/<n>       # GitLab
```

Bundan sonra `origin/pr/<n>` (ya da `origin/mr/<n>`) dal modundaki `origin/<branch>` yerine kullanılır. Hedef dal:
`gh pr view <n> --json baseRefName,headRefName,title,body` / `glab mr view <n> -F json` (target_branch,
source_branch, title, description) kurulu ve oturumu açıksa oradan; değilse `default_branch`. CLI varsa başlık ve
açıklama ticket açıklamasının yerine geçer; yoksa bağlam dal modundaki gibi commit mesajlarından çıkarılır. Etiket
kimliği: başlıkta ya da kaynak dal adında ticket deseni varsa o, yoksa `PR-<n>` / `MR-<n>`. Plan başına
"Kaynak: <platform> <MR|PR> #<n> — <başlık | commit mesajları>" yazılır. Adım 3 atlanır. Ref alınamazsa
(numara yok, erişim yok) dur ve kullanıcıya sor; tahminle başka bir dal seçme.

**Jira modu:**

Jira Cloud REST API v3: `GET {JIRA_BASE_URL}/rest/api/3/issue/{TICKET_ID}` — Basic Auth, `base64(JIRA_EMAIL:JIRA_API_TOKEN)`. (Jira Server/Data Center kullanılıyorsa bunun yerine `Authorization: Bearer {JIRA_API_TOKEN}` ile aynı path denenir; hangi varyant olduğu belli değilse önce Cloud formatını dene, 401/404 alırsan Bearer formatını dene.)

Ticket'tan başlık, açıklama, ve varsa "Development" panelindeki linked branch/MR bilgisini çıkar. Linked branch bilgisi yoksa Adım 3'teki arama yöntemine geç.

### 2. Proje path'lerini çöz

`projects.yaml`'dan oku:
- `local_path` — hedef projenin reposu (**sadece okunacak**)
- `test_dir` — hub'a göre relatif test klasörü (test kodunun **yazılacağı** yer: `<hub>/<test_dir>`)
- `default_branch`, `test_runner`, `test_env_url`

`local_path` yoksa net hata ver: "Proje local'de bulunamadı — önce clone et ya da `projects.yaml`'ı güncelle." Otomatik clone yapılmaz.

### 3. Branch'i bul

Sabit bir isimlendirme konvansiyonuna güvenme — ticket ID'yi remote branch isimlerinde ara (hedef projenin `local_path`'i içinde, read-only işlemler):

```bash
cd <local_path> && git fetch --all --quiet
git branch -r | grep -i "<TICKET_ID>"
```

Birden fazla eşleşme varsa kullanıcıya sor. Hiç eşleşme yoksa Jira ticket'ındaki development-panel linkine bak; o da yoksa dur ve kullanıcıdan branch adını iste.

### 4. Diff çıkar

Hâlâ `<local_path>` içinde, **checkout yapmadan** — geliştiricinin çalışma kopyası ve açık dalı değişmez
(kaydedilmemiş değişiklikler de korunur). Karşılaştırma remote ref'ler üzerinden yapılır:

```bash
git diff origin/<default_branch>...origin/<branch> --stat
git diff origin/<default_branch>...origin/<branch>
```

Değişen bir dosyanın dal üzerindeki tam haline ihtiyaç varsa `git show origin/<branch>:<dosya yolu>` ile okunur.
Çok sayıda dosyayı dal üzerinde gezmek gerekiyorsa hub'ın geçici klasörüne ayrı bir worktree açılır ve iş bitince
kaldırılır — hedef reponun kendi çalışma kopyasına dokunulmaz:

```bash
git worktree add --detach <geçici klasör> origin/<branch>
# ... okuma ...
git worktree remove <geçici klasör>
```

`git checkout`, `git switch`, `git reset`, `git stash` ve `git pull` hedef repoda **kullanılmaz**.

### 5. Test scaffold durumunu kontrol et — greenfield ise hub içinde bootstrap et

Bkz. `../_shared/scaffold-bootstrap.md`. Mobil projede (`type: mobile`) ortam kontrolü ve kurulumu bu adımdadır;
kurallar project-test Adım 3'tekiyle aynıdır (`../_shared/mobile.md` §4, kurulum yalnızca açık onayla).

### 6. Diff'i knowledge base ile ilişkilendir

**Bilgi tabanının güncelliği:** `../_shared/kb-freshness.md` → "Kontrol" (karşılaştırma noktası dalın
ayrıldığı commit). Sonuç plan başına yazılır.

**Önce proje profilini oku:** `knowledge/system/test-profile.md` → `test-standards.md` §0 (R/V/K/L). Diff'teki
dosya tiplerini projenin framework'üne göre yorumla (ör. Vue'da `src/**/*.vue`, React'te `*.tsx`, Angular'da
`*.component.ts/html`, Twig/Blade/JSP'de şablon + sayfa JS'i ekran etkisidir; API route/controller değişikliği V=API
projelerde API etkisidir). Dosya yoksa profili kodu tarayarak geçici
çıkar ve plana not düş.

**Yeni format (`knowledge/`) kullanılıyorsa:**
1. `knowledge/index.md`'den domain listesini oku.
2. Değişen dosya yollarını (`git diff --stat` çıktısı) her domain'in `knowledge/domains/<domain>/entities.md` ve `endpoints.md` dosyalarındaki dosya/modül referanslarıyla eşleştir.
   Dal `projects.yaml` → `openapi` dosyasını değiştiriyorsa spesifikasyonun dal hâli `git show origin/<branch>:<openapi>`
   ile geçici bir dosyaya alınır ve `openapi-zod.mjs` ile **dal koşusu için** üretilir; ana hâlinden üretilenle farkı
   (eklenen/kaldırılan alan, zorunluluk, tür, durum kodu) plana "şema değişikliği" olarak yazılır ve etkilenen işlemler
   senaryo adayıdır (test-standards §4.8 kural 4). Hub'daki `openapi.gen.ts` dal birleşene kadar ana hâlde kalır.
3. Eşleşen her endpoint/entity için `overview.md`'deki Dependencies/External Integrations ve `endpoints.md`'deki Calls/Produces Events bilgisini çıkar.
4. Etkilenen domainlerin knowledge dosyalarından senaryo adaylarını çıkar — hangi dosyadan ne çıkarılacağı için bkz. `../_shared/test-standards.md` §1.
5. **UI eşlemesi (`knowledge/ui/` varsa):** değişen şablon (`*.twig`, `*.blade.php`, `*.html` vb.), panel JS'i
   ve panel controller dosyalarını `knowledge/ui/<panel>/*.md` içindeki `Template:` / `Controller:` referanslarıyla
   eşleştir. Eşleşen her ekran etkilenen ekran sayılır; o ekranın Actions/Forms/Filters/Feedback/Async maddeleri
   `test-standards.md` §1 UI seviyesi tablosuna göre senaryo adayı olur. Değişen dosya bir `cross-panel-flows.md`
   akışındaki ekrana denk geliyorsa akış da adaydır (§13). Değişen bir şablon/controller hiçbir ekranla
   eşleşmiyorsa plana "UI knowledge'ında karşılığı yok — onboarding refresh gerekebilir" notu düş.
   Diff yalnızca UI dosyalarından oluşuyorsa ve `knowledge/ui/` yoksa bunu plan başında açıkça uyar: etki
   analizi domain seviyesinde kalacak, ekran seviyesinde senaryo üretilemeyecek.
6. Netleşmeyen eşleşmeler için Graphify'ı sorgula: `graphify query "<değişen dosya/sınıf adı> hangi domain'i etkiler"`.
**İş kaynağı (beklentinin kaynağı), öncelik sırasıyla:** ticket / MR-PR açıklamasındaki kabul kriterleri → commit
mesajlarındaki kabul kriterleri → dalın değiştirdiği gereksinim dokümanı (`docs/`, README) → bilgi tabanı. Kaynaklar
çelişirse kullanıcıya sorulur. **Ticket'ın kendi eklediği davranış** (yeni uç, geçiş, olay) bilgi tabanında henüz yoktur;
senaryoları bu iş kaynağından türetilir, `@kb` etiketi almaz, plana kaynağıyla yazılır (test-standards §1 kural 4 istisnası).

**Mevcut senaryolara satır ekleme:** Dal birleşmeden mevcut bir Outline'a ya da senaryoya satır eklenmez (default
branch koşularını kırar). Ticket'ın davranışı ayrı `@ticket:<ID>` senaryolarında yazılır; dal birleşince project-test
bunları ilgili dosyalara taşımayı GÜNCELLE olarak önerir. Yeni senaryo kimlikleri (ör. `U13`) hub'daki mevcut
kimliklerle çakışmamalıdır: önce `grep -rhoE "Senaryo[^:]*: [A-Z]+[0-9]+" features/` ile kullanılanlar listelenir.

7. Diff'te knowledge base'te karşılığı olmayan yeni bir domain/endpoint/entity tespit edersen ya da bir referans artık stale ise: bunu sadece test-planı taslağına not düş — **hedef projenin knowledge base'inde hiçbir güncelleme yapılmaz** (bkz. KRİTİK KURAL). Stale/eksik bilgiyi düzeltmek istersen bu, ayrı bir `project-onboarding` refresh çalıştırması olmalı, bu skill'in işi değil.

**Eski format (`knowledge-graph.yaml`) kullanılıyorsa:** değişen dosya yollarını `endpoints[].module` alanlarıyla eşleştir, `domain`/`external_dependencies` çıkar — knowledge-graph.yaml'a hiçbir yazma yapılmaz (aynı kural). Eski formatta rules/states/validation karşılığı yoktur, bu adım atlanır.

### 7. Hedef projenin kendi test suite'ini tara (varsa)

Hub'daki `.feature` dosyalarına ek olarak, `local_path` içinde **sadece okuma** amacıyla mevcut
test dizinlerini tespit et (yaygın konvansiyonlar: `tests/`, `test/`, `spec/`, `__tests__/`,
`src/**/*.test.*`, `src/**/*.spec.*`). Bulursan, değişen endpoint/entity ile ilgili test
dosyası/test adı var mı diye ara (dosya adı + `grep` ile fonksiyon/endpoint adı eşleştirmesi
yeterli, tam AST analizi gerekmez). Bulunanları Adım 8'deki plana "hedef repoda zaten test
edilmiş" notu olarak ekle — amaç, hub'da zaten kapsanmış bir davranışı tekrar üretmemek.
Hiç test dizini bulunamazsa bu adımı atla, plana not düşme.

### 7.5 Test ortamı dalın kodunu çalıştırıyor mu?

**Mobil projede** "ortam" iki parçadır:
- **Uygulama ikilisi:** dalın kodundan derlenmiş APK ya da `.app`.
- **Backend:** `test_env_url`.

İkili, hedef reponun bir kopyasında dalın commit'inden derlenir ya da kullanıcıdan istenir. İkilinin hangi commit'ten
geldiği plana yazılır. Default branch'in ikilisiyle koşulan yeni davranış senaryoları bug sayılmaz; koşu ortam
hazır olana kadar bekletilir. Backend için aşağıdaki yöntemler aynen geçerlidir.

Testler `test_env_url`'deki ortama karşı koşar. Ortamda dal yerine default branch (ya da başka bir dal) çalışıyorsa
yeni davranışa ait her senaryo "özellik yok" diye kırılır ve bu kırmızılar bug sanılır. Bu yüzden plan sunulmadan önce
ortamın hangi kodu çalıştırdığı doğrulanır; E adımında (koşudan hemen önce) aynı kontrol tekrarlanır.

Hedef commit: `git rev-parse origin/<branch>` (hedef repoda, read-only). Yöntemler, tercih sırasıyla:

1. **Sürüm ucu** — `projects.yaml`'da `build_probe` tanımlıysa (ör. `{ path: /version, field: commit }`) o uç okunur,
   dönen commit hedef commit'le (kısa hash öneki yeterli) karşılaştırılır.
2. **Davranış yoklaması** — sürüm ucu yoksa diff'ten **dışarıdan gözlenebilen tek bir yeni şey** seçilir ve tek, yan
   etkisiz bir istekle yoklanır:
   - Yeni bir route/uç nokta: **kimlik bilgisi olmadan** çağrılır ve sonuç, aynı yöntemle çağrılan uydurma bir yolla
     (ör. `<aynı önek>/__probe_<rastgele>`) karşılaştırılır. Yanıtlar farklıysa (ör. yeni uç 401/422, uydurma yol 404)
     route vardır. Aynıysa (birçok uygulama kimlik kontrolünü route eşleşmesinden önce yapar ve her bilinmeyen yola
     401 döner) aşağıdaki kimlikli yoklamaya geçilir.
   - **Kimlikli yoklama (yalnızca kayda bağlı uçlar):** Uç bir kayıt kimliği alıyorsa (`/orders/:id/cancel` gibi),
     ön kontroldeki geçerli bir token ile **var olmayan** bir kimlikle çağrılır (ör. `999999999` ya da formatına uygun
     rastgele bir UUID). Aynı istek uydurma bir yola da atılır (`/orders/999999999/__probe_<rastgele>`).
     **Durum kodu ve hata gövdesi** (kod + mesaj) birlikte karşılaştırılır. İkisi de 404 dönebilir, ama route varsa
     gövde kaydın bulunamadığını söyler ("Sipariş bulunamadı"), route yoksa uç noktanın bulunamadığını söyler
     ("Uç nokta bulunamadı"). Kayıt olmadığı için istek hiçbir veriyi değiştirmez.
     Kayıt oluşturan uçlar (`POST /orders` gibi) bu yöntemle **yoklanmaz**: geçersiz gövdenin yazmadan önce
     reddedileceği garanti değildir.
   - Gövdeler de aynıysa yoklama **sonuçsuzdur**, sıradaki yönteme geçilir. Yoklamada yetkili ve **var olan bir
     kayda** dokunan ya da durum değiştiren bir istek **asla** atılmaz.
   - Yeni bir ekran/metin/alan: ilgili sayfa ya da okuma ucu açılıp varlığına bakılır.
   - Yoklamanın neden bu dalın varlığını kanıtladığı plana bir satırla yazılır.
3. **Kullanıcıya sor** — ikisi de mümkün değilse (yalnızca iç mantık değişmiş, dışarıdan ayırt edilemiyor):
   "Test ortamında `<branch>` @ `<kısa hash>` çalışıyor mu?" diye sorulur.

**Sonuç:**
- Doğrulandıysa plan başına `Ortam: <branch>@<kısa hash> — <yöntem>` satırı yazılır.
- Doğrulanamadıysa ya da ortam başka kodu çalıştırıyorsa: plan yine hazırlanabilir ve senaryolar yazılabilir, ama
  **koşu yapılmaz.** Kullanıcıya "Ortam bu dalı çalıştırmıyor — deploy sonrası tekrar çalıştır" denir. Bu durumda
  alınan kırmızılar bug olarak sınıflandırılmaz.

**Dala özel işçi komutu:** `async_trigger` ortamın o an çalışan kodunu tetikliyorsa (ör. `kubectl exec deploy/<app>`)
ek bir şey gerekmez. Komut başka bir kopyayı çalıştırıyorsa kullanıcıdan dal için komut istenir. Tespit: komut
`local_path`'e işaret ediyorsa (`npm --prefix <local_path>`, `cd <local_path> &&`, `php <local_path>/bin/...`)
`local_path`'in o an checkout edilmiş dalını çalıştırır — çoğunlukla default branch. Koşu `ASYNC_TRIGGER="<komut>" npm test` ile yapılır. Tek bir ticket için `projects.yaml`
**değiştirilmez**; kullanılan komut plana ve README'ye yazılır (bkz. `../_shared/scaffold-bootstrap.md` → `trigger.ts`).

### 8. Onay → kullanıcı case'i → son onay → yaz → çalıştır

Bkz. `../_shared/test-plan-approval.md` (A→E adımları). Bağlam başlığı: `Diff Özeti — <TICKET_ID>`. Plan kullanıcıya gösterilmeden önce bağımsız denetçiden geçer (A.1, `plan-auditor`); kod yazıldıktan sonra E'den önce kod denetimi yapılır (D.1).
E adımında koşudan önce Adım 7.5'teki ortam kontrolü tekrarlanır. Ortam dalı çalıştırmıyorsa koşu yapılmaz.
"İki kez koşu" tüm suite içindir (`INCLUDE_TICKETS` ile); ölçüt, kırmızı kümesinin iki koşuda aynı olması ve yeni
kırmızıların her birinin §10'a göre sınıflandırılmasıdır. Koşu yalnızca ticket senaryolarıyla sınırlanacaksa
(orkestratör görevi kapsamı öyle verdiyse) `--grep` değil `ONLY_TICKETS=<TICKET_ID>` kullanılır: `--grep` teardown
projelerine (`async`) uygulanmaz (scaffold-bootstrap.md). Hub'da `ONLY_TICKETS` yoksa ilk kez kurulur. Koşu çıktıları `<test_dir>/reports/` ya da scratch
klasörüne yazılır, hiçbir zaman hub ve hedef repo dışındaki bir klasöre değil.

**Dal birleşmeden yazılan senaryolar:** Ticket'ın senaryoları default branch'te henüz olmayan davranışı test ediyorsa
ticket ID'si hub'ın `playwright.config.ts`'indeki `BRANCH_ONLY_TICKETS` listesine eklenir; böylece default branch'e
karşı yapılan koşular (project-test, CI) bu senaryoları "özellik yok" diye kırmızıya boyamaz. Bu ticket'ın koşusu
`INCLUDE_TICKETS=<TICKET_ID>` ile yapılır (bkz. `../_shared/scaffold-bootstrap.md`). Dal default branch'e birleşince
ID listeden çıkarılır; project-test bir sonraki çalıştırmada listede birleşmiş dal görürse bunu GÜNCELLE olarak önerir.
Hub'da bu kalıp yoksa (eski scaffold) ilk kez kurulur.

## Notlar

- Bu skill idempotent değildir (her ticket için yeni bir çalıştırma) ama hub'daki test dosyaları kümülatif olmalı — var olan testleri asla silme, sadece ekle/güncelle.
- Branch/diff işlemleri her zaman `<local_path>` içinde, **read-only** olarak ve checkout yapılmadan (yalnızca `fetch`, `diff`, `show`, geçici `worktree`) yapılır — ayrı bir clone oluşturulmaz (geçici worktree iş bitince kaldırılır), hedef projeye hiçbir şey (kod veya dokümantasyon) yazılmaz.
- Jira token, GitLab erişimi gibi hassas bilgiler asla dosyaya/commit'e yazılmaz, sadece env var referansı olarak kullanılır.