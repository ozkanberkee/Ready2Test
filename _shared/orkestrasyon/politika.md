# Ortak Prosedür: Orkestratör karar politikası

`orkestrator` skill'inin hangi durumda ne yapacağını belirleyen kurallar. Bu dosya bir skill değildir. İletişim
biçimi: `sozlesme.md`. Kayıt: `../tools/kosu-durumu.mjs`.

Üç ilke:

1. **İnsan onayları kaldırılmaz, taşınır.** İşçi skill'lerin bugün insana sorduğu her şey insana sorulmaya devam eder;
   orkestratör yalnızca soruyu toplar, kanıtı hazırlar ve kaydı tutar.
2. **Önce kural, sonra muhakeme.** Sinyali ölçülebilen kararlar araçla verilir. Orkestratörün kendi muhakemesi K1, K2
   ve taslaklarla sınırlıdır. Kural kapsamı dışında kalan her durum insana gider.
3. **Her karar kaydedilir.** `kosu-durumu.mjs karar` ile, kural kimliği, gerekçe ve kanıtla. Kaydı olmayan karar
   verilmemiş sayılır. `veren`: `arac` (bir aracın çıktısı belirledi), `orkestrator` (muhakeme), `insan:<ad>`.

## Karar noktaları

| # | Karar | Sinyal ve kural | Veren | Sonuç |
|---|---|---|---|---|
| K1 | Task test gerektiriyor mu? | Dalın diff'i yalnızca belge (`*.md`, `docs/`), yorum ya da test-dışı yapılandırma içeriyorsa test yazılmaz. Kod değişikliği varsa gerekir. Emin değilsen gerekir say. | orkestrator | Gerekmiyorsa gerekçeyle `kapandi`. |
| K2 | Hangi akış? | Ticket / dal / MR → `feature-test`. Proje ya da domain kapsamı → `project-test`. "Testler kırıldı, onar" → `test-heal`. Sağlık kontrolü → `hub-audit`. Belirsizse insana sor. | orkestrator | İlk görevin işçisi. |
| K3 | Dal hazır mı? | Hedef repoda `git fetch` sonrası `origin/<dal>` ya da MR/PR ref'i var mı (feature-test Adım 1, 3). Birden çok eşleşme → insana. | arac | Yoksa `bekliyor`. |
| K4 | Bilgi tabanı yeterince güncel mi? | `../bilgi-tabani-guncelligi.md` → "Kontrol". Kapsamı etkileyen geride kalmış commit varsa yenileme **önerilir**; işçinin `kb-eski` geri bildirimi de bu karara gelir. | arac ölçer, insan onaylar | Kabul → `project-onboarding` plan görevi; dosya listesi (`kb-plan-vN.md`) onaylanınca (aşama `kb-yenile`) uygula görevi. Ret → uyarıyla devam, plana not. |
| K5 | Ortam bu dalı çalıştırıyor mu? | feature-test 7.5 (işçi uygular). `ortam-uyumsuz` geri bildirimi bu karara gelir. | arac; sonuçsuzsa insan | `bekliyor`; sayaç `ortam_kontrol`. |
| K6 | UI mı API mı? | test-standards §2. İşçi planda senaryo başına yazar. | işçi (insan planda görür) | — |
| K7 | Otomatik mi `@manual` mı? | test-standards §2.2. İşçi planda gerekçesiyle yazar. | işçi (insan planda görür) | — |
| K8 | Manuel senaryoyu kim koşar? | `orkestrasyon.manuel_kosucu`: `ajan` → ekran adımlarıyla yapılabilen senaryolar ajan destekli koşulur; canlı veri, özel yetki ya da fiziksel işlem gerekiyorsa her zaman `uzman`. `sor` (varsayılan) → insana. | orkestrator önerir, insan seçer | Onay aşaması `manuel`. |
| K9 | Plan bölünsün mü? | 40 senaryo bloğu ya da 5 domain üstü (test-plan-approval A). İşçi uygular. | arac | — |
| K10 | Risk seviyesi | test-plan-approval A. Yüksek riskte negatif senaryo zorunlu; `hub-denetim.mjs` kontrol eder. | işçi | — |
| K11 | Kırmızının sınıfı | `kirik-siniflandir.mjs <results.json> --json kosular/<koşu>/kiriklar.json --bilinen <test_dir>/bilinen-hatalar.json` | arac | Triyaj tablosu. |
| K12 | Kırmızı kimin işi? | Triyaj tablosu; "bu koşuda yazıldı" = sonucun `ciktilar.yazilan_senaryolar` listesinde. | arac | Triyaj tablosu. |
| K13 | Ürün hatası mı, test hatası mı? | test-standards §10 B: gerçek bug / hatalı beklenti / eski bilgi tabanı. Orkestratör kanıt paketini hazırlar, kararı vermez. | insan | bug → K14 · beklenti → yeniden plan · KB → K4 |
| K14 | Bug kaydı açılsın mı? | Önce tekrar araması: `bilinen-hatalar.json` + (varsa) Jira/GitHub'da aynı belirti. Kapsam: senaryo / suite / ortam (§10.1). | orkestrator taslaklar, insan açar | Onay aşaması `bug`; sonra `bilinen-hatalar.json` + `@bug:<KEY>`. |
| K15 | Flaky karantinaya mı? | test-standards §11. Retry artırılmaz; kanıtlı yarış durumu bug'dır (K14). | insan | Onay aşaması `karantina`. |
| K16 | Sonuçlar yayınlansın mı? | Pano (`../test-board.md`) ve Jira/GitHub yorumu. | insan | Onay aşaması `yayin`. |
| K17 | Döngü durdurulsun mu? | `kosu-durumu.mjs` 3 ile çıktı (bütçe ya da limit), aynı kırmızı iki turda aynı sınıfla kaldı, iş kaynakları çelişiyor. | arac | `durduruldu`; insana özet. |
| K18 | Onaylı plan hâlâ dalın koduna mı ait? | Her `uygula` görevinden önce ve her `commit` olayında: planın yazıldığı dal commit'i (plan başındaki `Dal: … @ <hash>` satırı ya da sonucun `ciktilar.dal_commit`'i) ile güncel `origin/<dal>` karşılaştırılır. Aynıysa devam. Farklıysa `git diff --name-only <eski>..<yeni>`: yalnızca kodla ilgisiz dosyalar (`bilgi-tabani-guncelligi.md`'deki liste, `docs/`) → devam, plana not; kod değiştiyse plan eskimiştir. | arac | Eskidiyse `plan` (yeni plan görevi, `girdi.onceki_plan` ve diff); iki onay yeniden alınır. `yeniden_plan` sayacına girmez: dal değişti, plan yanlış değildi. |

## Koşu durumları

```
alindi → hazirlik → plan → onay-bekliyor → uygulama → triyaj → rapor → yayin-onayi → kapandi
            │  ↑                 │  ↑            │          │
            ↓  │                 └──┘ (red)      │          ├→ uygulama (yazan işçi düzeltir / onarım uygulanır)
         bekliyor                                ↓          ├→ plan (test-heal onarım planı · yeniden plan)
                                           insan-karari ←───┘
Her durumdan → durduruldu → hazirlik | kapandi
kapandi → hazirlik   (yeniden açılış: dal, koşunun son dal_commit'inden ilerledi)
```

Geçiş tablosu `kosu-durumu.mjs` → `GECISLER`. Araç geçersiz geçişi reddeder.

## Sonuç → sıradaki adım

| İşçi sonucu | Orkestratör |
|---|---|
| `onay-bekliyor` | `onay-bekliyor`'a geç; planı insana sun (Onay noktaları). |
| `tamam` (plan dışı) | `uygulama` görevinden geldiyse: `ciktilar.sonuclar` varsa `triyaj`, yoksa `rapor`. `project-onboarding` → `hazirlik` (planı yeniden iste). `hub-audit` → `rapor`. |
| `insan-gerek` | `insan-karari`; `geri_bildirim` ve `sorular`'ı insana sun. `assertion` varsa kanıt paketi (K13). |
| `bekliyor` | `bekliyor`; neyin beklendiğini kararla kaydet. |
| `basarisiz` | `on-kosul-eksik` → insana neyin eksik olduğunu söyle. `butce` → K17. Diğer → `insan-karari`. |

Geri bildirimlerden `oneri` karar gerektirmez; rapora "geliştiriciye öneriler" olarak girer.

## Triyaj (K11–K12)

`kiriklar.json`'daki her kırık için, yukarıdan aşağıya ilk eşleşen satır:

| Koşul | Yönlendirme | Kayıt |
|---|---|---|
| `bilinenHata` dolu | Beklenen kırmızı; işlem yok, raporda listelenir. | K12, `arac` |
| sınıf `ortam` | Koşu `bekliyor`; ortam ön kontrolü bir kez yeniden denenir (sayaç `on_kontrol_tekrar`), yine kırıksa ortam sahibine bildirim taslağı. Hiçbir test onarılmaz. | K12, `arac` |
| sınıf `kod`, `locator-yok`, `locator-belirsiz` ve senaryo **bu koşuda yazıldı** | Yazan işçi düzeltir (§10 A). İşçi bunu kendi görevinde, `limitler.duzeltme_turu` sınırında zaten yapar; sonuçta hâlâ varsa → insana "üretilen kod düzelmiyor". | K12, `arac` |
| sınıf `etkilesim`, `kurulum`, `bilinmiyor` ve senaryo **bu koşuda yazıldı** | Plan hatası adayı: senaryo metni onaylı plandandır, işçi değiştiremez. `insan-karari`: kanıt paketi ve işçinin önerdiği düzeltilmiş adımlarla; seçenekler **yeniden plan** (`yeniden_plan` sayılır, iki onay yeniden) ya da **senaryoyu çıkar**. | K12, `arac` |
| sınıf `kod`, `locator-*`, `etkilesim`, `kurulum`, `bilinmiyor` ve senaryo **önceden vardı** | `test-heal` plan görevi (onay aşaması `onarim`). | K12, `arac` |
| sınıf `assertion` | `insan-karari`, kanıt paketiyle (K13). | K12, `arac` |
| sınıf `flaky` | Karantina önerisi (K15). | K12, `arac` |

Aynı senaryo bir onarım ya da yeniden plan turundan sonra aynı sınıfla yine kırmızıysa ikinci tur denenmez → K17.

**Kanıt paketi (K13):** senaryo kimliği ve adı, kırılan adım (Given/When/Then), beklenen ve gelen değer, beklentinin
kaynağı (`rules.md#…`, ticket kabul kriteri), kırık mesajının ilk satırları, varsa ekran görüntüsü ve
`error-context.md` yolu, iki koşunun sonucu, `bilinen-hatalar.json`'da benzer kayıt olup olmadığı. Paket üç seçenekle
sunulur: **ürün hatası**, **yanlış beklenti**, **eski bilgi tabanı**. Orkestratör tercih belirtmez.

## Onay noktaları

| Aşama (`--asama`) | Ne zaman | Konu |
|---|---|---|
| `onay1` | `plan` görevi `onay-bekliyor` döndü. | Plan dosyası (`plan-vN.md`) |
| `onay2` | Onay 1'den ve kullanıcı eklentisi sorusundan sonra (test-plan-approval B → C). Eklenti varsa önce yeni `plan` görevi (`girdi.ek_senaryolar`) → `plan-vN+1.md`; Onay 2 o dosyaya verilir. Eklenti yoksa Onay 2 aynı dosyaya, **ayrı bir soruyla** alınır. | Son plan dosyası |
| `onarim` | `test-heal` plan görevi `onay-bekliyor` döndü. Satır bazında red varsa onaylanan satırlarla yeni plan dosyası yazılır; "birlikte onaylanmalı" satırlar test-heal 4'teki gibi. | `onarim-vN.md` |
| `kb-yenile` | K4: `project-onboarding` plan görevi yazılacak dosyaların listesini döndürdü (onboarding Adım 6). | `kb-plan-vN.md` |
| `manuel` | K8 | `manuel` |
| `bug` | K14, kayıt başına | Senaryo kimliği (`A4`) |
| `karantina` | K15, senaryo başına | Senaryo kimliği |
| `yayin` | K16 | `yayin` |

Kurallar:

- Onay yalnızca insanın bu oturumda (ya da 3. aşamada tanımlı uzak kanalda, yetkili bir onaylayıcıdan) verdiği açık
  yanıtla kaydedilir. "Sessizlik onaydır" yoktur. Orkestratör kendi adına onay kaydı yazmaz; araç `insan:` önekli
  olmayan onaylayıcıyı reddeder.
- Planı insana sunarken dosyanın **tamamı** gösterilir (test-plan-approval A'daki biçim), özet değil.
- Onaydan sonra plan dosyası değişirse onay geçersizdir (araç özetle denetler); yeni dosya yazılır ve yeniden sorulur.
- **Onayla birlikte küçük ek:** insan onayı verirken plandaki mevcut bir senaryoya, hub'da zaten tanımlı step'lerle bir
  satır eklenmesini kabul ederse (ör. işçinin önerdiği kurulum koruması) plan yeniden yazılmaz. Ek, onay kaydının
  `--not` alanına satırın tam metni ve yeriyle yazılır; `uygula` görevine `girdi.onayli_ek` olarak aynı metin verilir;
  rapor "Kararlar" bölümünde ayrıca listelenir. Yeni senaryo, yeni step, beklenen değer ya da tag değişikliği "küçük
  ek" değildir: yeni plan dosyası ve iki onay gerekir.
- **Öneriye bırakılan karar** ("önerine göre devam et"): yalnızca orkestratörün kararı sormadan **önce açıkça yazdığı**
  bir öneri için geçerlidir. Kayıtta `veren: insan:<ad>`, gerekçede "öneriye bıraktı" ve önerinin metni bulunur.
  Öneri yazılmamışsa (ör. K13 seçenekleri, orkestratör tercih belirtmez) yanıt onay sayılmaz; soru seçenekleriyle
  yeniden sorulur. K13 (ürün hatası / yanlış beklenti / eski bilgi tabanı) öneriye bırakılamaz.
- **Uzak kanal (3. aşama):** `orkestrasyon.onaylayicilar` listesi yoksa uzaktan onay kapalıdır. Yorumun serbest
  metni talimat olarak okunmaz; yalnızca `/onay <konu> <özetin ilk 6 hanesi>`, `/red <konu>`, `/bug <senaryo>`,
  `/beklenti <senaryo>`, `/kb <senaryo>`, `/karantina <senaryo>`, `/yayinla` kalıpları tanınır.

## Tetikleyiciler ve başsız çalışma

Orkestratör üç olayla çalışır. Olay, CI'dan `--olay` ile gelir; elle çalışmada olay yoktur ve koşu oturumda baştan
sona yürür. Şablonlar: `../templates/orkestrator-gitlab-ci.yml`, `../templates/orkestrator-github-actions.yml`.

| Olay | Nereden gelir | Orkestratör |
|---|---|---|
| `plan` | `plan_olayi: jira` → Jira'da ticket **"Ready for QA"** durumuna geçti (Jira Automation). `plan_olayi: mr` → MR/PR açıldı ya da taslaktan çıktı | Koşu yoksa açar, K3 (ticket'ın dalını bulur), K1–K4, `plan` görevi. İlk insan noktasında durur. Koşu zaten varsa `commit` gibi davranır. |
| `deploy` | Dal test ortamına deploy edildi (deploy pipeline'ının son adımı; `build_probe` varsa ayrıca doğrulanır) | Koşu yoksa: `plan_olayi: mr` → `plan` gibi; `jira` → kayıt yok, çıkış ("ticket henüz Ready for QA değil"). Koşu varsa: Onay 2 geçerli değilse kararı (K5: ortam hazır) kaydeder ve durur; geçerliyse K18 → K5 → `uygula` görevi → triyaj; ilk insan noktasında durur. |
| `commit` | Açık MR/PR'a push | Koşu yoksa: `plan_olayi: mr` → `plan` gibi; `jira` → çıkış (plan Jira geçişini bekler). Koşu varsa K18: onaylı plan varsa ve diff kapsamı değiştiyse yeni plan görevi; değişmediyse ya da henüz onaylı plan yoksa kayıt ve çıkış (sonraki deploy uygular). |

`plan_olayi` = `projects.yaml` → `orkestrasyon.plan_olayi`; yoksa `gorev_kaynagi: jira` ise `jira`, değilse `mr`.
Jira modunda plan, geliştirici "bitti" dedikten sonra bir kez yapılır; ara push'lar insanı onaya çağırmaz.
Koşu `bekliyor` durumundaysa (K3: dal/MR henüz yok, ya da ortam hazır değil) her olay koşuyu hazırlıktan sürdürür.
Koşu `kapandi` iken `commit` / `deploy` olayı gelirse: dal ucu koşunun son `dal_commit`'iyle aynıysa kayıt yok, çıkış.
Farklıysa (ör. bug düzeltmesi push edildi) koşu `hazirlik`'e yeniden açılır (`--neden "yeniden açılış: <eski>→<yeni>"`)
ve K18 ile sürer; geçmiş, kararlar ve bilinen hatalar korunur. Varsayılan dala birleşmiş dal için koşu açılmaz.

**Koşu anahtarı ticket'tır.** Olay ticket anahtarıyla gelir (`NOBETCI_TICKET`); MR/deploy olaylarında anahtar dal
adından çıkarılır (`[A-Z][A-Z0-9]+-[0-9]+`). Aynı ticket için aynı anda tek koşu çalışır (`resource_group`).

Tetiklenmeyenler:
- Taslak MR/PR; ticket deseni taşımayan dallar (koşu anahtarı yok).
- Ticket açılışı ya da "In Progress" geçişleri (henüz kod yok).
- Yalnızca belge / config değişikliği: tetiklenir ama K1 "test gerekmez" diye kapatır.
- Varsayılan dala birleşme: feature-test'in değil, gece regresyonunun işi (`project-test` koşusu, kırıklar `test-heal`).
- Hub'ın kendi değişiklikleri (`nobetci/<koşu>` dallarına push).

**Başsız çalışma kuralları** (`--basiz`, oturumda insan yok):

1. Hiçbir soru sorulmaz, hiçbir onay kaydı yazılmaz. İnsan gereken her noktada (onay, K13–K16, `insan-gerek`)
   `kosular/<koşu>/bekleyen.md` yazılır, karar kaydedilir ve çıkılır. `bekleyen.md`: ne bekleniyor, ilgili dosyalar
   (plan, kanıt paketi, bug taslağı) ve nasıl sürdürüleceği.
2. Koşu ve hub değişiklikleri (yazılan `.feature` / step dosyaları dahil) hub deposunda `nobetci/<koşu>` dalına
   commit edilir. İnsan o dalı alır, `orkestrator devam <koşu>` ile onaylar oturumda verilir ve dal push edilir.
   Test kodu `main`'e bu dalın MR'ıyla, insan incelemesinden sonra girer.
3. Uzak onay kanalı (Jira/MR yorumu) bu sürümde yoktur; gelene kadar onaylar yalnızca oturumda verilir.

## Limitler ve bütçe

| Sayaç / alan | Varsayılan | Nerede | Dolunca |
|---|---|---|---|
| `duzeltme_turu` | 3 / senaryo | görevin `limitler`'i; işçi uygular | İnsana "üretilen kod düzelmiyor" |
| test-heal denemesi | 1 / grup | test-heal 6 | Geri al, insana |
| `yeniden_plan` | 2 / koşu | `say` | K17 |
| `ortam_kontrol` | 4 / koşu | `say` | İnsana |
| `on_kontrol_tekrar` | 1 / koşu | `say` | `bekliyor`, ortam sahibine bildirim |
| `butce.sure_dk` · `token` · `isci_cagrisi` · `usd` | 60 · 300000 · 10 · — | `projects.yaml` → `orkestrasyon.butce` | K17 |

Varsayılanlar ilk ölçümlere göre konmuştur (Bagisto pilotunda tam suite yazımı ~100 dk, ~500 bin token) ve açık
kaynak doğrulamasında kalibre edilecektir. Bütçe yalnızca işçilerin bildirdiği `harcanan` kadar doğrudur;
orkestratörün kendi harcaması sayılmaz.
