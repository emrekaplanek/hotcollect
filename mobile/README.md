# HotCollect mobil

iOS ve Android uygulaması. React Native + TypeScript + Expo SDK 55 (development build). WebView kullanmaz. Veriler mevcut .NET backend'inden gelir, uygulama veritabanına bağlanmaz.

- Yapı ve kararlar: [MOBILE_ARCHITECTURE](../docs/MOBILE_ARCHITECTURE.md)
- Özellik durumu: [MOBILE_PARITY](../docs/MOBILE_PARITY.md)
- Test sonuçları: [MOBILE_TEST_RESULTS](../docs/MOBILE_TEST_RESULTS.md)
- Sürüm çıkarma: [RELEASES](../docs/RELEASES.md), CI: [CI_CD](../docs/CI_CD.md)
- Yayın hazırlığı: [MOBILE_RELEASE_CHECKLIST](../docs/MOBILE_RELEASE_CHECKLIST.md)

## Gerekenler

| Araç | Sürüm |
|---|---|
| Node | 24 (en az 20.19) |
| iOS | Xcode 26.x, CocoaPods 1.16+ |
| Android | JDK 17, Android SDK 36, build-tools 36.0.0, NDK 27.1.12297006 |

Expo Go yeterli değildir: `modules/` altındaki yerel modüller, reklam, mağaza ve widget derleme ister.

## Kurulum

```bash
cd mobile
npm ci
cp .env.example .env
```

| Değişken | Anlamı |
|---|---|
| `EXPO_PUBLIC_API_URL` | Backend adresi. Uygulamaya gömülür, gizli değildir |
| `APP_ENV=production` | Üretim derlemesi. Adres `https://` değilse derleme durur, düz HTTP kapanır |
| `HOTCOLLECT_IOS_BUNDLE`, `HOTCOLLECT_ANDROID_PACKAGE` | Uygulama kimlikleri. Varsayılan `com.hotcollect.app` |
| `HOTCOLLECT_APPLE_SIGN_IN=1` | iOS derlemesine Apple ile giriş yetkisini ekler. Ücretli Apple ekibi ister |
| `HOTCOLLECT_ADMOB_IOS`, `HOTCOLLECT_ADMOB_ANDROID` | AdMob uygulama kimlikleri. Boşsa Google'ın örnek kimlikleri kullanılır ve yalnız örnek reklam görünür |
| `EXPO_PUBLIC_HIDE_PRO_AND_ADS=1` | Mağaza sürümü: Pro fiyatı, satın alma, Pro tanıtımı ve reklam görünmez. Widget herkese kamerayı açar. Boşsa uygulama bugünkü gibi çalışır. Reklam kütüphanesi pakete hiç girmez (`react-native.config.js`, `metro.config.js`, `app.config.ts`); kod sonraki sürüm için durur. Değeri değiştirince `expo prebuild --clean` çalıştırın, yoksa eski yerel proje kalır |
| `HOTCOLLECT_UPLOAD_KEYSTORE`, `HOTCOLLECT_UPLOAD_PASSWORD`, `HOTCOLLECT_UPLOAD_ALIAS` | Google Play yükleme anahtarının dosya yolu, parolası ve takma adı (varsayılan `hotcollect-upload`). Yalnız Gradle çalışırken okunur, `android/` içine yazılmaz. Boşsa paket deneme anahtarıyla imzalanır ve Play kabul etmez. [Komutlar](../docs/MOBILE_RELEASE_CHECKLIST.md#üretim-derlemesi) |
| `HOTCOLLECT_LINK_HOST` | Universal Links / App Links alan adı. Boşsa kapalıdır |

`EXPO_PUBLIC_` ile başlayan hiçbir değere OAuth secret, Gemini anahtarı veya DB parolası yazmayın.

## Backend adresi

| Ortam | `EXPO_PUBLIC_API_URL` | Not |
|---|---|---|
| iOS simülatörü | `http://localhost:3000` | Ek ayar gerekmez |
| Android emülatörü | `http://localhost:3000` | Her açılışta `adb reverse tcp:3000 tcp:3000` |
| Gerçek cihaz | HTTPS alan adı veya tünel | Backend'de `AllowedHosts` ve Google dönüş adresi aynı alan adını içermeli |

Emülatörde `10.0.2.2` kullanmayın: Google bu adrese dönüş kabul etmez ve backend `AllowedHosts` ile reddeder.

Mobil giriş uçları migration 017 ile gelir. Çalışan uygulama eskiyse depo kökünde imajı yeniden oluşturun:

```bash
docker compose up -d --build --wait app
```

## Çalıştırma

```bash
npm run ios
```

```bash
npm run android
```

İlk komut yerel projeyi (`ios/`, `android/`) üretir ve derler. Bu klasörler üretilir, commit edilmez. CocoaPods kodlama hatası verirse komutun başına `LANG=en_US.UTF-8` ekleyin. Yalnız JS değiştiyse `npm start` yeterlidir. `app.config.ts` veya yerel modül değişirse yeniden derleyin:

```bash
npx expo prebuild --clean
```

## Widget, reklam ve satın alma

Widget kaynakları `targets/scan-widget` (iOS) ve `modules/scan-widget` (Android) klasörlerindedir. Ayarlar ve mağaza adımları: [MEMBERSHIP](../docs/MEMBERSHIP.md). Denemek için adres açılabilir:

```bash
xcrun simctl openurl booted "hotcollect://scan?type=carded&from=widget"
```

## Google girişi

Mobil için ayrı OAuth istemcisi veya uygulama içi secret yoktur. Backend'in mevcut **Web application** istemcisi ve `/signin-google` dönüş adresi kullanılır. `hotcollect://auth` Google Cloud'a eklenmez, o adrese backend yönlendirir. Adres `Mobile__CallbackUri` ile değişebilir.

## Kontroller

```bash
npm run typecheck
```

```bash
npm test
```

İki platform için JS paketleme, CI ile aynı:

```bash
npx expo export --platform ios --platform android --output-dir ../artifacts/mobile-bundle
```

Testler sahte backend ve sahte OCR kullanır. Canlı Google girişi, gerçek OCR veya Gemini sonucu sayılmaz.
