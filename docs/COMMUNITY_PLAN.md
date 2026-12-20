# HotCollect Topluluk ve Dijital Garaj Planı

Durum: Ürün önerisi. Faz 1 ve Faz 2 tek geliştirme kapsamı olarak birleştirilmiştir; özellikler henüz uygulanmış değildir. Geliştirme promptu: [COMMUNITY_PROMPT](COMMUNITY_PROMPT.md). Faz 3 yalnız yapılacaklar listesidir: [COMMUNITY_TODO](COMMUNITY_TODO.md).

## Ürün fikri

HotCollect’te kullanıcı kendi dijital garajını oluşturur, koleksiyonunu seçerek yayımlar, kalıcı bağlantısını paylaşır, diğer koleksiyoncuları keşfeder ve takip eder. Topluluk ekranı; koleksiyon vitrini, kullanıcı arama ve sıralamaları bir araya getirir.

Mevcut koleksiyon/kopya modeli, admin onaylı fotoğraf katkısı ve Hot Point sistemi korunur. Katalog okumaları mevcut effective katalog/projeksiyon yapısıyla uyumlu kalır. Koleksiyon yayımlamak yeni bir katalog veya koleksiyon kopyası oluşturmaz.

## Önerilen özellikler

| Özellik | Kullanıcı deneyimi | Öncelik |
|---|---|---|
| Düzenlenebilir garaj bağlantısı | `/garaj/emrenin-garaji` adresini belirler, paylaşır. Eski adres yeni adrese yönlenir. | Birleşik Faz 1 + 2 |
| Herkese açık koleksiyon profili | Takma ad, kısa açıklama, koleksiyon ve seçilen özetler görünür. | Birleşik Faz 1 + 2 |
| Paylaş düğmesi | Adres önizleme, bağlantıyı kopyalama, destekleniyorsa cihazın paylaş menüsü. | Birleşik Faz 1 + 2 |
| Vitrin araçları | Kullanıcı en sevdiği en fazla altı varyantı profilinin başına sabitler. | Birleşik Faz 1 + 2 |
| Kullanıcı ve garaj araması | Kullanıcı adı, görünen ad, garaj adı ve koleksiyon temasıyla arama. | Birleşik Faz 1 + 2 |
| Garaja +1 | Oturum açmış kullanıcı başka bir garajı bir kez beğenir, isterse geri alır. | Birleşik Faz 1 + 2 |
| Koleksiyoncu keşfet | En beğenilenler, bu hafta/ay, yeni garajlar ve koleksiyon büyüklüğü. | Birleşik Faz 1 + 2 |
| Takip etme | İlgi duyduğu koleksiyoncuları takip eder. | Birleşik Faz 1 + 2 |
| Harcama sıralaması | Açık izin verenler için seçilen para biriminde kayıtlı alış toplamı. | Birleşik Faz 1 + 2, isteğe bağlı |
| Takip akışı | İzin veren hesapların yeni araçları, vitrini ve doğrulanmış seri başarıları. | Birleşik Faz 1 + 2 |
| Koleksiyon karşılaştırma | İki açık koleksiyondaki ortak ve farklı varyantlar, tamamlanabilecek seriler. | Birleşik Faz 1 + 2 |
| Açık tematik listeler | Kullanıcı belirli bir listesini ayrıca paylaşır; diğer listeler özel kalır. | Birleşik Faz 1 + 2 |
| Garaj yorumları ve yanıtlar | Koleksiyon üzerine sohbet; bildirim, şikâyet, engelleme ve moderasyonla birlikte. | Birleşik Faz 1 + 2 |
| Topluluk konuları | Koleksiyon vitrini, araç tanıma yardımı, seri rehberleri ve genel sohbet. | Birleşik Faz 1 + 2 |
| Rozetler | Onaylı katkı, doğrulanmış seri tamamlama ve belirgin koleksiyon temaları. | Birleşik Faz 1 + 2 |
| Haftanın teması | “Japon klasikleri”, “Turuncu araçlar” gibi katılım etkinlikleri; oylar ödül puanı üretmez. | Faz 3 |
| Birlikte seri tamamlama hedefleri | Topluluk üyelerinin doğrulanmış katalog serileri etrafında ilerleme paylaşması. | Faz 3 |

## Önemli ürün kararları

### Bağlantı ve kimlik

- Profil kullanıcı adı ve garaj bağlantısı ayrı düzenlenebilir alanlardır: `/u/emre94`, `/garaj/porsche-garajim`.
- Bağlantı arkada rastgele, kalıcı bir public kimliğe bağlıdır. Mevcut Google subject/kullanıcı ID’si public adres veya DTO’da kullanılmaz.
- Slug benzersiz, büyük/küçük harfe duyarsız, uzunluğu sınırlı ve doğrulanmış olur. Türkçe karakterler için tutarlı normalizasyon uygulanır.
- `admin`, `api`, `login` gibi sistem adları ayrılır. İsim değişikliklerinde eski slug başkasına verilmez; görünürlük izin verdiğinde güncel adrese yönlenir.
- Profil/garaj adını değiştirmek beğenileri, takipleri ve koleksiyonu sıfırlamaz.
- Görünürlük birleşik kapsamda **Özel / Herkese Açık** olur. Varsayılan Özel’dir. Yalnız bağlantı sahiplerine açık paylaşım daha sonra ayrı, iptal edilebilir bir bağlantıyla eklenebilir; bu mod kimlik doğrulama yerine geçmez.

### Paylaşım ve kişisel bilgiler

- Koleksiyonum’daki Paylaş düğmesi önce görünürlük ve adres önizlemesini açar. Kullanıcının açık yayımlama eylemi olmadan garaj açılmaz. Özel garaj için ziyaretçilerde çalışmayacak bir adres başarıyla paylaşılmış gibi sunulmaz.
- Herkese açık sayfa giriş yapmadan görüntülenebilir; +1 ve takip için giriş gerekir. Girişten sonra hedef garaja dönülür.
- Yayımlama önizlemesi ziyaretçinin göreceği alanları açıklar. Görünen ad takma ad olabilir; Google adı/e-postası otomatik yayımlanmaz.
- E-posta, provider ID’si, notlar, alış fiyatlarının ayrıntıları, satın alma tarihleri, özel listeler ve kişisel fotoğraflar varsayılan public yanıtlarda bulunmaz.
- Fiziksel adetler, parasal özetler ve hareket yayını ayrı tercihlerle yönetilir. Paylaşılmayan alanların toplamları sıralama/arama/akış üzerinden de sızdırılmaz.
- Katalogda onaylı ve paylaşım izni geçerli görsel kullanılabilir. Yerel CDN’de bulunması bir görselin internette yayımlanma hakkını kanıtlamaz. Hakları doğrulanmayan kaynak görseller public vitrine otomatik açılmaz; placeholder kullanılır.
- Kişisel bir fotoğrafın vitrine açılması için ayrıca açık izin ve mevcut uygun onay/moderasyon akışı gerekir. Koleksiyonunu açmak, fotoğraflarını açmak anlamına gelmez.
- Garaj Özel’e alındığında public görüntüleme, arama, sıralama ve akış görünürlüğü kapanır; public cache geçersizleştirilir.

### +1 ve Hot Point

- **Garaj Beğenisi:** Koleksiyona verilen +1’lerin toplamı. Kullanıcı kendi garajına oy veremez. Kullanıcı/garaj çifti başına tek aktif oy bulunur. Oy geri alınabilir.
- **Hot Point:** Mevcut admin onaylı fotoğraf katkısı ödülüdür. Beğeni, takip, yorum veya profil paylaşma Hot Point kazandırmaz. Mevcut 1 puan kuralı korunur.
- Haftalık/aylık listeler ilk oy verme zamanı ve aktif oy üzerinden tanımlanır. Oy silip yeniden eklemek yeni dönem oyu veya tekrar bildirim üretmez.
- Oylar transaction, unique constraint ve backend validation ile korunur. Rate limit ve şikâyet/inceleme mekanizması bulunur.
- Sayfa görüntüleme sayısı bu sürümde koleksiyon puanı değildir; tekrar yükleyerek sıralama yükseltilemez.

### Koleksiyon değeri ve sıralamalar

Mevcut sistemde alış fiyatları bulunur; doğrulanmış güncel piyasa değeri bulunmaz. İlk sürümde “Koleksiyon değeri” yerine **Kayıtlı alış toplamı** etiketi kullanılır.

- Yalnız kullanıcının açıkça izin verdiği özet yayımlanır. Parasal paylaşım ve parasal sıralamaya katılım varsayılan kapalıdır.
- TRY, USD, EUR gibi para birimleri ayrı tutulur. Sıralamada tek para birimi seçilir; dönüşüm yapılmaz.
- Fiyat girilmiş kopya sayısı ve eksik fiyat bilgisi belirtilir. Bilinmeyen fiyat sıfır sayılmaz; kayıtlı harcama piyasa değeri gibi sunulmaz.
- Bu tutarlar kullanıcı beyanına dayanır; doğrulanmış finansal değer veya ödül kriteri olarak gösterilmez.
- İlk ekranın varsayılanı beğeni/keşif olabilir; parasal sıralama ayrı seçenektir.

Keşfet sıralamaları: toplam beğeni; haftanın/ayın beğenilenleri; yeni garajlar; paylaşılmış benzersiz varyant sayısı; izin verilen nadirlik özetleri; seçilen para biriminde paylaşılan kayıtlı alış toplamı.

### Canlılık ve topluluk

- İlk ziyaretçinin göreceği içerik: yeni açılmış garajlar ve temalara göre keşif. Yalnız yüksek puanlı eski hesapların görünmesi engellenir.
- Takip akışı sadece izinli olaylardan oluşur. Alış fiyatı, kesin satın alma tarihi, özel fotoğraf veya özel listeden içerik taşımaz.
- Yorum ve forum açılmadan şikâyet, kullanıcı engelleme, moderasyon, gerekçeli admin işlemleri ve spam sınırları tamamlanır.
- Genel bir profili engellemek, anonim internet ziyaretçilerinin public içeriği görmesini engelleyen bir gizlilik özelliği olarak sunulmaz.
- Bildirimler tekrar/spam üretmez; beğeni ve takip bildirimleri gruplanabilir.
- Katkı ve seri rozetleri backend’de doğrulanır. Eksiksizliği doğrulanmamış seriye “Tamamlandı” rozeti verilmez.

## Birleşik kapsamda yorum ve konu yönetimi

- Garaj sahibi yorumları açıp kapatabilir, kendi garajındaki yorumu gizleyebilir, kişiyi engelleyebilir ve şikâyet edebilir. Varsayılan yorumlar kapalıdır. Gizlemek global ban veya kanıt silme işlemi değildir.
- Kategorileri ve Duyurular/Topluluk Kuralları başlıklarını Admin yönetir. Kullanıcılar izin verilen kategorilerde konu açar ve yanıt verir. Moderator’un topluluk yetkileri katalog/admin yetkilerinden ayrıdır.
- Küfür, kişisel saldırı, tehdit, taciz, nefret söylemi, kişisel veri ifşası ve spam engellenir. Meşru eleştiri tek başına ihlal değildir. Basit kelime listesi tek karar mekanizması olmaz; belirsizlik insan incelemesine gider.
- Yeni hesabın en az ilk konusu ve ilk yorumu manuel onaydan geçer. İlk N inceleme sınırı içerik türlerine göre yapılandırılır. Hot Point/beğeni denetimi atlama hakkı vermez.
- Metin değişiklikleri sürümlenir ve yeniden incelenir; eski onay yeni saldırgan metni otomatik yayımlamaz. Bildirim, alıntı, arama ve cache denetimi atlama yolu oluşturmaz.
- Tekrarlı gönderim/flood, mükerrer ve organize şikâyetler, hedef alma ve engellenen hesaptan doğrudan etkileşim backend’de sınırlandırılır. Şikâyet sayısı tek başına otomatik hesap kapatmaz.
- Gerekçeli uyarı, süreli kısıtlama, yetkiye bağlı hesap yaptırımı, kullanıcı itirazı ve audit bulunur. Ağır ihlaller doğrudan incelemeye alınabilir.
- Metin denetimi ve insan incelemesi varsayılandır; bu geliştirme için Gemini/ücretli AI çağrısı yapılmaz. Otomatik denetimin hatasız olduğu varsayılmaz.
- İlk birleşik teslimde yorum/konu metin tabanlıdır; medya ekleri, dış bağlantılar ve önizlemeler Faz 3 To Do’dur. Profil/garaj/liste başlığı ve açıklaması da uygun metin denetimine tabidir.
- Yorum ve konu yayını; şikâyet, engelleme, rate limit, sürüm kontrollü moderasyon, yaptırım/itiraz ve yetki kontrolleri tamamlanmadan açılmaz.

## Kurucu admin, admin ve kullanıcı yönetimi

Bu alan da Birleşik Faz 1 + Faz 2’nin zorunlu kapsamıdır; Faz 3’e ertelenmez. Ayrıntılı gereksinimler promptun sonundaki 18. bölümdedir.

- Kullanıcının belirttiği Google hesabı özel yapılandırmayla korunan Kurucu Admin’dir; kişisel adres koda/Git’e gömülmez. Başka adminler bu hesabı silemez, durduramaz, kimliğini veya yetkilerini değiştiremez; tüm eski/yeni endpoint’ler ve toplu işlemler bu korumaya tabidir.
- Kurucu, doğrulanmış mevcut kullanıcıyı admin ekler, sınırlı izin verir, adminliğini durdurur/geri açar veya kaldırır. Adminler ekranında ilk ekleyen, eklenme zamanı, güncel durum ve değişiklik geçmişi görünür.
- Adminliği durdurma, kullanıcı hesabını durdurmadan yönetim yetkisini kaldırır. Mevcut oturumlar ve yeniden giriş, durdurulan yetkiyi geri getiremez; yetkiler cookie’ye tek başına güvenilerek uygulanmaz.
- Yetkili adminler kullanıcıları arar/filtreler/sayfalar; yetkisine göre topluluk faaliyeti kısıtlar, hesabı askıya alır/yasaklar veya gerekçeli, kontrollü hesap silme başlatır. Başka admin hesaplarını etkilemek Owner izni gerektirir; kurucu her durumda korunur.
- Topluluk kısıtlaması, tüm hesap askısı ve hesap silme farklı işlemlerdir. İşlem geçmişi, gerekçe, süre, bildirim/itiraz ve audit bulunur. Kullanıcı yönetimi, özel fotoğraf/not/alış ayrıntılarına toplu erişim vermez.
- Hesap silme politikası kişisel veriler, paylaşılan içerik, ödül/audit foreign key’leri, cache ve yedekler için açıkça tanımlanır. Ortak katalog ve başka kullanıcıların verileri silinmez; yalnız soft-delete ile tam silme yapılmış gibi raporlanmaz.

## Birleşik geliştirme sırası

1. Public veri sözleşmesi, görünürlük, adres, korunan kurucu/admin yetkileri ve moderasyon politikaları.
2. Profil/slug, public profil/garaj, Paylaş ve vitrin.
3. Arama/keşif, +1, takip, izinli sıralamalar ve açık tematik listeler.
4. Admin/kullanıcı yönetimi, anlık yetki durdurma, güvenli hesap silme; metin denetimi, şikâyet/engelleme, moderasyon paneli, yaptırımlar ve itirazlar.
5. Bu altyapıyla birlikte garaj yorumları, admin kategorileri, kullanıcı konuları ve yanıtlar.
6. İzinli takip akışı, bildirimler, koleksiyon karşılaştırma ve rozetler.
7. Public/private erişim, concurrency, cache, moderasyon, mobil ve anonim ziyaretçi testleri.
8. Backend/frontend build, mevcut Docker doğrulaması ve gerçek teslimat belgeleri.

Bu sıra tek teslimin uygulama adımlarıdır. Önceki Faz 2 özellikleri birleşik kapsamdan ertelenmez. Faz 3 maddeleri ise otomatik uygulanmaz.

## Faz 3 ve kapsam dışında kalanlar

Faz 3’ün ayrı yapılacaklar listesi [COMMUNITY_TODO](COMMUNITY_TODO.md) içindedir. Temalı etkinlikler ve birlikte seri hedefleri dahil bu maddeler birleşik teslimin tamamlanma kriteri değildir.

Otomatik piyasa değeri, dış pazar yeri fiyatları, kur dönüşümü, alışveriş/ödeme, satış ilanı, native uygulama, özel mesajlaşma/canlı sohbet ve izinsiz görsel yayımlama bu kapsamda geliştirilmez. Bunlar için Faz 3 listesinden dolaylı izin çıkarılmaz.

## Başarı göstergeleri

Açık garaj oluşturan kullanıcı oranı; paylaşım sonrası garaj ziyareti; ziyaretçiden takip/beğeniye dönüşüm; haftalık geri dönen koleksiyoncu; etkileşim alan farklı garaj sayısı; şikâyet/spam oranı. Kişisel veri içeren analitik olaylar veya izinsiz takip eklenmez. Sayısal hedefler gerçek başlangıç verisinden sonra belirlenir.
