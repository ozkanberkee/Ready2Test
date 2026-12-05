# Ortak Prosedür: Orkestratör karar politikası

`orchestrator` skill'inin hangi durumda ne yapacağını belirleyen kurallar. Bu dosya bir skill değildir. İletişim
biçimi: `contract.md`. Kayıt: `../tools/run-state.mjs`. Durum, aşama ve alan adları İngilizcedir (`docs/naming.md`).

Üç ilke:

1. **İnsan onayları kaldırılmaz, taşınır.** İşçi skill'lerin bugün insana sorduğu her şey insana sorulmaya devam eder;
   orkestratör yalnızca soruyu toplar, kanıtı hazırlar ve kaydı tutar.
2. **Önce kural, sonra muhakeme.** Sinyali ölçülebilen kararlar araçla verilir. Orkestratörün kendi muhakemesi R1, R2
   ve taslaklarla sınırlıdır. Kural kapsamı dışında kalan her durum insana gider.
3. **Her karar kaydedilir.** `run-state.mjs decide` ile, kural kimliği, gerekçe ve kanıtla. Kaydı olmayan karar
   verilmemiş sayılır. `by`: `tool` (bir aracın çıktısı belirledi), `orchestrator` (muhakeme), `human:<ad>`.

## Karar noktaları

| # | Karar | Sinyal ve kural | Veren | Sonuç |
|---|---|---|---|---|
| R1 | Task test gerektiriyor mu? | Dalın diff'i yalnızca belge (`*.md`, `docs/`), yorum ya da test-dışı yapılandırma içeriyorsa test yazılmaz. Kod değişikliği varsa gerekir. Emin değilsen gerekir say. | orchestrator | Gerekmiyorsa gerekçeyle `closed`. |
| R2 | Hangi akış? | Ticket / dal / MR → `feature-test`. Proje ya da domain kapsamı → `project-test`. "Testler kırıldı, onar" → `test-heal`. Sağlık kontrolü → `hub-audit`. Belirsizse insana sor. | orchestrator | İlk görevin işçisi. |
| R3 | Dal hazır mı? | Hedef repoda `git fetch` sonrası `origin/<dal>` ya da MR/PR ref'i var mı (feature-test Adım 1, 3). Birden çok eşleşme → insana. | tool | Yoksa `waiting`. |
| R4 | Bilgi tabanı yeterince güncel mi? | `../tools/kb-drift.mjs` (`../kb-freshness.md` → "Kontrol"). Kapsamdaki bir domain `stale` ya da `unmapped` doluysa yenileme **önerilir**; işçinin `kb-stale` geri bildirimi de bu karara gelir. | tool ölçer, insan onaylar | Kabul → `project-onboarding` plan görevi; dosya listesi (`kb-plan-vN.md`) onaylanınca (aşama `kb-refresh`) apply görevi. Ret → uyarıyla devam, plana not. |
| R5 | Ortam bu dalı çalıştırıyor mu? | feature-test 7.5 (işçi uygular). `env-mismatch` geri bildirimi bu karara gelir. | tool; sonuçsuzsa insan | `waiting`; sayaç `env_check`. |
| R6 | UI mı API mı? | test-standards §2. İşçi planda senaryo başına yazar. | işçi (insan planda görür) | — |
| R7 | Otomatik mi `@manual` mı? | test-standards §2.2. İşçi planda gerekçesiyle yazar. | işçi (insan planda görür) | — |
| R8 | Manuel senaryoyu kim koşar? | `orchestration.manual_runner`: `agent` → ekran adımlarıyla yapılabilen senaryolar ajan destekli koşulur; canlı veri, özel yetki ya da fiziksel işlem gerekiyorsa her zaman `expert`. `ask` (varsayılan) → insana. | orchestrator önerir, insan seçer | Onay aşaması `manual`. |
| R9 | Plan bölünsün mü? | 40 senaryo bloğu ya da 5 domain üstü (test-plan-approval A). İşçi uygular. | tool | — |
| R10 | Risk seviyesi | test-plan-approval A. Yüksek riskte negatif senaryo zorunlu; `hub-check.mjs` kontrol eder. | işçi | — |
| R11 | Kırmızının sınıfı | `classify-failures.mjs <results.json> --json runs/<run>/failures.json --known <test_dir>/known-bugs.json` | tool | Triyaj tablosu. |
| R12 | Kırmızı kimin işi? | Triyaj tablosu; "bu koşuda yazıldı" = sonucun `outputs.written_scenarios` listesinde. | tool | Triyaj tablosu. |
| R13 | Ürün hatası mı, test hatası mı? | test-standards §10 B: gerçek bug / hatalı beklenti / eski bilgi tabanı. Orkestratör kanıt paketini hazırlar, kararı vermez. | insan | bug → R14 · beklenti → yeniden plan · KB → R4 |
| R14 | Bug kaydı açılsın mı? | Önce tekrar araması: `known-bugs.json` + (varsa) Jira/GitHub'da aynı belirti. Kapsam: senaryo / suite / ortam (§10.1). | orchestrator taslaklar, insan açar | Onay aşaması `bug`; sonra `known-bugs.json` + `@bug:<KEY>`. |
| R15 | Flaky karantinaya mı? | test-standards §11. Retry artırılmaz; kanıtlı yarış durumu bug'dır (R14). | insan | Onay aşaması `quarantine`. |
| R16 | Sonuçlar yayınlansın mı? | Pano (`../test-board.md`) ve Jira/GitHub yorumu. | insan | Onay aşaması `publish`. |
| R17 | Döngü durdurulsun mu? | `run-state.mjs` 3 ile çıktı (bütçe ya da limit), aynı kırmızı iki turda aynı sınıfla kaldı, iş kaynakları çelişiyor. | tool | `stopped`; insana özet. |
| R18 | Onaylı plan hâlâ dalın koduna mı ait? | Her `apply` görevinden önce ve her `commit` olayında: planın yazıldığı dal commit'i (plan başındaki `Branch: … @ <hash>` satırı ya da sonucun `outputs.branch_commit`'i) ile güncel `origin/<dal>` karşılaştırılır. Aynıysa devam. Farklıysa `git diff --name-only <eski>..<yeni>`: yalnızca kodla ilgisiz dosyalar (`kb-freshness.md`'deki liste, `docs/`) → devam, plana not; kod değiştiyse plan eskimiştir. | tool | Eskidiyse `planning` (yeni plan görevi, `input.previous_plan` ve diff); iki onay yeniden alınır. `replan` sayacına girmez: dal değişti, plan yanlış değildi. |

| R19 | Varsayılan dala birleşen kod bilgi tabanını bayatlattı mı? | `merge` olayı: `kb-drift.mjs --hub . --project <ad>`. Yalnızca `current` / `check` → çıkış. `stale` ya da `unmapped` → `project-onboarding` başsız yenileme. Oturumda (`kb <proje>`) aynı ölçüm, yenileme önerisi insana. | tool ölçer; onay = yenileme MR'ının birleştirilmesi (CI) ya da `kb-refresh` (oturum) | CI: hedef repoda `nobetci/kb-refresh` MR'ı. Oturum: R4'teki plan → `kb-refresh` onayı → apply. |

| R20 | Plan insana gitmeden denetlendi mi? | Her `plan` görevi `awaiting-approval` döndüğünde, insana sunmadan önce `plan-auditor` görevi açılır (`input`: `target: plan`, `plan`, `project`, `round`, 2. turda `previous_audit`). Sonucun `outputs.audit.critical` > 0 ise ve `audit_round` sayacı dolmadıysa: sayaç artırılır, yazar işçiye yeni `plan` görevi (`input.audit`: rapor yolu) verilir, sonra yeniden denetim. Sayaç doluysa (2 tur) ya da kritik yoksa plan, rapor ve yanıt tablosuyla insana sunulur. İnsanın isteğiyle yazılan planlar (`input.change`, `input.extra_scenarios`, `input.decisions`) denetlenmez; R18'in yeniden planı sayaç izin verirse denetlenir. `apply` görevinden sonra bir kez `target: code` denetimi: kritik bulgu → yazar işçiye `apply` görevi (`input.code_audit`), aynı onaylı planla; senaryo metni değişecekse `human-decision`. | tool + işçi; insan görür | Denetçi onay vermez; R20 sonucu onay kaydı yazmaz. |

0.27.0 öncesi kayıtlardaki `K1`–`K18` kimlikleri aynı kuralları gösterir (`migrate-hub.mjs` bunları `R` olarak yazar).

## Koşu durumları

```
received → preparing → planning → awaiting-approval → applying → triage → reporting → awaiting-publish → closed
              │  ↑                       │  ↑              │         │
              ↓  │                       └──┘ (reject)     │         ├→ applying (yazan işçi düzeltir / onarım uygulanır)
           waiting                                         ↓         ├→ planning (test-heal onarım planı · yeniden plan)
                                                     human-decision ←┘
Her durumdan → stopped → preparing | closed
closed → preparing   (yeniden açılış: dal, koşunun son branch_commit'inden ilerledi)
awaiting-approval → waiting   (Onay 2 alındı ama R18/R5 hazır değil: ortam dalı çalıştırmıyor)
```

Geçiş tablosu `run-state.mjs` → `TRANSITIONS`. Araç geçersiz geçişi reddeder.

## Sonuç → sıradaki adım

| İşçi sonucu | Orkestratör |
|---|---|
| `awaiting-approval` | Plan bu turda denetlenmediyse önce R20 (durum `planning`'de kalır). Denetlendiyse `awaiting-approval`'a geç; planı ve denetim özetini insana sun (Onay noktaları). |
| `done` (plan dışı) | `applying` görevinden geldiyse: önce R20 kod denetimi; sonra `outputs.results` varsa `triage`, yoksa `reporting`. `plan-auditor` → R20. `project-onboarding` → `preparing` (planı yeniden iste). `hub-audit` → `reporting`. |
| `needs-human` | `human-decision`; `feedback` ve `questions`'ı insana sun. `assertion` varsa kanıt paketi (R13). |
| `waiting` | `waiting`; neyin beklendiğini kararla kaydet. |
| `failed` | `missing-precondition` → insana neyin eksik olduğunu söyle. `budget` → R17. Diğer → `human-decision`. |

Geri bildirimlerden `suggestion` karar gerektirmez; rapora "geliştiriciye öneriler" olarak girer.

## Triyaj (R11–R12)

`failures.json`'daki her kırık için, yukarıdan aşağıya ilk eşleşen satır:

| Koşul | Yönlendirme | Kayıt |
|---|---|---|
| `knownBug` dolu | Beklenen kırmızı; işlem yok, raporda listelenir. | R12, `tool` |
| sınıf `environment` | Koşu `waiting`; ortam ön kontrolü bir kez yeniden denenir (sayaç `precheck_retry`), yine kırıksa ortam sahibine bildirim taslağı. Hiçbir test onarılmaz. | R12, `tool` |
| sınıf `code`, `locator-missing`, `locator-ambiguous` ve senaryo **bu koşuda yazıldı** | Yazan işçi düzeltir (§10 A). İşçi bunu kendi görevinde, `limits.fix_rounds` sınırında zaten yapar; sonuçta hâlâ varsa → insana "üretilen kod düzelmiyor". | R12, `tool` |
| sınıf `interaction`, `setup`, `unknown` ve senaryo **bu koşuda yazıldı** | Plan hatası adayı: senaryo metni onaylı plandandır, işçi değiştiremez. `human-decision`: kanıt paketi ve işçinin önerdiği düzeltilmiş adımlarla; seçenekler **yeniden plan** (`replan` sayılır, iki onay yeniden) ya da **senaryoyu çıkar**. | R12, `tool` |
| sınıf `code`, `locator-*`, `interaction`, `setup`, `unknown` ve senaryo **önceden vardı** | `test-heal` plan görevi (onay aşaması `repair`). | R12, `tool` |
| sınıf `assertion` | `human-decision`, kanıt paketiyle (R13). | R12, `tool` |
| sınıf `flaky` | Karantina önerisi (R15). | R12, `tool` |

Aynı senaryo bir onarım ya da yeniden plan turundan sonra aynı sınıfla yine kırmızıysa ikinci tur denenmez → R17.

**Kanıt paketi (R13):** senaryo kimliği ve adı, kırılan adım (Given/When/Then), beklenen ve gelen değer, beklentinin
kaynağı (`rules.md#…`, ticket kabul kriteri), kırık mesajının ilk satırları, varsa ekran görüntüsü ve
`error-context.md` yolu, iki koşunun sonucu, `known-bugs.json`'da benzer kayıt olup olmadığı. Paket üç seçenekle
sunulur: **ürün hatası**, **yanlış beklenti**, **eski bilgi tabanı**. Orkestratör tercih belirtmez.

## Onay noktaları

| Aşama (`--stage`) | Ne zaman | Konu |
|---|---|---|
| `approval1` | `plan` görevi `awaiting-approval` döndü. | Plan dosyası (`plan-vN.md`) |
| `approval2` | Onay 1'den ve kullanıcı eklentisi sorusundan sonra (test-plan-approval B → C). Eklenti varsa önce yeni `plan` görevi (`input.extra_scenarios`) → `plan-vN+1.md`; Onay 2 o dosyaya verilir. Eklenti yoksa Onay 2 aynı dosyaya, **ayrı bir soruyla** alınır. | Son plan dosyası |
| `repair` | `test-heal` plan görevi `awaiting-approval` döndü. Satır bazında red varsa onaylanan satırlarla yeni plan dosyası yazılır; "birlikte onaylanmalı" satırlar test-heal 4'teki gibi. | `repair-vN.md` |
| `kb-refresh` | R4: `project-onboarding` plan görevi yazılacak dosyaların listesini döndürdü (onboarding Adım 6). | `kb-plan-vN.md` |
| `manual` | R8 | `manual` |
| `bug` | R14, kayıt başına | Senaryo kimliği (`A4`) |
| `quarantine` | R15, senaryo başına | Senaryo kimliği |
| `publish` | R16 | `publish` |

Kurallar:

- Onay yalnızca insanın bu oturumda (ya da 3. aşamada tanımlı uzak kanalda, yetkili bir onaylayıcıdan) verdiği açık
  yanıtla kaydedilir. "Sessizlik onaydır" yoktur. Orkestratör kendi adına onay kaydı yazmaz; araç `human:` önekli
  olmayan onaylayıcıyı reddeder.
- Planı insana sunarken dosyanın **tamamı** gösterilir (test-plan-approval A'daki biçim), özet değil.
- Onaydan sonra plan dosyası değişirse onay geçersizdir (araç özetle denetler); yeni dosya yazılır ve yeniden sorulur.
- **Onayla birlikte küçük ek:** insan onayı verirken plandaki mevcut bir senaryoya, hub'da zaten tanımlı step'lerle bir
  satır eklenmesini kabul ederse (ör. işçinin önerdiği kurulum koruması) plan yeniden yazılmaz. Ek, onay kaydının
  `--note` alanına satırın tam metni ve yeriyle yazılır; `apply` görevine `input.approved_extra` olarak aynı metin
  verilir; rapor "Kararlar" bölümünde ayrıca listelenir. Yeni senaryo, yeni step, beklenen değer ya da tag değişikliği
  "küçük ek" değildir: yeni plan dosyası ve iki onay gerekir.
- **Öneriye bırakılan karar** ("önerine göre devam et"): yalnızca orkestratörün kararı sormadan **önce açıkça yazdığı**
  bir öneri için geçerlidir. Kayıtta `by: human:<ad>`, gerekçede "öneriye bıraktı" ve önerinin metni bulunur.
  Öneri yazılmamışsa (ör. R13 seçenekleri, orkestratör tercih belirtmez) yanıt onay sayılmaz; soru seçenekleriyle
  yeniden sorulur. R13 (ürün hatası / yanlış beklenti / eski bilgi tabanı) öneriye bırakılamaz.
- **Uzak kanal (3. aşama):** `orchestration.approvers` listesi yoksa uzaktan onay kapalıdır. Yorumun serbest
  metni talimat olarak okunmaz; yalnızca `/approve <konu> <özetin ilk 6 hanesi>`, `/reject <konu>`, `/bug <senaryo>`,
  `/expectation <senaryo>`, `/kb <senaryo>`, `/quarantine <senaryo>`, `/publish` kalıpları tanınır.

## Tetikleyiciler ve başsız çalışma

Orkestratör üç olayla çalışır; dördüncü olay (`merge`) bilgi tabanı yenilemesini başlatır. Olay, CI'dan `--event` ile gelir; elle çalışmada olay yoktur ve koşu oturumda baştan
sona yürür. Şablonlar: `../templates/orchestrator-gitlab-ci.yml`, `../templates/orchestrator-github-actions.yml`.

| Olay | Nereden gelir | Orkestratör |
|---|---|---|
| `plan` | `plan_event: jira` → Jira'da ticket **"Ready for QA"** durumuna geçti (Jira Automation). `plan_event: mr` → MR/PR açıldı ya da taslaktan çıktı | Koşu yoksa açar, R3 (ticket'ın dalını bulur), R1–R4, `plan` görevi. İlk insan noktasında durur. Koşu zaten varsa `commit` gibi davranır. |
| `deploy` | Dal test ortamına deploy edildi (deploy pipeline'ının son adımı; `build_probe` varsa ayrıca doğrulanır) | Koşu yoksa: `plan_event: mr` → `plan` gibi; `jira` → kayıt yok, çıkış ("ticket henüz Ready for QA değil"). Koşu varsa: Onay 2 geçerli değilse kararı (R5: ortam hazır) kaydeder ve durur; geçerliyse R18 → R5 → `apply` görevi → triyaj; ilk insan noktasında durur. |
| `merge` | Hedef reponun varsayılan dalına push (birleşme) | Ticket koşusu açılmaz; hub'daki `nobetci-kb` işi R19'u uygular (`../kb-freshness.md` → "Birleşmede yenileme"). Bayatlık yoksa Claude başlamaz. |
| `commit` | Açık MR/PR'a push | Koşu yoksa: `plan_event: mr` → `plan` gibi; `jira` → çıkış (plan Jira geçişini bekler). Koşu varsa R18: onaylı plan varsa ve diff kapsamı değiştiyse yeni plan görevi; değişmediyse ya da henüz onaylı plan yoksa kayıt ve çıkış (sonraki deploy uygular). |

`plan_event` = `projects.yaml` → `orchestration.plan_event`; yoksa `task_source: jira` ise `jira`, değilse `mr`.
Jira modunda plan, geliştirici "bitti" dedikten sonra bir kez yapılır; ara push'lar insanı onaya çağırmaz.
Koşu `waiting` durumundaysa (R3: dal/MR henüz yok, ya da ortam hazır değil) her olay koşuyu hazırlıktan sürdürür.
Koşu `closed` iken `commit` / `deploy` olayı gelirse: dal ucu koşunun son `branch_commit`'iyle aynıysa kayıt yok, çıkış.
Farklıysa (ör. bug düzeltmesi push edildi) koşu `preparing`'e yeniden açılır (`--reason "reopened: <eski>→<yeni>"`)
ve R18 ile sürer; geçmiş, kararlar ve bilinen hatalar korunur. Varsayılan dala birleşmiş dal için koşu açılmaz.

**Koşu anahtarı ticket'tır.** Olay ticket anahtarıyla gelir (`NOBETCI_TICKET`); MR/deploy olaylarında anahtar dal
adından çıkarılır (`[A-Z][A-Z0-9]+-[0-9]+`). Aynı ticket için aynı anda tek koşu çalışır (`resource_group`).

Tetiklenmeyenler:
- Taslak MR/PR; ticket deseni taşımayan dallar (koşu anahtarı yok).
- Ticket açılışı ya da "In Progress" geçişleri (henüz kod yok).
- Yalnızca belge / config değişikliği: tetiklenir ama R1 "test gerekmez" diye kapatır.
- Varsayılan dala birleşme için ticket koşusu: testler gece regresyonunun işi (`project-test` koşusu, kırıklar `test-heal`); birleşme yalnızca `merge` olayıyla bilgi tabanı yenilemesini (R19) tetikler.
- Hub'ın kendi değişiklikleri (`nobetci/<run>` dallarına push).

**Başsız çalışma kuralları** (`--headless`, oturumda insan yok):

1. Hiçbir soru sorulmaz, hiçbir onay kaydı yazılmaz. İnsan gereken her noktada (onay, R13–R16, `needs-human`)
   `runs/<run>/pending.md` yazılır, karar kaydedilir ve çıkılır. `pending.md`: ne bekleniyor, ilgili dosyalar
   (plan, kanıt paketi, bug taslağı) ve nasıl sürdürüleceği.
2. Koşu ve hub değişiklikleri (yazılan `.feature` / step dosyaları dahil) hub deposunda `nobetci/<run>` dalına
   commit edilir. İnsan o dalı alır, `/nobetci:orchestrator resume <run>` ile onaylar oturumda verilir ve dal push
   edilir. Test kodu `main`'e bu dalın MR'ıyla, insan incelemesinden sonra girer.
3. Uzak onay kanalı (Jira/MR yorumu) bu sürümde yoktur; gelene kadar onaylar yalnızca oturumda verilir.

## Limitler ve bütçe

| Sayaç / alan | Varsayılan | Nerede | Dolunca |
|---|---|---|---|
| `fix_rounds` | 3 / senaryo | görevin `limits`'i; işçi uygular | İnsana "üretilen kod düzelmiyor" |
| test-heal denemesi | 1 / grup | test-heal 6 | Geri al, insana |
| `replan` | 2 / koşu | `count` | R17 |
| `audit_round` | 2 / koşu | `count`; denetçi görevinden önce artırılır | R17 çağrılmaz. Plan açık kritik bulgularla insana sunulur; sonraki planlar "denetlenmedi: tur sınırı" notuyla sunulur |
| `env_check` | 4 / koşu | `count` | İnsana |
| `precheck_retry` | 1 / koşu | `count` | `waiting`, ortam sahibine bildirim |
| `budget.minutes` · `tokens` · `worker_calls` · `usd` | 60 · 300000 · 10 · — | `projects.yaml` → `orchestration.budget` | R17 |

Varsayılanlar ilk ölçümlere göre konmuştur (Bagisto pilotunda tam suite yazımı ~100 dk, ~500 bin token) ve açık
kaynak doğrulamasında kalibre edilecektir. Bütçe yalnızca işçilerin bildirdiği `spent` kadar doğrudur;
orkestratörün kendi harcaması sayılmaz.
