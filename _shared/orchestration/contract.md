# Ortak Prosedür: Orkestratör ↔ işçi sözleşmesi

`orchestrator` skill'i ile işçi skill'ler (`project-onboarding`, `feature-test`, `project-test`, `test-heal`,
`hub-audit`, `plan-auditor`) arasındaki tek iletişim yolu bu dosyada tanımlanan iki dosyadır: **görev** (task) ve **sonuç** (result).
Bu dosya bir skill değildir. Kararların kuralları: `policy.md`. Kayıt aracı: `../tools/run-state.mjs`.

Şemalar: `../schemas/task.schema.json`, `../schemas/result.schema.json`. `run-state.mjs` görev dosyasını kendisi
yazar ve sonuç dosyasını kayda almadan önce doğrular. Dosya adları, JSON anahtarları ve değerler İngilizcedir
(`docs/naming.md`); 0.27.0 öncesi hub'lar `../tools/migrate-hub.mjs` ile taşınır.

## Koşu klasörü

Her koşu hub'da kendi klasörünü alır (`<hub>` = hub kökü, `projects.yaml`'ın bulunduğu dizin):

```
<hub>/runs/<run>/
  state.json        # mevcut durum, geçiş geçmişi, sayaçlar, bütçe ve harcanan (yalnızca araç yazar)
  decisions.jsonl   # her karar bir satır; yalnızca eklenir
  approvals.jsonl   # her insan onayı bir satır; onaylanan dosyanın sha256'sıyla
  tasks/NN-<worker>.json
  results/NN-<worker>.json
  plan-v1.md, plan-v2.md, repair-v1.md …   # işçilerin onaya sunduğu planlar
  audit-v1.md, audit-code-v1.md …          # plan-auditor raporları (R20)
  pending.md        # koşu beklerken neyin beklendiği (CI log'unun sonunda da basılır)
  report.md         # kapanış raporu
```

- `<run>` = ticket kimliği (`PROJ-123`), dal/MR kimliği (`MR-45`) ya da `<project>-<YYYYMMDD>-<n>`.
  Harf, rakam, `.`, `_`, `-`.
- `decisions.jsonl` ve `approvals.jsonl` denetim izidir; hub git deposuysa commit edilir. Ağır çıktılar
  (`reports/`, ekran görüntüleri) bugünkü gibi `.gitignore`'dadır; sonuç dosyası onlara yol olarak işaret eder.
- `state.json`'u elle düzenleme. Durumu yalnızca `run-state.mjs` değiştirir; geçersiz geçişi reddeder.

## Görev (orkestratör yazar, işçi okur)

```json
{
  "run": "PROJ-123",
  "task": 3,
  "worker": "feature-test",
  "mode": "apply",
  "input": { "ticket": "PROJ-123", "project": "shop-api" },
  "approved_plan": "plan-v2.md",
  "approval_digest": "3fa9c1…",
  "limits": { "fix_rounds": 3, "minutes": 25 },
  "result_path": "results/03-feature-test.json",
  "created": "2026-12-03T11:30:00+03:00"
}
```

| Alan | Anlam |
|---|---|
| `mode` | `plan`: onay noktasına kadar git, planı dosyaya yaz, dur. `apply`: onaylı planla devam et. Onay noktası olmayan `hub-audit` ve `plan-auditor` yalnızca `apply` alır. `apply` görevi için gereken onay: feature-test ve project-test → `approval2`, test-heal → `repair`, project-onboarding → `kb-refresh`. |
| `input` | Skill'in sohbette alacağı girdinin aynısı: ticket / dal / MR, proje, kapsam açıklaması, kullanıcı eklentileri (`extra_scenarios`), insan kararları (`decisions`), değişiklik isteği (`change`), başsız mod (`headless: true`). |
| `approved_plan` | Koşu klasörüne göre yol. `apply` modunda onay noktası olan işçiler için zorunludur. Araç, görevi yazmadan önce bu dosyanın son onayının geçerli olduğunu (özet eşleşiyor) doğrular. |
| `limits` | `fix_rounds`: yeni yazılan kodun kendi kırığı (§10 A) için senaryo başına en çok tur. `minutes`: bu görevin süre tavanı. |
| `result_path` | Sonucun yazılacağı yer (koşu klasörüne göre). |

## Sonuç (işçi yazar, orkestratör okur)

```json
{
  "run": "PROJ-123",
  "task": 3,
  "worker": "feature-test",
  "status": "needs-human",
  "summary": "8 scenarios: 7 green, 1 red (2 runs)",
  "outputs": {
    "results": "reports/results.json",
    "failures": "runs/PROJ-123/failures.json",
    "written_scenarios": ["A1", "A2", "A3", "A4", "U7"]
  },
  "feedback": [
    { "type": "assertion", "scenario": "A4", "step": "Then", "expected": "409", "actual": "200",
      "source": "rules.md#cancel-after-shipping" }
  ],
  "questions": [],
  "spent": { "minutes": 18, "tokens": 142000 }
}
```

`summary`, `detail` ve `questions` insan için yazılır (kullanıcının dili); anahtarlar ve değerler İngilizcedir.

`status` beş değer alır:

| Değer | Ne zaman | Orkestratör |
|---|---|---|
| `done` | İş bitti, insana sorulacak bir şey yok. | Sıradaki adıma geçer. |
| `awaiting-approval` | `plan` modu planı yazdı (`outputs.plan`). | Planı insana sunar (politika: onay noktaları). |
| `needs-human` | İşçinin kuralı insana sor diyor (assertion, kapsam belirsiz, kanıt yetersiz…). | `feedback` ve `questions`ı insana taşır. |
| `waiting` | Dış bir koşul eksik: dal push edilmemiş, ortam dalı çalıştırmıyor. | Koşuyu `waiting`e alır. |
| `failed` | İşçi işini yapamadı (ön koşul, araç hatası, bütçe). | `feedback`'e göre; yoksa insana. |

`outputs` serbesttir, ama şu anahtarlar tanınır: `plan` (koşu klasörüne göre plan dosyası), `branch_commit` (planın
dayandığı dal commit'i, tam hash; R18 bununla karşılaştırır), `results` (Playwright JSON), `failures`
(`classify-failures.mjs --json` çıktısı), `written_scenarios` (bu görevde yazılan ya da değiştirilen senaryo
kimlikleri; R12 bu listeyle "bu koşuda yazıldı" ile "önceden vardı"yı ayırır), `changed_files`, `report`
(heal/denetim raporu), `audit` (`plan-auditor`: `{critical, major, minor, kb_covered, kb_total}`; R20 bununla
karar verir), `board` (pano URL'si, yalnızca yayın onayından sonra).

`spent`: işçinin bildiği kadarıyla süre (dakika) ve token. Bilinmiyorsa alan yazılmaz; uydurulmaz. Alt ajan
olarak çalışan işçi kendi token kullanımını genelde bilmez; o zaman orkestratör ölçülen kullanımı
`run-state.mjs spend` ile yazar (bir görev bir kez sayılır). `usd` (isteğe bağlı): `cost.mjs` ile alt ajanın kayıt
dosyasından hesaplanan API liste fiyatı karşılığı; token/süre kaydı olan göreve sonradan bir kez eklenebilir.

`input.approved_extra` (yalnızca `apply`): onayla birlikte kabul edilmiş küçük ek (policy.md → "Onay noktaları"). İşçi
onu onaylı planın parçası gibi uygular; başka plan dışı değişiklik yapmaz.

`input.audit` (`plan` görevi, feature-test / project-test): denetçi raporunun yolu (R20). İşçi planı düzeltir, yeni
plan dosyasına yazar ve sonuna `## Denetim yanıtları` tablosunu ekler (test-plan-approval A.1). Kapsam dışına çıkmaz.

`input.code_audit` (`apply` görevi): kod denetimi raporunun yolu. İşçi yalnızca kritik bulguları aynı onaylı planla düzeltir
ve senaryoları yeniden koşar; senaryo metnini değiştirmez (gerekiyorsa `needs-human`). Koşu kodu yazıldıktan sonra
yapıldığı için işçi modunda kod denetimi E'den sonra gelir; düzeltme koşusu bunu telafi eder.

`input.refresh` / `input.drift` (`project-onboarding`): bilgi tabanı yenilemesi (onboarding 5.6). `drift`, koşu
klasöründeki `kb-drift.mjs --json` çıktısının yoludur; kapsam onunla sınırlıdır (`stale` kapsamlar, `unmapped` dosyalar).

## Geri bildirim türleri

| `type` | Gönderen | Anlamı | Zorunlu alanlar |
|---|---|---|---|
| `kb-stale` | feature-test, project-test | Bilgi tabanı kapsamı etkileyen commit'lerin gerisinde. | `detail` |
| `env-mismatch` | feature-test | Test ortamı dalı çalıştırmıyor ya da doğrulanamadı (feature-test 7.5). | `detail` |
| `locator-missing` | feature-test, project-test | Stabil locator yok; senaryo `@blocked` (§2 kural 6). | `scenario`, `detail` |
| `red` | feature-test, project-test, test-heal | Açıklanmamış kırmızı var; sınıflar `outputs.failures`'ta. | `detail` |
| `assertion` | Tüm test işçileri | §10 B: beklenti tutmadı; insan kararı. | `scenario`, `expected`, `actual` |
| `weak-evidence` | test-heal | Onarım için kanıt yok ya da çelişkili. | `detail` |
| `unclear-scope` | feature-test, project-test | Birden çok dal, belirsiz domain, çelişen iş kaynakları. | `detail` |
| `missing-precondition` | Tüm işçiler | Registry yok/geçersiz, bilgi tabanı yok, `.env` eksik. | `detail` |
| `budget` | Tüm işçiler | Görevin `limits`'i doldu. | `detail` |
| `suggestion` | Tüm işçiler | Geliştiriciye öneri (`data-testid`, birim testi), refaktör. Karar gerektirmez. | `detail` |

Her geri bildirim isteğe bağlı olarak `source` (KB dosyası, rapor satırı) ve `evidence` (yol listesi) taşıyabilir.

## İşçi modu kuralları (tüm işçiler)

Bir skill'e görev dosyası verildiyse skill **işçi modundadır**:

1. **Kullanıcıyla konuşmaz.** `AskUserQuestion` kullanmaz, onay beklemez. Skill'in "kullanıcıya sor" dediği her yerde
   soruyu `questions`'a, gerekçesini `feedback`'e yazar ve `needs-human` (ya da `awaiting-approval`) ile durur.
2. **Onay vermez, onay varsaymaz.** `apply` modunda onaylı plan dosyası görevde yazılıdır; plan dışına çıkmaz. Plan
   yetmiyorsa durur ve sorar. Tek istisna: planı uygulamayı engelleyen ve hub scaffold standardında zaten tanımlı bir
   eksik (ör. `missingSteps: 'fail-on-run'`) giderilebilir; değişiklik `outputs.changed_files`'a ve `suggestion`
   geri bildirimine yazılır, orkestratör tutulup tutulmayacağını insana sorar.
3. **Yayınlamaz.** Test panosu, Jira yorumu, bug kaydı ve `known-bugs.json` girdisi orkestratörün işidir ve insan
   onayından sonra yapılır. İşçi yayınlanacak içeriği hazırlayıp `outputs`'a yazabilir.
4. **Skill'in kendi kuralları değişmez.** Hedef repo salt okunurdur; assertion gevşetilmez; `test-heal` yasakları
   aynen geçerlidir. İşçi modu yalnızca *kime sorulduğunu* değiştirir.
5. **Kod dili İngilizcedir.** Gherkin (`# language` satırı yok, İngilizce anahtar sözcükler), step metinleri,
   tanımlayıcılar, dosya adları ve log/hata mesajları İngilizce yazılır. Plan ve rapor gibi insana sunulan metinler
   kullanıcının dilindedir. 0.27.0 öncesi Türkçe senaryo taşıyan hub'da (`scenario_language: tr`) mevcut dosyalar
   o dilde kalır; yeni dosya da aynı dilde yazılır, karışık dil yazılmaz.
6. **Bitince sonucu yazar ve doğrular:**
   ```bash
   node <skills>/_shared/tools/run-state.mjs result <hub>/runs/<run> <result_path>
   ```
   Doğrulama hatası verirse dosyayı düzeltip tekrar çalıştırır. Sonuç yazılmadan görev bitmiş sayılmaz.
7. **Başsız modda komut biçimi** (görevde `input.headless: true` ya da orkestratör istemi öyle diyorsa): CI izin
   listesi her komutu ayrı denetler. Her komut tek başına: `;` / `&&` / `|` zinciri, `$(…)`, değişken ataması, `cd`
   yok. Hedef repoda git `git -C <local_path> …`; dosya okumak ve listelemek için `Read` / `Glob` / `Grep` (kabukta
   `cat`, `ls`, `find` değil); eklenti dosyalarını okumak için de `Read`. Testler `npm --prefix <test_dir> test` ile,
   öneksiz koşulur: ticket filtresi (`INCLUDE_TICKETS`, `ONLY_TICKETS`) ve ortam değişkenleri CI işinin ortamında hazırdır
   (`env …` ya da `VAR=…` öneki izin listesinde yoktur). Reddedilen komutu başka biçimde zorlamaz,
   `feedback`'e (`missing-precondition`) yazar.
