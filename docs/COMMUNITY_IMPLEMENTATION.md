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

Migration runner yalnız uygulanmamış sürümleri çalıştırır; her startup'ta ALTER/DDL kilidi almaz. Kaynak katalog veya eski kullanıcı verileri taşınmaz/silinmez. Mevcut ve yeni garaj/liste varsayılan özeldir.

## Kurucu ve izin matrisi

`Authentication__OwnerAdminEmail` private configuration'da bulunur. İlk doğrulanmış Google girişinde provider subject `owner_identity` içine pinlenir. E-posta claim'i tek başına yeterli değildir; Google backchannel doğrulama işareti gerekir. Eski oturumda bu kanıt bulunmuyorsa yeniden Google girişi gerekir. Kurucu pinlenmeden uygulama admin ekleme/kısıtlama/silme yönetimini kapalı tutar. Pin mevcutsa config'in sonradan kaybolması başka bir kurucu üretmez ve mevcut kurucunun korumasını kaldırmaz.

Kurucu her izne sahiptir; başka bir admin tarafından durdurulamaz, rolü/izinleri değiştirilemez, hesabı silinemez. İlk kimlik pinini yalnız çevrimdışı, yedekli ve denetlenen bir kurtarma işlemi değiştirebilir; web endpoint'i yoktur. Gerçek provider hesabı kurtarılmadan pin başka kullanıcıya taşınmamalıdır.

Admin eklemek mevcut doğrulanmış kullanıcı üzerinden yalnız kurucuya açıktır. İzinler: UsersRead, UsersRestrict, UsersDelete, AdminsRead, CatalogManage, CommunityManage, ModerationReview, AuditRead. Moderator yalnız ModerationReview alabilir. Adminlik durdurmak normal hesabı kapatmaz. Eski doğrulanmış Google admin allowlist'i ilk kez DB kaydı oluşturabilir; mevcut/inactive grant hiçbir girişte yeniden açılmaz. Yeni yöneticileri private allowlist'e eklemek yerine Adminler ekranından yönetin.

## Topluluk kuralları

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

Birleşik promptun bazı ileri kabul ayrıntıları henüz sınırlıdır: admin kullanıcı aramasında tarih/görünürlük filtreleri; topluluk metinleri için ilk N sonrasında otomatik yayın politikası; seri başarısı ve liste yayını için feed olaylarının tamamı; moderasyon kuyruğunda gelişmiş toplu işlemler; audit/kanıt saklama otomasyonu. Bu sınırlar tamamlanmış veya Faz 3'e ertelenmiş gibi raporlanmaz.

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
| Takip akışı ve bildirimler | Partially Implemented | Varyant/vitrin olayları var; tüm liste/seri/yanıt bildirimleri tamamlanmadı |
| Açık tematik listeler | Implemented | Garaj görünürlüğüne bağlı, ayrı izin |
| Koleksiyon karşılaştırma | Partially Implemented | Varyant kümeleri var; ayrıntılı seri karşılaştırma arayüzü yok |
| Yorum, yanıt ve konu | Partially Implemented | Çekirdek düzenleme/silme/moderasyon var; konu taşıma/sabitleme UI tamamlanmadı |
| Moderasyon, yaptırım ve itiraz | Partially Implemented | Tüm metinler manuel; ilk N sonrası güvene göre otomatik yayın yok |
| Rozetler | Partially Implemented | Onaylı katkı ve doğrulanmış seri özeti; gelişmiş rozet vitrinleri yok |
| Responsive UI / mevcut akışlar | Partially Implemented | Chrome mobil emülasyonu var; gerçek Safari yok |
| Performans / kapsamlı kabul testleri | Partially Implemented | Server pagination/index/sınırlı sorgular var; tüm yarış/yük senaryoları yok |
| Faz 3 | Not Implemented | Yetkilendirilen kapsam gereği yalnız To Do |
| Korunan kurucu / admin ve kullanıcı yönetimi | Partially Implemented | Çekirdek güvenlik/ekranlar var; tarih/görünürlük filtreleri ve gerçek Google kurucu pinleme testi eksik |

## Son doğrulama

- Tüm backend: **83 passed, 0 failed, 0 skipped**, yalnız `hotmigrator_test`, sahte analyzer.
- Güncel UI turu: **24 passed**; masaüstü Chrome ve Pixel mobil Chrome emülasyonu. Liste seçici, public garaj, gizlilik başlangıç tercihleri, iki temada sahiplik tiki, 64px üst bar, seri sayacı/belirsizlik, 2027 slider/SKU varyant ayrımı, fotoğraf katkısı/admin onayı kapsandı.
- İstatistik drilldown testleri mevcut açılır grafik/filtre ekranıyla uyumlu hale getirildi. Önceki turdaki eski üst bar CSS'ini kullanan iki test hatası güncel sunucuda tekrar test edilerek giderildi; bu başarısız eski turlar başarılı sayılmadı.
- React/Vite ve .NET Release Docker build başarılı. Yerel app konteyneri healthy; `/health`, anonim session ve public explore 200. Normal DB migration sürümü 9; kaynak katalog kayıtları için salt okunur kontrol yapıldı.
- Gerçek iPhone Safari, gerçek Google kurucu ilk girişi ve ücretli Gemini çağrısı yapılmadı. Ücretli AI kullanılmadı.
