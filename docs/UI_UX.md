# HotCollect tasarım sistemi

Mobile-first React 19; yeni uygulama `App.jsx`, route bazında lazy ekranlar `screens/`. Eski arayüz `LegacyApp.jsx` ve `style.css` ile ayrı lazy giriştedir. Çalışan eski kayıt akışını yeni katalog kayıtlarıyla karıştırmayın.

## Token ve tipografi
`client/src/tokens.css` kaynak dosyadır. Antrasit #1C1F24, kırık beyaz #F7F6F2, turuncu #F97316, özel nadirlik altını #D4AF37. Temalarda ikincil metin ve turuncu metin için kontrast uyarlamaları vardır. Turuncu butonda koyu yazı kullanılır. Altın standart aksiyon rengi değildir. Font sistem sans-serif; harici font isteği yok. Başlık 30–46px, gövde14px, input16px (iOS zoom davranışı için), tablo sayıları tabular. Aralık token'ları8/20/28/40px, radius8/14/20px, motion160ms. Bileşen ölçüleri `garage.css` içinde merkezi olarak yönetilir; tam sayısal token dönüşümü tamamlanmamıştır.

`light`, `dark`, `system`; ilk tercih OS. localStorage yalnız tema/rehber tercihi ve korunmuş eski demo içindir; yeni koleksiyon sunucudadır. Tema Profil'den değişir, üst bardan hızlı geçiş yapılır. Her iki tema için renkler token'lardan gelir.

## Responsive ve navigasyon
<360px tek katalog sütunu, 360–639px iki sütun, 640px üç sütun, 1280px dört sütun. 1024px'de sidebar. Mobil sabit alt nav: Ana Sayfa, Katalog, büyük turuncu Araç Tara, Garajım, Profil. Safe area ve içerik alt boşluğu uygulanır. Kamera fullscreen ve nav üstünde. Diğer modüller Profil ve masaüstü sidebar'dan erişilir. Ana sayfada son araçlar mobilde yatay kayar. Koleksiyon tablo seçimi mobilde kompakt satırlardır.

## Bileşenler
`VehicleCard`: fotoğraf alanı, placeholder, model/yıl/seri, kaynak nadirlik rozeti, sahiplik onayı, hızlı istek listesi. `Ghost`: özgün SVG wireframe; belirli bir gerçek modeli temsil etmez. `Modal`: dialog semantiği, Escape, focus trap ve focus restore; mobil bottom sheet, desktop modal. `Empty`, `Skeleton`, `Pager`, `InstanceForm`, `Resource` ortak bileşenlerdir. Loading/error/empty/success durumları ayrılır. Altın rozet yalnız kaynağın özel nadirlik etiketine bağlıdır. Fotoğraf önceliği backend sorgusunda kişisel > onaylı katalog > placeholder.

## Herkese açık landing page

Oturum açılmamış `/`, `landing/LandingPage.jsx` bileşenini lazy yükler. Sağ üst giriş alanında Google OAuth ve yalnız Development ortamında yerel garaj düğmesi bulunur. Gövde; koleksiyon odaklı hero, kullanıcının sağladığı turuncu X-ışınlı Skyline R34 illüstrasyonu (`assets/landing/`, 480/960px responsive JPEG, öncelikli yükleme), katalog/kopyalar/listeler/istatistik özellikleri, fotoğrafla keşif bölümü, üç adımlı kullanım, gizlilik özeti ve erişilebilir FAQ içerir. Kullanıcının sağladığı X-ray illüstrasyonları tanıma bölümünde gösterilir; bunlar katalog fotoğrafı veya analiz sonucu değildir. Sahte koleksiyon sayısı veya kullanıcı yorumu kullanılmaz. Mock tanıma durumu açıkça belirtilir.

`landing.css` mevcut tema token'larını kullanır; sayfaya özel genişlik/gutter/aralık değerleri `--landing-*` değişkenlerindedir. Dar ekranda girişler sağ üstte alt alta,600px sonrasında yan yana;1000px sonrasında hero ve bölümler iki sütundur. İç sayfa bağlantıları `#ozellikler`, `#nasil-calisir`, `#merak-edilenler`, `#giris` native anchor davranışıyla çalışır; uygulamanın hash router'ı bu hedeflerde yukarı kaydırma yapmaz. Oturum açıldıktan sonra mevcut garaj navigasyonu korunur. Landing page özel koleksiyon API'lerini çağırmaz. Light/dark,320–1440px taşma, giriş konumu, FAQ/anchor ve yerel giriş geçişi Playwright ile kontrol edilir.

## Fotoğraf akışı
Tür seçimi Carded/Loose açıkça backend'e gider. `ScanArtwork` tür seçimi, boş çekim ekranı, ilk çekim rehberi ve landing tanıtımında kullanıcı tarafından sağlanan illüstrasyonları gösterir. `userasset/` orijinalleri korunur; `client/src/assets/scan/` altında 480/900px JPEG kopyaları srcset ile sunulur. Yan görünüm yalnız destekleyici detay örneğidir; ilk çekim yönünü değiştirmez. Siyah arka planlı görseller canlı kamera overlay'ine konulmaz; şeffaf SVG kılavuz korunur ve hiçbir illüstrasyon analiz isteğine eklenmez. Her tür için ilk rehber ayrı localStorage anahtarıdır. Rehber kısa SVG doğru/yanlış örnekleri sunar. Carded: üstten paralel, tüm kartonet, net yazı, yansımasız. Loose: ön sağ çapraz45°, hafif yukarıdan, sade mat zemin. Ek açılar yalnız backend önerisinde sunulur. Mevcut SVG ek açı etiketi gösterir; tüm ek açılar için ayrı teknik çizim henüz hazırlanmadı.

Kamera MediaDevices ile arka kamerayı tercih eder; permission/device hatalarında galeri/native capture fallback sürer. Kamera değiştirme ve torch yalnız capability varsa görünür. Rehber kapatılıp açılır; kamera görüntüsünden bağımsız SVG DOM katmanıdır. Snapshot canvas yalnız video frame'ini çizer; overlay asla fotoğrafa işlenmez. Çıkışta/unmount'ta track.stop; sekme arka plana giderse de kaynaklar bırakılır. HTTPS gerekir; localhost geliştirme istisnasıdır. Gerçek iOS/Android cihaz testi yapılmadan destek doğrulanmış sayılmaz.

Galeri dosya seçiminde format/boyut kontrolü, önizleme, merkezden kontrollü kırpma60–100%,90° döndürme, değiştirme/kaldırma sunulur. Ürün yazıları kaybolmaması için uyarı vardır. Kalite uyarıları yalnız yaklaşık çözünürlük ve ortalama parlaklıktır; blur/kadraj/ışıltı tespiti yapılmış gibi sunulmaz. Backend decoding güvenlik kontrolünün yerine geçmez.

Analizde tarama çizgisi ve gerçek tek isteğin sürdüğünü anlatan durum vardır. Ayrı backend stage event stream yok; sahte yüzde veya tamamlandı izlenimi verilmez. Aynı ekranda buton tekrar basımı kapalı, backend kullanıcı/fotoğraf hash dedup vardır. Sonuç üstünde kullanıcının görseli, aşağıda katalog adayları ve ayırt edici özellikler. Gemini tahminleri ayrı açılır bölümde. Hiçbiri her zaman mevcut; kullanıcı onayı olmadan ekleme yok.

## Erişilebilirlik ve performans
44px minimum hedef, label, dialog, skip link, live status toast, klavye odak halkası ve reduced-motion desteklenir. Rarity metinle ifade edilir. SVG'lerde anlamlı açıklama vardır. Lazy image ve route code splitting uygulanır. Pagination24; katalog belleğe topluca alınmaz. Modal içerikleri ve uzun JSON yatay taşmadan kırılır. WCAG2.2 AA hedeflenir; otomatik kontroller tam uygunluk sertifikası değildir.
