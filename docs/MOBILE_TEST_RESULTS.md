# Mobil test sonuçları

Tarih: 2026-12-23. Kod: `e6b517e` ve üzerindeki commit edilmemiş değişiklikler.

## Özet

| Kontrol | Sonuç |
|---|---|
| Mobil testler (`npx jest`) | 42 / 42 geçti |
| TypeScript (`npx tsc --noEmit`) | Hatasız |
| Backend testleri (`hotmigrator_test`) | 144 / 144 geçti |
| iOS simülatör derlemesi (Debug) | Başarılı |
| Android debug APK | Başarılı |
| iOS ve Android yayın derlemesi, imzalama | Blocked: geliştirici hesapları ve sertifikalar yok |
| Gerçek iPhone ve Android cihaz | Blocked: bağlı cihaz yok |
| Gerçek Google hesabıyla giriş | Yapılmadı |
| Gerçek Gemini çağrısı | Yapılmadı (izin verilmedi) |
| Web Playwright testleri | Bu turda çalıştırılmadı |

## Ortam

- iOS: iPhone 17 Pro simülatörü, iOS 26.2.
- Android: Pixel 3a öykünücüsü, API 32.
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

## Android öykünücüsünde görülenler

- Karşılama, girişi iptal etme, girişten dönüş, hedef ekrana dönüş, uygulama yeniden kurulunca oturumun korunması.
- Google adımı betikle tamamlandı: öykünücünün Chrome'u önce kendi kullanım koşullarını soruyor ve bunlar kabul edilmedi. Tarayıcı sayfasının kendisi görülmedi.
- Ana sayfa, menü, koyu tema, 1,6 kat yazı boyutu (katalog).
- Katalog araması ve filtreler, detay, koleksiyona ve garaja ekleme, koleksiyon, listeler, istatistikler, topluluk akışı.
- Kart yazısı cihazda okundu, 0 tanıma isteği. Okunamayan kartta izinle tek (sahte) tanıma isteği gitti.
- Kamera izni istemi, reddedilen izin ekranı, önizleme ve çekim, karanlık fotoğraf uyarısı.
- Ayarlar, profil, garaj ayarları, açık oturumlar listesi, fotoğraf alanı.
- Kullanıcılar, yöneticiler, moderasyon listesi, doğrulama talebi detayı.

## Hiçbir platformda elle denenmeyenler

- Yönetim ve moderasyon kararları (onay, ret, uyarı, askı, yetki verme). Backend testleri uçları kapsar.
- Seri ekranları, Satın Aldım, listeler arası taşıma, toplu işlemler.
- Paylaşımı düzenleme ve silme, içerik itirazı, engelleme, takip.
- Fotoğraf katkısı gönderme, fotoğrafı döndürme ve kırpma.
- VoiceOver ve TalkBack ile gezinme, azaltılmış hareket, tablet düzeni, çevrimdışı kullanım.
- iOS kamera ekranı (simülatörde kamera yok), fener, kamera değiştirme.

## Bu turda bulunup düzeltilenler

- iOS simülatöründe giriş tamamlanmıyordu: Safari `http://localhost` üzerinde `Secure` cookie saklamıyor. Yalnız geliştirme ortamı ayarı değişti.
- Uygulama açıkken gelen bağlantı, girişten sonra ana sayfaya düşüyordu. Düzeltildi, kalıcı test eklendi.
- Büyük yazıda kesilen sıralama seçici, sekme adları ve arama ipucu düzeltildi.

## Bilinen küçük eksik

- Android'de kamera ekranında durum çubuğu simgeleri koyu kalıyor, siyah zeminde zor seçiliyor.
