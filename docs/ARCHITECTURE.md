# HotCollect mimarisi

## Katmanlar
- `Domain`: DTO'lar, sözleşmeler, validation ve güvenli hata türü.
- `Application`: katalog, matcher, koleksiyon, listeler, istatistik, AI kullanım sınırı, fotoğraf ve doğrulama servisleri.
- `Infrastructure`: Npgsql bağlantı havuzu, parametreli sorgular, additive SQL migration, Gemini HTTP adaptörü, SkiaSharp görsel decoding ve metadata temizleme.
- `Presentation`: `/api/v1` endpoint'leri, authentication/authorization, rate limiting ve global hata işleme.

Tek deploy edilebilir proje içinde klasörlerle ayrım kullanılır. Şu ölçekte MediatR/CQRS bağımlılıkları eklenmedi. HTTP DTO'ları domain entity'lerinin yerine tüm tabloyu istemciden yazma yetkisi vermez. İş kuralları backend'dedir. Scoped servisler DI üzerinden çözülür; I/O işlemleri async ve CancellationToken taşır.

## Katalog sözleşmesi
`public.catalog_variants` HotMigrator'a aittir. 14 Aralık 2026 salt okunur doğrulamasında 8.587 varyant ve 36 adet 1/43 kayıt görüldü. Kaynak gayriresmî diecastDb'dir; Mattel üretici doğrulaması yapılmış gibi sunulmaz. `variant_id` tek kalıcı referanstır. `catalog` JSONB: null/eksik/boş metin ayrımı korunur. Sayfalama, sıralama, filtreleme SQL'dedir. Hiçbir SKU veya başlık bazında birleştirme yapılmaz.

Kullanıcı düzeltme önerileri (`hotcollect.catalog_change_requests`) admin onayından sonra `hotcollect.catalog_corrections` tablosuna yazılır; HotMigrator satırı değişmez. Uygulama katalog okumalarını `hotcollect.catalog_effective` görünümünden yapar (`catalog || patch`), böylece yeniden içe aktarma düzeltmeyi silmez ve bir düzeltme satırı silinerek geri alınabilir. Görünüm JSONB ifade indekslerini kullanamaz; 12 bin satırda filtreli sayım ~25 ms'dir. Yazma ve HotMigrator kontrolleri `public.catalog_variants` üzerinde kalır.

Model kimliğini kaynaktaki adlardan türetmek güvenilir değildir. `hotcollect.vehicle_models` ve `model_variants`, açık üretici doğrulamasıyla admin tarafından oluşturulan model/varyant ilişkilerini tutar. Mevcut 8.587 kayıt otomatik gruplanmaz. Bu nedenle mevcut katalog için dashboard model sayısı **farklı model etiketi** olarak açıklanır; doğrulanmış benzersiz model kimliği sayısı değildir. Kaynak eşleme anahtarı source_repository+source_path+source_id'dir. Admin kaydı `hotcollect-admin/verified-manufacturer` kaynağı, üretici kayıt kimliği ve audit ile ayrılır. İlerideki importer ile otomatik uzlaştırma yoktur.

Kaynak `images` URL'leri DB'de korunur. API görünümünden çıkarılır ve indirilmez. Yeniden kullanım hakkı varsayılmaz. UI yalnız onaylı kullanıcı katkılarını veya SVG silüeti gösterir. API DTO'sundaki çıkarma, DB'deki JSON'u değiştirmez.

## Uygulama tabloları
`migrations/001_hotcollect.sql` ayrı `hotcollect` şemasında kullanıcılar, koleksiyon ana kayıtları, fiziksel kopyalar, özel listeler/üyelikler, fotoğraflar/şikâyetler, analizler/kullanım sayacı, doğrulamalar/geçmiş, bildirimler, audit, doğrulanmış seri kapsamları ve admin model/kaynak kayıtlarını oluşturur. Mevcut tabloya yalnız non-destructive sorgu indeksleri ekler. Katalog verisine FK'ler `ON DELETE RESTRICT` kullanır.

- Koleksiyon `UNIQUE(user_id,variant_id)`. Adet alanı saklanmaz; fiziksel kopyalardan sayılır. Ekleme ve son kopyayı çıkarma aynı kullanıcı/varyant advisory lock'ını kullanır. Kopya güncellemede version kontrolü gerekir.
- Liste üyeliği PK(list_id,variant_id). Liste sahipliği her işlemde denetlenir. İstek listesinden satın alma, kopya ekleme ve listeden çıkarma aynı transaction'dır.
- Hazır listeler kullanıcı ilk oluşturulduğu transaction'da idempotent eklenir. Kullanıcının sildiği liste her istekte yeniden oluşturulmaz.
- Katalog fotoğrafı için partial unique index, varyant başına bir Pending/Processing/Approved kaydı sağlar. Reservation decode/depolama/AI çağrısından önce alınır. 3 dakikayı aşan processing kaydı sonraki katkıda failed olur. Maksimum servis timeout'ı 50 saniyedir.
- Özel fotoğraflar bytea'da; public dosya URL'si yok. Endpoint sahipliği, admin rolü veya aktif katalog onayını kontrol eder. Kişisel koleksiyon ve liste fotoğrafları birbirinden ayrıdır. Kaldırma/izin geri çekme görsel bytes'ını siler, varyant/koleksiyona dokunmaz.
- Yeni fotoğraf katkısı açık kullanıcı araç/paylaşım onayıyla Pending olur; otomatik Gemini çağrısı/yayın yoktur. Yalnız RBAC korumalı admin incelemesi yayımlar. Eski fotoğraf çeşidi düzeltme işlemi hâlâ ayrı AI kontrolünü kullanır; mock/belirsizlik yayımlanmaz. Şikâyet/kaldırma korunur.
- `002_photo_rewards.sql` immutable Hot Point ledger ve pending queue indeksi ekler. Onay+ödül+audit+bildirim tek transaction ve fotoğraf row lock altında çalışır; user/variant ve user/image hash unique tekrar ödülü engeller. Geri çekme puanı silmez. Embedded migrationlar sıralı ve idempotent uygulanır.
- AI çıktısı backend'de kontrol edilir. Matcher puanı olasılık değildir, eşikler henüz kalibre değildir. Maksimum 5 uygun aday, kullanıcı onayı ve Hiçbiri akışı vardır. AI katalog kaydı oluşturamaz.
- Eksik araç bildirimleri `missing_vehicles` ve `missing_vehicle_photos` tablolarındadır (migration 023). Gemini önerisi yalnız yöneticinin isteğiyle yazılır ve hiçbir kaydı değiştirmez; katalog çeşidini yöneticinin onayı oluşturur. Bir aracın ek yayımlanmış fotoğrafları `Gallery` durumundadır, kapak tek `Approved` kaydıdır.
- Oturumsuz sayfaları sunucu üretir (`PublicSite`, `PublicEndpoints`); React ve ayrı bir sunucu gerekmez. Katalogdan bir kez bellek özeti çıkarılır (`PublicCatalog`), değişiklik dakikada bir denetlenir. Rehberler `public_documents` tablosundadır (migration 026). Arama motoruna açık olma kararını yalnız `SeoPolicy` verir. Bkz. [SEO_GUIDE](SEO_GUIDE.md).
- Hot Point harcaması `ai_point_spends` tablosunda kullanım kaydına bağlıdır (migration 024). Bakiye, ödüllerden iade edilmemiş harcamalar çıkarılarak hesaplanır; başarısız Gemini çağrısı puanı geri verir.
- Admin güncellemesi version, transaction, history, audit ve uygulama içi notification ile çalışır. Koleksiyona otomatik ekleme yapılmaz.
- Ek bilgi/fotoğraf aynı talebe `verification_analyses` ilişkisiyle eklenir. Önceki analizler ve görseller sahiplik denetimli olarak korunur; analiz başına tek talep ve talep başına10analiz sınırı vardır. Admin fotoğrafı başka varyanta taşırken hedef reservation ve yeniden fail-closed moderasyon uygulanır; işlem ve sonuç audit'e yazılır.
- Harcamalar yalnız girilen fiyatlardan ve para birimi ayrı hesaplanır. Satın alma tarihi yoksa fiziksel kopyanın eklenme tarihi kullanılır. Seri yüzdesi yalnız `series_scopes.completeness_verified=true` olduğunda gösterilir. Varsayılan doğrulanmış seri yoktur.

## Güvenlik ve işletim
Cookie HttpOnly/SameSite, production Secure; özel header + Origin ile CSRF kontrolü, CSP/nosniff ve özel verilerde no-store uygulanır. Admin rolü sunucu config'indeki kullanıcı kimlikleriyle verilir. Yerel profil geçişi Development ortamında etkinleştirildiğinde yalnız Google tarafından doğrulanmış, yönetici rolü ve özel sahip izni bulunan asıl oturuma açılır; Compose portu yalnız 127.0.0.1'e bağlıdır. Çok kullanıcılı/production ortamında Development modu kullanılmaz.

Oturum 7 gün kullanılmazsa, her durumda girişten 30 gün sonra kapanır. Web çerezi kalıcıdır (`IsPersistent`), yani tarayıcıyı kapatmak oturumu bitirmez. `AllowedHosts` dışındaki Host başlığı 400 alır; uygulama yeni bir alan adıyla sunulacaksa adı bu ayara ekleyin. Tüm API istekleri hesap başına, oturumsuzlarda IP başına sınırlanır (`RateLimits__UserPerMinute`, `RateLimits__AnonymousPerMinute`, aynı anda yazma için `RateLimits__ConcurrentWrites`); topluluk ve tarama sınırları ayrıca geçerlidir. Development dışında HSTS gönderilir. CSP `data:` fontları engellediği için Vite font dosyalarını CSS içine gömmez.

**Oturumlar (`UserSessions`, migration 018):** Web çerezi rastgele bir oturum anahtarı taşır; sunucu yalnız SHA-256 özetini `web_sessions` tablosunda tutar ve her `/api` isteğinde satırı arar. Mobil oturumlar `mobile_sessions` tablosundadır. Kullanıcı Ayarlarım > Açık oturumlar bölümünden ikisini de görür ve kapatır; kapatma sonraki istekte geçerlidir. Kaydı olmayan eski çerezler kabul edilmez. Cihaz adı tarayıcı ve sistem adından üretilir; IP ve tam user agent saklanmaz.

**Oturum anahtarları (`KeyProtection`):** `/data/keys` dosyaları `DataProtection__KeySecret` ile AES-256-GCM şifrelenir. Önceden şifresiz yazılmış dosyalar açılışta yerinde şifrelenir. Gizli değer kaybolursa kayıt kaybı olmaz, herkes yeniden giriş yapar. Production bu değer olmadan başlamaz; Development yalnız uyarı yazar.

**DB rolleri (`DatabaseSetup`):** Compose önce tek seferlik `migrate` adımını (`--migrate`) sahip bağlantısıyla (`ConnectionStrings__Migrations`) çalıştırır; migration'ları uygular ve uygulama rolünün yetkilerini yeniden yazar. Çalışan uygulama yalnız `hotcollect_app` rolünü bilir: katalogda okuma ve ekleme, geçmiş/ödül tablolarında yalnız ekleme, silme ise yalnız `Deletable` listesindeki tablolarda. Şema değiştiremez. Yeni bir özellik bir tablodan satır silecekse tabloyu bu listeye ekleyin.

**Fotoğraf alanı (`PhotoStorage`):** Hesap başına varsayılan 200 MB (`Photos__UserQuotaMb`). Kişisel fotoğraflar, incelemedeki katkılar ve topluluk fotoğrafları sayılır; yayımlanan katalog fotoğrafları sayılmaz. Başarısız taramaların fotoğrafları saklanmaz.

Bilinen açık işler: tamamlanmış tarama fotoğrafları için otomatik saklama süresi yoktur (günlük tarama sınırı büyümeyi yavaşlatır).

Admin rolü ayrıca `Authentication__AdminEmails` izin listesiyle verilebilir: `GoogleAdminAuthorization`, yalnız Google OAuth backchannel yanıtındaki doğrulanmış e-postayı, mapped e-postayla ve Google subject ile eşleştirir. İstemci e-postası/rolü kabul edilmez. Başarılı admin callback `/#admin` açar. İzin listeleri kaynakta kişisel veri tutmaz; özel config'dedir. Rol değişiklikleri yeniden Google oturum açıldığında uygulanır. Admin talepleri status ile SQL'de filtrelenir; `/admin/verifications/options` yalnız yöneticiye açık hafif ilişkilendirme adaylarını sunar. Açık ilişkilendirme kayıtları/varyantları birleştirmez.

Yeni görsellerde imza+MIME doğrulaması, 4 MB/adet, 20 MP üst sınır, minimum160px, tam decoding, yön düzeltme, maksimum1600px ve metadata içermeyen yeniden JPEG encoding uygulanır. Dosya adı kullanıcıdan alınmaz. EXIF/GPS saklanmaz. HEIC kabul edilmez; istemcide güvenli dönüştürülmüş JPEG/PNG/WebP gerekir. Backend toplam istek sınırı14MB; dört büyük görseli aynı anda yüklemek bu sınırı aşabilir.

AI API key sadece sunucuda header üzerinden gönderilir. Fotoğraf, key, connection string ve provider ham yanıtı loglanmaz. Model/token/süre logu ve `HotCollect.AI` Meter ölçümleri vardır. OpenTelemetry exporter/cost dashboard henüz bağlı değildir. Retry sayısı sıfırdır: belirsiz ağ hatasında ikinci ücretli inference otomatik tetiklenmez. Kullanıcı/gün sınırı DB'de, kısa rate limit process belleğindedir. Çok replikalı dağıtımda ortak kısa süreli rate limit gerekir.

Production öncesi: OAuth gerçek hesap testi, HTTPS/proxy, yedek/geri yükleme denemesi, Gemini Paid Tier/veri işleme incelemesi, izinli gerçek görsellerle doğruluk ve moderasyon benchmark'ı, matcher kalibrasyonu, gerçek cihaz kamera testleri ve erişilebilirlik denetimi gerekir.

Mobil uygulama aynı Google web istemcisini kullanır. `MobileAuth` doğrulanmış kimliği tek kullanımlık PKCE koduna, sonra sunucudan silinebilen bearer oturumuna çevirir; web cookie'si değişmez. Migration 017 yalnız `mobile_auth_codes` ve `mobile_sessions` tablolarını ekler, kod/token SHA-256 özetiyle, kimlik bileti Data Protection ile şifreli saklanır. Ayrıntı: [MOBILE_ARCHITECTURE](MOBILE_ARCHITECTURE.md).

**Üyelik (migration 022):** `MembershipService` planı her istekte `subscriptions` ve yönetici kayıtlarından hesaplar, 5 ömürlük hakkı kullanıcı kilidi altında `ai_usage` ve `ai_refunds` ile sayar. `PaymentService` sağlayıcıları doğrular ve saatlik `SubscriptionUpkeep` görevini yürütür. `SettingsService` fiyat, reklam ve ödeme ayarlarını sürüm denetimiyle `app_settings` tablosunda tutar; gizli anahtarlar yazılmadan önce şifrelenir. `usage_days` kullanılan günleri, `ad_stats` günlük reklam toplamlarını tutar. Ayrıntı: [MEMBERSHIP](MEMBERSHIP.md).

**Gelir altyapısı (migration 025):** `Deployment` çalışılan ortamı dağıtım ayarından okur. `AdPolicy` gerçek reklama tek yerde karar verir ve eksik her koşulda kapalı kalır. `SiteService` oturumsuz `/config` yanıtını, izne bağlı sayfa güvenlik kuralını ve teşhisi üretir. `CreditService` ek hak ve puan hareketlerini yalnız ekleme alan `balance_entries` tablosuna, kullanıcı kilidi altında yazar. Ayrıntı: [MONETIZATION_GUIDELINE](MONETIZATION_GUIDELINE.md).

## Yayın öncesi ek kontroller

Katalog kapsamını ve model kimliklerini üretici belgeleriyle doğrulayın. Gerçek cihazlarda kamera, yön değişimi, klavye, ekran okuyucu ve kontrastı sınayın. İzinli örneklerde tanıma ve moderasyon doğruluğunu ölçüp eşleştirme eşiklerini ayarlayın. Büyük koleksiyonlarda bellek, sayfalama, dağıtık hız sınırı ve maliyetleri izleyin. Kişisel verilerin silinmesi, saklama süreleri, şifreli yedekler ve geri yükleme tatbikatını tamamlayın.

## HotMigrator görsel eşlemesi

LocalImages, bağlanan photos.sqlite ve varsa WAL dosyasını geçici dizine kopyalar. Linux süreci, Windows üzerinde indiricinin açık tuttuğu SQLite veritabanına doğrudan bağlanmaz. Geçici kopya bütünlük kontrolünden geçerse links ve photos tabloları URL ile birleştirilir. Her variant_id için position sırasındaki ilk hatasız, hazır SHA-256 yolu belleğe alınır. Hatalı kopyalarda son geçerli eşleme korunur. Bu okuma kullanıcı kayıtları oluşturmaz. Sabit router üzerinden yönlendirme izlenmeden, en çok 12 MiB ve 5 saniye sınırıyla WebP alınır. Başarılı yanıt tarayıcıda özel olarak bir saat önbelleğe alınabilir.


## Sosyal profil ayrımı
`GarageService` mevcut profil kimliği, alias, keşif ve sosyal ilişkileri korur. `ProfileService` çoklu garaj, seçilmiş envanter üyeliği, profil ve takip dizini sınırlarını yönetir. `CommunityContentService` ortak konu/paylaşım, görsel, beğeni ve insan moderasyon servisidir. Migration 012 yalnız hotcollect şemasını genişletir; catalogue_variants değişmez. Eski public araç sorgularını public_collection_items view seçilmiş açık garaj üyeliklerine sınırlar. Ayrıntılar [topluluk](COMMUNITY_IMPLEMENTATION.md) ve [API](API.md).

Hesap yaşam döngüsü migration 013: Inactive veri korur; AccountAppealDecisionInput ile kabul/ret kararı ve erişim değişikliği AccessService içinde atomiktir. Önceki metin yanıtı hesabı açmış sayılmaz. Public görünürlük sorguları yalnız Active hesapları sunmaya devam eder. Eski Deleted kayıtların yeniden açılması açık admin kararı ister ve silinen verileri geri yüklemez.
