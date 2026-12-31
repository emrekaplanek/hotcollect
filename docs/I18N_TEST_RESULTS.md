# I18N — doğrulama sonuçları

Çalışma: web + native Türkçe/İngilizce. Bu rapor yerel doğrulamayı kapsar. Gemini, gerçek Google girişi, reklam veya ödeme servisi çağrılmadı. Entegrasyon testleri yalnız `hotmigrator_test` üzerinde çalıştırıldı; normal uygulama bağlantısı değiştirilmedi.

## Kontroller

- UI kaynak denetimi: **2411 anahtar, 61 namespace; 0 hata, 0 saptanan hardcoded UI metni, 0 potansiyel kullanılmayan anahtar**. Statik denetim çalışma zamanındaki tüm metinlerin veya çeviri kalitesinin ispatı değildir.
- Web birim testleri: **34 geçti** (`npm --prefix client test`). Locale çözümleme, çoğullar, renk/kategori fallback, aynı katalog kimlikleri, formatlar, hazır liste etiketleri ve mevcut OCR yardımcıları dahil.
- Native TypeScript: **geçti** (`npm --prefix mobile run typecheck`).
- Native ilgili Jest testleri: **6 suite, 57 test geçti**. `localization`, `lib`, `screens`, `flows`, `carded-scan`, `contract`. Dil değişiminde açık form/not/fiyat/para biriminin korunması; eksik Türkçe anahtarda English fallback; kullanıcı/katalog seçeneklerinin aynen kalması; admin çeviri kaydı; mevcut toplama/tarama davranışı.
- CI değişiklik sınıflandırması: **17 kural geçti**.
- Backend: **55 geçti, 0 atlandı, 0 başarısız**. Filtre: `LocalizationTests | PublicSiteTests | MembershipTests.SettingsPaymentsAndAds | MobileContractTests | GoogleFlowTests`. Eklenen yerel dil dönüş adresleri dahil; gerçek Google/Gemini/ödeme çağrısı yok.
- Son Playwright landing + locale: **20 geçti, 2 atlandı** (desktop Chrome + Pixel 7). Atlananlar çalışan backend isteyen development-login kontrolüdür; bu koşuda Vite ve sahte API kullanıldı. Katalog arama metni/aynı input düğümü, dil URL'si, yerel tercih, hesap tercihini focus ile alma, açık/koyu tema ve 320px taşma, landing özellik kartları ve Google return URL'si kontrol edildi.
- İlgili hesap/garaj/liste ekranları + locale önceki son regresyon koşusu: **18 geçti** (desktop). Bu sayılar tekrar eden locale testleri içerir; farklı koşular tek test toplamı olarak toplanmadı.
- English landing başlık doğrulaması güçlendirildikten sonraki dar koşu: **2 geçti** (desktop + Pixel 7).
- Native: son metin düzenlemeleriyle iOS ve Android Hermes **JavaScript export başarılı**; çıktı `/tmp` altında tutuldu.
- Docker: web Vite production build + .NET Release publish başarılı; `migrate` başarıyla çıktı ve `app` healthy oldu. Migration 027 additive uygulanır; katalog verisi yeniden oluşturulmaz.
- Canlı yerel Docker smoke: `/health`, iki dilin app HTML/noindex ve manifest yanıtları; gerçek build üzerinde English/Türkçe landing geçişi ve reload kalıcılığı geçti. Tarayıcının localhost dışındaki tüm istekleri engellendi.
- `git diff --check`: geçti.

## Test kapsamı ve sınırlar

Playwright, Chrome ve Pixel 7 ekran emülasyonudur; iPhone Safari veya native telefon testi değildir. Ekran testleri sahte API yanıtları kullanır. Google callback testleri sentetik backchannel kullanır. Gerçek hesapla Google girişi yapılmadı.

API testleri kullanıcı sahipliğini, sürüm çakışmasını, dil tercihinin iki istemcide okunmasını, admin RBAC/çeviri/audit/fallback işlemlerini, dil bazlı HTML/manifest/noindex ve mevcut public SEO davranışını, katalog alias aramasında model/seri/SKU/OEM verisinin korunmasını kontrol eder. Farklı fiziksel cihazlar arasında senkronizasyon ayrıca denenmelidir.

İki platform için Expo/Hermes **JavaScript export** yapılır. Bu işlem Xcode/Gradle native derlemesi, imzalı paket veya mağaza yayını değildir. Widget ve OS izin metinleri kaynakta iki dillidir; gerçek cihazdaki görüntüleri ve VoiceOver/TalkBack doğrulanmadı.

NuGet, yerel vulnerability cache erişimi nedeniyle `NU1900` uyarısı verdi; bu çalışma tam bağımlılık güvenlik denetimi değildir. Mevcut xUnit2029 uyarısı ve Vite manual chunk döngü uyarısı build'i durdurmadı. Bağımlılıkları kapsam dışı toplu yükseltmedik.

Uzun İngilizce metinler ve hukuki metinler bağımsız editoryal/hukuki onay bekler. Native Firebase Analytics ve gerçek e-posta servisi projede bulunmadığı için aktif gönderim entegrasyonu eklenmiş sayılmaz. Yeni secret gerekmez; katalog adları/kimlikleri ve kullanıcı yazıları çevrilmez.

Bu rapor yerel doğrulamayı kapsar. Production ve mağaza yayını bu raporun kapsamı dışındadır. Test ortamı GitHub Actions içindeki HotCollect VPS akışıyla dağıtılır.
