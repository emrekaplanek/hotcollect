# HotCollect proje yönergeleri

- Kullanıcıyla Türkçe iletişim kurun. Önce `git status` ve ilgili değişiklikleri inceleyin; kullanıcı çalışmalarını koruyun.
- Stack: .NET10 minimal API, React19/Vite, PostgreSQL17/Npgsql. Docker Compose uygulaması3000, mevcut HotMigrator DB54329. [README](README.md) kurulum/test/migration kaynağıdır.
- Backend `Domain/Application/Infrastructure/Presentation` klasörlerinde; iş kuralları Application servislerinde. DI, async I/O, CancellationToken, parametreli SQL ve ownership zorunlu. Gereksiz MediatR/abstraction eklemeyin.
- Katalog `public.catalog_variants` HotMigrator'a aittir. Permanent `variant_id` referans alınır; SKU/model/renge göre birleştirmeyin. JSON null/eksik/boş değer ayrımını ve1/43 ölçeği koruyun. Kaynak görsel haklarını varsaymayın.
- Yeni tablolar `hotcollect` şemasında, additive embedded SQL `migrations/`. Koleksiyon user+variant unique; adet fiziksel kopya sayısıdır. Liste üyelikleri unique. Transaction/concurrency ve RBAC backend'de garanti edilir.
- Eski SQLite `GarageStore` ve tarayıcı demosu `LegacyApp.jsx` / `?legacy=1` ile korunur. Otomatik aktarım veya silme yapmayın.
- Frontend yeni ekranlar `client/src/screens`; [UI_UX](docs/UI_UX.md), `tokens.css`, `garage.css` korunmalı. Mobile-first,44px hedef, safe area, tema, reduced-motion, erişilebilir dialog; lazy routes/server pagination kullanın.
- Tarama illüstrasyonları `ScanArtwork.jsx` ve `client/src/assets/scan/` altındadır; `userasset/` orijinallerini koruyun. Bunları katalog fotoğrafı/AI sonucu olarak sunmayın veya kamera pikseline eklemeyin.
- Giriş yapılmamış `/` landing page'dir (`client/src/landing`). Google/yerel giriş sağ üstte; ürün tanıtımında mock AI sonuçlarını gerçek gibi sunmayın. Public anchor'ları hash router'dan ayırın; özel API erişimi eklemeyin.
- Gemini yalnız backend; mock açıkça etiketli, mock/eksik/belirsiz moderasyon yayımlanamaz. AI katalog kaydı oluşturamaz. Fotoğraf metadata'sını silin; kişisel verileri/key/connection string loglamayın.
- Google admin rolü `GoogleAdminAuthorization` ile yalnız doğrulanmış provider e-postası veya sabit subject izin listesinden verilir. E-posta listesi private config'de; kişisel hesabı koda gömmeyin. [Google giriş rehberi](docs/GOOGLE_AUTH.md).
- Secret/.env/kişisel veri/artifacts commit etmeyin. Göreli yollar/environment kullanın. Normal bağlantıyı test DB'ye yönlendirmeyin; entegrasyon testleri yalnız `hotmigrator_test`.
- Çalıştırma komutu veya şema değişirse README ve belgeleri güncelleyin. Yapılandırılmamış/gerçek cihaz/canlı AI kontrollerini başarılı bildirmeyin.
- Durum ve kalan işler: [MVP_STATUS](docs/MVP_STATUS.md). Mimari/veri: [ARCHITECTURE](docs/ARCHITECTURE.md). Endpoint'ler: [API](docs/API.md). Saklama/izin sınırları: [PRIVACY](docs/PRIVACY.md). Bu dosyayı kısa ve güncel tutun.
