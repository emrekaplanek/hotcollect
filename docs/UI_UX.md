# HotCollect tasarım sistemi

React ekranları client/src/screens altında, ana menü App.jsx içindedir.

## Token ve tipografi
`client/src/tokens.css` kaynak dosyadır. Antrasit #1C1F24, kırık beyaz #F7F6F2, turuncu #F97316, özel nadirlik altını #D4AF37. Temalarda ikincil metin ve turuncu metin için kontrast uyarlamaları vardır. Turuncu butonda koyu yazı kullanılır. Altın standart aksiyon rengi değildir. Font sistem sans-serif; harici font isteği yok. Başlık 30–46px, gövde 16px, input16px (iOS zoom davranışı için), tablo sayıları tabular. Aralık token'ları8/20/28/40px, radius8/14/20px, motion160ms. Bileşen ölçüleri `garage.css` içinde merkezi olarak yönetilir; tam sayısal token dönüşümü tamamlanmamıştır.

`light`, `dark`, `system`; ilk tercih OS. localStorage yalnız tema/rehber tercihi içindir; yeni koleksiyon sunucudadır. Tema Profil'den değişir, üst bardan hızlı geçiş yapılır. Her iki tema için renkler token'lardan gelir.

## Responsive ve navigasyon
<360px tek katalog sütunu, 360–639px iki sütun, 640px üç sütun, 1280px dört sütun. 1024px'de sidebar. Ana Sayfa, Katalog, Araç Tara, Koleksiyonum ve Listelerim ana bağlantılardır. Diğer menüsü masaüstünde sol çubukta, mobilde üst çubuktadır.

## Bileşenler
`VehicleCard`: fotoğraf alanı, placeholder, model/yıl/seri, kaynak nadirlik rozeti, sahiplik onayı, hızlı istek listesi. Fotoğrafsız tüm araçlar aynı markasız temsili görseli kullanır. `Modal`: dialog semantiği, Escape, focus trap ve focus restore; mobil bottom sheet, desktop modal. `Empty`, `Skeleton`, `Pager`, `InstanceForm`, `Resource` ortak bileşenlerdir. Loading/error/empty/success durumları ayrılır. Altın rozet yalnız kaynağın özel nadirlik etiketine bağlıdır. Katalog ve koleksiyon kartlarında onaylı fotoğraf önceliklidir. Koleksiyonun kişisel fotoğrafları yalnız sahibine gösterilir. VehicleImage, kayıtlı fotoğraf yoksa veya yüklenemezse yerel arşiv eşlemesini dener. Son seçenek ortak temsili görseldir.

## Herkese açık landing page

Oturum açılmamış `/`, `landing/LandingPage.jsx` bileşenini lazy yükler. Sağ üst giriş alanında Google yapılandırılmışsa OAuth giriş düğmesi bulunur. Yerel profiller yalnız yetkili hesapta Profil ve Ayarlar içinden seçilir. Gövde; koleksiyon odaklı hero, kullanıcının sağladığı turuncu X-ışınlı Skyline R34 illüstrasyonu (`assets/landing/`, 480/960px responsive JPEG, öncelikli yükleme), katalog/kopyalar/listeler/istatistik özellikleri, fotoğrafla keşif bölümü, üç adımlı kullanım, gizlilik özeti ve erişilebilir FAQ içerir. Kullanıcının sağladığı X-ray illüstrasyonları tanıma bölümünde gösterilir; bunlar katalog fotoğrafı veya analiz sonucu değildir. Sahte koleksiyon sayısı veya kullanıcı yorumu kullanılmaz. Mock tanıma durumu açıkça belirtilir.

`landing.css` mevcut tema token'larını kullanır; sayfaya özel genişlik/gutter/aralık değerleri `--landing-*` değişkenlerindedir. 1000px sonrasında hero ve bölümler iki sütundur. İç sayfa bağlantıları `#ozellikler`, `#nasil-calisir`, `#merak-edilenler`, `#giris` native anchor davranışıyla çalışır; uygulamanın hash router'ı bu hedeflerde yukarı kaydırma yapmaz. Oturum açıldıktan sonra mevcut garaj navigasyonu korunur. Landing page özel koleksiyon API'lerini çağırmaz. Light/dark,320–1440px taşma, giriş konumu, FAQ/anchor ve misafir erişim sınırları Playwright ile kontrol edilir.

## Fotoğraf akışı
Tür seçimi Carded/Loose açıkça backend'e gider. `ScanArtwork` tür seçimi, boş çekim ekranı, ilk çekim rehberi ve landing tanıtımında kullanıcı tarafından sağlanan illüstrasyonları gösterir. `userasset/` orijinalleri korunur; `client/src/assets/scan/` altında 480/900px JPEG kopyaları srcset ile sunulur. Kartonetsiz rehberde destekleyici örnek ve Base/BaseText açılarında `Nissan Skyline R34 Underside Scan` alt görünüm görseli kullanılır (`underside.png`, native `scan-underside.png`). Kullanıcının sağladığı 1254px PNG aynen korunur ve lazy yüklenir; ilk çekim ön çapraz açı olarak kalır. Yan görünüm yalnız Left/Right ek açı rehberlerinde kullanılır. Siyah arka planlı görseller canlı kamera overlay'ine konulmaz; şeffaf SVG kılavuz korunur ve hiçbir illüstrasyon analiz isteğine eklenmez. Her tür için ilk rehber ayrı localStorage anahtarıdır. Rehber kısa SVG doğru/yanlış örnekleri sunar. Carded: üstten paralel, tüm kartonet, net yazı, yansımasız. Loose: ön sağ çapraz45°, hafif yukarıdan, sade mat zemin. Ek açılar yalnız backend önerisinde sunulur. Mevcut SVG ek açı etiketi gösterir; tüm ek açılar için ayrı teknik çizim henüz hazırlanmadı.

Kamera MediaDevices ile arka kamerayı tercih eder; permission/device hatalarında galeri/native capture fallback sürer. Kamera değiştirme ve torch yalnız capability varsa görünür. Rehber kapatılıp açılır; kamera görüntüsünden bağımsız SVG DOM katmanıdır. Snapshot canvas yalnız video frame'ini çizer; overlay asla fotoğrafa işlenmez. Çıkışta/unmount'ta track.stop; sekme arka plana giderse de kaynaklar bırakılır. HTTPS gerekir; localhost geliştirme istisnasıdır. Gerçek iOS/Android cihaz testi yapılmadan destek doğrulanmış sayılmaz.

Galeri dosya seçiminde format/boyut kontrolü, önizleme, merkezden kontrollü kırpma60–100%,90° döndürme, değiştirme/kaldırma sunulur. Ürün yazıları kaybolmaması için uyarı vardır. Kalite uyarıları yalnız yaklaşık çözünürlük ve ortalama parlaklıktır; blur/kadraj/ışıltı tespiti yapılmış gibi sunulmaz. Backend decoding güvenlik kontrolünün yerine geçmez.

Analizde tarama çizgisi ve gerçek tek isteğin sürdüğünü anlatan durum vardır. Ayrı backend stage event stream yok; sahte yüzde veya tamamlandı izlenimi verilmez. Aynı ekranda buton tekrar basımı kapalı, backend kullanıcı/fotoğraf hash dedup vardır. Sonuç üstünde kullanıcının görseli, aşağıda katalog adayları ve ayırt edici özellikler. Gemini tahminleri ayrı açılır bölümde. Hiçbiri her zaman mevcut; kullanıcı onayı olmadan ekleme yok.

## Erişilebilirlik ve performans
44px minimum hedef, label, dialog, skip link, live status toast, klavye odak halkası ve reduced-motion desteklenir. Rarity metinle ifade edilir. SVG'lerde anlamlı açıklama vardır. Lazy image ve route code splitting uygulanır. Pagination24; katalog belleğe topluca alınmaz. Modal içerikleri ve uzun JSON yatay taşmadan kırılır. WCAG2.2 AA hedeflenir; otomatik kontroller tam uygunluk sertifikası değildir.

## Kartonetli taramada cihaz içi OCR

`Scan.jsx` yalnız `Carded` için `screens/CardedScan.jsx` akışını gösterir; tek kamera/galeri fotoğrafını kullanır. Tesseract.js 7 ve İngilizce LSTM modeli analiz düğmesine basılınca yüklenir. `ocr-assets.js` worker, SIMD/relaxed-SIMD ve standart WASM çekirdeklerini ve dil verisini build çıktısına koyar; runtime üçüncü taraf CDN kullanmaz. Yalnız `/ocr/` yanıtlarında worker için `wasm-unsafe-eval` izni vardır; sayfa script politikası sıkı kalır. Tesseract dil modeli IndexedDB'de önbelleklenir, fotoğraf ve OCR metni saklanmaz/loglanmaz. Varsayılan alt %42 yazı alanıdır; aday bulunmazsa aynı fotoğrafın tamamı yerelde okunur. Farklı kart tasarımları için doğrudan tam fotoğraf seçilebilir.

`ocr/cardText.js` yüksek güvenli tam ürün kodlarını ve kısa model adı adaylarını çıkarır. Logo/seri sıra numarası/telif yılı aday değildir. Mevcut `/catalog` API'si `ocrSku` ile tam kod, yoksa `ocrModel` ile noktalama/büyük-küçük harften arındırılmış tam model eşleşmesi yapar; en fazla beş farklı `variant_id` döner. Renk/jant bilgileriyle son seçim kullanıcıdadır. Aynı SKU çeşitleri birleşmez, otomatik koleksiyon kaydı yapılmaz.

Kartonet karenin yalnız bir kısmını kaplıyorsa (elde/raf fotoğrafı) isim küçük kalır. İlk okumalar aday vermezse veya tam kare okumasına geçilince `ocr/carded.js` fotoğrafı üst üste binen yatay bantlar halinde yaklaşık 2,5 kat büyütüp gri tonda tekrar okur. İsim gibi görünen satırları (en az iki kelime, biri yüksek güvenli) tek satır olarak yeniden okur; ™ gibi işaretler bir kelimenin güvenini düşürse de tam ad kurtarılır. Bu adım tek seferliktir ve görüntü cihazdan çıkmaz.

OCR aday vermezse, yalnız Google gönderim izni varsa aynı fotoğraf mevcut Gemini akışına bir kez gider. İzin kutusu boş başlar ve "Analizi Başlat" düğmesinin hemen üstündedir; ayrı Gemini düğmesi yoktur. Cihaz okumasından sonra "Yeniden tara", izin varsa aynı fotoğrafı bir kez Gemini'ye gönderir. Hata/kota/boş sonuç tekrar çağrı oluşturmaz; `Elle ara` (debounce ile mevcut katalog API'si) ve `Atla` kullanılabilir. OCR worker'ı işlem sonunda bırakılır. Kartonetsiz prompt, fotoğraf akışı ve alt yüz ek açı davranışı değiştirilmez.

Testler sentetik fotoğraflarla mevcut tarama ekranında çalışır. Gerçek Tesseract, model önbelleği ve ağ istekleri Chrome üzerinde doğrulanır; Gemini çağrıları taklit edilir. Mobil Chrome emülasyonu gerçek iPhone Safari testi değildir; iPhone kamera/galeri, WASM bellek sınırları ve Safari önbellek davranışı gerçek cihazda ayrıca doğrulanmalıdır.

Tarama ekranında `ScanMethod` bilgi kartı işlemin kaynağını açıkça gösterir: cihaz içi görsel tarama (OCR), katalog eşleştirme, AI taraması (Gemini), elle arama. Tamamlanan/önbellekten gelen gerçek AI sonucu ile demo yanıtı ayrıdır. Demo yanıtından aday üretilmez ve gerçek analiz yapılmış gibi gösterilmez; otomatik yeni Gemini denemesi başlatılmaz.

Kartonet tarama ekranı kısa yöntem/durum bilgisi ve tek analiz izni gösterir; teknik açıklamalar ürün akışında yer almaz. "Analizi Başlat" ekranın en büyük düğmesidir; diğer yollar eşit boyda kutulardır (`ScanOptions`). Taramadan önce yöntem kartı görünmez, okuma alanı seçimi kaldırılmıştır. Sonuç yoksa `ScanOutcome` büyük bir uyarı gösterir: AI aracı tanıdıysa "ancak koleksiyonda bulunmuyor" ve "Hemen bildir", tanımadıysa "Eşleşme bulunamadı". Küçük yazıda önce metin satırları tespit edilir, yalnız bu satırlar büyütülüp iki tek-satır OCR düzeninde yeniden okunur. Çeviri ayıracından sonraki etiketler model adına veya güven ortalamasına katılmaz. Bir tarafı en fazla üç karakter olan bitişik eğik çizgi (24/SEVEN, R/T, RT/10) çeviri ayıracı değil adın parçasıdır; Tesseract böyle adlara sıfıra yakın puan verdiği için güven, her tarafın en zayıf harfinden hesaplanır. Kural `mobile/src/lib/card-text.ts` ile aynıdır. Aynı fotoğrafın orijinali korunur. Yerel özel fotoğraf regresyon testi `HOTCOLLECT_OCR_PHOTO` ve `HOTCOLLECT_OCR_EXPECTED_MODEL` ile çalışır; fotoğraf depoya girmez ve bu modda trace/video/otomatik ekran görüntüsü kapalıdır.

### Kartonetsiz tarama ve Pro teklifi (web ve mobil)

Kartonetsiz taramada önce taban yazısı cihazda okunur (`ocr/loose.js`, mobilde `scanLoose`). Yalnız eşit ürün kodu ve eşit ad aranır; tek kısa kelime aranmaz, çünkü gövdede sponsor yazıları bulunur. Eşleşme çıkarsa fotoğraf gönderilmez ve hak kullanılmaz, istenirse "Yeniden tara" seçilir. Eşleşme yoksa izin ve hak varsa tek Gemini çağrısı yapılır. Hak bittiyse "Maalesef fotoğraf çözümlenemedi" ve Pro teklifi görünür. Pro teklifi menüde, fiyatlandırmada, kalan hak satırında ve hak bitince çıkar. Planlar ve reklam yerleri: [MEMBERSHIP](MEMBERSHIP.md).

## Admin onaylı fotoğraf katkısı
`PhotoContribution.jsx` detay ekranından veya kartonet taramasında koleksiyona ekleme sonrasında aynı görselle açılır. Araç adı/kod/yıl/renk/jant ve görsel karşılaştırılır; araç doğrulaması ve paylaşım izni önceden işaretli değildir. Gönderim Pending olur, admin onayına kadar katalogda görünmez. `PhotoContributions.jsx` admin panelinde sayfalı kuyruk, görsel ve katalog ayrıntıları, gerekçe, uygunluk doğrulaması ve Onayla/Reddet sağlar. Profil Hot Point toplamını gösterir; onay bildirimi 1 puanı açıklar. Aynı kullanıcı/varyant veya görsel tekrar puan kazandırmaz. Kişisel fotoğraf yükleme ayrı kalır.

Küçük/eğik kartonet model yazıları sparse OCR tarafından hiç bulunamazsa, satır kutusuna bağımlı olmayan alt kartonet bantları yerel olarak büyütülüp tek satır modunda okunur. Geniş ve merkez bantlar sınırlı sayıda denenir; tam kare seçeneği korunur. Güven eşiği ve katalogda normalize tam eşleşme korunur. Bu ön işleme yalnız OCR kopyasında uygulanır; orijinal fotoğraf değişmez ve dışarı gönderilmez.

### Sade kartonet sonuç ekranı
Eşleşme geldiğinde `CardedScan` yalnız “Aracını seç” başlığını, kompakt görsel/AI/elle arama rozetini ve en fazla beş adayı gösterir. Tarama düğmesi, ayarlar, izin kutusu ve tekrar eden durum metinleri bu aşamada kaldırılır. Kartta jant/kod ve tek “Bu araç” aksiyonu bulunur; koleksiyona/listeye ekleme ve detaylar seçim dialogunda açılır. Elle arama, yeniden tarama, fotoğraf değiştirme, eksik araç bildirimi ve atlama adayların altında eşit boyda kutulardır. Fotoğraf başına tek Gemini çağrısı sınırı korunur.

## Tipografi ve tarama animasyonu

Gövde metni Inter, başlıklar Plus Jakarta Sans (her ikisi variable, `@fontsource-variable` ile uygulamayla birlikte paketlenir; CSP yalnız aynı kaynağa izin verdiği için dış font servisi kullanılmaz, `latin-ext` Türkçe karakterleri kapsar). Değişkenler `tokens.css` içindeki `--font-sans` ve `--font-display`. En küçük arayüz metni 13px'tir.

`ScanArtwork` görseli bir sarmalayıcı içinde gösterir: üstünde aşağı-yukarı gezen turuncu tarama ışını, hafif X-ray ızgara titreşimi ve parlaklık nefesi vardır; landing hero görseli aynı katmanları kullanır. Katmanlar `aria-hidden`, yalnız CSS'tir ve `prefers-reduced-motion` açıkken durur. Görselin kendisi değiştirilmez.


## İstatistikten filtrelenmiş koleksiyon
İstatistik kartları, grafik satırlarının tamamı (etiket/çubuk/adet), para birimiyle harcama, bilinmeyen fiyat/tarih sayıları ve seri ilerlemesi koleksiyonda ilgili filtreyi açar. Tüm koleksiyonu temsil eden toplam kartları filtresiz açılır. Eksik seri araçları katalogda kalır. Aktif ambalaj/nadirlik/istatistik/arama filtreleri Koleksiyonum’da ayrı × düğmeli etiketler ve “Tüm filtreleri temizle” eylemiyle görünür; bir etiketi kaldırmak diğerlerini ve görünüm tercihini korur. Filtreler URL’ye yazılır, yenileme/geri/ileri çalışır; kaldırma/temizleme ilk sayfaya döner. Çok kopyalı araçta gerekiyorsa filtreye uyan/toplam kopya sayısı açıklanır. `collectionFilters.js` link ve etiket sözlüğünü paylaşır; filtre iş kuralları backend `CollectionService` içindedir.

## Katalog kartları
Fotoğraf doğrudan kart zemininde durur; altında ad, gövde rengi (renk noktasıyla), yıl ve seri yazar. Alt kısımda turuncu "Koleksiyonuma Ekle" (sahip olunan araçta "Kopya Ekle", dar kartlarda "Ekle") düğmesi kondisyon/ambalaj formunu açar; yanındaki kare + düğmesi kullanıcının listelerini gösteren "Listeme Ekle" penceresini açar. Koleksiyon ve liste kartlarında yalnız + düğmesi vardır. Üzerine gelince kenarlık yavaşça parlayan neon turuncuya döner.

## Sayfalama
Katalog, Koleksiyonum ve liste detayında numaralı sayfalama vardır: ilk ve son sayfa ile seçili sayfanın iki yanındaki sayfalar gösterilir, araya "…" konur. Telefonda Önceki/Sonraki yalnız ok simgesiyle görünür. "Sayfa başına" seçimi (30, 50, 80, 100, 200 araç) üç ekranda ortaktır, tarayıcıda hatırlanır ve değişince ilk sayfaya dönülür.

## Neon turuncu hover
Araç kartları, Koleksiyonum ve İstatistik KPI kartları, istatistik panelleri, seri kartları ve masaüstü sol menü bağlantıları üzerine gelince yavaşça parlayan neon turuncu kenarlık alır (`--neon`, `--neon-glow`). İstatistik dağılım panellerinin başlıklarında sade ikonlar vardır; çubuk sayıları büyütülmüş ve kaydırma çubuğundan uzak tutulmuştur.

## Koleksiyonum filtreleri ve bilgi ipuçları
- Koleksiyonum'da "Filtreler" paneli katalogdakiyle aynıdır (marka, çıkış yılı, seri, renk, kategori, model); seçenekler yalnız kullanıcının kendi koleksiyonundan gelir (`GET /api/v1/collection/facets`). Özet kartlar burada gösterilmez.
- İstatistik kartlarının sağ üstündeki (i) düğmesi kartın neyi saydığını ve tıklayınca neyin açıldığını anlatır.
- Listelerim kartlarının tamamı listeyi açar; düzenle ve sil sağdadır.
- Google ile girişte sağ üstte Google profil fotoğrafı görünür (yalnız `lh3.googleusercontent.com`); yoksa baş harf gösterilir.

## Koleksiyon araçları

- Kartlardaki ve detay ekranındaki “Karşılaştır” seçimi 2–4 permanent varyant kimliğini yan yana gösterir. Fotoğraf, yıl, kod, renk, jant, seri ve ölçek karşılaştırılır; “Yalnız farklı alanlar” kaynakta alan yok/null/boş ayrımını korur. Seçim hesap değişince sıfırlanır; katalog kayıtları birleştirilmez.
- Kullanım rehberi sayfaya gömülmez. Hesabın ilk girişinde, kullanıcı adı seçildikten sonra üst barın altında (geniş ekranda sağda) kapatılabilir bir bildirim çıkar (`GuideNotice.jsx`); dokununca rehber açılır. Bildirim ekrana geldiği anda sunucuda hesap başına kaydedilir (`users.guide_seen_at`), başka girişte veya tarayıcıda yeniden çıkmaz. Rehber Diğer → Yardım ve Gizlilik üzerinden her zaman okunabilir. Mobil ve masaüstü menüde koleksiyonun adı “Koleksiyonum”, özet ekranı “Ana Sayfa”dır.
- Koleksiyon sayfasında yalnız görünen sayfadan seçim yapılır. Arama, filtre, sayfa veya veri değişince seçim temizlenir. Toplu listeye ekleme koleksiyon kopyalarını korur ve idempotenttir. Toplu düzenleme seçilen çeşitlerin **tüm fiziksel kopyalarını** açıkça listeler; ambalaj/kondisyon için “Değiştirme” varsayılandır. 200 kopya sınırı, ownership, sürüm kontrolü ve transaction uygulanır. Fiyat, tarih, not ve fotoğraflar değiştirilmez.
- Katalog/Koleksiyonum kayıtlı filtreleri hesap ve ekran başına en fazla 10 adla bu tarayıcıda tutar; buluta senkronize edilmez. İçe/dışa aktarma eklenmemiştir.
- Mobilde ambalaj/nadirlik diğer filtrelerle tek paneldedir. Uzun istatistik dağılımları ve seri takibi açılır bölümlerdedir. Karşılaştırma tablosu kendi yatay kaydırma alanını kullanır.
- Profilde Hot Point açıklaması ve 20 kayıtlık sayfalı geçmiş vardır. Yardım ve Gizlilik girişten önce de okunabilir; özel katalog erişimi açılmaz. Hesap silme ve otomatik veri süresi dolumu uygulanmış gibi sunulmaz.

## Topluluk ve hızlı liste ekleme

Topluluk, Garajım ve Paylaşım, public garaj, Adminler, Kullanıcılar ve moderasyon lazy route'ları mevcut token ve panel dilini kullanır. Public rota guest landing'den önce ele alınır. Paylaşım ayarları özel başlar; önizleme ve açık kaydetme gerekir. Kamera/Loose/OCR akışı değişmez.

Liste detayında Koleksiyonumdan Ekle erişilebilir modalı; debounce arama, sunucu pagination, sayfalar arası çoklu seçim (en fazla 200), seçim sayısı ve idempotent toplu ekleme kullanır. Aynı seçici vitrin için en fazla 6 sahip olunan varyant seçer. Modal mevcut focus trap/Escape/odak iadesini kullanır.

Kart sahipliği `--owned-bg` yeşil daire ve `--owned-foreground` beyaz, kalın tikle gösterilir. Metinsel erişilebilir etiketi Koleksiyonumda'dır. Bu durum yalnız renkle anlatılmaz. Üst bar `--topbar-height:64px` ve safe-area üst payı kullanır; mevcut mobil 80/masaüstü 90px yüksekliği azaltılmıştır. Buton hedefi 44px kalır. Açık/koyu temalarda aynı okunabilir tik renkleri korunur.

Koleksiyonum'daki **Serilerim** kartları referans görselin kompakt seri başlığı/sağda oran düzenini izler; mevcut tema ve turuncu vurgu korunur. Mobilde yatay kaydırılır, masaüstünde iki sütundur. `GET /collection/series` altı kapsamı sayfalı döndürür; yıl ve segment ayrıdır. Adet fiziksel kopya değil benzersiz sahip olunan varyanttır. Doğrulanmış kapsamda `1/5` ve backend yüzdesi; eksikliği bilinmeyen kapsamda `1/5 katalog kaydı`, açık belirsizlik etiketi ve yüzdesiz görünüm vardır. Kart mevcut kaldırılabilir `seriesScope` koleksiyon filtresine gider.

Ana sayfadaki üç KPI kutusu kaldırılmıştır; ayrıntılı sayılar İstatistikler'de kalır. `HomeSpotlight` mevcut özel katalog API'sinden yalnız 2027 + STH/TH/Chase için üç sınırlı sorgu yapar (her biri en fazla 8 varyant). Aynı SKU varyantları korunur. Slider oklar, seçki düğmeleri ve yatay kaydırma ile kullanılır; otomatik hareket yoktur. STH altın, diğer seçkiler turuncu vurguludur. Fotoğraf mevcut VehicleImage/CDN yetkileriyle yüklenir. Kısmi 2027 kaydı yeni piyasaya çıkmış veya tam üretici listesi olarak etiketlenmez. Veri yoksa gerçek olmayan bir tanıtım aracı üretilmez.

Seri kartları ana sayfa ve koleksiyonda aynı bileşendir; koyu nötr yüzey, seriden katalog görseli, kısa kapsam etiketi ve büyük varyant oranı kullanılır. Uzun belirsizlik paragrafı yerine Bilinen katalog etiketi ve erişilebilir açıklama vardır.

Devam güncellemesi: beyaz temada slider/seri kartı yüzeyleri `--surface/--text` kullanır; görsel yaklaşım koyu temada da korunur. Slider görseli çerçevesiz, büyük ve merkeze yakın entegredir. 5 saniyelik otomatik geçiş duraklatılabilir; odak/hover ve reduced-motion'da durur. Koleksiyon sayfasında seri vitrini üstte gösterilmez: Kart/Tablo/Serilerim sekmesiyle açılır. Seri içine girilince tüm varyantlar, sahip olunanlar başta ve tikli görünür. Garaj paylaşım ayarları Araç Ekle yanında ayar ikonuyla bulunur. Adres otomatik, kullanıcı adı isteğe bağlı profil ayrıntısıdır; görünen ad için açıklama vardır. Görünürlük iki seçim kartı ve paylaşım tercihleri switch kartlarıyla yönetilir. Yönetim alt sayfalarında ikonlu Admin Paneline Dön bağlantısı vardır.

## Topluluk sosyal görünümü

Topluluk masaüstünde doğrudan ana menüde, mobilde beşli alt navigasyondadır. Listelerim masaüstü ana menüde kalır; mobilde Diğer ve Profil üzerinden erişilir. `SocialCommunity.jsx` sosyal sayfanın düzenini, Community.jsx mevcut moderasyon/konu/garaj akışlarını içerir.

Topluluk açılışında onaylı konuların akışı; Akış / Takip Ettiklerim / Koleksiyoncular / Konular / Paylaşımlarım bölümleri bulunur. Sağ kolon profil düzenleme, gerçek koleksiyoncular ve topluluk rehberini gösterir; mobilde odak tek kolona geçer. Koleksiyoncu araması debounce ve server pagination kullanır; @kullanıcı adı, görünen ad ve garaj adı ayrıdır. Kartlarda gerçek sayaçlar ve yalnız izinli/onaylı vitrin fotoğrafları vardır. Boş akış sahte paylaşım veya kullanıcılarla doldurulmaz.

Kullanıcının sonraki onayıyla seçilmiş garaj paylaşımı uygulanmıştır; aşağıdaki sosyal profil bölümünü esas alın.


## Sosyal profil ve seçilmiş garajlar

SocialProfile.jsx kullanıcı adıyla profili, UUID ile ayrı garajı ve GarageManager'ı içerir. Profil üstünde avatar harfleri, görünen ad, @kullanıcı adı, takip düğmesi ve sayaçlar; Paylaşımlar/Garajlar/Listeler/Konular sekmeleri bulunur. Takipçi/takip edilen sayaçları bağlantı dizinini açar. Garaj kartları yalnız onaylı, izinli katalog fotoğraflarını veya temsili silüeti gösterir. Kişisel fotoğraflar ve CDN otomatik public kapak olmaz.

Koleksiyon → Toplulukta paylaş düğmesi açık kullanıcı aksiyonudur. PostComposer isteğe bağlı fotoğrafı yerelde önizler, izin başlangıçta boş ve göndermeden zorunludur. Admin fotoğrafı gördüğünü/uygunluğunu ayrıca işaretler. Onaydan önce public feed'de fotoğraf veya metin görünmez. Paylaşım kaydı ile konu aynı backend sistemi kullanır; soru/rehber türleri konular sekmesinde filtrelenir. Fiyat, not ve kişisel fotoğraf otomatik eklenmez. Konuşma, şikâyet ve itiraz mevcut moderasyon bileşenlerindedir.

Garaj araç seçimi mevcut erişilebilir CollectionListPicker modalını kullanır; başlık/rehber özelleştirilir, en fazla 200 seçimi tek transaction ile gönderir. Garajdan çıkarmak koleksiyondan çıkarmak değildir. Temalar ortak token'ları kullanır; yatay sekmeler mobilde kaydırılır, API sonuçları sayfalanır. Profil kapağı yükleme yoktur; her profile hazır 9 kapaktan (`client/public/covers`, 1500×500 JPEG) biri rastgele atanır, sahibi kapaktaki "Kapağı değiştir" butonuyla bunlar arasından seçer (`PUT /community/mine/cover`). Seri başarısından otomatik paylaşım oluşturma yoktur; avatar yoksa baş harfler gösterilir.

Garajdan veya profil koleksiyonundan açılan araç detayında geri bağlantısı "Garaja dön"/"Profile dön" olur (sessionStorage `hotcollect-vehicle-return`); katalogdan açılınca "Kataloğa dön" kalır. Garaja bağlı paylaşılan liste yoksa "Garajın listeleri" bölümü hiç gösterilmez.

Garaj kartları ve profil garaj kapakları ortak VehicleImage bileşenini kullanır: onaylı katalog katkısı, oturum varsa mevcut katalog arşivi, ardından temsili görsel. Oturumsuz görünüm yalnız izinli/onaylı public katkı uç noktasını kullanır; katalog arşivinin yetkisi genişletilmez, kişisel fotoğraf gösterilmez. Garaj araç kartı kalıcı variant_id ile /#vehicle/{id} detayına gider; oturumsuz kullanıcıda Google girişinin returnUrl değeri aynı detayı korur. Garajdan çıkar düğmesi bağlantının dışındadır.

Koleksiyona ekleme formunda seçilen garajlara paylaşım ayrı işlemdir. Fiziksel kopya kaydedildikten sonra garaj paylaşımı başarısız olsa da form kapanır ve koleksiyon yenilenir; kullanıcıya aracın kaydedildiği, paylaşımı Garaj ayarlarından tekrar deneyebileceği belirtilir. Koleksiyon kaydı başarısızsa form açık kalır ve garaj isteği gönderilmez.


## Ana sayfadan sosyal akışa geçiş
HomeCommunity.jsx ana sayfanın altında en çok üç onaylı paylaşımı, kısa metin ve varsa lazy görselle gösterir. Yazar bağlantısı profili, hikâye bağlantısı ilgili konuşmayı, Tümünü gör ise #community?tab=feed rotasını açar. Boş/hata/loading durumları gerçek veriye dayanır. Landing sayfasına sosyal/özel API erişimi eklenmez. Mobilde tek kolon, 720px üzerinde üç kolon ve tema token'ları kullanılır.

Topluluk sekmeleri Akış / Takip Ettiklerin / Keşfet / Konular adlarını kullanır; eski feed/following/explore URL değerleri korunur. Akış en yeni onaylı paylaşımlardır; kişiselleştirme iddiası yoktur. Keşfet alt türleri Koleksiyoncular / Garajlar / Listeler; arama debounce ve her tür server pagination kullanır. Paylaşım oluştur alanı yalnız Akış ve Konular sekmelerinde görünür.

Slider fotoğraf düzeltmesi: görsele uygulanan 1.3×/1.2× zoom ve fade maskeleri kaldırıldı. Desktop sağdaki %55 alanda, mobil tam genişlikte contain ve iç boşlukla gösterilir; araç/kartonet kırpılmaz, metin görselin üzerine binmez.

Slider taşma regresyonu: grid satırının intrinsic görsel boyuna büyümesi nedeniyle contain tek başına yetmez. Spotlight img kesin sınırlı alan içinde absolute inset ve calc ölçülerini kullanır; doğal en/boy veya grid minimumu görseli kapsayıcının dışına taşıyamaz.

Hesap itirazı: iki hesap ekranı ortak AccountAppeal formunu kullanır. Gönder yalnız backend canSubmit ve dolu açıklamayla açılır; pasiflik nedeni (bekleyen inceleme/kısıt olmaması) görünür. Başarısız gönderimde açıklama korunur, hata inline gösterilir. Hesap durumunu kontrol et hem session hem access/status ve itiraz sonucunu yeniler; kendi başına itiraz göndermez. Durum/karar etiketleri Türkçedir.

Silinmiş hesapta da açıklama yazılınca İtiraz gönder açılır. Hesap silme kararına itiraz açıklaması gösterilir; admin kuyruğunda Silinmiş hesap itirazı etiketi vardır. Bekleyen başvuru kuralı ve mevcut hesap erişim engeli korunur.

İtiraz yanıtlama penceresinde ortak AppealIdentity bileşeni ad, mevcut e-posta, @kullanıcı adı, profil adı, hesap durumu/kimliği, kayıt/itiraz tarihi ve kısıtlama gerekçesini gösterir. Kullanıcının özgün itiraz metni yanıt alanının üstündedir. Eksik/silinmiş bilgiler açık metinle belirtilir; mobile-first bilgi listesi dar ekranda tek kolona geçer. E-posta yetki yoksa gizlenir.


Hesap yönetimi güncel: Hesabı sil kaldırılmıştır; Pasife al / Yeniden aç veri koruyan durum işlemleridir. Pasife alma formu korunan veriyi açıklar. İtiraz modalında ayrı Kabul et ve hesabı aç / Reddet düğmeleri ve zorunlu açıklama vardır. Kullanıcı geçmişi Kabul edildi / Reddedildi / eski Yanıtlandı ayrımını gösterir. Eski yalnız metin yanıtları admin kuyruğunda yeniden karar bekler. Hesap durumu ekranındaki public hesap kimliği, eski anonimleştirilmiş kaydı güvenli eşleştirmeye yardımcı olur. Google provider subject veya başka hesapların kişisel verileri gösterilmez.

## Vitrin görünümü (web)
`client/src/vitrin.css`, `garage.css` üstüne gelen görünüm katmanıdır. Sol menü iki temada da antrasittir. Ürün fotoğraflarının beyaz zemini `mix-blend-mode: multiply` ile kart zeminine karışır. `bodyColor.js` katalogdaki renk adını renk noktasına çevirir; tanınmayan renkte nokta gösterilmez, renk adı her zaman yazıyla da verilir.

Üst çubuk sabittir ve masaüstünde Katalog dışındaki ekranlarda araç araması içerir; telefonda arama Ana Sayfa'dadır. Koleksiyon ve liste kartlarında ana eylemler üstte, simgeler altta, silme en sondadır. İstatistik dağılımları 760px ve üstünde açık gelir.

Mobil uygulama aynı görünümü kullanır: renkler `mobile/src/ui/theme.ts`, araç kartı ve fotoğraf zemini `mobile/src/ui/vehicle.tsx`, renk noktası tablosu `mobile/src/lib/body-color.ts` (web'deki `bodyColor.js` ile aynı kalmalı). Tarama sekmesi ortada turuncu düğmedir, liste görünümünde kart eylemleri tek satırdadır.

### Cam görünümü (web)
`client/src/cam.css`, `vitrin.css` üstüne gelen son görünüm katmanıdır ve palet aynıdır: yüzeyler yarı saydam olur, arkada sabit turuncu/altın/antrasit ışık durur. Gerçek bulanıklık yalnız içeriğin üstünde yüzen katmanlardadır (üst çubuk, alt menü, açılır menüler, pencereler, bildirimler); akıştaki kartlarda performans için yoktur. Ürün fotoğrafı zemini opak kalır. Saydamlığı azalt / yüksek karşıtlık tercihinde ve desteklemeyen tarayıcıda yüzeyler opak olur. Eski görünüme dönmek için dosyayı ve `App.jsx` içindeki import satırını kaldırmak yeterlidir. Mobil uygulamada yoktur.

### Küçük kartonet yazısı fallback'i
Web OCR normal yöntemlerden aday çıkaramazsa, yerel kontrast ve bağlı piksel bileşenleriyle küçük yatay yazı bölgeleri aranır (`ocr/labelRegions.js`). Arka plan gölgeleri için yerel parlaklık farkı kullanılır; örnek resme/araç adına ait koordinat veya sözlük yoktur. Örnekleme en fazla 900×1200 ve 600 bin piksel, bölge sayısı 14 ile sınırlıdır. Hepsi bir kez okunur; aday çıkmazsa ilk 8'i eğikliği düzeltilerek, ilk 6'sı ayrıca küçük boyda yeniden okunur. Bölgeler zeminin düzlüğüne göre sıralanır, çünkü isim düz etikete basılıdır, araç ve çizim kenarları ise dalgalı zemindedir. 5 pikselden alçak çizgiler elenir. Her eşikte en fazla 800 küçük bileşen işlenir. Beyaz kenarlık ve 1.3× yatay genişletme sıkışık fontlara yardımcı olur. Genel ürün kodu/model güven eşiği düşürülmez: bu ek yol yalnız en az iki güvenli kelimeli satırları veya uzun tarafı net okunan eğik çizgili adları (24/SEVEN) mevcut yüksek güvenli anchor + backend fuzzy katalog aramasına verir. Net okunamayan satırlar yalnız son adımdaki tam ad karşılaştırmasına girer. Kullanıcı varyantı onaylamadan kayıt oluşturulmaz. Orijinal fotoğraf değiştirilmez veya bu işlem için yüklenmez. Kartonetsiz akış değişmez.

Gerçek örnek regresyonu: kullanıcının verdiği 421×631 WebP'de daha önce sıfır aday çıkarken yeni yol Audi / RS 6 / Avant metnini katalog sorgusu adayı olarak çıkarır. Bu, kesin renk/yıl/varyant tanıma garantisi değildir. Dosya repository'ye eklenmez; `HOTCOLLECT_OCR_PHOTO` ve `HOTCOLLECT_OCR_EXPECTED_MODEL` ile mevcut `local supplied card` testi çalıştırılır; trace/screenshot/video kapalıdır. Bu ekran testi gerçek Tesseract ve stub katalog API kullanır; üretim kataloğunda bu model ailesinin bulunduğu ayrıca salt okunur sorguyla kontrol edilmiştir. Gerçek iPhone Safari/native cihaz testi yapılmış sayılmaz.

### Derin okuma geçişi (web)
Etiket ve tam kare okumaları katalogda sonuç vermezse `carded.js` içindeki `deep` üçüncü geçiş olarak çalışır; önceki geçişte okunmuş ama katalogda bulunmayan yazılar (araç üstü çıkartma, satıcı reklamı) artık adın aranmasını engellemez. Geçişte: normal okumada yeri bulunan geniş harfli satırlar 0,55× daraltılıp yeniden okunur, koyu zemindeki açık yazılar ters çevrilmiş kopyada aranır (sonuç çıkmazsa bir kez de renk kanallarının en parlağıyla, çünkü siyah üstündeki kırmızı yazı gri tonda kaybolur), sağ kenardaki dikey yazı 90° döndürülüp okunur. Dikey yazı çoğu kartonette seri adı olduğundan ondan yalnız tam/ön ek ad araması yapılır, benzerlik araması yapılmaz. Satır başındaki "Hot Wheels", ™/® işaretinden sonrası ve harf olarak okunmuş işaret ("TRUCKTM") atılır, kalan ad aranır. Tarama 60 saniyede kesilir; 40 saniyeden sonra yeni bölge okunmaz, böylece o ana kadar okunanlar yine katalogla karşılaştırılır.

### Mobil okuma adımları
Mobilde yazıyı iPhone'da Vision, Android'de ML Kit okur; ikisi küçük yazıda Tesseract'tan güçlüdür, bu yüzden adımlar daha azdır (`mobile/src/lib/card-scan.ts`, `STEPS`). Her adım bir öncekinin sonucu katalogda bulunmazsa çalışır:
1. Alt %42.
2. Fotoğrafın tamamı.
3. Alt orta bölüm 3 kat büyütülür; alt %45 ayrıca renk kanallarının en parlağı ters çevrilerek okunur (koyu karttaki beyaz veya kırmızı yazı).
4. Orta iki bant 2 kat büyütülür (kart karenin bir kısmını kaplıyorsa), sağ %40 döndürülerek okunur (dikey ad).

Büyütülmüş görselin uzun kenarı 3600 pikseli aşmaz. 40 saniyeden sonra yeni adım başlamaz. Görsel hazırlığı `mobile/modules/card-ocr` içindedir ve bellekte kalır.

### Katalog arama sırası (web ve mobil)
Sıra iki istemcide de `catalogSteps` ve `lastSteps` içindedir (`client/src/ocr/cardText.js`, `mobile/src/lib/card-text.ts`); biri değişince diğeri de değişmelidir. İlk sonuç veren arama taramayı bitirir. Her okuma geçişinden sonra:
1. Ürün kodu.
2. Tam ad. Aynı satırın daha uzun okunuşu ("'96 PORSCHE CARRERA") kısa olandan, çok kelimeli ad tek kelimeden önce denenir. Adın önünde yıldan kalma bir rakam varsa ("3 CHEVY SILVERADO") satır, kısa ad aranmadan önce `ocrLoose` ile karşılaştırılır; yoksa "'83 Chevy Silverado" yerine başka bir araç olan "Chevy Silverado" bulunur.
3. Yarım kalmış çok kelimeli adın baş kısmı.
4. Net okunmuş satırların tam katalog adlarıyla karşılaştırılması (`ocrLoose`).
5. Emin olunan tek kelime çevresinde benzerlik (`ocrFuzzy`). Mobilde bu adım bütün geçişlerden sonraya kalır, çünkü telefon okuyucuları sonraki geçişte adı çoğu zaman tam okur.

Bütün geçişler sonuçsuzsa net olmayanlar dahil en fazla 24 kısa satır birlikte `ocrLoose` ile karşılaştırılır, en son tek kelimelik adların baş kısmı aranır. "SILVER SERIES" gibi yalnız seri olan satırlar aranmaz, ama "SLS AMG COUPE BLACK SERIES" addır. "HW ..." satırları diğer adlardan sonra ve yalnız yazıldığı gibi aranır.

### Kartonet okumanın bilinen sınırları
Ölçümler katalogdaki kartonet fotoğraflarının 421×631 piksele küçültülmüş kopyalarıyla yapıldı; bu, telefon fotoğrafından çok daha küçüktür. 2026-12-28'de web 144 kartonetin 133'ünü, iPhone simülatörü 137'sini, Android öykünücüsü 135'ini ilk beş öneride buldu ([mobil ayrıntı](MOBILE_TEST_RESULTS.md)). Bu boyda okunamayanlar: 3-5 piksellik koyu zeminde koyu yazılar ve üstünde tek araç adı olmayan çoklu paketler. Katalogda olmayan araçta sonuç çıkmayabilir veya benzer adlı araçlar önerilebilir; bu yüzden seçimi her zaman kullanıcı yapar. Aynı adla çok varyant varsa en yeni beşi gösterilir, eski olan için elle arama gerekir.

Mobil web alt menüsü beş eşit `minmax(0,1fr)` sütun kullanır; ikon/etiket merkezleri metin uzunluğundan bağımsızdır. Dar ekranda yazı boyutu uyarlanır; gerekirse görsel etiket kısalırken bağlantının aria-label değeri tam kalır. 44px dokunma yüksekliği ve alt safe-area korunur. `bottom-nav.spec.js`, 320/390/768px ve light/dark kombinasyonlarında eşit genişlik, merkezleme ve yatay taşmayı kontrol eder; native cihaz testi değildir.

### Çoklu dil
Web ve native aynı `localization/` kaynaklarını kullanır; [I18N](I18N.md). Dil seçici 44px hedefi ve açık/karanlık temayı korur. Çeviri için ekran remount edilmez; input değerleri/React key ve katalog kimlikleri çevrilmez. Dil değişiminde yeni namespace hazırlanırken mevcut form state'i korunur. Resmî adlar aynı kalır; yerel renk/kategori etiketleri yalnız gösterim ve arama eşanlamıdır.


Dil seçici web ve native'de küre ikonu + TR / EN kısaltması + açılır ok ile kompakt gösterilir. Web native HTML select kullanır; erişilebilir adı Dil / Language ve seçeneklerin tam isimleri korunur. Dokunma yüksekliği en az 44px; renkler mevcut açık/koyu tema token'larından gelir. Dil tercihi/senkronizasyon davranışı değişmez.

Telefon kullanım geri bildirimleri: [MOBILE_FEEDBACK](MOBILE_FEEDBACK.md). Kartonetsiz taramada iki ayrı açı kutusu, üç satırlık açılır izin metni ve tüm çeşitler için katalog geçişi kullanılır. Admin menüsü ikonlu/aranabilir; benzer araç fotoğrafları açılır galeride incelenir.

### Araç detayından seri gezinmesi

Araç detayındaki resmî seri adı tıklanabilir bir etikettir; `#series` ekranına seri adı + yıl + segment kapsamıyla gider. Aynı adlı başka yıllar/ürün grupları karıştırılmaz, null kapsam alanları URL'de uydurulmaz. Seri ekranı mevcut API ile tüm varyantları sahip olunanlar önce gösterir; doğrulanmamış kapsamın yüzdesi üretilmez.

Detayın altında «Bu seriden koleksiyonundakiler» yatay küçük kartları bulunur. Mevcut koleksiyon API'si `stat=seriesScope`, `pageSize=7` ile yalnız kullanıcının kayıtlarını getirir; açık varyant çıkarılıp en fazla altısı gösterilir. SKU/ad benzerliğiyle birleştirilmez, mevcut VehicleImage fotoğraf/placeholder davranışı kullanılır. Başka araç yoksa boş vitrin çizilmez; seri etiketi kullanılabilir kalır. Karttan açılan aracın geri bağlantısı seriye döner; seri sayfalaması korunur. Katalogdan normal araç açılması önceki seri dönüş bağlamını temizler. Türkçe/İngilizce, tema, klavye ve 44px seri bağlantısı korunur.

### Kompakt web tarama ekranı

Tarama türü seçilince tek başlık ve 44px rehber/tür seçimi kontrolleri gösterilir. Telefonlarda fotoğraf yüksekliği `svh` ve safe-area değerlerine göre sınırlanır; önizleme `contain` kullanır, OCR/AI'ye giden fotoğrafı değiştirmez. Fotoğraf eklenince eski buton konumuna kaydırmak yerine ekranın üstündeki fotoğraf + izin + 56px analiz düğmesi bütünü gösterilir. Kartonetsiz iki açı kutusu korunur; telefonlarda kamera/galeri ikon düğmelerinin erişilebilir isimleri kalır. İzin varsayılanı, tam metin ve açma/kapatma davranışı korunur.

Elle arama ve fotoğraf değiştirme turuncu çerçeveli, içeriğe göre yükseklik alan kompakt seçeneklerdir. Açıklama iki satırla sınırlıdır, dokunma alanları en az 44px'tir; web kartonetli akışından Atla kaldırılmıştır. Sayfa kökünde yatay taşma engellenir; grid/flex çocukları daralabilir ve dar telefonda menü ekran sınırları içinde açılır. Araç vitrinleri ve sosyal sekmeler gibi kendi içinde kaydırılan alanlar korunur. `scan-compact.spec.js` 320/375/390 telefon yüksekliği, izin ve 15 ana ekranın 320/390/768/1280 genişlikte iki tema kontrolünü yapar. Gerçek iPhone Safari testi değildir.

### Tarama aday kartları

OCR ve AI adayları koleksiyonla aynı VehicleCard görsel dilini kullanır. Tarama kapsamındaki `scan-candidate-card` sınıfı başlık, renk/yıl/seri, jant ve SKU bilgisini aksiyonlardan ayırır; metadata footer flex satırına konmaz. Jant bilgisi en fazla üç satır önizlenir, tam bilgi araç seçiminde/detayında okunabilir. Kartonetli sonuçta «Bu araç» tam genişlikte en az 44px düğmedir; karşılaştırma tarama kartında gösterilmez. Kartonetsiz mevcut koleksiyon/liste aksiyonları ayrı tam genişlikte satırlardır. 160px altına sıkışacak kartlar tek sütuna geçer; genel katalog/koleksiyon kartlarının düzeni değişmez. `carded-ocr.spec.js` uzun Subaru adı/jant bilgisiyle OCR, kartonetli AI ve kartonetsiz AI sonuçlarını sentetik yanıtlarla 320/375/390/768 genişlikte iki temada sınar; gerçek Gemini veya iPhone Safari doğrulaması değildir.
