# Mobil test sonuçları

Tarih: 2026-12-24, kartonet okuma 2026-12-28, üyelik, reklam ve widget 2026-12-29. Kod: `codex/monorepo-independent-pipelines` dalı.

## Özet

| Kontrol | Sonuç |
|---|---|
| Mobil testler (`npx jest`) | 77 / 77 geçti (2026-12-29) |
| TypeScript (`npx tsc --noEmit`) | Hatasız |
| Backend testleri | 200 / 200 geçti (yerelde, `hotmigrator_test`, 2026-12-29) |
| iOS simülatör derlemesi (Debug, sıfırdan) | Başarılı, bu bilgisayarda (yeni okuyucuyla 2026-12-28) ve GitHub Actions'ta |
| Android debug APK (sıfırdan) | Başarılı, GitHub Actions'ta ve yeni okuyucuyla bu bilgisayarda (2026-12-28) |
| Android yayın derlemesi (Release, x86_64, geliştirme imzası) | Başarılı, öykünücüde denendi |
| iOS yayın derlemesi, mağaza imzası | Blocked: geliştirici hesapları ve sertifikalar yok |
| Gerçek iPhone ve Android cihaz | Blocked: bağlı cihaz yok |
| Gerçek Google hesabıyla giriş | Yapılmadı |
| Gerçek Gemini çağrısı | Yapılmadı (izin verilmedi) |
| Web ekran testleri (Playwright) | GitHub Actions'ta masaüstü ve mobil boyutta geçti; üyelik eklendikten sonra yerelde tamamı 254 geçti, 28 atlandı (2026-12-29) |
| Yayın iş akışları (`release-*.yml`) | Çalıştırılmadı |

## Ortam

- iOS: iPhone 17 Pro ve iPhone 17 simülatörleri, iOS 26.2.
- Android: Pixel 3a öykünücüsü, API 32. Android 16 (API 36) öykünücüsünde yalnız açılış, giriş, katalog ve ayarlar görüldü.
- Sunucu: bu deponun gerçek API'si, ayrı test veritabanı, sentetik Google sağlayıcısı ve sahte Gemini. Bu yüzden giriş ve yapay zekâ sonuçları canlı doğrulama sayılmaz.
- Test sunucusuna, SKU ile eşlenen geçici bir yerel görsel dizini verildi. Üretim verisine dokunulmadı.

## iOS simülatöründe görülenler

- Karşılama, sistem tarayıcısıyla giriş, ilk kullanıcı adı, çıkış, süresi dolan oturum.
- Çıkış yapılmışken açılan bağlantı: giriş ekranı, sonra hedef ekran ve çalışan geri düğmesi.
- Ana sayfa, menü, açık ve koyu tema, en büyük erişilebilirlik yazı boyutu (katalog).
- Görselli katalog, araç detayı, galeri, koleksiyona ekleme, geçersiz fiyatın reddi, liste oluşturma ve listeye ekleme.
- Sistem fotoğraf seçici. Kart yazısı cihazda okundu, araç bulundu, tanıma isteği gönderilmedi.
- Topluluk akışı, beğeni, paylaşım, konuya yanıt, istatistikler, bildirimler, yardım.
- Açık oturumlar, diğer oturumları kapatma, fotoğraf alanı.
- Yönetim ana sayfası, kullanıcı ve moderasyon listeleri, doğrulama talebi detayı.
- Teknik sorun bildirme, yanıtın Bildirimler ekranına gelmesi, yönetici listesi ve sonuçlandırma.
- Yönetici: fotoğraf katkısını gerekçeyle reddetme (üyeye bildirim gitti), topluluk yorumunu gerekçeyle reddetme.
- Hesap silme: onay yazısı, silme, giriş ekranına dönüş. Aynı kimlik yeniden girince boş bir hesap açılıyor.
- Seri kartı ve seri detayı.
- Taramalarım: kartonetsiz tarama gönderildi, listede silinme tarihiyle göründü, detayı açıldı, silme düğmesi yok. Yönetici aynı taramayı Üye taramaları ekranında açtı ve görüntüleme işlem geçmişine yazıldı.

## Android öykünücüsünde görülenler

- Karşılama, girişi iptal etme, girişten dönüş, hedef ekrana dönüş, uygulama yeniden kurulunca oturumun korunması.
- Google adımı betikle tamamlandı: öykünücünün Chrome'u önce kendi kullanım koşullarını soruyor ve bunlar kabul edilmedi. Tarayıcı sayfasının kendisi görülmedi.
- Ana sayfa, menü, koyu tema, 1,6 kat yazı boyutu (katalog).
- Katalog araması ve filtreler, detay, koleksiyona ve garaja ekleme, koleksiyon, listeler, istatistikler, topluluk akışı.
- Kart yazısı cihazda okundu, 0 tanıma isteği. Okunamayan kartta izinle tek (sahte) tanıma isteği gitti.
- Kamera izni istemi, reddedilen izin ekranı, önizleme ve çekim, karanlık fotoğraf uyarısı.
- Ayarlar, profil, garaj ayarları, açık oturumlar listesi, fotoğraf alanı.
- Kullanıcılar, yöneticiler, moderasyon listesi, doğrulama talebi detayı.
- İlk girişte kullanıcı adı, hesap silme, kurucu hesabın silinememesi.
- Yönetim kararları: pasife alma, askıya alma, admin yetkisi verme, işlem geçmişi. Kısıtlı hesap ekranı, itiraz gönderme ve itirazı kabul etme.
- Moderasyonda yayımlama kararı. Takip, beğeni, engelleme ve engeli kaldırma. Paylaşım oluşturma, düzenleme, silme.
- Listeye ekleme, listeler arası taşıma, Satın Aldım, seri detayı, toplu kondisyon düzenleme.
- Bağlantı yokken açılış: hata mesajı ve "Yeniden dene".
- Teknik sorun bildirme, yönetici listesi, yanıt yazıp sonuçlandırma.
- Katalog fotoğrafı katkısı: iki onay verilmeden gönderilmiyor; konum ve cihaz bilgisi taşıyan fotoğraf sunucuya bu bilgiler olmadan ulaştı.
- Taramalarım listesi ve detayı, üyeye kapalı yönetici ekranı, yöneticinin Üye taramaları ekranı ve görüntüleme kaydı. Tarama iPhone simülatöründen gönderilmişti; Android'de yeni tarama gönderilmedi.
- Yayın sürümü: 8 soğuk açılış, giriş, bozuk bağlantılar.

## Kartonet okuma denemesi (2026-12-28)

Uygulamanın kendi okuma ve arama kodu (`scanCard`), geliştirme sürümü içinde iki kaynaktan fotoğraflarla çalıştırıldı: 26 kullanıcı fotoğrafı ve katalogdan seçilen 144 kartonet (üç kez 48; hepsi 421×631 piksele küçültülmüş). Katalog aramaları, sunucu kurallarının 17.940 çeşitlik tam katalog kopyası üzerindeki benzetimiyle yanıtlandı. "Bulundu", doğru adın ilk beş öneride olmasıdır.

| Cihaz | Kullanıcı fotoğrafı | Katalog kartoneti | Yanlış öneri | Ortalama / en uzun süre |
|---|---|---|---|---|
| iPhone 17 Pro simülatörü (Vision) | 24 / 26 | 46 + 48 + 43 = 137 / 144 | 1 (Custom '77 Dodge Van yerine Dodge Van) | 1,7 sn / 30 sn |
| Android 16 öykünücüsü (ML Kit) | 24 / 26 | 45 + 48 + 42 = 135 / 144 | 1 (Deora II yerine Deora) | 0,6 sn / 5,7 sn |

- Bulunamayan iki kullanıcı fotoğrafındaki araçlar (Racing Convoy, Fiat 500 Topolino 1936) katalogda yok.
- Bulunamayan katalog kartonetlerinin çoğunda yazı bu boyutta 3-5 piksel ve koyu zemindedir veya kart çoklu pakettir.
- Tarama ekranı iki platformda ayrı test sunucusunun gerçek API'siyle de denendi: iPhone'da 1999 Nissan Maxima, Android'de '83 Chevy Silverado bulundu, tanıma isteği gönderilmedi.
- Süreler bu bilgisayardaki simülatöre aittir. Gerçek telefon, kamera çekimi, parlama ve bulanıklık denenmedi.

## Üyelik, reklam ve widget denemesi (2026-12-29)

Yayın (Release) derlemeleri, ayrı test sunucusu, sentetik hesaplar, sahte Gemini ve Google'ın örnek reklamlarıyla denendi. Cihazlar: iPhone 17 Pro simülatörü ve Android 16 (API 36) öykünücüsü.

| Görülen | iPhone | Android |
|---|---|---|
| Menüde "Pro'ya yükselt", yöneticide "Pro üyeliğim" | Evet | Evet |
| Fiyatlandırma: ₺250, %28, "ödeme henüz açılmadı" | Evet | Evet |
| Kartonetsiz araçta taban yazısının cihazda okunması, yapay zekâ hakkı harcanmaması | Evet | Evet |
| 0/5 hakla okunamayan fotoğraf: "Maalesef fotoğraf çözümlenemedi" ve Pro teklifi | Evet | Evet |
| Kartonetli tarama sonucu | Evet | Evet |
| Sonuç altındaki reklam; 3. taramadan çıkınca tam ekran reklam | Evet | Evet |
| Katalog reklamı | Evet | Evet |
| Araç detayı reklamı | Hayır | Evet |
| Pro üyede tarama ekranında reklam çıkmaması | Evet | Evet |
| Widget'ı ana ekrana ekleme; Standart üyede Pro sayfası, Pro üyede doğru türle kamera | Evet | Evet |
| Uygulama kapanmışken widget | Evet | Evet |
| Yönetim: üye özeti ve istatistikler, Pro süzgeci | Evet | Evet |
| Yönetim: üyeyi Pro yapma, reklam ayarını kaydetme | Evet | Hayır |
| Yönetim: Üyelik ve ödeme ekranı | Hayır | Evet |

Aynı gün widget kutucuklarına web'in kartonetli ve kartonetsiz tarama görselleri kondu; orta boy widget iki platformda ana ekranda görüldü. Küçük iPhone widget'ı görülmedi.

Bu denemede bulunup düzeltilenler:

- Tarama sonucu ve Pro teklifi fotoğrafın altında, ekranın dışında kalıyordu. Artık kendiliğinden görünüre geliyor (web'de de).
- Kartonetli taramada hak bitmişken izin kutusu işaretli değilse Pro teklifi çıkmıyordu (web'de de).
- Android, arka planda kapattığı uygulamayı widget'tan açarken önceki tarama türünü gösteriyordu. `ScanWidgetPackage` yeni adresi etkinliğe yazar; dört açılış sırasıyla doğrulandı.
- `react-native-google-mobile-ads` 16.5.0 Android'de derlenmedi: Kotlin 2.3 ile üretilmiş kitaplığı React Native 0.83'ün derleyicisi (2.1.20) okuyamıyor, Kotlin 2.2 ise `react-native-gesture-handler` 2.30'u bozuyor. Son uyumlu sürüm 16.3.4 kullanılıyor; Expo yükseltmesinde yeniden bakılmalı.
- Silinmiş ama listede duran bir fotoğraf seçilince teknik bir İngilizce hata görünüyordu.

Denenmeyenler: gerçek satın alma ve iptal, gerçek reklam birimi ve kazanç, iyzico ödeme sayfası, kilit ekranı widget'ı, gerçek telefon.

## Yeni tarama ekranı ve eksik araç bildirimi (2026-12-29)

iPhone 17 Pro simülatöründe Release derlemesi, sahte sunucu yanıtları ve sentetik kartonet görseliyle denendi; veritabanı ve Gemini kullanılmadı. Görülenler: işaretli izin ve Hot Point bilgisi, "Analizi Başlat", taramanın `useHotPoint` göndermesi, "koleksiyonda bulunmuyor" uyarısı, AI adının ve okunan kodun bildirime gelmesi, iki izin olmadan gönderilememesi, gönderim sonrası bilgi. Yönetici ekranı yalnız Jest ile denendi. Android'de elle denenmedi.

## Bilgi güvenliği kontrolü (2026-12-24)

Yalnız ayrı test veritabanında ve sentetik hesaplarla yapıldı.

- Gerçek mobil oturum anahtarlarıyla 241 istek denendi: başka üyenin koleksiyonu, kopyaları, listeleri, garajı, fotoğrafları ve oturumları; üye hesabıyla yönetim uçları; değiştirilmiş anahtar; ikinci kez kullanılan giriş kodu; yanlış PKCE doğrulayıcısı; bozuk görsel ve sorgu. Hepsi reddedildi veya boş döndü.
- iOS ve Android üretim paketlerinde gizli anahtar, e-posta veya yerel dosya yolu bulunmadı.
- Android'de oturum anahtarı Keystore ile şifreli duruyor, çıkışta siliniyor. Diğer dosyalarda ve cihaz loglarında kişisel veri yok.
- Bozuk, çok uzun veya yetkisiz 11 `hotcollect://` bağlantısı uygulamayı kapatmadı, yönetim verisi göstermedi.
- Android yayın manifestinde yedekleme kapalı. Dışa açık bileşenler ana ekran ve yalnız sistemin çağırabildiği `ProfileInstallReceiver`. İzinler: kamera, internet, ağ durumu, titreşim, biyometri (SecureStore'dan gelir).
- Düzeltildi: iOS, oturum anahtarını, e-postayı ve koleksiyon yanıtlarını şifresiz `Cache.db` dosyasına yazıyordu. `modules/private-network` ortak önbelleği ilk istekten önce kapatır ve eski dosyayı siler. iPhone 17 simülatöründe eski dosyanın üstüne kurulumda, girişte ve beş ekranda doğrulandı: önbellekte yanıt, anahtar veya e-posta yok.
- Düzeltildi: iOS yayın ayarında yerel ağa şifresiz bağlantı izni kalıyordu; geliştirme istemcisinin bağlantı şeması yayın sürümüne giriyordu; kullanılmayan `expo-clipboard` dışa açık bir Android bileşeni ekliyordu. `lib.test` bu ayarları korur.
- `npm audit`: 17 bulgu, çoğu derleme aracı. Uygulamaya giren `decode-uri-component` bozuk metinde yavaşlar, ama uygulama bu işlevi çağırmaz. Expo sürüm yükseltmesinde yeniden bakılmalı.

## Hiçbir platformda elle denenmeyenler

- Uyarı, topluluk kısıtı ve kapatma kararları; moderasyonda kilitleme; içerik itirazı; kategori yönetimi.
- Toplu listeye ekleme.
- Fotoğrafı döndürme ve kırpma.
- Apple ile giriş (Apple Developer hesabı gerekir; sahte Apple yanıtlarıyla test edildi).
- VoiceOver ve TalkBack ile gezinme, azaltılmış hareket, tablet düzeni.
- iOS'ta gerçek kamera görüntüsü (simülatörde kamera yok), fener, kamera değiştirme.

## Bu turda bulunup düzeltilenler

- iOS simülatöründe giriş tamamlanmıyordu: Safari `http://localhost` üzerinde `Secure` cookie saklamıyor. Yalnız geliştirme ortamı ayarı değişti.
- Uygulama açıkken gelen bağlantı, girişten sonra ana sayfaya düşüyordu. Düzeltildi, kalıcı test eklendi.
- Yayın paketi, Metro önbelleğinden önceki derlemenin sunucu adresini alabiliyordu. `metro.config.js` adresi önbellek anahtarına ekler; art arda üç derlemeyle doğrulandı.
- Ana sayfadaki tarama görsellerinin içindeki yazı kesiliyordu.
- Liste kartında dar düğmede kesilen "Taşı" kendi satırına alındı.
- Büyük yazıda kesilen sıralama seçici, sekme adları ve arama ipucu düzeltildi.

## Bilinen küçük eksikler

- `CODE_SIGNING_ALLOWED=NO` ile yapılan iOS derlemesi yalnız derleme kontrolüdür: uygulama açılır, ama anahtar zincirine yazamadığı için giriş tamamlanmaz. Simülatörde denemek için `CODE_SIGN_IDENTITY=-` kullanın.
- Android geliştirme sürümü, öykünücü ağır yük altındayken bir kez React Native içinde çöktü (`MountingCoordinator`, SIGSEGV). Nedeni bulunamadı. Yayın sürümünde 8 açılışta tekrarlanmadı.
- Android 12L öykünücüsünün çekirdeği denemede bir kez çöküp yeniden başladı (`kernel_panic`). Uygulama hatası bulunmadı, aynı adım sonra çalıştı.
- Bir pencere açıkken gelen bağlantının ekranı, pencere kapatılana kadar arkada kalıyor.
- Android'de kamera ekranında durum çubuğu simgeleri koyu kalıyor, siyah zeminde zor seçiliyor.
