# Ortak Prosedür: UI & API Test Standartları

`feature-test` ve `project-test` skill'leri tarafından ortak kullanılır — bu dosyanın kendisi bir skill değildir, sadece referans alınan bir prosedürdür.

Bu doküman **ne test edileceğini değil, nasıl test edileceğini** tanımlar. Kapsam belirleme (hangi domain/endpoint) çağıran skill'in işidir; senaryo bir kez kapsama girdikten sonra bu dosyadaki kurallar geçerlidir.

**Tek doğruluk kaynağı hedef projenin `knowledge/` dizinidir** (`project-onboarding` skill'inin ürettiği knowledge base). Senaryolar kaynak koddan değil, knowledge base'ten türetilir. §1 hangi dosyanın hangi senaryoyu doğurduğunu tanımlar.

**Uygulanacağı yerler:**
- `test-plan-approval.md` **A adımı** — senaryo türetme §1'e, katman kararı §2'ye, senaryo minimumları §4.1/§5.1'e, Gherkin stili §3'e göre yapılır.
- `test-plan-approval.md` **D adımı** — kod yazılırken §4–§8 geçerlidir.
- `test-plan-approval.md` **E adımı** — başarısızlık sınıflandırması §10'a göre yapılır.

Bu dosyadaki bir kural gerekçeli olarak çiğnenecekse, sebebi plan taslağında (A adımı) açıkça yazılır ve kullanıcı onayına sunulur. Sessizce atlanmaz.

---

## 0. Proje profiline göre test yaklaşımı

**Plan üretmeden önce hedef projenin `knowledge/system/test-profile.md` dosyası okunur.** Test yaklaşımı framework
**adına** göre değil, projenin **nasıl çalıştığına** göre seçilir. React, Vue, Angular, Svelte, Livewire, HTMX, Blazor
ya da hiç bilinmeyen bir framework aynı dört soruyla sınıflanır. Profil dosyası yoksa skill bunu plan başında uyarır,
aşağıdaki sinyallerle profili geçici olarak çıkarır ve "onboarding refresh önerilir" notu düşer.

### 0.1 Dört soru (sınıflandırma boyutları)

| # | Soru | Olası cevaplar |
|---|---|---|
| R | **Sayfayı kim çiziyor?** | `istemci` (tarayıcıda JS çiziyor) · `sunucu` (HTML sunucudan tam gelir) · `hibrit` (sunucu çizer, parçalar ajax/websocket ile değişir) · `yok` (arayüz yok) |
| V | **Arayüz veriyi nereden alıyor?** | `API` (JSON REST/GraphQL, ayrı test edilebilir) · `sayfa` (form post / HTML parçası / framework'ün kendi kanalı) |
| K | **Test kaydı nasıl oluşturulur?** | `API` · `seed/fixture komutu` · `DB klon` · `yok` (yalnız bilinen kayıt) |
| L | **Hangi locator kancaları var?** | `test-id` (`data-testid`/`data-test`/`data-cy`/`data-qa`) · `erişilebilir` (role/label düzgün) · `legacy` (`#id`, `[name]`, `[data-*]`, framework attribute'ları) · `yok` |

### 0.2 Cevaplardan test yaklaşımına

| Durum | Birincil katman | Locator | Test verisi | Dış servis / ağ | Asenkron |
|---|---|---|---|---|---|
| **V = API** (arayüz ne olursa olsun) | **API** (kural, validasyon, yetki, state). UI yalnız kritik akış + UI'a özgü davranış | L'ye göre: test-id → `getByTestId`; erişilebilir → `getByRole`/`getByLabel`; legacy → §5.2-4 | K=API ise API; değilse seed/klon | UI: `page.route` (istek tarayıcıdan gidiyor). API: sandbox/stub | API üzerinden `expect.poll` |
| **R = istemci, V = API** ama ilk veri sunucuda gömülü (SSR/SSG, ör. Next, Nuxt, SvelteKit, Remix, Astro, Angular Universal) | yukarıdaki gibi | yukarıdaki gibi | İlk yükleme `page.route` ile mock'lanamaz → API/seed ile gerçek kayıt | Tarayıcı istekleri `page.route`; sunucu çağrıları backend stub | yukarıdaki gibi |
| **V = sayfa** (R = sunucu ya da hibrit) | **UI** (`ui_primary: true`, §2.1) | Çoğunlukla legacy (§5.2) + framework attribute'ları (aşağıda) | Seed/klon + teardown (§7.1) | Ajax/fetch istekleri `page.route`; sunucu tarafı senkron dış çağrılar tıklanmaz → `@manual` | Job/consumer tetikleme (§6.1) |
| **R = yok** | **API** | — | API / seed | sandbox/stub | kuyruk/outbox (§6) |

**Hibrit (sunucu sürümlü) arayüzlerde ek kural:** Livewire, Hotwire/Turbo, HTMX, Phoenix LiveView ve Blazor Server gibi yapılarda
DOM'u sunucu yeniden çiziyor. Bekleme, ağ isteği ya da sabit süre yerine **görünür sonuç** üzerinden yapılır
(`expect(locator).toHaveText`). Bu kanallar JSON API olmadığı için `page.route` ile mock kurulmaz.

### 0.3 Tespit sinyalleri (bilinen örnekler — liste kapalı değildir)

| Sinyal (manifest / klasör / kod) | Çıkarım |
|---|---|
| `package.json` → `react`, `vue`, `@angular/core`, `svelte`, `solid-js`, `preact`, `ember-source`, `lit` | R = istemci (SSR paketi yoksa) |
| `next`, `nuxt`, `@sveltejs/kit`, `@remix-run/*`, `astro`, `@angular/ssr`, `gatsby` | R = istemci + ilk veri sunucuda (SSR/SSG satırı) |
| `@inertiajs/*` | R = istemci, V = **sayfa** (veri controller'dan prop olarak gelir; ayrı API yok) → V = sayfa satırı |
| `livewire/livewire`, `hotwired/turbo`, `htmx.org`, `phoenix_live_view`, Blazor Server (`*.razor` + SignalR) | R = hibrit, V = sayfa |
| `templates/**/*.twig`, `resources/views/**/*.blade.php`, `*.jsp`/JSF `*.xhtml`, Thymeleaf `templates/*.html`, `*.cshtml`, `*.erb`, Django/Jinja `templates/` + `jquery`/`datatables` | R = sunucu, V = sayfa |
| `openapi.*`/`swagger.*`, `routes/api.php`, `@RestController`, `[ApiController]`, DRF `serializers.py`, GraphQL şeması; arayüz kodunda `fetch`/`axios`/`HttpClient` çağrıları bu route'lara gidiyor | V = API |
| `data-testid`/`data-test`/`data-cy`/`data-qa` kullanım sayısı | L = test-id (yoğunluğa göre) |
| Framework attribute'ları: Vue `v-model` → `[name]`/label; Angular `formcontrolname`; Livewire `wire:model`/`wire:click`; Alpine `x-model`; HTMX `hx-post`; Blazor `@bind` | L = legacy kancası olarak kullanılabilir (§5.2-4) |
| Flutter Web / canvas tabanlı arayüz | DOM locator yok → UI testi semantik ağaçla sınırlı; çoğu davranış API'dan, kalanı `@manual` |
| Factory/seeder komutları (`db:seed`, `factory_boy`, `fixtures`, test API endpoint'i) | K = seed/fixture |

**Bilinmeyen framework:** Tablo eşleşmezse sınıflandırma kodla değil **davranışla** yapılır. Test ortamında bir sayfa
açılır, sayfanın ilk HTML yanıtında içerik var mı (R), etkileşimde JSON isteği mi gidiyor yoksa HTML/form mu (V),
DOM'da hangi attribute'lar var (L) bakılır. Sonuç test-profile.md'ye "davranıştan çıkarıldı" notuyla yazılır.

**Kurallar:**
1. Profil `projects.yaml` alanlarını **önerir**, karar vermez (ör. V = sayfa ise `ui_primary: true` önerilir).
   `projects.yaml`'da açıkça yazılan değer her zaman önceliklidir.
2. **Karma projelerde** (eski sunucu-render panel + yeni SPA modülleri, ya da Inertia + ayrı public API) sınıflandırma
   **ekran/modül bazında** yapılır. test-profile.md'deki "Modüller" bölümü hangi ekranın hangi satıra girdiğini söyler.
3. Profil ve seçilen yaklaşım plan taslağının (A adımı) başında tek satırla yazılır, ör.:
   `Profil: R=sunucu V=sayfa K=DB klon L=legacy (Symfony/Twig) → UI birincil, legacy locator, DB seed, job tetikleme`.

### 0.4 Mobil uygulamalar (`type: mobile`)

Proje bir Android ya da iOS uygulamasıysa `mobile.md` bu dosyanın mobil ekidir.
- **Yığın:** Appium + WebdriverIO + playwright-bdd.
- **Ortam kurulumu:** emülatör, SDK ve Appium.
- **Platform durumu:** Android koşulur. iOS senaryoları yazılır ama yalnızca macOS'ta koşulur.
- **Ek kurallar:** locator, bekleme, `@platform` etiketi ve ön kontrol `mobile.md`'dedir.

Dört soru mobilde de sorulur:
- **V** uygulamanın konuştuğu API'yi gösterir. İş kuralları oradan test edilir.
- **L** `testID` / `accessibilityIdentifier` yoğunluğudur.
- Profil satırına platform eklenir, ör.:
  `Profil: mobil (react-native; android, ios) V=API K=API L=test-id → API birincil, mobil UI kritik akışlar, iOS koşulmaz (macOS yok)`.

---

## 1. Knowledge base → senaryo türetme haritası

**Plan üretirken izlenecek ilk adım budur.** Kapsamdaki her domain için aşağıdaki dosyalar okunur ve her satır bir senaryo adayı üretir. Dosyaların hepsi her domainde bulunmaz (`project-onboarding` sadece gerçekten var olanı üretir) — yok olan atlanır, var olan **atlanamaz**.

### Domain seviyesi (`knowledge/domains/<domain>/`)

| Dosya | Alan | Üretilen senaryo | Katman |
|---|---|---|---|
| `overview.md` | Owned Endpoints | Kapsam listesinin kendisi — her endpoint §4.1 minimumuna tabi | API |
| `overview.md` | **Not Responsible For** | Senaryo üretilmez — **kapsam sınırı**, bu alandaki davranış için test yazılmaz | — |
| `overview.md` | Dependencies / External Integrations | §8'e göre izolasyon stratejisi belirlenir | — |
| `endpoints.md` | Method / Route / Input / Output | Happy path + şema doğrulaması | API |
| `endpoints.md` | Authentication | 401 senaryosu (detay: `api/authentication.md`) | API |
| `endpoints.md` | Permission | 403 senaryosu (detay: `permissions.md`) | API |
| `endpoints.md` | Produces Events | Event yayınlama doğrulaması (§6) | API |
| `entities.md` | Business Constraints | Constraint ihlali → red-case | API |
| `entities.md` | Relationships | İlişkili kayıt silme/erişim senaryoları (cascade, orphan) | API |
| `rules.md` | Her kural | **Hem olumlu hem ihlal** senaryosu (zorunlu çift) | API |
| `states.md` | Transitions | Her geçerli geçiş için senaryo | API |
| `states.md` | **Illegal Transitions** | Her yasak geçiş için ayrı red-case (zorunlu) | API |
| `states.md` | Guards | Guard sağlanmadığında geçişin reddedildiği senaryo | API |
| `validation.md` | Field / Constraints | Boundary / regex / required — `Scenario Outline` ile | API |
| `permissions.md` | Permission / Required By | Yetkisiz rol ile erişim reddi (403) | API |
| `permissions.md` | Rol bazlı farklar | Ekran/aksiyon görünürlüğü | UI |
| `events.md` | Event / Publisher | Yayınlanan event ve payload doğrulaması (§6) | API |
| `events.md` | Consumers | Event tüketiminin yan etkisi (§6) | API |
| `workflows.md` | Trigger / Flow | Uçtan uca kritik yolculuk | UI |
| `workflows.md` | **Failure Conditions** | Her failure condition için ayrı red-case (zorunlu) | API |
| `workflows.md` | Database Changes | Aksiyon sonrası kalıcı durum doğrulaması | API |

### Sistem / API seviyesi

| Dosya | Kullanımı |
|---|---|
| `api/authentication.md` | Auth setup'ın (`storageState`) kaynağı; 401 senaryolarının beklenen davranışı |
| `api/errors.md` | **Hata gövdesi sözleşmesi** — §4.2'deki hata doğrulamasının referansı. Her red-case bu yapıya göre doğrulanır |
| `api/versioning.md` | Versiyonlu endpoint'lerde base path ve uyumluluk senaryoları |
| `integrations/external-services.md` | Hangi endpoint'in 3rd party'ye dokunduğu — §8 izolasyon kararının kaynağı |
| `integrations/authentication.md` | SSO/dış auth varsa setup stratejisi |
| `infrastructure/messaging.md` | Async test edilebilirliği (§6) — kuyruk/broker var mı, nasıl doğrulanır |
| `system/glossary.md` | **Gherkin step metinlerinin terminolojisi** (§3) — senaryolarda buradaki iş terimleri kullanılır |
| `system/conventions.md` | İsimlendirme konvansiyonları; feature/step dosya adlandırmasında uyulur |
| `system/architecture.md` | Bağlam; doğrudan senaryo üretmez |
| `decisions/adr-*.md` | Bir davranışın neden öyle olduğunu anlamak için; doğrudan senaryo üretmez |

### UI seviyesi (`knowledge/ui/` — varsa)

| Dosya | Alan | Üretilen senaryo | Katman |
|---|---|---|---|
| `ui/<panel>/index.md` | Ekran listesi | UI kapsam listesinin kendisi — her ekran §5.1 minimumuna tabi | UI |
| `ui/<panel>/<area>.md` | Actions | Her aksiyon için happy path (aksiyon → Feedback → kalıcı durum) | UI |
| `ui/<panel>/<area>.md` | Forms (zorunlu alan / limit) | Client-side + server-side validasyon red-case'leri (`Scenario Outline`) | UI* |
| `ui/<panel>/<area>.md` | Filters | Her filtre için en az bir daraltma senaryosu (sonuç gerçekten filtreye uyuyor mu) | UI |
| `ui/<panel>/<area>.md` | Feedback (hata mesajları) | Kullanıcıya gösterilen her hata için tetikleyen red-case | UI |
| `ui/<panel>/<area>.md` | Async | Aksiyon → job/consumer tetikleme → sonuç doğrulaması (§6) | UI |
| `ui/<panel>/<area>.md` | Test data | §7 veri kurulum stratejisinin kaynağı | — |
| `ui/<panel>/<area>.md` | locator: `none stable` | Senaryo `@blocked` (§5.2) | — |
| `ui/cross-panel-flows.md` | Her akış | Paneller arası uçtan uca senaryo (§13) | UI |

\* `ui_primary: true` projelerde (bkz. §2.1) UI; aksi halde aynı kural API'da test edilebiliyorsa API.

**Kurallar:**

1. **Bir dosya varsa, içindeki her madde ya bir senaryoya bağlanır ya da plana "kapsanmadı + gerekçe" olarak yazılır.** Sessizce atlanmaz. Bağlantı senaryonun `@kb:<kimlik>` etiketidir (§9); kullanıcının onayladığı "kapsanmadı + gerekçe" maddeleri `<test_dir>/kb-out-of-scope.json`'a (`{"<kimlik>": "<gerekçe>"}`) yazılır. Böylece `tools/traceability.mjs` her maddenin durumunu (kapsandı / kapsam dışı / açık) ölçebilir.
   Madde hedef repodaki kendi testleriyle zaten kapsanıyorsa (project-test Adım 5, "değişiklik gerekmez") gerekçe
   `tested-in-target: <test dosyası>` önekiyle yazılır; araç bu maddeleri "hedefte test edildi" olarak ayrı sayar.
2. `rules.md`, `states.md` (Illegal Transitions) ve `workflows.md` (Failure Conditions) **negatif senaryo zorunluluğu** doğurur. Bu üçünden biri varken planda hiç red-case yoksa plan eksiktir.
3. **Knowledge base stale görünüyorsa** (referans edilen endpoint kodda yok, dosya güncel değil) senaryo uydurulmaz — plan taslağına not düşülür. Knowledge base'e yazma yapılmaz; düzeltme ayrı bir `project-onboarding` refresh işidir.
4. Knowledge base'te karşılığı olmayan bir davranış için senaryo üretilmez. Test, knowledge base'in kapsamını genişletmez.
   **İstisna — ticket'ın kendi değişikliği:** feature-test'te dalın eklediği davranış (yeni uç, yeni geçiş, yeni olay)
   bilgi tabanında henüz yoktur; senaryolar ticket'ın iş kaynağından türetilir (feature-test Adım 6 "İş kaynağı"), `@kb`
   etiketi almaz, plana kaynağıyla ve "onboarding refresh: <dosyalar>" notuyla yazılır.
5. **Çelişki işaretli maddeler** (`Çelişki: <kaynak> … diyor, kod … yapıyor` — project-onboarding "Kesinlik" kural 4):
   beklenti **iş kaynağından** (gereksinim dokümanı, kabul kriteri, ticket) türetilir, kodun davranışından değil.
   Plan taslağında "Kod-doküman çelişkisi — bu senaryonun kırmızı çıkması beklenir" notuyla ayrıca listelenir;
   hangisinin doğru olduğu A adımında kullanıcıya sorulur. Kırmızı çıkarsa §10 B sınıfıdır (assertion gevşetilmez).
   **İş kaynağı yoksa** (açık kaynak proje, gereksinim dokümanı yok) beklenti tahmin edilmez: bilgi tabanının
   çelişkiyi tanımladığı yön (dokümanın, arayüzün ya da adlandırmanın vaat ettiği davranış) önerilir ve kararı kimin
   verdiği senaryo yorumuna yazılır (`# beklenti: <kaynak yok> — ürün kararı: <karar veren>, <tarih>`). Kanıtlanan
   çelişkiler canlı ortamda doğrulandıysa onboarding refresh'e "canlıda doğrulandı" notuyla, doğrulanamadıysa
   "canlıda üretilemedi — yeniden incele" notuyla geri bildirilir.
   **İşaretsiz çelişki:** Plan hazırlanırken bilgi tabanının işaretlemediği bir kod–iş kaynağı farkı görülürse
   (ör. consumer'ın "X değilse no-op" davranışı, iş kuralında istisna yok) aynı kural uygulanır; plana ayrıca
   "işaretsiz çelişki — onboarding refresh: <dosya> ↔ <iş kaynağı>" notu düşülür.
6. **Kenar değer beklentisi yalnızca knowledge base'te açıkça yazılan sonuçtan türetilir.** Bilgi tabanı yalnızca
   bir özet veriyorsa (ör. "clamp 1..50", "pozitif sayı") ve sorgulanan girdinin (`0`, boş, ondalık, sınırın
   kendisi) sonucunu açıkça söylemiyorsa beklenti tahmin edilmez: senaryo plan taslağında "beklenti KB'de
   belirsiz" diye işaretlenip kullanıcıya sorulur ya da plandan çıkarılır ve "onboarding refresh: <dosya> kenar
   davranışı" notu düşülür. UI senaryolarında form alanının HTML kısıtları (`step`, `min`, `required` …) da kenar
   davranışıdır: tarayıcının engellediği girdi için uygulama mesajı beklenmez.

---

## 2. Katman seçimi — bir davranış UI'dan mı API'dan mı test edilir?

§1 tablosundaki "Katman" sütunu varsayılanı verir. Tereddütte şu tablo bağlayıcıdır:

| Test edilecek şey | Katman |
|---|---|
| İş kuralı ve ihlali (`rules.md`) | **API** |
| Alan validasyonu, boundary, regex, required (`validation.md`) | **API** |
| Yetkilendirme: auth yok / rol yetkisiz / başkasının kaynağı (`permissions.md`) | **API** |
| State machine geçişleri ve illegal transition (`states.md`) | **API** |
| Hata gövdesi / hata kodu sözleşmesi (`api/errors.md`) | **API** |
| Event yayınlama ve tüketme (`events.md`) | **API** |
| Pagination, sıralama, filtreleme, idempotency | **API** |
| Kritik uçtan uca kullanıcı yolculuğu (`workflows.md`) | **UI** |
| Çok adımlı, adımlar arası state taşıyan akış (wizard, sepet→ödeme) | **UI** |
| UI'a özgü davranış: koşullu görünürlük, form state, client-side validasyon mesajı | **UI** |
| Rol bazlı ekran/aksiyon görünürlüğü | **UI** |

**Bağlayıcı kurallar:**

1. **Aynı kural iki katmanda test edilmez.** Bir iş kuralı API'dan doğrulanmışsa aynı kural için UI senaryosu üretilmez. UI testi zaten aynı API'yi geçiyor; tekrar doğrulama yalnızca süre ve bakım maliyeti üretir.
2. **UI senaryo tavanı yoktur** (kullanıcı talebiyle kaldırıldı) — yine de her senaryo §1'deki knowledge base kaynağına dayanmalı, sadece hacim artırmak için uydurma senaryo üretilmez.
3. **API senaryo tavanı yoktur** — ucuz ve deterministiktir, kapsamlı olması beklenir.
4. **UI senaryosunun ön koşulları API'dan kurulur.** Ödeme akışı test edilirken kullanıcı, ürün ve sepet UI'dan tıklanarak değil API'dan yaratılır.
5. Bir davranış hem API hem UI'a uyuyorsa **API tercih edilir**.
6. **Stabil locator yoksa UI senaryosu üretilmez** (§5.2) — senaryo `@blocked` olarak plana konur.
7. `overview.md`'deki **Not Responsible For** alanındaki davranışlar için hiçbir katmanda senaryo üretilmez.

### 2.1 UI-ağırlıklı projeler (`ui_primary: true`)

Bazı projelerde iş mantığı ayrı, test edilebilir bir API'dan değil panel controller'larından sunulur
(sunucu-render şablonlar, form post + ajax, DataTables). Bu projelerde yukarıdaki "API tercih edilir" kuralı
davranışı **hiç test edilmemiş** bırakır. `projects.yaml`'da projeye `ui_primary: true` yazılmışsa:

1. Kural 1, 5 ve §5.1'deki "validasyon/iş kuralı/state/yetki UI'dan yazılmaz" yasağı **o davranışın bir
   panel endpoint'i dışında API karşılığı yoksa** kalkar — davranış UI'dan test edilir. API karşılığı varsa
   (ör. `knowledge/domains/api/` altında) API tercihi geçerlidir; aynı kural iki katmanda yine test edilmez.
2. Senaryo kaynağı olarak `knowledge/ui/` (§1 UI seviyesi tablosu) birincil kaynaktır; `workflows.md` ve
   `permissions.md` ek kaynaktır.
3. "Liste sayfası açılır / en az bir kayıt görünür" tipi senaryo **ekran başına en fazla bir tane** olabilir
   ve yalnızca `@smoke` amaçlıdır; ekranın Actions/Forms/Filters maddeleri varsa bunlar ayrıca kapsanmadan
   ekran "kapsandı" sayılmaz.
4. UI senaryolarının ön koşulları §7.1'deki sıra ile kurulur (API → DB seed → bilinen kayıt).

### 2.2 Otomasyon değeri kararı: otomatik mi, `@manual` mı?

"Otomatikleştirilebilir" olması tek başına yeterli değildir. Plan aşamasında (A adımı) **her senaryo için** otomasyonun
gerçek bir değer katıp katmadığına karar verilir ve kararın gerekçesi planda bir satırla yazılır. Bu karar D adımına
(kod yazma) bırakılmaz.

**Otomatikleştirilmez, `@manual` yazılır:**

1. **Değişiklik yalnızca sunucu tarafındaysa** (token/retry mantığı, dış servis çağrısı, cache, job/consumer içi hesap)
   ve UI testi bu davranışı ancak yanıtı `page.route` ile taklit ederek (mock) "test edebiliyorsa". Mock'lu bir UI testi
   sunucunun gerçekten öyle davrandığını doğrulamaz.
2. Senaryo, **diff'te değişmemiş genel bir mekanizmayı** tekrar kontrol ediyorsa (ör. ortak hata uyarısı
   `app.errorFunction`, ortak toast). Bunu yapan test ticket'ın değişikliğini doğrulamaz, yalnızca bakım yükü getirir.
3. Doğrulama **canlı veya gerçek tedarikçi verisi** gerektiriyorsa (gerçek feed, gerçek kargo/ödeme gönderisi) ve bunun
   kontrollü bir test kopyası yoksa (§8).
4. Senaryo bir kez yapılacak bir **kabul kontrolü** ise (ör. bir tedarikçinin yeni maplemeye geçişi) ve regresyon değeri
   taşımıyorsa.

Böyle durumlarda geliştiriciye **birim testi önerisi** yazılır (ör. "TTL hesabı ve 401 → yenile → tek tekrar mantığı
PHPUnit'e uygun"). Sunucu içi mantık için en değerli otomatik test budur.

**Otomatikleştirmemek, test case çıkarmamak anlamına gelmez.** `@manual` senaryolar da tam bir Gherkin senaryosu olarak
feature dosyasına yazılır ve plana konur:

- Senaryonun üstünde **nasıl tetikleneceği** (komut, ekran adımı, gerekli erişim) yazılır.
- Then adımlarında **somut beklenen sonuç** bulunur: mesaj metni, değer, durum. Kaynak varsa (ör. ticket'taki örnek
  veri) beklenen değerler oradan hesaplanıp `Examples` tablosuna konur.
- Neden otomatik olmadığı bir satırla açıklanır.

Bir ticket'ta otomatikleştirmeye değer senaryo yoksa bu açıkça söylenir. "En az bir yeşil test olsun" diye düşük değerli
bir otomatik senaryo üretilmez.

---

## 3. Gherkin yazım standardı

Senaryo metni **iş dilidir**. Teknik detay (selector, HTTP metodu, status code, tablo/kolon adı) step metnine girmez; step definition'ın içinde kalır.

**Terminoloji `system/glossary.md`'den alınır.** Knowledge base bir terimi "Merchant" olarak normalize etmişse senaryoda "satıcı/bayi/firma" gibi eş anlamlılar karışık kullanılmaz. Bu, step'lerin yeniden kullanılabilirliğini doğrudan belirler.

```gherkin
# KÖTÜ — UI mekaniği, tekrar kullanılamaz, uygulama değişince metin de kırılır
When kullanıcı "#submit-btn" butonuna tıklar
And 2 saniye bekler
Then ".success-message" elementi görünür

# KÖTÜ — HTTP detayı senaryoya sızmış
When POST /api/orders çağrılır
Then response status 200 olur

# İYİ — iş dili, glossary terimleriyle, uygulama değişse de metin ayakta kalır
When satıcı siparişi onaylar
Then sipariş durumu "Onaylandı" olur
And OrderApproved event'i yayınlanır
```

**Kurallar:**

- **Bir senaryo = bir davranış.** Senaryo adı test edilen davranışı anlatır, adımları özetlemez.
- **Senaryolar birbirinden bağımsızdır.** Çalıştırma sırası değişse de her senaryo tek başına geçmelidir.
- **Then anlamlı bir doğrulama içerir.** "İstek başarılı olur" yetersizdir; sonucun ne olduğu doğrulanır (§4.2).
- **Bağımsız sonuçlar birbirini gizlemez.** Bir aksiyonun birden fazla bağımsız sonucu varsa (yanıt/durum kodu + kalıcı
  yan etki: stok, bakiye, olay, bildirim) ilk Then kırılınca sonrakiler koşmaz ve yan etki hiç ölçülmez. Yan etki kendi
  başına bir iş kuralıysa ya ayrı bir senaryoda doğrulanır ya da yan etkiden önceki Then step'leri `expect.soft` ile
  yazılır (senaryo yine kırmızı olur ama tüm Then'ler koşar). Hangi yolun seçildiği plan taslağında görünür.
- **Given ön koşuldur, When tek aksiyondur.** Birden fazla When varsa senaryo muhtemelen ikiye bölünmelidir (çok adımlı UI akışları istisnadır).
- **Tekrarlayan varyantlar `Scenario Outline` + `Examples` ile yazılır.** `validation.md` ve `states.md`'den gelen varyantlar kopyala-yapıştır ayrı senaryolar olarak üretilmez:

```gherkin
Scenario Outline: Yasak durum geçişi reddedilir
  Given durumu "<mevcut>" olan bir sipariş var
  When sipariş "<hedef>" durumuna geçirilmek istenir
  Then geçiş reddedilir

  Examples:
    | mevcut    | hedef   |
    | Delivered | Created |
    | Cancelled | Shipped |
```

- **`Background` yalnızca gerçekten her senaryoda ortak olan ön koşul için** kullanılır.
- **Dil tutarlılığı:** senaryo dili `projects.yaml`'daki `scenario_language` alanından okunur ve o proje için sabittir.
  Yeni hub'larda `en`'dir.
- **Kod dili İngilizce (0.27.0'dan itibaren).** Gherkin (`Feature`/`Scenario`/step metinleri), step tanımları,
  page object ve fixture adları, metot ve değişken adları, assertion/hata mesajları, kod yorumları, dosya ve klasör
  adları ile etiketler (`@visual`, `@performance`, `@kb:…`) İngilizce yazılır. Uygulamanın kendi metni (buton etiketi,
  hata mesajı, seed verisi) olduğu gibi kalır: `getByRole('button', { name: 'Siparişi Ver' })` doğrudur. Plan
  dosyaları, raporlar, onay soruları ve sohbet kullanıcının dilinde kalır. 0.27.0 öncesi yazılmış `scenario_language: tr`
  hub'lar tek dilli kalır; karışık dilli bir hub oluşturulmaz — İngilizceye geçiş tüm suite için tek seferde yapılır.
- **Kimlik bilgisi senaryoya yazılmaz.** Şifre, token, API anahtarı ve gerçek kullanıcı hesabı (e-posta/kullanıcı adı)
  `.feature` dosyasına, `Examples` tablosuna ya da step koduna yazılmaz — feature dosyaları commit edilir ve hub bir
  remote'a gittiğinde sızar. Senaryo rolü ya da hesap anahtarını yazar (`"seller1"`, `"admin"`, `"kısıtlı kullanıcı"`);
  step değeri ortamdan çözer (§4.10 `env.creds(rol)`). Negatif senaryolarda gereken yanlış değer açıkça sahte ve sabittir
  (`"yanlis-sifre"`, `"yok@example.invalid"`); geçerli bir şifrenin varyasyonu (geçerli şifre + "x" gibi) da yazılmaz.
  Sahte/seed hesaplar için de aynı kural geçerlidir: gerçek ortamda o değerler gerçek olabilir.

---

## 4. API test standardı

### 4.1 Endpoint başına zorunlu minimum

Kapsama giren her endpoint için en az şu senaryolar üretilir. Bir tanesi üretilmiyorsa plan taslağında gerekçesi yazılır:

| Senaryo | Kaynak | Not |
|---|---|---|
| Happy path | `endpoints.md` Input/Output | Şema + davranış doğrulaması |
| Kimlik doğrulama yok (401) | `endpoints.md` Authentication | Hata gövdesi `api/errors.md`'e uygun |
| Yetki yetersiz (403) | `endpoints.md` Permission + `permissions.md` | Rol bazlı erişim varsa zorunlu |
| Validasyon hatası (400/422) | `validation.md` | `Scenario Outline` ile |
| Kaynak bulunamadı (404) | — | Path parametresi alan endpoint'lerde zorunlu |

**Ek zorunluluklar (knowledge base'te ilgili dosya varsa):**

- `rules.md` → her iş kuralı için **hem olumlu hem ihlal** senaryosu
- `states.md` → her transition + **her illegal transition** + guard ihlali
- `workflows.md` → her **Failure Condition** için ayrı red-case
- `entities.md` → her Business Constraint için ihlal senaryosu
- `endpoints.md` Produces Events → event doğrulaması (§6)
- Başkasının kaynağına erişim (IDOR) — çok kiracılı/kullanıcı bazlı kaynaklarda zorunlu
- Liste dönen endpoint'lerde pagination ve sıralama davranışı

### 4.2 Doğrulama derinliği

**Status code tek başına asla yeterli değil.** Her happy path senaryosunda response şeması doğrulanır:

```ts
// lib/schemas/order.schema.ts — endpoints.md'deki Output alanından türetilir
export const OrderSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['Created', 'Approved', 'Shipped', 'Delivered']), // states.md'den
  totalAmount: z.number().positive(),
  createdAt: z.string().datetime(),
});

// step definition içinde
const body = await response.json();
OrderSchema.parse(body);             // sözleşme regresyonunu yakalar
expect(body.status).toBe('Created');  // senaryonun kendi davranışını doğrular
```

**Kurallar:**

- Şema doğrulaması + davranış assertion'ı **ikisi birden** yapılır.
- **Hata gövdesi de sözleşmenin parçasıdır.** Red-case'lerde status'un yanı sıra hata yapısı `api/errors.md`'deki formata göre doğrulanır. Proje standart bir hata zarfı kullanıyorsa bunun için ortak bir şema/assertion helper'ı yazılır, her senaryoda elle tekrarlanmaz.
- **Durum değiştiren senaryolarda kalıcılık doğrulanır.** `workflows.md`'deki Database Changes alanı doluysa, aksiyon sonrası kaynak tekrar okunup beklenen duruma geçtiği kontrol edilir — sadece yazma isteğinin 200 dönmesi yeterli değil.
- Sunucu tarafından üretilen alanlar (`id`, `createdAt`) değer olarak değil, **varlık ve tip** olarak doğrulanır.
- Response'un tamamını sabit bir JSON ile karşılaştırmak (snapshot) yasaktır.

### 4.3 API client katmanı

HTTP çağrıları step definition'ların içine yazılmaz, `lib/api/` altındaki client'lara delege edilir. Client'lar `endpoints.md`'deki route yapısını birebir yansıtır:

```ts
// lib/api/order.client.ts
export class OrderClient {
  constructor(private readonly request: APIRequestContext) {}

  create(payload: CreateOrderPayload) {
    return this.request.post('/api/orders', { data: payload });
  }
}
```

Step, client'a fixture üzerinden erişir (bkz. `scaffold-bootstrap.md`, `lib/fixtures.ts`).

> **Adlandırma notu:** §4.3'teki `XxxClient` örneği bu bölümden önce yazılmıştır. Yeni kodda HTTP ortak katmanı
> `BaseClient` (§4.4), endpoint grupları `XxxService` (§4.5) olarak yazılır ve `lib/services/` altında durur.
> Mevcut `lib/api/*.client.ts` dosyaları geriye dönük olarak taşınmaz; dokunulduğunda servise çevrilmesi önerilir.

Aşağıdaki kalıplar (§4.4–§4.11) API senaryolarının step definition'larında ve onların delege ettiği `lib/`
katmanında uygulanır. **Senaryolar Gherkin olarak kalır** (`features/*.feature` + `steps/*.ts`); burada "test"
denilen yer step definition'dır. `*.spec.ts` dosyaları elle yazılmaz, `bddgen` tarafından `.features-gen/` altında
üretilir. Kural dili: **zorunlu** (çiğnenirse plan taslağında gerekçe yazılır), **önerilir**, **yapılmamalı**.

### 4.4 Base Client

Ortak HTTP metotları (`get/post/put/delete`), varsayılan header'lar, istek/yanıt loglama ve hata yönetimi tek bir
temel sınıfta toplanır. Servisler (§4.5) bu sınıftan türer; `APIRequestContext` başka hiçbir yerde doğrudan kullanılmaz.

**Ne zaman:** Hub'da ilk API senaryosu yazılırken bir kez oluşturulur (`lib/clients/base.client.ts`).

**Kurallar:**
- Tüm HTTP çağrıları `BaseClient` üzerinden yapılır — **zorunlu**.
- Base URL ve auth header'ı `BaseClient` bilmez; bunlar fixture'ın verdiği `APIRequestContext`'ten gelir (§4.10, §4.11).
- Yanıt `BaseClient` içinde assert edilmez; ham `APIResponse` döner. Doğrulama step katmanında kalır (§4.2).
- Başarısız istekte method, URL, status ve gövdenin ilk satırları rapora eklenir — hata ayıklama için **önerilir**.

```ts
// lib/clients/base.client.ts
export abstract class BaseClient {
  constructor(protected readonly request: APIRequestContext) {}

  protected async send(method: 'get' | 'post' | 'put' | 'delete', url: string, data?: unknown) {
    const res = await this.request[method](url, { data });
    if (!res.ok()) {
      await test.info().attach(`${method.toUpperCase()} ${url}`, {
        body: `${res.status()}\n${(await res.text()).slice(0, 2000)}`, contentType: 'text/plain' });
    }
    return res;
  }
}
```

### 4.5 Service Object

Her endpoint grubu (`endpoints.md`'deki bir kaynak ya da domain) için ayrı bir servis sınıfı yazılır. Route'lar
yalnızca serviste yaşar; step definition URL içermez, servis metodunu çağırır.

**Ne zaman:** Kapsama giren her endpoint grubu için bir servis — **zorunlu**.

**Kurallar:**
- Step definition'da URL, path ya da HTTP metodu yazılmamalı.
- Metot adı iş eylemini anlatır (`approve`, `getById`); `postOrdersIdApprove` gibi route kopyası yapılmamalı.
- Servis metodu payload tipini `lib/models/` (§4.8) üzerinden alır; `any` kullanılmamalı.
- Servis assertion içermez (Page Object kuralıyla aynı, §5.4).

```ts
// lib/services/order.service.ts
export class OrderService extends BaseClient {
  create(payload: CreateOrderRequest) {
    return this.send('post', '/api/orders', payload);
  }
  getById(id: string) {
    return this.send('get', `/api/orders/${id}`);
  }
  approve(id: string) {
    return this.send('post', `/api/orders/${id}/approve`);
  }
}
```

### 4.6 Fixture Pattern

Servisler Playwright `test.extend` ile fixture olarak sağlanır ve step'lere `playwright-bdd`'nin `createBdd(test)`
çıktısı üzerinden ulaşır. Step içinde `new OrderService(...)` yazılmaz.

**Ne zaman:** Her yeni servis `lib/fixtures.ts`'e fixture olarak eklenir — **zorunlu**.

**Kurallar:**
- Step definition'da servis örneklenmemeli; fixture parametresi olarak alınmalı.
- Kayıt yaratan fixture, teardown'da kendi kaydını siler (§7 kural 5) — `use()` sonrasındaki kod teardown'dur.
- Pahalı ve durumsuz nesneler (auth'lu `APIRequestContext`) `scope: 'worker'` ile bir kez kurulur.

```ts
// lib/fixtures.ts
export const test = base.extend<{ orderService: OrderService }, { api: APIRequestContext }>({
  api: [async ({}, use) => {
    const ctx = await request.newContext(apiContextOptions()); // §4.10, §4.11
    await use(ctx);
    await ctx.dispose();
  }, { scope: 'worker' }],
  orderService: async ({ api }, use) => use(new OrderService(api)),
});
export const { Given, When, Then } = createBdd(test);

// steps/order.steps.ts
When('satıcı siparişi onaylar', async ({ orderService, scenarioState }) => {
  scenarioState.lastResponse = await orderService.approve(scenarioState.orderId);
});
```

### 4.7 Builder / Factory

Request body'leri builder ile oluşturulur. Geçerli varsayılan değerler builder'da durur; senaryo yalnızca test ettiği
alanı değiştirir. Rastgele ama gerçekçi değerler için `@faker-js/faker` kullanılır.

**Ne zaman:** Bir request body'si birden fazla senaryoda kullanılıyorsa ya da 3'ten fazla alanı varsa — **önerilir**.
`validation.md` kaynaklı `Scenario Outline`'larda **zorunlu** (her satır tek alanı bozar).

**Kurallar:**
- Unique alanlar (e-posta, kod, başlık) §7.2'ye göre run-scoped üretilir: `test-${runId}-${nanoid(8)}`. Faker'ın
  kendi rastgele değeri unique alan için tek başına kullanılmamalı.
- Builder varsayılanları `validation.md` kısıtlarına uyan geçerli değerlerdir; geçersiz değer yalnızca senaryonun istediği alanda verilir.
- Builder `build()` dışında yan etki üretmez (HTTP çağırmaz).

```ts
// lib/builders/order.builder.ts
export class OrderBuilder {
  private body: CreateOrderRequest = {
    externalRef: `test-${runId}-${nanoid(8)}`,
    customerName: faker.person.fullName(),
    items: [{ sku: `QA-${nanoid(6)}`, quantity: 1, unitPrice: 100 }],
  };
  withItems(items: CreateOrderRequest['items']) { this.body.items = items; return this; }
  withoutField(field: keyof CreateOrderRequest) { delete this.body[field]; return this; }
  build() { return structuredClone(this.body); }
}
```

### 4.8 Model / DTO + Schema Validation

Request/response tipleri `lib/models/` altında, response şemaları `lib/schemas/` altında tutulur. Her başarılı yanıt
için şema doğrulaması yapılır (§4.2'nin uygulama biçimi).

**Ne zaman:** Kapsama giren her endpoint için — **zorunlu**.

**Kurallar:**
- Şema `endpoints.md` Output alanından, enum değerleri `states.md`'den türetilir; tek yerde tanımlanır (§12).
- Response tipi şemadan türetilir (`z.infer`), elle ikinci kez yazılmamalı — tip ile şema ayrışmaz.
- Hata yanıtları için ortak bir hata şeması (`ErrorEnvelopeSchema`) `api/errors.md`'den yazılır ve her red-case'de kullanılır.
- Proje başka bir doğrulayıcı (ör. Ajv + JSON Schema) kullanıyorsa aynı kurallar onunla uygulanır; aynı hub'da iki doğrulayıcı kullanılmamalı.

**Proje bir OpenAPI 3.x spesifikasyonu yayınlıyorsa** (`projects.yaml` → `openapi`) yanıt şemaları elle yazılmaz,
spesifikasyondan üretilir:

```bash
node <skills>/_shared/tools/openapi-zod.mjs <local_path>/<openapi> --out lib/schemas/openapi.gen.ts            # üret
node <skills>/_shared/tools/openapi-zod.mjs <local_path>/<openapi> --out lib/schemas/openapi.gen.ts --check  # sapma
```

1. `openapi.gen.ts` elle düzenlenmez; her bileşen için `<Ad>Schema` + `type <Ad>`, ayrıca `responseSchema("GET /orders/{id}",
   durum)` üretir. Servis katmanı yanıtı bununla doğrular; ek iş kuralı (ör. `status` yalnızca `Created` olabilir)
   senaryonun Then adımında ayrı yazılır, üretilen şemaya eklenmez.
2. **Belgelenmemiş yanıt bir bulgudur:** 2xx bir yanıtın durum kodu için şema yoksa (spesifikasyon o kodu ya da JSON
   gövdeyi tanımlamıyor) doğrulama sessizce atlanmaz; senaryo kırmızıdır ve "spesifikasyonda yok" diye raporlanır.
   4xx/5xx için şema yoksa ortak hata şeması (`ErrorEnvelopeSchema`) kullanılır.
3. **Esnek / sıkı:** varsayılan, OpenAPI'nin kendi varsayılanı gibi belgelenmemiş alana izin verir. `--strict` ile
   üretmek belgelenmemiş alanı da hata sayar; spesifikasyon sözleşme olarak kullanılıyorsa (dış tüketicili API) seçilir,
   karar plan taslağında yazılır.
4. **Sapma:** `--check` spesifikasyon ile üretilmiş dosya ayrıştıysa çıkış 1 verir; CI'da test işinden önce koşar.
   Spesifikasyon değişince dosya yeniden üretilir ve diff'i plan taslağına "şema değişikliği" olarak girer — bir alanın
   zorunluluğunu kaldıran ya da türünü değiştiren fark ilgili senaryoların GÜNCELLE adayıdır.
5. Bilgi tabanı (`endpoints.md`, `states.md`) ile spesifikasyon çelişirse (ör. KB'de dört durum, spesifikasyonda üç)
   beklenti tahmin edilmez: §1 kural 5'teki gibi çelişki olarak plana yazılır.
6. Spesifikasyon yalnızca çalışan uygulamadan servis ediliyorsa (ör. `/api/docs.json`) hub'a indirilmiş kopyası
   `lib/schemas/openapi.kaynak.json` olarak commit edilir ve indirildiği commit/sürüm başlığa not edilir.

```ts
// lib/schemas/order.schema.ts
export const OrderSchema = z.object({
  id: z.string(),
  status: z.enum(['Created', 'Approved', 'Shipped', 'Delivered']),
  totalAmount: z.number().nonnegative(),
});
// lib/models/order.model.ts
export type Order = z.infer<typeof OrderSchema>;
export type CreateOrderRequest = { externalRef: string; customerName: string; items: OrderItem[] };

// step içinde
const order: Order = OrderSchema.parse(await res.json());
expect(order.status).toBe('Approved');
```

### 4.9 Facade / Flow

Birden fazla servis çağrısı içeren iş akışları (ör. "onaylanmış sipariş hazırla" = müşteri yarat → sipariş yarat →
onayla) `lib/flows/` altında toplanır. UI tarafındaki `lib/flows/` (§5.4) ile aynı klasör, `*.flow.ts` adıyla.

**Ne zaman:** Aynı çağrı dizisi iki ya da daha fazla step'te tekrarlanıyorsa, özellikle Given ön koşullarında — **önerilir**.

**Kurallar:**
- Flow yalnızca servisleri çağırır; doğrudan HTTP çağrısı yapmamalı.
- Flow bir durumu kurar ve oluşan kimlikleri döner; doğrulama yapmaz.
- Flow'un yarattığı her kayıt teardown için kaydedilir (fixture'a devredilir, §7 kural 5).

```ts
// lib/flows/order.flow.ts
export class OrderFlow {
  constructor(private readonly customers: CustomerService, private readonly orders: OrderService) {}

  async approvedOrder(builder = new OrderBuilder()) {
    const customer = await (await this.customers.create(new CustomerBuilder().build())).json();
    const order = await (await this.orders.create(builder.build())).json();
    await this.orders.approve(order.id);
    return { customerId: customer.id, orderId: order.id };
  }
}
```

### 4.10 Authentication

Token tek seferde alınır ve `extraHTTPHeaders` ile tüm isteklere eklenir. Senaryolarda ve step'lerde login tekrarlanmaz.

**Ne zaman:** Token tabanlı (Bearer/API key) API'lerde — **zorunlu**. Oturumu cookie ile taşıyan panel endpoint'lerinde
(sunucu-render paneller) aynı amaç `storageState` ile sağlanır (mevcut `setup/<panel>.setup.ts`, §13).

**Kurallar:**
- Token global setup'ta ya da worker-scoped fixture'da alınır; senaryo başına login yapılmamalı.
- Yetki senaryoları (401/403, §4.1) ayrı, token'sız ya da düşük yetkili bir context ile kurulur; ana context değiştirilmez.
- Token, credential ve cookie değeri loglanmamalı, rapora ve dosyaya yazılmamalı (`.auth/` `.gitignore`'dadır).

```ts
// lib/support/api-auth.ts
export async function apiContextOptions(role: 'default' | 'readonly' = 'default') {
  const login = await request.newContext({ baseURL: env.API_BASE_URL });
  const res = await login.post('/api/auth/token', {
    data: { username: env.creds(role).user, password: env.creds(role).pass } });
  const { accessToken } = await res.json();
  await login.dispose();
  return { baseURL: env.API_BASE_URL, extraHTTPHeaders: { Authorization: `Bearer ${accessToken}` } };
}
```

### 4.11 Environment Config

Ortam bilgisi `.env.<ortam>` dosyalarından okunur; ortam `TEST_ENV` değişkeniyle seçilir (`TEST_ENV=test` → `.env.test`).
`.env.<ortam>` yoksa mevcut `.env` okunur (geriye uyum). Base URL, token ve secret koda yazılmaz.

**Kurallar:**
- Env okuma tek bir modülde yapılır (`lib/support/env.ts`); kodun geri kalanı `process.env`'e doğrudan erişmemeli.
- Zorunlu değişken eksikse koşu başında anlaşılır bir hatayla durulur — sessiz `undefined` yapılmamalı.
- `.env*` dosyaları commit edilmez; yalnızca değersiz `.env.example` commit edilir.
- `TEST_ENV` değeri ya da base URL `prod` içeriyorsa koşu reddedilir (§7.1 ile aynı güvenlik kuralı) — **zorunlu**.

```ts
// lib/support/env.ts
const name = process.env.TEST_ENV ?? 'test';
dotenv.config({ path: fs.existsSync(`.env.${name}`) ? `.env.${name}` : '.env' });

function required(key: string) {
  const v = process.env[key];
  if (!v) throw new Error(`Eksik ortam değişkeni: ${key} (.env.${name})`);
  return v;
}
if (/prod/i.test(name) || /prod/i.test(process.env.API_BASE_URL ?? '')) throw new Error('Prod ortamında koşulmaz');

export const env = { API_BASE_URL: required('API_BASE_URL'), creds: (role: string) => ({
  user: required(`API_${role.toUpperCase()}_USER`), pass: required(`API_${role.toUpperCase()}_PASS`) }) };
```

### 4.12 Klasör yapısı ve isimlendirme

`lib/` altında (step glob'una girmesin diye, bkz. `scaffold-bootstrap.md`):

```
<test_dir>/
├── features/                 # *.feature — Gherkin senaryolar (API ve UI)
├── steps/                    # *.steps.ts — ince step definition'lar
├── lib/
│   ├── clients/              # base.client.ts (§4.4)
│   ├── services/             # order.service.ts → OrderService (§4.5)
│   ├── models/               # order.model.ts → tipler / DTO (§4.8)
│   ├── schemas/              # order.schema.ts → OrderSchema (§4.8)
│   ├── builders/             # order.builder.ts → OrderBuilder (§4.7)
│   ├── flows/                # order.flow.ts → OrderFlow (§4.9, UI flow'larıyla ortak)
│   ├── support/              # env.ts, api-auth.ts (§4.10, §4.11)
│   └── fixtures.ts           # test.extend + createBdd (§4.6)
├── .env.example              # değersiz şablon; .env / .env.<ortam> commit edilmez
└── .features-gen/            # bddgen çıktısı *.spec.js — elle yazılmaz, .gitignore'da
```

| Öğe | Dosya | Sınıf / sembol |
|---|---|---|
| Base client | `lib/clients/base.client.ts` | `BaseClient` |
| Servis | `lib/services/<kaynak>.service.ts` | `XxxService` |
| Builder | `lib/builders/<kaynak>.builder.ts` | `XxxBuilder` |
| Şema | `lib/schemas/<kaynak>.schema.ts` | `XxxSchema` |
| Model | `lib/models/<kaynak>.model.ts` | `Xxx`, `CreateXxxRequest` |
| Flow | `lib/flows/<akış>.flow.ts` | `XxxFlow` |
| Senaryo | `features/<domain>-api.feature` | — (Gherkin, `@layer:api`) |
| Step | `steps/<domain>-api.steps.ts` | — |
| Üretilen spec | `.features-gen/**/*.spec.js` | `bddgen` üretir, elle yazılmaz |

### 4.13 Yapılmaması gerekenler

- Step definition'da ya da feature'da hard-coded URL, host veya path.
- Senaryolar arası veri bağımlılığı (bir senaryonun yarattığı kaydı başka senaryonun kullanması, sıraya bağlı koşu).
- Yalnızca status code kontrolü — şema ve davranış doğrulanmadan (§4.2).
- Token, şifre, cookie ya da `.env*` dosyasını commit etmek; secret'ı loga, rapora, panoya yazmak; kimlik bilgisini `.feature`/`Examples` tablosuna yazmak (§3).
- Step içinde `new XxxService(...)` ya da doğrudan `request.post(...)` çağrısı.
- Senaryo başına login.
- Sabit bekleme (`setTimeout`, `waitForTimeout`) — asenkron sonuç `expect.poll` ile beklenir (§6).
- Yanıtın tamamını sabit JSON ile karşılaştırmak (snapshot, §4.2).
- Ücretli/hassas dış servisi canlı çağırmak ya da API testinde `page.route` ile mock kurmaya çalışmak (§8).

### 4.14 Code review kontrol listesi (API)

- [ ] Step'lerde URL / HTTP metodu yok; tüm çağrılar bir `XxxService` metodu üzerinden mi?
- [ ] Servisler fixture olarak mı alınıyor, step içinde örnekleme yok mu?
- [ ] Tüm servisler `BaseClient`'tan türüyor, başarısız istekler rapora ekleniyor mu?
- [ ] Request body'leri builder ile mi kuruluyor, unique alanlar run-scoped mi?
- [ ] Her başarılı yanıt şemayla, her red-case ortak hata şemasıyla doğrulanıyor mu?
- [ ] Tipler şemadan türetiliyor mu (`z.infer`), şema `lib/schemas/` altında tek yerde mi?
- [ ] Tekrarlanan çağrı dizileri `lib/flows/` altına alınmış mı?
- [ ] Token bir kez alınıp `extraHTTPHeaders` ile mi paylaşılıyor, senaryoda login yok mu?
- [ ] Ortam bilgisi `lib/support/env.ts` üzerinden mi okunuyor; kodda URL/secret yok mu, prod koruması var mı?
- [ ] `.feature` dosyalarında ve `Examples` tablolarında şifre/token/gerçek hesap yok mu, senaryolar rol anahtarı mı kullanıyor (§3)?
- [ ] Yaratılan kayıtlar fixture teardown'da siliniyor mu (§7 kural 5)?

---

## 5. UI test standardı

### 5.1 Kapsam

UI'dan yalnızca §2'deki tabloya uyan senaryolar yazılır. Kaynak ağırlıklı olarak `workflows.md` (Trigger/Flow) ve `permissions.md`'dir. Tipik UI kapsamı:

- 1-3 kritik happy path — `workflows.md`'deki ana iş akışları
- Kullanıcıya gösterilen kritik hata durumları (yalnızca UI'a özgüyse)
- Rol bazlı görünürlük farkları — `permissions.md`'den

Validasyon, iş kuralı, state transition ve yetki reddi senaryoları **UI'dan yazılmaz** — API'ya aittir.
**İstisna:** `ui_primary: true` projelerde bu davranışların API karşılığı yoksa UI'dan yazılır (§2.1).

**`knowledge/ui/` varsa ekran başına minimum** (her biri yoksa gerekçesi plana yazılır):

| Senaryo | Kaynak |
|---|---|
| Her Action için happy path: aksiyon → Feedback mesajı → kalıcı durum (liste/detay tekrar okunur) | Actions + Feedback + States |
| Her zorunlu form alanı / limit için red-case (`Scenario Outline`) | Forms |
| Her filtre için daraltma doğrulaması (dönen satırlar filtreye uyuyor) | Filters |
| Kullanıcıya gösterilen her hata mesajı için tetikleyen senaryo | Feedback |
| Async aksiyonlarda job/consumer sonrası sonuç (§6.1) | Async |

### 5.2 Locator kuralları

Öncelik sırası, yukarıdan aşağıya:

1. `getByRole('button', { name: 'Siparişi Onayla' })` — erişilebilirlik ağacı, en dayanıklı
2. `getByLabel('E-posta')` — form alanları için
3. `getByTestId('order-submit')` — `data-testid` konvansiyonu varsa (`system/conventions.md`'de tanımlıysa ona uyulur)
4. Anlamlı, stabil CSS seçici — yalnızca yukarıdakiler mümkün değilse. **Stabil sayılanlar:** elle yazılmış
   `#id` (ör. `#cp-selection-actions`), `[name="..."]`, `[data-action="..."]` gibi anlamlı data-attribute'lar,
   `label[for="..."]` ilişkisi, `filter({ hasText })` ile daraltılmış satır. `knowledge/ui/` bir ekran için
   locator kancası veriyorsa öncelikle o kullanılır.

`@blocked` yalnızca ekranın knowledge'ında `locator: none stable` yazıyorsa ya da yukarıdaki 1-4'ün hiçbiri
bulunamıyorsa verilir. Legacy (Twig/jQuery) markup'ta `getByRole` mümkün değil diye senaryo bloklanmaz —
4. seviye kullanılır.

**Yasaklar:**

- XPath
- Üretilmiş/hash'li class isimleri: `.css-1x2y3z`, `.MuiButton-root-284`
- `nth-child` bazlı konum seçicileri (liste elemanları için `filter({ hasText })` kullanılır)
- **Görünüm (stil) sınıfları:** `.text-red-600`, `.bg-white`, `.flex`, `.p-4`, `.btn-primary` gibi Tailwind/Bootstrap
  yardımcı sınıfları. Tasarım değişince anlam değişmeden kaybolurlar. ESLint şablonu page object ve bileşenlerde
  engeller. Alan hatası gibi öğeler için önce `getByRole('alert')`, `aria-describedby` / `aria-invalid` ilişkisi ya da
  hata metni kullanılır.

**Yapısal seçici (son çare, gerekçeli ve bütçeli):** yalnızca etiket adıyla başlayıp metin ya da çocukla daraltılan
seçiciler (`locator('div').filter({ has: … }).last()`, `locator('span').filter({ hasText })`). Rol, etiket, metin ve
anlamlı öznitelik denenmeden kullanılmaz. Kullanılırsa satırına `// structural: <reason>` yazılır (0.27.0 öncesi `// yapısal:` da kabul edilir) (ör. "ekranda başlık
rolü yok, durum etiketi başlıkla aynı kapta"). Hub denetimi locator profilini çıkarır. Yapısal seçicilerin tüm
locator'lara oranı %25'i geçerse uyarı verir: bu, ekranın test edilebilirlik sorunudur ve dev ekibine `data-testid`
/ erişilebilir isim talebi olarak raporlanır.

**Bir step tek katmanda çalışır.** Aynı Gherkin cümlesi parametreye göre bir arayüzden, bir doğrudan HTTP ile
çalışmaz. Arayüzde seçilemeyen geçersiz değer (ör. listede olmayan durum) ayrı bir `@layer:api` cümlesiyle yazılır.

**Stabil locator bulunamadığında:** senaryo kırılgan bir seçici ile yazılmaz. Plan taslağında `@blocked` tag'i ve şu not ile sunulur: *"Bu senaryo için stabil locator yok — dev ekibinden `data-testid` eklenmesi gerekiyor."*

**Mobil uygulamalar:** locator sırası ve yasakları `mobile.md` §7'dedir. Sıra: test kimliği → erişilebilirlik etiketi →
metin. XPath, indeks ve sınıf adı yasaktır. Bekleme ve doğrulama kuralları `mobile.md` §8'dedir.

### 5.3 Bekleme ve assertion

```ts
// YASAK
await page.waitForTimeout(2000);
expect(await page.locator('.toast').isVisible()).toBe(true);

// DOĞRU — web-first assertion, otomatik retry yapar
await expect(page.getByRole('alert')).toHaveText('Sipariş oluşturuldu');
```

- `waitForTimeout` her koşulda yasaktır. ESLint (`eslint-plugin-playwright`) ile engellenir.
- Assertion'lar `expect(locator)` formunda yazılır; anlık okuma + `expect(boolean)` kombinasyonu retry yapmaz, kullanılmaz.
- **Red, "başarı yok" ile doğrulanmaz.** Bir işlemin reddedildiği; hata mesajı, hatalı alan ya da hata gövdesi
  (şemasıyla) doğrulanarak gösterilir. Ayrıca durumun değişmediği kontrol edilir. Yalnızca başarı mesajının
  yokluğuna bakmak; sayfa hiç yüklenmediğinde, oturum düştüğünde ya da başka bir hata olduğunda da geçer.
- **Arka planda istek atan eylemler (ajax toplu işlem, satır içi kaydetme, modal onayı) yanıtı beklenmeden doğrulanmaz.**
  Bekleme eylemden *önce* kurulur (`const yanit = page.waitForResponse(<uç eşleşmesi>); await tikla(); await yanit;`)
  ya da uygulamanın tamamlanma sinyali (flash mesajı, satırın yenilenmesi) beklenir. Bu, özellikle "değişmedi"
  doğrulamaları için zorunludur: istek dönmeden okunan eski değer, reddedilmesi gereken işlem aslında kabul edilse bile
  testi geçirir (sessiz yeşil — §10). Yanıtın HTTP durumu da kontrol edilir; 4xx/5xx sessizce geçilmez.

### 5.4 Page Object katmanı

Step definition'lar ince olur; locator ve etkileşim `lib/pages/` ve `lib/components/` altında yaşar.

```ts
export class CheckoutPage {
  private readonly submit = this.page.getByRole('button', { name: 'Ödemeyi Tamamla' });

  constructor(private readonly page: Page) {}

  async submitPayment() { await this.submit.click(); }
}
```

- Page object **assertion içermez** — doğrulama step katmanında kalır.
- Tekrar eden UI parçaları `lib/components/` altında component object olur.
- Çok adımlı iş akışları `lib/flows/` altında toplanır, page object'ler atomik kalır.

---

## 6. Event / asenkron davranış testi

`events.md` veya `endpoints.md`'de **Produces Events** alanı varsa bu bölüm zorunludur. Aksi halde atlanır.

**Ne doğrulanır:**

| Kaynak | Senaryo |
|---|---|
| `events.md` Event + Publisher | Aksiyon sonrası event yayınlandı mı, payload beklenen alanları içeriyor mu |
| `events.md` Consumers | Event tüketildikten sonra beklenen yan etki gerçekleşti mi |
| `endpoints.md` Produces Events | Endpoint çağrısının event ürettiği doğrulanır |

**Nasıl doğrulanır** — `infrastructure/messaging.md`'ye göre, tercih sırasıyla:

1. **Gözlemlenebilir yan etki üzerinden** — event'in tetiklediği durum değişikliği API'dan okunarak doğrulanır. En dayanıklı yöntem, varsayılan budur.
2. **Test-only inspection endpoint'i** — proje sağlıyorsa doğrudan kuyruk/outbox okunur.
3. **Broker'a doğrudan bağlanma** — yalnızca test ortamı erişime izin veriyorsa.
4. Hiçbiri mümkün değilse: senaryo `@manual` ile işaretlenir, plan taslağında belirtilir.

**Asenkron bekleme kuralı:**

```ts
// YASAK — sabit bekleme, hem yavaş hem kararsız
await new Promise(r => setTimeout(r, 3000));
const order = await orderClient.get(id);

// DOĞRU — polling ile, timeout sınırlı
await expect.poll(
  async () => (await orderClient.get(id)).status,
  { timeout: 15_000, intervals: [500, 1000, 2000] }
).toBe('Approved');
```

- Asenkron doğrulamalarda `expect.poll` kullanılır, sabit `setTimeout`/`waitForTimeout` yasaktır.
- Polling timeout'u senaryoda gerekçelendirilebilir bir üst sınır olmalıdır; 60 saniyeyi aşan bekleme varsa senaryo otomasyona uygun değildir, `@manual` işaretlenir.
- Event senaryoları `@async` tag'i alır — flaky eğilimleri yüksek olduğu için ayrı izlenir.

### 6.1 Job / consumer ile tamamlanan aksiyonlar

Bir aksiyonun etkisi cron job'u veya kuyruk consumer'ı çalışınca tamamlanıyorsa (import, export, çeviri,
push, toplu işlem) ve test ortamında cron/consumer kapalı olabiliyorsa:

1. Tetikleme yöntemi `knowledge/ui/**` Async alanından ya da `infrastructure/messaging.md`'den alınır ve
   `projects.yaml`'daki `async_trigger` alanında tanımlanan komutla (koşu için `ASYNC_TRIGGER` env değişkeniyle ezilebilir) yapılır (ör. `docker compose exec` / `kubectl exec` ile projenin
   iş/kuyruk komutu — Laravel `queue:work --once`, Symfony `messenger:consume`, Celery task çağrısı vb.). Bu, step içinde `lib/async/` altındaki bir helper'a delege edilir.
2. Tetikleme sonrası sonuç §6 kuralıyla (`expect.poll`) gözlemlenebilir yan etki üzerinden doğrulanır.
3. `async_trigger` tanımlı değilse senaryo üretilir ama `@manual` + "tetikleme adımı: <komut>" notu ile
   işaretlenir; Then adımları yine yazılır ki manuel koşuda kontrol listesi olarak kullanılsın.
4. Tetikleme komutu yalnızca **test** ortamında çalıştırılır; prod hedefli bir komut asla üretilmez.
5. **Tek tüketici varsayımı:** `infrastructure/messaging.md` işçinin tek örnek çalıştığını ya da idempotency anahtarı
   olmadığını söylüyorsa, işçiyi tetikleyen senaryolar (`@async`) ayrı bir Playwright projesinde `workers: 1` ile ve
   **diğer bütün testlerden sonra** koşar (`grep: /@async/`, diğer projelerde `grepInvert`). Sıralama `dependencies` ile
   değil, setup projesinin `teardown`'u olarak kurulur: `dependencies` önceki projede kırmızı varsa (beklenen çelişki
   kırmızıları dahil) sonraki projeyi hiç koşmaz. `test.describe.configure({ mode: 'serial' })` / `@mode:serial` da
   kullanılmaz: ilk kırmızıdan sonra dosyanın kalanını atlar.
6. Paralel testlerin yazma yükü altında olayın hata alıp **kaybolduğu** görülürse (outbox'ta hata kaydı, yan etki yok)
   bu bir uygulama bulgusudur (§11 "uygulamada gerçek race"); retry ya da karantina ile örtülmez, kanıtla raporlanır.
---

## 7. Test verisi ve izolasyon

**Bu bölüm suite'in tekrar çalıştırılabilirliğini belirler — en sık suite öldüren şey burada ihlal edilen bir kuraldır.**

1. **Her senaryo kendi verisini yaratır.** Ortamda önceden var olduğu varsayılan sabit kayıt kullanılmaz. Tek istisna: hesap/tenant seviyesinde kurulmuş, senaryoların değiştirmediği baz veri.
2. **Unique alanlar run-scoped üretilir:** `test-${runId}-${nanoid(8)}`. Sabit isim/e-posta/kod kullanılmaz — ikinci çalıştırmada "zaten var" hatası verir.
3. **Kurulum API'dan yapılır**, UI'dan değil (§2 Bağlayıcı kurallar, madde 4). Kurulumda kullanılacak endpoint'ler `endpoints.md`'den seçilir.
4. **`entities.md`'deki Relationships veri kurulum sırasını belirler.** Bağımlı entity'ler doğru sırada yaratılır; teardown ters sırada yapılır.
5. **Yaratılan kayıtlar temizlenir** — fixture teardown'da veya `afterEach`'te, API üzerinden. Temizlenemiyorsa (silme endpoint'i yok vb.) bu, senaryoda yorum olarak ve plan taslağında not olarak belirtilir.
6. **Definition of done:** üretilen suite **arka arkaya iki kez** çalıştırıldığında yeşil kalmalıdır. E adımında bu doğrulanmadan senaryo "tamam" sayılmaz.
   Kırmızıların tamamı kullanıcının onayladığı **bilinen uygulama hatalarına** bağlıysa (§10.1 — `@bug:<KEY>` etiketi
   ya da `known-bugs.json`'daki suite kapsamlı kayıt) ölçüt "iki ardışık koşuda **eşleşmeyen kırmızı yok**" olur:
   `node <skills>/_shared/tools/classify-failures.mjs reports/results.json --known <test_dir>/known-bugs.json`
   her iki koşuda `eşleşmeyen kırmızı 0` vermelidir. Bu bir gevşetme değildir: kırmızılar koşulur ve görünür kalır;
   yalnızca "açıklanmamış kırmızı" sıfırlanır.
7. Paralel çalıştırmada senaryolar birbirinin verisine dokunmaz. Global sayaç, paylaşılan test kullanıcısı, sabit sipariş numarası gibi paylaşılan mutable state kullanılmaz.
   **Tek kullanımlık sunucu durumu** (flash mesajı, CSRF jetonu, "son sayfa"/Referer'a dönen yönlendirme) aynı senaryo
   içinde de tüketilebilir: tarayıcı ile API bağlamı aynı oturumu paylaşıyorsa birinin isteği diğerinin göstereceği
   flash mesajını yer. Sunucu tarafında render edilen form uçlarına doğrudan istek atılıyorsa (`redirect()->back()`
   kullanan çatılar) istek formun sayfasını `Referer` olarak taşır ve sonuç, yönlendirilen sayfadan okunur; bu kurallar
   `BaseClient`'ta bir kez çözülür, step'lere dağıtılmaz.
8. **Ortamın tamamını sıfırlayan işlem yasaktır.** Koşu; hedef uygulamanın reset/seed komutunu (`npm run seed`,
   `db:seed --fresh`, `migrate:fresh`, `doctrine:fixtures:load` vb.), tablo boşaltma (`TRUNCATE`, `DELETE FROM <tablo>`
   koşulsuz), veritabanı/koleksiyon silme ya da cache `FLUSHALL` **çalıştırmaz** — test ortamı paylaşılır; başka
   ekiplerin, manuel test yapanların ve paralel koşuların verisini siler. Veri yalnızca §7.1 sırasıyla **eklenir**
   ve senaryo **yalnızca kendi eklediğini ya da değiştirdiğini** geri alır.
   - İstisna: ortam yalnızca bu hub'a aitse `projects.yaml`'da `test_env_exclusive: true` yazılır (kullanıcı onayıyla,
     tahminle değil). O zaman bile sıfırlama koşu başına en fazla bir kez, ön kontrolde (§7.2) prod korumasıyla yapılır
     ve plan taslağında açıkça belirtilir.
   - Global sıfırlamaya dayanan bir suite paralel koşamaz (`workers: 1`'e mecbur kalır). `workers: 1` gerekiyorsa
     sebebi plan taslağına yazılır; "seed her koşuda sıfırlıyor" geçerli bir sebep değildir.
   - Mevcut bir hub'da böyle bir sıfırlama varsa sessizce bırakılmaz: plana "ortam sıfırlaması kaldırılmalı" notu düşülür.
9. **Yarıda kalan koşuların artıkları önekle temizlenir.** Koşu kesilirse (CI zaman aşımı, Ctrl+C) teardown çalışmaz ve
   `test-<runId>-…` önekli kayıtlar ortamda kalır (alanın biçimi küçük harfe izin vermiyorsa — ör. `^[A-Z0-9-]+$` SKU —
   `TEST-<RUNID>-…`; sweep öneki büyük/küçük harf duyarsız eşler). Hub'da `npm run sweep` bulunur (`templates/sweep.ts`): varsayılan
   olarak yalnızca listeler, `--apply` ile siler. Yalnızca hub'ın öneki ile eşleşen ve belirli bir yaştan (varsayılan
   120 dk) eski kayıtlara dokunur, silme sırası `entities.md` ilişkilerinin tersidir, prod'da çalışmaz. Bu yüzden
   **unique alanlarla birlikte en az bir insan-okunur alan da önekli üretilir** (başlık, SKU, e-posta, externalRef):
   önek taşımayan bir kayıt sweep için görünmezdir. CI'da test işinden sonra `when: always` ile kuru çalıştırma
   (listeleme) yapılır; silme bir insan kararıdır ya da ortam hub'a özelse (`test_env_exclusive`) otomatik yapılabilir.

### 7.1 Veri kurulum sırası (API'ı olmayan veriler için)

Kayıtların bir kısmı API ile yaratılamıyorsa (entegrasyon, import veya cron ile oluşan sipariş/ürün gibi)
senaryo `@manual`'a düşürülmeden önce şu sıra denenir:

1. **API** — `endpoints.md`'de create endpoint'i varsa (tercih).
2. **DB seed** — `projects.yaml`'da `test_db_env` tanımlıysa, `lib/data/` altındaki seed helper'ı ile test
   veritabanına kayıt eklenir / mevcut kayıt klonlanır (run-scoped kimlikle; hedefin toplu reset/seed komutu
   kullanılmaz — §7 kural 8); teardown aynı helper ile geri alınır (silme ya da
   eski değere dönme). Seed edilen alanlar `knowledge/ui/**` "Test data" ve `entities.md`'den alınır.
   Bağlantı bilgisi yalnızca env var'dan okunur, koda yazılmaz. **Sadece test DB'si** — prod bağlantısı
   tanımlanmışsa skill dur ve uyar.
   **Veritabanı yalnızca konteyner içinden erişilebiliyorsa** (port dışarı açık değil) `projects.yaml`'da
   `test_db_env` yerine `test_db_exec_env: <ENV_ADI>` yazılır; env değeri sorgu çalıştıran komuttur (ör.
   `docker exec <konteyner> mysql -N <db> -e`), komut ve kimlik bilgisi yalnızca `.env`'de durur. Bu yolla erişim
   varsayılan olarak **salt okunurdur** (`lib/data/db-okuma.ts`: yalnızca `SELECT`, başka ifade reddedilir) ve UI/API'ın
   göstermediği yan etkiyi doğrulamak için kullanılır (ör. `email_sent` bayrağı). Yazma (seed) bu yolla yapılacaksa
   plan taslağında ayrıca onaylanır.
3. **Bilinen kayıt sorgusu** — seed mümkün değilse senaryo başında koşula uyan bir kayıt sorgulanır
   (ör. "durumu waiting olan ilk ürün"); bulunamazsa senaryo fail değil `test.skip` + açıklayıcı mesajla
   atlanır ve raporda "veri yok" olarak ayrı listelenir. Bu senaryo durumu değiştiriyorsa teardown eski
   duruma döndürür.
4. Hiçbiri mümkün değilse `@manual`.

Kullanılan yöntem plan taslağında (A adımı) her senaryo için belirtilir.

### 7.2 Ortam ön kontrolü ve veri keşfi (CI'a hazır olmanın ön koşulu)

Suite, elle hazırlık yapılmadan herhangi bir makinede ya da CI'da tek komutla koşabilmelidir.

1. **Ön kontrol zorunludur** (`lib/support/preflight.ts`, Playwright `globalSetup`). Koşu başlamadan doğrulanır:
   zorunlu değişkenler; panel/API adreslerinin erişimi; test DB bağlantısı (prod reddi); API projelerinde rol başına
   token'lar (her rol için ucuz, yetkili bir uç); senaryoların dayandığı paylaşılan test verisinin uygunluğu
   (ör. sipariş verilebilir ürün: onaylı, aktif, yeterli stok). Biri başarısızsa **testler koşulmaz**; çıktı
   hangi kontrolün neden başarısız olduğunu ve nasıl düzeltileceğini söyler. Ortam sorunu asla onlarca kırmızı
   test olarak raporlanmaz. Tek başına çalıştırma: `npm run doctor`.
   Ön kontrolden önce yüklenen dosyalar (`playwright.config.ts`, onun içe aktardığı modüller) eksik değişkende **hata
   fırlatmaz**: yapılandırma, değer yoksa `undefined` dönen bir okuyucu kullanır (ör. `env.ts` → `BASE_URL_UNCHECKED`).
   Aksi halde yapılandırma ön kontrolden önce çöker; çıktıda "eksik değişkenler: …" raporu yerine yığın izi görülür ve
   `reports/preflight.json` yazılmaz. CI'da en sık kurulum hatası eksik değişken olduğu için bu kural zorunludur.
2. **Elle girilen veri kimlikleri en aza indirilir.** `.env`'e yalnızca keşfedilemeyen kök veri yazılır
   (ör. tek bir tedarikçi ürün numarası). Ondan türetilebilenler (platformdaki iç kimlik, bağlı liste) ve sorguyla
   bulunabilenler (koşula uyan, senaryo sonunda geri yüklenen kayıtlar) ön kontrolde keşfedilip `process.env`'e
   yazılır. Değer `.env`'de verilmişse o kullanılır, ama gerçek veriyle uyuşmuyorsa ön kontrol koşuyu durdurur.
   `.env.example` her değişken için "zorunlu" ya da "opsiyonel — boş bırakın, keşfedilir" diye açıklanır.
3. **Opsiyonel değişkenler** (ikinci rol, rapor e-postası, kısıtlı kullanıcı) eksikse koşu durmaz; ön kontrol
   bunları uyarı olarak listeler, ilgili senaryolar `test.skip` + "veri yok" ile atlanır. Böylece atlanan
   senaryolar sessiz kalmaz.
4. **Platform sabitleri** (bilinen tedarikçi/kategori kimliği gibi ortamlar arası değişebilecek değerler) koda
   gömülmez; env ile ezilebilir bir varsayılan olarak tanımlanır ya da ön kontrolde doğrulanır.
5. **Ana yazma akışı ön kontrolde bir kez denenir.** Senaryoların çoğu aynı kurulum kaydına dayanıyorsa (sipariş,
   kullanıcı, ürün) ön kontrol bu kaydı bir kez oluşturup temizler. Erişim kontrolü yeşilken yazma yolu bozuk
   olabilir (ör. log dosyası yazılamadığı için her sipariş 500 dönüyor); bu durumda onlarca kırmızı yerine tek bir
   "sipariş oluşturulamıyor: <durum/mesaj>" çıktısı alınır.
6. **Ortam kusuru hub'ın düzelteceği bir şey değildir.** Ön kontrol ya da koşu ortamın kendisinde bir kusur bulursa
   (dosya izni, eksik servis, yanlış yapılandırma) skill durur, kanıtı ve önerilen düzeltmeyi ortamın sahibine sunar.
   Konteynere, sunucuya ya da ortam yapılandırmasına yazmak — `test_env_exclusive: true` olsa bile — ortam sahibinin
   açık onayıyla yapılır; yapılan düzeltme hub README'sinin "Ortam notları" bölümüne yazılır ve ön kontrol aynı
   kusuru bir sonraki ortamda yakalayacak şekilde genişletilir. Kusur uygulamanın davranışını da gösteriyorsa (ör. log
   yazılamayınca işlemin tamamen düşmesi) ayrıca uygulama bulgusu olarak raporlanır.

---

## 8. Dış bağımlılıklar

**Kaynak: `integrations/external-services.md` + domain `overview.md`'deki External Integrations alanı.** Plan üretilirken kapsamdaki her endpoint için "dış servise dokunuyor mu" sorusu bu dosyalardan cevaplanır.

Ücretli veya hassas 3rd-party servisler **asla canlı çağrılmaz.**

**UI testinde** — tarayıcının yaptığı çağrı `page.route` ile kesilebilir:

```ts
await page.route('**/api/external/**', route =>
  route.fulfill({ status: 200, json: mockResponse }));
```

**API testinde** — 3rd-party çağrısını backend sunucu tarafında yapar; Playwright oraya müdahale edemez. `page.route` burada çalışmaz. Geçerli seçenekler, tercih sırasıyla:

1. Test ortamının sandbox/test credential'ları
2. Backend'in stub/mock moduna alınması (feature flag veya env var ile)
3. Ayrı bir mock servisi (WireMock, Mockoon) — test ortamı buna yönlendirilmişse
4. Hiçbiri yoksa: senaryo `@manual` tag'i ile işaretlenir, otomasyon kapsamı dışında bırakılır

**Kural:** API testinde `page.route` ile mock kurmaya çalışılmaz — çalışmayan bir mock, sessizce canlı servise giden bir test üretir.

---

## 9. Tag standardı

Her senaryo aşağıdaki tag'leri taşır. Tag'ler hem test seçimi hem izlenebilirlik için kullanılır.

| Tag | Zorunlu mu | Kaynak / Açıklama |
|---|---|---|
| `@domain:<domain>` | Evet | `knowledge/index.md`'deki domain id'si — birebir aynı yazılır |
| `@layer:api` / `@layer:ui` | Evet | §2'deki katman kararı |
| `@risk:low\|medium\|high` | Evet | A adımındaki risk değerlendirmesinden |
| `@ticket:<ID>` | `feature-test` ile üretildiyse | Jira izlenebilirliği |
| `@smoke` | Hayır | Kritik happy path'ler — PR pipeline'ında koşar |
| `@async` | Event/asenkron senaryolarda | §6 — ayrı izlenir |
| `@kullanici-eklentisi` | B adımında eklendiyse | Kaynağı ayırt etmek için |
| `@quarantine` | Flaky tespit edildiyse | Ana suite'ten çıkarılır, silinmez (§11) |
| `@manual` | Otomatikleştirilemiyorsa ya da otomasyon değer katmıyorsa (§2.2) | Koşturulmaz; tetikleme ve somut beklentiyle yazılmış test case olarak durur |
| `@blocked` | Stabil locator yoksa (§5.2) | Koşturulmaz, dev ekibinden aksiyon bekler |
| `@cross-panel` + `@panel:<ad>` | Paneller arası akışlarda | §13 |
| `@ui:<panel>` | `knowledge/ui/<panel>/` kaynaklı senaryolarda | Hangi panelin ekranı olduğu |
| `@kb:<kimlik>` | Senaryo bir bilgi tabanı maddesinden türetildiyse (§1) — evet; birden çok olabilir | İzlenebilirlik: `<kapsam>/<dosya>/<başlık-slug>`, ör. `@kb:products/rules/r2-red-gerekçesi`, `@kb:orders/states/yasak:shipped->cancelled`. Kimlikler `tools/traceability.mjs` envanterinden alınır, elle uydurulmaz |
| `@a11y` | `projects.yaml` → `a11y` açıksa, her ekran için | §14 — erişilebilirlik denetimi (axe) |
| `@visual` / `@performance` | `projects.yaml` → `visual` / `performance` tanımlıysa | §15 / §16 — varsayılan koşuya girmez |
| `@bug:<KEY>` | Senaryo açık bir bug kaydı yüzünden kırmızıysa (ör. `@bug:PROJ-123`) | Koşulur ve kırmızı kalır; panoda kayda link olarak görünür. Bug kapanınca kaldırılır. Dış izleyici yoksa anahtar yerel kayıttandır (§10.1) |
| `@seri` | Senaryo global bir ayarı ya da paylaşılan tekil kaynağı değiştiriyorsa (yönetim ayarı, kanal yapılandırması) | Ayrı, `workers: 1`'li `seri` projesinde koşar (gerekçe config'te yorumla); `@async` ile aynı kurulum kuralı (§6.1) |
| `@platform:android` / `@platform:ios` | Mobil hub'da evet (en az biri) | Senaryonun geçerli olduğu platformlar; Playwright projesi bu etiketle seçer. iOS yalnızca macOS'ta koşar (`mobile.md` §1, §9) |

```gherkin
@domain:payment @layer:api @risk:high @ticket:PROJ-123 @smoke
Scenario: Yetersiz bakiye ile ödeme reddedilir
```

**Kurallar:**

- `@domain` değeri knowledge base'teki domain adıyla **birebir** aynı olmalıdır — coverage analizi (project-test Adım 4) bu eşleşmeye dayanır.
- `@risk:high` olan her domainde en az bir negatif/red-case senaryosu bulunmalıdır. Yalnızca happy path içeren yüksek riskli bir plan eksik sayılır.

---

## 10. Başarısızlık sınıflandırması (E adımı)

Test kırmızıysa, **otomatik düzeltme kararı başarısızlığın türüne bağlıdır:**

**A) Üretilen kodun kendi hatası — düzelt, insana taşıma:**
- TypeScript derleme hatası, import hatası
- Tanımsız/eşleşmeyen step (`undefined step`)
- Yanlış yazılmış locator, yanlış fixture kullanımı
- Test verisi kurulumunun kendi hatası (eksik zorunlu alan, yanlış kurulum sırası)

Bunlar skill'in ürettiği koddan kaynaklanır, düzeltilir ve tekrar çalıştırılır. Kullanıcıya sonuç olarak raporlanır.

**B) Assertion başarısızlığı — dur, insana sor:**
- Beklenen davranış gerçekleşmedi
- Beklenen status/şema ile gerçek yanıt uyuşmuyor

Bu ya **gerçek bir bug**'dır, ya **hatalı bir beklenti**dir, ya da **knowledge base stale**'dir. Üçü de insan kararıdır. Hangi adımın (Given/When/Then) kırıldığı, beklenen ve gerçekleşen değer ve — knowledge base kaynaklı bir beklenti ise — hangi dosyadan türetildiği (`rules.md#...` gibi) özetlenerek kullanıcıya sunulur. Bu, stale knowledge base'i tespit etmenin en pratik yoludur.

**MUTLAK YASAK:** Testi yeşile boyamak için assertion gevşetilmez, silinmez, `expect` yumuşatılmaz, senaryo `skip`'lenmez. Kırmızı bir test, susturulacak bir gürültü değil, bir sinyaldir.

**C) Kararsız (flaky) davranış** — bkz. §11.

**A ile B arasındaki gri bölge:** Olumlu bir assertion öğeyi hiç bulamıyorsa (`element(s) not found`) bu ya
değişen bir locator'dır (A) ya da hiç gösterilmeyen bir mesajdır (B). Kanıt olmadan A sayılmaz: öğe aynı anlamla
sayfada duruyor ve hedef repoda kancayı değiştiren commit bulunuyorsa A'dır; değilse B. Öğe bulunup metni farklıysa
her zaman B'dir — metin bir gereksinimdir. Sınıflama aracı: `tools/classify-failures.mjs`; önceden yeşil testlerin
onarımı: `test-heal` skill'i.

**Sessiz yeşil:** Olumsuz doğrulama (`not.toBeVisible`, `toBeHidden`, `toHaveCount(0)`) eski bir locator'la
yazılmışsa hiçbir öğe bulamadığı için geçer. Bir locator değiştiğinde aynı locator'ın olumsuz kullanımları da
düzeltilir; düzeltme sonrası kırmızıya dönen test gizli bir bug'dır. "Değişmedi" doğrulaması isteğin yanıtı
beklenmeden yapılırsa da aynı şey olur (§5.3).

### 10.1 Kurulum kırığı ve bilinen hatalar

**Kurulum kırığı:** Senaryo `Given` adımında (kurulum) kırıldıysa test, doğruladığı davranışa hiç ulaşmamıştır.
Bu B sınıfı bir sonuç değildir; senaryonun beklentisi hakkında bir şey söylemez. Sebep ya test kodudur (A), ya ortamdır
(§7.2 kural 6), ya da kurulumun kullandığı akışta bir uygulama hatasıdır. Sınıflama aracı bunu `setup` olarak ayırır;
raporda "beklenti tutmadı" kırmızılarından ayrı listelenir.

**Bilinen uygulama hataları kaydı:** Kullanıcının bug olarak kabul ettiği her bulgu bir anahtar alır. Dış izleyici
(Jira, GitHub Issues) varsa anahtar oradandır; yoksa hub'da `<test_dir>/known-bugs.json` tutulur ve anahtar
yereldir (`<PROJE>-BUG-<n>`, sırayla, yeniden kullanılmaz):

```json
[{ "anahtar": "SHOP-BUG-2", "baslik": "Sipariş numarası yarışı", "kapsam": "suite",
   "belirti": "sipariş oluşturma: .*500", "kanit": "README.md#bilinen-uygulama-hatalari", "kod": "Sequencer.php::getLastId" }]
```

- `kapsam: "senaryo"`: hata belirli senaryoları kırar; o senaryolar `@bug:<anahtar>` alır.
- `kapsam: "suite"`: hata senaryoya bağlı değildir. Ör. uygulamadaki bir yarış durumu paralel koşuda her seferinde
  başka bir senaryonun kurulumunu kırar. `symptom` kırık mesajıyla eşleşen bir düzenli ifadedir; sınıflama aracı ve
  pano kırığı bu kayda bağlar.
- `kapsam: "ortam"`: ortam kusurunun ortaya çıkardığı uygulama davranışı; ön kontrol maddesine işaret eder.

Kayıt, kanıt (log satırı, istek/yanıt) ve kod konumuyla README'nin "Bilinen uygulama hataları" bölümünde de durur.
Hata düzelince kayıt ve etiketler kaldırılır, ilgili senaryolar yeşile dönmelidir. Kayda yalnızca kullanıcı onayıyla
eklenir; "kırmızıyı açıklamak" için kayıt uydurulmaz.

---

## 11. Flaky yönetimi

- `retries` CI'da `1`, local'de `0`. Retry sayısı flaky'yi çözmek için artırılmaz — artırmak sorunu gizler.
- İlk denemede kırılıp retry'da geçen bir test **flaky**'dir ve raporda ayrıca belirtilir.
- Flaky test `@quarantine` tag'i alır, ana suite'ten çıkarılır ama **silinmez**. Karantina bir bekleme odasıdır, çöp kutusu değil.
- Karantinaya alınan her test için sebep notu yazılır (`# @quarantine — sipariş listesi bazen geç yükleniyor, race condition şüphesi`).
- Karantinadaki test sayısı suite sağlık metriğidir; artıyorsa kullanıcıya bildirilir.
- **`@async` senaryolarda flaky oranı doğal olarak yüksektir.** Burada ilk bakılacak yer polling timeout'u değil, doğrulama yöntemidir — §6'daki 1. seçeneğe (gözlemlenebilir yan etki) geçmek genelde kalıcı çözümdür.
- Flaky'nin kök sebebi neredeyse her zaman üçünden biridir: uygulamada gerçek bir race condition, kötü bir locator/bekleme, ya da izole olmayan test verisi (§7). Üçü de retry ile örtülmez.
- **Uygulamadaki yarış durumu kanıtlandıysa** (log'da tekil anahtar çakışması, deadlock; kod kilitsiz sayaç
  kullanıyor) bu flaky değil bir uygulama hatasıdır: `known-bugs.json`'a `kapsam: "suite"` kaydı olarak girer
  (§10.1), etkilediği senaryolar karantinaya alınmaz ve suite `workers: 1`'e düşürülmez — ikisi de hatayı gizler.
  Bitti tanımı "eşleşmeyen kırmızı yok"tur (§7 kural 6).

---

## 12. Kod kalitesi (scaffold seviyesinde zorunlu)

- TypeScript `strict: true`
- `eslint-plugin-playwright` — en az şu kurallar açık: `no-wait-for-timeout`, `no-skipped-test`, `no-force-option`, `expect-expect`, `no-conditional-in-test`
- **Step katmanı lint ile korunur** (`templates/eslint.config.mjs`, `steps/**/*.ts` için `no-restricted-syntax`): step içinde
  URL/path literal'i, `request.*` / `page.request.*` ile doğrudan HTTP çağrısı, `newContext`, `new XxxService(...)` ve
  `page.goto(...)` hata verir (§4.5, §4.6, §4.13, §5.4). Bir istisna gerçekten gerekiyorsa satır başında
  `// eslint-disable-next-line no-restricted-syntax -- <gerekçe>` yazılır; gerekçesiz kapatma yapılmaz.
- `npm run lint` D adımının sonunda koşulur; hata varsa E adımına geçilmez.
- Prettier + commit öncesi lint (husky)
- `test.only` CI'da yasak (`forbidOnly: true`)
- Hassas değerler koda yazılmaz, yalnızca env var referansı olarak kullanılır
- **Knowledge base'ten türetilen şemalar `lib/schemas/` altında tek yerde tanımlanır**, senaryolara kopyalanmaz — `endpoints.md` değiştiğinde tek dosya güncellenir

---

## 13. Paneller arası (cross-panel) akışlar

Bir iş akışı birden fazla panelden geçiyorsa (ör. tedarikçi ürünü yükler → admin onaylar → satıcı listesinde
görür) ve `knowledge/ui/cross-panel-flows.md` bu akışı tanımlıyorsa:

- Senaryo, akışın **başladığı** panelin hub'ında yazılır; diğer panellerin URL'leri ve auth setup'ları
  `projects.yaml`'daki `related_projects` (aynı hub'daki ya da başka hub'daki proje adları) üzerinden çözülür.
- Her panel için ayrı `storageState` kullanılır (bir setup projesi = bir panel oturumu); senaryo içinde
  `browser.newContext({ storageState })` ile panel değiştirilir.
- Arada çalışan job/consumer varsa §6.1 uygulanır.
- Tag: `@cross-panel` + akıştaki her panel için `@panel:<ad>`.
- Paneller **aynı projedeyse** (aynı `test_env_url`, farklı oturumlar) `related_projects` gerekmez; akış otomatik yazılır,
  her panelin oturumu kendi fixture'ıyla kurulur.
- Paneller farklı projelerdeyse ve `related_projects` tanımlı değilse senaryo planda `@manual` olarak sunulur, hangi
  paneller arasında olduğu ve neyin eksik olduğu yazılır.

---

## 14. Erişilebilirlik (`@a11y`, isteğe bağlı)

`projects.yaml` → `a11y` tanımlıysa uygulanır (`true` ya da `{ tags: [...], threshold: serious|critical }`).

1. **Kapsam:** `knowledge/ui/` içindeki her ekran için bir senaryo (Outline satırı da olur): ekran açılır, ekranın varsayılan
   durumunda denetlenir. Kullanıcıya hata/onay gösteren kritik durumlar (açık modal, form hata mesajları) varsa ayrıca
   denetlenir. Senaryo `@a11y` + ekranın `@ui:<panel>` etiketlerini taşır; `@domain` ekranın domain'idir.
2. **Araç:** `@axe-core/playwright`, `lib/support/a11y.ts` (`templates/a11y.ts`). Varsayılan kurallar WCAG 2.1 A/AA.
3. **Kırmızı ölçütü:** yalnızca eşik (varsayılan `serious`) ve üstü etkili ihlaller testi kırar; daha düşük etkiler testin
   `a11y` ek dosyasında raporlanır. Assertion mesajı kural, etki ve öğeleri listeler.
4. **Sınıflandırma:** `@a11y` kırmızısı §10 B sınıfıdır (ürün hatası). Gevşetme yasağı burada da geçerlidir: eşik
   düşürülmez, kural kapatılmaz. Kabul edilen bir ihlal yalnızca `<test_dir>/a11y-exceptions.json`'a **seçiciyle**,
   gerekçe, onaylayan ve tarih ile yazılır (kuralı tümden kapatan istisna kabul edilmez); istisna listesi pano ve
   hub-audit'te görünür.
5. **Konum:** `@a11y` senaryoları UI katmanındadır ama iş kuralı test etmez; `ui_primary: false` projelerde de yazılır.
   Ayrı bir feature dosyasında (`erisilebilirlik-ui.feature`) toplanır ki ayrı koşulabilsin (`--grep @a11y`).

## 15. Görsel regresyon (`@visual`, isteğe bağlı)

`projects.yaml` → `visual: true` ise uygulanır.

1. **Kapsam:** düzeni kararlı ve iş açısından önemli ekranlar (giriş, ana listeler, kritik formlar). Değişken içerik
   (tarih, saat, kimlik, run-scoped test verisi, sayaçlar) maskelenir; maskelenemeyen ekran görsel teste alınmaz.
2. **Araç:** `expect(page).toHaveScreenshot` — `lib/support/visual.ts` (`templates/visual.ts`). Varsayılan **sıkı**:
   piksel toleransı yoktur (yalnızca Playwright'ın piksel başına renk eşiği). Oran toleransı (`maxDiffPixelRatio`) tam
   sayfada binlerce pikseli affeder ve küçük kaymaları kaçırır (sandbox'ta 2 piksellik dolgu değişikliği %1 toleransın
   altında kaldı); tolerans gerekiyorsa gerekçesiyle piksel sayısı olarak verilir.
3. **Referans görüntü:** ilk kez ya da bilinçli bir tasarım değişikliğinden sonra yalnızca **kullanıcı onayıyla**
   üretilir/güncellenir (`npm run test:visual -- --update-snapshots`). Kırmızı görsel testi yeşile döndürmek için
   referans güncellemek assertion gevşetmektir (§10 MUTLAK YASAK); fark önce `playwright show-report`'taki karşılaştırma
   görüntüsüyle insan tarafından incelenir. Referanslar hub'a commit edilir; platforma bağlıdır (`snapshotPathTemplate`
   `{platform}` içerir) ve üretildikleri ortamda (CI imajı) karşılaştırılır.
4. **Koşu:** varsayılan koşuya girmez (`visual` projesi, `npm run test:visual`); CI'da gece işi olarak koşulur.

## 16. Performans eşikleri (`@performance`, isteğe bağlı)

`projects.yaml` → `performance: { api_p95_ms, page_ms }` tanımlıysa uygulanır.

1. **Eşikler uydurulmaz:** `projects.yaml`'dan (ürün/SLA kararı) gelir ve senaryo metninde görünür
   ("p95 süresi 500 ms altındadır"). Eşik yoksa senaryo yazılmaz.
2. **Ölçüm:** `lib/support/performance.ts` (`templates/performance.ts`) — bir ısınma isteğinden sonra N (varsayılan 10)
   sıralı ölçüm; eşik **p95**'e uygulanır, medyan ve örnekler teste ek dosya olarak yazılır (trend). Sayfa yükleme
   Navigation Timing ile ölçülür; sayfa page object'in açma metoduyla açılır (step'te URL yok).
3. **Ortam:** yalnızca okuma istekleri, test ortamında; yük testi değildir. Paralel yük altında ölçülmez:
   `performance` projesi `workers: 1`, varsayılan koşuya girmez (`npm run test:performance`).
4. **Sınıflandırma:** eşik aşımı §10 B'dir ama önce tekrarlanır; tek koşuda aşıp ikincide geçen ölçüm flaky
   sayılır (§11) ve ortam yükü araştırılır. Eşik yükseltmek ürün kararıdır, testin kararı değildir.

## Kontrol listesi — plan sunmadan önce (A adımı)

**Knowledge base kapsama (§1):**
- [ ] Kapsamdaki her domain için var olan tüm knowledge dosyaları okundu mu?
- [ ] `rules.md`'deki her kural için hem olumlu hem ihlal senaryosu var mı?
- [ ] `states.md`'deki her Illegal Transition için red-case var mı?
- [ ] `workflows.md`'deki her Failure Condition için red-case var mı?
- [ ] `validation.md`'deki her alan `Scenario Outline` ile kapsandı mı?
- [ ] `permissions.md`'deki her permission için yetkisiz erişim senaryosu var mı?
- [ ] `events.md`/Produces Events varsa §6 senaryoları üretildi mi?
- [ ] `overview.md`'deki **Not Responsible For** kapsamı dışarıda bırakıldı mı?
- [ ] Kapsanmayan her madde için plana gerekçe yazıldı mı?
- [ ] KB'deki "Açık çelişkiler" maddeleri iş kaynağına göre senaryolaştırılıp planda ayrıca gösterildi mi (§1 kural 5)?
- [ ] Kenar değer senaryolarının beklentisi KB'de açıkça yazılı mı; değilse "belirsiz" diye soruldu mu (§1 kural 6)?

**Tasarım:**
- [ ] Her senaryo için katman kararı §2'ye göre verildi mi?
- [ ] Her senaryo için otomatik / `@manual` kararı §2.2'ye göre gerekçesiyle verildi mi? Mock'lu ya da değişmemiş mekanizmayı tekrar eden otomatik senaryo var mı?
- [ ] `@manual` senaryolar tetikleme adımı ve somut beklenen sonuçla yazıldı mı?
- [ ] Aynı kural hem UI hem API'da tekrarlanmıyor mu?
- [ ] Her endpoint için §4.1'deki zorunlu minimum karşılandı mı?
- [ ] API senaryoları için gereken servis, builder ve şema dosyaları (§4.5, §4.7, §4.8) plana yazıldı mı?
- [ ] Step metinleri `glossary.md` terminolojisiyle mi yazıldı?
- [ ] Zorunlu tag'ler (§9) eksiksiz mi, `@domain` knowledge base'le birebir eşleşiyor mu?
- [ ] `@risk:high` domain'lerde negatif senaryo var mı?
- [ ] `external-services.md`'ye göre dış bağımlılık izolasyonu (§8) belirlendi mi?
- [ ] Stabil locator olmayan senaryolar `@blocked` işaretlendi mi? (Sadece `none stable` / §5.2 1-4 yoksa)

**UI katmanı (`knowledge/ui/` varsa):**
- [ ] Kapsamdaki her ekranın Actions / Forms / Filters / Feedback maddeleri bir senaryoya bağlandı ya da gerekçesi yazıldı mı?
- [ ] "Liste görünür" tipi senaryo ekran başına en fazla bir tane mi (§2.1)?
- [ ] Async aksiyonlar için tetikleme yöntemi (§6.1) belirtildi mi?
- [ ] API'ı olmayan veriler için kurulum yöntemi (§7.1: API / DB seed / bilinen kayıt) her senaryoda yazıldı mı?
- [ ] `cross-panel-flows.md`'deki kapsamdaki akışlar §13'e göre ele alındı mı?

## Kontrol listesi — yazdıktan sonra (D/E adımı)

- [ ] Step'ler ince mi, iş page object / API client'a delege edildi mi?
- [ ] Mevcut step'ler yeniden kullanıldı mı, semantik duplikasyon var mı?
- [ ] Her senaryo kendi verisini yaratıp temizliyor mu, kurulum sırası `entities.md` ilişkilerine uygun mu?
- [ ] Koşu ortamın tamamını sıfırlayan bir komut (reset/seed, truncate, flush) çalıştırmıyor mu (§7 kural 8)? `workers: 1` varsa gerekçesi yazılı mı?
- [ ] Senaryonun yarattığı her kaydın en az bir insan-okunur alanı `test-` önekli mi, `npm run sweep` bu kayıt türünü biliyor mu (§7 kural 9)?
- [ ] Suite arka arkaya iki kez çalıştırıldığında yeşil kalıyor mu?
- [ ] Hiçbir yerde `waitForTimeout`, XPath veya hash'li class seçici yok mu?
- [ ] Asenkron doğrulamalar `expect.poll` ile mi yazıldı?
- [ ] Happy path'lerde şema, red-case'lerde `api/errors.md` formatı doğrulanıyor mu?
- [ ] Durum değiştiren senaryolarda kalıcılık doğrulandı mı?
- [ ] Assertion'lar gevşetilerek hiçbir test yeşile boyanmadı mı?
- [ ] API senaryolarında §4.14 kontrol listesi geçildi mi (servis/fixture/builder/şema/auth/env kalıpları)?
