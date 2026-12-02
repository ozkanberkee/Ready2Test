# Vaka çalışması: Ready2Test

Ready2Test, bir yazılım projesinin kodundan bilgi tabanı çıkaran ve bu bilgi tabanından çalıştırılabilir BDD testleri
(Gherkin + playwright-bdd) üreten Claude Code skill'leri ve araçlarıdır. Bu yazı aracın ne yaptığını değil, **ne kadar
işe yaradığını nasıl ölçtüğümü** ve ölçümün aracı nasıl değiştirdiğini anlatıyor.

## Kısaca

| | Sonuç |
|---|---|
| Deneme uygulaması, 3 kör koşu | Bilinen 11 hatadan bulunan: **7 → 8 → 10**; yanlış alarm: **1 → 0 → 0** |
| Açık kaynak pilot (Bagisto 2.5.0, satış domain'i) | 71 senaryo; **8 uygulama hatası adayı**; bilgi tabanının koddan işaretlediği 5 çelişkiden **4'ü canlıda doğrulandı** |
| Test onarımı denemesi (arayüz değişikliği) | Arayüz yüzünden kırılan **21 test onarıldı**; bilinen hataları gösteren **4 test kırmızı bırakıldı** |
| OpenAPI → zod üreticisi | Canlı Petstore yanıtları ve 16 kenar durum; zod 3 ve zod 4'te aynı sonuç |
| Aracın kendi testleri | 49 birim/entegrasyon testi (`node --test`) |

## Problem

Test otomasyonunun pahalı kısmı test kodu yazmak değil, **neyin test edileceğine karar vermek**: iş kurallarını,
durum geçişlerini, yetkileri ve yan etkileri koddan ya da dağınık dokümanlardan çıkarmak. Büyük dil modelleri bu işi
hızlandırabilir, ama iki tehlikesi var:

1. **Uydurma beklenti.** Model kodu yanlış genellerse, uygulamada olmayan bir hata "bug" diye raporlanır. QA ekibinin
   güvenini en hızlı bitiren şey yanlış alarmdır.
2. **Yeşile boyama.** Kırmızı bir testi "düzeltmenin" en kolay yolu beklentiyi gevşetmektir. Bu, hatayı gizler.

Ready2Test'in tasarımı bu ikisine karşı kurulu: beklenti yalnızca bilgi tabanında açıkça yazan davranıştan türetilir,
her plan insan onayından geçer ve assertion gevşetmek kesin olarak yasaktır.

## Yaklaşım

```
hedef repo ──(project-onboarding)──▶ knowledge/  ──(project-test / feature-test)──▶ test planı
                                    domain kuralları,                                   │ insan onayı
                                    durumlar, yetkiler,                                 ▼
                                    olaylar, ekranlar                     test hub'ı: .feature + step'ler
                                                                          (hedef repodan ayrı)
                                                                                        │ koşu
                                                                                        ▼
                                                     kırmızı → sınıflandırma (test kodu / ortam / gerçek hata)
```

- **Bilgi tabanı madde madde kimliklidir.** Her kural, geçiş ve uç bir test maddesidir; senaryolar `@kb:` etiketiyle
  maddelere bağlanır. "Hangi kural test edilmedi?" sorusu böylece ölçülebilir.
- **Kod ile doküman çelişirse çelişki yazılır, çözülmez.** Hangisinin doğru olduğu ürün kararıdır.
- **Testler hedef projenin reposuna yazılmaz.** Ayrı bir "hub" reposunda yaşar; hedef repo yalnızca okunur.
- **Kırmızı bir test sınıflandırılır:** test kodunun hatası düzeltilir; ortam sorunu ön kontrolde tek bir mesajla
  durdurulur; davranış farkı insana gider.

## Nasıl ölçtüm

Bir test üretme aracının "iyi" olduğunu söylemek için hangi hataları bulması gerektiğini önceden bilmek gerekir.

1. **Deneme uygulaması.** Küçük bir pazar yeri uygulaması (satıcı, alıcı, yönetici paneli, REST API, olay kuyruğu)
   yazdım ve içine farklı katmanlara dağılmış **bilerek 6 hata** koydum (türleri ve yerleri bilerek burada yazılmıyor:
   bu dosya açık ve sonraki kör koşular onu okuyabilir). Koşular uygulamada **planlamadığım gerçek hatalar** da buldu; bunların 5'i anahtara eklendi ve anahtar
   11 hataya çıktı (3. koşunun bulduğu son hata puanlamaya katılmadı).
2. **Cevap anahtarı repo dışında.** Hataların listesi ve yeri bu repoya hiç girmedi. Aracı çalıştıran oturum anahtarı
   görmez; değerlendiren oturum görür ve yalnızca sorulan karara cevap aktarır. Yanlışlıkla ipucu sızarsa koşu
   "kirlenmiş" diye kaydedilir.
3. **Otomatik puanlama.** `evals/puanla.mjs`, Playwright sonuçlarını anahtarla eşleştirip her hatayı *bulundu*,
   *kaçtı* ya da *senaryo yazıldı ama yeşil* olarak; anahtarda karşılığı olmayan kırmızıları *yanlış alarm* olarak
   sayar.
4. **Her koşudan sonra yalnızca bulgulara göre düzeltme.** Liste tahmine göre değil, koşunun gösterdiğine göre
   önceliklendirildi.

## Sonuçlar

### Deneme uygulaması

| Koşu | Test | Bulunan / 11 | Kaçan | Yanlış alarm |
|---|---|---|---|---|
| 1 | 284 | 7 | 3 | 1 |
| 2 | 347 | 8 | 2 | 0 |
| 3 | 340 | 10 | 1 | 0 |

Koşular arasında ne değişti:

- **1. koşu:** Elle incelemede 3 kırmızının uygulama hatası değil, **bilgi tabanının yanlış genellemesi** olduğu
  görüldü (ör. bir parametre için "1–50 arası" yazılmış, kod 0'ı varsayılana çeviriyordu; bir panelin durum etiketleri
  diğerine taşınmıştı). Kural: kenar davranışı koddaki ifadeden birebir yazılır; belirsizse "doğrulanmadı" denir.
  Aynı koşuda suite her başlangıçta uygulamanın seed komutuyla **tüm ortamı sıfırlıyordu**. Deneme ortamında zararsız,
  paylaşılan bir test ortamında başkalarının verisini siler; yasaklandı.
- **2. koşu:** Yanlış alarm sıfıra indi. Step'lerde URL ve doğrudan HTTP çağrısı ESLint kuralıyla engellendi.
- **3. koşu:** Sıfırdan kurulan bir hub'la tekrarlandı; planlanan 6 hatanın 6'sı bulundu, ayrıca iki yeni gerçek hata
  çıktı (ikisi de asenkron işleme tarafında, bilgi tabanının işaretlemediği davranışlar).

### Açık kaynak pilot: Bagisto 2.5.0

Deneme uygulamasını ben yazdığım için oradaki başarı tek başına yeterli kanıt değil. Bu yüzden aracı hiç görmediği,
gerçek bir projede denedim: Laravel tabanlı açık kaynak e-ticaret platformu Bagisto (yerel Docker ortamı), satış
domain'i (sipariş ve fatura).

- Bilgi tabanı: tüm projede 443 madde; kapsamdaki 105 maddenin 54'ü bir senaryoya bağlandı, 51'i gerekçesiyle kapsam
  dışı (34'ü hedef reponun kendi testlerinde zaten kapsanıyor). Açıkta madde kalmadı.
- Suite: 71 senaryo (61 otomatik, 9 manuel/bloklu). Son koşuda 52 geçti, 9 kırmızı; **her kırmızı bir hata kaydına
  bağlandı, açıklanamayan kırmızı yok**.

Bulunan uygulama hatası adayları (Bagisto ekibine henüz bildirilmedi):

| | Bulgu | Nasıl görüldü |
|---|---|---|
| 1 | Log ya da mail altyapısı hatası sipariş oluşturmayı tamamen geri alıyor | Sipariş olayı DB işleminin içinde yayımlanıyor; hata yakalama bloğu da log yazamayınca işlem düşüyor |
| 2 | Sipariş numarası yarışı | Numara son kayda kilitsiz +1; paralel siparişlerde tekil anahtar çakışması, 500 |
| 3 | Cache deadlock'u fatura/iade isteğini sonuçsuz bırakıyor | Veritabanı cache'ine yazım işlem içinde; log'da deadlock |
| 4 | Bir sipariş durumunda başlıkta ham çeviri anahtarı | Şablon `pending_payment`, dil dosyası `pending-payment` |
| 5–8 | Ödenmiş fatura "Pending"e çekilebiliyor; kısmen sevk edilmiş sipariş "Completed" oluyor; kapalı ayara rağmen yeniden sipariş; fatura maili tüm faturaları "gönderildi" işaretliyor | Onboarding'in **koddan** işaretlediği çelişkiler; canlı ortamda doğrulandı |

**Testlerin kalitesi (koda bakarak, eleştirel):** Ne test edildiği güçlü: senaryolar iş dilinde ve kural kimliğiyle
bağlı, olumsuz durumlar (yasak geçişler, geçersiz miktarlar, yetkisiz kullanıcı) ayrı ayrı yazılmış, her senaryo kendi
verisini kuruyor, beklentiler gevşetilmemiş. Nasıl test edildiği orta seviyede:

- **Locator'lar kırılgan.** Page object, bileşen ve step dosyalarındaki 50 locator'ın 24'ü role/metin tabanlı, 7'si anlamlı öznitelik; 14'ü
  yapısal (`locator('div').filter(…).last()`), 1'i bir Tailwind stil sınıfı (`p.text-red-600`). Yapısal pay %28.
  Bagisto'da `data-testid` olmaması bunun bir kısmını zorunlu kılıyor, ama bir kısmı rol ve etiketle yazılabilirdi.
- **Kurulum uygulamanın iç form uçlarına bağlı.** Bagisto çekirdeğinde API olmadığı için sipariş/fatura kurulumu HTML
  formlarına istek atıyor (CSRF jetonu sayfadan, flash mesajı HTML'den okunuyor). Çalışıyor ama uygulamanın iç
  detayına sıkı bağlı.
- **Bazı doğrulamalar zayıf.** Bir red adımı form uçlarında yalnızca "başarı mesajı yok"a bakıyordu; bir step ise
  parametreye göre bazen arayüzden, bazen doğrudan HTTP ile çalışıyordu.
- **Kapsam rakamı iyimser.** 34 madde "hedef repoda test edilmiş" diye kapsam dışı sayıldı; oysa Bagisto'nun kendi
  testleri sahte mail/kuyrukla süreç içinde çalışıyor ve log/mail hatasını yakalamıyor.
- **Maliyet.** Suite'i yazan ajan yaklaşık 100 dakika ve ~500 bin token harcadı; 61 otomatik test bir koşuda ~5 dakika
  sürüyor; silinemeyen kayıtlar ortamda birikiyor.

Bu değerlendirme 0.18.0'da kurala ve araca dönüştü: stil sınıfı ESLint'te hata; yapısal seçici yalnızca
`// yapısal: <neden>` gerekçesiyle ve %25 bütçeyle (hub denetimi locator profilini çıkarıyor — deneme uygulamasının
hub'ında yapısal pay %1, Bagisto'da %28); red "başarı yok" ile doğrulanamaz; bir step tek katmanda çalışır.

Onboarding'in işaretlediği bir çelişki canlıda **üretilemedi**; bu, bilgi tabanının da yanılabildiğini ve canlı
doğrulamanın neden gerekli olduğunu gösteriyor (geri bildirim kuralı olarak eklendi).

### Pilotun aracın kendisinde bulduğu hatalar

Pilotun en değerli çıktısı Bagisto hataları değil, **kendi araçlarımın sessizce yanlış çalıştığı yerlerdi**:

- Kırmızı test sınıflandırıcısı Türkçe Gherkin adımlarını (Diyelim ki / Eğer / O zaman) tanımıyordu; her adımı "kanca"
  sayıyor, kurulumda kırılan senaryoları "beklenti tutmadı" diye gösteriyordu.
- Hub denetim aracı `Eğer` ile başlayan adımları tanımadığı için kullanılan step'leri "kullanılmıyor" diye raporluyordu.
  İkisi de resmi Gherkin anahtar sözcük listesine bağlandı ve regresyon testi aldı.
- Bir senaryo **sessiz yeşil** veriyordu: toplu güncellemenin ajax yanıtı beklenmeden "değişmedi" doğrulanıyordu, yani
  reddedilmesi gereken işlem kabul edilse bile test geçiyordu. Kural oldu.
- Uygulamadaki gerçek bir yarış durumu "iki ardışık yeşil koşu" ölçütünü imkânsız kılıyordu. Testleri sıraya sokmak
  hatayı gizlerdi. Çözüm: kanıtlı hatalar bir kayda girer, bitti tanımı "iki koşuda açıklanmamış kırmızı yok" olur.

### Test onarımı

Deneme uygulamasının arayüzünde element id'lerini ve buton kancalarını değiştiren bir dal hazırladım. `test-heal` suite'i
bu dala karşı koşup her kırmızıyı sınıfladı: yalnızca locator değişikliğinden kırılan 21 test onarıldı; bilinen
uygulama hatalarını gösteren 4 test **dokunulmadan** kırmızı bırakıldı ve insana raporlandı.
Onarım assertion, beklenen değer, timeout ve retry'a dokunamaz; yalnızca page object ve step bağlantısını değiştirir.

## Sınırlar

- Deneme uygulamasını ve hatalarını aynı kişi tasarladı; kör değerlendirme protokolü bunu azaltır ama ortadan kaldırmaz.
- Her koşu bir kez yapıldı. Dil modelinin çıktısı deterministik değil; koşular arası farkın bir kısmı gürültü olabilir.
- Pilot tek bir domain'de ve yerel bir Docker ortamında yapıldı; paylaşılan bir kurum test ortamında henüz denenmedi.
- OpenAPI → zod üreticisi gerçek bir kurum API'sinde henüz kullanılmadı.
- Bagisto bulguları bakımcılar tarafından doğrulanmadı; "aday" olarak okunmalı.
- Üretilen UI testlerinin bakım maliyeti (kırılgan locator'lar, iç form uçlarına bağlı kurulum) henüz bir sürüm
  yükseltmesiyle ölçülmedi; test onarımı bu maliyeti azaltır ama ortadan kaldırmaz.

## Öğrendiklerim

- **Ölçüm olmadan iyileştirme tahmindir.** Her kural değişikliği bir koşunun gösterdiği somut bir hatadan çıktı.
- **Yanlış alarm, kaçan hatadan daha pahalı.** Kaçan hata bir sonraki koşuda bulunur; yanlış alarm aracın tüm
  çıktısına güveni bitirir. En çok emek bilgi tabanının kesinliğine gitti.
- **Kendi araçların da test edilmeli.** Pilotun en önemli bulguları denetim araçlarımın Türkçe senaryolarda sessizce
  hiçbir şey denetlemediğiydi.
- **Kırmızı bir test bir sinyaldir.** Bilinen bir hatayı kayda bağlamak ile onu gizlemek arasındaki fark, bitti
  tanımının açıkça yazılmasında.

## Katkı

İlk sürüm (çekirdek skill'ler ve test standardı): coskunates. Deneme uygulaması, değerlendirme düzeni, ölçüm araçları,
hub denetimi, test onarımı, test panosu, pilot ve sonraki tüm geliştirmeler: berke.ozkan. Geliştirme Claude Code ile
yapıldı.
