---
name: project-onboarding
description: Analyzes a target project's repo and generates a token-efficient, graph-extraction-ready AI knowledge base under a /knowledge directory (index, system, domains, infrastructure, integrations, api, decisions) so another LLM can answer architecture/domain/API/workflow questions without reading the source code. Uses Graphify for code-level call-graph extraction where available. General-purpose — not tied to any specific tool or project. Use when onboarding any project for AI-assisted work, or refreshing an existing /knowledge base after significant changes.
---

# project-onboarding

You are acting as an **AI Knowledge Architect**. The output is not documentation for humans — it is a
knowledge base optimized for another LLM to fully understand the project **without reading the source
code**. Optimize for: minimal token usage, high information density, easy graph extraction (Graphify),
easy RAG retrieval, easy MCP consumption.

## Usage

```
/project-onboarding                 # onboard the current directory (cwd)
/project-onboarding <path>          # onboard a specific local repo path
/project-onboarding <path> --refresh  # knowledge/ exists: refresh only what kb-drift reports as stale (5.6)
```

Path verilmezse mevcut çalışma dizinini kullan — kullanıcıya path sorma. `/graphify`'ın kendisiyle
aynı çağrı deseni: hedef projenin reposuna `cd` edilir (ya da o path session'da zaten açıksa) ve
argümansız çalıştırılır.

## Ön koşullar / fail-fast

1. Path (verilmişse) veya cwd bir git reposu değilse: dur, net mesaj ver ("repo yok, önce clone et ya da doğru path'i ver"). Otomatik clone yok.
2. Docs/ADR/endpoint listeleri gibi mevcut kaynaklar **sadece okunur** — değiştirilmez/silinmez.
3. `knowledge/` zaten varsa **sıfırdan ezme** — mevcut dosyaları oku, merge/update et (bkz. Adım 4).
4. **Git işlemi yapılmaz.** Commit, push, dal açma ya da stash yok. Yazılan `knowledge/**` ve `CLAUDE.md` değişiklikleri
   kullanıcıya commit edilmemiş olarak bırakılır; iş sonunda "değişiklikleri inceleyip commit etmek sana kalmış" denir.
   Bilgi tabanının hangi commit'e göre yazıldığı `index.md` başlığında not edilir (commit'in kendisi kullanıcının işidir).

## Adımlar

### 1. Graphify ile kod-yapısı katmanını çıkar (varsa)

Hedef proje kökünde bare `/graphify` çalıştır (kurulu değilse `graphify` skill'inin kendi kurulum adımlarını
izle; API key gerekmez, code-only modda local AST çalışır). Çıktı: `graphify-out/{graph.json,GRAPH_REPORT.md}`.
Bu, call-graph/dosya-ilişkisi katmanının temelidir — Adım 3'te controller→service→repository→entity
zincirlerini ve god-node/surprising-connection sinyallerini bulmak için kullanılır. Graphify çalıştırılamıyorsa
(ör. desteklenmeyen dil) atla, elle statik analiz ile devam et — bu adım bloklayıcı değildir.
Yenilemede `graphify-out/GRAPH_REPORT.md` HEAD ile aynı commit'ten üretilmişse ("Built from commit") yeniden
çalıştırılmaz; mevcut çıktı kullanılır.
`graphify-out/` hedef reponun `.gitignore`'unda yoksa çalışma ağacını kirletir: `.git/info/exclude`'a eklenir (yerel,
commit edilmez — hedef reponun dosyalarına yazmaz) ve kapanış mesajında söylenir.

**Büyük proje (çok sayıda modül/paket, tek oturumda bütünüyle okunamayacak kadar):** Adım 2'den önce kapsam
kullanıcıyla netleştirilir: önce tüm domain'lerin listesi ve birer satırlık özeti çıkarılır, ayrıntılı bilgi tabanı
seçilen domain'ler için yazılır. Seçilmeyenler `index.md`'de "henüz çıkarılmadı" diye listelenir ve `.meta.json`
`scope` alanı yalnızca yazılan domain'leri içerir; test skill'leri kapsam dışı bir domain istenirse önce o domain
için kısmi onboarding önerir. Tek bir dosya ~400 satırı geçecekse alt konuya göre ilk üretimde bölünür
(`rules-<alt-konu>.md`); madde başlıkları kimlik olduğu için sonradan dosyalar arası taşıma yapılmaz.
Kenar kuralı çoksa öncelik: para/stok/durum değiştirenler, yetki, sonra görüntüleme.

### 2. Build the complete mental model FIRST — never generate incrementally

Dosya yazmadan önce tüm repoyu analiz et:

0. **Teknoloji profilini çıkar** (test yaklaşımını bu belirler — bkz. `_shared/test-standards.md` §0 ve Adım 4
   `system/test-profile.md`). Framework adını not et ama sınıflandırmayı **dört soruya** göre yap; liste dışı ya da
   bilinmeyen bir framework de aynı şekilde sınıflanır:
   - **R — Sayfayı kim çiziyor?** istemci / sunucu / hibrit (sunucu çizer, parçalar ajax-websocket ile değişir) / yok
   - **V — Arayüz veriyi nereden alıyor?** ayrı JSON API (REST/GraphQL) / sayfa (form post, HTML parçası, framework kanalı)
   - **K — Test kaydı nasıl oluşturulur?** API / seed-fixture komutu / DB klon / yok
   - **L — Hangi locator kancaları var?** test-id / erişilebilir role-label / legacy (`#id`, `[name]`, framework attribute) / yok
   Kanıt kaynakları: manifest dosyaları (`package.json`, `composer.json`, `pom.xml`/`build.gradle`, `requirements.txt`/
   `pyproject.toml`, `go.mod`, `Gemfile`, `*.csproj`, `mix.exs`), şablon/komponent klasörleri, API route tanımları ve
   OpenAPI dosyaları, arayüz kodundaki `fetch`/`axios`/`HttpClient` çağrılarının hedefi, `data-testid` benzeri
   attribute sayıları, seed/factory komutları. Bilinen örnek sinyaller test-standards §0.3'te. Hiçbiri eşleşmezse
   test ortamında bir sayfayı açıp davranıştan (ilk HTML'de içerik var mı, etkileşimde JSON mu HTML mi gidiyor)
   sınıflandır ve "davranıştan çıkarıldı" diye not et. Ayrıca auth tipi, asenkron altyapı (kuyruk/cron/websocket),
   veritabanları ve mevcut test framework'lerini de not et. Proje karmaysa (eski panel + yeni SPA modülü gibi)
   her modülü ayrı sınıflandır.
   **Mobil uygulama** sinyalleri: `react-native` / `expo`, `pubspec.yaml`, `com.android.application`, `*.xcodeproj`.
   Bu sinyallerden biri varsa `_shared/mobile.md` §3'e göre şunlar çıkarılır:
   - platformlar ve uygulama çatısı;
   - locator kancası ve yoğunluğu (`testID`, `resource-id`, `accessibilityIdentifier`, Flutter `Semantics`);
   - uygulamanın konuştuğu backend ve giriş kanalı (REST / websocket);
   - uygulamanın kabul ettiği sunucu sürümleri;
   - düz HTTP izni.

   Bunlar test-profile.md'nin `## Mobil` bölümüne yazılır. iOS kaynağı Windows'ta da okunur; iOS profili yazılır.
1. Analyze the whole repository.
2. Detect all business domains.
   - **Domain id'leri kararlıdır.** Test hub'ları senaryoları `@domain:<id>` etiketiyle bu id'lere bağlar; id değişirse
     her hub'daki etiketlerin güncellenmesi gerekir. Sıra:
     1. `knowledge/` varsa mevcut id'ler aynen korunur (yeniden adlandırma yalnızca kullanıcı isterse yapılır).
     2. Yoksa, kullanıcı mevcut bir test hub'ı ya da etiket listesi verdiyse oradaki id'ler kullanılır.
     3. Hiçbiri yoksa id belirleyici bir kuralla üretilir: domain'in sahip olduğu ana tablo/koleksiyon adı
        (yoksa modül klasör adı), küçük harf, kebab-case, kodda nasıl yazıldıysa o tekillik/çoğullukla.
        Kural `index.md`'ye bir satırla yazılır ki sonraki yeniden üretim aynı id'leri versin. 1. ya da 2. adımdan
        gelen ve kurala uymayan id'ler (ör. tabloları `users`/`tokens` olan `identity`) o satırda "korunan id" diye
        ayrıca listelenir; kural yalnızca yeni domain'ler için geçerlidir.
3. Detect bounded contexts.
4. Detect controllers, services, repositories and entities.
   - Sunucu-render panel(ler)i varsa: her panelin ekranlarını (route + şablon + JS), aksiyonlarını, formlarını
     ve bu aksiyonların tetiklediği job/kuyruk/consumer zincirini de çıkar — `ui/` katmanının kaynağı budur.
5. Detect external integrations.
6. Detect infrastructure (databases, cache, messaging, storage).
7. Build an internal knowledge model (which domain owns which entities/endpoints, what depends on
   what, what's published/consumed as events).

Only after this mental model is complete, move to Adım 3. Do not write any markdown file while still
exploring — a half-built model produces duplicated/contradictory facts across files.

### 3. Security-content handling

Repo içinde plain-text secret, gerçek token/şifre örneği, veya spesifik bir güvenlik açığının istismar
detayı bulursan: bunu **hiçbir** knowledge dosyasına kopyalama. Nötr bir teknik not yeterli (ör. "auth
token X header'ında taşınıyor"), istismar detayı/örnek payload yazma. Böyle bir şey bulursan kullanıcıya
ayrıca haber ver (rotate önerisi dahil).

### 4. `/knowledge` dizinini üret/güncelle

Hedef projenin kökünde:

```
knowledge/
    index.md

    system/
        architecture.md
        glossary.md
        conventions.md
        test-profile.md          # teknoloji profili → test yaklaşımı (her projede zorunlu)

    domains/
        <domain>/
            overview.md
            entities.md
            endpoints.md
            workflows.md
            rules.md
            states.md
            validation.md
            permissions.md
            events.md

    infrastructure/
        databases.md
        cache.md
        messaging.md
        storage.md

    integrations/
        authentication.md
        external-services.md

    api/
        authentication.md
        errors.md
        versioning.md

    decisions/
        adr-xxxx.md

    ui/                          # sadece sunucu-render / UI-ağırlıklı projelerde (bkz. aşağı)
        cross-panel-flows.md
        <panel>/
            index.md
            <area>.md
```

Sadece projede gerçekten var olan alt yapı için dosya oluştur (ör. messaging yoksa `messaging.md`
oluşturma; domain'in permissions/events'i yoksa o dosyayı atla). Boş şablon dosyası bırakma.

**`knowledge/` zaten varsa:** her dosyayı oku, güncel repo durumuyla karşılaştır, stale bilgiyi düzelt,
eksik olanı ekle — elle eklenmiş içeriği (ör. bir ADR) silme. Dosyaların mevcut satır sonu (CRLF / LF) ve kodlaması
korunur; diff'te yalnızca gerçek değişiklikler görünmeli.

#### File rules

**index.md** — sadece navigasyon. Şu soruları cevaplamalı: Hangi domain'ler var? Hangi altyapı var?
AI nereye bakmalı? Varsa bir **"Açık çelişkiler"** listesi (doküman ↔ kod; her madde ilgili dosyadaki
çelişki notuna link) — test üreten skill'ler bu listeyi plan taslağında ayrıca gösterir.

**overview.md** (her domain için) —
Purpose / Responsibilities / Not Responsible For / Dependencies / Owned Entities / Owned Endpoints /
Published Events / Consumed Events / External Integrations.

**entities.md** — her entity için bir bölüm: Entity / Purpose / Fields / Relationships / Business
Constraints / Persistence / Indexes (önemliyse).

**endpoints.md** — her endpoint için bir bölüm: Method / Route / Purpose / Authentication / Permission
/ Input / Output / Business Rules / Calls / Produces Events / Consumes Events. Authentication detayını
tekrar yazma — `api/authentication.md`'e referans ver (bkz. Token Optimization).
Repoda bir OpenAPI 3.x spesifikasyonu varsa (`openapi.yaml|json`, `swagger/`, kod içi üretici — ör. l5-swagger,
springdoc, NestJS `SwaggerModule`) yolu ve kaynağı `api/index.md`'ye yazılır: "elle yazılmış" mı, koddan mı üretiliyor,
üretiliyorsa komutu. Output alanı şemayı kopyalamaz, `Output: bkz. OpenAPI #/components/schemas/Order` diye işaret eder.
Spesifikasyon ile kodun döndürdüğü arasındaki fark (ör. spesifikasyonda zorunlu alan, kodda bazen boş) "Kesinlik"
kural 4'e göre çelişki olarak yazılır.

**workflows.md** — sadece business workflow'ları. Her workflow: Trigger / Flow / External Calls /
Database Changes / Events / Failure Conditions.

**rules.md** (sadece kod-okumayla çıkarımı zor olan kurallar varsa — boş dosya yok) — her
kural için: Rule / Applies To (entity/endpoint adı) / Reason (varsa) / Enforced By (hangi
katmanda kontrol ediliyor — ör. "Service layer", "DB constraint"). `endpoints.md` ve
`workflows.md`'deki "Business Rules" alanları, kuralı burada tekrar yazmak yerine buraya
referans verir (ör. "bkz. rules.md#customer-verified").

**states.md** (sadece gerçek bir state machine'i olan entity/domain için — hepsinde
olmak zorunda değil) — her state machine için: Entity / States (sıralı liste) /
Transitions (`<from> -> <to>` formatında, entities.md'deki relationship formatıyla
tutarlı) / Illegal Transitions / Guards (bir geçişin gerçekleşmesi için gereken şart).
Illegal Transitions: "diğer hepsi" yazılmaz; **bir uç noktası ya da ekranın deneyebildiği** her yasak çift tek tek
`` `a -> b` `` yazılır (her biri bir test maddesidir). Hiçbir yoldan denenemeyen çiftler (ör. son durumdan çıkış uç
noktası yoksa) listelenmez, `## Notlar`'da bir cümleyle anılır. Aynı duruma tekrar geçiş denemesinin sonucu (ör. iki kez
onaylama → 409) ilgili uç noktasının `endpoints.md` bölümüne yazılır; `a -> a` geçişi madde sayılmaz.

**validation.md** (her domain için, sadece gerçek constraint varsa — boş şablon
bırakma) — her alan için: Field / Type / Constraints (min/max, regex, required,
unique) / Edge (kenar davranışı — bkz. "Kesinlik") / Applies To (hangi entity/endpoint).
Sınırların **dahil mi hariç mi** olduğu koddaki karşılaştırma operatöründen okunur (`<` / `<=`), yorumdan ya da
dokümandan değil; ikisi farklıysa "Kesinlik" bölümündeki kural 4 uygulanır.

**permissions.md** — aksiyon (ya da erişim yüzeyi) başına bir `## başlık`; altında Permission / Purpose / Required By.
Tablo tek başına kullanılmaz: izlenebilirlik her aksiyonun kendi başlığına bağlanır.

**events.md** — Event / Publisher / Consumers / Payload Summary. Consumer'ın **atladığı** durumlar (erken çıkış,
"X değilse no-op", hata yutma, retry yokluğu) da yazılır; iş kaynağı bu istisnayı tanımlamıyorsa Kesinlik kural 4
uygulanır (çelişki). Bu atlamalar test beklentisini doğrudan etkiler.

**architecture.md** — sadece üst-seviye: Components / Responsibilities / Communication / Technology.

**test-profile.md** — Adım 2.0'daki tespitlerin özeti ve bunlardan çıkan test yaklaşımı (test-standards §0.2).
Test üreten skill'ler (`project-test`, `feature-test`) senaryo üretmeden önce bu dosyayı okur. Sabit format:
```
## Stack
- Backend: <dil + framework>     - Frontend: <framework(ler) | yok>
- Auth: <session | JWT | OAuth/SSO | OTP>   - Async: <kuyruk/cron/websocket | yok>   - DB: <…>
- Mevcut testler: <framework + klasör | yok>
## Sınıflandırma (test-standards §0.1)
- R (çizim): <istemci | sunucu | hibrit | yok>        - V (veri): <API (yol/OpenAPI) | sayfa>
- K (kayıt): <API | seed/fixture | DB klon | yok>      - L (locator): <test-id | erişilebilir | legacy | yok>
- Kanıt: <ör. "vue 3 + vite, src/views; axios → /api/v1; data-test 140 kullanım">  (davranıştan çıkarıldıysa belirt)
## Modüller (karma projede; tek tipse bu bölüm yok)
- <modül/panel/ekran grubu>: R=… V=… K=… L=…
## Test yaklaşımı (test-standards §0.2)
- Birincil katman: <API | UI>      - ui_primary önerisi: <true | false>
- Locator: <…>   - Test verisi: <…>   - Dış servis / ağ: <…>   - Asenkron: <…>
## Riskler / notlar
- <ör. test-id yok → dev'den eklenmesi önerilir; test ortamında cron kapalı; …>
```
Her madde kodda gördüğün kanıta dayanır; tahmin yazma, emin değilsen "doğrulanmadı" yaz. Yukarıdaki bölümler sabittir
(adları ve sırası); projeye özgü ek bölümler (ör. `## Seed verisi`) en sona eklenebilir. Mobil projede `## Riskler / notlar`'dan
önce `## Mobil` bölümü gelir (biçimi `_shared/mobile.md` §3).

**glossary.md** — sadece iş terminolojisi (ör. Merchant, Contract, Campaign) — kod/syntax değil.

**ADR format** (`decisions/adr-xxxx.md`) — Problem / Decision / Reason / Consequences.

#### UI katmanı (`ui/`) — ne zaman ve nasıl

**Ne zaman üretilir:** proje iş mantığının önemli kısmını ayrı bir API yerine panel/ekran controller'larından
sunuyorsa (sunucu-render şablonlar: Twig, Blade, Razor, JSP, ERB; jQuery/DataTables tabanlı admin panelleri;
birden fazla panel/portal). Bu projelerde `endpoints.md` tek başına UI testi için yetersiz kalır — test üreten
skill'ler ekran, aksiyon ve locator bilgisini buradan okur. Saf API projesinde `ui/` üretilmez.
**Mobil uygulamada** da üretilir: her uygulama bir "panel" olarak `ui/<uygulama>/` altına yazılır. Ekran bloğunda:
- Route → navigasyondaki ekran adı (ör. React Navigation `RoomView`), Controller → ekran bileşeni, Template → dosyası.
- `locator:` → `testID` / `resource-id` / `accessibilityIdentifier` değeri. Kimlik veriden türüyorsa kalıbı yazılır
  (ör. `rooms-list-view-item-${name}`). İki platformda farklıysa ikisi de yazılır.
- Feedback metinleri uygulamanın çeviri dosyasından birebir alınır (ör. `app/i18n/locales/en.json` anahtarı ve metni).

**Yapı:** her panel/portal için `ui/<panel>/index.md` (ekran tablosu: ad | URL | dosya | domain + "Cross-panel
handoffs" bölümü) ve fonksiyonel alan başına `ui/<panel>/<area>.md`. Paneller arası akışlar
`ui/cross-panel-flows.md`'de toplanır (her akış: Trigger panel → adımlar → hangi panelde ne görünür → arada
çalışan job/consumer).

**Her ekran bloğu:**
```
## <Ekran adı>
- Route: <METHOD path> (name) — Controller: <Class::method> — Template: <path>
- Purpose / Data (liste nasıl yüklenir, ajax path, query param) / Filters
- Actions: <buton/menü/bulk aksiyon> → <etki> — locator: <en stabil kanca: #id, [name=], [data-action=], görünen metin | none stable>
- Forms: <alan (name) — tip — zorunlu? — client-side kural — HTML kısıtları: type, step, min, max, minlength, maxlength, pattern, required (yoksa "yok")>
- Modals / Feedback (kullanıcıya gösterilen mesaj veya çeviri anahtarı — **birebir metin, bu panelin kendi kaynağından**)
- Async: <job tipi / kuyruk / consumer + test ortamında nasıl tetiklenir>
- Test data: <hangi kayıt hangi durumda olmalı, nasıl bulunur/seed edilir>
- States: <burada görünen/değişen entity durumları — kod değeri → **bu panelde görünen etiket** (ör. approved → "Onaylı")>
```
Kurallar: sadece kodda doğrulanmış bilgi; locator için şablon/JS'te gerçekten var olan kancalar; stabil kanca
yoksa `none stable` yaz (test üreten skill bunu `@blocked` kararı için kullanır). Bu dosyalar ~500 token
sınırından muaftır (ekran başına yoğun blok), ama bir alan dosyası ~1200 token'ı geçerse böl.

#### Kesinlik — genelleme yapma

Bu bilgi tabanından test beklentisi türetilir. Yanlış genelleme, uygulamada olmayan bir hatayı "bug" diye
raporlatır. Bu yüzden:

1. **Kenar davranışı koddaki ifadeden birebir yazılır.** Bir parametre ya da alan için "clamp 1..50", "default 20"
   gibi özetler yetmez; koddaki ifadenin şu girdilerdeki sonucu yazılır: verilmemiş, boş, `0`, negatif, tip dışı
   (ör. ondalık, metin), alt sınır, üst sınır, üst sınır + 1. Örnek: `Number(x) || 20` → `0` ve boş "verilmemiş"
   sayılır, 20'ye düşer; `Math.max(x, 1)` → negatif 1'e çekilir. Sonucu belirlenemeyen girdi için "doğrulanmadı" yazılır.
   Sayfalama/sıralama gibi ortak query parametreleri `system/conventions.md`'de aynı biçimde yazılır.
2. **Görünen metin ve etiketler panel başına, o panelin kaynağından okunur.** Bir panelde (ya da sunucu tarafında)
   gördüğün etiket/mesaj başka bir panel için varsayılmaz. Her panel kendi sözlüğünü, şablonunu ya da çeviri
   dosyasını kullanıyor olabilir. `glossary.md`'deki iş terimi ile ekranda görünen etiket ayrı şeylerdir.
3. **Tarayıcının kendi kısıtları kaydedilir.** `type="number"` + `step` yokluğu (varsayılan 1), `required`,
   `minlength`, `pattern` gibi HTML kısıtları formu sunucuya gitmeden durdurur; hata uygulama mesajı yerine
   tarayıcı balonuyla görünür. Ekran bloğunun Forms satırına yazılır.
4. **Çelişkiler sessizce çözülmez.** Doküman (gereksinim, README, ADR, yorum, ekrandaki ipucu metni, sabitler
   tablosu) ile kodun uyguladığı davranış farklıysa ikisi de yazılır ve madde işaretlenir:
   `Çelişki: <kaynak> "<kural>" diyor, kod (<dosya:fonksiyon>) <davranış> yapıyor.` İlgili `rules.md` /
   `validation.md` / `states.md` maddesinin altına konur ve `index.md`'de "Açık çelişkiler" listesine bağlanır.
   Hangisinin doğru olduğuna onboarding karar vermez — bu bir test/ürün kararıdır (bkz. test-standards §1 kural 5).
   Yenilemede test hub'ından gelen geri bildirim çelişkinin altına eklenir: "canlıda doğrulandı (<hub>, <tarih>)" ya
   da "canlıda üretilemedi" — ikincisinde kod yolu yeniden okunur ve iddia düzeltilir ya da koşulu daraltılır.
5. **"Doğrulandı" notunun dayanağı yazılır.** Koddan okunarak çıkarılan davranış "koddan"; çalıştırılarak denenen
   davranış "denendi" diye işaretlenir. Deneme yalnızca hedef projenin **geçici bir kopya veritabanında** (seed edilmiş,
   scratch klasöründe) ya da salt okunur isteklerle yapılır; paylaşılan test ortamında veri değiştiren istek ve repo
   içindeki veri dosyasına yazma yapılmaz.
6. **Kod içi tutarsızlıklar da çelişkidir.** Aynı kural bir yerde merkezi bir tabloyla (ör. durum geçiş tablosu,
   limit sabitleri) uygulanıp başka bir yolda atlanıyorsa (ör. bir uç noktası tabloyu kullanmıyor) bu da 4. kuralla
   yazılır.

#### Madde başlıkları kimliktir

`rules`, `endpoints`, `validation`, `events`, `workflows`, `permissions` dosyalarındaki ve `ui/` alan dosyalarındaki her
`## başlık`, `states.md`'deki her `` `a -> b` `` geçişi bir test maddesidir; test hub'ları senaryoları bunlara
`@kb:<kapsam>/<dosya>/<başlık-slug>` etiketiyle bağlar (bkz. `../_shared/tools/traceability.mjs`). Bu yüzden:
madde başına tek `##` başlık; başlık kısa (en fazla ~6 kelime, noktalama ile bitmez) ve kararlı (kural kodu ile başlamak iyi: `## R2 red gerekçesi`); bilgi tabanı
güncellenirken mevcut başlıklar yeniden adlandırılmaz (anlam değiştiyse yeni başlık açılır). Yasak geçişler "Illegal"
satırında `` `a -> b` `` olarak yazılır. Madde olmayan bölümlerin başlıkları şunlardan biriyle başlar: `Çelişki` /
`Çelişkiler`, `Notlar`, `Kaynak`, `Etiketler`, `Genel`, `Özet` (araç bunları madde saymaz). "Yeniden adlandırma yok"
kuralı bunlara da uygulanır: mevcut bir madde-dışı bölüm bu adlardan birini taşımıyorsa yenilemede adı değiştirilmez,
yeni madde-dışı içerik bu adlardan biriyle açılan bölüme yazılır.

#### Graph extraction — ilişkileri açıkça yaz

İyi:
```
Merchant
depends_on -> Upload Service

Merchant
publishes -> MerchantCreated

Merchant
owns -> MerchantRepository

MerchantController
calls -> MerchantService

MerchantService
writes -> Merchant Collection
```

Örtük ilişkiden kaçın — her ilişkiyi `<Node> <relationship> -> <Node>` formatında açıkça yaz.

#### Token optimization — hiçbir bilgi iki kez yazılmaz

Bir bilgiyi başka bir dosya zaten sahipleniyorsa, oraya referans ver, tekrar etme.

Kötü: her endpoint'in altında JWT authentication'ı tekrar açıklamak.
İyi: `Authentication: bkz. api/authentication.md`.

Kötü: aynı business rule'ı hem `endpoints.md`'de hem `workflows.md`'de tam metin olarak
tekrar yazmak.
İyi: kuralı sadece `rules.md`'de tanımla, diğer dosyalardan ona referans ver.

#### DO / DO NOT

DO NOT: kodu açıkla ❌ · syntax açıkla ❌ · her class'ı tek tek anlat ❌ · swagger'ı kopyala ❌ · dev
markdown dosyaları üret ❌

DO: özetle ✔ · terminolojiyi normalize et ✔ · tekrarı kaldır ✔ · ilişki kur ✔ · graph extraction için
optimize et ✔ · LLM retrieval için optimize et ✔

Her dosya ~500 token'ın altında olmalı (mümkünse). Prose yerine bullet kullan. Mimariyi/iş
davranışını etkilemeyen implementasyon detaylarından kaçın.

### 5. CLAUDE.md navigasyon notu

`CLAUDE.md` zaten varsa dokunma dışında sadece idempotent bir işaretli blok ekle/güncelle (yoksa bu
blok tek başına yeni `CLAUDE.md` olur):

```markdown
<!-- BEGIN ai-knowledge-base -->
## AI Knowledge Base
Architecture, domain, API, and workflow questions: start at `knowledge/index.md`.
Do not re-derive this from source unless the referenced file is missing or stale.
<!-- END ai-knowledge-base -->
```

İçerik tekrar edilmez — sadece işaret eder.

Repo ajan talimatlarını `AGENTS.md`'de tutuyorsa (ve `CLAUDE.md` yoksa ya da yalnızca `@AGENTS.md` içe aktarıyorsa)
blok `AGENTS.md`'ye yazılır; yeni bir `CLAUDE.md` açılmaz. İkisi de bağımsız içerik taşıyorsa blok ikisine de konur.

### 5.5 Güncellik kaydı

`knowledge/.meta.json` yazılır (yoksa oluşturulur, varsa güncellenir): `sourceCommit`, `sourceBranch`, `generated`,
`scope`, `domainIdRule` ve `domains` (domain başına commit). Biçim ve kullananlar: `../_shared/kb-freshness.md`.
Kısmi bir yenilemede `domains` içinde yalnızca yenilenen domain'lerin commit'i güncellenir; `sourceCommit` HEAD olur.
Dosya eski anahtarlarla (`kaynakCommit`, `domainler` …) yazılmışsa yeni anahtarlara çevrilerek yazılır. `index.md`
başlığındaki commit notu bu dosyayla aynı olur.

### 5.6 Yenileme (`knowledge/` zaten var)

Yenileme tüm repoyu yeniden analiz etmez; neyin bayatladığını ölçerek başlar:

1. `node <skills>/_shared/tools/kb-drift.mjs <repo> [--hub <hub> --project <ad>] --json <scratch>/kb-drift.json`
   (`../_shared/kb-freshness.md` → "Ölçüm aracı").
2. Kapsam: `stale` kapsamlar + `unmapped` dosyalar (yeni modül → yeni domain ya da mevcut domain'e ek). `check`
   kapsamların yalnızca `shared` dosyalarındaki değişiklik okunur; kapsamı etkilemiyorsa dokunulmaz.
3. Değişikliğin kendisi `git diff <domain commit'i>..HEAD -- <dosyalar>` ile okunur. `hints` varsa (birleşmiş koşular)
   her koşunun son planındaki "Stale referanslar" bölümü ve `kb-stale` geri bildirimleri okunur: bunlar dal
   birleşince bilgi tabanında neyin değişeceğini zaten listeler. İpucu doğrulanmadan yazılmaz; kaynak her zaman koddur.
4. Hub'daki kırmızılar bir çelişkiyi canlıda gösteriyorsa ("Kesinlik" kural 4) çelişkinin altına "canlıda doğrulandı
   (<hub> <senaryo>, <tarih>)" eklenir.
5. Adım 4'ün kuralları aynen geçerlidir: madde başlıkları yeniden adlandırılmaz, anlamı değişen madde için yeni başlık
   açılır, kapanan çelişki silinmez, "kapandı (<commit>)" diye işaretlenir (index'teki numaralar hub yorumlarında atıftır).
6. Sonda `kb-drift.mjs` yeniden çalıştırılır: yenilenen kapsamlar `current` olmalıdır.

### 6. Yazmadan önce onay

Üretilecek/güncellenecek dosyaların listesini (ve varsa önemli taslak içerik özetlerini) kullanıcıya
göster. Onay sonrası dosyaları yaz.

**İşçi modu** (`orchestrator` görev dosyası verdiyse; `../_shared/orchestration/contract.md`): Hedef repo görevin
`input.local_path`'idir. `plan` modunda 1–5.5. adımların analizi yapılır ama **hiçbir dosya yazılmaz**; bu adımdaki liste
ve özetler koşu klasöründe `kb-plan-v<N>.md`'ye yazılır, sonuç `awaiting-approval`. `apply` modunda önce
`node <skills>/_shared/tools/run-state.mjs check-approval <koşu dizini> --subject <approved_plan> --stage kb-refresh` geçmelidir
(geçmezse `failed`); sonra yalnızca listedeki dosyalar yazılır. Sonuç `done`, `summary`'de yeni `sourceCommit` ve
yenilenen domain'ler. Git işlemi yapılmaz kuralı aynen geçerlidir.

**Başsız yenileme** (yalnızca CI birleşme işi çağırır: `--headless --refresh --drift <kb-drift.json> --summary <dosya>`;
`../_shared/kb-freshness.md` → "Birleşmede yenileme"): 5.6 uygulanır, Adım 6'daki soru sorulmaz ve dosyalar yazılır,
çünkü onay, işin hedef repoda açtığı yenileme MR'ının birleştirilmesidir. Kapsam `kb-drift.json`'daki `stale`
kapsamlar ve `unmapped` dosyalarla sınırlıdır; dışına çıkılmaz. `--summary` dosyasına (hedef reponun dışında) MR
açıklaması yazılır: yenilenen kapsamlar, eklenen / değişen madde başlıkları, yeni ve kapanan çelişkiler, okunan
ipuçları, doğrulanamayan noktalar. Güvenlik içeriği kuralı (Adım 3) aynen geçerlidir. Git işlemini iş yapar, skill yapmaz.

## Final goal

Bu knowledge base, başka bir AI assistant'ın proje kaynağını okumadan mimari/domain/API/workflow/
dependency/business sorularını cevaplayabilmesini sağlamalı.