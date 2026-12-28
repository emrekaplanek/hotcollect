# Fotoğraf ve veri politikası — geliştirme taslağı

Bu belge production gizlilik bildiriminin hukuki onaylı sürümü değildir. Ürün yayına açılmadan hedef bölgeler, kullanıcı yaşı, sağlayıcı şartları ve veri işleme sözleşmeleri incelenmelidir.

- Koleksiyon, liste ve kişisel fotoğraflar hesap sahibine özeldir. Admin yalnız doğrulama talebine veya katalog katkısına eklenen fotoğrafları, inceleme yetkisi (`ModerationReview`) varsa görebilir; kişisel (Private) fotoğrafları hiçbir yönetici göremez. Görsel analize gönderilen tarama fotoğrafları ayrıdır, aşağıdaki kurala bağlıdır.
- Araç tanımada gönderim öncesi Google Gemini onayı gerekir. Katalogda fotoğraf paylaşma izni ayrı ve başlangıçta işaretsizdir. Onay verilmemesi koleksiyon kullanmayı engellemez.
- Free Tier geliştirme testlerinde kişisel veri içermeyen görseller kullanılmalıdır. Production'da Paid Tier ve `Gemini__ProductionTermsReviewed=true` olmadan canlı analiz açılmaz. Bu flag hukuki uygunluk sağlamaz; yalnız işletim kapısıdır.
- Teknik görsel metadata'sı, EXIF ve GPS yeni yüklemelerde silinir. Görseller ve API key loglanmaz. Google tarafındaki saklama/veri kullanımı uygulamanın kontrolünde değildir; güncel şartlar doğrulanmalıdır.
- Fotoğraf katkısında araç doğrulaması ve genel kullanım izni ayrı alınır. Yeni katkılar Gemini’ye gönderilmez; Pending durumunda sahibi ve admin erişebilir. Admin onaylarsa yayımlanır. Kazanılan Hot Point, katkı/variant kimliği ve aynı görsele tekrar puan verilmesini engelleyen hash ledger’da tutulur. İzin geri çekildiğinde görsel silinir, kazanılmış puan ve audit korunur.
- Kullanıcı Profil > Fotoğraflarım üzerinden görselini silebilir ve genel paylaşım iznini geri çekebilir; bytes hemen kaldırılır ve katalog katkısı yeniden açılır. Katalog varyantı ve koleksiyonlar korunur.
- Önerilen saklama: başarısız/reddedilmiş katkı görüntüleri derhal silinir (uygulanır); özel fotoğraflar kullanıcı silene kadar saklanır. Audit kayıtları için hedef 365 gündür, **otomatik silmesi henüz yoktur**; production öncesinde job/backup politikasıyla tamamlanmalıdır.
- Açık oturumlar için giriş zamanı, son kullanım zamanı ve kısa cihaz adı ("Chrome · macOS") tutulur; IP adresi tutulmaz. 7 gün kullanılmayan veya 30 günü dolan oturum geçersizdir ve kullanıcının sonraki girişinde silinir.
- Apple ile girişte Apple kimliği, kullanıcının seçtiği ad ve şifrelenmiş Apple yenileme anahtarı saklanır. E-posta yalnız şifreli oturumda tutulur ve Google hesabıyla eşleştirilmez.
- "Teknik Sorun Bildir" metni, gönderildiği uygulama türü (web, iOS, Android) ve sürümüyle saklanır. Yalnız Admin rolü ve `ModerationReview` yetkisi olan yöneticiler görür; üçüncü tarafa gönderilmez, loglanmaz ve denetim kaydına yazılmaz. Hesap silinince silinir.
- **Taramalar 30 gün saklanır** (`ScanService.RetentionDays`). Süresi dolan tarama listeden hemen düşer, saatlik görev kaydı ve fotoğrafı siler. Açık doğrulama talebine bağlı tarama talep sonuçlanana kadar kalır; talep kapalıysa fotoğraf silinir, talebin metin sonucu kalır. Katalog katkısı ayrı kopyadır, onaylanırsa süresiz kalır. Üye taramalarını "Taramalarım" ekranında görür, oradan silemez; hesabını silerse taramaları da silinir.
- Kötüye kullanımı denetlemek için kurucu ve `ScansRead` yetkisi verilen Admin rolü, üyelerin taramalarını açabilir. Her açılış fotoğraf gösterilmeden önce işlem geçmişine (`scan.view`) yazılır. Bunu tarama izin metni, Taramalarım ve Yardım sayfası söyler. Bu bilgilendirmeden önce yapılmış taramalar yöneticiye kapalıdır (`admin_visible`, migration 021).
- Kartonetli taramada araç cihazdaki yazı okumayla bulunursa fotoğraf sunucuya gitmez; bu taramalar listelerde görünmez. Kendi sunucumuza yalnız katalogda aranacak kısa adaylar gider: ürün kodu, araç adı ve kartonetten okunan en fazla 24 kısa satır. Bunlar saklanmaz ve loglanmaz, üçüncü tarafa gönderilmez.
- PostgreSQL yedekleri kişisel veri içerir. Şifreleme, erişim sınırı, yedek saklama/silme ve geri yükleme denemesi production sorumluluğudur.

Referanslar: [Gemini veri işleme şartları](https://ai.google.dev/gemini-api/terms), [görsel işleme](https://ai.google.dev/gemini-api/docs/image-understanding), [structured output](https://ai.google.dev/gemini-api/docs/structured-output). Entegrasyon geliştirilirken14Aralık2026 tarihinde incelendi; yayından önce yeniden doğrulayın.

## Topluluk görünürlüğü ve hesap kapatma

Son kullanıcı talebi doğrultusunda yeni ve henüz ayarlanmamış profiller keşfedilebilir başlar. Koleksiyon özel kalır; boş başlayan garajlara yalnız açıkça seçilmiş araçlar eklenir. Mevcut özel garaj tercihleri korunur; listeler otomatik paylaşılmaz. İlk girişte kullanıcı kendi @kullanıcı adını seçer; Google adı/e-postası public profile alınmaz. Kullanıcı isteğiyle Google profil fotoğrafı URL'si (`users.picture_url`, yalnız `lh3.googleusercontent.com`) her girişte güncellenir ve açık profillerde topluluk avatarı olarak gösterilir; profil özel ise paylaşılmaz. Özel profilin topluluk paylaşımlarında görünen ad ve @kullanıcı adı yer alır; `/u/{username}` başkalarına yalnız bu ikisini ve "profil gizli" bilgisini gösterir. Profilde tüm koleksiyon bölümü ayrı opt-in'dir (`show_collection`, varsayılan kapalı) ve yalnız katalog bilgisini gösterir. Public DTO e-posta/provider kimliği, not, tekil fiyat/tarih, kopya ID'si veya kişisel fotoğraf içermez. Fiziksel adet/alış toplamı/harcama sıralaması/yorum ayrı opt-in'dir; public özetler yalnız seçilmiş açık garaj araçlarını kapsar. Public katalog fotoğrafı için mevcut katkı onayı ve güncel paylaşım izni gerekir; kaynak CDN görseli bu izin sayılmaz. Public cevaplarda paylaşımlı cache kullanılmaz.

Engelleme anonim public sayfayı gizlemez. Metin moderasyonunda üçüncü taraf AI kullanılmaz; ücretli API çağrısı yoktur. Metin paylaşımları otomatik kural kontrolünden geçince hemen yayımlanır; kurala takılan içerik engellenir, şikâyet edilenleri moderatör inceler. Fotoğraflı paylaşımlar insan onayından önce yayımlanmaz. Şikâyetçi kimliği public gösterilmez. Admin/Moderator özel koleksiyon maliyetlerini moderasyon DTO'suyla göremez.

Kullanıcı hesabını web'de ve uygulamada Ayarlarım → **Hesabımı Sil** ile siler. İşlem hemen ve tek transaction'da yapılır (`hotcollect.erase_account`, migration 020):

- Silinen: koleksiyon, kopyalar, listeler, garajlar, fotoğraflar (yayımlanmış katalog katkıları dahil), analizler, talepler, teknik sorun bildirimleri, bildirimler, beğeniler, takipler, itirazlar, Hot Point ve kullanım kayıtları, oturumlar, ad, e-posta, profil resmi adresi.
- Kalan: başkalarının yanıtları görünsün diye metni silinmiş paylaşım yeri; kimliği `Silinmiş kullanıcı` ile değiştirilmiş denetim kayıtları. Eski yöneticiler için yalnız kimliğin SHA-256 özeti tutulur, böylece ayardaki yönetici listesi yetkiyi geri vermez.
- Kısıtlı veya askıdaki hesap da silinebilir. Yasağın aşılmaması için yalnız sağlayıcı kimliği `Deleted` kaydı olarak kalır. Diğer kullanıcılar aynı hesapla yeniden girerse boş bir hesap açılır.
- Apple hesabında Apple'daki izin de iptal edilir. Apple'a ulaşılamazsa hesap yine silinir ve hata günlüğe kimliksiz yazılır.
- Kurucu Admin hesabı silinemez. Yedekler bu işlemle temizlenmez; saklama süreleri işletmede belirlenmelidir.

Ayrıntılar: [COMMUNITY_IMPLEMENTATION](COMMUNITY_IMPLEMENTATION.md).


Topluluk paylaşımı fotoğrafı kişisel/katalog fotoğrafından ayrıdır. Yalnız bu paylaşım için açık izinle yüklenir; yeni JPEG kodlaması EXIF/GPS'yi kaldırır. İnsan incelemesi ve fotoğraf uygunluk onayı olmadan public erişilmez. Fotoğraf düzenlemede kaldırılabilir, paylaşım silindiğinde bytes temizlenir. Hesap silmede sosyal fotoğraflar, beğeniler ve garajlar da temizlenir. Bekleyen/reddedilen sosyal fotoğraflar yazar kaldırana veya hesap silinene kadar erişimi sınırlı saklanır; süre dolumu job'ı henüz yoktur. Bu fotoğraflar Google/Gemini'ye gönderilmez, katalog fotoğrafına otomatik dönüşmez ve puan kazandırmaz.


## Güncel admin hesap işlemi
Adminin standart işlemi artık veri koruyan pasife almadır (Inactive). Ad ve doğrulanmış e-posta itiraz incelemesi için yetkili adminlere görünür kalır; koleksiyon/fotoğraf/listeler tutulur. Kabul edilen itiraz kullanıcı erişimini geri açar, reddedilen mevcut durumu korur. Kurucu koruması ve admin yetki atama kuralları sürer. Bu akış otomatik/kalıcı veri silme talebi değildir. Önceden kalıcı silinmiş Deleted kayıtlarının yok edilmiş kişisel bilgileri geri getirilmez; açık kabulden sonra yalnız boş temel modüller oluşturulur. Yedeklerden geri yükleme yapılmaz, e-postası bilinmeyen kimlik rastgele kişiyle eşleştirilmez.

OCR teşhis kayıtları: web/mobil istemci yalnız rastgele deneme kimliği, platform, süre, aday sayıları, arama yöntemi/HTTP durumu/sonuç sayısını gönderir. Fotoğraf, ham OCR/sorgu metni veya kullanıcı kimliği bu kayıtlara eklenmez. Dosyalar public değildir. Günlük boyut sınırı ve yeni yazımda 30 gün temizliği uygulanır; bağımsız zamanlanmış retention yoktur. Ayrıntılar: [OCR_DIAGNOSTICS](OCR_DIAGNOSTICS.md).
