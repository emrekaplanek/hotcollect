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
Tür seçimi Carded/Loose açıkça backend'e gider. `ScanArtwork` tür seçimi, boş çekim ekranı, ilk çekim rehberi ve landing tanıtımında kullanıcı tarafından sağlanan illüstrasyonları gösterir. `userasset/` orijinalleri korunur; `client/src/assets/scan/` altında 480/900px JPEG kopyaları srcset ile sunulur. Yan görünüm yalnız destekleyici detay örneğidir; ilk çekim yönünü değiştirmez. Siyah arka planlı görseller canlı kamera overlay'ine konulmaz; şeffaf SVG kılavuz korunur ve hiçbir illüstrasyon analiz isteğine eklenmez. Her tür için ilk rehber ayrı localStorage anahtarıdır. Rehber kısa SVG doğru/yanlış örnekleri sunar. Carded: üstten paralel, tüm kartonet, net yazı, yansımasız. Loose: ön sağ çapraz45°, hafif yukarıdan, sade mat zemin. Ek açılar yalnız backend önerisinde sunulur. Mevcut SVG ek açı etiketi gösterir; tüm ek açılar için ayrı teknik çizim henüz hazırlanmadı.

Kamera MediaDevices ile arka kamerayı tercih eder; permission/device hatalarında galeri/native capture fallback sürer. Kamera değiştirme ve torch yalnız capability varsa görünür. Rehber kapatılıp açılır; kamera görüntüsünden bağımsız SVG DOM katmanıdır. Snapshot canvas yalnız video frame'ini çizer; overlay asla fotoğrafa işlenmez. Çıkışta/unmount'ta track.stop; sekme arka plana giderse de kaynaklar bırakılır. HTTPS gerekir; localhost geliştirme istisnasıdır. Gerçek iOS/Android cihaz testi yapılmadan destek doğrulanmış sayılmaz.

Galeri dosya seçiminde format/boyut kontrolü, önizleme, merkezden kontrollü kırpma60–100%,90° döndürme, değiştirme/kaldırma sunulur. Ürün yazıları kaybolmaması için uyarı vardır. Kalite uyarıları yalnız yaklaşık çözünürlük ve ortalama parlaklıktır; blur/kadraj/ışıltı tespiti yapılmış gibi sunulmaz. Backend decoding güvenlik kontrolünün yerine geçmez.

Analizde tarama çizgisi ve gerçek tek isteğin sürdüğünü anlatan durum vardır. Ayrı backend stage event stream yok; sahte yüzde veya tamamlandı izlenimi verilmez. Aynı ekranda buton tekrar basımı kapalı, backend kullanıcı/fotoğraf hash dedup vardır. Sonuç üstünde kullanıcının görseli, aşağıda katalog adayları ve ayırt edici özellikler. Gemini tahminleri ayrı açılır bölümde. Hiçbiri her zaman mevcut; kullanıcı onayı olmadan ekleme yok.

## Erişilebilirlik ve performans
44px minimum hedef, label, dialog, skip link, live status toast, klavye odak halkası ve reduced-motion desteklenir. Rarity metinle ifade edilir. SVG'lerde anlamlı açıklama vardır. Lazy image ve route code splitting uygulanır. Pagination24; katalog belleğe topluca alınmaz. Modal içerikleri ve uzun JSON yatay taşmadan kırılır. WCAG2.2 AA hedeflenir; otomatik kontroller tam uygunluk sertifikası değildir.

## Kartonetli taramada cihaz içi OCR

`Scan.jsx` yalnız `Carded` için `screens/CardedScan.jsx` akışını gösterir; tek kamera/galeri fotoğrafını kullanır. Tesseract.js 7 ve İngilizce LSTM modeli analiz düğmesine basılınca yüklenir. `ocr-assets.js` worker, SIMD/relaxed-SIMD ve standart WASM çekirdeklerini ve dil verisini build çıktısına koyar; runtime üçüncü taraf CDN kullanmaz. Yalnız `/ocr/` yanıtlarında worker için `wasm-unsafe-eval` izni vardır; sayfa script politikası sıkı kalır. Tesseract dil modeli IndexedDB'de önbelleklenir, fotoğraf ve OCR metni saklanmaz/loglanmaz. Varsayılan alt %42 yazı alanıdır; aday bulunmazsa aynı fotoğrafın tamamı yerelde okunur. Farklı kart tasarımları için doğrudan tam fotoğraf seçilebilir.

`ocr/cardText.js` yüksek güvenli tam ürün kodlarını ve kısa model adı adaylarını çıkarır. Logo/seri sıra numarası/telif yılı aday değildir. Mevcut `/catalog` API'si `ocrSku` ile tam kod, yoksa `ocrModel` ile noktalama/büyük-küçük harften arındırılmış tam model eşleşmesi yapar; en fazla beş farklı `variant_id` döner. Renk/jant bilgileriyle son seçim kullanıcıdadır. Aynı SKU çeşitleri birleşmez, otomatik koleksiyon kaydı yapılmaz.

Kartonet karenin yalnız bir kısmını kaplıyorsa (elde/raf fotoğrafı) isim küçük kalır. İlk okumalar aday vermezse veya tam kare okumasına geçilince `ocr/carded.js` fotoğrafı üst üste binen yatay bantlar halinde yaklaşık 2,5 kat büyütüp gri tonda tekrar okur. İsim gibi görünen satırları (en az iki kelime, biri yüksek güvenli) tek satır olarak yeniden okur; ™ gibi işaretler bir kelimenin güvenini düşürse de tam ad kurtarılır. Bu adım tek seferliktir ve görüntü cihazdan çıkmaz.

OCR aday vermezse, yalnız Google gönderim izni varsa aynı fotoğraf mevcut Gemini akışına bir kez gider. İzin verilmemişse açık `Gemini ile dene` seçeneği ve izin kutusu sunulur. Hata/kota/boş sonuç tekrar çağrı oluşturmaz; `Elle ara` (debounce ile mevcut katalog API'si) ve `Atla` kullanılabilir. OCR worker'ı işlem sonunda bırakılır. Kartonetsiz prompt, fotoğraf akışı ve alt yüz ek açı davranışı değiştirilmez.

Testler sentetik fotoğraflarla mevcut tarama ekranında çalışır. Gerçek Tesseract, model önbelleği ve ağ istekleri Chrome üzerinde doğrulanır; Gemini çağrıları taklit edilir. Mobil Chrome emülasyonu gerçek iPhone Safari testi değildir; iPhone kamera/galeri, WASM bellek sınırları ve Safari önbellek davranışı gerçek cihazda ayrıca doğrulanmalıdır.

Tarama ekranında `ScanMethod` bilgi kartı işlemin kaynağını açıkça gösterir: cihaz içi görsel tarama (OCR), katalog eşleştirme, AI taraması (Gemini), elle arama. Tamamlanan/önbellekten gelen gerçek AI sonucu ile demo yanıtı ayrıdır. Demo yanıtından aday üretilmez ve gerçek analiz yapılmış gibi gösterilmez; otomatik yeni Gemini denemesi başlatılmaz.

Kartonet tarama ekranı kısa yöntem/durum bilgisi ve tek analiz izni gösterir; teknik açıklamalar ürün akışında yer almaz. Okuma alanı seçimi Tarama ayarları altında açılır. Küçük yazıda önce metin satırları tespit edilir, yalnız bu satırlar büyütülüp iki tek-satır OCR düzeninde yeniden okunur. Çeviri ayıracından sonraki etiketler model adına veya güven ortalamasına katılmaz. Aynı fotoğrafın orijinali korunur. Yerel özel fotoğraf regresyon testi `HOTCOLLECT_OCR_PHOTO` ve `HOTCOLLECT_OCR_EXPECTED_MODEL` ile çalışır; fotoğraf depoya girmez ve bu modda trace/video/otomatik ekran görüntüsü kapalıdır.

## Admin onaylı fotoğraf katkısı
`PhotoContribution.jsx` detay ekranından veya kartonet taramasında koleksiyona ekleme sonrasında aynı görselle açılır. Araç adı/kod/yıl/renk/jant ve görsel karşılaştırılır; araç doğrulaması ve paylaşım izni önceden işaretli değildir. Gönderim Pending olur, admin onayına kadar katalogda görünmez. `PhotoContributions.jsx` admin panelinde sayfalı kuyruk, görsel ve katalog ayrıntıları, gerekçe, uygunluk doğrulaması ve Onayla/Reddet sağlar. Profil Hot Point toplamını gösterir; onay bildirimi 1 puanı açıklar. Aynı kullanıcı/varyant veya görsel tekrar puan kazandırmaz. Kişisel fotoğraf yükleme ayrı kalır.

Küçük/eğik kartonet model yazıları sparse OCR tarafından hiç bulunamazsa, satır kutusuna bağımlı olmayan alt kartonet bantları yerel olarak büyütülüp tek satır modunda okunur. Geniş ve merkez bantlar sınırlı sayıda denenir; tam kare seçeneği korunur. Güven eşiği ve katalogda normalize tam eşleşme korunur. Bu ön işleme yalnız OCR kopyasında uygulanır; orijinal fotoğraf değişmez ve dışarı gönderilmez.

### Sade kartonet sonuç ekranı
Eşleşme geldiğinde `CardedScan` yalnız “Aracını seç” başlığını, kompakt görsel/AI/elle arama rozetini ve en fazla beş adayı gösterir. Tarama düğmesi, ayarlar, izin kutusu ve tekrar eden durum metinleri bu aşamada kaldırılır. Kartta jant/kod ve tek “Bu araç” aksiyonu bulunur; koleksiyona/listeye ekleme ve detaylar seçim dialogunda açılır. Hiçbiri/elle arama görünür kalır; yeniden tarama, fotoğraf değiştirme ve atlama “Diğer seçenekler” altındadır. Tekrar tarama seçimi kendiliğinden OCR/AI başlatmaz; mevcut Gemini izin ve tek çağrı sınırı korunur. Kartonetsiz ekran ve iş akışı değişmez.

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
- İlk boş koleksiyonda üç adımlı başlangıç rehberi görünür. Rehberin kapatılması hesap başına yalnız bu tarayıcıda saklanır; Diğer → Yardım ve Gizlilik üzerinden yeniden okunabilir. Mobil ve masaüstü menüde koleksiyonun adı “Koleksiyonum”, özet ekranı “Ana Sayfa”dır.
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
