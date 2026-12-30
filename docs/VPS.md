# HotCollect VPS

Uygulama dalı `deploy/hotcollect`. Main üzerindeki iki Actions menüsü bu dala yönlendirir.
Main veya başka bir dala yapılan push otomatik canlı yayın yapmaz.

* Test için dağıtım dalına web veya backend değişikliği gönderin ya da HotCollect VPS → test seçin.
* Başarılı testin özetindeki sha256 değerini kopyalayın. HotCollect VPS → production → digest alanına yapıştırın. Yalnız son başarılı test kabul edilir.
* HotCollect VPS, GitHub Linux runner üzerinde Docker imajını üretir ve boş PostgreSQL ile dener. Test sunucusu geçici okuma yetkisiyle GHCR'dan çeker. Canlı aynı yerel imajı kullanır.
* Geri dönüş için önceki kaynak sürümünü test dalında yeni commit olarak tekrar doğrulayın. Veritabanı geri alınmaz. Şema değişikliklerinden önce ayrı yedek alın.
* Mobil sürüm → preview → android, ios veya all. EAS iç dağıtım imzası gerektirir. mobile-release ortamında EXPO_TOKEN, EAS_PROJECT_ID, EXPO_PUBLIC_API_URL, HOTCOLLECT_IOS_BUNDLE ve HOTCOLLECT_ANDROID_PACKAGE gerekir. Uzak EAS ortamında da uygulama kimlikleri ve API adresi eşleşmelidir. iOS cihazlarını imzalama profiline kaydedin.
* Sunucu yalnız doğrulanan paketleri dosya başına atomik olarak değiştirir. /downloads/hotcollect.apk ve /downloads/hotcollect.ipa canlı alan adında herkese açıktır. Store profili bu yolları değiştirmez.

## Sunucu

/opt/hotcollect/{test,production} altında ayrı Compose projeleri, app.env ve .env kullanılır. Proje isimleri hotcollect-test ve hotcollect-production. Coolify'ın Traefik ağı kullanılır. Coolify kaynak listesinden yönetilmez. PostgreSQL ve uygulama verileri ayrı named volume'lardadır. İlk dağıtım yalnız catalog.dump içindeki public.catalog_variants tablosunu yükler. Google OAuth ve Gemini ayarları için ilgili app.env dosyasını doldurup yeniden dağıtın. Development girişi kapalıdır.

/home/ek/hotcollect/images altında photos.sqlite ve public dizini bulunur. Nginx origin yalnız iç ağdadır. Kullanıcı dosyalarını buraya koymayın. /home/ek/hotcollect/downloads dizini yalnız paketler içindir.

Yeniden kurulum için deploy dosyalarını ve katalog arşivini /home/ek/hotcollect altına aktarın. sudo bash install komutuyla sabit dağıtım betiğini kurun. Sunucuda build yoktur. SSH anahtarlarının her biri restrict ve zorunlu receive komutu (test, production veya mobile) kullanır. GitHub ortamları hc-test, hc-production, mobile-release yalnız deploy/hotcollect dalına izin verir. Her birinde HC_KEY, depoda HC_KNOWN_HOST bulunur. Anahtar yenilerken önce host anahtarını bağımsız doğrulayın.
