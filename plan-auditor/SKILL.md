---
name: plan-auditor
description: Independent expert review of a Nöbetçi test plan (and, after writing, of its step code) through the eyes of a senior test automation engineer, before the plan reaches the human for approval. Reads only the plan file, the target project's knowledge base, the test standards and the hub's existing tests — never the author's conversation — and writes a findings report (audit-vN.md) with critical / major / minor findings: knowledge-base items left uncovered, missing negative and boundary cases, weak assertions ("no error" instead of a checked state change), rejections proven by absence, wrong layer, scenarios that cannot fail, non-isolated test data, invented expectations, open contradictions asserted one way, and mobile rules. It never edits the plan and never approves; the author fixes or answers each finding, critical findings must be closed before the plan is shown (at most two rounds), and approvals stay with the human. Used by project-test and feature-test (test-plan-approval A.1 and D.1) and by the orchestrator as a worker; a user can also run it on any plan file ("bu planı denetle").
---

# plan-auditor

Test planını, insana gitmeden önce bağımsız bir test otomasyon uzmanı gözüyle inceleyen denetçi. Kod yazıldıktan sonra
step kodunu da kısaca denetler. Denetçi **önerir, onaylamaz**: planı değiştirmez, onay vermez, test koşmaz.

`<skills>` = bu skill klasörünün bir üstü; `_shared/` oradadır.

## Bağımsızlık

- Denetçi her zaman **yeni bir alt ajandır**: planı yazan modelin sohbetini, düşüncesini ve gerekçelerini görmez.
  - Yalnızca aşağıdaki dosyaları okur.
  - Yazarın açıklaması plan dosyasında yazmıyorsa yoktur.
  - Plan bir şeyi açıklamıyorsa bu bir bulgudur.
- Aynı model kullanılır, bağlam temizdir. Farklı model kullanmak kullanıcı kararıdır ve `projects.yaml` →
  `orchestration` altında ayrıca ayarlanır. Bu sürümde böyle bir ayar yoktur.
- Denetçi **hiçbir dosyayı değiştirmez.** Yalnızca kendi raporunu yazar.
- Hedef repo salt okunurdur; hub'da test koşmaz, ortama istek atmaz.

## Girdi

| Alan | Zorunlu | Anlamı |
|---|---|---|
| `target` | evet | `plan` (onaydan önce plan denetimi) ya da `code` (D adımından sonra step kodu denetimi) |
| `plan` | evet | Denetlenecek plan dosyası, ör. `<hub>/runs/<koşu>/plan-v2.md` |
| `project` | evet | `projects.yaml`'daki proje adı (`local_path`, `test_dir`, `type` buradan) |
| `round` | hayır | Kaçıncı denetim turu (1 ya da 2). Varsayılan 1 |
| `previous_audit` | 2. turda | Önceki raporun yolu. 2. turda önceki bulguların kapanıp kapanmadığı denetlenir |
| `written_files` | `code`'da | Bu koşuda yazılan ya da değişen `.feature` / step / ekran nesnesi / servis dosyaları |

Kullanıcı elle çağırırsa ("bu planı denetle: <yol>") `target: plan`, `round: 1` varsayılır; proje `projects.yaml`'da
tek ise odur, değilse sorulur.

## Okunanlar

1. Plan dosyası.
2. Hedef projenin `knowledge/` dizini:
   - `index.md`; "Açık çelişkiler" listesi dahil.
   - `system/test-profile.md`.
   - Kapsamdaki domain'lerin bütün dosyaları.
   - Kapsamdaki ekranların `ui/` blokları.
3. `<skills>/_shared/test-standards.md`. Proje `type: mobile` ise `<skills>/_shared/mobile.md` da okunur.
4. Hub'daki mevcut `.feature` ve step dosyaları. Amaç tekrarı ve var olan step'leri görmek.
5. **İzlenebilirlik ölçümü.** Bilgi tabanının maddeleri planın `@kb` etiketleriyle karşılaştırılır. Plan henüz `.feature`
   değildir; araç planın gherkin bloklarını katalog olarak okur:
   ```bash
   node <skills>/_shared/tools/traceability.mjs --kb <local_path>/knowledge --plan <plan> --scope <plandaki domain'ler> \
     --out-of-scope <hub>/<test_dir>/kb-out-of-scope.json --out <scratch>/plan-coverage.json
   ```
   - `open` maddeler P1'in adaylarıdır. Plan metninde gerekçesiyle "kapsanmadı" diye yazılmış olanlar bulgu değildir.
   - `orphanTags` bilgi tabanında olmayan `@kb` kimlikleridir: yazım hatası ya da uydurma madde → P5.
   - Araç çalışmazsa maddeler domain dosyalarının `##` başlıklarından elle çıkarılır ve raporda bu yazılır.

## Plan denetimi (`target: plan`)

Her bulgu bir **kontrol kimliği**, bir **önem** ve bir **öneri** taşır. Önemler:

- **kritik:** Plan bu haliyle yanlış güven verir. Hatalı bir davranış testi geçebilir, ya da yanlış bir şey bug diye
  raporlanabilir. Kapanmadan plan insana gitmez.
- **önemli:** Kapsam ya da dayanıklılık eksiği. Kapanması beklenir; gerekçeyle bırakılabilir.
- **küçük:** Okunabilirlik, isimlendirme, tekrar.

| # | Kontrol | Varsayılan önem |
|---|---|---|
| P1 | Kapsamdaki her bilgi tabanı maddesi ya bir senaryoya bağlı (`@kb`) ya da planda gerekçesiyle "kapsanmadı" diye yazılı. Gerekçesiz açık madde | kritik |
| P2 | `@risk:high` her domainde en az bir negatif senaryo; `validation.md` alanlarında sınır değerleri (alt, üst, üst+1, boş, tip dışı) | kritik (high), önemli (diğer) |
| P3 | **Then gücü.** Durum değiştiren her senaryo değişen durumu yeniden okuyarak doğrular. Yalnızca "başarılı / hata yok / 200" yetmez | kritik |
| P4 | **Red, yokluğa bakılarak doğrulanmaz.** Reddin kendi işareti (hata kodu, mesaj, alan) ve durumun değişmediği doğrulanır | kritik |
| P5 | **Beklenen değer bilgi tabanından gelir.** Then'deki değer, kod ya da mesaj bir KB maddesine dayanmıyorsa uydurmadır. Dayanak yazılı değilse bulgu | kritik |
| P6 | **Açık çelişki.** `index.md` → "Açık çelişkiler"deki bir madde planda tek yönde doğrulanıyorsa, planda "çelişki N: bu beklenti seçildi, gerekçe" notu ve kullanıcıya soru var mı? | kritik |
| P7 | **Senaryo kırılabilir mi?** Mock, sabit veri ya da yanlış katman yüzünden davranış bozulsa da geçecek senaryo. Ör.: API kuralı mock'lu UI'dan; sunucu çağrısına `page.route` | kritik |
| P8 | **Katman** (`test-standards.md` §2). Kural, validasyon ve yetki API'dan; UI yalnızca kritik akış ve UI'a özgü davranış. `ui_primary` istisnası gerekçeli mi? | önemli |
| P9 | **Test verisi izolasyonu** (§7). Paylaşılan kayıt değiştiriliyor ama geri alınmıyorsa ya da global ayar `@seri` olmadan değişiyorsa: paralel koşuda başka senaryoyu bozar | kritik; yalnızca temizlik eksikse önemli |
| P10 | **Otomasyon kararı** (§2.2). `@manual` gerekçeli mi? Otomasyonun değer katmadığı senaryo otomatik mi yazılmış? | önemli |
| P11 | **Tekrar.** Aynı davranışı iki senaryo ya da hub'daki mevcut bir senaryo zaten doğruluyor | küçük; aynı veriyle birebir tekrarsa önemli |
| P12 | **Gherkin** (§3). İş dili; teknik detay (selector, HTTP metodu, tablo) yok; bir senaryo bir davranış; Outline başlıkları tekil | küçük |
| P13 | **Etiketler** (§9): `@domain`, `@layer`, `@risk`, `@kb`; mobilde `@platform` | önemli |
| P14 | **Risk ve sıra.** Yüksek riskli davranışlar planın başında; `@smoke` kritik akışlarda | küçük |
| P15 | **Mobil** (`mobile.md`). iOS'un koşulmayacağı planda yazılı mı? Platform farkı olan ekranlarda iki kimlik var mı? `byText` gerekçeli mi? Push, kamera ve biyometri `@manual` mı? | önemli |
| P16 | **Kararsızlık riski.** Zaman, sıralama, sayfalama ya da asenkron sonuca sabit beklentiyle bakan senaryo (§6, §11) | önemli |

Kurallar:
- Bulgu somuttur: senaryo kimliği ya da plan satırı, KB maddesi ve standart bölümü verilir. "Daha fazla negatif test
  eklenebilir" gibi genel cümle bulgu değildir.
- Her bulguya bir **öneri** eşlik eder: eklenecek senaryonun Gherkin taslağı ya da değişecek Then cümlesi.
- Denetçi kapsamı genişletmez. Kapsam dışı domain için bulgu yazılmaz; en fazla "kapsam notu" olarak tek satır.
- Emin olunamayan bulgu **önemli**den yüksek verilmez ve "doğrulanmadı" diye işaretlenir.
- 2. turda önce önceki bulgular tek tek kapatılır: `kapandı`, `gerekçeyle bırakıldı` ya da `açık`. Gerekçe yeterli değilse
  bulgu açık kalır ve nedeni yazılır. Yeni bulgu yalnızca planın değişen kısmı için yazılır.

## Kod denetimi (`target: code`)

D adımından sonra, E'den (koşudan) önce. Yalnızca `written_files` okunur.

| # | Kontrol | Önem |
|---|---|---|
| C1 | Then step'inin gövdesinde doğrulama yok ya da yalnızca HTTP durum kodunu doğruluyor (durum değiştiren senaryoda) | kritik |
| C2 | Step metni ile gövde uyuşmuyor: Then "X değişmedi" diyor ama gövde X'i okumuyor | kritik |
| C3 | Anlık okuma + `expect(boolean)` (§5.3); mobilde `mobile-expect` dışında doğrulama; `waitForTimeout` / `pause` | önemli |
| C4 | Doğrulama page object, ekran nesnesi ya da serviste (§4.5, §5.4) | önemli |
| C5 | Test verisi oluşturuluyor ama teardown'da silinmiyor; `test-` öneki yok (§7 kural 9) | önemli |
| C6 | Mock ya da sabit dönüş, testin doğruladığı davranışı devre dışı bırakıyor (P7'nin kod karşılığı) | kritik |
| C7 | Locator kuralları (§5.2, `mobile.md` §7) | küçük; XPath ise önemli |

Kod denetimi plandaki senaryo metnini değiştirmeyi önermez. Öneri metin değişikliği gerektiriyorsa bulgu "plan
değişikliği gerekiyor" diye işaretlenir ve insana gider.

## Çıktı

Plan denetimi: `<plan klasörü>/audit-v<N>.md` (N = denetlenen planın sürümü). Kod denetimi: `audit-code-v<N>.md`.

```markdown
# Plan denetimi — <koşu> / plan-vN.md (tur <1|2>)
Kritik <a> · önemli <b> · küçük <c> · KB maddesi <kapsanan>/<toplam> (gerekçeli kapsam dışı <d>)
Harcanan: <dakika> dk, <token> token   (biliniyorsa; bilinmiyorsa satır yazılmaz)

## Önceki bulgular (yalnızca 2. tur)
| # | Bulgu | Durum | Not |

## Bulgular
| # | Önem | Kontrol | Yer (senaryo / satır) | Bulgu | Dayanak (KB / standart) | Öneri |

## Önerilen senaryolar
<her öneri için Gherkin taslağı; bulgu numarasıyla>

## Kapsam notları
<kapsam dışı ama dikkat çekici şeyler; en fazla 5 satır>
```

Rapor kullanıcının dilinde yazılır. Gherkin taslakları senaryo dilinde (`scenario_language`) yazılır.

## Yazarın yanıtı ve döngü

Bu kısım denetçinin değil, planı yazan skill'in işidir (`_shared/test-plan-approval.md` → A.1).

1. Yazar her bulguya planın sonundaki `## Denetim yanıtları` tablosunda yanıt verir: `düzeltildi` (planın neresinde) ya
   da `gerekçeyle bırakıldı` (gerekçe). Kritik bir bulgu "bırakıldı" olamaz. Yazar bulguya katılmıyorsa
   `itiraz` yazar; kararı insan verir.
2. Kritik bulgu kaldıysa 2. tur yapılır: yeni plan sürümü, yeni denetçi alt ajanı, `previous_audit` ile.
3. **En fazla 2 tur.** 2. turdan sonra hâlâ kritik bulgu varsa döngü durur. Plan, açık kritik bulgular en üstte
   işaretlenmiş olarak insana gider.
4. İnsan planı, son denetim raporunu ve yanıt tablosunu birlikte görür. Onay 1 ve Onay 2 değişmez.

## İşçi modu (orkestratör)

Görev dosyası verilmişse (`../_shared/orchestration/contract.md` → "İşçi modu kuralları") yalnızca `apply` modu vardır.

- Girdi görevin `input`'udur: yukarıdaki tablo.
- Rapor koşu klasörüne yazılır; yolu `outputs.report`'a girer.
- Sayılar `outputs.audit`'e yazılır: `{ "critical": a, "major": b, "minor": c, "kb_covered": x, "kb_total": y }`.
- Sonuç her zaman `done`'dır. Bulgular karar değil girdidir; ne yapılacağına politika karar verir.
- Bilgi tabanı ya da plan dosyası yoksa sonuç `failed` + `missing-precondition` olur.
