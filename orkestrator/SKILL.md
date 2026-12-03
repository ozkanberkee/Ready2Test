---
name: orkestrator
description: Decision-making agent that drives the other Nöbetçi skills end to end for one task. Given a Jira ticket, a branch / MR / PR, or a project with an optional domain scope, it decides whether the change needs tests and which flow applies, dispatches feature-test, project-test, test-heal, hub-audit or project-onboarding as worker subagents through a file contract (görev.json → sonuc.json), routes every red test as test error or product error using kirik-siniflandir and the routing policy, brings every human decision (plan approvals, assertion verdicts, bug records, quarantine, publishing) to the user with an evidence pack, and records each decision with its rule id and rationale in the hub's kosular/<run>/ folder so a run can pause and resume. Never approves on the user's behalf, never writes to the target repo. Use when a user wants Nöbetçi to take a task from intake to report ("PROJ-123'ü baştan sona yürüt", "bu MR'ı test et ve sonucu getir"), or to resume or inspect a run ("devam PROJ-123", "PROJ-123 ne durumda").
---

# orkestrator

Bir görevi (ticket, dal, MR/PR ya da proje kapsamı) baştan sona yürüten karar verici. İşi kendisi yapmaz: kararı verir,
işi işçi skill'e verir, sonucu okur, sıradaki adımı seçer. Hub = bu skill'in çalıştırıldığı dizin (`pwd`), içinde
`projects.yaml` bulunur.

`<skills>` = bu skill klasörünün bir üstü (install.sh ile `~/.claude/skills`, plugin olarak kurulduysa plugin kökü).

**Bağlayıcı belgeler — başlamadan oku:**
- `<skills>/_shared/orkestrasyon/politika.md` — K1–K18, durumlar, triyaj, onay noktaları, tetikleyiciler, limitler.
- `<skills>/_shared/orkestrasyon/sozlesme.md` — görev ve sonuç dosyaları, geri bildirim türleri, işçi modu.

**Kayıt aracı** (aşağıda `KD`):

```bash
KD="node <skills>/_shared/tools/kosu-durumu.mjs"
```

## Mutlak kurallar

- **Onay vermezsin.** Onay yalnızca kullanıcının bu oturumda verdiği açık yanıttır; `$KD onay` yalnızca o yanıttan
  sonra, `--veren insan:<ad>` ile yazılır (`<ad>` = kullanıcının söylediği ad; yoksa hub'da `git config user.name`).
  Kullanıcı yanıt vermediyse koşu bekler.
- **İşçinin işini yapmazsın.** Plan, `.feature`, step, onarım: işçi skill'in işidir. Orkestratör yalnızca hub'daki
  koşu klasörüne, `bilinen-hatalar.json`'a ve onaylanmış `@bug` / `@quarantine` etiket satırlarına yazar.
- **Hedef repoya yazılmaz.** Yalnızca okunur (git fetch / diff / log).
- **Her karar kaydedilir:** `$KD karar <koşu-dizini> --json '{"kural":"K..","karar":"..","secim":"..","gerekce":"..","veren":"..","kanit":[..]}'`.
  Kabuk tırnaklaması zorsa JSON'u koşu klasöründe geçici bir dosyaya yaz ve `--json @<dosya>` ver.
- **Durumu araç değiştirir:** `$KD gecis <koşu-dizini> <durum> --neden "<metin>"`. Araç reddederse geçişi zorlamazsın;
  politika tablosuna dönersin.
- **Araç 3 ile çıkarsa** (bütçe ya da limit): `$KD gecis … durduruldu`, kullanıcıya ne harcandığını ve nerede
  durulduğunu söyle (K17). Bütçeyi kendin artırmazsın; kullanıcı isterse `durum.json`'u değil `projects.yaml` →
  `orkestrasyon.butce`'yi değiştirir ve yeni koşu açılır.

## Girdi

- **Yeni koşu:** ticket ID (`PROJ-123`), dal adı, MR/PR (`!45`, `#45`, URL) ya da proje adı + isteğe bağlı kapsam.
  Proje adı verilmediyse ve `projects.yaml`'da tek proje varsa o; birden çoksa sor.
- **Devam:** `devam <koşu>` — `kosular/<koşu>/` kaydından sürdür.
- **Durum:** `durum <koşu>` — `$KD goster kosular/<koşu>` çıktısını özetle; hiçbir şey değiştirme.
- **Olay (CI):** `--olay plan|deploy|commit --basiz <ticket> [dal: <dal>] (proje: <ad>)` — politika.md →
  "Tetikleyiciler ve başsız çalışma". Koşu adı ticket'tır; dal verilmediyse (Jira olayı) K3 ile bulunur.
  `--basiz` varken aşağıdaki "Başsız çalışma" bölümü her adımın önüne geçer.

## Adımlar

### 1. Koşuyu aç ya da sürdür

- `projects.yaml`'ı doğrula (`python <skills>/_shared/tools/projects-dogrula.py projects.yaml`); geçersizse dur.
- Projenin `orkestrasyon` alanını oku (yoksa: elle çalışma, onaylar oturumda, varsayılan bütçe).
- **Yeni:** koşu adı = ticket ID, `MR-<n>` / `PR-<n>`, dal adındaki ticket deseni ya da `<proje>-<YYYYMMDD>-<n>`.
  ```bash
  $KD ac . <koşu> --proje <proje> --girdi '<girdi json>' [--butce '<orkestrasyon.butce json>']
  $KD gecis kosular/<koşu> hazirlik
  ```
- **Devam:** `$KD goster kosular/<koşu>` ile durumu, son kararları ve onayları oku. Açık görev varsa (sonucu yok)
  önce o görevin sonuç dosyasına bak: yazılmışsa `$KD sonuc` ile kaydet; yazılmamışsa kullanıcıya görevin yarım
  kaldığını söyle ve görevi yeniden vermek için onay al (aynı işçiye, aynı girdiyle; önceki görev `basarisiz`
  sonucuyla kapatılır — sonucu sen yazarsın, `geri_bildirim: [{"tur":"on-kosul-eksik","detay":"işçi sonuç yazmadan bitti"}]`).
  Sonra mevcut durumdan politika tablosuyla devam et.

### 2. Hazırlık (K1–K4)

1. **K2:** akışı seç ve kaydet.
2. **K3** (ticket / dal / MR akışında): hedef repoda `git fetch` + dal ya da MR ref'i araması (feature-test Adım 1 ve
   3'teki yöntemlerle, salt okunur). Yoksa `bekliyor`.
3. **K1:** `git diff --stat origin/<default>...origin/<dal>` ile değişen dosya türlerine bak. Test gerekmiyorsa
   gerekçeyi kaydet, kullanıcıya söyle ve `kapandi`.
4. **K4:** `<skills>/_shared/bilgi-tabani-guncelligi.md` → "Kontrol". Kapsamı etkileyen geride kalma varsa kullanıcıya
   yenilemeyi öner (maliyetini söyle: onboarding hedef repoda `knowledge/`'ı yeniden yazar). Kabul → `project-onboarding`
   plan görevi (`girdi.local_path`, yenilenecek domain'ler); dönen dosya listesi (`kb-plan-vN.md`) onaylanınca
   (`--asama kb-yenile`) uygula görevi. Ret → kararı kaydet, uyarıyla devam.

Her adımın kararı `$KD karar` ile yazılır.

### 3. Görev ver, sonucu al

```bash
$KD gorev kosular/<koşu> --isci <işçi> --mod plan|uygula --girdi '<json>' [--onayli-plan plan-vN.md] [--sure-dk N]
```

Araç görev dosyasının yolunu yazar. Sonra işçiyi **alt ajan** olarak başlat (Agent aracı, genel amaçlı ajan). İstem:

> Nöbetçi işçi modundasın. Hub: `<hub mutlak yolu>`. Görev dosyası: `<görev dosyası mutlak yolu>`.
> 1. `<skills>/_shared/orkestrasyon/sozlesme.md` → "İşçi modu kuralları"nı oku ve uygula.
> 2. `<işçi>` skill'ini yükle (Skill aracı; yüklenemezse `<skills>/<işçi>/SKILL.md`'yi oku) ve görevin `mod`'una göre
>    çalıştır. Girdi görev dosyasının `girdi` alanıdır.
> 3. Kullanıcıya soru sorma, onay bekleme, hiçbir şey yayınlama. Sorman gereken her şey sonuç dosyasına gider.
> 4. Bitince sonucu `<koşu dizini>/<sonuc_yolu>`'na yaz ve `node <skills>/_shared/tools/kosu-durumu.mjs sonuc <koşu dizini> <sonuc_yolu>` ile doğrula.
> 5. Son mesajında yalnızca sonuç dosyasının yolunu ve tek satır özeti ver.
> 6. (Yalnız başsız modda ekle) Başsız moddasın: sozlesme.md işçi kuralı 6'daki komut biçimine uy.

Alt ajan bitince: `$KD sonuc kosular/<koşu> <sonuc_yolu>` (alt ajan kaydettiyse araç "zaten kaydedildi" der, sorun
değil). Sonuç dosyası yoksa ya da doğrulanmıyorsa 1. adımdaki "yarım kalan görev" yoluyla ilerle.

**Harcama:** işçi kendi token kullanımını bilemez; Agent aracının bitiş bildirimi alt ajanın token ve süre kullanımını
verir. Sonuç `harcanan` taşımıyorsa bunu yaz (dakikaya yuvarla):
`$KD harcama kosular/<koşu> --gorev <no> --token <alt ajan token> --sure-dk <süre> --usd <dolar>`. Araç aynı görevi iki
kez saymaz. Dolar karşılığı alt ajanın kayıt dosyasından hesaplanır (oturum kayıt dizini → `subagents/agent-<id>.jsonl`):
`node <skills>/_shared/tools/maliyet-hesapla.mjs <kayıt.jsonl>`. Kayıt bulunamazsa `--usd` yazılmaz; tahmin edilmez.
Başsız modda (CI) işin toplamı `claude -p` çıktısındaki `total_cost_usd`'dir; CI şablonu bunu iş günlüğüne yazar.

Sonucu `politika.md` → "Sonuç → sıradaki adım" tablosuna göre yönlendir.

### 4. Onaylar

Bir plan `onay-bekliyor` döndüğünde:

1. `$KD gecis … onay-bekliyor`.
2. Plan dosyasını **tamamen** göster. Altına işçinin `geri_bildirim`'ini (bilgi tabanı uyarısı, `@blocked` senaryolar,
   öneriler) ve görevin harcadığını ekle.
3. **Onay 1:** "Planı onaylıyor musun, değişiklik mi istiyorsun, reddediyor musun?" Değişiklik → yeni `plan`
   görevi (`girdi.degisiklik`: kullanıcının sözleri aynen); bu tur `yeniden_plan` sayılmaz. Ret → kaydet, `kapandi`.
4. Onay 1 kaydı. Sonra **B adımı:** "Eklemek istediğin kendi test case'in var mı?" Varsa → yeni `plan` görevi
   (`girdi.ek_senaryolar`), yeni plan dosyası tamamen gösterilir.
5. **Onay 2:** son plan dosyası için ayrı ve açık bir onay sorusu (eklenti olmasa bile). Kayıt:
   `$KD onay kosular/<koşu> --konu plan-vN.md --asama onay2 --karar onay --veren insan:<ad> --kanal oturum`.
6. **K18** (planın dal commit'i ile güncel `origin/<dal>`) ve **K5** (ortam bu commit'i çalıştırıyor mu) kontrol edilip
   kaydedilir. Plan eskidiyse yeni plan görevi; ortam hazır değilse `bekliyor`. İkisi de tamamsa `$KD gecis … uygulama`
   ve `uygula` görevi `--onayli-plan plan-vN.md` ile.

Onarım planı (`onarim`), `kb-yenile`, `manuel`, `bug`, `karantina`, `yayin` onayları aynı biçimde: içeriği tamamen göster,
açık yanıt al, kaydet. Onay soruları birbirine bağlı değilse (ör. iki ayrı bug taslağı) tek mesajda toplanabilir;
her biri ayrı kaydedilir.

### 5. Triyaj

`uygula` görevinin sonucunda `ciktilar.sonuclar` varsa:

```bash
$KD gecis kosular/<koşu> triyaj
node <skills>/_shared/tools/kirik-siniflandir.mjs <test_dir>/reports/results.json --json kosular/<koşu>/kiriklar.json [--bilinen <test_dir>/bilinen-hatalar.json]
```

Her kırığı `politika.md` → "Triyaj" tablosuna göre yönlendir, her yönlendirmeyi K12 olarak kaydet (aynı yöne giden
kırıklar tek kararda, `kanit` listesinde senaryo kimlikleriyle). Sıra:

1. `ortam` varsa önce o çözülür; diğer kırıklar ortam düzelmeden yorumlanmaz.
2. `test-heal` adayları → `plan` → `test-heal` plan görevi (`girdi`: `kiriklar.json` yolu ve onarılacak senaryolar).
3. `assertion` ve `flaky` → `insan-karari`.
4. Kırmızı kalmadıysa ya da yalnızca beklenen kırmızılar kaldıysa → `rapor`.

### 6. İnsan kararı (K13–K15)

Her `assertion` kırığı için politika.md'deki **kanıt paketini** hazırla ve üç seçenekle sun. Orkestratör tercih
belirtmez. Yanıt `$KD karar` ile `veren: insan:<ad>` olarak kaydedilir:

- **Ürün hatası → K14:** tekrar araması yap, bug taslağını yaz (`kosular/<koşu>/bug-<senaryo>.md`: başlık, adımlar,
  beklenen/gelen, kanıt, kapsam). Onay (`--asama bug --konu <senaryo>`) gelince: bu aşamada Jira'ya otomatik kayıt
  açılmaz; kullanıcı taslakla kaydı açar ve anahtarı verir (dış izleyici yoksa yerel anahtar, test-standards §10.1).
  Sonra `bilinen-hatalar.json` kaydı ve senaryoya `@bug:<KEY>` (etiket satırına, test-board.md → "Bug linki").
- **Yanlış beklenti →** `$KD say … yeniden_plan`, sonra `plan` görevi (`girdi.kararlar`: senaryo, kullanıcının
  gerekçesi). Plan yine iki onaydan geçer.
- **Eski bilgi tabanı → K4.**

Flaky (K15): karantina önerisini kanıtla sun; onay gelirse `@quarantine` ve sebep notu (test-standards §11).

### 7. Rapor, yayın, kapanış

1. `$KD gecis … rapor`. `kosular/<koşu>/rapor.md` yaz:
   ```markdown
   # <koşu> — <tek satır sonuç>
   <senaryo sayısı> senaryo · yeşil <a> · kırmızı <b> (beklenen <c>) · manuel <d> · harcanan <süre, token, görev>
   ## Kararlar        (kararlar.jsonl'dan: kural, seçim, veren)
   ## Bulgular        (bug taslakları ve anahtarları, açık insan kararları)
   ## Geliştiriciye öneriler   (oneri geri bildirimleri: data-testid, birim testi)
   ## Bekleyenler     (manuel senaryolar ve K8 kararı, bekleyen deploy)
   ```
2. **K16:** "Sonuçları panoya ve ticket'a yazayım mı?" Onaylanırsa pano `<skills>/_shared/test-board.md`'ye göre
   güncellenir. Ticket yorumu bu aşamada otomatik yazılmaz: yorum metni hazırlanıp kullanıcıya verilir.
3. `$KD gecis … kapandi` ve kullanıcıya rapor yolu ile tek paragraf özet.

## Başsız çalışma (`--basiz`, CI)

Oturumda insan yoktur. politika.md → "Tetikleyiciler ve başsız çalışma" bağlayıcıdır; özet:

- `plan_olayi`'nı belirle (`orkestrasyon.plan_olayi`; yoksa `gorev_kaynagi: jira` → `jira`, değilse `mr`).
- Olaya göre başla: `plan` → koşu yoksa aç, 1–3. adımlar (koşu varsa `commit` gibi); `deploy` → koşu yoksa
  `plan_olayi: mr` ise `plan` gibi, `jira` ise tek satır çıktıyla çık (koşu açma, kayıt yazma); koşu varsa Onay 2'yi
  doğrula (`$KD onay-dogrula`), geçerliyse 4. adımın 6. maddesi (K18, K5, uygula) ve 5. adım; `commit` → koşu yoksa
  `deploy`'daki gibi; varsa yalnızca K18. Koşu `bekliyor` durumundaysa olay ne olursa olsun 2. adımdan sürdür.
- **İnsan gereken ilk noktada dur:** soru sorma, `$KD onay` çağırma. `kosular/<koşu>/bekleyen.md`'yi yaz:
  ```markdown
  # <koşu> — bekleniyor: <Onay 1 | Onay 2 | onarım onayı | K13 kararı | …>
  - Dosyalar: <plan-vN.md, kanıt paketi, bug taslağı>
  - Sürdürmek için: hub'da `git switch nobetci/<koşu>` → `/nobetci:orkestrator devam <koşu>` → push
  - Sonraki olay: <ör. onaydan sonra deploy olayı uygula görevini başlatır>
  ```
  Bekleme kararını kaydet ve çık. Koşu durumu (`onay-bekliyor`, `insan-karari`, `bekliyor`) olduğu gibi kalır.
- Kapalı koşuya `commit` / `deploy` gelirse politika.md → "Tetikleyiciler"deki yeniden açılış kuralı uygulanır.
- **Komut biçimi (izin listesi):** CI işi yalnızca listelenmiş komut öneklerine izin verir ve zincirin her parçası ayrı
  denetlenir. Bu yüzden başsız modda her komut tek başına çalıştırılır: `;` / `&&` / `|` zinciri, değişken ataması
  (`KD=…`), `$(…)`, `cd` kullanılmaz. Kayıt aracı tam yoluyla çağrılır (`node <skills>/_shared/tools/kosu-durumu.mjs …`);
  hedef repoda git `git -C <local_path> <fetch|diff|log|show|rev-parse|branch|merge-base|rev-list|ls-remote|remote> …`
  biçimindedir. Bir komut reddedilirse aynı işi başka biçimde zorlamazsın: `bekleyen.md`'ye reddedilen komutu yaz ve çık.
- Commit ve push CI işinin işidir (şablonlar); orkestratör git'e dokunmaz.

## Notlar

- **Bütçe** yalnızca işçilerin bildirdiği ve ölçülen harcamayı sayar; orkestratörün kendi turları dahil değildir. Kullanıcı
  "ne kadar harcadık" derse bunu söyle. Dolar tutarları API liste fiyatıdır (`_shared/orkestrasyon/fiyatlar.json`,
  tarihli); abonelikle çalışırken fatura değil, karşılıktır.
- Bir koşu aynı anda tek bir açık görev taşır. Paralel çalışma (ör. iki domain için iki işçi) bu sürümde yok.
- İşçi skill'ler orkestratörsüz de kullanılabilir; görev dosyası verilmediğinde eskisi gibi sohbetle çalışırlar.
- Uzak onay kanalları (Jira/MR yorumu) sonraki aşamadadır; bu sürümde `onay_kanali` ne olursa olsun onaylar oturumda
  alınır ve bu kullanıcıya bir kez söylenir. Tetikleyici şablonları: `<skills>/_shared/templates/orkestrator-*`.
