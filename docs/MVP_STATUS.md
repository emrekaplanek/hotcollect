# HotCollect MVP teslimat ve gereksinim raporu

Tarih:14Aralık2026. Bu repo üzerinde geliştirme yapıldı, Docker ile çalıştırıldı; yalnız analiz/öneri teslimi değildir. Uygulama **yerel geliştirme MVP'sidir; tüm master-prompt kabul kriterleri tamamlanmış veya production-ready değildir**. Özellikle gerçek Gemini doğruluğu, üretici doğrulamalı tüm model kimlikleri, katalog kapsamı/görsel hakları ve gerçek cihaz kabulü dış kanıt gerektirir.

## Önceden bulunan ve korunanlar

.NET10 minimal API, React19/Vite, SQLite JSON garaj, optimistic version kontrolü, Google OAuth adaptörü (kapalı), tarayıcı demosu, serbest metin araç düzenleme, liste/arama, alış tutarları, CSV/XLSX/JSON dışa aktarma/geri yükleme. Kaynakta test10adetti. Eski `main.jsx`, içerik kaybetmeden `LegacyApp.jsx` olarak ayrıldı; `?legacy=1` ve aynı localStorage anahtarlarıyla erişilir. `GarageStore`, `Models`, `Spreadsheet` ve uyumluluk endpoint'leri korundu. Git çalışma ağacı başlangıçta temizdi.

## Gereksinim karşılaştırması

Implemented: belirtilen davranış kodda var ve ilgili yerel kontrol uygulanmıştır. Partially Implemented: davranışın bir bölümü var, kalan sınır açıklanmıştır. Requires Refactoring: eski yapı yeni modelin garantilerini sağlamaz. Not Implemented: yok veya kapsam dışı. Gerçek sağlayıcı/donanım bağımlılıkları yerel test başarısı sayılmaz.

| Gereksinim | Başlangıç | Teslimat | Kanıt / kalan sınır |
|---|---|---|---|
|1 .NET/React responsive web|Implemented|Implemented|Native uygulama yok|
|2 mevcut kod/DB analizi ve koruma|Not Implemented|Implemented|ARCHITECTURE, salt okunur şema/edge fixture incelemesi|
|3 katmanlar, DI, validation, global hata|Partially Implemented|Implemented|Domain/Application/Infrastructure/Presentation; minimal servisler, MediatR gereksiz|
|3 async, CancellationToken, log, indeks|Partially Implemented|Implemented|Yeni PostgreSQL I/O async; eski SQLite uyumluluk kodu senkron korunur|
|3 authentication, RBAC|Partially Implemented|Partially Implemented|Backend rol ve cookie denetimi var; gerçek Google OAuth bu ortamda doğrulanmadı|
|4 mevcut PostgreSQL JSONB kataloğu|Not Implemented|Implemented|8.587 kayıt; permanent variant_id; SKU unique varsayımı yok|
|4 ayrı model/varyant kimliği|Requires Refactoring|Partially Implemented|Admin için vehicle_models/model_variants var; mevcut kaynak varyantlarının model kimliği üretici kanıtıyla eşlenmeli|
|4 null/eksik/boş, seri numaraları,1/43|Not Implemented|Implemented|CFH97_1/2,HYX26_1,HWT05_1 fixture testleri|
|4 katalog silme/kullanıcı veri ayrımı|Not Implemented|Implemented|RESTRICT FK; hiçbir katalog snapshot'ı koleksiyonda tutulmaz|
|4 scraper/worker|Not Implemented|Not Implemented|İstenen kapsam dışında, geliştirilmedi|
|5 Gemini sadece backend/secrets/config|Partially Implemented|Implemented|Key header/env, model ayarı, üretim kapısı|
|5 structured extraction + moderation|Partially Implemented|Partially Implemented|Şemalı JSON ve backend validation var; canlı API doğruluk/moderasyon benchmark'ı yok|
|5 mock/timeout/429/invalid response|Partially Implemented|Implemented|Açık mock, fail-closed, offline HTTP handler testleri|
|5 limit/dedup/token/süre/maliyet|Partially Implemented|Partially Implemented|DB son24saat quota, dakika limiter, hash dedup, Meter/log; maliyet exporter/dashboard yok|
|6 kartonetli/kartonetsiz fotoğraf akışı|Partially Implemented|Partially Implemented|ScanType ve farklı prompt, kamera/galeri var; gerçek araç görsellerinde başarı ölçülmedi|
|7 ayrı açıklanabilir matcher,5aday|Not Implemented|Partially Implemented|Puan/reasons/config ve5aday sınırı; gerçek test kümesiyle ağırlık/eşik kalibrasyonu yok; kaynakta tampos bulunmuyor|
|8 sonuç/alternatif/Hiçbiri/aksiyon|Partially Implemented|Implemented|Kullanıcı fotoğrafı+adaylar; kullanıcı onayı; koleksiyon/liste/talep|
|9 mükerrer+concurrency|Requires Refactoring|Implemented|DB unique, advisory transaction lock ve eşzamanlı entegrasyon testleri|
|10 katalog arama/filtre/sıralama/pagination|Not Implemented|Implemented|SQL tarafında,24'lü sayfa, debounce300ms; kaynaktaki segment kategori olarak gösterilir|
|11 tek ana kayıt+fiziksel kopyalar|Requires Refactoring|Implemented|Ayrı instance, kondisyon/ambalaj/tarih/fiyat/not/fotoğraf; quantity count'tur|
|11 eski serbest metinleri taşıma|Requires Refactoring|Requires Refactoring|Otomatik tahmini eşleme yapılmadı; eski veriler erişilebilir ve korunur|
|12 hazır/özel listeler ve sahiplik|Partially Implemented|Implemented|3hazır liste ilk user transaction'da; rename/delete/description/üyelik|
|12 wishlist satın alma aktarımı|Not Implemented|Implemented|Atomic transaction; başarısızlıkta listede kalır; addCopy açık seçim|
|13 katalog/kişisel fotoğraf ayrımı|Partially Implemented|Implemented|Sahiplikli DB storage; kişisel > onaylı katalog > SVG|
|14 açık izin+tek aktif fotoğraf/reservation|Not Implemented|Implemented|Partial unique index; decode/AI'den önce reservation; geri çekme ve yeniden açılma|
|15 dosya güvenliği/metadata temizliği|Partially Implemented|Implemented|İmza+MIME+Skia decode,20MP/4MB, iki eşzamanlı decoder, metadata'sız JPEG|
|15 gerçek görsel moderasyon doğruluğu|Not Implemented|Partially Implemented|Fail-closed kurallar ve fake provider testleri var; gerçek etiketli test kümesi yok|
|16 şikâyet ve kaldırma|Not Implemented|Implemented|Unique photo/user şikâyet+rate limit, admin kaldırma/audit|
|17 doğrulama kuyruğu+analiz/geçmiş|Not Implemented|Implemented|AI suggestions/matcher ayrımı, sahiplik, ek analizler, tüm talep statüleri|
|17 talepleri açıkça ilişkilendirme|Not Implemented|Implemented|Arama/seçici, backend kontrolü, audit ve açık ilişkilendirme var; otomatik birleştirme yok|
|18 admin paneli/RBAC/audit|Not Implemented|Implemented|Talep arama/eşleştirme/ek bilgi/reddetme; şikâyet; kaldırma; fotoğrafı yeniden moderasyonla taşıma|
|18 güvenilir üretici kaydı oluşturma|Not Implemented|Partially Implemented|Model/varyant formu+source/evidence/audit/unique kontroller; gerçek üretici belgesiyle operasyon henüz denenmedi|
|19 bildirimler/talep durumu|Not Implemented|Implemented|Admin transaction bildirim üretir; UI read/detail/araç bağlantısı; otomatik koleksiyon eklenmez|
|20 istatistikler|Partially Implemented|Partially Implemented|Backend KPI/6grafik, alış tarihi fallback, para birimleri ayrı; gerçek model kimlikleri yerine kaynak model etiketi sayılır|
|21 seri tamamlama|Not Implemented|Partially Implemented|Doğrulanmış kapsam kontrolü ve eksik/var araç drilldown var; hiçbir gerçek seri eksiksiz olarak doğrulanmadı|
|22 responsive frontend/UX|Partially Implemented|Partially Implemented|Ana modüller, theme, loading/error/empty, dialog; tam WCAG denetimi ve cihaz kabulü bekliyor|
|23 ownership/secret/özel fotoğraf|Partially Implemented|Implemented|IDOR/RBAC testleri, CSP/CSRF/cookie, private storage, ayrı açık izin|
|23 saklama/silme politikası|Not Implemented|Partially Implemented|PRIVACY taslağı, anında izin geri çekme/bytes silme; zamanlanmış expiry ve hesap silme UI/job yok|
|24 performans/maliyet|Partially Implemented|Partially Implemented|Sayfalama/index/quota/no retry/no public cross-user cache; yük testi ve distributed kısa limiter yok|
|25 unit/integration/frontend testleri|Partially Implemented|Partially Implemented|Yerel otomasyon var; tüm alt senaryolar ve gerçek AI/donanım matrisi tamamlanmadı|
|26 kapsam dışı özellikler|Not Implemented|Not Implemented|Piyasa değeri/marketplace/ödeme/native/scraper eklenmedi; eski kullanılmayan valuation helper korunur|
|27 bağımlılığa göre geliştirme|Not Implemented|Implemented|DB sözleşmesi→koleksiyon/listeler→katalog→AI/fotoğraf→admin/istatistik→test/Docker|
|28 README/teslimat/config|Partially Implemented|Implemented|README,API,ARCHITECTURE,UI_UX,PRIVACY ve bu rapor|
|29 koruma ve sürdürülebilirlik|Partially Implemented|Partially Implemented|Additive schema, eskinin korunması; production öncesi kalanlar aşağıda|
|30 kısa AGENTS ve referanslar|Partially Implemented|Implemented|AGENTS güncellendi|

## Frontend31 kabul matrisi

| Alt gereksinim | Durum | Not |
|---|---|---|
|31.1 mobile-first|Implemented|320/390/768/1440px emülasyon; gerçek cihaz ayrıca gerekir|
|31.2 sportif renk/kimlik|Implemented|Antrasit/kırık beyaz/turuncu, özel altın rozet|
|31.3 açık/koyu/sistem tema|Implemented|OS ilk tercih, localStorage, Profil seçimi|
|31.4 tipografi/ortak bileşen|Implemented|Sistem sans, VehicleCard/Modal/Empty/Pager/Skeleton/InstanceForm|
|31.5 mobil alt nav|Implemented|5sekme, orta turuncu tarama, safe area, kamera fullscreen|
|31.6 desktop nav|Implemented|Sidebar ve admin görünürlüğü|
|31.7 kişisel vitrin|Partially Implemented|KPI/son araçlar/seri/istek listesi/keşfet; yenilik yalnız yayın yılı sıralaması, gerçek yeni çıkış feed'i yok|
|31.8 araç kartları|Implemented|Kaynak görsel hakkı yoksa placeholder; sahiplik/nadirlik metni|
|31.9 katalog|Implemented|Mobil filter sheet, aktif chips, server-side query/pagination|
|31.10 koleksiyon|Implemented|Kart/kompakt tablo, kopya detayları, kişisel fotoğraf önceliği|
|31.11 tarama türü|Implemented|Carded/Loose görsel seçim ve açık backend parametresi|
|31.12 teknik rehber|Implemented|Özgün hafif SVG wireframe/grid/hizalama çizgileri|
|31.13 carded rehberi|Partially Implemented|Üstten telefon/paralel ve doğru/yanlış çizimleri var; her hata türü için ayrı illüstrasyon yok|
|31.14 loose/ek açılar|Partially Implemented|45° çizim, ek açı adları; tüm ek açılar için ayrı özgün SVG henüz yok|
|31.15 ghost overlay/kamera|Implemented|DOM overlay ve temiz video canvas ayrı; kontrol/capture/galeri; capability varsa torch/flip|
|31.16 browser uyumu|Partially Implemented|MediaDevices/fallback/stop/error kodu ve Chrome sentetik test; iOS/Android fiziksel test yapılmadı|
|31.17 ilk rehber|Implemented|Her tür için ayrı tercih; yardım ile tekrar açılır|
|31.18 galeri düzenleme|Implemented|Önizleme,60–100% merkezden kırpma,90° döndürme, kaldırma/değiştirme; HEIC reddedilir, dönüştürülmüş dosya gerekir|
|31.19 kalite kontrolü|Partially Implemented|Dosya/decode/boyut kesin kontrol; çözünürlük/parlaklık yaklaşık uyarı. Blur/kadraj/yansıma algoritması yok|
|31.20 analiz deneyimi|Implemented|Tarama çizgisi/gerçek tek isteğin sürmesi; sahte yüzde yok; aşama stream'i yok|
|31.21 sonuç|Implemented|Kullanıcı fotoğrafı, katalog adayları/ayrım, puan/reasons, Hiçbiri ve talepler|
|31.22 micro interaction|Partially Implemented|Toast/hover/geçiş/reduced-motion; ayrı nadir araç kutlama animasyonu yok|
|31.23 empty/error states|Implemented|Garaj/listeler/arama/bildirim/talep durumları|
|31.24 erişilebilirlik/performance|Partially Implemented|Label/focus trap44px/lazy/pagination/code split; tam AA audit yapılmadı, tüm ölçüler token'a taşınmadı|
|31.25 frontend testler|Partially Implemented|Chrome desktop/mobile otomasyonu; gerçek Safari/Chrome cihaz testi yok|
|31.26 dokümantasyon|Implemented|UI_UX ve AGENTS referansı|

## Entity ve migration değişiklikleri

Yeni model/varyant ilişkisi `vehicle_models`,`model_variants`; kaynak `catalog_variants` satırları aynı kalıcı kimliklerle korunur. Uygulama entity'leri: `users`, `collection_items`, `instances`, `lists`, `list_items`, `photos`, `photo_reports`, `analyses`, `ai_usage`, `verifications`, `verification_analyses`, `verification_history`, `notifications`, `audit`, `series_scopes`, `catalog_provenance`.

`001_hotcollect.sql`: additive hotcollect şeması; FK/unique/check/index'ler, `public.catalog_variants` JSONB expression indeksleri; transaction/advisory startup lock. Migration komutları README'dedir. destructive down migration yok. Uygulama tabloları normal `hotmigrator` DB'de; testler ayrı `hotmigrator_test` DB'de. DB parolası .env/private; Git'e alınmadı.

Yeni API'ler ve payload'lar [API.md](API.md); yeni ekranlar: Home/Catalog/Detail/Scan/Collection/Lists/Stats/Requests/Notifications/Profile/Admin. `App.jsx` yalnız shell/session/context; screens lazy. C# endpoint içi eski harici tanıma mantığı yeni akışta analyzer+matcher servislerine ayrıldı; SQLite uyumluluğu ayrı kaldı.

## Test ve build kanıtı

Son tamamlanan doğrulama:

| Kontrol | Sonuç |
|---|---|
| `python3 scripts/test-postgres.py` (.NET10 SDK ile) | **55 geçti,0 başarısız,0 skipped**; ayrı hotmigrator_test üzerinde |
| `npm --prefix client run test:e2e` | **24 geçti**; mevcut garaj/Google/admin akışları ve public landing page, masaüstü Chrome/mobil Chrome emülasyonu |
| `dotnet build HotCollect.slnx -c Release --no-restore` | **Başarılı;0 hata,0 uyarı** |
| `npm --prefix client run build` | **Başarılı**; route bazında parçalar oluşturuldu |
| Docker multi-stage Release publish | **Başarılı** |
| Konteyner + `/health` | **healthy / HTTP200** |
| Katalog koruma kontrolü | **8.587 varyant,36 adet1/43; kaynak fixture kimlikleri korunuyor** |
| `git diff --check` | **Başarılı** |

Backend test sonucu `artifacts/tests/hotcollect.trx`, frontend sonuçları `artifacts/frontend-results.json`, başarısız test trace'leri ve ekran görüntüleri Git'e alınmaz.

- Önceki10API testi korundu.
- Yeni testler: gerçek test PostgreSQL üzerinde source edge kayıtları, server pagination/filtre, duplicate ve concurrent collection, farklı fiziksel kopyalar, listede ownership/idempotency, transaction rollback, para birimleri, boş istatistik, kullanıcı onayı/dedup, talep+admin+notification/audit, kişisel fotoğraf izolasyonu ve concurrent katkı, izin geri çekme/yeniden açılma, ek bilgi; offline Gemini HTTP429/500/timeout/bozuk-eksikJSON/prompt ayrımı/mock production engeli; metadata silme/MIME/çözünürlük.
- Browser testleri: tema/responsive/navigasyon/katalog/detail/liste CRUD/Carded-Loose rehberleri/galeri kırpma-döndürme/mock talep/permission fallback; sentetik kamera temiz snapshot ve stream stop; koleksiyon kopyası formundan ekle/çıkar.
- İzinli gerçek araç fotoğraf kümesi yok: packaged/loose doğruluk, gerçek moderation kategorileri, birebir varyant başarısı ve score calibration **doğrulanmadı**.
- İlk Docker testinde `/data/keys` izni başarısızdı; volume sahibi ve Dockerfile düzeltildi. İlk ek browser testlerindeki seçici ve init-script zamanlamaları düzeltildi; önceki başarısız koşular başarı olarak sayılmaz.

## Herkese açık landing page

Oturum açılmamış ana sayfa ürün tanıtımı olarak uygulandı: sağ üst Google/yerel giriş alanı, özgün SVG otomobil hero'su, katalog/fiziksel kopyalar/listeler/istatistik özellikleri, fotoğrafla keşif anlatımı,3adım, gizlilik özeti ve FAQ. Dark/light ve320/390/768/1440px kontrolleri var. Public bölümler native anchor ile çalışır; özel koleksiyon verisi istenmez. Görsel tanımanın bu ortamda mock olması açıkça belirtilir; sahte kullanıcı sayıları veya üretici fotoğrafları kullanılmaz. Mevcut giriş sonrası uygulama ve eski yerel kayıt erişimi korunur. Tasarım standartları UI_UX dosyasında, landing kaynakları client/src/landing altındadır.

## Google admin takip geliştirmesi

Yönetici e-posta izin listesi yalnız private config'de tutulur. Google backchannel'den gelen doğrulanmış e-posta ve subject kontrolü sonrası Admin rolü ve `/#admin` açılışı uygulanır. Sahte istemci e-postası, doğrulanmamış adres ve farklı subject testlerinde yetki verilmez. Sentetik tam OAuth callback/cookie testleri gerçek Google hesabıyla giriş kanıtı değildir; OAuth JSON bağlandı; gerçek kullanıcının Google giriş adımı henüz tamamlanmadı.

Admin paneline durum filtreleme, hafif sunucu aramalı ilişkili talep seçicisi ve anlaşılır seçilen varyant bilgileri eklendi. Backend stale-write/self-link/eksik hedef ve rol kontrollerini korur. Admin paneli güncelleme/bildirim akışı ve normal kullanıcı403 davranışı masaüstü ve mobil Chrome'da kontrol edildi. Google/admin odaklı4browser testi geçti; önceki14senaryonun sonuçları yukarıdaki ana koşuya aittir.

## Production öncesi açık işler

Google OAuth takip güncellemesi: sağlanan Web application JSON dosyası ve callback adresi doğrulandı; Client ID/Secret özel0600 `.env` dosyasına aktarıldı. Dosya Git ve Docker build context kapsamı dışındadır. Docker güncellendi; `/api/v1/session` google=true, `/auth/google` HTTP302→accounts.google.com ve callback=http://localhost:3000/signin-google doğrulandı. Gerçek kullanıcının Google ekranındaki girişi henüz tamamlanmadı; admin rolü sentetik provider/callback testleriyle doğrulanmıştır. Gemini yapılandırması bu işlemden bağımsızdır.

1. Gemini API key + seçilen Flash/Flash-Lite modelinin mevcut erişimini doğrula; gerçek kişisel veri içermeyen izinli görsellerde ayrı recognition/moderation benchmark'ı ve matcher eşik/ağırlık kalibrasyonu yap. Model seçimi henüz ölçüme dayalı değildir.
2. Google OAuth gerçek callback/session/admin subject eşlemesini doğrula; Development login kapat; HTTPS/reverse proxy ve en az yetkili DB rolü ayırımı kur. Yerel .env'i production secret store'a taşı.
3. Üretici doğrulamalı model kimliği eşlemesi, katalog kapsamı ve seri completeness evidence oluştur. İzinli fotoğraf arşivi olmadan kaynak URL'lerini açma. Mevcut gayriresmî kaynak etiketlerini üretici doğrulanmış gibi sunma.
4. Saklama/süre dolumu job'ı, hesap ve ilişkili kişisel veri silme akışı, yedek saklama/şifreleme politikası ve geri yükleme tatbikatı tamamla. Gizlilik/veri işleme belgelerini production için incele.
5. Gerçek iOS Safari/Android Chrome kamera/izin/torch/flip/orientation/safe area ve klavye/ekran okuyucu/kontrast denetimi yap. Tam WCAG2.2AA uygunluğu iddia edilmez.
6. Yük/bellek ve büyük koleksiyon testleri, distributed rate limiter, metrik exporter/maliyet görünümü, uzun admin/photo/notification listeleri için tam pagination ekle. Fotoğrafların DB bytea storage'ı MVP içindir; büyüdüğünde erişim kontrollü object storage'a taşı.
7. Kalan UX: tüm ek açılara özel SVG, katalog model identity kürasyon ekranı, daha kapsamlı kişisel filtreler ve tüm ölçüleri token'a taşıma. Eski garaj→gerçek varyant onaylı aktarım ekranı ayrı iş olarak ele alınmalı.
