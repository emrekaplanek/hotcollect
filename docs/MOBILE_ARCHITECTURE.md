# Mobil mimari

## Seçim

React Native 0.83 + TypeScript + Expo SDK 55, development build. Web React olduğu için kurallar ve metinler doğrudan taşınabildi. SDK 56 ve sonrası Xcode 26.4 ister; bu makinede 26.3 var. Yükseltme: Xcode'u güncelle, `npx expo install expo@^56 --fix`, `npx expo prebuild --clean`, testler.

## Katmanlar

| Klasör | İçerik |
|---|---|
| `mobile/src/app` | expo-router rotaları, alt sekmeler, oturum kapıları |
| `mobile/src/screens` | Birden çok rotanın kullandığı ekran parçaları |
| `mobile/src/ui` | Tema, ortak bileşenler, formlar, araç kartı |
| `mobile/src/lib` | API istemcisi, oturum, bağlantılar, filtreler, fotoğraf, OCR akışı |
| `mobile/modules/card-ocr` | Cihaz içi yazı okuma (Swift, Kotlin) |

Durum için ek kütüphane yoktur. `AppProvider` oturumu, listeleri ve işlem kilidini tutar, `useResource` GET sonuçlarını yükler. İş kuralları backend'dedir.

## Oturum

Seçim: sunucuda iptal edilebilen, rastgele üretilmiş opak bearer token. Çerez, sistem tarayıcısından uygulamaya güvenle taşınamadığı için; JWT ise anında iptal edilemediği için seçilmedi.

1. Uygulama `state` ve PKCE `verifier` üretir, sistem tarayıcısında `/auth/mobile` adresini açar.
2. Backend mevcut Google web istemcisiyle, her seferinde hesap seçici göstererek kimliği doğrular.
3. Backend 2 dakikalık tek kullanımlık kodu `hotcollect://auth` adresine yollar. Web çerezi yazılmaz.
4. Uygulama `state` değerini denetler ve kodu `verifier` ile `/auth/mobile/token` üzerinden token'a çevirir.
5. Token iOS Keychain / Android Keystore destekli SecureStore'dadır. Sunucuda yalnız SHA-256 özeti durur.

Oturum 7 gün boşta veya toplam 30 günde biter. Çıkış önce sunucudaki oturumu siler. 401 gelirse yerel oturum ve kullanıcı görselleri silinir, tekrar girince aynı ekrana dönülür. Hesap durumu ve yetki her istekte veritabanından okunur. Uygulama e-postaya bakıp kullanıcı birleştirmez veya yetki vermez.

Özel şema bağlantısını (`hotcollect://`) cihazdaki başka bir uygulama da kaydedebilir. PKCE, ele geçirilen kodu işe yaramaz hale getirir.

## Kapı sırası

Oturum yükleniyor/hata, kısıtlı hesap, kullanıcı adı seçimi, uygulama. Oturumsuz açılan sayfalar: karşılama, topluluk keşfi, `/u/…`, `/garaj/…`, konu, yardım.

## Kartonetli tarama

Fotoğraf kodlanıp EXIF'i silinir (en uzun kenar 1600 px). iOS'ta Apple Vision, Android'de uygulamayla gelen ML Kit Latin modeli okur; model indirilmez. Önce alt %42, sonra tam fotoğraf okunur. Bulunmazsa alt bölüm 3 kat büyütülerek ve açık yazı için renkleri ters çevrilerek, en son orta bantlar 2 kat büyütülerek ve sağ kenar döndürülerek okunur. Adımlar ve katalog arama sırası: [UI_UX](UI_UX.md#mobil-okuma-adımları). Tüm okuma 60 saniyeyle sınırlıdır, 40 saniyeden sonra yeni adım başlamaz.

Eşleşme varsa fotoğraf cihazdan çıkmaz. Eşleşme yoksa, katalog erişilebilir ve izin açıksa, fotoğraf başına en çok bir `/recognitions` isteği yapılır.

Vision üç güven düzeyi verir (1,0 / 0,5 / 0,3). Ortak kurallar 0–100 ister; 95 / 80 / 60 olarak eşlenir. Web'deki tek satır yeniden okuma adımı Tesseract'a özgü olduğundan taşınmadı.

Kamera kılavuzu önizlemenin üstünde ayrı bir görünümdür, fotoğrafa girmez.

## Üyelik, reklam ve widget

- `lib/store.ts` mağaza satın alması (`expo-iap`): sunucu satın almayı doğrulamadan işlem mağazada kapatılmaz, böylece kesilen bir ödeme ekran yeniden açılınca tamamlanır.
- `lib/ads.tsx` AdMob (`react-native-google-mobile-ads` 16; 17 daha yeni React Native ister). Ayarlar `/session` ile gelir, Pro üyede gelmez.
- Widget'lar: iOS `targets/scan-widget` (`@bacons/apple-targets`), Android `modules/scan-widget`. Yalnız bağlantı açarlar. Ayrıntı: [MEMBERSHIP](MEMBERSHIP.md).

## Ağ ve önbellek

GET 20 sn, yazma 75 sn. Yalnız GET iki kez yeniden denenir (bağlantı hatası, 502/503/504). Yazma tekrarlanmaz, çevrimdışı yazma kuyruğu yoktur. Kişisel fotoğraflar yalnız bellekte tutulur. Hesap değişince görsel önbelleği silinir. iOS, `no-store` yanıtlarını da `Cache.db` dosyasına yazar; `modules/private-network` bu önbelleği açılışta kapatır ve eski dosyayı siler.

## Bağlantılar

`lib/links.ts` web yollarını, `#` rotalarını, bildirim hedeflerini ve `hotcollect://` adreslerini uygulama rotasına çevirir. Bilinmeyen adres ana sayfaya gider. Paylaşım yalnız adresi gönderir, görünürlüğü değiştirmez.

## Backend değişiklikleri

- `GET /auth/mobile`, `POST /auth/mobile/token`, `Authorization: Bearer` desteği. Web çerezi akışı değişmedi.
- Migration 017 iki tablo ekler: `mobile_auth_codes`, `mobile_sessions`. Mevcut tablo ve kayıt değişmez.
- Migration 018 `mobile_sessions` tablosuna `id` ve `device` ekler. Uzaktan oturum kapatma bunları kullanır.
- Migration 019 hesap silme işlevini, `apple_tokens` ve `erased_admins` tablolarını ekler. Apple kodu backend'de değiştirilir (`AppleSignIn`); `apple:<sub>` kimliği Google hesabıyla birleşmez.
- Migration 020 `problem_reports` tablosunu ekler ve hesap silme işlevine katar.
- Migration 021 taramalara fotoğraf sayısı ve yönetici görünürlüğü ekler; 30 günlük silme `ScanCleanup` görevindedir.
- Yalnız `Development` ortamında Google korelasyon cookie'si `SameAsRequest` ve `Lax` olur. Safari, `http://localhost` üzerinde `Secure` cookie saklamaz ve iOS simülatöründe giriş bu yüzden tamamlanmıyordu. Üretim ayarı değişmez.
- `Mobile:CallbackUri` (varsayılan `hotcollect://auth`).
