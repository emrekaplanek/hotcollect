# HotCollect VPS

Uygulama dalı `deploy/hotcollect`. Main üzerindeki iki Actions menüsü bu dala yönlendirir.
Main veya başka bir dala yapılan push otomatik canlı yayın yapmaz.

* Test için dağıtım dalına web veya backend değişikliği gönderin ya da HotCollect VPS → test seçin.
* Başarılı testin özetindeki sha256 değerini kopyalayın. HotCollect VPS → production → digest alanına yapıştırın. Yalnız son başarılı test kabul edilir.
* HotCollect VPS, GitHub Linux runner üzerinde Docker imajını üretir ve boş PostgreSQL ile dener. Test sunucusu geçici okuma yetkisiyle GHCR'dan çeker. Canlı aynı yerel imajı kullanır.
* Geri dönüş için önceki kaynak sürümünü test dalında yeni commit olarak tekrar doğrulayın. Veritabanı geri alınmaz. Şema değişikliklerinden önce ayrı yedek alın.
* Mobil sürüm → preview → android, ios veya all. EAS iç dağıtım imzası gerektirir. mobile-release ortamında EXPO_TOKEN, EAS_PROJECT_ID, EXPO_PUBLIC_API_URL, HOTCOLLECT_IOS_BUNDLE ve HOTCOLLECT_ANDROID_PACKAGE gerekir. Uzak EAS ortamında da uygulama kimlikleri ve API adresi eşleşmelidir. iOS cihazlarını imzalama profiline kaydedin.
* Sunucu yalnız doğrulanan paketleri dosya başına atomik olarak değiştirir. /downloads/hotcollect.apk ve /downloads/hotcollect.ipa canlı alan adında herkese açıktır; kullanıcıya verilecek adres `https://hotcollect.app/indir` (arama motorlarına kapalı). Store profili bu yolları değiştirmez.

## Admin panelinde sürüm bilgileri

Web admin ana sayfasındaki yayın alanı uygulama sürümünü, kısa commit kimliğini, ortamı, derleme ve o ortamdaki yayın zamanını gösterir. `GET /api/v1/admin/release` yalnız Admin rolüne açıktır ve `no-store` yanıtı verir. Native mobilde alan eklenmez.

VPS build'i API projesindeki sürümü, commit'i ve UTC derleme zamanını Docker imajına `Release__Version`, `Release__Revision`, `Release__BuiltAt` olarak yazar; bunlar secret değildir ve elle ortam ayarı gerektirmez. Test ve canlıya aynı imaj taşınır. Her ortamın ayrı kalıcı `/data` volume'ündeki `release-activation.json`, commit'in ilk başlangıç zamanını tutar. Aynı commit'in yeniden başlatılması tarihi değiştirmez; başka commit veya ortam yeni zaman kaydeder. Geri dönüş de yeni bir aktivasyondur. DB migration yoktur.

İmaj kimliği veya tarih bilinmiyorsa tarih üretilmez. Kayıt okunamaz/yazılamazsa uygulama çalışır, alan «Bilgi yok» gösterir ve içerik/secret içermeyen uyarı kaydedilir. Tarihler tarayıcının saat dilimi ve seçili dilinde, saat dilimi etiketiyle gösterilir.

## Sunucu

`compose.yaml` uygulamaya `Deployment__Stage` (test veya production) verir. `deploy/` dosyaları push ile sunucuya gitmez; değişince `/home/ek/hotcollect` altına kopyalanıp orada `sudo bash connect` çalıştırılmalıdır. Çalışan site bir sonraki dağıtım veya refresh ile yeni ayarı alır. Eski dosyayla uygulama çalışır, yalnız ortamı "belirlenmemiş" sayar ve gerçek reklamı kapalı tutar.

HotCollect → test veya production → Shared Variables, uygulama ayarlarının kaynağıdır. Bunlar ortam kapsamındadır. Başka projelerin sırlarını buraya koymayın. Kimlikleri ve parolaları kaynak koda, imaja veya iş akışı günlüklerine yazmayın.

Canlı adres `hotcollect.app` olarak ayarlıdır. İsteğe bağlı `HC_DOMAIN` farklı bir ek adres için kullanılabilir. [Geçiş kontrol listesi](DOMAIN_MIGRATION_CHECKLIST.md).

1. Google için Authentication__Google__ClientId, Authentication__Google__ClientSecret ve Authentication__Google__Enabled=true girin. OAuth yönlendirmeleri https://hotcollect-test.emrekaplanek.com/signin-google ve https://hotcollect.app/signin-google olmalıdır.
2. Authentication__OwnerAdminEmail yalnızca doğrulanmış kurucu adresidir. Apple PrivateKey tek satır base64 olmalıdır.
3. Gemini__ApiKey ve Gemini__Model alanlarını doldurun. Tier ve veri işleme onaylarını yalnızca gerçekten geçerliyse değiştirin.
4. Kaydettikten sonra GitHub Actions → HotCollect VPS → refresh-test veya refresh-production çalıştırın. Bu işlem yeni imaj çekmeden uygulama container'ını günceller. Digest alanı bu işlemde kullanılmaz.
5. HC_DATABASE_OWNER_PASSWORD, HC_DATABASE_APP_PASSWORD ve DataProtection__KeySecret otomatik yönetilir. Elle değiştirmeyin. Rotasyon veritabanıyla ve anahtar depolamasıyla koordine edilmelidir. Coolify veritabanı ile APP_KEY'i ayrı, güvenli yedekleyin.

/opt/hotcollect/{test,production} altında ayrı Compose projeleri vardır. PostgreSQL ve uygulama verileri ayrı volume'lardadır. İlk dağıtım public.catalog_variants tablosunu yükler. Traefik ve Coolify ortam değişkenleri kullanılır. Uygulamanın yaşam döngüsünü GitHub Actions yönetir. Coolify'da kaynak sayısı bu yüzden sıfır olabilir. Coolify Docker imajı güncellenince önce test ortamında refresh-test ile Laravel model uyumluluğunu doğrulayın. Değerler sadece seçili ortamdan okunur ve geçici dosyalar /run altında işlem sonunda kaldırılır. Docker yönetici erişimi olanlar çalışan container ortamını okuyabilir.

/home/ek/hotcollect/images altında photos.sqlite ve public dizini bulunur. Nginx origin yalnız iç ağdadır. Kullanıcı dosyalarını buraya koymayın. /home/ek/hotcollect/downloads dizini yalnız paketler içindir.

Yeniden kurulum için deploy dosyalarını ve katalog arşivini /home/ek/hotcollect altına aktarın. HotCollect ortamlarında 15 alanı oluşturun. ids dosyasına project, test ve production UUID değerlerini ayrı satırlarda anahtar=değer biçiminde koyun. sudo bash install komutuyla sabit dağıtım betiğini kurun. Sunucuda build yoktur. SSH anahtarlarının her biri restrict ve zorunlu receive komutu (test, production veya mobile) kullanır. GitHub ortamları hc-test, hc-production, mobile-release yalnız deploy/hotcollect dalına izin verir. Her birinde HC_KEY, depoda HC_KNOWN_HOST bulunur. Anahtar yenilerken önce host anahtarını bağımsız doğrulayın.
