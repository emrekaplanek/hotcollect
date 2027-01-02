# Mobil özellik eşitliği matrisi

- Web başlangıç commit'i: `4e3ca62` (2026-12-23). Teslimden önce `git diff 4e3ca62 -- client/src src migrations` ile yeniden karşılaştırılır.
- Kaynak: `client/src` ekranları ve `src/HotCollect.Api/Presentation` uçları. Eski belgelerdeki "yapılacak" notları değil, çalışan kod esas alındı.
- Mobil: React Native + TypeScript + Expo SDK 55, `mobile/`. Mimari: [MOBILE_ARCHITECTURE](MOBILE_ARCHITECTURE.md).
- Uçlar `/api/v1` altındadır. Rol sütunu görünürlüğü anlatır; yetkiyi her istekte backend uygular.

## Durumlar

`Not Started`, `In Progress`, `Implemented` (kod var, o platformda uçtan uca doğrulanmadı), `Verified` (o platformda çalışırken doğrulandı), `Blocked` (nedeni yazılı), `Not Applicable` (gerekçesi yazılı).

Bir satır, yalnız kod yazıldığı veya birim testi geçtiği için `Verified` olmaz. `Verified`, iOS simülatöründe veya Android öykünücüsünde, sentetik hesapla ve test veritabanıyla görüldü demektir; gerçek cihaz denemesi değildir.

Son durum (2026-12-29): 164 satır, 3 satır iki platformda da `Not Applicable`. iOS'ta 33, Android'de 37 satır `Verified`. Kısmen denenen satırlar `Implemented` bırakıldı; ayrıntı [MOBILE_TEST_RESULTS](MOBILE_TEST_RESULTS.md) içinde. 2026-12-28'de üyelik için Ü bölümü (8 satır) eklendi. Web'in `4e3ca62` sonrası tek değişikliği (açık oturumlar ve fotoğraf alanı) AUTH-13 ve AUTH-14 olarak eklendi.


## 0. Oturum, hesap ve uygulama kabuğu

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| AUTH-01 | Google ile giriş | LandingPage, `/auth/google` | `/auth/google`, yeni `/auth/mobile*` | Ziyaretçi | Giriş ekranı, sistem tarayıcısı | Verified | Implemented | MobileAuthTests, lib.test | Sentetik Google ile doğrulandı, gerçek Google hesabı denenmedi. Android'de tarayıcı sayfası geçilmedi |
| AUTH-02 | Her girişte hesap seçici | `Prompt=select_account` | `/auth/google` | Ziyaretçi | Giriş ekranı | Implemented | Implemented | GoogleSettingsTests | AUTH-01 |
| AUTH-03 | Giriş iptali ve hata durumu | `/?authError=google` | `/auth/mobile` | Ziyaretçi | Giriş ekranı hata/iptal mesajı | Implemented | Verified | MobileAuthTests, lib.test | - |
| AUTH-04 | Girişten sonra hedefe dönüş | `returnUrl` | istemci | Ziyaretçi | Saklanan hedef rota | Verified | Verified | lib.test | - |
| AUTH-05 | Oturum süresi, 401 ve güvenli çıkış | App.jsx, AccountMenu | `/session`, `/logout` | Kullanıcı | Oturum sağlayıcı | Verified | Implemented | MobileAuthTests, lib.test | AUTH-01 |
| AUTH-06 | Oturum bağlantı hatası ve yeniden deneme | App.jsx session error | `/session` | Hepsi | Kapı ekranı | Implemented | Verified | - | - |
| AUTH-07 | İlk girişte kullanıcı adı | UsernameSetup | PUT `/community/mine/username` | Kullanıcı | Kullanıcı adı ekranı | Verified | Verified | flows.test | - |
| AUTH-08 | Kısıtlı hesap ekranı | RestrictedAccount | GET `/access/status` | Aktif olmayan | Hesap durumu ekranı | Implemented | Verified | flows.test | - |
| AUTH-09 | Hesap itirazı gönderme, geçmiş ve sonuç | AccountAppeal | POST `/access/appeals` | Aktif olmayan, topluluk kısıtlı | Hesap durumu ekranı | Implemented | Verified | flows.test | - |
| AUTH-10 | Hesap durumunu yenileme, kabul sonrası erişim | AccountStatusRefresh | `/session`, `/access/status` | Aktif olmayan | Hesap durumu ekranı | Implemented | Implemented | flows.test (sahte backend) | - |
| AUTH-11 | Uyarılar ve topluluk kısıtı bilgisi | AccountStanding | `/access/status` | Kullanıcı | Ayarlarım | Implemented | Implemented | - | - |
| AUTH-12 | Yerel geliştirme profilleri | Profile.jsx | POST `/development-login/{id}` | Development ve doğrulanmış yönetici | Yok | Not Applicable | Not Applicable | - | yalnız yerel web geliştirme aracı, cookie şemasına bağlı. Üretimde yok |
| AUTH-13 | Açık oturumları görme, uzaktan kapatma | Sessions.jsx (Ayarlarım) | GET `/sessions`, DELETE `/sessions/{id}`, POST `/sessions/revoke-others` | Kullanıcı | Ayarlarım | Verified | Implemented | HardeningTests, sessions.spec, screens.test | Android'de liste görüldü, kapatma denenmedi |
| AUTH-14 | Fotoğraf alanı bilgisi | Profile.jsx | GET `/photo-storage` | Kullanıcı | Ayarlarım | Verified | Verified | HardeningTests | - |
| AUTH-15 | Hesabı kalıcı silme | DeleteAccount.jsx (Ayarlarım, Hesap durumu) | POST `/account/delete` | Kullanıcı, kısıtlı hesap. Kurucu hariç | Ayarlarım, Hesap durumu | Verified | Verified | AccountDeletionTests, delete-account.spec, screens.test | - |
| AUTH-16 | Apple ile giriş | Web'de yok | POST `/auth/mobile/apple` | Herkes | Karşılama | Blocked | Not Applicable | AccountDeletionTests, lib.test (sahte Apple) | Apple Developer hesabı gerekir. Android'de Google yeterli |
| APP-01 | Ana gezinme (Ana sayfa, Katalog, Araç Tara, Koleksiyon, Topluluk) | App.jsx | - | Kullanıcı | Alt sekmeler | Verified | Verified | - | - |
| APP-02 | Diğer menüsü ve yetkiye bağlı yönetim girişi | App.jsx, AccountMenu | `/session` permissions | Kullanıcı | Diğer ekranı | Verified | Verified | - | - |
| APP-03 | Hot Point rozeti (toplam 0 ise gizli) | App.jsx | `/hot-points` | Kullanıcı | Başlık rozeti | Implemented | Implemented | - | - |
| APP-04 | Açık, Koyu, Sistem teması | tokens.css, Profile | - | Hepsi | Tema sağlayıcı | Verified | Verified | - | - |
| APP-05 | Bildirim (toast), işlem kilidi ve hata mesajı | App.jsx `act` | - | Hepsi | `useAct` | Implemented | Implemented | screens.test (çift dokunma) | - |
| APP-06 | Hesap değişince kullanıcıya özel önbelleği temizleme | App.jsx | - | Kullanıcı | Oturum sağlayıcı | Implemented | Implemented | - | - |
| APP-07 | Oturumsuz tanıtım ekranı | LandingPage.jsx | - | Ziyaretçi | Karşılama ekranı | Verified | Verified | - | - |
| APP-08 | Bakım: tarayıcı kısayolları, sekmede aç, hash rotaları | App.jsx | - | - | Yok | Not Applicable | Not Applicable | - | tarayıcıya özgü. Native geri hareketi ve derin bağlantı karşılar |

## A. Ana sayfa

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| HOME-01 | Başlangıç adımları ve kapatma (web: hesap başına tek bildirim, `guide_seen`; mobil: ana sayfada kart, cihazda saklanır) | GettingStarted, GuideNotice | `/collection`, `/community/mine/guide-seen` | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |
| HOME-02 | Vitrin (otomatik geçiş, duraklat, azaltılmış hareket) | HomeSpotlight | `/catalog?year&rarity&pageSize=8` | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |
| HOME-03 | Araç arama kutusu ve Araç Tara bağlantısı | App.jsx | - | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |
| HOME-04 | Son eklenen araçlar | App.jsx | `/collection` | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |
| HOME-05 | Seri ilerlemesi | CollectionSeries | `/collection/series` | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |
| HOME-06 | İstek listesi önizlemesi | WishlistPreview | `/lists/{id}/items` | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |
| HOME-07 | Katalogdan rastgele araçlar | App.jsx | `/catalog?sort=random` | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |
| HOME-08 | Topluluktan son üç paylaşım | HomeCommunity | `/community/content?latest=true&pageSize=3` | Kullanıcı | Ana sayfa | Implemented | Implemented | - | - |

## B. Katalog ve araç detayı

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| CAT-01 | Arama (300 ms gecikme) | Catalog | GET `/catalog?q=` | Kullanıcı | Katalog | Implemented | Verified | - | - |
| CAT-02 | Çoklu filtreler (marka, yıl, seri, renk, tip, nadirlik) | Catalog | `/catalog`, `/catalog/facets` | Kullanıcı | Filtre sayfası | Implemented | Implemented | lib.test (etiketler) | - |
| CAT-03 | Model, sahiplik ve istek listesi filtreleri | Catalog | `/catalog` | Kullanıcı | Filtre sayfası | Implemented | Implemented | - | - |
| CAT-04 | Filtre etiketleri, tek tek ve toplu temizleme | Catalog | - | Kullanıcı | Katalog | Implemented | Implemented | lib.test | - |
| CAT-05 | Sıralama (rastgele, ad, yıl, marka) | Catalog | `sort`, `seed` | Kullanıcı | Katalog | Implemented | Implemented | lib.test | - |
| CAT-06 | Sayfalama ve sayfa boyutu | Pager | `page`, `pageSize` | Kullanıcı | Katalog | Implemented | Implemented | - | - |
| CAT-07 | Kayıtlı filtreler: kaydet, uygula, sil | SavedFilters | yerel depo | Kullanıcı | Filtre sayfası | Implemented | Implemented | - | - |
| CAT-08 | Aynı SKU'lu varyantları ayrı gösterme | Catalog | `variant_id` | Kullanıcı | Katalog, tarama | Implemented | Implemented | flows.test (koleksiyonda) | - |
| CAT-09 | Boş, hata ve yükleniyor durumları | Resource, Skeleton | - | Kullanıcı | Ortak bileşen | Implemented | Implemented | - | - |
| CAT-10 | Araç görseli: onaylı fotoğraf, yerel görsel, temsili görsel | VehicleImage | `/photos/{id}`, `/local-images/*`, `/community/photos/{id}` | Kullanıcı, ziyaretçi | VehicleImage | Verified | Implemented | - | - |
| CAT-11 | Karşılaştırma tepsisi (en çok 4) ve tablo | Compare | `/catalog/{id}` | Kullanıcı | Karşılaştır | Implemented | Implemented | - | - |
| DET-01 | Araç bilgileri, bilinmeyen/boş/eksik ayrımı | Detail | GET `/catalog/{id}` | Kullanıcı | Araç detayı | Verified | Verified | - | - |
| DET-02 | Galeri ve tam ekran görsel | VehicleGallery | `/local-images/gallery/{id}` | Kullanıcı | Araç detayı | Verified | Implemented | - | - |
| DET-03 | Koleksiyona ekleme ve yeni kopya | Detail, AddModal | POST `/collection` | Kullanıcı | Ekleme sayfası | Verified | Verified | lib.test | - |
| DET-04 | Eklerken garajlara da ekleme, kısmi hata | GarageQuickPick, addCollectionWithGarages | POST `/community/spaces/{id}/members` | Kullanıcı | Ekleme sayfası | Implemented | Verified | lib.test | - |
| DET-05 | Listeye ekleme | Detail | POST `/lists/{id}/items` | Kullanıcı | Liste seçimi | Verified | Implemented | - | - |
| DET-06 | Bilgi düzeltme önerisi | CatalogChangeRequest | POST `/catalog/{id}/change-requests` | Kullanıcı | Düzeltme sayfası | Implemented | Implemented | - | - |
| DET-07 | Katalog fotoğrafını şikâyet etme | Detail | POST `/photos/{id}/reports` | Kullanıcı | Şikâyet sayfası | Implemented | Implemented | - | - |
| DET-08 | Araçtan topluluk paylaşımı | PostComposer | POST `/community/content` | Kullanıcı | Paylaşım sayfası | Implemented | Implemented | - | - |

## C. Koleksiyon

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| COL-01 | Kart ve liste görünümü | Collection | GET `/collection` | Kullanıcı | Koleksiyon | Implemented | Implemented | - | - |
| COL-02 | Arama ve tüm filtreler | Collection, collectionFilters | `/collection`, `/collection/facets` | Kullanıcı | Koleksiyon filtreleri | Implemented | Implemented | lib.test | - |
| COL-03 | Filtre etiketleri, kaldırma ve temizleme | Collection | - | Kullanıcı | Koleksiyon | Implemented | Implemented | lib.test | - |
| COL-04 | Sayfalama ve filtreye uyan kopya sayısı | Collection | `matching_quantity` | Kullanıcı | Koleksiyon | Implemented | Implemented | - | - |
| COL-05 | Fiziksel kopyalar: görüntüle, düzenle, sil | Copies, InstanceForm | `/collection/{id}/instances`, `/instances/{id}` | Kullanıcı | Kopyalar sayfası | Implemented | Implemented | - | - |
| COL-06 | Mükerrer kayıt uyarısı ve bilinçli kopya | AddModal | 409, `addCopy` | Kullanıcı | Ekleme sayfası | Implemented | Implemented | - | - |
| COL-07 | Kopyaya kişisel fotoğraf | Copies | POST `/photos` | Kullanıcı | Kopyalar sayfası | Implemented | Implemented | - | - |
| COL-08 | Toplu seçim ve listeye ekleme | BulkCollection | POST `/lists/{id}/items/bulk` | Kullanıcı | Toplu işlem çubuğu | Implemented | Implemented | - | - |
| COL-09 | Toplu kondisyon ve ambalaj düzenleme | BulkCollection | PUT `/instances/bulk` | Kullanıcı | Toplu işlem çubuğu | Implemented | Verified | - | - |
| COL-10 | Koleksiyondan çıkarma | Collection | DELETE `/collection/{id}` | Kullanıcı | Koleksiyon | Implemented | Implemented | - | - |
| COL-11 | Koleksiyondan listeye taşıma | Collection | POST `/collection/{id}/move` | Kullanıcı | Liste seçimi | Implemented | Implemented | - | - |

## D. Seriler

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| SER-01 | Seri kartları ve ilerleme (yalnız doğrulanmış yüzde) | CollectionSeries | GET `/collection/series` | Kullanıcı | Koleksiyon / Serilerim | Verified | Verified | - | - |
| SER-02 | Seri detayı: sahip olunanlar önce, sayfalama | SeriesDetail | GET `/collection/series/vehicles` | Kullanıcı | Seri detayı | Implemented | Implemented | - | - |

## E. Listeler

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| LST-01 | Liste oluşturma, düzenleme, silme | Lists | `/lists`, `/lists/{id}` | Kullanıcı | Listeler | Implemented | Implemented | - | - |
| LST-02 | Liste araçları ve sayfalama | Lists | `/lists/{id}/items` | Kullanıcı | Liste detayı | Implemented | Implemented | - | - |
| LST-03 | Satın Aldım (istek listesi) | Lists | POST `/lists/{id}/purchase` | Kullanıcı | Liste detayı | Implemented | Verified | - | - |
| LST-04 | Listeler arası taşıma ve çıkarma | Lists | `/lists/{id}/items/{variant}/move` | Kullanıcı | Liste detayı | Implemented | Implemented | - | - |
| LST-05 | Koleksiyondan çoklu seçim | CollectionListPicker | `/lists/{id}/items/bulk` | Kullanıcı | Araç seçici | Implemented | Implemented | - | - |
| LST-06 | Liste kaydına kişisel fotoğraf | Lists | POST `/photos` | Kullanıcı | Liste detayı | Implemented | Implemented | - | - |
| LST-07 | Listeyi toplulukta paylaşma | Lists, PostComposer | POST `/community/content` | Kullanıcı | Paylaşım sayfası | Implemented | Implemented | - | - |

## F. İstatistikler

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| STA-01 | KPI kartları ve açıklamaları | Stats, kpiInfo | GET `/statistics` | Kullanıcı | İstatistikler | Verified | Implemented | - | - |
| STA-02 | Para birimine göre harcama ve fiyatsız kopyalar | Stats | `/statistics` | Kullanıcı | İstatistikler | Verified | Implemented | screens.test | - |
| STA-03 | Altı grafik | Stats | `/statistics` | Kullanıcı | İstatistikler | Implemented | Implemented | - | - |
| STA-04 | Karttan ve grafikten filtreli koleksiyona geçiş, geri temizleme | collectionHref | `/collection?stat=` | Kullanıcı | İstatistikler, Koleksiyon | Implemented | Implemented | lib.test, screens.test | - |
| STA-05 | Seri tablosu: sahip olunan ve eksik araçlar | Stats | `stat=seriesScope`, seri uçları | Kullanıcı | İstatistikler | Implemented | Implemented | lib.test | - |

## G. Araç Tara (tarama)

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| SCN-01 | Kartonetli ve kartonetsiz yöntem seçimi | ScanMethod | - | Kullanıcı | Araç Tara | Verified | Verified | - | - |
| SCN-02 | Kamera, galeri, kamera değiştirme, fener | CameraModal | - | Kullanıcı | Kamera ekranı | Implemented | Implemented | - | iOS simülatöründe kamera yok. Android öykünücüsünde çekim denendi, fener ve kamera değiştirme gerçek cihaz ister |
| SCN-03 | Rehber çizgileri ve bilgi ekranı; temiz fotoğraf | Scan, ScanArtwork | - | Kullanıcı | Kamera ekranı | Implemented | Implemented | - | - |
| SCN-04 | Kamera izni reddinde galeri | Scan | - | Kullanıcı | Kamera ekranı | Implemented | Implemented | - | Gerçek cihaz gerekir |
| SCN-05 | Döndürme ve ortadan kırpma | ImageEditor | - | Kullanıcı | Fotoğraf düzenleme | Implemented | Implemented | - | - |
| SCN-06 | Düşük çözünürlük ve ışık uyarısı | lib.js | - | Kullanıcı | Fotoğraf düzenleme | Implemented | Implemented | - | - |
| SCN-07 | Cihaz içi OCR (etiket alanı, tam fotoğraf, büyütülmüş bölümler, dikey ad; 60 sn sınır, 40 sn sonra yeni okuma yok) | ocr/carded | yok | Kullanıcı | Kartonetli tarama | Verified | Verified | card-text.test, carded-scan.test (OCR sahte) | Yerel OCR modülü; ölçümler [MOBILE_TEST_RESULTS](MOBILE_TEST_RESULTS.md) |
| SCN-08 | SKU, tam ad, ön ek, tam ad karşılaştırması, bulanık arama sırası | ocr/cardText | `/catalog?ocr*` (`ocrLoose` için güncel sunucu gerekir) | Kullanıcı | Kartonetli tarama | Verified | Verified | card-text.test, carded-scan.test | - |
| SCN-09 | OCR eşleşirse 0 yükleme ve 0 Gemini çağrısı | CardedScan | - | Kullanıcı | Kartonetli tarama | Verified | Verified | carded-scan.test | - |
| SCN-10 | İzinli tek Gemini denemesi, izin yoksa gönderim yok | CardedScan | POST `/recognitions` | Kullanıcı | Kartonetli tarama | Implemented | Implemented | carded-scan.test | Canlı Gemini çağrısı yapılmadı |
| SCN-11 | Elle ara, atla, fotoğrafı değiştir, yeniden tara | CardedScan | `/catalog?q=` | Kullanıcı | Kartonetli tarama | Implemented | Implemented | - | - |
| SCN-12 | Kota (429), bağlantı ve zaman aşımı durumları | CardedScan | - | Kullanıcı | Kartonetli tarama | Implemented | Implemented | carded-scan.test (429, katalog hatası) | - |
| SCN-13 | Kartonetsiz: en çok 3 açı, izin, aday ve gerekçeler | Scan | POST `/recognitions` | Kullanıcı | Kartonetsiz tarama | Implemented | Implemented | flows.test | Canlı Gemini çağrısı yapılmadı |
| SCN-14 | Hiçbiri: doğrulama talebi | Scan | POST `/verifications` | Kullanıcı | Kartonetsiz tarama | Implemented | Implemented | flows.test | - |
| SCN-15 | AI özellikleri ve mock etiketi | AiFeatures | - | Kullanıcı | Sonuç ekranı | Implemented | Implemented | flows.test | - |
| SCN-16 | Sonuçtan koleksiyona, listeye veya detaya | Scan, CardedScan | - | Kullanıcı | Sonuç ekranı | Implemented | Implemented | - | - |

## H. Fotoğraf katkısı ve Hot Point

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| PHO-01 | Araç detayından ve taramadan fotoğraf katkısı, iki ayrı onay | PhotoContribution | POST `/photo-contributions` | Kullanıcı | Katkı sayfası | Implemented | Implemented | - | - |
| PHO-02 | Fotoğraflarım, durum, silme ve izni geri çekme | Profile | `/my-photos`, DELETE `/photos/{id}` | Kullanıcı | Ayarlarım / Fotoğraflarım | Implemented | Implemented | - | - |
| PHO-03 | Hot Point toplamı ve geçmişi | Profile | `/hot-points`, `/hot-points/history` | Kullanıcı | Ayarlarım | Implemented | Implemented | - | - |

## I. Topluluk

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| COM-01 | Akış, sayfalama | SocialCommunity | `/community/content?latest=true` | Hepsi | Topluluk | Implemented | Implemented | - | - |
| COM-02 | Takip Ettiklerin | SocialCommunity | `following=true` | Kullanıcı | Topluluk | Implemented | Implemented | - | - |
| COM-03 | Keşfet: kişiler, 8 sıralama, para birimi, arama | SocialCommunity | `/community/explore` | Hepsi | Topluluk | Implemented | Implemented | - | - |
| COM-04 | Keşfet: garajlar ve listeler | SocialCommunity | `/community/discover` | Hepsi | Topluluk | Implemented | Implemented | - | - |
| COM-05 | Konular, kategori süzgeci | Forum | `/community/content`, `/community/categories` | Hepsi | Topluluk | Implemented | Implemented | - | - |
| COM-06 | Konu ve yanıtlar, yanıt yazma | Forum | `parent=`, POST `/community/content` | Hepsi okur, kullanıcı yazar | Konu ekranı | Implemented | Implemented | - | - |
| COM-07 | Paylaşım oluşturma, tür, kategori, fotoğraf ve izin | PostComposer | POST `/community/content` | Kullanıcı | Paylaşım sayfası | Implemented | Implemented | - | - |
| COM-08 | Beğenme ve geri alma | TopicCard | PUT `/community/content/{id}/like` | Kullanıcı | Paylaşım kartı | Verified | Implemented | screens.test | - |
| COM-09 | İçerik şikâyeti | Forum | POST `/community/content/{id}/reports` | Kullanıcı | Şikâyet sayfası | Implemented | Implemented | - | - |
| COM-10 | Kendi paylaşımını düzenleme, fotoğrafını kaldırma, silme | MyContent | PUT/DELETE `/community/content/{id}` | Sahip | Profil / Paylaşımlar | Implemented | Implemented | - | - |
| COM-11 | Moderasyon kararına itiraz | MyContent | POST `/community/content/{id}/appeals` | Sahip | Profil / Paylaşımlar | Implemented | Implemented | - | - |
| COM-12 | Paylaşımdan araca, garaja, listeye geçiş | TopicCard | - | Hepsi | Paylaşım kartı | Implemented | Implemented | - | - |

## J. Profil ve garajlar

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| PRO-01 | Profil: kapak, sayaçlar, açıklama, sekmeler | SocialProfile | `/community/profiles/{username}` ve alt uçlar | Hepsi | Profil | Implemented | Implemented | - | - |
| PRO-02 | Gizli profil | PrivateProfile | `private` | Hepsi | Profil | Implemented | Implemented | - | - |
| PRO-03 | Takip, beğeni, engelleme | ProfileBody | PUT `/community/garages/{id}/{kind}` | Kullanıcı | Profil | Implemented | Verified | - | - |
| PRO-04 | Takipçi ve takip edilen listeleri | ProfileBody | `/community/profiles/{id}/connections` | Hepsi | Profil | Implemented | Implemented | - | - |
| PRO-05 | Kapak seçme | ProfileCover | PUT `/community/mine/cover` | Sahip | Profil | Implemented | Implemented | - | - |
| PRO-06 | İzinli koleksiyon ve listeler sekmesi, paylaşılan liste | ProfileBody, PublicList | `/collection`, `/lists`, `/garages/{id}/vehicles?list=` | Hepsi | Profil | Implemented | Implemented | - | - |
| PRO-07 | Profil bilgileri, görünürlük, bölümler, tercihler, önizleme | GarageForm | PUT `/community/mine` | Kullanıcı | Ayarlarım / Profil | Implemented | Implemented | screens.test, flows.test | - |
| PRO-08 | Bildirim türleri | GarageForm | `notificationPreferences` | Kullanıcı | Ayarlarım / Profil | Implemented | Implemented | - | - |
| PRO-09 | Vitrin araçları (en çok 6) | GarageForm | `featured` | Kullanıcı | Araç seçici | Implemented | Implemented | - | - |
| PRO-10 | Liste paylaşımı ve garaja bağlama | ProfileSettings | PUT `/community/lists/{id}`, `/space` | Kullanıcı | Ayarlarım / Liste paylaşımı | Implemented | Implemented | - | - |
| PRO-11 | Engellenen hesaplar | BlockedAccounts | `/community/blocks` | Kullanıcı | Ayarlarım | Implemented | Implemented | - | - |
| PRO-12 | Profil bağlantısını paylaşma | shareGarage | - | Kullanıcı | Sistem paylaşım menüsü | Implemented | Implemented | - | - |
| GAR-01 | Garaj oluşturma, düzenleme, silme (ana garaj silinmez) | GarageManager | `/community/spaces` | Kullanıcı | Garaj ayarları | Implemented | Implemented | - | - |
| GAR-02 | Garaj sayfası, arama, sayfalama | SpacePage | `/community/spaces/{id}`, `/vehicles` | Hepsi | Garaj | Implemented | Implemented | - | - |
| GAR-03 | Garaja koleksiyondan araç ekleme ve çıkarma | SpacePage | POST/PUT `/community/spaces/{id}/members` | Sahip | Garaj | Implemented | Implemented | - | - |
| GAR-04 | Garajın listeleri | SpaceLists | `/community/profiles/{id}/lists?space=` | Hepsi | Garaj | Implemented | Implemented | - | - |
| GAR-05 | Garajı toplulukta paylaşma | SpacePage | POST `/community/content` | Sahip | Paylaşım sayfası | Implemented | Implemented | - | - |

## K. Talepler, bildirimler ve yardım

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| REQ-01 | Doğrulama taleplerim, durum süzgeci, sayfalama | Requests | `/verifications` | Kullanıcı | Taleplerim | Implemented | Implemented | - | - |
| REQ-02 | Talep detayı, geçmiş ve önceki analizler | Requests | `/verifications/{id}`, `/recognitions/{id}` | Kullanıcı | Talep detayı | Implemented | Implemented | - | - |
| REQ-03 | Ek bilgi ve fotoğraf gönderme | Requests | POST `/verifications/{id}/supplements` | Kullanıcı | Talep detayı | Implemented | Implemented | - | - |
| SCN-17 | Taramalarım: saklanan taramalar, silinme tarihi, silme yok | Scans | GET `/recognitions`, `/recognitions/{id}` | Kullanıcı | Taramalarım | Verified | Verified | ScanTests, scans.spec, screens.test | - |
| SCN-18 | Eksik araç bildirimi: fotoğraf, düzenlenebilir ad, iki zorunlu izin | MissingVehicle | POST `/missing-vehicles` | Kullanıcı | Araç Tara, Katalog | Verified | Implemented | MissingVehicleTests, missing-vehicle.spec, missing.test | - |
| NOT-01 | Uygulama bildirimleri ve okundu | Notifications | `/notifications` | Kullanıcı | Bildirimler | Implemented | Implemented | - | - |
| NOT-02 | Topluluk bildirimleri, tümünü okundu, hedefe gitme | CommunityNotices | `/community/notices` | Kullanıcı | Bildirimler | Implemented | Implemented | screens.test | - |
| NOT-03 | Anlık bildirim (push) | Web'de yok | - | - | Yok | Not Applicable | Not Applicable | - | istekte isteğe bağlı, web'de yok, APNs ve FCM hesabı gerekir |
| HLP-01 | Yardım ve gizlilik | Help | - | Hepsi | Yardım | Implemented | Implemented | - | - |
| HLP-02 | Teknik sorun bildirme | Help | POST `/problem-reports` | Kullanıcı | Yardım | Verified | Verified | ProblemReportTests, problem-reports.spec, screens.test | - |

## L. Yönetim ve moderasyon

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| ADM-01 | Admin paneli ve kurucu durumu | AdminHome | `/access/founder` | Admin, moderatör, kurucu | Yönetim | Implemented | Implemented | screens.test | - |
| ADM-02 | Doğrulama talepleri: süzme, inceleme, karar, ilişkilendirme | Requests admin | `/admin/verifications*` | Admin + ModerationReview | Yönetim / Doğrulama | Implemented | Implemented | - | - |
| ADM-03 | Fotoğraf katkıları: onay ve ret | PhotoContributions | `/admin/photo-contributions*` | Admin + ModerationReview | Yönetim / Doğrulama | Implemented | Implemented | - | - |
| ADM-04 | Fotoğraf şikâyetleri: kaldırma ve çeşit düzeltme | Requests admin | `/admin/photo-reports`, `/admin/photos/{id}*` | Admin + ModerationReview | Yönetim / Doğrulama | Implemented | Implemented | - | - |
| ADM-05 | Bilgi düzeltme talepleri: onay ve ret | AdminCatalogChanges | `/admin/catalog-changes*` | CatalogManage | Yönetim / Doğrulama | Implemented | Implemented | - | - |
| ADM-06 | Üretici kaydıyla model ve çeşit ekleme | AdminCatalog | `/admin/catalog/*` | CatalogManage | Yönetim / Doğrulama | Implemented | Implemented | - | - |
| ADM-07 | İşlem geçmişi | Requests admin | `/admin/audit` | AuditRead | Yönetim / Doğrulama | Implemented | Implemented | - | - |
| ADM-08 | Kullanıcılar: arama, süzgeçler, sayfalama | AccessManagement | `/access/users` | UsersRead | Yönetim / Kullanıcılar | Implemented | Implemented | - | - |
| ADM-09 | Hesap işlemleri (uyarı, pasif, askı, kapatma, açma, topluluk kısıtı) | AccessEditor | PUT `/access/users/{id}/status` | UsersRestrict | Yönetim / Kullanıcılar | Implemented | Implemented | screens.test | - |
| ADM-10 | Adminler ve yetki verme, kurucu koruması | AccessManagement | `/access/admins*` | AdminsRead okur, kurucu yazar | Yönetim / Adminler | Implemented | Verified | screens.test | - |
| ADM-11 | Hesap işlem geçmişi | AccessHistory | `/access/users/{id}/history` | UsersRead | Yönetim / Kullanıcılar | Implemented | Verified | - | - |
| ADM-12 | Hesap itirazlarını sonuçlandırma | Appeals | `/access/appeals*` | UsersRestrict | Yönetim / Kullanıcılar | Implemented | Verified | - | - |
| ADM-13 | Teknik sorun bildirimlerini görme ve sonuçlandırma | AdminProblems | `/admin/problem-reports*` | Admin + ModerationReview | Yönetim / Teknik sorun bildirimleri | Verified | Verified | ProblemReportTests, problem-reports.spec, screens.test | - |
| ADM-14 | Üye taramalarını arama ve inceleme, görüntüleme kaydı | Scans admin | `/admin/scans*` | Admin + ScansRead | Yönetim / Üye taramaları | Verified | Verified | ScanTests, scans.spec, screens.test | - |
| ADM-15 | Eksik araç bildirimleri: isteğe bağlı Gemini önerisi, ek fotoğraf, onay | AdminMissing | `/admin/catalog/missing-vehicles*` | CatalogManage | Yönetim / Eksik araç bildirimleri | Implemented | Implemented | MissingVehicleTests, missing-vehicle.spec, missing.test | Canlı Gemini çağrısı yapılmadı |
| MOD-01 | Topluluk moderasyon kuyruğu ve kararlar | CommunityModeration | `/community/moderation*` | ModerationReview | Topluluk moderasyonu | Implemented | Implemented | screens.test (menü) | - |
| MOD-02 | Kilitleme, yeniden incelemeye alma, şikâyet geçmişi | CommunityModeration | `/community/moderation/{id}` | ModerationReview | Topluluk moderasyonu | Implemented | Implemented | - | - |
| MOD-03 | Kategori yönetimi | CategoryEditor | PUT `/community/categories/{id}` | CommunityManage | Topluluk moderasyonu | Implemented | Implemented | - | - |
| MOD-04 | İçerik itirazları | ContentAppeals | `/community/content-appeals*` | ModerationReview | Topluluk moderasyonu | Implemented | Implemented | - | - |

## Ü. Üyelik, reklam ve widget

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| PLN-01 | Fiyatlandırma, plan ve kalan hak | Pro | `/pricing`, `/membership` | Kullanıcı (web'de ziyaretçi de) | Pro | Verified | Verified | membership.test, membership.spec | - |
| PLN-02 | Pro satın alma, geri yükleme, yenileme | Pro (iyzico) | `/membership/*` | Kullanıcı | Pro (mağaza) | Implemented | Implemented | MembershipTests, membership.test (sahte mağaza) | Mağaza ve iyzico hesapları gerekir; gerçek satın alma denenmedi |
| PLN-03 | Menüde "Pro'ya yükselt" ve hak bitince teklif | AccountMenu, Scan, CardedScan | - | Kullanıcı | Menü, Araç Tara | Verified | Verified | membership.test | - |
| PLN-04 | Kartonetsiz taramada önce cihazda okuma | ocr/loose | `/catalog?ocr*` | Kullanıcı | Kartonetsiz tarama | Verified | Verified | membership.test (OCR sahte) | - |
| PLN-05 | Reklam alanları ve sıklık sınırı | AdSlot (AdSense) | `/session`, `/ads/events` | Standart | Katalog, koleksiyon, detay, tarama | Implemented | Verified | membership.test | Gerçek reklam için AdMob hesabı gerekir |
| PLN-06 | Ana ekran widget'ı | Not Applicable | - | Pro | Ana ekran | Verified | Verified | membership.test (adres) | - |
| PLN-07 | Üye istatistikleri, plan süzgeci, plan değiştirme | AccessManagement | `/access/summary`, `/access/users*` | UsersRead, PlansManage | Yönetim / Kullanıcılar | Verified | Implemented | membership.test | - |
| PLN-08 | Reklam, fiyat ve ödeme ayarları | AdminPlans | `/admin/ads`, `/admin/pricing`, `/admin/payments` | AdsManage, PaymentsManage | Yönetim | Implemented | Implemented | membership.test | - |
| PLN-09 | Ücretsiz hak bitince tarama başına 1 Hot Point, harcama geçmişi | AiFeatures, Profile | POST `/recognitions` (`useHotPoint`), `/hot-points/history` | Standart | Araç Tara, Ayarlarım | Verified | Implemented | MembershipTests, membership.spec, carded-scan.test | Canlı Gemini çağrısı yapılmadı |
| PLN-10 | Platform bazlı reklam kararı, araçların arasında reklam, izin tercihini yeniden açma | AdSlot, CookieConsent | `/session`, `/config` | Herkes | Katalog, Ayarlarım | Implemented | Implemented | membership.test | Gerçek reklam için AdMob hesabı gerekir. `home` yeri yalnız webdedir |
| PLN-11 | Kişisel limit, ek hak, puan ve hareketler | Credits | `/access/users/{id}/credits`, `/scan-limit` | UsersRead, CreditsManage | Yönetim / Kullanıcılar | Implemented | Implemented | membership.test | - |
| PLN-12 | Hot Point dönüşümü | Pro | `/hot-points/convert` | Standart | Pro | Implemented | Implemented | membership.test | Oran girilene kadar kapalı |
| PLN-13 | Analytics, Firebase, marka, tarama kuralı ve teşhis ekranları | AdminSettings | `/admin/*` | SettingsManage, CreditsManage, AdsManage | Yönetim | Implemented | Implemented | membership.test | Mobilde Firebase SDK'sı yoktur |
| PLN-15 | Oturumsuz araç, yıl, seri ve rehber sayfaları | Sunucu sayfası | `/tr/*`, `/en/*` | Herkes | Tarayıcıda açılır | Not Applicable | Not Applicable | PublicSiteTests | - |
| PLN-16 | Açık koleksiyon sayfası ve arama motoru tercihi | GarageForm | PUT `/community/mine` | Kullanıcı | Ayarlarım / Profil | Implemented | Implemented | PublicSiteTests | - |
| PLN-17 | Google ve açık sayfalar ayarları | AdminSeo | `/admin/seo*` | SettingsManage | Yönetim | Implemented | Implemented | screens.test | Rehber, başlık ve ad eşleştirmesi yalnız webde düzenlenir |
| PLN-18 | Servisler ve anahtarlar: platform rehberi, girilmiş anahtarların salt okunur listesi | AdminServices | `/admin/keys` | SettingsManage | - | Not Started | Not Started | KeyOverviewTests, admin-services.spec | Yalnız web istendi |
| PLN-14 | Hukuki sayfalar | Legal | - | Herkes | Tarayıcıda açılır | Implemented | Implemented | membership.test | Hukukçu incelemesi yok |

## M. Platform gereksinimleri

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| PLT-01 | `/u/{username}` ve `/garaj/{UUID}` bağlantıları | SocialProfile | - | Hepsi | Derin bağlantı | Implemented | Implemented | lib.test | Universal Links ve App Links için alan adı gerekir |
| PLT-02 | Araç, liste, konu ve bildirim hedefleri | hash rotaları | - | Kullanıcı | Derin bağlantı | Implemented | Implemented | lib.test | - |
| PLT-03 | Ekran okuyucu, yazı ölçeği, dokunma hedefi, azaltılmış hareket | UI_UX | - | Hepsi | Tüm ekranlar | Implemented | Implemented | - | VoiceOver ve TalkBack elle denetim ister |
| PLT-04 | Zaman aşımı, iptal, yalnız GET için sınırlı yeniden deneme | lib.js | - | Hepsi | API istemcisi | Implemented | Implemented | lib.test | - |
| PLT-05 | Çevrimdışı durum bilgisi | - | - | Hepsi | Hata durumu | Implemented | Verified | - | Çevrimdışı yazma kuyruğu bilinçli olarak yok |

## Mobil için gereken backend değişikliği

Gerekçe geliştirmeden önce yazıldı: web oturumu `HttpOnly` cookie ile tarayıcıya bağlıdır. Sistem tarayıcısında açılan Google girişi, cookie'yi uygulamaya aktarmaz; Google gömülü WebView girişine izin vermez. Bu yüzden sınırlı bir mobil oturum uzantısı gerekir. Web cookie akışı, mevcut uçlar ve yetki kuralları değişmez. Ayrıntı: [MOBILE_ARCHITECTURE](MOBILE_ARCHITECTURE.md).

### OCR teşhisi
Web ve mobil kartonetli akışa fotoğraf/metin içermeyen tek denemelik teşhis özeti eklendi (`POST /ocr-diagnostics`). Durum: Implemented; Jest/tip kontrolleri gerçek iOS/Android cihaz doğrulaması değildir. Mevcut mobil binary'ler güncellenmeden kayıt göndermez. [Kapsam ve sınırlar](OCR_DIAGNOSTICS.md).

Kartonet okuma web ve mobilde aynı ad kurallarını ve arama sırasını kullanır; okuma adımları farklıdır, çünkü web'de Tesseract, iPhone'da Vision, Android'de ML Kit okur ([ayrıntı](UI_UX.md#mobil-okuma-adımları)). Vision ve ML Kit adımları simülatör ve öykünücüde, uygulamanın kendi okuyucusuyla ölçüldü; gerçek telefon denemesi bekliyor. Web testindeki mobil Chrome boyutu native cihaz testi değildir.

### Türkçe / İngilizce
| ID | Özellik | Web | Native | Kanıt ve sınır |
| --- | --- | --- | --- | --- |
| I18N-01 | Ortak kaynaklar, lazy namespace, English fallback, çoğul | Implemented | Implemented | localization testleri; [ayrıntı](I18N.md) |
| I18N-02 | Dil seçimi, cihaz tercihi, hesapta version ile senkronizasyon | Implemented | Implemented | Web Playwright + native Jest + API iki istemci; gerçek cihazlar arası test bekliyor |
| I18N-03 | Tarih/sayı/para ve girişte fiyat kültürünün korunması | Implemented | Implemented | Intl / locale testleri, para birimi bağımsız |
| I18N-04 | Admin içerik karşılıkları ve eksik filtreleri | Implemented | Implemented | RBAC/409/fallback API testleri; gerçek cihaz UI testi bekliyor |
| I18N-05 | OS izin ve widget dili | N/A | Implemented | Sistem dilini izler; gerçek cihaz doğrulaması yok |
| I18N-06 | Küre ikonlu kompakt TR/EN seçici | Implemented | Implemented | Playwright/Jest; gerçek cihaz doğrulaması yok |
| SCAN-GUIDE-02 | Kartonetsiz rehberde alt görünüm örneği; Base/BaseText görseli | Implemented | Implemented | Kullanıcının sağladığı PNG; rehber testleri, AI çağrısı yok |


### Telefon kullanım düzeltmeleri

| ID | Özellik | Web | Native | Kanıt ve sınır |
| --- | --- | --- | --- | --- |
| FEEDBACK-01 | İki açı kutusu, tek fotoğraf ve ters yükleme, açılır izin | Implemented | Implemented | Sentetik API/worker ve Jest; gerçek kamera/Gemini değil |
| FEEDBACK-02 | Katalog mesajı ve tüm varyantlara geçiş | Implemented | Implemented | Ortak matcher ve katalog API; beş aday sınırı korunur |
| FEEDBACK-03 | Yasal bağlantılar, kompakt butonlar, boş sayfalama | Implemented | Implemented | [Kapsam](MOBILE_FEEDBACK.md); native Steps mevcut davranışı korunur |
| FEEDBACK-04 | Aranabilir ikonlu admin menüsü ve aday fotoğraf galerisi | Implemented | Implemented | Shared native gallery; RBAC değişmez, gerçek cihaz bekliyor |
| SERIES-NAV-01 | Araç detayında seri bağlantısı ve aynı seriden sahip olunanların mini kartları | Implemented | Pending | Web Playwright; native kapsamına bu çalışmada alınmadı. Gerçek iPhone Safari testi yok. |
| SCAN-UX-WEB-02 | Kompakt tarama görünümü, Atla kaldırma ve sayfa taşma sınırları | Implemented | N/A | Web yerleşimi; Chrome kontrolleri, gerçek iPhone Safari doğrulanmadı. |
| SCAN-RESULT-WEB-03 | Tarama adaylarında metadata/aksiyon ayrımı ve tam genişlikte seçim | Implemented | N/A | Web flex yerleşimi düzeltildi; native görünüm bu çalışmanın kapsamında değil. |
