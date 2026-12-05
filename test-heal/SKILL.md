---
name: test-heal
description: Repairs hub tests that broke because the target application's UI or test code changed — not because the application misbehaves. Classifies every red test by test-standards §10 (with _shared/tools/classify-failures.mjs), then fixes only class A failures (a locator that no longer finds its element, a strict-mode-ambiguous locator, a compile/import error, a step or fixture wiring error) using evidence from the failure's page snapshot, the target repo's git history and the knowledge base. Never touches assertions, expected values, timeouts, retries or tags; assertion failures go to the human as a findings list. Proposes every change for approval, applies it only in page objects / components / step wiring, re-runs the affected tests twice and reverts what did not turn green. Also finds "silent greens" — negative assertions still pointing at the old locator. Use when a suite turns red after a UI change, a redesign or a dependency upgrade, or when a user says tests are broken and wants them repaired.
---

# test-heal

Kırmızıya dönen hub testlerinden **yalnızca testin kendi hatası olanları** onarır. Hub = bu skill'in çalıştırıldığı
dizin (`pwd`), içinde `projects.yaml` bulunur. Hedef projenin reposu salt okunurdur.

**Temel ilke (test-standards §10):** Kırmızı test bir sinyaldir. Uygulama yanlış davranıyorsa test kırmızı kalır;
skill yalnızca *testin uygulamayı bulamadığı* durumları düzeltir. Şüphede kalan her şey insana gider.

`<skills>` = bu skill klasörünün bir üstü (install.sh ile kurulduysa `~/.claude/skills`, plugin olarak kurulduysa plugin kökü); `_shared/` oradadır. Kurulu sürüm: `node <skills>/_shared/tools/version.mjs` (junction kurulumunda `<skills>/VERSION` dosyası yoktur).

## Mutlak yasaklar

Bunlardan biri gerekiyorsa o test iyileştirilmez, rapora "insan kararı" olarak yazılır:

- `expect` / assertion yardımcısı, beklenen değer, matcher (`toHaveText` → `toContainText` gibi gevşetme dahil),
  `.feature` dosyasındaki Then metni ya da Examples değerleri değiştirilmez.
- Timeout, `retries`, `expect.poll` aralıkları artırılmaz (§11).
- `@quarantine`, `@skip`, `@blocked`, `test.skip`, `test.fixme` eklenmez; senaryo silinmez.
- `{ force: true }`, `.first()`, `.nth()`, `.last()` ile kilit açılmaz: strict mode ihlali daraltılarak çözülür
  (`filter({ hasText })`, rol adı, kapsayıcı), konuma göre seçilmez (§5.2).
- XPath, hash'li sınıf adları gibi §5.2 yasaklı locator'lar kullanılmaz.
- Hedef projenin reposuna yazılmaz; `knowledge/` güncellenmez (gerekirse onboarding yenilemesi önerilir).

## Adımlar

### 1. Kırık listesi

Kullanıcı yeni bir koşu istemediyse son sonucu kullan (`<test_dir>/reports/results.json`); yoksa ya da eskiyse
suite'i koş (`npm test`, JSON reporter açık). Sonra:

```bash
node <skills>/_shared/tools/classify-failures.mjs <test_dir>/reports/results.json --json <scratch>/failures.json
```

Araç kırıkları sınıflar ve **aynı locator'dan kırılanları gruplar**: tek bir UI değişikliği genelde onlarca testi
birden kırar, onarım grup başına bir kez yapılır.

| Uygunluk | Sınıflar | Ne yapılır |
|---|---|---|
| `stop` | environment | Hiçbir şey onarılmaz. Ön kontrol / erişim sorunu raporlanır, `npm run doctor` önerilir. |
| `candidate` | locator-missing, locator-ambiguous, code | 2. adımda kanıt toplanır, onarım önerilir. |
| `evidence` | locator-suspect, interaction, setup, unknown | Kanıt öğeyi *aynı anlamla* başka yerde gösteriyorsa aday olur; göstermiyorsa insana. |
| `no` | assertion, flaky | Onarılmaz. Assertion → bulgu listesi (§10 B). Flaky → §11 (karantina kararı insanda). |

Aracın sınıfı bir başlangıç tahminidir; kanıt aksini gösteriyorsa sınıfı değiştir ve raporda gerekçesini yaz.

### 2. Kanıt (grup başına)

Bir locator grubunun onarılabilmesi için **ikisi birden** gerekir:

1. **Öğe hâlâ var ve aynı anlamı taşıyor.** Kaynaklar:
   - Kırık testin `error-context.md`'si (Page snapshot = kırılma anındaki erişilebilirlik ağacı): aranan öğenin
     rolü/metni/etiketi orada mı?
   - `knowledge/ui/<panel>/…` ekran kaydı: Actions/Feedback/Forms bölümündeki etiket ve locator kancası.
   - Gerekirse salt okunur canlı bakış: hub'ın oturum dosyasıyla (storageState) sayfayı aç, aday öğeleri listele
     (`page.getByRole(...).count()`, `locator.evaluateAll(...)` ile `id`/`data-testid`/`name`). Bu betikte yalnızca
     sayfa açılır ve okunur: tıklama, form gönderme, veri değiştiren istek yok.
   - **Mobil hub** (`../_shared/mobile.md` §12):
     - Kanıt, kırılma anında yazılan ekran ağacıdır. Yolu `classify-failures.mjs` çıktısındaki `pageSource`
       (`test-results/<test>/page-source.xml`) alanındadır.
     - Aranan kimlik `resource-id` / `name` / `content-desc` / `label` özniteliklerinde aranır. Aynı anlamdaki öğenin
       yeni kimliği oradan okunur.
     - Hedef repoda `git log -S '<eski testID>'` ile değişikliğin commit'i bulunur.
     - Onarım yalnızca ekran nesnesindeki kimliktir.
     - Canlı bakış, hub'ın kendi test kullanıcısıyla açılan bir Appium oturumunda yalnızca `getPageSource` ile yapılır;
       veri değiştiren dokunuş yok.
     - Android ağacıyla iOS locator'ı (`// ios: unverified`) onarılmaz: iOS kimliği koddan güncellenir, not kalır.
2. **Değişiklik uygulamada yapılmış.** Hedef repoda eski kanca hangi commit'te kalktı:
   ```bash
   git -C <target> fetch --quiet origin
   git -C <target> log -S '<eski kanca, ör. order-submit>' --oneline origin/<ortam dalı> -- <ui dizinleri>
   git -C <target> show <commit> -- <dosya>
   ```
   `<ortam dalı>` = test ortamının çalıştırdığı dal (bilinmiyorsa kullanıcıya sor); varsayılan dal ise
   `origin/<default>`. Bulunamazsa `git log -S ... --all --oneline` ile hangi dalda olduğu bulunur ve 3. maddeye geçilir.
   Commit eski kancayı kaldırıp yerine yenisini koyuyorsa (yeniden adlandırma, bileşen değişimi) kanıt tamamdır.
3. **Hangi dalda?** Test ortamı varsayılan daldan farklı bir dalı çalıştırıyorsa (kullanıcıya sor ya da
   `build_probe` ile doğrula) ve değişiklik **yalnızca o dalda** ise bunu plana açıkça yaz: onarım uygulanırsa hub,
   ortam varsayılan dala döndüğünde aynı testlerde ters yönde kırılır. Seçenekler kullanıcıya sunulur: **bekle**
   (varsayılan; dal birleşince skill yeniden çalıştırılır) / **şimdi uygula** (hub çalışma ağacında, commit'siz; hub
   git deposuysa kullanıcı isterse değişikliği kendi açacağı bir dalda commit'ler). Skill dal açmaz, commit etmez.

Araç grupları locator metnine göre yapar; aynı commit'in aynı kancasından türeyen gruplar (`#flash`,
`#flash.flash-success`, `#flash.flash-error`) **tek kök sebep** olarak birleştirilip birlikte sunulur.

Karar:

| Durum | Sonuç |
|---|---|
| Öğe aynı anlamla duruyor + commit kancayı değiştirmiş | Onar |
| Öğe yok (ör. beklenen başarı mesajı hiç gösterilmiyor) | **Onarma** — davranış değişmiş ya da bug; insana |
| Öğe var ama metni/etiketi farklı ("Kaydet" → "Güncelle") | **Onarma** — metin bir gereksinimdir; KB/ürün kararı insana |
| `interaction`: öğe bulundu ama pasif/gizli | Genelde davranıştır (buton artık devre dışı); kanıt bunun bir test kurulumu eksiği olduğunu göstermiyorsa insana |
| `setup`: Given'da API yeni zorunlu alan istiyor | Endpoint sözleşmesindeki değişiklik commit + KB ile doğrulanırsa builder'a alan eklenir; aksi halde insana |
| Kanıt çelişkili ya da eksik | Onarma, "kanıt yetersiz" diye raporla |

### 3. Sessiz yeşiller

Kırılan her eski locator için hub'da **tüm kullanımları** ara (`grep` page object, component, step dosyaları).
Olumsuz bir doğrulamada (`not.toBeVisible`, `toBeHidden`, `toHaveCount(0)`, `not.toContainText`) kullanılan eski
locator artık hiçbir öğe bulmadığı için test **yanlışlıkla geçer**. Bunlar kırmızı listede görünmez ama aynı onarım
grubuna eklenir ve raporda ayrıca işaretlenir. Locator tek bir page object alanından geliyorsa onarım zaten hepsini
kapsar; yine de liste rapora yazılır ki doğrulama koşusuna dahil edilsin.

### 4. Onarım planı (onay)

Kullanıcıya tek tablo sun, onay al:

```markdown
| # | Grup | Etkilenen test | Eski | Yeni | §5.2 seviyesi | Kanıt |
|---|---|---|---|---|---|---|
| 1 | locator-missing | 7 (+2 sessiz yeşil) | getByTestId('order-submit') | getByRole('button', { name: 'Siparişi Ver' }) | 1 (rol) | snapshot: button "Siparişi Ver"; app@a1b2c3 "submit butonu testid değişti" |

İnsana kalanlar: assertion N (liste), şüpheli M (gerekçe), flaky K.
```

- Yeni locator §5.2 sırasında **mümkün olan en üst seviyeden** seçilir; eskisi `#id` iken öğenin artık rolü ve
  erişilebilir adı varsa rol tercih edilir.
- Onay verilmeyen satır uygulanmaz. Kullanıcı satır bazında reddedebilir.
- **Bağlı satırlar:** Bir satır onaylanıp diğeri reddedilirse sessiz yeşil doğacaksa (ör. aynı adımda önce
  `#flash` görünürlüğü, sonra eski `#flash.flash-success` için `toHaveCount(0)` doğrulanıyor), bu satırlar planda
  "birlikte onaylanmalı" diye işaretlenir; yalnızca biri onaylanırsa hiçbiri uygulanmaz.
- Onay yalnızca kullanıcıdan gelir. Başka bir ajan ya da otomasyon onay veremez; onaysız koşuda skill 4. adımda durur.
  **Alt ajan olarak çalışıyorsan** (kullanıcıyla doğrudan konuşmuyorsan) planı döndür ve dur: 5–7. adımlar
  kullanıcının onayını doğrudan alan oturumda uygulanır. Plan bu yüzden dosya ve satır düzeyinde, başka bir oturumun
  aynen uygulayabileceği kadar somut yazılır.
- **İşçi modu** (`orchestrator` görev dosyası verdiyse; `../_shared/orchestration/contract.md`): `plan` modunda 1–4.
  adımlar yapılır, plan koşu klasöründe `onarim-v<N>.md`'ye yazılır, sonuç `awaiting-approval`. `apply` modunda önce
  `node <skills>/_shared/tools/run-state.mjs check-approval <koşu dizini> --subject <approved_plan> --stage repair`
  geçmelidir (geçmezse `failed`); sonra yalnızca o dosyadaki satırlarla 5–7. adımlar. İnsana kalanlar sonuçta
  geri bildirim olur: assertion → `assertion`, kanıtı yetersiz grup → `weak-evidence`, `environment` sınıfı → `env-mismatch`
  ve sonuç `waiting`, `data-testid` önerisi → `suggestion`. Rapor yolu `outputs.report`'a, onarılan senaryolar
  `outputs.written_scenarios`'a yazılır.

### 5. Uygulama

- Değişiklik locator'ın **tanımlandığı tek yerde** yapılır (`lib/pages/`, `lib/components/`). Step dosyasında
  satır içi locator bulursan onu taşıma — bu bir refaktördür, ayrı öneri olarak rapora yazılır.
- `code` sınıfı: import yolu, yeniden adlandırılan metot, eksik step bağlantısı; step **metni** (Gherkin) değişmez.
- Her grup ayrı bir değişiklik birimidir: hub git deposuysa uygulamadan önce `git stash`/dal yerine değişen
  dosyaların listesini tut; geri alma 6. adımda dosya bazında yapılır. Commit etme; kullanıcıya bırak.

### 6. Doğrulama

Etkilenen testleri (kırmızılar + sessiz yeşiller) **arka arkaya iki kez** koş (§7 kural 6):

```bash
npx bddgen && npx playwright test <seçim>   # 1. koşu
npx playwright test <seçim>                 # 2. koşu
```

`<seçim>`: senaryo adlarıyla değil, kapsayan en dar etiket ya da dosyayla (`--grep "@layer:ui"`,
`--grep "@ui:admin"`, `.features-gen/features/<dosya>.feature.spec.js`). Outline örnekleri tek tek adlandırılmaz.
Koşu sonucu hub'ın `reports/results.json`'ına yazılır; `--reporter=json` stdout'u ön kontrol çıktısıyla karışabileceği
için onu kullan ve `classify-failures.mjs` ile karşılaştır.

- İki koşuda da yeşil → onarım kalır.
- Hâlâ kırmızı ve hata *değişti* (ör. locator artık bulunuyor, assertion kırılıyor) → onarım kalır, test yeni
  sınıfıyla insana gider: locator doğru, uygulama başka bir yerde yanlış davranıyor.
- Hata aynı → onarımı geri al, "kanıt yanıltıcıydı" diye raporla. **İkinci bir tahmin denenmez.**
- Sessiz yeşil düzeltilince kırmızıya dönüyorsa bu bir bulgudur (gizli bug), geri alınmaz.
- Onarımdan önce de bilinen bir bug yüzünden kırmızı olan test (feature'da "kırmızı kalır" notu, `@bug:` etiketi ya
  da önceki koşuda aynı assertion'da kırık) locator düzelince yine o assertion'da kırılıyorsa: onarım kalır, test
  raporda **beklenen kırmızı** olarak listelenir (yeni bulgu değil).

Ardından ESLint (`npm run lint` varsa) temiz olmalı ve `node <skills>/_shared/tools/hub-check.mjs .` çıktısında
değişen dosyalar için §5.2 bulgusu (XPath, `waitForTimeout`, `test.only`) olmamalı; araçta tek bölüm seçme bayrağı
yoktur, çıktıda değişen dosyaların satırlarına bakılır.

### 7. Rapor

`reports/heal-<YYYY-MM-DD>.md` (reports/ zaten `.gitignore`'da) ve kullanıcıya özet:

```markdown
# Test onarımı — <hub> (<tarih>)
<N> kırık · onarılan <a> (grup <g>) · sessiz yeşil <s> · insana <h> · ortam <o>

## Onarılanlar
| Grup | Eski → yeni | Dosya | Test | Kanıt | Doğrulama (2 koşu) |
## Sessiz yeşiller
## İnsana kalanlar
| Test | Adım | Sınıf | Beklenen / gerçekleşen | KB kaynağı | Neden onarılmadı |
## Geri alınanlar
## Öneriler
- knowledge/ui kancası eskimiş: <ekran> → hedef projede onboarding yenilemesi
- satır içi locator'lar page object'e taşınmalı (project-test GÜNCELLE)
```

Assertion kırıklarını özetlerken §10 B'deki biçimi kullan: hangi adım, beklenen ve gerçekleşen, beklentinin
türetildiği KB dosyası.

## Notlar

- Pano (`_shared/test-board`) bir sonraki koşuda onarılan testleri "düzelen" olarak gösterir; onarım koşusu
  panoya yazılırsa koşu adına `heal` eklenir.
- Aynı grup ikinci kez kırılıyorsa (uygulama sık değişiyor) kalıcı çözüm `data-testid` sözleşmesidir: raporda
  dev ekibine öneri olarak yazılır.
- Onarım, kırmızının sebebi anlaşılmadan "testi yeşile döndürme" aracı değildir. Bir grubun kanıtı yoksa o grup
  kırmızı kalır ve bu doğru sonuçtur.
