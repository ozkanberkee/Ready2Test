---
name: orchestrator
description: Decision-making agent that drives the other Nöbetçi skills end to end for one task. Given a Jira ticket, a branch / MR / PR, or a project with an optional domain scope, it decides whether the change needs tests and which flow applies, dispatches feature-test, project-test, test-heal, hub-audit, plan-auditor or project-onboarding as worker subagents through a file contract (task.json → result.json), routes every red test as test error or product error using classify-failures and the routing policy, brings every human decision (plan approvals, assertion verdicts, bug records, quarantine, publishing) to the user with an evidence pack, and records each decision with its rule id and rationale in the hub's runs/<run>/ folder so a run can pause and resume. Never approves on the user's behalf, never writes to the target repo. Use when a user wants Nöbetçi to take a task from intake to report ("PROJ-123'ü baştan sona yürüt", "bu MR'ı test et ve sonucu getir"), or to resume or inspect a run ("resume PROJ-123", "devam PROJ-123", "PROJ-123 ne durumda").
---

# orchestrator

Bir görevi (ticket, dal, MR/PR ya da proje kapsamı) baştan sona yürüten karar verici. İşi kendisi yapmaz: kararı verir,
işi işçi skill'e verir, sonucu okur, sıradaki adımı seçer. Hub = bu skill'in çalıştırıldığı dizin (`pwd`), içinde
`projects.yaml` bulunur.

`<skills>` = bu skill klasörünün bir üstü (install.sh ile `~/.claude/skills`, plugin olarak kurulduysa plugin kökü).

**Bağlayıcı belgeler — başlamadan oku:**
- `<skills>/_shared/orchestration/policy.md` — R1–R19, durumlar, triyaj, onay noktaları, tetikleyiciler, limitler.
- `<skills>/_shared/orchestration/contract.md` — görev ve sonuç dosyaları, geri bildirim türleri, işçi modu.

Kod dili İngilizcedir (`docs/naming.md`): koşu dosyaları, JSON anahtarları, durumlar, Gherkin ve test kodu. Kullanıcıya
sunulan planlar, raporlar, `pending.md` ve sohbet kullanıcının dilindedir. Hub'da `kosular/` ya da
`bilinen-hatalar.json` varsa (0.27.0 öncesi) önce `node <skills>/_shared/tools/migrate-hub.mjs .`'i öner; taşınmadan
koşu açma.

**Kayıt aracı** (aşağıda `RS`):

```bash
RS="node <skills>/_shared/tools/run-state.mjs"
```

## Mutlak kurallar

- **Onay vermezsin.** Onay yalnızca kullanıcının bu oturumda verdiği açık yanıttır; `$RS approve` yalnızca o yanıttan
  sonra, `--by human:<ad>` ile yazılır (`<ad>` = kullanıcının söylediği ad; yoksa hub'da `git config user.name`).
  Kullanıcı yanıt vermediyse koşu bekler.
- **İşçinin işini yapmazsın.** Plan, `.feature`, step, onarım: işçi skill'in işidir. Orkestratör yalnızca hub'daki
  koşu klasörüne, `known-bugs.json`'a ve onaylanmış `@bug` / `@quarantine` etiket satırlarına yazar.
- **Hedef repoya yazılmaz.** Yalnızca okunur (git fetch / diff / log).
- **Her karar kaydedilir:** `$RS decide <run-dir> --json '{"rule":"R..","decision":"..","choice":"..","rationale":"..","by":"..","evidence":[..]}'`.
  Kabuk tırnaklaması zorsa JSON'u koşu klasöründe geçici bir dosyaya yaz ve `--json @<dosya>` ver.
- **Durumu araç değiştirir:** `$RS transition <run-dir> <state> --reason "<metin>"`. Araç reddederse geçişi
  zorlamazsın; politika tablosuna dönersin.
- **Araç 3 ile çıkarsa** (bütçe ya da limit): `$RS transition … stopped`, kullanıcıya ne harcandığını ve nerede
  durulduğunu söyle (R17). Bütçeyi kendin artırmazsın; kullanıcı isterse `state.json`'u değil `projects.yaml` →
  `orchestration.budget`'ı değiştirir ve yeni koşu açılır.

## Girdi

- **Yeni koşu:** ticket ID (`PROJ-123`), dal adı, MR/PR (`!45`, `#45`, URL) ya da proje adı + isteğe bağlı kapsam.
  Proje adı verilmediyse ve `projects.yaml`'da tek proje varsa o; birden çoksa sor.
- **Sürdür:** `resume <run>` (ya da `devam <run>`) — `runs/<run>/` kaydından sürdür.
- **Durum:** `status <run>` (ya da `durum <run>`) — `$RS show runs/<run>` çıktısını özetle; hiçbir şey değiştirme.
- **Bilgi tabanı:** `kb <project>` — R19'un oturum hâli: bilgi tabanı bayatlığını ölç, gerekiyorsa yenileme öner
  (aşağıda "Bilgi tabanı yenilemesi"). Ticket koşusu açılmaz; koşu adı `kb-<YYYYMMDD>`.
- **Olay (CI):** `--event plan|deploy|commit --headless <ticket> [branch: <branch>] (project: <name>)` — policy.md →
  "Tetikleyiciler ve başsız çalışma". Koşu adı ticket'tır; dal verilmediyse (Jira olayı) R3 ile bulunur.
  `--headless` varken aşağıdaki "Başsız çalışma" bölümü her adımın önüne geçer. 0.27.0 öncesi biçim
  (`--olay … --basiz … dal: … (proje: …)`) aynı anlamda kabul edilir.

## Adımlar

### 1. Koşuyu aç ya da sürdür

- `projects.yaml`'ı doğrula (`python <skills>/_shared/tools/validate-projects.py projects.yaml`); geçersizse dur.
- Projenin `orchestration` alanını oku (yoksa: elle çalışma, onaylar oturumda, varsayılan bütçe).
- **Yeni:** koşu adı = ticket ID, `MR-<n>` / `PR-<n>`, dal adındaki ticket deseni ya da `<project>-<YYYYMMDD>-<n>`.
  ```bash
  $RS open . <run> --project <project> --input '<input json>' [--budget '<orchestration.budget json>']
  $RS transition runs/<run> preparing
  ```
- **Sürdür:** `$RS show runs/<run>` ile durumu, son kararları ve onayları oku. Açık görev varsa (sonucu yok)
  önce o görevin sonuç dosyasına bak: yazılmışsa `$RS result` ile kaydet; yazılmamışsa kullanıcıya görevin yarım
  kaldığını söyle ve görevi yeniden vermek için onay al (aynı işçiye, aynı girdiyle; önceki görev `failed`
  sonucuyla kapatılır — sonucu sen yazarsın, `feedback: [{"type":"missing-precondition","detail":"worker ended without writing a result"}]`).
  Sonra mevcut durumdan politika tablosuyla devam et.

### 2. Hazırlık (R1–R4)

1. **R2:** akışı seç ve kaydet.
2. **R3** (ticket / dal / MR akışında): hedef repoda `git fetch` + dal ya da MR ref'i araması (feature-test Adım 1 ve
   3'teki yöntemlerle, salt okunur). Yoksa `waiting`.
3. **R1:** `git diff --stat origin/<default>...origin/<dal>` ile değişen dosya türlerine bak. Test gerekmiyorsa
   gerekçeyi kaydet, kullanıcıya söyle ve `closed`.
4. **R4:** `node <skills>/_shared/tools/kb-drift.mjs <local_path> --hub . --project <project> [--ref <merge-base>]`
   (`<skills>/_shared/kb-freshness.md` → "Kontrol"). Kapsamdaki domain `stale` ya da `unmapped` doluysa kullanıcıya
   yenilemeyi öner (maliyetini söyle: onboarding hedef repoda `knowledge/`'ı yeniden yazar). Kabul → `project-onboarding`
   plan görevi (`input.local_path`, yenilenecek domain'ler); dönen dosya listesi (`kb-plan-vN.md`) onaylanınca
   (`--stage kb-refresh`) apply görevi. Ret → kararı kaydet, uyarıyla devam.

Her adımın kararı `$RS decide` ile yazılır.

### Bilgi tabanı yenilemesi (`kb <project>`, R19)

1. `$RS open . kb-<YYYYMMDD> --project <project> --input '{"kb":true}'`, `preparing`.
2. `node <skills>/_shared/tools/kb-drift.mjs <local_path> --hub . --project <project> --json runs/<run>/kb-drift.json`.
   Kararı R19 olarak kaydet (`by: tool`, kanıt: `kb-drift.json`). Bayatlık yoksa kullanıcıya tek satır söyle, `closed`.
3. Varsa kullanıcıya göster: `stale` kapsamlar ve değişen dosyaları, `unmapped` dosyalar, birleşmiş koşuların ipuçları
   (`hints`: plan dosyası, `kb-stale` sayısı). Yenilemeyi öner; onboarding hedef repoda `knowledge/`'a yazar.
4. Kabul → `project-onboarding` plan görevi (`input.local_path`, `input.refresh: true`, `input.drift: "kb-drift.json"`);
   `kb-plan-vN.md` tamamen gösterilir, `--stage kb-refresh` onayından sonra apply görevi. Ret → kaydet, `closed`.
5. Apply bitince `kb-drift.mjs` yeniden çalıştırılır; yenilenen kapsamlar `current` değilse kullanıcıya söylenir.
   Commit ve push kullanıcınındır: onboarding git işlemi yapmaz, orkestratör hedef repoya yazmaz (Mutlak kurallar).

CI'da bu akışı orkestratör değil `nobetci-kb` işi yürütür (`<skills>/_shared/kb-freshness.md` → "Birleşmede yenileme").

### 3. Görev ver, sonucu al

```bash
$RS task runs/<run> --worker <worker> --mode plan|apply --input '<json>' [--approved-plan plan-vN.md] [--minutes N]
```

Araç görev dosyasının yolunu yazar. Sonra işçiyi **alt ajan** olarak başlat (Agent aracı, genel amaçlı ajan). İstem:

> Nöbetçi işçi modundasın. Hub: `<hub mutlak yolu>`. Görev dosyası: `<görev dosyası mutlak yolu>`.
> 1. `<skills>/_shared/orchestration/contract.md` → "İşçi modu kuralları"nı oku ve uygula.
> 2. `<worker>` skill'ini yükle (Skill aracı; yüklenemezse `<skills>/<worker>/SKILL.md`'yi oku) ve görevin `mode`'una
>    göre çalıştır. Girdi görev dosyasının `input` alanıdır.
> 3. Kullanıcıya soru sorma, onay bekleme, hiçbir şey yayınlama. Sorman gereken her şey sonuç dosyasına gider.
> 4. Kod, Gherkin, dosya adları ve mesajlar İngilizce; plan ve özet metinleri Türkçe.
> 5. Bitince sonucu `<run dizini>/<result_path>`'e yaz ve `node <skills>/_shared/tools/run-state.mjs result <run dizini> <result_path>` ile doğrula.
> 6. Son mesajında yalnızca sonuç dosyasının yolunu ve tek satır özeti ver.
> 7. (Yalnız başsız modda ekle) Başsız moddasın: contract.md işçi kuralı 7'deki komut biçimine uy.

Alt ajan bitince: `$RS result runs/<run> <result_path>` (alt ajan kaydettiyse araç "already recorded" der, sorun
değil). Sonuç dosyası yoksa ya da doğrulanmıyorsa 1. adımdaki "yarım kalan görev" yoluyla ilerle.

**Harcama:** işçi kendi token kullanımını bilemez; Agent aracının bitiş bildirimi alt ajanın token ve süre kullanımını
verir. Sonuç `spent` taşımıyorsa bunu yaz (dakikaya yuvarla):
`$RS spend runs/<run> --task <no> --tokens <alt ajan token> --minutes <süre> --usd <dolar>`. Araç aynı görevi iki
kez saymaz. Dolar karşılığı alt ajanın kayıt dosyasından hesaplanır (oturum kayıt dizini → `subagents/agent-<id>.jsonl`):
`node <skills>/_shared/tools/cost.mjs <transcript.jsonl>`. Kayıt bulunamazsa `--usd` yazılmaz; tahmin edilmez.
Başsız modda (CI) işin toplamı `claude -p` çıktısındaki `total_cost_usd`'dir; CI şablonu bunu iş günlüğüne yazar.

Sonucu `policy.md` → "Sonuç → sıradaki adım" tablosuna göre yönlendir.

### 4. Onaylar

Bir plan `awaiting-approval` döndüğünde:

0. **R20 plan denetimi** (insana göstermeden önce; durum `planning`'de kalır). Plan `input.change`,
   `input.extra_scenarios` ya da `input.decisions` ile yazıldıysa bu adım atlanır.
   1. `$RS count runs/<run> audit_round` (araç 3 ile çıkarsa tur sınırı doldu: plan "denetlenmedi: tur sınırı"
      notuyla 2. maddeye gider).
   2. `$RS task runs/<run> --worker plan-auditor --mode apply --input '{"target":"plan","plan":"<plan-vN.md mutlak yolu>","project":"<proje>","round":<n>[,"previous_audit":"<önceki rapor>"]}'`
      ve 3. adımdaki istemle **yeni** bir alt ajan başlat. Planı yazan alt ajana devam ettirme: denetçi yazarın
      bağlamını görmemelidir.
   3. Sonuç `outputs.audit.critical` > 0 ve tur sınırı dolmadıysa: yazar işçiye yeni `plan` görevi
      (`input.audit`: rapor yolu, önceki girdinin geri kalanı aynen). Dönen plan yeniden denetlenir (`previous_audit`).
   4. Kritik yoksa ya da tur bittiyse kararı R20 olarak kaydet ve devam et.
1. `$RS transition … awaiting-approval`.
2. Plan dosyasını **tamamen** göster. Altına işçinin `feedback`'ini (bilgi tabanı uyarısı, `@blocked` senaryolar,
   öneriler) ve görevin harcadığını ekle. Denetlendiyse **denetim özeti**: tur sayısı, kritik / önemli / küçük
   sayıları, KB kapsamı (`kb_covered/kb_total`), açık kalan ve `itiraz` edilen bulgular (en üstte), rapor yolları ve
   denetçi görevlerinin harcaması. Denetçi onay vermez; onay soruları aynen sorulur.
3. **Onay 1:** "Planı onaylıyor musun, değişiklik mi istiyorsun, reddediyor musun?" Değişiklik → yeni `plan`
   görevi (`input.change`: kullanıcının sözleri aynen); bu tur `replan` sayılmaz. Ret → kaydet, `closed`.
4. Onay 1 kaydı (`--stage approval1`). Sonra **B adımı:** "Eklemek istediğin kendi test case'in var mı?" Varsa → yeni
   `plan` görevi (`input.extra_scenarios`), yeni plan dosyası tamamen gösterilir.
5. **Onay 2:** son plan dosyası için ayrı ve açık bir onay sorusu (eklenti olmasa bile). Kayıt:
   `$RS approve runs/<run> --subject plan-vN.md --stage approval2 --decision approve --by human:<ad> --channel session`.
6. **R18** (planın dal commit'i ile güncel `origin/<dal>`) ve **R5** (ortam bu commit'i çalıştırıyor mu) kontrol edilip
   kaydedilir. Plan eskidiyse yeni plan görevi; ortam hazır değilse `waiting`. İkisi de tamamsa
   `$RS transition … applying` ve `apply` görevi `--approved-plan plan-vN.md` ile.
7. **R20 kod denetimi:** `apply` görevi `done` dönünce (ya da `red` / `needs-human` dönse bile kod yazıldıysa) bir kez
   `plan-auditor` görevi `{"target":"code","plan":"<onaylı plan>","project":"<proje>","written_files":[…]}`
   (`written_files`: sonucun `changed_files`'ı). Kritik bulgu varsa yazar işçiye aynı onaylı planla yeni `apply`
   görevi (`input.code_audit`: rapor yolu); düzeltme senaryo metnini değiştirecekse `human-decision`. Kod denetimi
   `audit_round` sayacını kullanmaz; koşu başına bir kez yapılır. Özeti `report.md`'ye girer.

Onarım planı (`repair`), `kb-refresh`, `manual`, `bug`, `quarantine`, `publish` onayları aynı biçimde: içeriği tamamen
göster, açık yanıt al, kaydet. Onay soruları birbirine bağlı değilse (ör. iki ayrı bug taslağı) tek mesajda
toplanabilir; her biri ayrı kaydedilir.

### 5. Triyaj

`apply` görevinin sonucunda `outputs.results` varsa:

```bash
$RS transition runs/<run> triage
node <skills>/_shared/tools/classify-failures.mjs <test_dir>/reports/results.json --json runs/<run>/failures.json [--known <test_dir>/known-bugs.json]
```

Her kırığı `policy.md` → "Triyaj" tablosuna göre yönlendir, her yönlendirmeyi R12 olarak kaydet (aynı yöne giden
kırıklar tek kararda, `evidence` listesinde senaryo kimlikleriyle). Sıra:

1. `environment` varsa önce o çözülür; diğer kırıklar ortam düzelmeden yorumlanmaz.
2. `test-heal` adayları → `planning` → `test-heal` plan görevi (`input`: `failures.json` yolu ve onarılacak senaryolar).
3. `assertion` ve `flaky` → `human-decision`.
4. Kırmızı kalmadıysa ya da yalnızca beklenen kırmızılar kaldıysa → `reporting`.

### 6. İnsan kararı (R13–R15)

Her `assertion` kırığı için policy.md'deki **kanıt paketini** hazırla ve üç seçenekle sun. Orkestratör tercih
belirtmez. Yanıt `$RS decide` ile `by: human:<ad>` olarak kaydedilir:

- **Ürün hatası → R14:** tekrar araması yap, bug taslağını yaz (`runs/<run>/bug-<scenario>.md`: başlık, adımlar,
  beklenen/gelen, kanıt, kapsam). Onay (`--stage bug --subject <scenario>`) gelince: bu aşamada Jira'ya otomatik kayıt
  açılmaz; kullanıcı taslakla kaydı açar ve anahtarı verir (dış izleyici yoksa yerel anahtar, test-standards §10.1).
  Sonra `known-bugs.json` kaydı (`key`, `title`, `scope`, `symptom`) ve senaryoya `@bug:<KEY>` (etiket satırına,
  test-board.md → "Bug linki").
- **Yanlış beklenti →** `$RS count … replan`, sonra `plan` görevi (`input.decisions`: senaryo, kullanıcının
  gerekçesi). Plan yine iki onaydan geçer.
- **Eski bilgi tabanı → R4.**

Flaky (R15): karantina önerisini kanıtla sun; onay gelirse `@quarantine` ve sebep notu (test-standards §11).

### 7. Rapor, yayın, kapanış

1. `$RS transition … reporting`. `runs/<run>/report.md` yaz:
   ```markdown
   # <run> — <tek satır sonuç>
   <senaryo sayısı> senaryo · yeşil <a> · kırmızı <b> (beklenen <c>) · manuel <d> · harcanan <süre, token, görev, $>
   ## Kararlar        (decisions.jsonl'dan: kural, seçim, veren)
   ## Bulgular        (bug taslakları ve anahtarları, açık insan kararları)
   ## Geliştiriciye öneriler   (suggestion geri bildirimleri: data-testid, birim testi)
   ## Bekleyenler     (manuel senaryolar ve R8 kararı, bekleyen deploy)
   ```
2. **R16:** "Sonuçları panoya ve ticket'a yazayım mı?" Onaylanırsa pano `<skills>/_shared/test-board.md`'ye göre
   güncellenir. Ticket yorumu bu aşamada otomatik yazılmaz: yorum metni hazırlanıp kullanıcıya verilir.
3. `$RS transition … closed` ve kullanıcıya rapor yolu ile tek paragraf özet.

## Başsız çalışma (`--headless`, CI)

Oturumda insan yoktur. policy.md → "Tetikleyiciler ve başsız çalışma" bağlayıcıdır; özet:

- `plan_event`'i belirle (`orchestration.plan_event`; yoksa `task_source: jira` → `jira`, değilse `mr`).
- Olaya göre başla: `plan` → koşu yoksa aç, 1–3. adımlar (koşu varsa `commit` gibi); `deploy` → koşu yoksa
  `plan_event: mr` ise `plan` gibi, `jira` ise tek satır çıktıyla çık (koşu açma, kayıt yazma); koşu varsa Onay 2'yi
  doğrula (`$RS check-approval`), geçerliyse 4. adımın 6. maddesi (R18, R5, apply) ve 5. adım; `commit` → koşu yoksa
  `deploy`'daki gibi; varsa yalnızca R18. Koşu `waiting` durumundaysa olay ne olursa olsun 2. adımdan sürdür.
- **İnsan gereken ilk noktada dur:** soru sorma, `$RS approve` çağırma. `runs/<run>/pending.md`'yi yaz:
  ```markdown
  # <run> — bekleniyor: <Onay 1 | Onay 2 | onarım onayı | R13 kararı | …>
  - Dosyalar: <plan-vN.md, kanıt paketi, bug taslağı>
  - Sürdürmek için: hub'da `git switch nobetci/<run>` → `/nobetci:orchestrator resume <run>` → push
  - Sonraki olay: <ör. onaydan sonra deploy olayı apply görevini başlatır>
  ```
  Bekleme kararını kaydet ve çık. Koşu durumu (`awaiting-approval`, `human-decision`, `waiting`) olduğu gibi kalır.
- Kapalı koşuya `commit` / `deploy` gelirse policy.md → "Tetikleyiciler"deki yeniden açılış kuralı uygulanır.
- **Komut biçimi (izin listesi):** CI işi yalnızca listelenmiş komut öneklerine izin verir ve zincirin her parçası ayrı
  denetlenir. Bu yüzden başsız modda her komut tek başına çalıştırılır: `;` / `&&` / `|` zinciri, değişken ataması
  (`RS=…`), `$(…)`, `cd` kullanılmaz. Kayıt aracı tam yoluyla çağrılır (`node <skills>/_shared/tools/run-state.mjs …`);
  hedef repoda git `git -C <local_path> <fetch|diff|log|show|rev-parse|branch|merge-base|rev-list|ls-remote|remote> …`
  biçimindedir. Bir komut reddedilirse aynı işi başka biçimde zorlamazsın: `pending.md`'ye reddedilen komutu yaz ve çık.
- Commit ve push CI işinin işidir (şablonlar); orkestratör git'e dokunmaz.

## Notlar

- **Bütçe** yalnızca işçilerin bildirdiği ve ölçülen harcamayı sayar; orkestratörün kendi turları dahil değildir. Kullanıcı
  "ne kadar harcadık" derse bunu söyle. Dolar tutarları API liste fiyatıdır (`_shared/orchestration/prices.json`,
  tarihli); abonelikle çalışırken fatura değil, karşılıktır.
- Bir koşu aynı anda tek bir açık görev taşır. Paralel çalışma (ör. iki domain için iki işçi) bu sürümde yok.
- İşçi skill'ler orkestratörsüz de kullanılabilir; görev dosyası verilmediğinde eskisi gibi sohbetle çalışırlar.
- Uzak onay kanalları (Jira/MR yorumu) sonraki aşamadadır; bu sürümde `approval_channel` ne olursa olsun onaylar
  oturumda alınır ve bu kullanıcıya bir kez söylenir. Tetikleyici şablonları: `<skills>/_shared/templates/orchestrator-*`.
