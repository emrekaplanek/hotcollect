# Mobil yayın kontrol listesi

Mağaza kuralları 2026-12-23 tarihinde resmî kaynaklardan arandı. Göndermeden önce bağlantılardan yeniden doğrulayın.

## Yayını engelleyenler

- [x] **Hesap silme.** Uygulamada ve web'de Ayarlarım → Hesabımı Sil ([Apple 5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/), [Play](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)). Play formundaki web adresi için yayın alan adı gerekir: `https://<alan>/support#delete-account` nasıl silineceğini girişsiz anlatır.
- [ ] **iOS'ta ikinci giriş yolu.** Apple ile giriş kodda var ama kapalı ([4.8](https://developer.apple.com/app-store/review/guidelines/)). Gerçek Apple ile hiç denenmedi. Açmak için:
  - [ ] Ücretli Apple Developer üyeliği, App ID üzerinde Sign in with Apple yetkisi, Sign in with Apple anahtarı (`.p8`).
  - [ ] Backend: `Authentication__Apple__Enabled=true`, `ClientId` (bundle kimliği), `TeamId`, `KeyId`, `PrivateKey` (`base64 -i AuthKey.p8 | tr -d '\n'`).
  - [ ] Uygulama derlemesi: `HOTCOLLECT_APPLE_SIGN_IN=1`.
  - [ ] Gerçek iPhone'da giriş, yeniden giriş ve hesap silme.
  - Apple hesabı Google hesabından ayrıdır; e-postaya bakarak birleştirilmez. Web ve Android'de Apple girişi yoktur, bunun için Services ID ve HTTPS alan adı gerekir.
- [ ] **HTTPS alan adı.** Üretim derlemesi `https://` adres ister; `hotcollect.app` alındı, çalıştığı doğrulanınca kullanılacak ([geçiş listesi](DOMAIN_MIGRATION_CHECKLIST.md)). `AllowedHosts` ve Google `/signin-google` dönüş adresi güncellenmeli.
- [ ] **Gizlilik politikası adresi.** [PRIVACY](PRIVACY.md) geliştirme taslağıdır.

## Üyelik ve reklam

Kurulum adımları: [MEMBERSHIP](MEMBERSHIP.md), reklam: [ADVERTISING_CONFIGURATION](ADVERTISING_CONFIGURATION.md), Firebase: [ANALYTICS_FIREBASE_GUIDE](ANALYTICS_FIREBASE_GUIDE.md).

- [ ] Hukuki metinler incelendi; uygulamadaki bağlantılar kalıcı alan adında açılıyor.
- [ ] Yayından ve AdMob onayından sonra Reklamlar ekranında platformun "mağazada yayında" işareti.

İlk sürüm Pro ve reklam olmadan çıkacaksa `EXPO_PUBLIC_HIDE_PRO_AND_ADS=1` ile derleyin; bu bölümün satın alma ve AdMob adımları o sürüm için gerekmez. Reklam kütüphanesi bu pakete girmez, satın alma kütüphanesi kalır. Değişkeni açıp kapatınca `expo prebuild --clean` gerekir. Yönetim ekranları plan ve reklam ayarlarını göstermeye devam eder.

- [ ] App Store ve Google Play'de yıllık abonelik ürünü, yönetim ekranında ürün kimlikleri. Dijital üyelik uygulama içinde yalnız mağaza ödemesiyle satılır ([3.1.1](https://developer.apple.com/app-store/review/guidelines/)). Web'de alınan Pro telefonda da çalışır.
- [ ] Abonelik ekranında çalışan kullanım koşulları ve gizlilik politikası bağlantısı.
- [ ] Sandbox ve Play deneme hesabıyla satın alma, geri yükleme, iptal.
- [ ] `HOTCOLLECT_ADMOB_IOS` ve `HOTCOLLECT_ADMOB_ANDROID` ile derleme, AdMob izin mesajı.
- [ ] iOS `SKAdNetworkItems`: Google'ın güncel tam listesi (`app.config.ts` şimdilik yalnız Google'ın kendi kimliğini içerir).
- [ ] Reklamlı sürümde formlarda "reklam içerir", üçüncü taraf reklam verisi ve satın alma geçmişi. Reklam kimliği kullanılmaz.
- [ ] iOS widget'ı ikinci bir App ID ister: `<bundle>.scan`. Ücretli hesapta imzalanmalıdır.

## Kimlikler ve imza

- [ ] `com.hotcollect.app` geçici varsayılandır. Kesin iOS bundle ve Android package kimliğini seçin, yayından sonra değişmez.
- [ ] Apple Developer üyeliği, Team ID, App ID, dağıtım sertifikası ve provisioning profile.
- [ ] Google Play hesabı, upload keystore ve Play App Signing. Keystore depoya girmez.
- [ ] Sürüm ve derleme numarası (`mobile/package.json`, [sürümler](RELEASES.md)).

## Alan adı doğrulaması (yapılmadı)

`HOTCOLLECT_LINK_HOST` verilince uygulama `/u/` ve `/garaj/` adreslerini ister. Alan adında HTTPS ile, yönlendirmesiz yayınlanması gerekenler:

- [ ] `/.well-known/apple-app-site-association` (uzantısız, JSON): `<TEAM_ID>.<bundle>` için `/u/*` ve `/garaj/*`
- [ ] `/.well-known/assetlinks.json`: package adı ve Play App Signing SHA-256 parmak izi
- [ ] Android: `adb shell pm get-app-links <package>` sonucu `verified`

Bu yapılana kadar yalnız `hotcollect://` bağlantıları açılır.

## Google girişi

- [ ] OAuth izin ekranı yayında veya test kullanıcıları ekli.
- [ ] Web istemcisinde üretim `https://<alan>/signin-google` dönüş adresi. Mobil istemci veya secret eklenmez.

## Mağaza sürümleri

- [ ] iOS: en az Xcode 26 ve iOS 26 SDK ([Apple](https://developer.apple.com/news/upcoming-requirements/?id=04282026a)).
- [ ] Android: hedef API 36 ([Play](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)). Expo SDK 55 varsayılanı 36'dır.
- [ ] Expo SDK 55 için yükseltme planı ([mimari](MOBILE_ARCHITECTURE.md)).

## Mağaza formları

- [ ] App Privacy ve Data safety: ad, e-posta, kullanıcı fotoğrafı, kullanıcı içeriği. İzin verilen tarama fotoğrafı Google Gemini'ye gider.
- [ ] Kullanıcı içeriği: paylaşmadan önce kural kabulü, gönderi ve kişi şikâyeti, engelleme ve moderasyon uygulamada var; destek adresi `https://<alan>/support`, e-posta yönetimdeki marka ve hukuki bilgilerden gelir.
- [ ] İnceleme ekibi için kurucu veya admin olmayan test hesabı.
- [ ] Ekran görüntüleri, açıklama, yaş derecelendirmesi. Görsellerin kullanım haklarını doğrulayın.

## Üretim derlemesi

```bash
export APP_ENV=production EXPO_PUBLIC_API_URL=https://<alan>
npx expo prebuild --clean
```

Aynı terminalde devam edin: adres derleme anında pakete yazılır, değişken tanımsızsa uygulama `localhost` adresine bağlanır.

- [ ] iOS: Xcode'da `HotCollect` şeması, Archive, App Store Connect
- [ ] Android: aşağıdaki imzalı paket
- [ ] Gerçek iPhone ve Android'de giriş, kamera, fener, OCR, VoiceOver, TalkBack

### Android imzalı paket

Anahtar depo dışındadır; parola macOS Anahtar Zinciri'nden okunur, komutta veya dosyada yazmaz. `mobile/android` içinde, yukarıdaki değişkenler (Pro ve reklamsız sürüm için `EXPO_PUBLIC_HIDE_PRO_AND_ADS=1` de) tanımlıyken:

```bash
export HOTCOLLECT_UPLOAD_KEYSTORE="$HOME/HotCollect-imza/hotcollect-upload.p12"
export HOTCOLLECT_UPLOAD_PASSWORD="$(security find-generic-password -a hotcollect-upload -s 'HotCollect Play yukleme anahtari' -w)"
./gradlew :app:bundleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64 --no-daemon
unset HOTCOLLECT_UPLOAD_PASSWORD
```

Sonuç: `app/build/outputs/bundle/release/app-release.aab`. Play'e göndermeden önce `keytool -printcert -jarfile` ile sertifikanın `CN=HotCollect` olduğunu doğrulayın, `Android Debug` görünmemeli. Her yeni yüklemede `mobile/package.json` içindeki `buildNumber` artar.
