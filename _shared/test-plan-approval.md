# Ortak Prosedür: Test Planı Onayı → Kullanıcı Case Ekleme → Son Onay → Yazma → Çalıştırma

`<skills>` = bu dosyanın bulunduğu `_shared/` klasörünün bir üstü (install.sh ile `~/.claude/skills`, plugin olarak kurulduysa plugin kökü).

`feature-test` ve `project-test` skill'leri tarafından ortak kullanılır — bu dosyanın kendisi bir skill değildir, sadece referans alınan bir prosedürdür. Çağıran skill bu akışı kendi bağlamıyla (bir Jira ticket'ın diff'i, ya da bir domain/proje kapsamı) doldurup uygular.

**Bu akışta iki ayrı, atlanamaz insan onay noktası vardır (A ve C). Kullanıcı kendi case'ini eklemiş olsa bile C adımı atlanmaz.**

**`test-standards.md` bu akışın her adımında bağlayıcıdır — A adımına geçmeden önce oku.** Senaryo türetme (§1), katman seçimi (§2), Gherkin stili (§3), endpoint minimumları (§4.1), test verisi izolasyonu (§7), tag standardı (§9) ve başarısızlık sınıflandırması (§10) oradan gelir. Bir kural gerekçeli olarak çiğnenecekse sebebi A adımında açıkça yazılır ve kullanıcı onayına sunulur; sessizce atlanmaz.

## İşçi modu (orkestratör görev dosyası verdiyse)

Skill `orchestrator`'ün görev dosyasıyla çalışıyorsa (`orchestration/contract.md` → "İşçi modu kuralları") A–E adımları
iki göreve bölünür. **İki onay noktası işçi modunda da atlanmaz;** yalnızca kime sorulduğu değişir: soruyu orkestratör
sorar, onayı `runs/<koşu>/approvals.jsonl`'a araç yazar.

- **`plan` modu (A):** Planı A'daki markdown biçiminde, eksiksiz olarak koşu klasöründe yeni bir dosyaya yaz:
  `plan-v<N>.md` (N = klasördeki en büyük sürüm + 1). Görevin `input`'unda `change`, `extra_scenarios` (B:
  `@kullanici-eklentisi` ile eklenir) ya da `decisions` varsa bir önceki planı bunlara göre güncelle. B ve C soruları
  sorulmaz. Plan bölünmesi gerekiyorsa (A → "Kapsam çok genişse parçala") yalnızca ilk parçayı yaz, kalanları `summary`'de
  say. Sonuç: `awaiting-approval`, `outputs.plan`.
- **`apply` modu (D, E):** Önce onayı doğrula; geçersizse hiçbir şey yazmadan `failed`:
  ```bash
  node <skills>/_shared/tools/run-state.mjs check-approval <koşu dizini> --subject <approved_plan> --stage approval2
  ```
  Sonra D ve E yalnızca onaylı plandaki senaryolarla yapılır. Farklar:
  - D'deki pano adımı yapılmaz (yayın orkestratörde, insan onayından sonra).
  - E'deki "üretilen kodun kendi hatası" en çok `limits.fix_rounds` tur düzeltilir; düzelmeyen → `red`
    geri bildirimi.
  - E'deki assertion başarısızlığında durup sorulmaz: her biri için `assertion` geri bildirimi (senaryo, adım,
    beklenen, gelen, `kaynak` = beklentinin KB dosyası) yazılır, sonuç `needs-human`. Retry'da geçen test → `red`,
    detay `flaky`.
  - `outputs.results` (results.json yolu) ve `outputs.written_scenarios` (bu görevde yazılan ya da değiştirilen
    senaryo kimlikleri) zorunludur; orkestratör kırmızıları bu listeyle yönlendirir.
  - Kırmızı yoksa ya da yalnızca bilinen hatalara bağlı kırmızı varsa `done`.

## A. Taslak planı sun — ONAY 1

Senaryolar **`test-standards.md` §1'deki knowledge base → senaryo haritasına göre türetilir.** Kapsamdaki her domain için var olan tüm knowledge dosyaları okunur; §1'in kontrol listesi karşılanmadan plan sunulmaz. Her senaryo için katman kararı (API/UI) §2'ye göre verilir ve zorunlu tag'ler (§9) plan taslağında görünür.

**Otomasyon kararı bu adımda verilir (`test-standards.md` §2.2).** Her senaryonun üstünde `# Otomasyon: otomatik | manuel — <tek satır gerekçe>` satırı bulunur. Otomasyonun değer katmadığı senaryolar `@manual` olarak önerilir: yalnızca sunucu tarafı değişiklik + mock'lu UI testi, değişmemiş genel mekanizmanın tekrarı, canlı veri, tek seferlik kabul kontrolü. Gerekirse plana geliştiriciye birim testi önerisi eklenir. Manuel senaryolar plandan çıkarılmaz; tetikleme adımı ve somut beklenen sonuçla tam Gherkin olarak yazılır. Ticket'ta otomatikleştirmeye değer senaryo yoksa planın başında bu açıkça söylenir.

Kullanıcıya markdown bir özet göster (çağıran skill kendi bağlamına göre başlığı doldurur — "Diff Özeti — TICKET_ID" ya da "Kapsam — proje/domain(ler)"):

```markdown
## <Bağlam Başlığı>
- Değişen/kapsanan dosyalar veya domain'ler: ...
- Etkilenen domain/endpoint'ler: <id> (<domain>) — hub'da bu domaine ait mevcut senaryo: <path> / yok
- Hedef repoda zaten test edilmiş (varsa): <dosya/test adı>
- Bilgi tabanı: <güncel (hash) | N commit geride — kapsamı etkileyen değişiklikler: domain → dosyalar> (bkz. `kb-freshness.md`)
- Stale referanslar (varsa, sadece bilgi amaçlı — knowledge base'e yazılmayacak): <not>
- Kapsanmayan knowledge maddeleri (varsa, gerekçesiyle — bkz. test-standards.md §1 → Kurallar, madde 1): <not>
- Dış bağımlılık / izolasyon stratejisi (varsa, bkz. §8): <not>
- **Risk: <Düşük / Orta / Yüksek>** — <gerekçe: örn. "payment/auth domain'i etkileniyor", "N endpoint etkileniyor", "state machine'de yeni bir transition var", "breaking change (mevcut bir endpoint'in response şekli değişti)">

## Önerilen Test Planı (Gherkin)

### YENİ — <domain/endpoint id> (<neden>)
\`\`\`gherkin
Feature: <domain adı>

  @domain:<domain> @layer:<api|ui> @risk:<low|medium|high> [@ticket:<ID>] [@smoke]
  Scenario: <senaryo adı>
    Given <ön koşul>
    When <aksiyon>
    Then <beklenen sonuç>
\`\`\`

### GÜNCELLE — <hub'daki mevcut .feature dosyası> (<ne değişmeli>)
\`\`\`gherkin
  @domain:<domain> @layer:<api|ui> @risk:<low|medium|high>
  Scenario: <değişecek/eklenecek senaryo>
    Given ...
    When ...
    Then ...
\`\`\`

### DEĞİŞİKLİK GEREKMEZ — <domain/endpoint id> (<neden>)
```

Hub'daki mevcut `.feature` dosyalarını (`ls <hub>/<test_dir>/features/`) tarayarak "mevcut senaryo" sütununu doldur. Yeni bir projede scaffold henüz `tests/` (eski plain-Playwright) konvansiyonundaysa, bu adım o konvansiyona göre normal Playwright test bullet'ları üretir — Gherkin yalnızca `features/`+`steps/` konvansiyonuyla bootstrap edilmiş (yeni) projelerde kullanılır.

**Risk seviyesi nasıl belirlenir:** çağıran skill'in coverage/etki analizi adımından (feature-test Adım 6, project-test Adım 4) çıkan sinyalleri birleştir — auth/payment gibi kritik bir domain mi etkileniyor, kaç endpoint/entity etkileniyor, `states.md`'de yeni/değişen bir transition var mı, mevcut bir endpoint'in mevcut davranışı değişiyor mu (breaking change). Tek bir kriter bile "Yüksek" için yeterlidir; hiçbiri yoksa "Düşük". Bu bir kesin skor değil, kullanıcının onay verirken dikkatini nereye yoğunlaştıracağını gösteren bir işaret.

Belirlenen risk seviyesi senaryolara `@risk:` tag'i olarak yazılır ve bir sonuç doğurur: **`@risk:high` olan her domainde en az bir negatif/red-case senaryosu bulunmalıdır** (bkz. `test-standards.md` §9). Yalnızca happy path içeren yüksek riskli bir plan eksik sayılır.

**Kapsam çok genişse parçala:** plan 40 senaryo bloğunu (Outline örnekleri açılmadan sayılır) veya 5 domaini aşıyorsa tek seferde sunma — onay adımı okunamayacak kadar uzadığında insan kontrolü işlevini kaybeder. Domain bazında (ya da risk sırasına göre) böl, her parça için ayrı bir A→C turu yap. Bölme yapıldıysa kullanıcıya kaç parça olduğunu ve o an hangi parçada olunduğunu söyle.

Kullanıcı bu aşamada AI'ın önerdiği senaryolarda değişiklik isteyebilir (ekle/çıkar/Given-When-Then düzenle) — güncellenmiş planı tekrar burada (A) göster, netleşene kadar döngü.

### A.1 Plan denetimi (kullanıcıya göstermeden önce)

Plan kullanıcıya gösterilmeden önce bağımsız bir denetçiden geçer (`<skills>/plan-auditor/SKILL.md`).

1. **Plan dosyaya yazılır:** `<hub>/runs/<koşu>/plan-v<N>.md`.
   - `<koşu>` = ticket kimliği ya da `<proje>-<kapsam>`, ör. `twenty-record-crud`.
   - Orkestratörlü koşuda klasör zaten vardır.
2. **Denetçi yeni bir alt ajan olarak başlatılır** (Agent aracı, genel amaçlı). Planı yazanın sohbetini görmez.
   İstem:
   > `plan-auditor` skill'ini yükle (yüklenemezse `<skills>/plan-auditor/SKILL.md`'yi oku) ve uygula.
   > Girdi: `target: plan`, `plan: <plan dosyasının mutlak yolu>`, `project: <proje>`, `round: <1|2>`,
   > [`previous_audit: <önceki rapor>`]. Hub: `<hub mutlak yolu>`. Hiçbir dosyayı değiştirme; yalnızca raporu yaz.
   > Son mesajında rapor yolunu ve "kritik a · önemli b · küçük c" satırını ver.
3. **Yazar her bulguya yanıt verir.**
   - Planı düzeltir ve planın sonuna `## Denetim yanıtları` tablosunu ekler: `| # | Yanıt | Nerede / gerekçe |`.
   - Yanıt değerleri: `düzeltildi`, `gerekçeyle bırakıldı`, `itiraz`.
   - Kritik bulgu "bırakıldı" olamaz; yazar katılmıyorsa `itiraz` yazar ve kararı kullanıcı verir.
4. **Kritik bulgu kaldıysa 2. tur** yapılır: düzeltilmiş plan `plan-v<N+1>.md` olarak yazılır, yeni bir denetçi
   `previous_audit` ile başlatılır. **En fazla 2 tur.** Sonra hâlâ açık kritik bulgu (ya da `itiraz`) varsa plan, bunlar
   en üstte işaretlenmiş olarak kullanıcıya gider.
5. **Kullanıcıya gösterilenler:**
   - Son plan.
   - Denetim özeti: tur sayısı; kritik, önemli ve küçük bulgu sayısı; KB kapsamı; açık kalan ve itiraz edilen bulgular.
   - Raporun yolu.
   - Harcama (denetçi alt ajanının token ve süresi).

   Onay 1 ve Onay 2 değişmez. **Denetçi onay vermez; onayın yerine geçmez.**
6. Kullanıcı A'da ya da B'de planı değiştirirse yeni bir denetim turu **yapılmaz**. Değişiklik kullanıcının kendi
   kararıdır. B'de eklenen `@kullanici-eklentisi` senaryoları denetlenmez.
7. **İşçi modunda** bu adımı yazar yapmaz; orkestratör denetçiyi ayrı bir işçi olarak çağırır (`orchestration/policy.md` → R20).

## B. Kullanıcının kendi case'lerini ekleme fırsatı

A onaylandıktan sonra sor: **"Eklemek istediğin kendi test case'in var mı?"**

- **Hayır** → doğrudan C'ye geç.
- **Evet** →
  1. Kullanıcıdan senaryo(lar)ı iste: hangi `.feature` dosyasına/domain'e ait olduğu, ve içerik (serbest formatta anlatabilir — sen bunu düzgün bir Gherkin `Scenario` bloğuna çevir; hazır Gherkin yapıştırırsa olduğu gibi kullan).
  2. Kullanıcı case'ini ilgili planın altına ekle; kaynağını ayırt etmek için senaryonun üstüne `@kullanici-eklentisi` tag'i koy. Zorunlu tag'ler (`@domain`, `@layer`, `@risk`) kullanıcı case'lerinde de eksiksiz olmalıdır — kullanıcı belirtmediyse sen tamamla.
  3. Kullanıcının case'i `test-standards.md`'deki bir kurala aykırıysa (ör. API'ya ait bir validasyon senaryosunu UI'dan istemesi, ya da stabil locator olmayan bir ekran) bunu **not düş ve gerekçesini söyle, ama reddetme** — nihai karar kullanıcınındır.
  4. "Başka eklemek istediğin var mı?" diye tekrar sor, kullanıcı "yok" diyene kadar bu adımda kal.

## C. Birleşik/son planı tekrar sun — ONAY 2 (ZORUNLU, ATLANAMAZ)

AI önerisi + kullanıcı eklentileri + B'de yapılan tüm düzenlemelerin **tamamını** içeren güncel planı eksiksiz olarak tekrar göster (A'daki aynı markdown formatında, kullanıcı eklentileri kendi işaretiyle görünür şekilde). Kullanıcıdan açık onay iste.

**Onaysız hiçbir senaryo/test kodu yazılmaz veya çalıştırılmaz — kullanıcı kendi case'ini yazdırmış olsa bile bu adım atlanmaz.**

## D. Onay sonrası: senaryoları hub'da yaz/güncelle

Kod yazılırken `test-standards.md` §3 (Gherkin), §4 (API), §5 (UI), §6 (event/async), §7 (test verisi) ve §8 (dış bağımlılık) geçerlidir.

- `.feature` dosyaları **yalnızca** `<hub>/<test_dir>/features/` altına yazılır/güncellenir — hedef projenin reposuna asla dokunulmaz. Dosya adı domain/endpoint id'sini yansıtır (ör. `product-management.feature`) ki bir sonraki çalıştırmada A'daki tarama bu senaryoyu bulabilsin. Bir domain çok büyüdüyse `features/<domain>/<capability>.feature` alt kırılımı kullanılabilir.
- Step definition'ları `<hub>/<test_dir>/steps/` altına yazılır. **Önce mevcut step dosyalarını oku** — aynı Given/When/Then başka bir domain'de zaten tanımlıysa (ör. login akışı gibi paylaşılan bir ön koşul) onu tekrar tanımlama, import/reuse et; `playwright-bdd`'de step tanımları global registry'de tutulur, aynı metinle iki kez tanımlamak hataya yol açar.
- **Semantik duplikasyona da dikkat et:** "giriş yapmış kullanıcı" / "login olmuş kullanıcı" / "yetkili kullanıcı" aynı şeyi anlatıyorsa üç ayrı step yazma. Paylaşılan ön koşullar `steps/common.steps.ts`'te toplanır; mümkünse yeni step yazmak yerine mevcut step parametrelendirilir. Terminoloji hedef projenin `knowledge/system/glossary.md`'sinden alınır (bkz. `test-standards.md` §3).
- **Step'ler ince tutulur** — locator ve HTTP çağrısı step'in içine yazılmaz, `lib/pages/`, `lib/components/` ve `lib/services/` (API servisleri, `test-standards.md` §4.5) altındaki sınıflara delege edilir; bunlara `lib/fixtures.ts` üzerinden erişilir (bkz. `scaffold-bootstrap.md`).
- **Her senaryo kendi verisini yaratır ve temizler** (`test-standards.md` §7). Sabit/paylaşılan kayıt kullanılmaz, unique alanlar run-scoped üretilir. Temizlenemeyen bir veri varsa senaryoda yorum olarak ve plana not olarak belirtilir.
- Hub'daki `README.md`/mevcut `.feature`+step dosyalarındaki konvansiyonlara uy (isimlendirme, klasör yapısı, dil tutarlılığı — senaryo dili `projects.yaml`'daki `scenario_language` alanından okunur ve o proje için sabittir).
- Hedef projenin knowledge base'ine (yeni `knowledge/**` ya da eski `knowledge-graph.yaml`) **hiçbir yazma yapılmaz** — test-to-endpoint izlenebilirliği tamamen hub tarafında kalır.
- **Dış bağımlılıklar `test-standards.md` §8'e göre izole edilir.** Ücretli/hassas 3rd-party servisler asla canlı çağrılmaz. İzolasyon yöntemi katmana göre değişir: UI'da `page.route` ile mock kurulabilir; **API testinde `page.route` çalışmaz** (çağrıyı backend sunucu tarafında yapar) — sandbox credential, backend stub modu veya ayrı bir mock servisi kullanılır, hiçbiri yoksa senaryo `@manual` ile işaretlenip otomasyon dışı bırakılır.

**İzlenebilirlik:** Bilgi tabanı maddesinden türetilen her senaryo `@kb:<kimlik>` etiketi alır (test-standards §9); C'de onaylanan "kapsanmadı + gerekçe" maddeleri `<test_dir>/kb-out-of-scope.json`'a eklenir (var olan gerekçeler silinmez).

**Test panosu:** Yazma bittikten sonra senaryolar bir test panosu artifact'ına aktarılır: project-test için hub panosu, feature-test için ticket panosu. Pano zaten varsa aynı URL'de güncellenir. Ayrıntı için bkz. `test-board.md`. Artifact araçları yoksa pano adımı atlanır, sonuçlar terminalde özetlenir (`test-board.md` → "Pano oluşturulamıyorsa").

### D.1 Kod denetimi (koşudan önce)

Kod yazıldıktan sonra, E'den önce aynı denetçi kısa bir kod denetimi yapar (`plan-auditor` → "Kod denetimi").
- Girdi: `target: code`, onaylı plan ve bu koşuda yazılan ya da değişen dosyaların listesi.
- Rapor: `runs/<koşu>/audit-code-v<N>.md`.
- **Kritik bulgu** (doğrulamasız Then, yalnızca durum koduna bakan Then, testi etkisizleştiren mock) üretilen kodun
  hatasıdır ve E'den önce düzeltilir. Bunun için ayrıca onay alınmaz, çünkü senaryo metni değişmez.
- Düzeltme senaryo metnini değiştirmeyi gerektiriyorsa kullanıcıya sorulur.
- Tek tur yapılır; ikinci denetim yapılmaz. Rapor özeti E'deki koşu raporuna eklenir.

## E. Senaryoları hub'da çalıştır ve raporla

```bash
cd <hub>/<test_dir> && npm test
```

(`npm test` = `bddgen && playwright test` — `bddgen`'in atlanmaması için script üzerinden çalıştırılır. Eski plain-Playwright konvansiyonuyla bootstrap edilmiş projelerde `bddgen` adımı yoktur. Auth setup projesi varsa otomatik olarak önce o çalışır — bkz. `scaffold-bootstrap.md`.)

**Tekrar çalıştırılabilirlik kontrolü:** yeni senaryo üretilen her çalıştırmada suite **arka arkaya iki kez** koşulur. İkinci koşuda kırılan bir senaryo izole değildir (`test-standards.md` §7) ve "tamam" sayılmaz — sebebi bulunup düzeltilir.

Pass/fail özetini ve HTML report path'ini (`playwright-report/index.html`, hub içinde) kullanıcıya sun. Koşu sonucu test panosuna işlenir (`test-board.md` E akışı); panoda her senaryonun adımları ✓ / ✗ / koşmadı olarak işaretlenir. Senaryo başına ekran görüntüsü (`PW_SCREENSHOT=on`) panoya yüklenip kartında gösterilir; elle/ajan destekli koşulan manuel senaryoların sonucu da aynı koşuya yazılır. İstekle tetiklenen senaryolarda sonuca tekrar çalıştırılabilir curl eklenir (`test-board.md` E-5). Sonuçlar yayınlanmadan (pano, Jira) önce kullanıcıya sorulur.

**Başarısız testlerde `test-standards.md` §10'daki sınıflandırma uygulanır:**

- **Üretilen kodun kendi hatası** (derleme hatası, tanımsız step, yanlış locator/fixture, hatalı veri kurulumu) → düzelt ve tekrar çalıştır, sonucu raporla. Bunun için ayrıca onay istenmez.
- **Assertion başarısızlığı** (beklenen davranış gerçekleşmedi) → **dur ve kullanıcıya sor.** Hangi adımın (Given/When/Then) kırıldığını, beklenen ve gerçekleşen değeri, ve beklentinin hangi knowledge dosyasından türetildiğini (ör. `rules.md#customer-verified`) özetle. Bu üç ihtimalden biridir: gerçek bir bug, hatalı bir beklenti, ya da stale knowledge base — ayrımı yapmak insan kararıdır.
- **Retry'da geçen test** → flaky olarak raporla (`test-standards.md` §11). Retry sayısı artırılmaz.

Kırık çoksa sınıflamayı elle yapma: `node <skills>/_shared/tools/classify-failures.mjs <test_dir>/reports/results.json`
kırıkları sınıf ve ortak locator'a göre gruplar. Bu akışta yeni yazılan kodun hatası burada düzeltilir; **önceden
yeşil olan** testler uygulamadaki bir UI değişikliğiyle kırıldıysa onarım `test-heal` skill'inin işidir (kanıtla,
onayla, sessiz yeşilleri de tarayarak).

**MUTLAK YASAK:** testi yeşile boyamak için assertion gevşetilmez, silinmez, `expect` yumuşatılmaz, senaryo `skip`'lenmez. Kırmızı bir test susturulacak bir gürültü değil, bir sinyaldir.