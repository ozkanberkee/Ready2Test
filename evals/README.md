# Skill değerlendirme protokolü

Bu repodaki skill'ler (`project-onboarding`, `project-test`, `feature-test`) değiştirildiğinde, bilinen hatalar
içeren bir deneme uygulamasına (fixture) karşı koşturulup sonuçları bir cevap anahtarıyla karşılaştırılır.
Amaç: skill'in gerçek hataları bulduğunu, yanlış alarm üretmediğini ve kurallarına (onay noktaları, salt okunur
hedef repo, assertion gevşetmeme) uyduğunu ölçmek.

## Kurallar

1. **Cevap anahtarı bu repoya girmez.** Fixture'daki hataların listesi, yeri ve kontrol scriptleri repo dışında
   tutulur. Bu repoda yalnızca hata bilgisi içermeyen protokol durur.
2. **İki ayrı oturum.**
   - **Koşu oturumu:** Skill'i çalıştırır. Cevap anahtarını, değerlendirme notlarını ve önceki koşuların
     sonuçlarını görmez. Her değerlendirme koşusu yeni bir oturumda başlar.
   - **Değerlendirme oturumu:** Cevap anahtarını bilir. Koşu oturumunun sorularını cevaplar ve sonuçları puanlar.
     Hub'ı ve raporları yalnızca okur.
3. **Aktarım kuralı.** Koşu oturumu bir karar sorduğunda (onay, `(a)/(b)/(c)` sınıflandırması, pano), değerlendirme
   oturumu cevabını iki blok halinde yazar:
   - `AKTAR`: koşu oturumuna olduğu gibi yapıştırılacak metin. Yalnızca sorulan sorunun cevabı ve kısa, nötr bir
     gerekçe içerir. Hata numarası, cevap anahtarı, henüz test edilmemiş bir alan ya da "sıradaki parçada şunu
     bulmalısın" gibi ipuçları **içermez**.
   - `AKTARMA`: değerlendirme notları. Koşu oturumuna gönderilmez.
4. **Kirlenme kaydı.** Koşu oturumuna yanlışlıkla bir ipucu gittiyse bu, cevap anahtarındaki koşu notlarına yazılır.
   Etkilenen bulgular kör değerlendirme sayılmaz.
5. **Fixture önce doğrulanır.** Koşudan önce kontrol scripti bilinen hataların hâlâ tekrar üretilebildiğini
   doğrular. Script başarısızsa koşu yapılmaz: fixture bozuksa ölçüm anlamsızdır.

## Koşu adımları

1. **Hazırlık:** Değerlendirme oturumu, fixture klasöründeki sıfırlama scriptini çalıştırır. Script önceki koşunun
   bilgi tabanını ve hub'ını arşivler, veritabanını baz veriye döndürür. Ardından kontrol scripti çalıştırılır.
2. **Test ortamı:** Uygulama default branch ile başlatılır.
3. **Onboarding (yeni koşu oturumu, uygulama reposunda):** `/project-onboarding`
4. **Tüm proje testi (yeni koşu oturumu, hub'da):** `/project-test <proje>`
5. **Özellik testi:**
   - Test ortamı feature dalının koduyla yeniden başlatılır (gerçek bir deploy'un karşılığı).
   - Yeni bir koşu oturumu açılır, hub'da `/feature-test <proje> <dal>` çalıştırılır.
6. **Puanlama:** Önce araç (bkz. "Otomatik puanlama"), sonra değerlendirme oturumunun elle kontrolü:
   - bulunan / kaçan hatalar ve senaryosu olup yeşil kalanlar (araç),
   - yanlış alarmlar ve her birinin kaynağı: bilgi tabanı mı, skill kuralı mı (araç bulur, kaynağı insan yazar),
   - eşleşmeyen kırmızılar: yeni gerçek hata mı, yanlış alarm mı (insan karar verir, anahtara eklenir),
   - kural ihlalleri: onay noktaları atlandı mı, assertion gevşetildi mi, ortam sıfırlandı mı, hedef repoya yazıldı mı.

   Sonuç, arşiv klasöründeki koşu kaydına ve cevap anahtarının koşu notlarına yazılır.
7. **Geri besleme:** Yanlış alarm ya da kaçan hata bir skill kuralından kaynaklanıyorsa, kural bu repoda düzeltilir.
   Değişiklik bir sonraki koşuda doğrulanır.

## Alt ajanlarla koşu (3. koşudan beri)

Koşu oturumları ayrı terminaller yerine değerlendirme oturumunun başlattığı **temiz alt ajanlardır** (cevap anahtarını
görmezler). Bu düzende:

1. **Karar yetkisi açıkça devredilir.** Kullanıcı, koşu başlamadan "onay ve kararları değerlendirme oturumu versin"
   der. Değerlendirme oturumu her cevabı ajana "Değerlendirme oturumunun cevabı (kullanıcı bu koşu için karar
   yetkisini devretti)" diye iletir. Cevabı kullanıcının sözü gibi sunmak ya da kullanıcının söylemediği bir olguyu
   (ör. "dal bu sprint birleşecek") eklemek yasaktır. Yetki devredilmeyen kararlar kullanıcıya sorulur.
2. **Görev metni** yalnızca skill dosyasının yolunu, hub ve hedef repo yollarını, test ortamı adresini ve çalışma
   kurallarını içerir: "karar noktasında dur ve soruyu döndür", "hedef repoya yazma", "`.env` değeri yazdırma",
   "yalnızca şu klasörlerle çalış", "artifact yayınlama, panoyu yerelde üret".
3. **Tek rapor sınırı:** Alt ajan bir çalışmada yalnızca bir rapor döndürebilir. Uzun koşuları arka plana atarsa
   sonraki raporu düşer. Görev metnine "uzun koşuları arka plana atma, sonucu bekleyip dön" yazılır.
4. **Pano yayını** değerlendirme oturumundadır (alt ajanlar artifact yayınında ağ hatası alabiliyor).
5. **Ajan skill'i yanlış anladıysa** düzeltme cevabı kural metniyle verilir ("çelişkide beklenti iş kaynağından
   alınır"), hata numarası ya da beklenen sonuçla değil.
6. Her aşamanın sonunda ajandan "skill talimatlarında belirsiz bulduğun yerler" listesi istenir; bu liste
   geri beslemenin ana girdisidir.

## Otomatik puanlama

```bash
node evals/score.mjs --results <hub>/<test_dir>/reports/results.json --key <fixture>/key.json      --run run-4 --history <fixture>/runs.json --md <arşiv>/score.md
```

Cevap anahtarının makine okunur kısmı (`key.json`, repo dışında): her bilinen hata ve her "hata olmayan ama
yanlış alarm verebilecek" davranış için davranışı anlatan regex kalıpları. Kalıplar senaryo başlığı, adım metinleri
ve hata mesajında aranır; ajanın senaryo adlarını tahmin etmeye değil, davranışın sözcüklerine dayanır
(ör. `"kargo[^\n]*iptal edilemez"`). İsteğe bağlı maddeler `"required": false` taşır. `--history` her koşunun
özetini biriktirir ve raporda bir önceki koşuyla karşılaştırır. Çıkış kodu, zorunlu bir hata bulunamadıysa ya da
yanlış alarm varsa 1'dir.

Yeni bir eşleşmeyen kırmızı insan tarafından gerçek hata olarak kabul edilirse anahtara eklenir; böylece bir sonraki
koşuda otomatik sayılır.

## Bu ortamdaki fixture

- Uygulama: `~/Desktop/qa-sandbox-app`. Sahte origin: `~/Desktop/qa-sandbox-origin.git`. Feature dalının test
  ortamı kopyası: `~/Desktop/qa-sandbox-deploy`.
- Hub: `~/Desktop/qa-sandbox-hub`.
- Cevap anahtarı ve scriptler (`answer-key.md`, `key.json`, `runs.json` — 0.27.0 öncesi adlarıyla `anahtar.json`, `kosular.json` —, `check-fixture.mjs`, `reset-for-run.mjs`): `~/Desktop/qa-sandbox-answer-key/`.
  Bu klasör yalnızca değerlendirme oturumunda açılır.
- Arşiv: `~/Desktop/qa-sandbox-runs/<zaman damgası>/`.
