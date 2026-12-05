# Ortak Prosedür: Mobil uygulama testleri

`<skills>` = bu dosyanın bulunduğu `_shared/` klasörünün bir üstü.

`project-onboarding`, `project-test`, `feature-test`, `test-heal` ve `hub-audit` tarafından, `projects.yaml`'da
`type: mobile` olan projelerde okunur. Bu dosya bir skill değildir; `test-standards.md`'nin mobil eki gibidir.
Burada yazmayan her konuda (Gherkin, katman kararı, test verisi, etiketler, sınıflama) `test-standards.md` geçerlidir.

## 1. Platform durumu

| Platform | Senaryo ve ekran locator'ı yazılır mı | Koşulur mu |
|---|---|---|
| Android | evet | evet: emülatörde (Windows, Linux, macOS) |
| iOS | evet | **yalnızca macOS'ta** (Xcode + simülatör). Başka işletim sisteminde `ios` projesi hiç tanımlanmaz |

- iOS senaryoları ve locator'ları Android'le birlikte yazılır. Böylece hub macOS'a taşındığında yalnızca ortam kurulur.
- macOS dışında koşulmamış bir iOS senaryosu hiçbir raporda "geçti" sayılmaz.
  - Plan ve koşu raporu bu senaryoları "koşulmadı: macOS gerekli" diye ayrı satırda sayar.
  - Kırmızı da sayılmazlar.
  - Pano yalnızca koşulan projeyi (`android`) gösterir.
- iOS locator'ı koddan çıkarılır; hiçbir cihazda denenmemiştir. Bu yüzden ekran nesnesinde iOS locator'ı farklı olan her
  öğenin yanına `// ios: unverified` yazılır. İlk macOS koşusunda doğrulananların notu silinir.
- İlk macOS koşusu ayrı bir iştir: ortam kurulumu (§4.2), `--project ios` ve kırmızıların test-heal ile sınıflanması.

## 2. Yığın

- **Appium 2** sunucusu, Android için **UiAutomator2**, iOS için **XCUITest** sürücüsü.
- İstemci **WebdriverIO** (`remote()`): TypeScript, web hub'larıyla aynı dil.
- Koşucu **playwright-bdd**: Gherkin, fixture'lar, JSON raporu, sınıflama araçları ve pano web hub'larıyla aynı.
  Mobil hub'da tarayıcı açılmaz; `page` fixture'ı kullanılmaz.

Gerekçe: Appium uygulamanın diline bağlı değildir (React Native, Flutter, Kotlin, Swift). Tek kod tabanı iki platformu
sürer. Seçilmeyenler:
- **Espresso / XCUITest (native):** iki dil, iki ayrı paket.
- **Detox:** yalnızca React Native.
- **Maestro:** YAML; Gherkin ve izlenebilirlik zinciriyle uyumsuz.

Bu seçim değişmeden önce kullanıcıya sorulur.

## 3. Profil (onboarding → `system/test-profile.md`)

Mobil projede test-profile.md'ye `## Mobil` bölümü eklenir:

```
## Mobil
- Platformlar: android, ios (kaynakta hangileri var)
- Uygulama çatısı: react-native | expo | flutter | native-android | native-ios | <diğer>
- Locator kancası: <testID (RN) | resource-id (Android viewId) | accessibilityIdentifier (iOS) | Semantics/Key (Flutter) | yok>
  - yoğunluk: <ör. "testID 1240 kullanım, ekranların %90'ında">
- Backend: <API yolu / GraphQL / websocket (DDP, socket.io) | yok>   - Test verisi: <API | seed | yok>
- Uygulama ikilisi: <APK/AAB nereden, iOS .app nereden; sürüm>
- Sunucu sürüm uyumu: <uygulamanın desteklediği sunucu sürüm aralığı, kaynağı>
- Cihaz izinleri ve OS diyalogları: <kamera, bildirim, konum…>
```

**Sinyaller:**

| Sinyal | Çıkarım |
|---|---|
| `package.json` → `react-native`, `expo`; `android/` + `ios/` klasörleri | React Native; `testID` → Android `resource-id`, iOS `accessibilityIdentifier` |
| `pubspec.yaml` → `flutter` | Flutter. `Key` Appium'a görünmez; `Semantics(identifier/label)` görünür. Semantics yoksa locator `yok` → risk; dev ekibinden Semantics istenir |
| `build.gradle(.kts)` → `com.android.application`; `res/layout/*.xml` `android:id`; Compose `Modifier.testTag` (+ `testTagsAsResourceId = true`) | Native Android. viewId `<paket>:id/<ad>` |
| `*.xcodeproj`, `Podfile`, Swift `accessibilityIdentifier` | Native iOS |
| `network_security_config.xml`, `usesCleartextTraffic` | Release yapısı HTTP'ye izin veriyor mu (yerel sunucu için) |

- **V (veri) sorusu mobilde de geçerlidir.** Uygulamanın konuştuğu API ayrı test edilebiliyorsa iş kuralları,
  validasyon ve yetki API'dan yazılır (`test-standards.md` §2).
- Mobil UI senaryoları kritik akışlar ve mobile özgü davranışlarla sınırlı kalır: giriş, gezinme, form,
  çevrimdışı/yeniden bağlanma, izin diyalogları.
- Hub, uygulamanın konuştuğu API'yi test verisi ve sonuç doğrulaması için kullanır.

## 4. Ortam kurulumu

Mobil ortam kurulumu `project-test` ve `feature-test`'in iskelet adımının (`scaffold-bootstrap.md`) parçasıdır.

**Kural:** Makineye yazılım kurmak (SDK, sistem imajı, Appium, sürücü) ve yeni bir AVD oluşturmak kullanıcının açık
onayıyla yapılır.
- Önce eksikler, tahmini disk ve süre gösterilir.
- Kullanıcının mevcut AVD'lerine ve simülatörlerine dokunulmaz. Hub kendi AVD'sini `nobetci-<proje>` adıyla oluşturur.
- Kurulum komutları README'nin "Ortam" bölümüne yazılır.

### 4.1 Durum kontrolü

```bash
node <skills>/_shared/tools/mobile-env.mjs [--avd nobetci-<proje>] [--json <scratch>/mobile-env.json]
```

- Araç hiçbir şey kurmaz. Her platform için hazır olanı, eksik olanı ve eksik adımın komutunu listeler.
- Çıkış kodları: 0 = Android hazır; 1 = Android'de eksik var; 2 = araç hatası.
- iOS macOS dışında `skipped` raporlanır; bu bir hata değildir.

### 4.2 Kurulum adımları

**Android** (her işletim sisteminde):

1. **JDK 17+** (`java -version`).
2. **Android SDK command-line tools.**
   - Yalnızca resmi kaynaktan, `developer.android.com/studio#command-line-tools-only` adresinden indirilir.
   - Sayfadaki SHA-256 doğrulanır.
   - `<SDK>/cmdline-tools/latest/` altına açılır. `ANDROID_HOME` (ya da `ANDROID_SDK_ROOT`) bu SDK'yı gösterir.
3. `sdkmanager "platform-tools" "emulator" "platforms;android-34" "system-images;android-34;google_apis;x86_64"`
   - İmaj yaklaşık 1.5 GB.
   - ARM Mac'te imaj `arm64-v8a` olur.
4. `avdmanager create avd -n nobetci-<proje> -k "system-images;android-34;google_apis;x86_64" -d pixel_6`
   - Ardından AVD'nin `config.ini` dosyasına `hw.keyboard=yes` eklenir.
5. **Donanım hızlandırma.**
   - Windows: WHPX (Windows Hypervisor Platform). Docker Desktop (WSL2) ile birlikte çalışır.
   - Linux: KVM.
   - macOS: Hypervisor.framework.
6. `npm i -g appium@2` ve `appium driver install uiautomator2`.

**iOS** (yalnızca macOS):

1. Xcode (App Store) ve `xcode-select --install`, ardından `sudo xcodebuild -license accept`.
2. Bir simülatör çalışma zamanı: Xcode → Settings → Platforms.
3. `appium driver install xcuitest`.
4. İlk oturum WebDriverAgent'ı derler; birkaç dakika sürer. Sonraki oturumlar hızlıdır.
5. Simülatör `.app` ister: simülatör için derlenmiş yapı. Gerçek cihaz `.ipa` ve imzalama ister; bu sürümün kapsamı dışındadır.

### 4.3 Çalıştırma

Emülatörü ve Appium'u başlatma komutları README'de durur. Ön kontrol bunları başlatmaz, yalnızca durumlarını denetler.

```bash
emulator -avd nobetci-<proje> -no-snapshot-save -no-boot-anim
appium --address 127.0.0.1 --port 4723
```

CI'da Android, KVM'li bir Linux runner'da çalışır: emülatör headless (`-no-window -gpu swiftshader_indirect`). iOS
yalnızca macOS runner'da çalışır. CI şablonu, mobil hub ilk kez bir git sunucusuna alınırken kullanıcıyla birlikte yazılır.

## 5. Uygulama ikilisi ve sunucu

- **İkili.** APK ya da `.app` kullanıcıdan alınır, ya da hedef reponun **bir kopyasında** derlenir. Hedef repo salt
  okunurdur; derleme çıktısı repoya yazılamaz.
  - Resmi olmayan aynalardan indirme yapılmaz.
  - Dosyanın SHA-256'sı, sürümü ve paket kimliği (Android paket adı / iOS bundle id) README'ye yazılır.
  - Yol `.env`'de durur (`APK_PATH`, `IOS_APP_PATH`).
- **Cihazdan sunucuya erişim.**
  - Android emülatörü host makineye `10.0.2.2` ile ulaşır.
  - iOS simülatörü `localhost` ile ulaşır.
  - Bu adres `.env`'de cihaz tarafı adres olarak ayrı tutulur (`APP_SERVER_URL`); hub'ın kendi API çağrıları `API_BASE_URL` kullanır.
- **HTTP.** Release yapıları düz HTTP'yi engelleyebilir (`usesCleartextTraffic`, ATS). Engelliyse test sunucusu HTTPS
  ile sunulur ya da debug yapısı kullanılır; karar README'ye yazılır.
- **Sürüm uyumu.** Mobil uygulamalar desteklemedikleri sunucu sürümünü reddedebilir.
  - Ön kontrol sunucu sürümünü okur ve hub'da kayıtlı aralıkla karşılaştırır (`HUB.serverVersion`).
  - Uyumsuzsa koşu başlamaz.
- **Sunucu tarafı giriş kanalı.** Bazı uygulamalar REST yerine websocket ile giriş yapar (Rocket.Chat: DDP).
  - Hub'ın REST girişi çalışırken uygulamanınki kırık olabilir.
  - Ön kontrolün yazma denemesi (`test-standards.md` §7.2 kural 5) uygulamanın kullandığı kanalla yapılır; bu mümkün değilse ilk giriş senaryosu `@smoke` olur.

## 6. Hub yapısı

İskelet `scaffold-bootstrap.md` → "Mobil iskelet" maddesine göre `templates/mobile/`'dan kurulur:

```
<test_dir>/
  playwright.config.ts        # android projesi; ios projesi yalnızca macOS'ta (process.platform === 'darwin')
  features/  steps/
  lib/
    fixtures.ts               # app (Appium oturumu), screens, api, test verisi fixture'ları
    screens/                  # ekran nesneleri: base.screen.ts + ekran başına bir dosya
    services/                 # backend API servisleri (test-standards §4)
    support/
      env.ts  mobile-expect.ts  preflight.ts  sweep.ts
```

- **Oturum senaryo başınadır.** Uygulamanın verisi silinir (`noReset: false`); her senaryo kurulumdan başlar.
  - Bedeli spike'ta senaryo başına yaklaşık 7 saniyeydi.
  - Oturumu senaryolar arasında paylaşmak (`noReset: true`) yalnızca ölçülmüş bir hız sorunu varsa ve senaryolar birbirinin durumunu etkilemiyorsa yapılır; gerekçesi config'e yazılır.
- **Tek cihaz, tek worker.** `workers: 1`, gerekçesi config'te yorum olarak durur.
  - Paralellik birden fazla emülatörle olur: worker başına bir `udid`.
  - Bu ilk sürümde yok.
- **Retry kapalıdır** (`retries: 0`). Mobilde kararsızlık gizlenmez; görünür kalır (`test-standards.md` §11).
- **Hata anında kanıt.** Fixture ekran görüntüsünü ve ekranın XML ağacını (`page-source`) teste ekler. test-heal bu
  ağacı web'deki aria snapshot'ı yerine kullanır.

## 7. Locator kuralları (mobil)

Ekran nesneleri öğeleri `base.screen.ts`'deki yardımcılarla bulur. Platform farkı yardımcının içindedir; ekran nesnesi
aynı kimliği iki platform için yazar. Öncelik sırası:

1. **`byTestId(id)`**: geliştiricinin verdiği test kimliği.
   - Android'de `resource-id`. Native Android'de kimliğin önündeki `<paket>:id/` kısmı yardımcı tarafından eşleştirilir.
   - iOS'ta `accessibilityIdentifier` (Appium accessibility id, `~id`).
   - React Native `testID` iki platformda da bu yolla bulunur.
2. **`byA11yLabel(label)`**: erişilebilirlik etiketi (Android `content-desc`, iOS `label`). Test kimliği olmayan ikonlu
   düğmeler için.
3. **`byText(text)`**: görünen metin. Yalnızca diyalog, uyarı ve doğrulanan mesajlar için kullanılır.
   - Metin uygulamanın kendi çeviri kaynağından alınır; tahmin edilmez.
   - Uygulamanın dili test cihazında sabitlenir (cihaz dili `en`, capability `language`/`locale`).
4. **Platforma özgü kimlik.** İki platformda farklıysa yardımcıya `{ android, ios }` verilir: `byTestId({ android: 'x', ios: 'y' })`.

**Test verisinden türeyen kimlikler** kullanılabilir (ör. `rooms-list-view-item-<kanal-adı>`): kimlik uygulama kodunda
bu kalıpla üretiliyorsa. Kalıp, ekran nesnesinde bir yorumla kaynağa bağlanır.

**Yasaklar:**
- XPath.
- Sıra ya da indeksle seçim: `instance(n)`, `index(n)`, `[n]`.
- Koordinatla dokunma.
- Sınıf adıyla seçim: `android.widget.Button`, `XCUIElementTypeButton`.
- Index içeren iOS class chain.

Stabil locator yoksa senaryo `@blocked:locator` olur ve dev ekibinden `testID` / `accessibilityIdentifier` istenir
(`test-standards.md` §5.2). Ekranlardaki `byText` kullanımlarının tüm locator'lara oranı %25'i geçerse hub denetimi uyarır.

## 8. Bekleme ve doğrulama

- Sabit bekleme yasaktır: `driver.pause`, `browser.pause`, `setTimeout` beklemesi.
- Etkileşim yardımcıları (`tap`, `type`) önce öğenin görünmesini bekler.
- Doğrulama `lib/support/mobile-expect.ts` ile yapılır. Bu fonksiyonlar bekler ve yeniden dener; anlık okuma +
  `expect(boolean)` kullanılmaz (`test-standards.md` §5.3):
  - `expectShown(el)`: öğe süre içinde görünmeli.
  - `expectHidden(el)`: öğe süre içinde kaybolmalı ya da hiç görünmemeli.
  - `expectText(el, text)`: öğenin metni süre içinde beklenen değere gelmeli.
- Hata mesajları `Locator: <seçici>` satırını içerir; `classify-failures.mjs` sınıflamayı bu satıra göre yapar.
- **Red, yokluğa bakılarak doğrulanmaz.** Önce reddin kendi işareti doğrulanır (hata diyaloğu, alan hatası). "X görünmüyor" kontrolü bundan sonra gelir.
  - Örnek: "yanlış şifre" senaryosu önce hata diyaloğunu, sonra oda listesinin gelmediğini doğrular.
- **Sunucu tarafı sonuç API'dan doğrulanır.** Uygulamada görünen mesaj, sunucuya ulaştığını kanıtlamaz; API'dan okunur
  ve `expect.poll` ile beklenir.

## 9. Etiketler

`test-standards.md` §9'a ek olarak mobil hub'da:

| Etiket | Zorunlu mu | Anlamı |
|---|---|---|
| `@platform:android` / `@platform:ios` | evet (en az biri) | Senaryonun geçerli olduğu platformlar. İki platformda da geçerli senaryolar ikisini taşır; genelde Feature satırında |
| `@layer:ui` | evet | Mobil arayüz senaryosu. Uygulamanın API'si üzerinden yazılan senaryolar `@layer:api` |

Playwright projeleri platform etiketine göre seçer: `android` projesi `grep: /@platform:android/`, `ios` projesi
`grep: /@platform:ios/`.

## 10. Ön kontrol (mobil)

`templates/mobile/preflight.mobile.ts` → `lib/support/preflight.ts`. Koşu başlamadan şunları denetler:

1. Zorunlu değişkenler.
2. Appium sunucusu (`GET <APPIUM_URL>/status`) ve gereken sürücü (`/appium/drivers` listesi yoksa sürücü kurulumu
   oturum açılırken anlaşılır).
3. Cihaz: Android'de `adb devices` ile `ANDROID_DEVICE` `device` durumunda; iOS'ta `xcrun simctl list devices booted`.
4. Uygulama ikilisi: dosya var mı.
5. Backend API erişimi ve sunucu sürümünün kayıtlı aralıkta olması (§5).

macOS dışında iOS kontrolleri `skipped` yazılır. Herhangi bir Android kontrolü başarısızsa testler koşmaz.

## 11. Kapsam dışı ve `@manual`

Aşağıdakiler bu sürümde otomasyona girmez. Plan bunları `@manual` olarak, tetikleme notuyla listeler (`test-standards.md` §2.2):
- Push bildirimleri.
- Biyometri.
- Kamera ve galeri.
- Gerçek cihaz.
- Uygulama mağazası akışları.
- Ağ kesintisi. Emülatörde `adb shell svc wifi disable` ile denenebilir; denenirse `@seri` olur.

## 12. test-heal'e etkisi

- Kanıt, hata anında eklenen `page-source` XML'idir.
- Değişen kimlik, hedef reponun git geçmişinde aranır: `git log -S '<eski testID>'`.
- Onarım yalnızca ekran nesnesindeki kimliği değiştirir.
- iOS locator'ı (`// ios: unverified`) Android kanıtıyla onarılmaz.
