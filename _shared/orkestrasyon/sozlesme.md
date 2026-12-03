# Ortak Prosedür: Orkestratör ↔ işçi sözleşmesi

`orkestrator` skill'i ile işçi skill'ler (`project-onboarding`, `feature-test`, `project-test`, `test-heal`,
`hub-audit`) arasındaki tek iletişim yolu bu dosyada tanımlanan iki dosyadır: **görev** ve **sonuç**. Bu dosya bir
skill değildir. Kararların kuralları: `politika.md`. Kayıt aracı: `../tools/kosu-durumu.mjs`.

Şemalar: `../schemas/gorev.schema.json`, `../schemas/sonuc.schema.json`. `kosu-durumu.mjs` görev dosyasını kendisi
yazar ve sonuç dosyasını kayda almadan önce doğrular.

## Koşu klasörü

Her koşu hub'da kendi klasörünü alır (`<hub>` = hub kökü, `projects.yaml`'ın bulunduğu dizin):

```
<hub>/kosular/<koşu>/
  durum.json        # mevcut durum, geçiş geçmişi, sayaçlar, bütçe ve harcanan (yalnızca araç yazar)
  kararlar.jsonl    # her karar bir satır; yalnızca eklenir
  onaylar.jsonl     # her insan onayı bir satır; onaylanan dosyanın sha256'sıyla
  gorevler/NN-<işçi>.json
  sonuclar/NN-<işçi>.json
  plan-v1.md, plan-v2.md, onarim-v1.md …   # işçilerin onaya sunduğu planlar
```

- `<koşu>` = ticket kimliği (`PROJ-123`), dal/MR kimliği (`MR-45`) ya da `<proje>-<YYYYMMDD>-<n>`.
  Harf, rakam, `.`, `_`, `-`.
- `kararlar.jsonl` ve `onaylar.jsonl` denetim izidir; hub git deposuysa commit edilir. Ağır çıktılar
  (`reports/`, ekran görüntüleri) bugünkü gibi `.gitignore`'dadır; sonuç dosyası onlara yol olarak işaret eder.
- `durum.json`'u elle düzenleme. Durumu yalnızca `kosu-durumu.mjs` değiştirir; geçersiz geçişi reddeder.

## Görev (orkestratör yazar, işçi okur)

```json
{
  "kosu": "PROJ-123",
  "gorev": 3,
  "isci": "feature-test",
  "mod": "uygula",
  "girdi": { "ticket": "PROJ-123", "proje": "shop-api" },
  "onayli_plan": "plan-v2.md",
  "onay_ozeti": "3fa9c1…",
  "limitler": { "duzeltme_turu": 3, "sure_dk": 25 },
  "sonuc_yolu": "sonuclar/03-feature-test.json",
  "olusturuldu": "2026-12-03T11:30:00+03:00"
}
```

| Alan | Anlam |
|---|---|
| `mod` | `plan`: onay noktasına kadar git, planı dosyaya yaz, dur. `uygula`: onaylı planla devam et. Onay noktası olmayan `hub-audit` yalnızca `uygula` alır. `uygula` görevi için gereken onay: feature-test ve project-test → `onay2`, test-heal → `onarim`, project-onboarding → `kb-yenile`. |
| `girdi` | Skill'in sohbette alacağı girdinin aynısı: ticket / dal / MR, proje, kapsam açıklaması, kullanıcı eklentileri (`ek_senaryolar`), insan kararları (`kararlar`). |
| `onayli_plan` | Koşu klasörüne göre yol. `uygula` modunda onay noktası olan işçiler için zorunludur. Araç, görevi yazmadan önce bu dosyanın son onayının geçerli olduğunu (özet eşleşiyor) doğrular. |
| `limitler` | `duzeltme_turu`: yeni yazılan kodun kendi kırığı (§10 A) için senaryo başına en çok tur. `sure_dk`: bu görevin süre tavanı. |
| `sonuc_yolu` | Sonucun yazılacağı yer (koşu klasörüne göre). |

## Sonuç (işçi yazar, orkestratör okur)

```json
{
  "kosu": "PROJ-123",
  "gorev": 3,
  "isci": "feature-test",
  "durum": "insan-gerek",
  "ozet": "8 senaryo: 7 yeşil, 1 kırmızı (2 koşu)",
  "ciktilar": {
    "sonuclar": "reports/results.json",
    "kiriklar": "kosular/PROJ-123/kiriklar.json",
    "yazilan_senaryolar": ["A1", "A2", "A3", "A4", "U7"]
  },
  "geri_bildirim": [
    { "tur": "assertion", "senaryo": "A4", "adim": "Then", "beklenen": "409", "gelen": "200",
      "kaynak": "rules.md#iptal-sevk-sonrasi" }
  ],
  "sorular": [],
  "harcanan": { "sure_dk": 18, "token": 142000 }
}
```

`durum` beş değer alır:

| Değer | Ne zaman | Orkestratör |
|---|---|---|
| `tamam` | İş bitti, insana sorulacak bir şey yok. | Sıradaki adıma geçer. |
| `onay-bekliyor` | `plan` modu planı yazdı (`ciktilar.plan`). | Planı insana sunar (politika: onay noktaları). |
| `insan-gerek` | İşçinin kuralı insana sor diyor (assertion, kapsam belirsiz, kanıt yetersiz…). | `geri_bildirim` ve `sorular`ı insana taşır. |
| `bekliyor` | Dış bir koşul eksik: dal push edilmemiş, ortam dalı çalıştırmıyor. | Koşuyu `bekliyor`a alır. |
| `basarisiz` | İşçi işini yapamadı (ön koşul, araç hatası, bütçe). | `geri_bildirim`'e göre; yoksa insana. |

`ciktilar` serbesttir, ama şu anahtarlar tanınır: `plan` (koşu klasörüne göre plan dosyası), `dal_commit` (planın
dayandığı dal commit'i, tam hash; K18 bununla karşılaştırır), `sonuclar`
(Playwright JSON), `kiriklar` (`kirik-siniflandir.mjs --json` çıktısı), `yazilan_senaryolar` (bu görevde yazılan ya da
değiştirilen senaryo kimlikleri; K12 bu listeyle "bu koşuda yazıldı" ile "önceden vardı"yı ayırır), `rapor`
(heal/denetim raporu), `pano` (pano URL'si, yalnızca yayın onayından sonra).

`harcanan`: işçinin bildiği kadarıyla süre (dakika) ve token. Bilinmiyorsa alan yazılmaz; uydurulmaz. Alt ajan
olarak çalışan işçi kendi token kullanımını genelde bilmez; o zaman orkestratör ölçülen kullanımı
`kosu-durumu.mjs harcama` ile yazar (bir görev bir kez sayılır). `usd` (isteğe bağlı): `maliyet-hesapla.mjs` ile alt
ajanın kayıt dosyasından hesaplanan API liste fiyatı karşılığı; token/süre kaydı olan göreve sonradan bir kez eklenebilir.

`girdi.onayli_ek` (yalnızca `uygula`): onayla birlikte kabul edilmiş küçük ek (politika.md → "Onay noktaları"). İşçi
onu onaylı planın parçası gibi uygular; başka plan dışı değişiklik yapmaz.

## Geri bildirim türleri

| `tur` | Gönderen | Anlamı | Zorunlu alanlar |
|---|---|---|---|
| `kb-eski` | feature-test, project-test | Bilgi tabanı kapsamı etkileyen commit'lerin gerisinde. | `detay` |
| `ortam-uyumsuz` | feature-test | Test ortamı dalı çalıştırmıyor ya da doğrulanamadı (feature-test 7.5). | `detay` |
| `locator-yok` | feature-test, project-test | Stabil locator yok; senaryo `@blocked` (§2 kural 6). | `senaryo`, `detay` |
| `kirmizi` | feature-test, project-test, test-heal | Açıklanmamış kırmızı var; sınıflar `ciktilar.kiriklar`'da. | `detay` |
| `assertion` | Tüm test işçileri | §10 B: beklenti tutmadı; insan kararı. | `senaryo`, `beklenen`, `gelen` |
| `kanit-yetersiz` | test-heal | Onarım için kanıt yok ya da çelişkili. | `detay` |
| `kapsam-belirsiz` | feature-test, project-test | Birden çok dal, belirsiz domain, çelişen iş kaynakları. | `detay` |
| `on-kosul-eksik` | Tüm işçiler | Registry yok/geçersiz, bilgi tabanı yok, `.env` eksik. | `detay` |
| `butce` | Tüm işçiler | Görevin `limitler`'i doldu. | `detay` |
| `oneri` | Tüm işçiler | Geliştiriciye öneri (`data-testid`, birim testi), refaktör. Karar gerektirmez. | `detay` |

Her geri bildirim isteğe bağlı olarak `kaynak` (KB dosyası, rapor satırı) ve `kanit` (yol listesi) taşıyabilir.

## İşçi modu kuralları (tüm işçiler)

Bir skill'e görev dosyası verildiyse skill **işçi modundadır**:

1. **Kullanıcıyla konuşmaz.** `AskUserQuestion` kullanmaz, onay beklemez. Skill'in "kullanıcıya sor" dediği her yerde
   soruyu `sorular`'a, gerekçesini `geri_bildirim`'e yazar ve `insan-gerek` (ya da `onay-bekliyor`) ile durur.
2. **Onay vermez, onay varsaymaz.** `uygula` modunda onaylı plan dosyası görevde yazılıdır; plan dışına çıkmaz. Plan
   yetmiyorsa durur ve sorar. Tek istisna: planı uygulamayı engelleyen ve hub scaffold standardında zaten tanımlı bir
   eksik (ör. `missingSteps: 'fail-on-run'`) giderilebilir; değişiklik `ciktilar.degisen_dosyalar`'a ve `oneri`
   geri bildirimine yazılır, orkestratör tutulup tutulmayacağını insana sorar.
3. **Yayınlamaz.** Test panosu, Jira yorumu, bug kaydı ve `bilinen-hatalar.json` girdisi orkestratörün işidir ve insan
   onayından sonra yapılır. İşçi yayınlanacak içeriği hazırlayıp `ciktilar`'a yazabilir.
4. **Skill'in kendi kuralları değişmez.** Hedef repo salt okunurdur; assertion gevşetilmez; `test-heal` yasakları
   aynen geçerlidir. İşçi modu yalnızca *kime sorulduğunu* değiştirir.
5. **Bitince sonucu yazar ve doğrular:**
   ```bash
   node <skills>/_shared/tools/kosu-durumu.mjs sonuc <hub>/kosular/<koşu> <sonuc_yolu>
   ```
   Doğrulama hatası verirse dosyayı düzeltip tekrar çalıştırır. Sonuç yazılmadan görev bitmiş sayılmaz.
6. **Başsız modda komut biçimi** (görevde `girdi.basiz: true` ya da orkestratör istemi öyle diyorsa): CI izin listesi
   her komutu ayrı denetler. Her komut tek başına: `;` / `&&` / `|` zinciri, `$(…)`, değişken ataması, `cd` yok.
   Hedef repoda git `git -C <local_path> …`; dosya okumak ve listelemek için `Read` / `Glob` / `Grep` (kabukta `cat`,
   `ls`, `find` değil); eklenti dosyalarını okumak için de `Read`. Reddedilen komutu başka biçimde zorlamaz,
   `geri_bildirim`'e (`on-kosul-eksik`) yazar.
