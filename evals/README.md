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
6. **Puanlama:** Değerlendirme oturumu, cevap anahtarındaki ölçütlere göre şunları sayar:
   - bulunan / kaçan hatalar,
   - yanlış alarmlar ve her birinin kaynağı (bilgi tabanı mı, skill kuralı mı),
   - kural ihlalleri.

   Sonuç, arşiv klasöründeki koşu kaydına ve cevap anahtarının koşu notlarına yazılır.
7. **Geri besleme:** Yanlış alarm ya da kaçan hata bir skill kuralından kaynaklanıyorsa, kural bu repoda düzeltilir.
   Değişiklik bir sonraki koşuda doğrulanır.

## Bu ortamdaki fixture

- Uygulama: `~/Desktop/qa-sandbox-app`. Sahte origin: `~/Desktop/qa-sandbox-origin.git`. Feature dalının test
  ortamı kopyası: `~/Desktop/qa-sandbox-deploy`.
- Hub: `~/Desktop/qa-sandbox-hub`.
- Cevap anahtarı ve scriptler (`check-fixture.mjs`, `reset-for-run.mjs`): `~/Desktop/qa-sandbox-answer-key/`.
  Bu klasör yalnızca değerlendirme oturumunda açılır.
- Arşiv: `~/Desktop/qa-sandbox-runs/<zaman damgası>/`.
