# Fotoğraf ve veri politikası — geliştirme taslağı

Bu belge production gizlilik bildiriminin hukuki onaylı sürümü değildir. Ürün yayına açılmadan hedef bölgeler, kullanıcı yaşı, sağlayıcı şartları ve veri işleme sözleşmeleri incelenmelidir.

- Koleksiyon, liste ve kişisel fotoğraflar hesap sahibine özeldir. Admin yalnız yetkili istisna incelemelerinde kişisel talep/fotoğraflara erişebilir.
- Araç tanımada gönderim öncesi Google Gemini onayı gerekir. Katalogda fotoğraf paylaşma izni ayrı ve başlangıçta işaretsizdir. Onay verilmemesi koleksiyon kullanmayı engellemez.
- Free Tier geliştirme testlerinde kişisel veri içermeyen görseller kullanılmalıdır. Production'da Paid Tier ve `Gemini__ProductionTermsReviewed=true` olmadan canlı analiz açılmaz. Bu flag hukuki uygunluk sağlamaz; yalnız işletim kapısıdır.
- Teknik görsel metadata'sı, EXIF ve GPS yeni yüklemelerde silinir. Görseller ve API key loglanmaz. Google tarafındaki saklama/veri kullanımı uygulamanın kontrolünde değildir; güncel şartlar doğrulanmalıdır.
- Fotoğraf katkısında araç doğrulaması ve genel kullanım izni ayrı alınır. Yeni katkılar Gemini’ye gönderilmez; Pending durumunda sahibi ve admin erişebilir. Admin onaylarsa yayımlanır. Kazanılan Hot Point, katkı/variant kimliği ve aynı görsele tekrar puan verilmesini engelleyen hash ledger’da tutulur. İzin geri çekildiğinde görsel silinir, kazanılmış puan ve audit korunur.
- Kullanıcı Profil > Fotoğraflarım üzerinden görselini silebilir ve genel paylaşım iznini geri çekebilir; bytes hemen kaldırılır ve katalog katkısı yeniden açılır. Katalog varyantı ve koleksiyonlar korunur.
- Önerilen saklama: başarısız/reddedilmiş katkı görüntüleri derhal silinir (uygulanır); özel fotoğraflar kullanıcı silene kadar saklanır. Tamamlanmış analiz görselleri30gün, kapanmış doğrulama görselleri90gün, audit kayıtları365gün hedefidir. **Zamanlanmış süre dolumu ve hesap silme işlemi henüz uygulanmamıştır**; production öncesinde job/backup politikasıyla tamamlanmalıdır. Bu süreler şu anda otomatik silme garantisi değildir.
- PostgreSQL yedekleri kişisel veri içerir. Şifreleme, erişim sınırı, yedek saklama/silme ve geri yükleme denemesi production sorumluluğudur.

Referanslar: [Gemini veri işleme şartları](https://ai.google.dev/gemini-api/terms), [görsel işleme](https://ai.google.dev/gemini-api/docs/image-understanding), [structured output](https://ai.google.dev/gemini-api/docs/structured-output). Entegrasyon geliştirilirken14Aralık2026 tarihinde incelendi; yayından önce yeniden doğrulayın.
