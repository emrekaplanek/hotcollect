# HotCollect proje yönergeleri

- Kullanıcıyla Türkçe iletişim kurun. Önce `git status` ve ilgili değişiklikleri inceleyin; kullanıcı çalışmalarını koruyun.
- Stack: .NET10 minimal API, React19/Vite, PostgreSQL17/Npgsql. Docker Compose uygulaması3000, mevcut HotMigrator DB54329. Yeni bilgisayara kurulum, veri taşıma, Google girişi, CDN ve testler için tek kaynak [README](README.md). Önce bu rehberi izleyin.
- Backend `Domain/Application/Infrastructure/Presentation` klasörlerinde; iş kuralları Application servislerinde. DI, async I/O, CancellationToken, parametreli SQL ve ownership zorunlu. Gereksiz MediatR/abstraction eklemeyin.
- Katalog `public.catalog_variants` HotMigrator'a aittir. Permanent `variant_id` referans alınır; SKU/model/renge göre birleştirmeyin. JSON null/eksik/boş değer ayrımını ve1/43 ölçeği koruyun. Kaynak görsel haklarını varsaymayın.
- İstatistik drilldown: `collectionFilters.js` URL/etiketleri, `CollectionQuery` backend filtreleri. Fiziksel kopya filtreleri aynı instance üzerinde eşleşir; UI’da kaldırılabilir. [API](docs/API.md).
- Yeni tablolar `hotcollect` şemasında, additive embedded SQL `migrations/`. Koleksiyon user+variant unique; adet fiziksel kopya sayısıdır. Liste üyelikleri unique. Transaction/concurrency ve RBAC backend'de garanti edilir.
Eski yerel kayıtları silmeyin veya otomatik aktarmayın.
- Frontend yeni ekranlar `client/src/screens`; [UI_UX](docs/UI_UX.md), `tokens.css`, `garage.css` korunmalı. Mobile-first,44px hedef, safe area, tema, reduced-motion, erişilebilir dialog; lazy routes/server pagination kullanın.
- Tarama illüstrasyonları `ScanArtwork.jsx` ve `client/src/assets/scan/` altındadır; `userasset/` orijinallerini koruyun. Bunları katalog fotoğrafı/AI sonucu olarak sunmayın veya kamera pikseline eklemeyin.
- Kartonetli tarama `CardedScan.jsx` / `ocr/` ile tarayıcıda OCR yapar; mevcut katalog API'sinin `ocrSku`/`ocrModel` aramasında aday yoksa izinle tek Gemini çağrısı kullanır. Kartonetsiz akışı/promptu koruyun. OCR asset paketlemesi `client/ocr-assets.js`; akış ve test sınırları [UI_UX](docs/UI_UX.md).
- Giriş yapılmamış `/` landing page'dir (`client/src/landing`). Google girişi sağ üstte; ürün tanıtımında mock AI sonuçlarını gerçek gibi sunmayın. Public anchor'ları hash router'dan ayırın; özel API erişimi eklemeyin.
- Fotoğraf katkısı açık araç doğrulaması+paylaşım izniyle Pending; admin onayında yayın ve tek transaction ile1Hot Point. `photo_rewards` aynı kullanıcı/varyant veya görsele tekrar puanı engeller; [API](docs/API.md).
- Gemini yalnız backend; mock açıkça etiketli, mock/eksik/belirsiz moderasyon yayımlanamaz. AI katalog kaydı oluşturamaz. Fotoğraf metadata'sını silin; kişisel verileri/key/connection string loglamayın.
- `AccessService` güncel DB izin/durumunu her API isteğinde kontrol eder; cookie rolleri yeterli değildir. Kurucu private `Authentication__OwnerAdminEmail` ve doğrulanmış Google kimliğiyle pinlenir, yönetilemez/silinemez. Admin ataması yalnız Owner; eski grant tekrar bootstrap edilmez. [Topluluk/erişim](docs/COMMUNITY_IMPLEMENTATION.md).
- `GarageService` public UUID/ayrı DTO kullanır; garaj/listeler varsayılan özel. Topluluk metni insan onayı ve sürüm kontrolü gerektirir; social oy Hot Point değildir. Katalog fotoğrafı yalnız aktif izinli Approved katkıdır, CDN hakkı varsayılmaz.
- Secret/.env/kişisel veri/artifacts commit etmeyin. Göreli yollar/environment kullanın. Normal bağlantıyı test DB'ye yönlendirmeyin; entegrasyon testleri yalnız `hotmigrator_test`.
- Çalıştırma komutu veya şema değişirse README ve belgeleri güncelleyin. Yapılandırılmamış/gerçek cihaz/canlı AI kontrollerini başarılı bildirmeyin.
- Mimari/veri: [ARCHITECTURE](docs/ARCHITECTURE.md). Endpoint'ler: [API](docs/API.md). Saklama/izin sınırları: [PRIVACY](docs/PRIVACY.md). Bu dosyayı kısa ve güncel tutun.
