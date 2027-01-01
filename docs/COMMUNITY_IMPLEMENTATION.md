# Topluluk ve erişim yönetimi

Bu belge uygulanan davranışları açıklar. Ürün gereksinimleri [COMMUNITY_PROMPT](COMMUNITY_PROMPT.md), sonraki faz [COMMUNITY_TODO](COMMUNITY_TODO.md) içindedir.

## Mimari ve veri

`AccessService` her authenticated API isteğinde kullanıcı durumunu ve güncel DB izinlerini denetler. Cookie içindeki eski Admin rolü tek başına yeterli değildir. Asıl authentication ticket değiştirilmez; istek için principal kopyalanır. Yazma istekleri kullanıcı bazlı shared advisory lock; kısıtlama/yetki değişimi/silme hedefte exclusive advisory lock alır. Önceden başlamış yazma tamamlanabilir; durdurma yanıtı döndükten sonra eski yetkiyle yeni yazma yapılamaz. Bu sıralama çalışan bir harici AI isteğini anında iptal etme garantisi değildir.

`GarageService` yalnız public veri için ayrı sorgular kullanır. Özel notlar, provider kimliği, tekil fiyat/tarih, fiziksel kopya kimlikleri ve kişisel fotoğraf yoktur. Public sayfalar ve API `no-store`; görünürlük her okumada tekrar denetlenir. Katalog `catalog_effective` üzerinden okunur. Yerel CDN dosyası yayın hakkı sayılmaz; public fotoğraf yalnız onaylı ve halen izinli katalog katkısıdır.

Yeni additive migrations:

- 006: kullanıcı public UUID/durumları, pinlenmiş kurucu, admin izinleri/geçmişi, hesap itirazları.
- 007: garajlar/kalıcı eski adresler, oy/takip/engeller, hareketler, liste görünürlüğü, kategoriler, metinler/şikâyet/geçmiş/bildirimler.
- 008: içerik itirazları.
- 009: topluluk gerekçesini hesap gerekçesinden ayırma ve takip indexi.

Migration runner yalnız uygulanmamış sürümleri çalıştırır; her startup'ta ALTER/DDL kilidi almaz. Kaynak katalog veya eski kullanıcı verileri taşınmaz/silinmez. Son kullanıcı talebiyle yeni/ayarlanmamış garaj görünürdür; mevcut özel seçimler korunur. Listeler ve kişisel bilgiler özel kalır.

## Kurucu ve izin matrisi

`Authentication__OwnerAdminEmail` private configuration'da bulunur. İlk doğrulanmış Google girişinde provider subject `owner_identity` içine pinlenir. E-posta claim'i tek başına yeterli değildir; Google backchannel doğrulama işareti gerekir. Eski oturumda bu kanıt bulunmuyorsa yeniden Google girişi gerekir. Kurucu pinlenmeden uygulama admin ekleme/kısıtlama/silme yönetimini kapalı tutar. Pin mevcutsa config'in sonradan kaybolması başka bir kurucu üretmez ve mevcut kurucunun korumasını kaldırmaz.

Kurucu her izne sahiptir; başka bir admin tarafından durdurulamaz, rolü/izinleri değiştirilemez, hesabı silinemez. İlk kimlik pinini yalnız çevrimdışı, yedekli ve denetlenen bir kurtarma işlemi değiştirebilir; web endpoint'i yoktur. Gerçek provider hesabı kurtarılmadan pin başka kullanıcıya taşınmamalıdır.

Admin eklemek mevcut doğrulanmış kullanıcı üzerinden yalnız kurucuya açıktır. İzinler: UsersRead, UsersRestrict, UsersDelete, AdminsRead, CatalogManage, CommunityManage, ModerationReview, AuditRead, ScansRead. Moderator yalnız ModerationReview alabilir. Adminlik durdurmak normal hesabı kapatmaz. Eski doğrulanmış Google admin allowlist'i ilk kez DB kaydı oluşturabilir; mevcut/inactive grant hiçbir girişte yeniden açılmaz. Yeni yöneticileri private allowlist'e eklemek yerine Adminler ekranından yönetin.

## Topluluk kuralları

- Kurallar Kullanım koşulları sayfasındadır (`#terms`). Her yeni konu, yorum ve yanıt `rulesAccepted` taşır; sunucu onsuz paylaşımı reddeder. Kabul ayrı bir kayıt olarak tutulmaz; kutu hesap başına cihazda hatırlanır. Kişi şikâyeti `Kullanıcı şikâyeti: @ad` metniyle teknik sorun listesine düşer.
- Garaj adresleri Türkçe karakterlerden normalize edilir; eski adres başkasına verilmez. `/u/...` ve `/garaj/...` server fallback, canonical/OG metadata ve eski adres yönlendirmesi içerir.
- Fiziksel adet, nadirlik özeti, harcama, parasal sıralama, hareket paylaşımı ve yorumlar ayrı tercihlerdir. Harcama kullanıcı beyanı alış toplamıdır; para birimleri birleşmez, bilinmeyen fiyat sıfır olmaz.
- Oy ve takip hedef durumla idempotenttir. İlk zaman değişmez; kaldırıp yeniden eklemek dönem puanı/bildirim üretmez. Hot Point verilmez. Engelleme iki yöndeki aktif oy/takibi kaldırır ve doğrudan etkileşimi durdurur. Anonim public erişimi gizlemez.
- Vitrin en fazla altı sahip olunan varyanttır. Koleksiyondan çıkarılan varyant vitrin sorgusunda görünmez. Public liste koleksiyon sahipliği sayılmaz. Garaj özel yapılınca liste erişimi de kapanır.
- Yeni varyant ve vitrin hareketleri ancak o anda public+hareket izni varsa kaydedilir. Özel geçmiş sonradan paylaşılmaz. Kaynağı artık görünür olmayan hareket okumada elenir.
- Yorumlar başlangıçta kapalıdır. Kapatınca eski yorumlar da gizlenir; tekrar açınca halen yayımlanmış ve sahibi tarafından gizlenmemiş yorumlar görünür. Silinmiş/gizlenmiş ebeveyn yanıtları gösterilmez; yanıt derinliği birdir.
- Metinler düz metindir. Yerel Unicode/token kontrolleri bağlantı, kişisel iletişim bilgisi ve belirgin küfürleri engeller; tüm konu/yorum/yanıtlar insan incelemesi bekler. Bu sürümde güven puanına göre otomatik metin yayını açılmaz. Bir kelime listesi tüm hakaret/tehditleri tanıyamaz; insan incelemesi bu yüzden zorunludur. Ücretli AI çağrısı yoktur.
- Düzenleme yeni sürüm oluşturur ve onaya kadar paylaşımı gizler. Eski sürümün kararı yeni sürüme uygulanamaz. Şikâyet sayısı kendiliğinden yayın kaldırmaz veya ban üretmez. Moderasyon gerekçe, sürüm, tarih ve aktörle kaydedilir. Tek açık içerik/hesap itirazı desteklenir.
- Tamamlanmış seri rozeti yalnız `series_scopes.completeness_verified` ve tüm varyantlara sahiplik üzerinden hesaplanır; fiziksel doğrulama garantisi değildir.

Yapılandırılabilir sınırlar: `Community__RequestsPerMinute` (60), `Community__PostsPerHour` (12), `Community__ReportsPerHour` (10), `Community__SocialTargetsPerHour` (60). İçerik itirazı kullanıcı başına günlük 5. Bunlar bot/sahte hesap tespitinin yerine geçmez.

## Silme ve saklama

Hesap silme UsersDelete veya kurucu yetkisi, hedef UUID'nin ikinci kez yazılması, gerekçe, concurrency sürümü ve son 10 dakika içinde Google doğrulaması ister. Tek transaction içinde özel koleksiyon/kopya/listeler, fotoğraf bytes/izin/reward kayıtları, analiz ve kişisel doğrulama verileri kaldırılır. Topluluk metni anonim tombstone olur; başkalarının yanıtı cascade ile silinmez. Kamu erişimi kapanır ve yeniden giriş hesabı diriltmez. Slug rezervasyonu, engellenen provider kimliği ve minimum audit ilişkisi korunur. Bu nedenle işlem "kişisel içerik silindi ve hesap kapatıldı" anlamındadır; tüm kimlik kayıtlarının yok edildiği iddia edilmez.

Katalog katkısı bu uygulamada DB bytes olarak tutulur ve public endpoint cache edilmez. İleride harici storage/CDN eklenirse silme ve izin geri çekme için ayrı idempotent temizlik gerekir. Mevcut HotMigrator arşivi ortak kaynak kataloğa aittir; hesap silme bu arşivi silmez.

Yedekler aktif DB'den ayrı saklanır; anında silindikleri varsayılmaz. Yedek dönüşünde Deleted hesap tombstone'ları ve izin iptalleri tekrar uygulanmalıdır. Üretim öncesi somut yedek/denetim delili saklama süreleri işletmeci tarafından belirlenmelidir; otomatik retention job bu çalışmada yoktur.

## Doğrulama sınırları

Backend testleri yalnız hotmigrator_test üzerinde sentetik kullanıcılarla, sahte analyzer ile çalışır. Browser testleri sentetik API cevaplarıyla desktop Chrome/Pixel Chrome emülasyonudur. Gerçek iPhone Safari, gerçek Google hesabıyla kurucu ilk pinleme, yük altında yarış testlerinin tamamı ve canlı dağıtımın internetten paylaşımı ayrıca doğrulanmalıdır. Gerçek Gemini test çağrısı yapılmaz.

Birleşik promptun bazı ileri kabul ayrıntıları henüz sınırlıdır: topluluk metinleri için ilk N sonrasında otomatik yayın politikası; seri başarısı için feed olayları; moderasyon kuyruğunda gelişmiş toplu işlemler; audit/kanıt saklama otomasyonu. Bu sınırlar tamamlanmış veya Faz 3'e ertelenmiş gibi raporlanmaz.

## Bu turdaki görsel düzenlemeler

Listeye koleksiyondan çoklu ekleme, beyaz tikli yeşil sahiplik rozeti, 64px üst bar, ortak seri vitrin kartları ve ana sayfada 2027 STH/TH/Chase slider uygulanmıştır. Yerel kaynak katalog salt okunur kontrol edildiğinde 2027 için 3 STH, 3 TH, 1 Chase kaydı vardı; bu sayı üretici doğrulaması veya yılın tam listesi anlamına gelmez. Seri kartında örneğin 1/5 katalog kaydı gösterilir; kapsam onaysızsa kesin tamamlanma yüzdesi üretilmez. Ayrıntılı sayılar İstatistikler'de kalır.

## Gereksinim durumu

| Birleşik prompt bölümü | Durum | Sınır |
| --- | --- | --- |
| Mevcut uygulamayla uyum / veri modeli | Implemented | Katalog kaynak tablosuna veri yazılmaz |
| Profil, özel adres, public sayfa | Implemented | Gerçek domain/proxy paylaşımı ayrıca doğrulanmalı |
| Public veri ve gizlilik | Implemented | Harici cache/storage bu sürümde yok |
| Beğeni ve takip | Implemented | Sahte hesap tespiti yok |
| Keşfet ve sıralamalar | Implemented | Yük testi yapılmadı |
| Harcama ve para birimi ayrımı | Implemented | Yalnız manuel kayıtlı alış toplamı |
| Takip akışı ve bildirimler | Partially Implemented | Varyant/vitrin/liste olayları ve yorum/yanıt bildirimleri var; seri başarısı akışı eksik |
| Açık tematik listeler | Implemented | Garaj görünürlüğüne bağlı, ayrı izin |
| Koleksiyon karşılaştırma | Partially Implemented | Varyant kümeleri var; ayrıntılı seri karşılaştırma arayüzü yok |
| Yorum, yanıt ve konu | Partially Implemented | Çekirdek düzenleme/silme/moderasyon var; konu taşıma/sabitleme UI tamamlanmadı |
| Moderasyon, yaptırım ve itiraz | Partially Implemented | Tüm metinler manuel; ilk N sonrası güvene göre otomatik yayın yok |
| Rozetler | Partially Implemented | Onaylı katkı ve doğrulanmış seri özeti; gelişmiş rozet vitrinleri yok |
| Responsive UI / mevcut akışlar | Partially Implemented | Chrome mobil emülasyonu var; gerçek Safari yok |
| Performans / kapsamlı kabul testleri | Partially Implemented | Server pagination/index/sınırlı sorgular var; tüm yarış/yük senaryoları yok |
| Faz 3 | Not Implemented | Yetkilendirilen kapsam gereği yalnız To Do |
| Korunan kurucu / admin ve kullanıcı yönetimi | Partially Implemented | Kurucu DB pini ve doğrulanmış kimlik kontrol edildi; sentetik backchannel testi var, bu tur canlı Google çağrısı yapılmadı |

## Son doğrulama

- Tüm backend: **83 passed, 0 failed, 0 skipped**, yalnız `hotmigrator_test`, sahte analyzer.
- Güncel UI turu: **24 passed**; masaüstü Chrome ve Pixel mobil Chrome emülasyonu. Liste seçici, public garaj, gizlilik başlangıç tercihleri, iki temada sahiplik tiki, 64px üst bar, seri sayacı/belirsizlik, 2027 slider/SKU varyant ayrımı, fotoğraf katkısı/admin onayı kapsandı.
- İstatistik drilldown testleri mevcut açılır grafik/filtre ekranıyla uyumlu hale getirildi. Önceki turdaki eski üst bar CSS'ini kullanan iki test hatası güncel sunucuda tekrar test edilerek giderildi; bu başarısız eski turlar başarılı sayılmadı.
- React/Vite ve .NET Release Docker build başarılı. Yerel app konteyneri healthy; `/health`, anonim session ve public explore 200. Normal DB migration sürümü 9; kaynak katalog kayıtları için salt okunur kontrol yapıldı.
- Gerçek iPhone Safari, gerçek Google kurucu ilk girişi ve ücretli Gemini çağrısı yapılmadı. Ücretli AI kullanılmadı.

## Devam çalışması — kullanıcı geri bildirimi

- Kurucu hesabının normal veritabanında pinli ve doğrulanmış olduğu salt okunur kontrol edildi. Test DB'de doğrulanmamış kimlik, e-posta aynı olsa bile farklı subject, eski doğrulama claim'i, rol azaltma/ban/silme girişimleri test edildi.
- Kullanıcı dizininde kullanıcı adı araması, kayıt başlangıç/bitiş tarihi ve public/private/henüz oluşturulmamış garaj filtreleri vardır. Varsayılan sorgu Deleted hesapları göstermez; silinenler explicit filtreyle bulunabilir.
- Onaylı garaj yorumları ve konu/yorum yanıtları alıcıya tek bildirim üretir. Pending içerik bildirilmez. Gizlenmiş/özel/silinmiş/engellenmiş kaynağa ait bildirimler okumada elenir. Bildirim sayfalama, güvenli hedef bağlantısı, hesap/itiraz sonucu ve tür bazında kapatma eklenmiştir. Liste yayımlama takip akışına eklenmiştir; seri başarısı akışı hâlâ ayrı eksiktir.
- Migration 010 otomatik public takma profil, saklı eski tercihler ve bildirim kaynak referanslarını; 011 bildirim türü tercihlerini ekler. Kaynak katalog verileri değiştirilmez.
- Kullanıcının açık talebiyle normal DB'deki dört isimsiz hesap (üç yerel profil ve boş doğrulanmamış hesap) transaction içinde temizlenip Deleted tombstone'a çevrilmiştir. Yerel profildeki bir koleksiyon kaydı da bu talep kapsamında kaldırıldı. Kurucu hesabı, 25 araç varyantı ve 7 fotoğrafı korunmuştur. Yeni kurulumlarda bu dört hesabı hedefleyen otomatik migration/temizlik yoktur.
- Beyaz/koyu tema uyumlu slider ve seri kartları, 5 saniyelik kontrollü otomatik geçiş, çerçevesiz büyütülmüş görsel, Kart/Tablo/Serilerim, tüm seri araçları (owned-first), ayar ikonlu paylaşım düğmesi ve kart biçiminde gizlilik tercihleri uygulanmıştır.
- Katalog browse `withImage=true` mevcut indirilen arşiv UUID'leri veya aktif onaylı katkılarla sınırlandırılır; arama/OCR bu kısıtı kullanmaz. Yıl seçenekleri azalandır.

Devam çalışması doğrulaması: 89 backend testi (hotmigrator_test, 0 failed/0 skipped), son birlikteki 38 UI testi ve ayrı 2 bildirim tercihi testi geçti. Chrome masaüstü/Pixel emülasyonu kullanıldı; gerçek iPhone/Safari testi değildir. İlk mobil reduced-motion testindeki tarayıcı olayı bekleme sorunu testte düzeltildi ve tekrar geçti. Beyaz tema yüzey rengi, 5 saniye geçiş, duraklat/yeniden başlat, reduced-motion, sekmeler, sahiplik sırası, fotoğraf filtresi, yıl sırası, tarih/görünürlük filtreleri ve mevcut istatistik/fotoğraf akışı kapsandı. .NET Release/Vite Docker build ve normal DB migration 11 başarılı; app healthy. Normal DB'de 1 Active/4 Deleted hesap ve kurucunun 25 varyant/7 fotoğrafı salt okunur doğrulandı. Yeni canlı Google veya Gemini isteği yapılmadı.

## Sosyal topluluk düzenlemesi

Topluluk ana menüye taşındı ve SocialCommunity ile konu akışı, takip hareketleri, üye kartları, yan keşif alanı, avatar harfleri ve belirgin arama düzeni eklendi. @ ile başlayan arama ve Türkçe kullanıcı adı normalizasyonu desteklenir. Üye kartı önizlemeleri yalnız kullanıcının vitrindeki sahip olduğu varyantlardan ve aktif/onaylı fotoğraflardan gelir. Özel profiller arama sonuçlarına girmez; Google ad/e-posta/fotoğrafı public kimliğe kopyalanmaz.

Sonraki kullanıcı onayıyla bu öneri uygulanmıştır; güncel davranış aşağıdadır.


## Sosyal profil ve çoklu garaj — güncel model

Migration 012 profil kimliği/alias tablosunu korur; garage_spaces ve seçilmiş collection_item referanslarını ekler. Kullanıcılar için boş ana garaj oluşturur; envanteri taşımaz, silmez, otomatik paylaşmaz. Üyelikler user sahipliği, transaction ve unique PK ile korunur. Aynı varyant farklı garajlarda bulunabilir. Garaj silme envanteri etkilemez; fiziksel ana kayıt silinirse üyelik cascade kalkar. Eski public endpoint'ler public_collection_items üzerinden sadece seçilen varyantları okur; özel garaja bağlı public liste görünmez. Legacy slug adresi username profiline yönlenir.

Profillerde yayınlanmış paylaşımlar, garaj kartları, izinli listeler, konu türleri, takip listeleri vardır. Metin paylaşımları, yorumlar ve yanıtlar `CommunityRules.Text` kontrolünden (bağlantı, iletişim bilgisi, kelime/kök bazlı küfür filtresi) geçince hemen yayımlanır; şikâyetler moderasyona düşer. Yeni fotoğraflar ve moderatörün reddettiği/kaldırdığı içeriğin düzenlemesi PendingReview olur. Temizlenmiş görsel bytes content_media'dadır; izin başlangıçta yoktur. Fotoğraf yayını photoReviewed admin onayı ister; onaylı fotoğraflı paylaşımın metin düzenlemesi yayında kalır, yazar silme/izin geri çekme bytes'ı kaldırır. Bildirimler mevcut yayın kararları/yanıt kurallarına bağlıdır. content_likes sosyal etkileşimdir, Hot Point değildir; kısıt/engelleme/rate limit/unique kontrolü vardır. Koleksiyon, profil ve liste değişimleri otomatik paylaşım üretmez; kullanıcı açık paylaşım düğmesini kullanır.

Eksikler: özel profil fotoğrafı/kapak yükleme, otomatik doğrulanmış seri başarı paylaşımı, üretim saklama job'ları, gerçek iPhone/Safari kabulü. Sosyal fotoğraf rutin incelemesi insan tarafından yapılır; Gemini çağrılmaz.

Doğrulama: son tam backend çalışması **94 passed / 0 failed / 0 skipped** (`hotmigrator_test`). Chrome masaüstü ve Pixel emülasyonunda 34 topluluk/profil/önceki özellik testi + 2 garaj yönetimi testi geçti. Önce sandbox testi başlatma/takılma ve eski Vite önbelleği nedeniyle başarısız denemeler oldu; güncel sunucuda yeniden çalıştırıldı. Garaj seçim testindeki salt okunur görsel lookup çağrısının kayıt sanılması ve yönetim mock'undaki eksik blocks yanıtı test fixture'ında düzeltildi. .NET Release/Vite Docker derlemesi başarılı, app healthy; normal DB migration 12 uygulandı. Normal DB'de 25 koleksiyon varyantı ve 7 fotoğraf korundu; 1 boş ana garaj ve 0 paylaşım üyeliği var. Chrome'da gerçek oturumla profil, garaj kartı → ayrı garaj ve paylaşım formu salt okunur incelendi; gerçek hesapta test paylaşımı veya araç paylaşımı oluşturulmadı. Gerçek Safari/iPhone ve canlı Gemini doğrulaması yapılmadı.

## Ana sayfa ve keşif akışı
Ana sayfanın altındaki HomeCommunity en yeni 3 onaylı paylaşımı ister (`latest=true&pageSize=3`), konuşma/profil ve tüm akış bağlantılarını gösterir. Akış kronolojik genel akış, Takip Ettiklerin takip edilenlerin onaylı akışı, Keşfet kişi/garaj/liste dizinidir. Henüz kişiselleştirme algoritması yoktur. Yeni Discover endpoint'i özel profil/garaj/listeleri eler; liste ile bağlı garajın görünürlüğünü birlikte kontrol eder. Konuların pinned sırası varsayılan sorguda korunur. Yeni migration/config/AI çağrısı gerekmez.

Doğrulama: güncel tam backend grubu 96 passed / 0 failed / 0 skipped; ilgili Chrome masaüstü/Pixel arayüz grubu 32 passed. Ana sayfa önizleme limiti, bağlantılar, boş/hata durumları, yeni sekmeler, takip filtresi ve garaj/liste keşfi kapsandı. Backend'de kronolojik/pinned sıra ayrımı, sayfa boyutu sınırı ve keşifte özel kayıtların gizlenmesi test edildi. Gerçek iPhone/Safari testi değildir; Gemini çağrısı yapılmadı.

Hesap itirazı düzeltmesi: access/status başvuru uygunluğu ve pasiflik gerekçesini döndürür; iki hesap formu aynı bileşeni kullanır. Yenileme hem session hem itiraz sonucunu yeniler. Başarısız istekte metin korunur ve inline hata görünür. Sonraki kullanıcı kararıyla silinmiş hesap da kendi silme kararına itiraz edebilir. Community flag'inden bağımsız uygundur; özel kaynak erişimi ve Deleted durumu korunur, sonuçlandırma otomatik geri açma değildir. Aynı kullanıcıda eşzamanlı başvurular row lock ve mevcut unique index ile tek pending kayıttır. Son doğrulama: 98 backend testi (0 failed/0 skipped, test DB), 8 masaüstü/Pixel arayüz testi başarılı. Docker Release/frontend build başarılı. Gerçek kullanıcı hesabında deneme itirazı gönderilmedi; Gemini çağrısı yapılmadı.

Silinmiş hesap itirazı kullanıcı talebiyle açıldı: Deleted da Suspended/Banned gibi itiraza uygundur; community_restricted değerine bağlı değildir. Tek pending kuralı korunur. Admin kuyruğunda hesap durumu ve silinmiş hesap etiketi görünür. İtirazı sonuçlandırmak hesabı/verileri geri açmaz, özel kaynak erişimi hâlâ 403'tür. Son doğrulama: 99 backend testi (0 failed/0 skipped, yalnız test DB), 8 masaüstü/Pixel arayüz testi ve Docker build başarılı. Gerçek hesapta test itirazı veya Gemini çağrısı yapılmadı.

İtiraz inceleme kimliği düzeltmesi: liste ve yanıt modalı kullanıcı bağlamını birlikte gösterir. E-posta UsersRead/Owner ile sınırlı; Deleted bilgileri anonim/boştur. Yeni veri toplama, snapshot veya silinmiş veri geri yükleme yapılmaz. Yalnız bu işle ilgili 1 backend entegrasyon testi (kimlik alanları, yetki, silinmiş veriler) ve 4 masaüstü/Pixel arayüz testi çalıştırıldı ve geçti; tam test grubu çalıştırılmadı.

## Veri koruyan pasife alma ve gerçek itiraz kararları
Migration 013 Inactive ve itiraz decision/version alanlarını ekler. Admin kaldırma işlemi Inactive'a dönüştürülmüştür; ad/e-posta ve envanter silinmez. Eski DELETE istemcisi de veri koruyan durum güncellemesine yönlenir. Kurucu korunur; pasife alınan adminin grant'i durdurulur ve tekrar hesap açmak grant'i otomatik canlandırmaz.

AccountAppealDecisionInput Approved/Rejected, resolution, version ve accountVersion gerektirir. Karar, hedef access advisory lock, appeal row lock ve transaction altında alınır; aynı karar tekrarı ve eski hesap sürümü 409'dur. Approved Active yapar ve kısıtları kaldırır; Rejected mevcut durumu korur. Önceki Resolved/decision=null metin yanıtları yeni karar için kuyruğa girer. Eski Deleted onayında sadece boş temel modüller idempotent kurulur, profil özel başlar; silinen veri geri getirilmez.

Yalnız ilgili 10 backend testi ve 18 masaüstü/Pixel arayüz testi geçti. Pasife alma UI testinde etiket seçicisi role/combobox olarak düzeltildi ve tekrar geçti. Tam test grubu çalıştırılmadı. Docker build ve normal DB migration 13/health başarılı. Normal DB'deki eski hesaplar otomatik açılmadı. Verilen e-posta mevcut kayda eşleşmediği ve kullanıcı eski itirazını/kimliğini sağlayamadığı için belirli bir eski hesaba tahmini kabul işlemi uygulanmadı. Kullanıcı kendi Google hesabıyla hesap durumu ekranındaki public kimliği görebilir. Gemini kullanılmadı.
