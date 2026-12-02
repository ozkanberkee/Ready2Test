# Ortak Prosedür: Test Panosu (artifact)

`<skills>` = bu dosyanın bulunduğu `_shared/` klasörünün bir üstü (install.sh ile `~/.claude/skills`, plugin olarak kurulduysa plugin kökü).

`feature-test` ve `project-test` tarafından kullanılır. Üretilen senaryolar bir claude.ai artifact sayfasına aktarılır.
Her senaryo bir başlık, adımları işaretlenebilir bir kontrol listesidir. Testler çalıştırılınca adımlar otomatik
işaretlenir: geçen ✓, kırılan ✗, sonrasındakiler "koşmadı".

## İki pano tipi
- **project-test panosu:** Bir hub/proje için tek pano, bütün senaryolar. Başlık: `<proje> Test Panosu`.
- **feature-test panosu:** Her ticket için ayrı pano, yalnızca `@ticket:<ID>` tag'li senaryolar. Başlık: `<TICKET_ID> Test Panosu`.
  Linki Jira ticket'ına eklenebilir.

## Araçlar (`_shared/test-board/`)
| Dosya | İş |
|---|---|
| `build-catalog.mjs` | `.features-gen/**/*.spec.js` dosyalarından senaryo kataloğu (`catalog.json`) üretir. Senaryo kimliği `<feature>:<Gherkin satırı>`; Outline'da her satır ayrı. `--ticket ID` ile ticket'a filtreler. |
| `render-board.mjs` | `board.html` şablonunu başlık, alt başlık ve çalıştırma komutuyla doldurur. `--lang` ile arayüz dili seçilir (`tr` varsayılan, `en` hazır; yeni dil için `i18n/<dil>.json` eklenir). |
| `board.html` | Pano sayfası. Kataloğu `catalog.json`'dan okur; koşuları ve elle işaretleri sayfanın `db` deposunda tutar. Senaryo kartında ekran görüntüsü gösterir; tıklayınca sayfa içinde büyütür (artifact içinde yeni sekme açılamaz). `@blocked:<sebep>` ve `@quarantine` senaryoları "koşmadı" yerine sebebiyle, ayrı sayaçla gösterir. |
| `results-to-run.mjs` | Playwright JSON raporunu panoya yazılacak tek koşu belgesine çevirir (sayfadaki eşleştirmeyle aynı mantık). `--shots-out` senaryo başına ekran görüntüsü yollarını çıkarır, `--shot-urls` yüklenen görsellerin URL'lerini koşuya işler. |

**Testler:** `node --test _shared/test-board/test/board.test.mjs` (bağımlılık yok). Katalog kimliklerinin platformdan
bağımsız olduğunu, koşu dönüşümünü ve `board.html` içindeki eşleştirmenin `results-to-run.mjs` ile aynı sonucu
verdiğini doğrular. Bu dosyalardan birini değiştirince çalıştır; `board.html`'deki metinleri değiştirince
`i18n/en.json`'u da güncelle (test eksik anahtarı yakalar).

## Akış
**D adımından sonra (senaryolar yazıldı):**
1. Hub'da `npx bddgen`.
2. `node <skills>/_shared/test-board/build-catalog.mjs <hub>/<test_dir> [--ticket ID] --out <scratch>/catalog.json`
3. `node <skills>/_shared/test-board/render-board.mjs --title "…" --subtitle "project-test · <hub>" --command "<hub'da çalıştırma komutu>" --lang <scenario_language> --issue-url "<JIRA_BASE_URL>/browse/{key}" [--bilinen <hub>/<test_dir>/bilinen-hatalar.json] --out <scratch>/board.html`
3b. İzlenebilirlik (isteğe bağlı ama önerilir): `node <skills>/_shared/tools/izlenebilirlik.mjs --kb <local_path>/knowledge --catalog <scratch>/catalog.json --kapsam-disi <hub>/<test_dir>/kb-kapsam-disi.json --out <scratch>/kapsama.json`. Panoda "Bilgi tabanı kapsaması" bölümü bu dosyadan çizilir (yoksa gizli kalır).
4. Yayınla: Artifact publish, `files: {"catalog.json": …, "kapsama.json": …}`, `capabilities: {db: {}, assets: {}}` (`assets` ekran görüntüleri için).
   - İlk yayında `icon: checklist`.
   - Sonraki güncellemelerde aynı `url` kullanılır. Böylece link ve koşu geçmişi korunur; yalnızca `catalog.json` ve sayfa değişir.
   - Pano URL'si hub'ın `projects.yaml`'ına `test_board_url` olarak yazılır. feature-test'te ticket bazında `test_boards: {<ID>: url}` kullanılır.

**E adımında (testler çalıştı):**
1. Hub'ın `playwright.config.ts` reporter listesinde `['json', { outputFile: 'reports/results.json' }]` olmalı (scaffold bunu ekler).
   Ekran görüntüsü için `use: { screenshot: process.env.PW_SCREENSHOT === 'on' ? 'on' : 'off' }` ve koşu `PW_SCREENSHOT=on` ile yapılır.
2. `node <skills>/_shared/test-board/results-to-run.mjs <catalog.json> <hub>/<test_dir>/reports/results.json --label "<ortam>" --out <scratch>/run.json --shots-out <scratch>/shots.json`
3. **Ekran görüntüleri:** `shots.json`'daki png'ler panonun asset deposuna yüklenir (Artifact publish, `url` + `asset: true` + `file_paths`, çağrı başına en çok 25).
   Dönen URL'ler `{<png yolu>: "<url>"}` olarak `<scratch>/urls.json`'a yazılır ve 2. adım `--shot-urls <scratch>/urls.json` ile tekrarlanır.
   Görseller hassas veri (e-posta, ad, hash, token) içeriyorsa yüklemeden önce maskelenir.
4. ArtifactData `set`: `collection: runs`, `doc_id: run-<epoch ms>`, `file_path: <scratch>/run.json`.
5. **Manuel senaryolar elle / ajan destekli koşulduysa:** sonuçlar aynı koşu belgesine (ya da `label`'ı "manuel koşu" olan ayrı bir koşuya)
   `@manual` senaryonun kimliğiyle yazılır: `{s, st[], note, img?, req?}`. Pano bu senaryoyu "Manuel" yerine sonucuyla, notuyla ve görseliyle
   gösterir ("bu koşuda elle koşuldu" etiketiyle). Sonuçlar yayınlanmadan önce kullanıcıya sorulur.
   **Senaryo bir HTTP isteğiyle tetiklendiyse veya doğrulandıysa** (manuel/ajan destekli koşu, API senaryosu, log sistemi
   kontrolü gibi) sonuca `req: {curl, note}` eklenir. Pano bunu açılır "İstek (curl)" bloğu ve Kopyala düğmesiyle gösterir.
   - `curl`: tekrar çalıştırılabilir tam istek (method, URL, gerekli header'lar, gövde/query parametreleri, test verisi değerleri).
   - `note`: uç nokta (route/controller), beklenen yanıt, sonucun nereye bakılarak doğrulanacağı (ör. log sistemindeki — Graylog, Kibana, Loki, CloudWatch vb. — sorgu ve alan adı),
     oturum çerezinin/token'ın nereden alınacağı. Koşuda istek farklı yoldan atıldıysa (konsol `fetch`, pod içi script) bu da yazılır.
   - Gerçek oturum çerezi, token ya da şifre **asla** yazılmaz: `<admin oturum çerezi>` gibi yer tutucu kullanılır. Yalnızca
     senaryoya özel sahte test değerleri (`QA-…`) açık yazılır.
   - **UI testlerinde eklenmez:** Senaryo tarayıcıda arayüz üzerinden koşuluyorsa (Playwright UI senaryosu) istekler arayüzün
     kendi işidir, curl yazılmaz; otomatik koşular `results-to-run.mjs` ile işlendiği için `req` zaten üretilmez. Curl yalnızca
     isteğin arayüz dışından elle/script ile atıldığı senaryolarda (API, manuel/ajan destekli koşu, log kontrolü) eklenir.
   - **Otomatik API testlerinde zorunlu:** Hub'ın API iskeleti her isteği `curl` adlı test eki olarak kaydeder
     (`lib/support/curl.ts` → `recordCurl(ctx, headers)`; fixture'daki her `APIRequestContext` bununla sarılır). Token,
     şifre ve imza değerleri eke yazılmadan önce `<SUPPLIER_A_TOKEN>` gibi yer tutuculara çevrilir. `results-to-run.mjs` ve
     panonun dosya yükleme yolu bu ekleri okuyup senaryonun altına `req` olarak koyar (senaryo başına son 8 istek).
6. Kullanıcı testleri kendisi çalıştırdıysa iki yol var: `reports/results.json` dosyasını panoya sürükleyip bırakır, ya da Claude'dan "sonuçları panoya işle" ister (adım 2-4).

## Pano oluşturulamıyorsa
Pano bir claude.ai artifact'ıdır; artifact araçları olmayan ortamlarda (CI, başka bir AI aracı, artifact yetkisi
kapalı hesap) pano adımları atlanır ve akış eksiksiz devam eder:
- Koşu sonucu terminalde özetlenir: senaryo başına geçti/kırıldı/atlandı, kırılan adım ve hata mesajı.
- Kanıt olarak Playwright HTML raporu (`playwright-report/index.html`) ve ekran görüntülerinin yolları verilir.
- Manuel senaryolar için kontrol listesi `.feature` dosyasının kendisidir; manuel koşu sonuçları ticket yorumuna yazılır.
- `results-to-run.mjs` yine çalıştırılabilir; çıktısı (`run.json`) sonuçların makine tarafından okunabilir özetidir.

## Kurallar
- **Otomatik senaryolarda son koşu geçerlidir.** Elle yapılan işaret not olarak kalır ("elle" etiketiyle görünür) ve otomatik sonucu ezmez.
- **`@manual` senaryolarını kullanıcı işaretler.** Tüm adımlar işaretlenince senaryo "Manuel ✓" sayılır. Not alanı vardır.
  Seçili koşuda o senaryo için sonuç varsa (E-5, elle/ajan destekli koşu) sonuç gösterilir.
- **UI / API geçişi:** Pano filtre satırının başında **Tümü | UI testleri | API testleri** düğmesi vardır. Ayrım senaryonun
  `@layer:api` / `@layer:ui` etiketine göre yapılır (etiketsiz senaryo UI sayılır); seçim listeyi, özet sayaçları ve ilerleme
  çubuğunu birlikte değiştirir, tarayıcıda hatırlanır. API senaryoları aynı katalog ve koşu kayıtlarıyla işlenir; ayrı pano açılmaz.
- **Bug linki:** Bir senaryo açık bir bug yüzünden kırmızıysa etiket satırına `@bug:<KEY>` eklenir (yeni satır değil, mevcut etiket
  satırı: senaryo kimliği değişmez). Pano kartın üstünde "Bug kaydı: <KEY>" gösterir ve numarayı ticket sistemine link yapar;
  koşu notlarındaki kayıt numaraları da link olur. Senaryo kırmızı bırakılır, assertion değiştirilmez; bug kapanınca etiket kaldırılır.
  Dış izleyici yoksa `--issue-url` verilmez, `--bilinen` verilir: anahtar yerel kayıttan başlığıyla gösterilir; senaryoya bağlı
  olmayan (`kapsam: "suite"`, ör. yarış durumu) hatalar kırık mesajının `belirti`si eşleşirse kartta "Bilinen uygulama hatası
  (kurulumda)" olarak görünür (`test-standards.md` §10.1).
- **Bloklu / karantina:** `@blocked:<sebep>` ve `@quarantine` senaryoları otomatik koşudan bilerek hariçtir; panoda sebebiyle ve ayrı sayaçla görünür, "koşmadı" sayılmaz.
- **Koşu geçmişi:** Son 20 koşu seçilebilir. Varsayılan gösterim en son koşudur.
- **Karşılaştırma:** Seçili koşu varsayılan olarak bir önceki koşuyla karşılaştırılır ("Karşılaştır" listesinden başka
  bir koşu ya da "Karşılaştırma yok" seçilebilir). Özet satırında **Yeni kırılan** (önceki koşuda geçti, bu koşuda kırıldı)
  ve **Düzelen** sayıları çıkar; tıklayınca liste o senaryolara süzülür, kartlarda da rozet olarak görünür.
- **Kararsız (flaky şüphesi):** Senaryo bu koşuda ancak retry ile geçtiyse (`fl`) ya da son 10 koşuda hem geçip hem
  kırıldıysa "Kararsız" işaretlenir; durum filtresinde de seçilebilir. Bu bir şüphedir, karar değildir: kök sebep
  test-standards §11'e göre araştırılır, gerekirse `@quarantine`.
- **Senaryo geçmişi:** Kartta son 10 koşu renkli noktalarla (eskiden yeniye), geçme oranı ve ortalama süre gösterilir
  (en az 2 koşu olunca).
- **Gruplama:** "Dosyaya göre" (varsayılan) ya da "Domain'e göre" (`@domain:` etiketi). Her grup başlığında otomatik
  senaryoların geçme oranı: geçen / otomatik (manuel, bloklu ve karantinadakiler hariç; koşmayan geçmemiş sayılır).
  Bu bir **geçme oranıdır, kapsama değil** — bilgi tabanı maddelerinin ne kadarının senaryoyla karşılandığı ayrı bir
  ölçüdür.
- **Depo yapısı:**
  - `runs/<runId>` = `{at, label, source, stats, results: {<senaryoId>: {s, st[], d, fl?, e?, why?, img?, note?, req?}}}` (`fl` = retry'da geçti) (`img` = asset URL'si, `note` = manuel koşu notu, `req` = `{curl, note}` istek bilgisi)
  - `checks/<senaryoId '/'→'~'>` = `{steps: {<i>: true}, note, at}`
- **Panodaki işaretler test sonucu değildir.** Bulgu/ticket kararı yine E adımındaki başarısızlık sınıflandırmasına (test-standards §10) göre verilir.
- Pano private oluşur ve paylaşım ayarını Claude değiştiremez. Yeni pano linki verilirken kullanıcıya Share menüsünden
  ekiple/organizasyonla paylaşması hatırlatılır (ticket'a eklenecek linki okuyanlar ancak böyle açabilir). Mevcut panoyu yeniden
  yayınlamak paylaşım ayarını korur.
