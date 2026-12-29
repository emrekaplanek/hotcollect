# Sürümler

| Bölüm | Sürümün yeri | Etiket | İş akışı | Sonuç |
|---|---|---|---|---|
| Backend | `<Version>`, `src/HotCollect.Api/HotCollect.Api.csproj` | `backend-v1.0.0` | `release-app.yml` | Ortak imaj |
| Web | `version`, `client/package.json` | `web-v1.0.0` | `release-app.yml` | Ortak imaj |
| Mobil | `version` ve `buildNumber`, `mobile/package.json` | `mobile-v1.0.0` | `release-mobile.yml` | İmzalı iOS ve Android paketi |

Etiket dosyadaki sürümle aynı değilse iş durur. `main` push'u hiçbir sürüm başlatmaz.

## Web ve backend neden aynı imajda?

ASP.NET Core derlenmiş web dosyalarını kendisi sunar. Bu yüzden web ve backend ayrı denetlenir, ayrı sürümlenir ve ayrı başlatılır, ama sunucuya ayrı kurulamaz. `web-v…` etiketi de o commit'teki backend'i içeren imaj üretir. İmajın etiketlerinde sürüm ve commit kimliği yazar:

```bash
docker image inspect hotcollect-app --format '{{json .Config.Labels}}'
```

## Web veya backend sürümü

1. Sürüm numarasını yükseltin, `main` dalına alın.
2. Etiketi gönderin:

```bash
git tag backend-v1.0.1 && git push origin backend-v1.0.1
```

İş akışı ilgili testleri çalıştırır, imajı kurup dener ve `ghcr.io/emrekaplanek/hotcollect` adresine koyar. **Hiçbir sunucuya kurmaz.** Göndermeden denemek için Actions'ta elle başlatın ve `publish` seçeneğini kapalı bırakın. Aynı sürüm ikinci kez gönderilemez.

## Mobil sürüm

1. `mobile/package.json` içinde `version` değerini, her mağaza derlemesinde de `buildNumber` değerini yükseltin. Aynı sayı iOS `buildNumber` ve Android `versionCode` olur; önceki etiketten küçük veya eşitse iş durur.
2. API değiştiyse yeni [sözleşme dosyasını](REPOSITORY_STRUCTURE.md#sözleşme-değişikliği) ekleyin.
3. Etiketi gönderin veya Actions'ta platform ve profil seçerek başlatın:

```bash
git tag mobile-v1.0.0 && git push origin mobile-v1.0.0
```

| EAS profili | Kullanım |
|---|---|
| `development` | Simülatör ve öykünücü için geliştirme derlemesi |
| `preview` | İç dağıtım, HTTPS backend |
| `production` | App Store ve Google Play paketi |

Paket üretilir, mağazaya gönderilmez. Gönderim ayrı ve elle yapılır. **İmzalı derleme bugüne kadar hiç çalıştırılmadı**, aşağıdaki erişimler eksiktir. Eksik değer varsa iş açık bir hatayla durur. Expo hesabı kullanılmayacaksa yerel imzalı derleme: [yayın kontrol listesi](MOBILE_RELEASE_CHECKLIST.md#üretim-derlemesi).

### Deneme paketleri

Apple veya Google hesabı gerektirmez. Elle başlatılan [CI](CI_CD.md#elle-çalıştırma), mobil uygulama değiştiyse iki dosyayı çalışmanın **Artifacts** bölümüne koyar. İndirmek için GitHub'a giriş gerekir, dosyalar 30 gün sonra silinir. Depo herkese açıkken GitHub hesabı olan herkes indirebilir.

| Dosya | Nerede çalışır |
|---|---|
| `HotCollect-android.apk` | arm64 Android telefon ve öykünücü |
| `HotCollect-ios-simulator.zip` | Yalnız Mac'teki iOS simülatörü (Intel ve Apple silicon). iPhone'a kurulmaz |

iPhone'a kurulan IPA, Apple imzası ister ve CI'da üretilmez. APK herkesçe bilinen Expo hata ayıklama anahtarıyla imzalıdır: mağazaya gönderilemez, imzalı sürüme geçerken önce silinmelidir.

Paketler `EXPO_PUBLIC_API_URL` depo değişkenindeki adrese bağlanır. Değişken yoksa adres `http://localhost:3000` olur. Bu durumda APK'nın yerel backend'e ulaşması için telefonu USB hata ayıklama açık olarak Mac'e bağlayın:

```bash
adb install HotCollect-android.apk
```

```bash
adb reverse tcp:3000 tcp:3000
```

iOS simülatörü için zip'i açın, simülatörü başlatın:

```bash
xcrun simctl install booted HotCollect.app
```

Uygulama içi JS güncellemesi (OTA) kapalıdır, `expo-updates` kurulu değildir. Açılırsa `runtimeVersion` için `fingerprint` politikası kullanın; farklı yerel koda güncelleme gitmemelidir.

## GitHub ayarları

Yalnız adlar. Değerleri depoya, sorunlara veya günlüklere yazmayın.

| Environment | Ad | Tür | Durum |
|---|---|---|---|
| `app-release` | - | İsteğe bağlı onaylayan kişi | Kurulmadı |
| `mobile-release` | `EXPO_TOKEN` | Secret | Expo hesabı bekliyor |
| `mobile-release` | `EAS_PROJECT_ID` | Variable | `eas init` bekliyor |
| `mobile-release` | `EXPO_PUBLIC_API_URL` | Variable | HTTPS alan adı bekliyor |
| `mobile-release` | `HOTCOLLECT_IOS_BUNDLE`, `HOTCOLLECT_ANDROID_PACKAGE` | Variable | Kesin kimlik kararı bekliyor |

EAS derlemesi kendi sunucusunda çalışır. Son dört değeri EAS'te `preview` ve `production` ortamlarına da ekleyin, Apple girişi açılacaksa `HOTCOLLECT_APPLE_SIGN_IN=1` ile birlikte. Apple sertifikası, provisioning profile ve Android keystore EAS'te tutulur; GitHub'a ve depoya girmez. GHCR için GitHub'ın kendi `GITHUB_TOKEN` değeri yeterlidir.

Backend'in çalışma ayarları (`ConnectionStrings__*`, `DataProtection__KeySecret`, `Authentication__Google__*`, `Authentication__Apple__*`, `Gemini__ApiKey`) sunucudadır, iş akışlarında kullanılmaz. Liste: [.env.example](../.env.example).

## Geri dönüş

- **Web veya backend:** önceki `backend-v…` ya da `web-v…` imajını yeniden kurun. Migration'lar yalnız ekleme yapar, eski imaj yeni şemayla açılır. Migration geri alınmaz. Yükseltmeden önce yedek alın.
- **Mobil:** mağazada eski sürüme dönülemez. Düzeltmeyi yeni `version` ve daha büyük `buildNumber` ile yayımlayın, gerekirse kademeli dağıtımı durdurun. Backend'i geri alırken yayındaki uygulamanın sözleşme dosyasını koruyun.
