# Mobil test sonuçları

Tarih: 2026-12-23. Kod: `codex/monorepo-independent-pipelines` dalı.

## Özet

| Kontrol | Sonuç |
|---|---|
| Mobil testler (`npx jest`) | 46 / 46 geçti |
| TypeScript (`npx tsc --noEmit`) | Hatasız |
| Backend testleri | GitHub Actions'ta tümü geçti; yerelde yalnız ilgili testler (46 / 46) |
| iOS simülatör derlemesi (Debug, sıfırdan) | Başarılı, bu bilgisayarda ve GitHub Actions'ta |
| Android debug APK (sıfırdan) | Başarılı, GitHub Actions'ta |
| iOS ve Android yayın derlemesi, imzalama | Blocked: geliştirici hesapları ve sertifikalar yok |
| Gerçek iPhone ve Android cihaz | Blocked: bağlı cihaz yok |
| Gerçek Google hesabıyla giriş | Yapılmadı |
| Gerçek Gemini çağrısı | Yapılmadı (izin verilmedi) |
| Web ekran testleri (Playwright) | GitHub Actions'ta masaüstü ve mobil boyutta geçti |
| Yayın iş akışları (`release-*.yml`) | Çalıştırılmadı |

## Ortam

- iOS: iPhone 17 Pro ve iPhone 17 simülatörleri, iOS 26.2.
- Android: Pixel 3a öykünücüsü, API 32. Android 16 (API 36) öykünücüsü bu bilgisayarda yük altında dondu, uygulama orada doğrulanmadı.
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
- Hesap silme: onay yazısı, silme, giriş ekranına dönüş. Aynı kimlik yeniden girince boş bir hesap açılıyor.
- Seri kartı ve seri detayı.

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

## Hiçbir platformda elle denenmeyenler

- Uyarı, topluluk kısıtı ve kapatma kararları; moderasyonda ret ve kilitleme; içerik itirazı; kategori yönetimi.
- Toplu listeye ekleme.
- Fotoğraf katkısı gönderme, fotoğrafı döndürme ve kırpma.
- Apple ile giriş (Apple Developer hesabı gerekir; sahte Apple yanıtlarıyla test edildi).
- VoiceOver ve TalkBack ile gezinme, azaltılmış hareket, tablet düzeni.
- iOS kamera ekranı (simülatörde kamera yok), fener, kamera değiştirme.

## Bu turda bulunup düzeltilenler

- iOS simülatöründe giriş tamamlanmıyordu: Safari `http://localhost` üzerinde `Secure` cookie saklamıyor. Yalnız geliştirme ortamı ayarı değişti.
- Uygulama açıkken gelen bağlantı, girişten sonra ana sayfaya düşüyordu. Düzeltildi, kalıcı test eklendi.
- Liste kartında dar düğmede kesilen "Taşı" kendi satırına alındı.
- Büyük yazıda kesilen sıralama seçici, sekme adları ve arama ipucu düzeltildi.

## Bilinen küçük eksikler

- `CODE_SIGNING_ALLOWED=NO` ile yapılan iOS derlemesi yalnız derleme kontrolüdür: uygulama açılır, ama anahtar zincirine yazamadığı için giriş tamamlanmaz. Simülatörde denemek için `CODE_SIGN_IDENTITY=-` kullanın.
- Bir pencere açıkken gelen bağlantının ekranı, pencere kapatılana kadar arkada kalıyor.
- Android'de kamera ekranında durum çubuğu simgeleri koyu kalıyor, siyah zeminde zor seçiliyor.
