# Google Analytics ve Firebase

Genel bakış: [MONETIZATION_GUIDELINE](MONETIZATION_GUIDELINE.md).

## Ölçüm nasıl çalışır

Google Analytics'e yalnız `client/src/analytics.js` yazar. Üç koşul birlikte gerekir: ayar açık, bu adresin ölçüm kimliği girilmiş, ziyaretçi analitik çerezine izin vermiş. Biri eksikse Google betiği yüklenmez; sayfanın güvenlik kuralı da izin vermez. Yönetim ekranları ölçülmez. Web'in tek sağlayıcısı Google Analytics'tir; Firebase Analytics web'de çalıştırılmaz, böylece olay iki kez sayılmaz.

| Kimlik | Kullanıldığı yer |
|---|---|
| Kalıcı | Canlı ortam ve Marka ve hukuki bilgiler ekranına yazılan kalıcı alan adı |
| Geçici adres | Canlı ortam, diğer adresler |
| Test | Canlı olmayan her ortam |

Üçü için ayrı mülk açın. Kapalı veya boş kimlik hiçbir şey göndermez.

## Yönetim

Admin Paneli → **Analytics ve Firebase** (`SettingsManage`): ölçüm açık, olaylar açık (kapalıysa yalnız sayfa görüntüleme), hata ayıklama modu, üç ölçüm kimliği.

## Hesap açılınca

1. [analytics.google.com](https://analytics.google.com) → Yönetici → Mülk oluştur → Web veri akışı. Ölçüm kimliği `G-…` biçimindedir.
2. **Gelişmiş ölçüm → Sayfa görüntülemeleri → Gelişmiş ayarlar → "Tarayıcı geçmişi olaylarına dayalı sayfa değişiklikleri" seçeneğini kapatın.** Uygulama sayfa görüntülemeyi kendisi gönderir; açık kalırsa çift sayılır.
3. Site aramasını da kapatın; aranan metnin gönderilmemesi ilkesini korur.
4. Kimliği girin, onay verip DebugView ekranında denetleyin.

## Olaylar

| Olay | Parametre |
|---|---|
| `page_view` | Sayfa türü, başlık, yönlendiren sitenin kökü |
| `sign_up`, `login` | Yöntem |
| `search` | Sonuç sayısı (aranan metin gönderilmez) |
| `view_item` | Katalog araç numarası |
| `add_to_collection`, `remove_from_collection`, `add_to_wishlist` | - |
| `photo_scan_started`, `photo_scan_completed`, `photo_scan_failed` | Tarama türü, eşleşme, hata kodu |
| `vehicle_identified`, `scan_credit_used` | Tarama türü |
| `hotpoint_spent` | Neden |
| `premium_subscription_started` | - |

Liste `EVENTS` kaydındadır; kayıtta olmayan olay veya parametre atılır. `@` içeren metin gönderilmez. Kullanıcı adı, profil adresi, liste adı ve numaralar sayfa adresinden çıkarılır.

Gönderilmeyenler: `hotpoint_earned` (puan yönetici onayında, üyenin tarayıcısı dışında kazanılır), `vehicle_identification_confirmed` (ayrı bir onay adımı yok), `scan_credit_purchased` (hak satılmıyor), `rewarded_ad_completed` (özellik kapalı).

## Firebase

| Hizmet | Karar |
|---|---|
| Analytics | Web'de kullanılmaz. Mobilde ölçüm istenirse eklenecek |
| Crashlytics | Mağaza sürümünden önce en yararlı hizmet; önerilir |
| Performance | Gerçek kullanıcı trafiği oluşunca değerlendirilir |
| Cloud Messaging | Anlık bildirim özelliği yapılırsa gerekir |
| Authentication | Kullanılmaz; Google ve Apple girişi aynen kalır |

Bugün hiçbir uygulamada Firebase SDK'sı yoktur. Yönetim ekranı web, Android ve iOS için açık yapılandırma alanlarını saklar; tek başına bir şey başlatmaz. Alanlar Firebase konsolu → Proje ayarları → Uygulamalarınız bölümündedir. Bu değerler herkese açık istemci bilgisidir, yine de `/config` yanıtına konmaz. **Hizmet hesabı anahtarını bu ekrana yazmayın**; gerekirse dağıtımın gizli değişkenlerine girilir.

Mobilde etkinleştirmek için:

1. Firebase'de iOS ve Android uygulamalarını paket kimlikleriyle ekleyin.
2. `google-services.json` ve `GoogleService-Info.plist` dosyalarını derleme ortamına verin, depoya koymayın.
3. Expo SDK 55 ile uyumlu `@react-native-firebase` paketlerini ekleyip iki platformda derleyin.
4. Analytics ve Crashlytics otomatik toplamasını kapalı başlatın; izin alındıktan sonra açın.
5. Mağaza gizlilik formlarını güncelleyin.

Sunucu ayarı tek başına yetmez: bu adımlar yeni bir uygulama sürümü gerektirir.
