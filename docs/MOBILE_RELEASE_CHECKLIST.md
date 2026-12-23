# Mobil yayın kontrol listesi

Mağaza kuralları 2026-12-23 tarihinde resmî kaynaklardan arandı. Göndermeden önce bağlantılardan yeniden doğrulayın.

## Yayını engelleyenler

- [ ] **Hesap silme.** Hesap oluşturulabilen uygulamalarda Apple, uygulama içinden hesap silme ister ([5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/)). Google Play ayrıca web üzerinden silme bağlantısı ister; pasife alma silme sayılmaz ([Play](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)). HotCollect web'inde de kullanıcı kendi hesabını silemez. Backend, web ve mobilde ortak karar gerekir.
- [ ] **iOS'ta ikinci giriş yolu.** Google birincil girişse Apple, e-postayı gizleyebilen eşdeğer bir seçenek daha ister ([4.8](https://developer.apple.com/app-store/review/guidelines/)). Sign in with Apple bunu karşılar. Mevcut Google hesabına bağlama yöntemi kararlaştırılmalı; e-postaya bakarak otomatik birleştirme yapılmamalı.
- [ ] **HTTPS alan adı.** Üretim derlemesi `https://` adres ister. `AllowedHosts` ve Google `/signin-google` dönüş adresi güncellenmeli.
- [ ] **Gizlilik politikası adresi.** [PRIVACY](PRIVACY.md) geliştirme taslağıdır.

## Kimlikler ve imza

- [ ] `com.hotcollect.app` geçici varsayılandır. Kesin iOS bundle ve Android package kimliğini seçin, yayından sonra değişmez.
- [ ] Apple Developer üyeliği, Team ID, App ID, dağıtım sertifikası ve provisioning profile.
- [ ] Google Play hesabı, upload keystore ve Play App Signing. Keystore depoya girmez.
- [ ] Sürüm ve derleme numarası (`mobile/app.config.ts`).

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
- [ ] Kullanıcı içeriği: şikâyet, engelleme ve moderasyon uygulamada var; destek iletişim adresi gerekir.
- [ ] İnceleme ekibi için kurucu veya admin olmayan test hesabı.
- [ ] Ekran görüntüleri, açıklama, yaş derecelendirmesi. Görsellerin kullanım haklarını doğrulayın.

## Üretim derlemesi

```bash
APP_ENV=production EXPO_PUBLIC_API_URL=https://<alan> npx expo prebuild --clean
```

- [ ] iOS: Xcode'da `HotCollect` şeması, Archive, App Store Connect
- [ ] Android: `./gradlew bundleRelease` ve upload imzası
- [ ] Gerçek iPhone ve Android'de giriş, kamera, fener, OCR, VoiceOver, TalkBack
