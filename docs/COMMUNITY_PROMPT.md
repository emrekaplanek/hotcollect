# HotCollect Topluluk — Birleşik Faz 1 + Faz 2 Geliştirme Promptu

Bu dosya bir sonraki geliştirme çalışması için hazırlanmıştır. Özelliklerin uygulanmış olduğunu varsayma.

HotCollect’in mevcut çalışan yapısını koruyarak topluluk ve paylaşılabilir dijital garaj özelliklerini geliştir. Önce AGENTS.md, README.md, docs/COMMUNITY_PLAN.md, docs/UI_UX.md, docs/API.md ve docs/PRIVACY.md dosyalarını, ardından ilgili kaynakları incele. Gereksinimleri Implemented / Partially Implemented / Not Implemented / Requires Refactoring olarak değerlendir; analizle yetinmeyip aşağıdaki birleşik Faz 1 + Faz 2 kapsamını uygula ve test et. Faz 3 yalnız docs/COMMUNITY_TODO.md içinde yapılacaklar olarak kalır; bu çalışmada uygulanmaz.

## 1. Mevcut uygulama ile uyum

- Backend .NET minimal API; frontend React/Vite; PostgreSQL ve mevcut katmanlar korunur.
- Mevcut koleksiyon, fiziksel kopya, liste, katalog düzeltme/projeksiyon, tarama, admin onayı ve Hot Point kurallarını koru.
- Katalogdaki permanent variant_id referanslarını kullan. SKU/model/renge göre kayıt birleştirme; katalog verisini profile kopyalama.
- Katalog okumalarını mevcut effective katalog/projeksiyon ve servislerle uyumlu tut. HotMigrator’ın kaynak tablolarına yıkıcı değişiklik yapma.
- Yeni tablolar hotcollect şemasında additive migration ile oluşturulur. Kullanıcı verileri silinmez veya otomatik yayımlanmaz.

## 2. Profil ve kalıcı garaj adresi

- Kullanıcı görünen ad, benzersiz kullanıcı adı, kısa açıklama, garaj adı ve garaj slug’ı düzenleyebilsin. Görünen ad takma ad olabilir.
- Örnek rotalar: /u/emre94 ve /garaj/porsche-garajim. Gerçek domain yapılandırmadan gelir; örnek bir domain koda gömülmez.
- Kimliklendirme için rastgele, kalıcı bir public profil/garaj kimliği kullan. Mevcut provider subject/user_id değerini public URL veya response içinde yayımlama.
- Slug doğrulaması, uzunluk sınırı, Türkçe karakter normalizasyonu, case-insensitive benzersizlik, ayrılmış sistem adları ve eşzamanlı kayıt çakışmaları backend’de yönetilsin.
- Slug değişince eski slug aynı garajın yeni adresine yönlensin; eski slug başkasına verilmesin. Beğeni/takip kaybolmasın.
- Bu sürümde Özel / Herkese Açık görünürlükleri olsun; mevcut ve yeni kullanıcılar varsayılan Özel olsun.
- Koleksiyonum’da Paylaş düğmesi olsun. Özel koleksiyonda önce görünürlük ve adres önizlemesi açılsın; açık yayımlama tercihi olmadan public sayfa oluşmasın.
- Link kopyalama, başarı/hata geri bildirimi ve desteklenen cihazlarda Web Share API kullanılsın. Fallback kopyalama bulunsun.
- Ziyaretçi public profili/garajı giriş yapmadan açabilsin. Mevcut hash router ve misafir landing koşulu bu rotaları engellemesin. Doğrudan URL, sayfa yenileme, SPA fallback ve paylaşım önizlemesi çalışsın. Gerekirse public sayfa metadata’sını güvenli sunucu çıktısıyla sağla.

## 3. Public veri ve gizlilik

- Public sayfa/API için ayrı, minimum veri içeren DTO ve görünürlük kontrollü Application Service kullan. Mevcut özel API’lerden authentication kaldırma.
- Görünen ad, garaj adı/açıklaması, paylaşılan katalog varyantları, seçilen vitrin araçları ve izin verilen özetler gösterilsin.
- E-posta, provider ID, özel notlar, fiziksel kopya ID’leri, satın alma tarihleri, tekil alış fiyatları, özel listeler ve kişisel fotoğraflar varsayılan public DTO’da bulunmasın.
- Google profil adı veya e-postası açık onay olmadan public görünen ada dönüştürülmesin.
- Fiziksel adet, parasal özet, parasal sıralamaya katılım ve hareket paylaşımı ayrı tercihler olsun; başlangıçta kapalı kalsın.
- Yayımlama ekranında ziyaretçinin göreceği bilgiler önizlenebilsin.
- Mevcut onaylı katalog fotoğrafını yalnız aktif izin ve yayın hakkı uygunsa public göster. Yerel CDN kaydı public yayın hakkı sayılmasın. Uygun fotoğraf yoksa placeholder göster.
- Kişisel fotoğraf için ayrı paylaşım izni ve uygun onay/moderasyon gerekir. Koleksiyon görünürlüğü kişisel dosya erişimi sağlamasın. Fotoğraf endpoint’lerini global olarak anonim açma.
- Public koleksiyon listesi server pagination, arama ve mevcut katalog alanlarıyla filtreleme desteklesin; tüm koleksiyon tarayıcıya indirilmesin.
- Garaj Özel’e alınırsa public erişim, arama, sıralama ve akış görünürlüğü kapansın; ilgili public cache geçersizleşsin. Özel olmayan bir response’dan kişisel veri cache’e karışmasın.

## 4. Garaj beğenisi ve takip

- Giriş yapmış kullanıcı başka bir herkese açık garaja +1 verebilsin; oyunu geri alabilsin. Kendi garajına oy veremesin.
- Kullanıcı/garaj çifti başına bir aktif oy; kullanıcı/hedef kullanıcı başına bir takip olsun. Unique constraint ve transaction/concurrency ile garanti et.
- Beğeni/takip için açık hedef durumla idempotent ekle/kaldır işlemleri kullan; aynı isteğin tekrarı mevcut durumu tersine çevirmesin. Eşzamanlı istekler sayaçları şişirmesin. Sayaçlar frontend’den kabul edilmesin.
- Koleksiyon beğenisi mevcut Hot Point’ten ayrı tutulsun. Beğeni, takip ve paylaşım Hot Point üretmesin. Admin onaylı katkıya verilen mevcut 1 Hot Point kuralını değiştirme.
- İlk oy zamanı korunarak aktif oylar üzerinden toplam/hafta/ay sıralaması tanımla. Oy kaldırıp yeniden eklemek yeni dönem puanı veya tekrar bildirim kazandırmasın.
- Beğeni ve takip bildirimleri oluştur; tekrarları önle veya grupla. Bildirimler private veriyi açmasın.

## 5. Topluluk / Keşfet ekranı

- Kullanıcı adı, görünen ad, garaj adı ve koleksiyon teması/etiketi üzerinden debounce ile kullanıcı araması sun. E-posta veya gizli hesaplar aramaya girmez.
- Garaj kartında görünen ad, garaj adı, izinli özetler, beğeni, takip ve vitrin önizlemesi yer alsın. Avatar yoksa baş harfleri kullan; yeni avatar yükleme/moderasyon akışı birleşik kapsamı bloke etmesin; medya ekleri Faz 3 To Do’dur.
- Sıralamalar: toplam beğeni; haftanın/ayın beğenilenleri; yeni garajlar; paylaşılmış benzersiz varyant sayısı; açıkça izin verilmiş nadirlik özetleri; seçilen para biriminde paylaşılan kayıtlı alış toplamı.
- Sıfır etkileşimli yeni garajlar için ayrı keşif alanı bulunsun.
- Kullanıcı en fazla altı vitrindeki varyantını seçebilsin. Seçimler kendi koleksiyonuna ait olmalı; koleksiyondan çıkarılan araç vitrinde eski/yanıltıcı kayıt olarak kalmasın.
- Arama/filtreleme/sıralama/pagination backend’de olsun. Sıralama eşitliklerinde tutarlı sıra kullan. N+1 ve gereksiz görsel transferinden kaçın.

## 6. Harcama ve değer tanımı

- Otomatik piyasa değeri veya satış fiyatı hesaplama/entegrasyonu geliştirme.
- Mevcut manuel alış fiyatları üzerinden “Kayıtlı alış toplamı” kullan. Bunu piyasa değeri olarak etiketleme.
- Parasal görünürlük ve sıralamaya katılım için ayrı açık izin al; varsayılan kapalıdır. Kullanıcı beyanı olduğu belirtilsin; ödül kriteri yapılmasın.
- Farklı para birimlerini birleştirme veya kur dönüşümü yapma. Sıralama için tek para birimi seçilsin.
- Fiyatı girilmiş kopya sayısını ve eksik fiyat kapsamını göster. Bilinmeyen fiyatı sıfır sayma. Private toplam veya saklı araç bilgisi public sıralamadan türetilemesin.

## 7. Takip akışı ve bildirimler

- Topluluk ekranında Keşfet, Takip Ettiklerim ve Konular alanları bulunsun. Mevcut ana gezinme ve mobile-first tasarım korunsun.
- Takip akışı yalnız herkese açık garajın ayrıca hareket paylaşımına izin verdiği olayları göstersin: yeni varyant, vitrin değişikliği, yayımlanan açık liste ve doğrulanmış seri başarısı.
- Hareket paylaşımı varsayılan kapalı olsun. Önceden özel gerçekleşmiş olayları sonradan izin verilince kendiliğinden yayımlama.
- Özel kopya notu, satın alma tarihi/fiyatı, fotoğraf, liste veya admin doğrulama talebi akışa taşınmasın. Ham özel API/notification verisini feed DTO’su olarak kullanma.
- Her okumada olayın güncel görünürlüğünü denetle. Özel’e alınan garaj/liste, silinen içerik veya artık paylaşılmayan kaynak; akış, önizleme, sayaç ve cache’den kaldırılmalı. Olay kaydının geçmişte public olması erişim hakkı sayılmasın.
- Beğeni/takip, onaylanan yorum veya yanıt, konu yanıtı, moderasyon kararı ve itiraz sonucu için uygulama içi bildirim sağla. Kullanıcı bildirim türlerini kapatabilsin; tekrarları önle ve yoğun beğenileri grupla.
- Onay bekleyen/reddedilmiş metni bildirim, e-posta özeti, arama özeti veya paylaşım metadata’sında yayımlama. Bildirim hedefinde de güncel erişim kontrolü yap.

## 8. Açık tematik listeler

- Kullanıcı mevcut özel listelerinden birini ayrıca Herkese Açık yapabilsin, paylaşım önizlemesini görsün ve bağlantısını kopyalayabilsin. Varsayılan ve mevcut tüm listeler Özel kalsın.
- Favorilerim, Almak İstediklerim ve Satmayı Planladıklarım listelerini otomatik açma. Bir listeye izin verilmesi diğerlerini veya kişisel fotoğrafları açmasın.
- İlk sürümde bir açık listenin görüntülenmesi için hem profil/garajın hem listenin görünürlüğü uygun olmalı. Garaj Özel’e alındığında bu listelerin public erişimi de kapansın.
- Liste katalog varyantlarına referans vermeye devam etsin. Liste paylaşımı koleksiyonu değiştirmesin; listedeki sahip olunmayan araçlar koleksiyon büyüklüğü, rozet veya harcama hesabına girmesin.
- Public liste DTO’su sahiplik gerektiren kişisel alanları içermesin. Kullanıcı adı/slug değişimlerinde listelerin kalıcı public kimliği korunsun; görünürlük değişikliklerinde cache yenilensin.
- Liste adı/açıklaması topluluk metin kurallarına tabi olsun. Bu özellik satış ilanı, takas işlemi veya ödeme akışına dönüştürülmesin.

## 9. Koleksiyon karşılaştırma

- Ziyaretçi iki public garajı karşılaştırabilsin. Giriş yapmış kullanıcı kendi özel koleksiyonunu başka bir public garajla yalnız kendisinin göreceği şekilde karşılaştırabilsin; bu işlem kendi özel verisini karşı tarafa açmasın.
- Ortak varyantlar, yalnız A’da olanlar ve yalnız B’de olanlar ayrı gösterilsin. Kriter permanent VehicleVariantId olsun; SKU/model/renk üzerinden birleştirme yapılmasın.
- Sahiplik farkı, fiziksel adet farkı veya piyasa değeri gibi sunulmasın. Adet paylaşılmamışsa karşılaştırma cevabı, sayacı ve filtresi bu adedi açığa çıkarmasın.
- Seri karşılaştırması kapsam/yıl/segment ayrımını korusun. Kesin tamamlanma yüzdesi yalnız eksiksizliği doğrulanmış seride gösterilsin.
- Katalogdaki ilgili araca geçiş ve kullanıcının kendi istek listesine eklemesi desteklensin. Diğer kişinin koleksiyonuna otomatik kayıt ekleme/değiştirme yapılmasın.
- Karşılaştırma server-side, sayfalı ve görünürlük kontrollü olsun; bütün özel koleksiyon tarayıcıya veya paylaşılan cache’e yüklenmesin.

## 10. Garaj yorumları, yanıtlar ve topluluk konuları

### Yetkiler ve konu yapısı

- Kategorileri yalnız Admin oluştursun, adlandırsın, sıralasın veya arşivlesin. Önerilen başlangıç kategorileri: Koleksiyon Vitrini, Araç Tanıma Yardımı, Seri Rehberleri, Genel Sohbet.
- Duyurular ve Topluluk Kuralları alanında yalnız Admin konu açabilsin. Kategoriler boş ve yönetilebilir olarak hazırlanabilir; gerçek kullanıcı içeriği veya sahte etkileşim üretme.
- Özel profille konu/yorum göndermek garajı otomatik public yapmasın. İlk public gönderimden önce görünen takma ad önizlenip onaylansın; Google adı/e-postası otomatik yazar adı yapılmasın. Yazar DTO’su yalnız gerekli public kimlik/takma adı içersin.
- Giriş yapmış, kısıtlanmamış kullanıcılar izin verilen kategorilerde konu açabilsin ve yayımlanmış konulara yanıt verebilsin. Yeni hesap içerikleri aşağıdaki moderasyon akışına girsin.
- Konu sahibi kendi başlık/metnini düzenleyebilsin ve silme isteği verebilsin. Konuyu taşıma, sabitleme, kilitleme, yeniden açma veya kategori arşivleme Admin/Moderator yetkisi gerektirsin.
- Moderator yalnız açıkça verilen topluluk moderasyonu yetkilerini taşısın; bu rol katalog düzenleme, kullanıcı koleksiyonuna müdahale veya finansal özel alanlara erişim sağlamasın. Rol atama/yaptırım sınırları backend’de tanımlansın.
- Kilitli konuya yeni yanıt backend’de engellensin. Arşivlenen kategori yeni konu kabul etmesin. Konu/yorum sahibi olmak moderasyonu atlama yetkisi vermesin.

### Garaj sahibinin kontrolü

- Garaj yorumları varsayılan kapalı olsun; sahibi açabilsin, yeniden kapatabilsin, yorumu kendi garajında gizleyebilsin, kişiyi engelleyebilsin ve şikâyet oluşturabilsin.
- Yorumu gizlemek, kullanıcıyı platformdan yasaklamak veya ihlal kanıtını silmek anlamına gelmesin. Garaj sahibine global admin yetkisi verme.
- Açık garajda yalnız yayımlanmış ve sahibi tarafından gizlenmemiş yorumlar görünsün. Yorumların kapatılması yeni gönderimleri durdursun; eski yorumları yeniden açınca gösterme politikası açık ve tutarlı tanımlansın.
- Kendi yorumunu düzenleme/silme, başka yorumlara yanıt verme ve sayfalama desteklensin. Tek seviyeli yanıt yapısı yeterlidir; sınırsız iç içe ağaç oluşturma.
- Yayımlanmamış, kaldırılmış veya yetkisiz bir yoruma yanıt vererek içerik/görünürlük kontrolü atlanamasın. Silinen üst yorumun altında kalan yanıtların gösterimi güvenli ve tutarlı olsun.

### İlk metin kapsamı

- Garaj yorumları, konu başlıkları ve yanıtlar bu sürümde düz metin olsun. HTML/JS, görsel/video eki, tıklanabilir dış bağlantı ve link önizlemesi destekleme. Medya/dış bağlantı desteği Faz 3 To Do’dur.
- Profil açıklaması, garaj/listenin adı-açıklaması, kullanıcı etiketi ve konu başlığı dahil kullanıcıya açık tüm metin yüzeyleri uygun validation/moderasyon kapsamına girsin; yalnız yorum gövdesini denetlemekle yetinme.
- Arayüz kısa ve anlaşılır olsun: metin sayacı, gönderiliyor durumu, “İnceleme bekliyor” bilgisi ve gerekçeli hata mesajı. Başarı bildirimi pending metni yayımlanmış gibi göstermesin.

## 11. Metin moderasyonu ve kötüye kullanım önleme

### İçerik ve inceleme

- Küfür, kişiye yönelik hakaret/saldırı, tehdit, taciz, nefret söylemi, hedef gösterme, kişisel bilgi ifşası ve spam için açık topluluk kuralları tanımla. Meşru eleştiri veya farklı görüş tek başına ihlal sayılmasın.
- Kullanıcı metnini normalize ederek Türkçe büyük/küçük harf, Unicode ve bağlamı dikkate alan yerel kontroller uygula. Basit yasaklı kelime alt dize eşleşmesi tek karar mekanizması olmasın; yanlış pozitif ve belirsizlik için insan incelemesi bulunsun.
- Metin kararları için en az PendingReview, Published, Rejected, Hidden/Removed durumlarını ve yasal geçişlerini backend’de yönet. Bekleyen içerik yalnız yazarı ve yetkili moderatörce görülsün; garaj sahibine otomatik özel inceleme yetkisi verilmesin.
- Açık ihlaller yayına alınmasın; belirsiz içerik incelemeye düşsün. Güvenilir denetim tamamlanamıyorsa otomatik yayımlama yapma. Moderasyon kapalı/bozukken sessizce public yayına geçme.
- Yeni kullanıcının ilk konusu ve ilk yorumu en az manuel onay gerektirsin. İnceleme gerektiren ilk N içerik sayısı configuration ile yönetilsin; ilk konu ve ilk yorum kontrolleri içerik türüne göre ayrı korunsun. Sonraki yayımlama davranışı onaylı içerik ve ihlal geçmişine göre backend’de belirlensin; bütün hesaplar temel içerik/spam kontrolünden geçsin.
- Hot Point, takipçi veya beğeni sayısı moderasyon muafiyeti sağlamasın. Çok şikâyet edilmek tek başına otomatik ihlal hükmü veya hesap kapatma nedeni olmasın.
- Yayımlanan metin düzenlenirse yeni sürüm yeniden denetlensin. Onaylanmamış düzenleme eski onaylı kaydı değiştirerek doğrudan görünmesin. Önceki onaylı sürümü tutma veya geçici gizleme yaklaşımını açıkça belgele; eski bir admin kararı yeni sürüme uygulanamasın.
- Moderasyon kararı ve değişiklik geçmişi sürüm/concurrency kontrolüyle tutulmalı. Aynı içeriğe iki adminin eşzamanlı zıt kararları kontrolsüzce uygulanamasın.
- Varsayılan çözüm yerel metin kuralları ve insan incelemesidir. Gemini veya başka ücretli AI moderasyon servisini bu çalışma kapsamında bağlama/çağırma; doğruluğu kanıtlanmamış denetimi kusursuz diye sunma.

### Spam, saldırı ve kullanıcı engelleme

- Metin uzunluğu ve düzenleme sıklığı sınırları backend’de uygulansın.
- Hesap/kaynak bazlı gönderim hızı, konu açma, yanıt, beğeni ve şikâyet sınırları configuration’dan yönetilsin. Aynı metni tekrar gönderme, flood, çoklu hedefe spam ve aynı kişiyi tekrarlı hedef alma sınırlandırılsın.
- Kullanıcı bir kişiyi engelleyebilsin. Engellenen hesap, engelleyenin garajına yorum yapamasın ve onunla doğrudan etkileşime giremesin; bildirim/mention ve akış davranışı sunucuda uygulansın. Kullanıcı adlarını @ ile yazmak bu fazda zorunlu mention/otomatik bildirim özelliği üretmesin.
- Engellemenin mevcut beğeni/takip, konudaki yanıtlar ve keşif görünürlüğüne etkisini tanımla ve test et. Engelleme, herkese açık sayfaları anonim ziyaretçiden sakladığını iddia etmesin.
- Mükerrer şikâyet ve organize şikâyet spam’i kontrol edilsin. Gizlilik ayarı ve kullanıcı kısıtlaması yarış durumlarında backend belirleyici olsun.

### Moderasyon paneli, yaptırımlar ve itiraz

- Admin/Moderator panelinde bekleyen yeni kullanıcı içerikleri, otomatik işaretlenen metinler, şikâyetler, düzenleme sürümleri ve itirazlar ayrı filtrelerle görülebilsin.
- Yetkili kişi yayımlayabilsin, gerekçeyle reddedebilsin, gizleyebilsin/kaldırabilsin; konu taşıma/kilitleme/sabitleme işlemleri yetkiye göre sunulsun.
- İhlalin ağırlığına göre uyarı, süreli yorum/konu kısıtlaması ve uygun yetkiyle hesap kısıtlaması uygulansın. Ağır tehdit/kişisel bilgi ifşası doğrudan incelemeye alınabilsin; bütün yaptırımların önce sırayla uyarıdan geçmesi zorunlu tutulmasın.
- Kısıtlamanın kapsamı ve bitiş zamanı kaydedilsin; topluluk kısıtlaması kullanıcının özel koleksiyonunu silmesin. Moderator kendine yeni yetki veremesin veya Admin hesabına sınırsız yaptırım uygulayamasın.
- Kullanıcı kendisine ait kararı, anlaşılır gerekçeyi ve itiraz seçeneğini görebilsin. Karara bağlı tek açık itiraz ve kontrollü başvuru hızı olsun; sonucu yetkili inceleyici kaydetsin.
- Admin/moderatör, tarih, işlem türü, içerik/sürüm, gerekçe ve gerektiğinde önceki/sonraki durum audit’e yazılsın. Kanıt, normal uygulama loglarına veya public response’a dökülmesin; yetkili erişim ve saklama/silme politikası belgelenmiş ayrı kayıtta tutulsun.
- Şikâyetçi kimliği public gösterilmesin. Gizlenen metni alıntı/yanıt, profil kartı, sayaç, arama, bildirim veya cache üzerinden yeniden sızdırma.
- Raporlama, engelleme, rate limit, moderasyon kuyruğu ve yetki kontrolleri hazır olmadan yorum/konu yayımlama kullanıcıya açılmasın. Bu tamamlanmamış bir modülü başarılı teslim saymak için kullanılan kalıcı feature flag olmasın; birleşik kapsam test edilerek teslim edilsin.

## 12. Rozetler

- Onaylı katalog fotoğrafı katkısı ve eksiksizliği doğrulanmış seri tamamlama gibi denetlenebilir koşullara dayalı rozetler sun. Koşullar ve geri alma davranışı belgelenebilir/backend’de hesaplanabilir olsun.
- Kullanıcının seçtiği “Porsche/JDM/Premium” gibi ilgi etiketlerini doğrulanmış başarı rozeti veya fiziksel sahiplik kanıtı gibi sunma.
- Eksik katalog kapsamından kesin seri tamamlandı rozeti üretme. Rozet veya beğeni için ek Hot Point verme; mevcut ödül ledger’ını koru.
- Görünürlük/gizlilik değişince rozetin koşulları public yanıtta saklı araç, katkı veya adet bilgisi sızdırmasın. Adminin haklı kaldırma/geri alma işlemleri audit’e yazılsın.

## 13. Güvenlik ve yönetim

- Profil güncelleme, görünürlük, slug ve vitrin işlemlerinde ownership; yönetim işlemlerinde backend RBAC uygula.
- Slug enumeration, IDOR, XSS, spam, tekrarlı oy, otomasyon ve kaynak tüketimine karşı validation/rate limit uygula. Biyografi ve etiketlerden çalıştırılabilir HTML/JS üretme.
- Garaj/profil şikâyeti ve kullanıcı etkileşimlerini engelleme altyapısı sun. Anonim erişilebilen public sayfayı engellemenin gizlemediğini ürün metninde doğru ifade et.
- Admin şikâyeti inceleyebilsin, gerekçeli görünürlük kısıtlaması uygulayabilsin; önemli işlemler audit kaydına yazılsın. Koleksiyon veya katalog verisi bu işlemde silinmesin.
- E-posta, key, bağlantı bilgisi, özel not ve fotoğrafları loglama. Yeni takip/fingerprint teknolojisi ekleme.
- Gemini çağrısı bu topluluk geliştirmesi veya otomatik testler için gerekli değildir. Gerçek AI çağrısı yapma.

## 14. Veri modeli ve uygulama yaklaşımı

Önerilen kavramlar: public profil/garaj ayarları, slug geçmişi, garaj oyları, takipler, vitrin seçimleri, topluluk kategorileri/konuları/yanıtları, yorum sürümleri ve moderasyon kararları, engellemeler, şikâyetler, yaptırımlar/itirazlar, izinli aktivite olayları, açık liste ayarları, rozet koşulları ve bildirim ilişkileri. Mevcut entity/tabloları inceleyip minimum ek tablolarla uygula; isimleri zorunlu şema kabul etme. Kalıcı katalog/user ilişkilerini koru. İş kuralları Application servislerinde, UI yalnız gösterim ve kullanıcı girdisinde olsun.

Özel/public veri ayrımı, görünürlük/cache geçersizleştirme, dönemlik oy sayımı, slug geçmişi ve harcama kapsamı kararlarını docs içinde açıkça belgele. Gereksiz MediatR/abstraction, message broker veya ayrı mikroservis ekleme.

## 15. Test ve kabul kriterleri

- Misafir public garajı doğrudan URL’den açar; özel garaja/public DTO’ya erişemez.
- Gizli alanlar, saklı fotoğraflar ve özel liste bilgileri response/HTML/metadata/cache/arama/sıralama/bildirimde bulunmaz.
- Yeni kullanıcı veya eski kullanıcı otomatik public olmaz; profil paylaşımı ayrı ve açık tercihtir.
- Slug çakışması, Türkçe normalizasyon, ayrılmış adlar, eşzamanlı slug talebi, ad değişiminden sonra eski link ve private’e dönme test edilir.
- Paylaş/kopyala, cihaz paylaşımı fallback’i, giriş sonrası aynı garaja dönme, yenileme ve mobil yönlendirme test edilir.
- Kendi garajına oy, çift oy/takip, eşzamanlı toggle, tekrar bildirim, oy kaldırıp ekleyerek haftalık sıralama oynama test edilir.
- Public olmayan profil sıralamalardan ve takip akışından çıkar; cache eski veriyi yayımlamaz.
- Vitrin seçimi sahipliği, araç çıkarma ve kullanıcılar arası erişim kontrol edilir.
- Bilinmeyen fiyatlar, birden fazla para birimi, paylaşılmayan parasal veri ve opt-in geri çekme test edilir.
- 320px–masaüstü, açık/koyu tema, 44px hedefler, klavye, focus, loading/error/empty state ve pagination doğrulanır.
- Testler yalnız hotmigrator_test ve sentetik kullanıcı/veri kullanır; gerçek kullanıcı hesabına beğeni/puan/koleksiyon kaydı eklenmez.
- Akış yalnız izinli ve halen görünür olayları içerir; izin geri çekme, engelleme, kaynak silme ve eski private olayların sonradan açılmaması kontrol edilir.
- Public liste izni diğer listeleri/özel fotoğrafları açmaz; listede bulunmak koleksiyon sahipliği veya istatistiği üretmez.
- Karşılaştırmada ortak/farklı varyantlar variant_id’ye göre doğru hesaplanır; aynı SKU’nun farklı jant varyantları birleşmez; özel koleksiyon cevabı diğer kullanıcıya/cache’e sızmaz.
- Kategori ve duyuru oluşturma yalnız Admin; kullanıcı konu açma/yanıt yetkileri, Moderator kapsamı, kilitli konu ve arşivlenen kategori backend’de test edilir.
- Yeni hesabın ilk konu/yorumu bekler; garaj yorumları kapalıyken gönderim olmaz. Yorum sahibi/garaj sahibi/moderatör erişimleri ayrıdır.
- Küfür/kişisel saldırı/tehdit/nefret/kişisel veri/spam örnekleri sentetik ve kontrollü test verisiyle; Türkçe bağlam ve yanlış pozitifler ayrı senaryolarla denetlenir. Sonuçlar gerçek hayatta yüzde yüz tespit başarısı diye raporlanmaz.
- Belirsiz/başarısız denetim yayına geçmez. Düzenleme ile filtre atlama, eski sürüme admin kararı, eşzamanlı kararlar, gizlenen üst yoruma yanıt ve bildirim/cache üzerinden içerik sızması test edilir.
- Engellenen hesap yorum/yanıt/bildirim yoluyla doğrudan etkileşim kuramaz; flood ve mükerrer/organize şikâyet denetlenir.
- Yaptırım süresi, yetki sınırları, kullanıcı gerekçesi/itirazı, audit erişimi ve kanıt saklama kontrol edilir. Şikâyet sayısı tek başına otomatik ban üretmez.
- Rozet koşulları, yanlış seri tamamlanması, gizlilik ve Hot Point’in değişmemesi doğrulanır.
- Gerçek cihazda denenmeyen özellikleri test edilmiş olarak raporlama.

## 16. Geliştirme sırası ve teslimat

Birleşik Faz 1 + Faz 2 tek teslim kapsamıdır. Aşağıdaki sıra bağımlılıklar içindir; önceki fazı tamamlayıp yorum/konu/karşılaştırmayı belirsiz geleceğe bırakmak için kullanılmaz.

1. Mevcut durum analizi; public/private veri, izin, adres, rol ve moderasyon kararlarının belgelenmesi.
2. Public profil/garaj, slug geçmişi, görünürlük, paylaşım ve vitrin.
3. Beğeni/takip, arama/keşif, izinli sıralamalar ve özel/public liste ayrımı.
4. Şikâyet/engelleme, metin denetimi, sürüm/yaptırım/itiraz ve admin/moderatör paneli.
5. Önceki güvenlik altyapısıyla birlikte garaj yorumları, kullanıcı konuları, kategoriler ve yanıtlar.
6. Takip akışı, gruplandırılmış bildirimler, koleksiyon karşılaştırma ve rozetler.
7. Yetki/gizlilik/concurrency/performans testleri; responsive ve erişilebilir ekran kontrolleri; backend/frontend build ve mevcut yerel Docker çalışmasının doğrulanması.

Her adımı test et. README, AGENTS.md, API/UI_UX/PRIVACY belgelerini gerçek uygulama durumuyla güncelle. Migrationlar, endpoint’ler, ekranlar, konfigürasyon, test/build sonuçları, moderasyon sınırları ve kalan eksikleri dürüstçe raporla. Otomatik metin kontrolünün gerçek doğruluğu, dış servis veya gerçek cihaz denemesi yapılmadıysa bunu belirt. Doküman yazmak veya mock ekran üretmek uygulama teslimi sayılmaz.

## 17. Faz 3 — To Do, bu çalışmada uygulanmayacak

Ayrıntılı, işaretlenmemiş liste docs/COMMUNITY_TODO.md içindedir:

- Temalı haftalık etkinlikler ve koleksiyon vitrini yarışmaları; puan şişirmeye yol açmayan katılım/oy kuralları.
- Doğrulanmış seriler için birlikte tamamlama hedefleri.
- Yalnız bağlantı sahiplerine açık, iptal edilebilir paylaşım; bu modun gerçek gizlilik sınırlarının açıklanması.
- Avatar/kapak ve yorum/konu medya ekleri; ayrı izin, depolama ve moderasyon altyapısı.
- Dış bağlantılar ve güvenli önizlemeler; link/spam/phishing kontrolleri tamamlandıktan sonra.
- QR ile garaj paylaşımı ve topluluk kulüpleri/alt grupları.

Bu To Do kalemlerini otomatik geliştirme, migration/endpoint veya ücretli servis entegrasyonu olarak ekleme. İleride ayrıca kapsamlandırılacak işler olarak bırak.

Otomatik piyasa değeri, dış pazar yeri/kur dönüşümü, alım satım/ödeme, özel mesajlaşma/canlı sohbet ve native uygulama bu birleşik promptun kapsamı dışındadır; Faz 3 listesi de bu özellikler için geliştirme izni sayılmaz.

## 18. Zorunlu ek kapsam — Kurucu admin, admin ve kullanıcı yönetimi

Bu bölüm **Birleşik Faz 1 + Faz 2 tesliminin zorunlu parçasıdır**; Faz 3 To Do’ya taşınamaz. Önceki bölümlerdeki moderasyon yetkilerini aşağıdaki hiyerarşiyle birlikte uygula. Bu promptun hazırlanması, gerçek bir hesaba şu anda yetki verilmiş veya hesabın silinmiş olduğu anlamına gelmez.

### 18.1. Kalıcı ve korunan kurucu admin

- Kullanıcının bu görüşmede belirttiği Google hesabını kalıcı **Owner / Kurucu Admin** olarak tanımla. Hesabın gerçek e-posta adresi özel `Authentication:OwnerAdminEmail` yapılandırmasında tutulmalı; kişisel adresi kaynak koda, migration’a, seed’e, test fixture’ına veya Git’te yayımlanacak belgeye gömme. Standalone çalışmada bu özel ayarın kullanıcı tarafından belirtilen hesapla doldurulduğunu doğrula; hesabı tahmin etme veya ilk kayıt olanı owner yapma.
- Owner tespiti mevcut GoogleAdminAuthorization ve güvenilir Google backchannel kimlik doğrulamasıyla uyumlu olsun. İlk eşleme doğrulanmış provider e-postası üzerinden yapılabilir; sonrasında güvenilir issuer + sabit provider subject ilişkisi korunmalı. İstemcinin gönderdiği e-posta, profil alanı veya rol beyanı owner hakkı veremez.
- Owner kimlik eşlemesi özel sunucu yapılandırması/güvenli kimlik kaydıyla yönetilsin. Diğer adminler bu ayarı, owner eşlemesini veya owner rolünü panel/API üzerinden değiştiremesin.
- Kurucu admin başka hiçbir Admin/Moderator tarafından silinemez, anonimleştirilemez, askıya alınamaz, yasaklanamaz, adminliği durdurulamaz veya rol/izinleri azaltılıp değiştirilemez. Kimlik sağlayıcısını ayırma, e-posta/subject eşlemesini değiştirme veya kurtarma ayarlarıyla dolaylı devre dışı bırakma da engellensin.
- Koruma yalnız Adminler ekranında değil; Kullanıcılar, moderasyon, toplu işlem, hesap silme, arka plan görevi ve eski endpoint’ler dahil hedef hesap üzerinde işlem yapan bütün Application servislerinde uygulansın. Butonu gizlemek yeterli değildir.
- Kurucu hesabı uygulama içinden yanlışlıkla silme/devre dışı bırakma da engellensin. Olağan UI/API’de owner devri veya owner’ı kaldırma akışı geliştirme. Sunucu/özel yapılandırma düzeyindeki olağanüstü kurtarma prosedürünü ayrıca belgele; bu prosedürü diğer adminlerin erişimine açma.
- Owner ayarı eksik/çelişkili veya kimliği doğrulanamıyorsa rastgele bir hesabı yükseltme. Özellikle admin ekleme ve yetki yönetimi işlemleri güvenli şekilde reddedilsin; kurulumu başarılıymış gibi raporlama.
- Panelde kurucu hesap “Korunan Kurucu Admin” olarak ayırt edilsin. Uygulanamayacak silme/durdurma/yetki değiştirme işlemleri gösterilmesin; backend yine açık ret döndürsün.

### 18.2. Admin ekleme ve admin yönetim ekranı

- Kurucu admin, mevcut ve kimliği doğrulanmış kullanıcıyı admin olarak ekleyebilsin. Keyfî e-posta yazarak sahte kullanıcı oluşturma veya henüz doğrulanmamış bir adrese otomatik admin hakkı verme.
- Yeni admin atama, admin izinlerini değiştirme, adminliği durdurma/geri açma ve admini kullanıcı statüsüne indirme varsayılan olarak yalnız Owner yetkisi olsun. Eklenen adminler başkasını admin yapamasın, kendini yükseltemesin veya kendi durdurulmuş yetkisini geri açamasın.
- “Adminler” ekranında adminin görünen adı/kullanıcı adı, yetkili ekranda gerekli doğrulanmış kimlik bilgisi, aktif/durdurulmuş/kaldırılmış durumu, izinleri, **hangi admin tarafından ne zaman eklendiği**, son değişiklik ve gerekçesi gösterilsin.
- Kurucu hesabın ilk sistem tanımlaması başka bir admin eklemiş gibi gösterilmesin; kaynağı “Korunan sistem yapılandırması” olarak açıkça ayrıştırılsın.
- Ekleme, izin değişimi, durdurma, yeniden etkinleştirme ve kaldırma olayları ayrı geçmiş kayıtları olsun. Son değişiklik, ilk ekleyen/eklenme tarihini değiştirmesin. Aktör ve sunucu zamanı backend’den gelsin; istemciden gelen addedBy/createdAt bilgisi kabul edilmesin.
- Admin listesi arama, durum/izin filtresi, sıralama ve server-side pagination desteklesin. Admin listesine erişim bile yetki kontrollü olsun; public profil/API içinde admin e-postası veya özel geçmişi yayımlanmasın.
- Owner, admin için Kullanıcıları Görüntüle, Kullanıcıları Kısıtla, Kullanıcı Hesabı Sil, Katalog Yönet, İçerik Moderasyonu ve Admin Listesini Görüntüle gibi mevcut mimariye uygun sınırlı izinler seçebilsin. Yeni izin sözlüğü gerektiği kadar küçük olsun; gereksiz genel amaçlı IAM sistemi geliştirme.
- Kullanıcı yönetimi izni verilen sıradan adminin başka bir admini Kullanıcılar ekranından durdurup/silerek admin yönetimi korumasını atlaması engellensin. Başka admin hesabını etkileyen yönetim işlemleri Owner kontrolünden geçsin; korunan owner yine değiştirilemesin.
- Adminliği durdurmak hesabı silmek veya kullanıcının normal koleksiyon kullanımını otomatik durdurmak anlamına gelmesin. Admin yetkisi ve kullanıcı hesabı durumu ayrı yönetilsin. Kalıcı admin rolünü kaldırmak da koleksiyon verisini silmesin.

### 18.3. Yetki durdurmanın hemen uygulanması

- “Adminliği durdur” işlemi gerekçeyle tek işlemde uygulanabilsin; etkin oturumlar kapatılmadan bile sonraki yetkili istek eski admin hakkını kullanamasın. Sisteme tekrar giriş yapmayı veya cookie’nin doğal süresinin dolmasını bekleme.
- Mevcut cookie/claim rolüne tek başına güvenme. Hesap ve admin grant durumu/permission version/security stamp gibi merkezi bir kaynak, her korunan istekte doğrulansın; kısa cache kullanılırsa değişiklikte güvenilir biçimde geçersizleşsin.
- Admin hakkı geri açıldığında yalnız son onaylı izinler geçerli olsun. Eski cookie/oturum, kaldırılan bir izni geri getirmesin.
- Mevcut config allowlist/Google yeniden giriş akışı, ordinary adminin veritabanında durdurulmuş yetkisini kendiliğinden tekrar vermesin. Kurucu bootstrap ve sonradan eklenen admin grant’lerini güvenli biçimde ayır.
- Durdurma/yetki değişimiyle eşzamanlı yazma isteklerinde yetkiyi mutation’ın uygulanacağı noktada da koru. Uzun süren işler için commit öncesi yetki kontrolü/permission version yaklaşımını belirle; durdurulmuş kimlikle yeni yönetim işlemi tamamlanmasın.
- Hassas admin ekleme/yetki ve hesap silme işlemlerinde güncel, güvenilir oturum/yeniden doğrulama koşulunu tanımla. Rol değişiklikleri açık başarı/hata geri bildirimi ve audit üretsin.

### 18.4. Kullanıcı listesi, arama ve filtreleme

- Yetkili adminler “Kullanıcılar” ekranında kullanıcıları listeleyebilsin. Görünen ad, kullanıcı adı ve gerekli/yetkili doğrulanmış kimlik bilgisiyle arama yapılabilsin; hassas alan erişimi minimum tutulsun.
- Rol (kullanıcı/moderatör/admin/kurucu), hesap durumu, topluluk kısıtlaması, kayıt tarihi ve profil görünürlüğü gibi anlamlı filtreler; sıralama ve pagination backend’de çalışsın. React’te debounce, aktif filtre etiketleri ve temizleme olsun.
- Her kullanıcıda mevcut durum, kayıt tarihi, uygun son etkinlik özeti, admin/topluluk rolü ve varsa kısıtlamanın türü/bitişi/gerekçesi gösterilsin. Son etkinlik için gerekli olmayan ayrıntılı kullanıcı izleme veya fingerprint toplama.
- Mevcut kullanıcı tablosunda olmayan ad/e-posta/son etkinlik alanlarını varmış gibi kullanma. Gereken minimum veriyi güvenilir giriş akışından ve belgelenmiş yeni alanlardan al; eski kayıtlarda bilinmeyen bilgiyi uydurma. Listeleme isteğinde her kullanıcı için harici Google API çağrısı yapma.
- Yetki verilmesi, kullanıcıların özel koleksiyon notlarını, tekil alış fiyatlarını, fotoğraflarını veya Gemini görsellerini topluca görme hakkına dönüşmesin. Kullanıcı yönetimi DTO’su bu özel verileri içermesin.
- Kullanıcı detayında rol/hesap durum değişiklikleri, moderasyon kararları ve ilgili itiraz geçmişi yetki kapsamında incelenebilsin. Admin isterse mevcut public garaja geçebilsin; bu yol özel koleksiyon erişim kontrolünü atlamasın.

### 18.5. Kullanıcının faaliyetlerini durdurma

- Yetkili admin gerekçeli, süreli veya süresiz kısıtlama uygulayabilsin. En az iki kapsam açıkça ayrıştırılsın:
  - **Topluluk kısıtlaması:** yorum, konu/yanıt, beğeni/takip ve yayımlama gibi topluluk eylemleri durur; kullanıcının kendi özel koleksiyonunu kullanması bu yaptırımla otomatik silinmez veya engellenmez.
  - **Hesabı askıya alma/yasaklama:** hesabın normal uygulama erişimi/yazma/AI kullanımı backend’de durur; yalnız çıkış, karar/gerekçe görüntüleme ve izin verilen itiraz/kurtarma işlemleri ayrı sınırlı akıştan çalışabilir.
- Kapsam, süre, başlangıç/bitiş, gerekçe ve işlemi yapan admin kaydedilsin. Kısıtlama kaldırma/uzatma da ayrı geçmiş ve audit kaydı olsun.
- Askıya alınan veya yasaklanan hesabın mevcut oturumları eski izinlerle işlem yapamasın. Giriş, endpoint’ler, public paylaşım ve arka plan görevlerinde durum kontrolü uygulansın. Kullanıcıyı kısıtlamayı yalnız frontend butonlarıyla gerçekleştirme.
- Kısıtlama türüne göre public garajın, konuların, yorumların ve sıralamaların görünürlüğünü açıkça tanımla; gizlenecek içerik cache/akış/bildirim üzerinden kalmasın. Kısıtlama, kişinin bütün içeriklerini gerekçesiz kalıcı silmeye dönüştürülmesin.
- Kullanıcı uygun arayüzden kısıtlamanın kapsamını, bitişini ve gerekçesini görebilsin; mevcut itiraz mekanizmasını kullanabilsin. Korunan kurucu veya yetki dışındaki başka admin, bu endpoint üzerinden hedef alınamasın.

### 18.6. Yetkili kullanıcı hesabı silme

- Owner ve açıkça Kullanıcı Hesabı Sil izni verilmiş admin, **yetki alanındaki ordinary kullanıcı hesabını** silebilsin. Moderator veya sadece kullanıcı okuma izni olan admin silemesin. Admin hedefinde Owner kuralı, kurucu hedefinde mutlak uygulama koruması geçerli olsun.
- Hesabı silme; adminliği durdurma, topluluk kısıtlaması ve geçici hesap askısından ayrı ve açıkça adlandırılmış işlem olsun. İki aşamalı, hedef kullanıcıyı ve sonuçları açıkça gösteren onay; gerekçe ve hassas işlem için güncel kimlik doğrulama koşulu bulunsun. Bu onay geliştirmenin yapılması için kullanıcıdan alınacak ek izin değil, ürünün silme işlemindeki kullanıcı deneyimidir.
- Silme başlangıcında oturum/erişim ve public görünürlük güvenli biçimde kapatılsın. İşlem tekrarlandığında başka veri silinmesin veya sayaçlar iki kez azaltılmasın; eşzamanlı yazma ve silme istekleri tutarlı yönetilsin.
- Kullanıcıya ait profil, koleksiyon ana/kopya kayıtları, alış bilgileri/notları, özel listeler, özel fotoğraflar, takip/beğeni bağlantıları ve kişisel analiz/talep verileri için açık silme/anonimleştirme politikası uygula. Yalnız isDeleted işaretleyip kişisel veriler dururken “tamamen silindi” deme.
- Yayımlanan kullanıcı fotoğraflarının izinleri, CDN/cache kopyaları, yorum/konular, rozet ve Hot Point geçmişi ile audit/ihlal kanıtları için veri türüne özel karar tanımla. Onaylı katkı veya reward foreign key’leri nedeniyle hesabı sessizce yarım silme; gerekli minimum tombstone/anonim ilişkiyi belgele.
- Ortak katalog varyantı, üretici/kaynak verisi veya başka kullanıcıların koleksiyonları hiçbir şekilde silinmesin. Topluluk tartışmalarındaki başkalarına ait yanıtlar dikkatsiz cascade ile yok olmasın; gerekiyorsa yazarı “Silinmiş kullanıcı” gösteren, kişisel veriyi korumayan yaklaşım uygula.
- Silinen/kısıtlı hesabın aynı sağlayıcıyla yeniden giriş yapma davranışını açıkça belirle. Yeniden giriş otomatik eski adminliğini, yasaklı faaliyeti veya silinmiş public profili diriltmesin. Yeniden kayıt/yasak koruması için saklanan minimum kimlik bilgisi ve süre belgelenmiş olsun.
- Aktif veritabanı, dosya depolama, cache ve yedek saklama/silme sınırlarını ayrı açıkla. Yedeklerden anlık tamamen silme yapılmış gibi gerçeğe aykırı garanti verme; gerekli retention ve kalıcı temizlik süreci belgelerde bulunsun.
- Ayrı depolarda temizlik gerekiyorsa en küçük güvenilir, retry/idempotency kontrollü süreç kullan; gereksiz broker/mikroservis ekleme. Başarısız temizlik yönetici ekranında izlenebilsin; tamamlanmamış silme başarı diye raporlanmasın.

### 18.7. Audit, yönetim arayüzü ve kabul kriterleri

- Adminler ve Kullanıcılar ayrı yönetim ekranları olsun; kullanıcı araması, aktif filtreleri temizleme, loading/empty/error, 44px dokunma alanları, klavye, focus ve responsive davranış mevcut tasarım sistemine uysun.
- Ekleme/durdurma/geri açma/rol değiştirme/hesap kısıtlama/silme olaylarında aktör, hedef, sunucu zamanı, gerekçe, kapsam, önceki/sonraki durum ve sonuç güvenli audit’e kaydedilsin. Sonradan aktör hesabı silinse bile gerekli geçmiş bozulmasın; korunmaması gereken kişisel veriler anonimleştirilsin. Audit kullanıcı tarafından değiştirilemesin.
- Testlerde gerçek kurucu hesabı veya gerçek kullanıcı silinmesin/kısıtlanmasın; yalnız hotmigrator_test üzerinde sentetik, config ile tanımlı doğrulanmış owner kimliği kullanılsın. Kişisel kurucu e-postası test koduna gömülmesin.
- Kurucu hesapta rol silme, izin azaltma, admin durdurma, hesap askıya alma, ban, hesap silme/anonimleştirme, kimlik eşlemesini değiştirme, eski endpoint ve toplu işlem bypass girişimleri backend seviyesinde reddedilsin.
- Kurucuya doğrudan HTTP isteğiyle, normal kullanıcı listesi üzerinden veya Moderator yetkisiyle müdahale edilemediği test edilsin. Eksik/yanlış owner configuration ve sahte e-posta/claim kendiliğinden owner üretmesin.
- Admin eklemede aynı hedefe eşzamanlı istek, doğru ekleyen/tarih, geçmişin korunması, izin kapsamı, durdurma/geri açma ve non-owner adminin kendini/başkasını yükseltememesi test edilsin.
- Durdurulmuş adminin önceden açılmış cookie/oturumu, ayrı istemcisi veya yeniden Google girişi eski admin yetkisini kullanamasın. İzin değişimi/hesap durdurmayla yarışan yazma istekleri ve cache invalidation test edilsin.
- Kullanıcı araması/filtreleme/sayfalama, sorgu enjeksiyonu, yetkisiz liste erişimi ve özel alanların response/loglara girmemesi test edilsin.
- Topluluk kısıtlaması ile hesap askısı ayrı davranmalı; süre bitişi, süresiz ban, itiraz, public görünürlük/cache ve kısıtlamanın kaldırılması doğru çalışmalı.
- Yetkisiz silme, yanlış hedef/onay, tekrar/eşzamanlı silme, foreign key ilişkileri, özel veri temizliği, public cache/izinlerin geri çekilmesi, yeniden giriş politikası ve audit geçmişi test edilsin. Diğer kullanıcı verileri ve katalog kayıtları aynen korunmalı.
- Mevcut admin/Google girişini, fotoğraf onayını, 1 Hot Point ödülünü ve ordinary kullanıcı koleksiyonunu bozmadığını doğrula. Kurucu bootstrap/kimlik pinleme, yeni private configuration, rol/izin matrisi, silme ve kurtarma politikaları README/API/PRIVACY/AGENTS belgelerinde açıklansın; kişisel adres, secret veya connection string örnek değer olarak yayımlanmasın.
