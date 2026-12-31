# Üyelik, ödeme ve reklam

Kurallar 28 Aralık 2026'da resmî kaynaklardan araştırıldı. Hukuki görüş değildir; yayından önce yeniden doğrulayın.

## Planlar

| | Standart | Pro |
|---|---|---|
| Koleksiyon, listeler, topluluk | Sınırsız | Sınırsız |
| Cihazda yazı okuma (kartonetli ve kartonetsiz) | Sınırsız | Sınırsız |
| Gemini ile tarama | Hesap ömründe 5 (ayarlanabilir), sonra ek haklar, sonra tarama başına 1 Hot Point | Sınırsız |
| Ana ekran widget'ı | Pro teklifi açılır | Kamera açılır |
| Reklam | Var (yönetici açarsa) | Yok |

- Plan her istekte veritabanından hesaplanır. Kurucu ve etkin **Admin** rolü her zaman Pro'dur, Moderatör değildir.
- Başarısız Gemini çağrısının hakkı geri verilir (`ai_refunds`). Saklı sonuç hak kullanmaz. Aynı kural Hot Point için de geçerlidir. Puan yalnız ücretsiz hak bittiğinde ve üye taramadan önce bilgilendirildiğinde harcanır; puan satılmaz. Bu sürümden önceki taramalar da 5 hakka sayılır.
- Hesabını silip yeniden açan kullanıcı yeni 5 hak alır; silinen hesabın kaydı tutulmaz.
- "Kullandığı gün" sayısı migration 022 ile sayılmaya başlar, geriye dönük değildir.
- Kartonetsiz tarama önce taban yazısını cihazda okur, yalnız eşit kod ve eşit ad kabul eder. Sonuç yoksa izin ve hak varsa Gemini'ye gider; hak bittiyse "Maalesef fotoğraf çözümlenemedi" ve Pro teklifi görünür.

Yönetim: Admin Paneli → **Kullanıcılar ve planlar** (`UsersRead`, plan değiştirmek için `PlansManage`), **Üyelik ve ödeme** (`PaymentsManage`), **Reklamlar** (`AdsManage`), **Tarama hakkı ve Hot Point** (`CreditsManage`). Hak kuralları: [SCAN_CREDITS_AND_HOTPOINT_GUIDE](SCAN_CREDITS_AND_HOTPOINT_GUIDE.md).

## Fiyat gösterimi

Varsayılan yıllık ₺250, normal fiyat ₺350, gösterilen indirim %28. Üstü çizili fiyat yalnız ürün gerçekten o fiyattan satıldıysa kullanılabilir. Bu yüzden başlangıçta "Lansman indirimi. Lansman sonrası ₺350" yazar; üstü çizili gösterim yönetim ekranından açılır. Buradaki fiyat yalnız gösterimdir, tahsil edilen tutar iyzico, App Store ve Google Play panellerinden gelir.

## Otomatik yenileme

- **Web:** Abonelik Sözleşmeleri Yönetmeliği, sözleşmenin kendiliğinden uzamasını baştan şart koşmayı yasaklar. Satın alma yenileme kapalı başlar, hemen ardından "Otomatik yenilemeyi aç (önerilir)" sunulur. Kapalıysa iyzico aboneliği bitişten 5 gün önce durdurulur.
- **Telefon:** yenilemeyi mağaza yönetir; ekran açık tutmayı önerir ve nereden kapatılacağını söyler.
- Bitişten 14 gün önce uygulama içi bildirim gider.

## Ödemeyi açmak (hesaplar hazır olunca)

Anahtarlar **Üyelik ve ödeme** ekranına girilir, sunucuda şifrelenir ve geri gösterilmez. Şifre `DataProtection__KeySecret` ile bağlıdır; bu değer kaybolursa anahtarlar yeniden girilir.

1. **Ortak:** satış sözleşmesi ve gizlilik politikası sayfalarının `https://` adreslerini Fiyat bölümüne girin. İkisi de avukat onayı gerektirir.
2. **Web, iyzico:** üye işyeri hesabı ve Abonelik eklentisi; panelde ürün ve yıllık plan oluşturun. API anahtarı, gizli anahtar ve plan kodunu girin. Bildirim adresi `https://<alan>/webhooks/iyzico`. Önce "Deneme ortamı" açık kalsın: bu durumda yalnız adminler ödeyebilir.
3. **App Store:** App Store Connect'te 1 yıllık otomatik yenilenen abonelik. Paket ve ürün kimliğini girin. Server Notifications V2 adresi `https://<alan>/webhooks/apple`. İnceleme ekibi Sandbox satın alma yaptığı için sunucu bunları kabul eder ve `test` olarak işaretler.
4. **Google Play:** yıllık abonelik, Play Developer API yetkili hizmet hesabı (JSON), Pub/Sub bildirim adresi `https://<alan>/webhooks/google`.

Webhook gövdesine güvenilmez: Apple verisi imza zinciriyle, Google ve iyzico satın almaları sağlayıcıya yeniden sorularak doğrulanır. Kart bilgisi HotCollect'e hiç gelmez; iyzico'nun istediği ad, telefon, kimlik numarası ve adres saklanmaz ve loglanmaz. Saatlik görev kaçan bildirimleri tamamlar.

**Denenmedi:** gerçek iyzico, App Store ve Google Play satın alması. Testler sahte sağlayıcıyla çalışır.

## Reklamlar

Güncel kurallar, koşullar ve kurulum: [ADVERTISING_CONFIGURATION](ADVERTISING_CONFIGURATION.md). Özet:

| Yer | Görünüm |
|---|---|
| Katalog, koleksiyon, araç detayı, tarama sonucu | Bir reklam alanı |
| Ana sayfa (web) ve katalogda araçların arası | Kapalı başlar |
| Telefonda tarama sonucundan çıkarken | Tam ekran; varsayılan 3 taramada bir, en az 10 dakika arayla, günde en çok 4 |
| Kamera, yönetim, ayarlar, fiyatlandırma, giriş | Yok |

Reklamlar kapalı ve deneme modunda başlar. Yalnız kişiselleştirilmemiş reklam istenir, iOS izleme izni sorulmaz, Android reklam kimliği izni kaldırılmıştır, telefonda içerik sınırı "G" dir. Panel uygulamanın kendi gösterim ve tıklama sayısını tutar (`ad_stats`, kullanıcı bilgisi yok). Deneme modundaki örnek reklamlar sayılmaz. Kazanç yalnız AdMob ve AdSense hesaplarında görünür.

- **AdMob:** iOS ve Android uygulaması için ayrı uygulama kimliği, banner ve tam ekran birimi. Uygulama kimlikleri derlemede de gerekir: `HOTCOLLECT_ADMOB_IOS`, `HOTCOLLECT_ADMOB_ANDROID`. Bunlarsız derleme yalnız Google'ın örnek reklamlarını gösterebilir. AB kullanıcıları için AdMob'da izin mesajı oluşturun; uygulama onu açılışta sorar. `/app-ads.txt` canlı ortamda ve izinli alan adında kendiliğinden hazırlanır.
- **AdSense:** yayıncı kimliği ve reklam birimi numarası. `/ads.txt` aynı koşulla hazırlanır. Google, içeriğinin çoğu giriş arkasında olan siteleri reddedebilir. AdSense betiği yalnız reklam görecek ve reklam çerezine izin vermiş kişiye, nonce'lu ayrı CSP ile yüklenir.
- Kendi gerçek reklamlarınıza tıklamayın; denemek için deneme modunu kullanın.

## Ana ekran widget'ı

- **iPhone:** `mobile/targets/scan-widget` (WidgetKit). Orta boyda iki düğme, küçük ve kilit ekranı boyunda tek tür.
- **Android:** `mobile/modules/scan-widget`. İki düğmeli, boyutu değiştirilebilir.

İkisi de yalnız `hotcollect://scan?type=carded|loose&from=widget` adresini açar ve hesap bilgisi taşımaz. Planı uygulama denetler.

## Gemini deneme dönemi

AI Studio faturalandırması kapalıyken Google'ın ücretsiz hizmeti kullanılır. Google bu fotoğrafları ürünlerini geliştirmek için kullanabilir ve çalışanları inceleyebilir; AB, Birleşik Krallık ve İsviçre'deki kullanıcılara ve 18 yaş altına sunulamaz. İzin metni bunu söyler ve kutu işaretsiz başlar (`aiTrial`). Ücretsiz kota tüm uygulama için ortaktır: Pro üyenin hakkı sınırsızdır ama kota dolarsa tarama bekler. Üretimde ücretsiz hizmetle açmak `Gemini__FreeTrialAccepted=true` ister. Faturalandırma açılınca `Gemini__Tier=Paid` ve `Gemini__ProductionTermsReviewed=true` yapın; izin metni kendiliğinden eski haline döner.
