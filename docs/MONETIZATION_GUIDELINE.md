# Gelir altyapısı: genel bakış

Reklam, ölçüm, izin ve yapay zekâ tarama hakkı işlerinin giriş sayfası. 31 Aralık 2026 durumunu anlatır.

| Konu | Belge |
|---|---|
| Reklam kuralları, AdSense, AdMob, ads.txt | [ADVERTISING_CONFIGURATION](ADVERTISING_CONFIGURATION.md) |
| Google Analytics ve Firebase | [ANALYTICS_FIREBASE_GUIDE](ANALYTICS_FIREBASE_GUIDE.md) |
| Çerez onayı ve hukuki sayfalar | [PRIVACY_AND_CONSENT_GUIDE](PRIVACY_AND_CONSENT_GUIDE.md) |
| Tarama hakkı ve Hot Point | [SCAN_CREDITS_AND_HOTPOINT_GUIDE](SCAN_CREDITS_AND_HOTPOINT_GUIDE.md) |
| Kalıcı alan adına geçiş | [DOMAIN_MIGRATION_CHECKLIST](DOMAIN_MIGRATION_CHECKLIST.md) |
| Planlar ve ödeme | [MEMBERSHIP](MEMBERSHIP.md) |

Hangi işin hangi platformda yapıldığı ve girilmiş anahtarların listesi: Admin Paneli → **Servisler ve anahtarlar** (`SettingsManage`). Sunucuya yeni bir ortam değişkeni eklenince `KeyOverview.Known` listesine de yazın; listede olmayan değişkenin değeri gösterilmez.

**Bugün gerçek reklam hiçbir yerde açılamaz.** İzinli alan adı listesi boştur, geçici adresler kodda yasaklıdır ve hiçbir Google kimliği girilmemiştir.

## Denetim sonucu

Çalışma başlamadan önceki durum:

| Alan | Durum | Bulgu | Yapılan |
|---|---|---|---|
| AdSense | Requires Refactoring | Ortam ve alan adı denetimi yoktu; ayar açılırsa test sunucusunda da çalışabilirdi (Security Risk) | Karar tek yerde, sunucuda (`AdPolicy`) |
| AdMob | Partially Implemented | iOS ve Android ortak ayarlıydı; mağaza durumu bilinmiyordu | Platformlar ayrıldı, mağaza onayı eklendi |
| Google Analytics | Missing | - | Merkezi ölçüm katmanı |
| Firebase | Missing | - | Ayar alanları ve kılavuz; SDK eklenmedi |
| Çerez onayı | Missing | - | Sürümlü onay, dört kategori |
| Hukuki sayfalar | Partially Implemented | Yalnız geliştirici belgesi vardı | Beş sayfa; işletmeci bilgileri yönetimden gelir |
| ads.txt, app-ads.txt | Requires Refactoring | Her alan adında yayıncı kaydı verebilirdi | Yalnız canlı ortamda ve izinli adreste |
| Tarama hakkı | Partially Implemented | Ömür boyu 5 hak kodda sabitti; kişiye özel hak yoktu | Ayarlanabilir limit, kişisel limit, ek hak |
| Hot Point | Implemented | Tarama başına 1 puan harcama çalışıyordu | Korundu; dönüşüm eklendi ve kapalı |
| Yetkilendirme, ayar sürümü, denetim kaydı | Implemented | - | Aynı yapı kullanıldı |
| Dağıtım | Implemented | Aynı imaj testten canlıya geçiyor | `Deployment__Stage` eklendi |

Projede CQRS, MediatR veya ayrı katman projeleri yoktur. Eklenmedi; var olan servis yapısı kullanıldı.

## Mimari

```
Dağıtım (Deployment__Stage) ─┐
Yönetim ayarları (app_settings) ─┼─> AdPolicy / SiteService ─> /session, /config, CSP, ads.txt, Teşhis
İstek yapılan alan adı ─────────┘
```

- **Üst sınır dağıtımdır.** Ortamı yalnız sunucu ayarı belirler; yönetim ekranı veya tarayıcı değiştiremez. Eksik ya da tanınmayan değer "belirlenmemiş" sayılır ve gerçek reklamı kapatır.
- **Eksik olan "hayır" demektir.** Okunamayan ayar kapalı varsayılana döner.
- **Tarayıcı kuralı da sunucudan gelir.** İzin yoksa sayfanın güvenlik kuralı (CSP) Google betiklerini hiç yükletmez.
- **Ortamlar ayrı.** Test ve canlının veritabanları ayrıdır; testteki yönetim işlemi canlıyı etkilemez.

| Parça | Yer |
|---|---|
| Ortam ve alan adı | `Application/Deployment.cs` |
| Reklam kararı | `Application/AdPolicy.cs`, sayaç ve ads.txt `AdService.cs` |
| Genel ayar, izin, teşhis | `Application/SiteService.cs`, `SettingsService.cs` |
| Hak ve puan | `Application/CreditService.cs`, `MembershipService.cs` |
| Web | `client/src/{site,consent,analytics}.js`, `AdSlot.jsx`, `CookieConsent.jsx`, `screens/{AdminSettings,SettingsForm,Credits,Legal}.jsx` |
| Mobil | `mobile/src/lib/ads.tsx`, `src/screens/{admin-settings,settings-form,credits,legal}.tsx` |

## Uçlar

Hepsi `/api/v1` altındadır.

| Yöntem | Yol | Yetki |
|---|---|---|
| GET | `/config` | Herkes. Yalnız açık değerler; reklam birimi, Firebase veya gizli bilgi içermez |
| GET/PUT | `/admin/ads` | `AdsManage` |
| GET/PUT | `/admin/analytics`, `/admin/firebase`, `/admin/site` | `SettingsManage` |
| GET/PUT | `/admin/scan-rules` | `CreditsManage` |
| GET | `/admin/diagnostics`, `/admin/settings-history` | `AdsManage` veya `SettingsManage` |
| GET | `/access/users/{id}/credits` | `UsersRead` veya `CreditsManage` |
| POST | `/access/users/{id}/credits` | `CreditsManage` |
| PUT | `/access/users/{id}/scan-limit` | `CreditsManage` |
| POST | `/hot-points/convert` | Üye; oran girilene kadar kapalı |

`/ads.txt` ve `/app-ads.txt` kökte, oturumsuzdur.

## Migration 025

`025_monetization_and_credits.sql` yalnız ekleme yapar: `balance_entries` hareket tablosu, `users.scan_limit`, `ai_usage.analysis_id`, yeni ayar ve reklam yeri adları, hesap silmenin güncel hali. Var olan bakiye, hak ve ayar değişmez. Canlıya almadan önce yedek alın; eski imaja dönülürse yeni tablo ve sütunlar kullanılmadan kalır.

## Hangi ayar nerede

| Yönetim ekranı, hemen geçerli | Dağıtım | Mobil uygulamayı yeniden derleme |
|---|---|---|
| Reklam açma, acil durdurma, yerler, alan adları | `Deployment__Stage` | AdMob uygulama kimlikleri (`HOTCOLLECT_ADMOB_IOS`, `HOTCOLLECT_ADMOB_ANDROID`) |
| AdSense ve reklam birimi kimlikleri | `HC_DOMAIN` (ikinci adres, TLS) | Firebase dosyaları ve SDK'sı |
| Ölçüm kimlikleri | Google OAuth bilgileri | Sunucu adresi (`EXPO_PUBLIC_API_URL`) |
| Marka, şirket, iletişim, onay sürümü | Gemini anahtarı | iOS `SKAdNetworkItems` |
| Tarama limiti, dönüşüm oranı | | |

Değişiklik kaydedildiği sunucuda hemen geçerlidir. Açık web sayfaları en geç yaklaşık 1 dakikada, mobil uygulama yeniden açılınca ya da 1 dakikadan uzun arka planda kaldıktan sonra öne gelince öğrenir.

## Dağıtım notu

`deploy/compose.yaml` artık `Deployment__Stage: ${STAGE}` içerir. Sunucudaki kopya otomatik değişmez. [VPS](VPS.md) kılavuzundaki `sudo bash connect` adımıyla güncellenene kadar ortam "belirlenmemiş" görünür; reklamlar kapalı kalır, Analytics ise test kimliğini kullanır.

## Gerçek geliri açma sırası

1. `hotcollect.app` alındı; yayına almak için [geçiş listesini](DOMAIN_MIGRATION_CHECKLIST.md) bitirin.
2. Şirket bilgilerini girin, hukuki metinleri yetkili birine inceletin.
3. AdSense ve AdMob hesaplarını açın, site ve uygulama onaylarını alın.
4. Google sertifikalı izin aracını (CMP) kurun.
5. Kimlikleri girin, Reklam ve ölçüm teşhisi ekranında bütün nedenlerin kapandığını görün.
6. En son Deneme modunu kapatın. Ekran ayrıca onay ister.

## Test sonuçları

Testler gerçek reklam, gerçek ölçüm veya gerçek Gemini çağrısı yapmaz.

31 Aralık 2026:

| Denetim | Sonuç |
|---|---|
| Sunucu testleri (test veritabanı) | 221 geçti |
| Web birim testleri | 26 geçti |
| Tarayıcı testleri, masaüstü ve telefon | Reklam, izin, ölçüm, hak ve üyelik senaryoları iki boyutta geçti; diğer ekranların testleri de geçti |
| Mobil testler ve tür denetimi | 92 geçti |
| iOS | Hata ayıklama derlemesi simülatörde örnek verilerle denendi |
| Android | JavaScript paketi üretildi; bu sürüm cihazda denenmedi |
| Sunucu imajı | Boş veritabanında bütün migration'lar uygulandı |

## Bilinen sınırlar

- Gerçek AdSense, AdMob, Analytics ve Firebase hesabıyla deneme yapılmadı; hesaplar henüz yok.
- Otomatik reklam (Auto Ads) desteklenmez. Google yerleri kendisi seçtiği için yönetim, Pro üye ve sayfa yasakları garanti edilemez.
- Ödüllü reklam yalnız ayar ve kayıt türü olarak hazırdır; hiçbir uç ödül vermez.
- Mobil reklam SDK'sı (16.3.4) Expo yükseltilene kadar değiştirilemez.
- Hukuki metinleri bir hukukçu henüz incelemedi.
