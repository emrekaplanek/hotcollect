# Mobil özellik eşitliği matrisi

- Web başlangıç commit'i: `4e3ca62` (2026-12-23). Teslimden önce `git diff 4e3ca62 -- client/src src migrations` ile yeniden karşılaştırılır.
- Kaynak: `client/src` ekranları ve `src/HotCollect.Api/Presentation` uçları. Eski belgelerdeki "yapılacak" notları değil, çalışan kod esas alındı.
- Mobil: React Native + TypeScript + Expo SDK 55, `mobile/`. Mimari: [MOBILE_ARCHITECTURE](MOBILE_ARCHITECTURE.md).
- Uçlar `/api/v1` altındadır. Rol sütunu görünürlüğü anlatır; yetkiyi her istekte backend uygular.

## Durumlar

`Not Started`, `In Progress`, `Implemented` (kod var, o platformda uçtan uca doğrulanmadı), `Verified` (o platformda çalışırken doğrulandı), `Blocked` (nedeni yazılı), `Not Applicable` (gerekçesi yazılı).

Bir satır, yalnız kod yazıldığı veya birim testi geçtiği için `Verified` olmaz.


## 0. Oturum, hesap ve uygulama kabuğu

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| AUTH-01 | Google ile giriş | LandingPage, `/auth/google` | `/auth/google`, yeni `/auth/mobile*` | Ziyaretçi | Giriş ekranı, sistem tarayıcısı | Not Started | Not Started | backend + auth birim | Google hesabı ile elle doğrulama |
| AUTH-02 | Her girişte hesap seçici | `Prompt=select_account` | `/auth/google` | Ziyaretçi | Giriş ekranı | Not Started | Not Started | GoogleSettingsTests | AUTH-01 |
| AUTH-03 | Giriş iptali ve hata durumu | `/?authError=google` | `/auth/mobile` | Ziyaretçi | Giriş ekranı hata/iptal mesajı | Not Started | Not Started | auth birim | - |
| AUTH-04 | Girişten sonra hedefe dönüş | `returnUrl` | istemci | Ziyaretçi | Saklanan hedef rota | Not Started | Not Started | auth birim | - |
| AUTH-05 | Oturum süresi, 401 ve güvenli çıkış | App.jsx, AccountMenu | `/session`, `/logout` | Kullanıcı | Oturum sağlayıcı | Not Started | Not Started | backend + API birim | AUTH-01 |
| AUTH-06 | Oturum bağlantı hatası ve yeniden deneme | App.jsx session error | `/session` | Hepsi | Kapı ekranı | Not Started | Not Started | gate birim | - |
| AUTH-07 | İlk girişte kullanıcı adı | UsernameSetup | PUT `/community/mine/username` | Kullanıcı | Kullanıcı adı ekranı | Not Started | Not Started | gate birim | - |
| AUTH-08 | Kısıtlı hesap ekranı | RestrictedAccount | GET `/access/status` | Aktif olmayan | Hesap durumu ekranı | Not Started | Not Started | gate birim | - |
| AUTH-09 | Hesap itirazı gönderme, geçmiş ve sonuç | AccountAppeal | POST `/access/appeals` | Aktif olmayan, topluluk kısıtlı | Hesap durumu ekranı | Not Started | Not Started | gate birim | - |
| AUTH-10 | Hesap durumunu yenileme, kabul sonrası erişim | AccountStatusRefresh | `/session`, `/access/status` | Aktif olmayan | Hesap durumu ekranı | Not Started | Not Started | gate birim | - |
| AUTH-11 | Uyarılar ve topluluk kısıtı bilgisi | AccountStanding | `/access/status` | Kullanıcı | Ayarlarım | Not Started | Not Started | - | - |
| AUTH-12 | Yerel geliştirme profilleri | Profile.jsx | POST `/development-login/{id}` | Development ve doğrulanmış yönetici | Yok | Not Applicable | Not Applicable | - | yalnız yerel web geliştirme aracı, cookie şemasına bağlı. Üretimde yok |
| APP-01 | Ana gezinme (Ana sayfa, Katalog, Araç Ara, Koleksiyon, Topluluk) | App.jsx | - | Kullanıcı | Alt sekmeler | Not Started | Not Started | gezinme birim | - |
| APP-02 | Diğer menüsü ve yetkiye bağlı yönetim girişi | App.jsx, AccountMenu | `/session` permissions | Kullanıcı | Diğer ekranı | Not Started | Not Started | gezinme birim | - |
| APP-03 | Hot Point rozeti (toplam 0 ise gizli) | App.jsx | `/hot-points` | Kullanıcı | Başlık rozeti | Not Started | Not Started | - | - |
| APP-04 | Açık, Koyu, Sistem teması | tokens.css, Profile | - | Hepsi | Tema sağlayıcı | Not Started | Not Started | tema birim | - |
| APP-05 | Bildirim (toast), işlem kilidi ve hata mesajı | App.jsx `act` | - | Hepsi | `useAct` | Not Started | Not Started | act birim | - |
| APP-06 | Hesap değişince kullanıcıya özel önbelleği temizleme | App.jsx | - | Kullanıcı | Oturum sağlayıcı | Not Started | Not Started | auth birim | - |
| APP-07 | Oturumsuz tanıtım ekranı | LandingPage.jsx | - | Ziyaretçi | Karşılama ekranı | Not Started | Not Started | - | - |
| APP-08 | Bakım: tarayıcı kısayolları, sekmede aç, hash rotaları | App.jsx | - | - | Yok | Not Applicable | Not Applicable | - | tarayıcıya özgü. Native geri hareketi ve derin bağlantı karşılar |

## A. Ana sayfa

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| HOME-01 | Başlangıç adımları ve kapatma | GettingStarted | `/collection` | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |
| HOME-02 | Vitrin (otomatik geçiş, duraklat, azaltılmış hareket) | HomeSpotlight | `/catalog?year&rarity&pageSize=8` | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |
| HOME-03 | Araç Ara bağlantısı | App.jsx | - | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |
| HOME-04 | Son eklenen araçlar | App.jsx | `/collection` | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |
| HOME-05 | Seri ilerlemesi | CollectionSeries | `/collection/series` | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |
| HOME-06 | İstek listesi önizlemesi | WishlistPreview | `/lists/{id}/items` | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |
| HOME-07 | Katalogdan rastgele araçlar | App.jsx | `/catalog?sort=random` | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |
| HOME-08 | Topluluktan son üç paylaşım | HomeCommunity | `/community/content?latest=true&pageSize=3` | Kullanıcı | Ana sayfa | Not Started | Not Started | - | - |

## B. Katalog ve araç detayı

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| CAT-01 | Arama (300 ms gecikme) | Catalog | GET `/catalog?q=` | Kullanıcı | Katalog | Not Started | Not Started | catalog birim | - |
| CAT-02 | Çoklu filtreler (marka, yıl, seri, renk, tip, nadirlik) | Catalog | `/catalog`, `/catalog/facets` | Kullanıcı | Filtre sayfası | Not Started | Not Started | catalog birim | - |
| CAT-03 | Model, sahiplik ve istek listesi filtreleri | Catalog | `/catalog` | Kullanıcı | Filtre sayfası | Not Started | Not Started | catalog birim | - |
| CAT-04 | Filtre etiketleri, tek tek ve toplu temizleme | Catalog | - | Kullanıcı | Katalog | Not Started | Not Started | catalog birim | - |
| CAT-05 | Sıralama (rastgele, ad, yıl, marka) | Catalog | `sort`, `seed` | Kullanıcı | Katalog | Not Started | Not Started | catalog birim | - |
| CAT-06 | Sayfalama ve sayfa boyutu | Pager | `page`, `pageSize` | Kullanıcı | Katalog | Not Started | Not Started | catalog birim | - |
| CAT-07 | Kayıtlı filtreler: kaydet, uygula, sil | SavedFilters | yerel depo | Kullanıcı | Filtre sayfası | Not Started | Not Started | catalog birim | - |
| CAT-08 | Aynı SKU'lu varyantları ayrı gösterme | Catalog | `variant_id` | Kullanıcı | Katalog, tarama | Not Started | Not Started | catalog birim | - |
| CAT-09 | Boş, hata ve yükleniyor durumları | Resource, Skeleton | - | Kullanıcı | Ortak bileşen | Not Started | Not Started | bileşen birim | - |
| CAT-10 | Araç görseli: onaylı fotoğraf, yerel görsel, temsili görsel | VehicleImage | `/photos/{id}`, `/local-images/*`, `/community/photos/{id}` | Kullanıcı, ziyaretçi | VehicleImage | Not Started | Not Started | görsel birim | - |
| CAT-11 | Karşılaştırma tepsisi (en çok 4) ve tablo | Compare | `/catalog/{id}` | Kullanıcı | Karşılaştır | Not Started | Not Started | compare birim | - |
| DET-01 | Araç bilgileri, bilinmeyen/boş/eksik ayrımı | Detail | GET `/catalog/{id}` | Kullanıcı | Araç detayı | Not Started | Not Started | catalogFields birim | - |
| DET-02 | Galeri ve tam ekran görsel | VehicleGallery | `/local-images/gallery/{id}` | Kullanıcı | Araç detayı | Not Started | Not Started | - | - |
| DET-03 | Koleksiyona ekleme ve yeni kopya | Detail, AddModal | POST `/collection` | Kullanıcı | Ekleme sayfası | Not Started | Not Started | addCollection birim | - |
| DET-04 | Eklerken garajlara da ekleme, kısmi hata | GarageQuickPick, addCollectionWithGarages | POST `/community/spaces/{id}/members` | Kullanıcı | Ekleme sayfası | Not Started | Not Started | addCollection birim | - |
| DET-05 | Listeye ekleme | Detail | POST `/lists/{id}/items` | Kullanıcı | Liste seçimi | Not Started | Not Started | - | - |
| DET-06 | Bilgi düzeltme önerisi | CatalogChangeRequest | POST `/catalog/{id}/change-requests` | Kullanıcı | Düzeltme sayfası | Not Started | Not Started | - | - |
| DET-07 | Katalog fotoğrafını şikâyet etme | Detail | POST `/photos/{id}/reports` | Kullanıcı | Şikâyet sayfası | Not Started | Not Started | - | - |
| DET-08 | Araçtan topluluk paylaşımı | PostComposer | POST `/community/content` | Kullanıcı | Paylaşım sayfası | Not Started | Not Started | - | - |

## C. Koleksiyon

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| COL-01 | Kart ve liste görünümü | Collection | GET `/collection` | Kullanıcı | Koleksiyon | Not Started | Not Started | - | - |
| COL-02 | Arama ve tüm filtreler | Collection, collectionFilters | `/collection`, `/collection/facets` | Kullanıcı | Koleksiyon filtreleri | Not Started | Not Started | collectionFilters birim | - |
| COL-03 | Filtre etiketleri, kaldırma ve temizleme | Collection | - | Kullanıcı | Koleksiyon | Not Started | Not Started | collectionFilters birim | - |
| COL-04 | Sayfalama ve filtreye uyan kopya sayısı | Collection | `matching_quantity` | Kullanıcı | Koleksiyon | Not Started | Not Started | - | - |
| COL-05 | Fiziksel kopyalar: görüntüle, düzenle, sil | Copies, InstanceForm | `/collection/{id}/instances`, `/instances/{id}` | Kullanıcı | Kopyalar sayfası | Not Started | Not Started | instance birim | - |
| COL-06 | Mükerrer kayıt uyarısı ve bilinçli kopya | AddModal | 409, `addCopy` | Kullanıcı | Ekleme sayfası | Not Started | Not Started | addCollection birim | - |
| COL-07 | Kopyaya kişisel fotoğraf | Copies | POST `/photos` | Kullanıcı | Kopyalar sayfası | Not Started | Not Started | - | - |
| COL-08 | Toplu seçim ve listeye ekleme | BulkCollection | POST `/lists/{id}/items/bulk` | Kullanıcı | Toplu işlem çubuğu | Not Started | Not Started | bulk birim | - |
| COL-09 | Toplu kondisyon ve ambalaj düzenleme | BulkCollection | PUT `/instances/bulk` | Kullanıcı | Toplu işlem çubuğu | Not Started | Not Started | bulk birim | - |
| COL-10 | Koleksiyondan çıkarma | Collection | DELETE `/collection/{id}` | Kullanıcı | Koleksiyon | Not Started | Not Started | - | - |
| COL-11 | Koleksiyondan listeye taşıma | Collection | POST `/collection/{id}/move` | Kullanıcı | Liste seçimi | Not Started | Not Started | - | - |

## D. Seriler

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| SER-01 | Seri kartları ve ilerleme (yalnız doğrulanmış yüzde) | CollectionSeries | GET `/collection/series` | Kullanıcı | Koleksiyon / Serilerim | Not Started | Not Started | series birim | - |
| SER-02 | Seri detayı: sahip olunanlar önce, sayfalama | SeriesDetail | GET `/collection/series/vehicles` | Kullanıcı | Seri detayı | Not Started | Not Started | - | - |

## E. Listeler

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| LST-01 | Liste oluşturma, düzenleme, silme | Lists | `/lists`, `/lists/{id}` | Kullanıcı | Listeler | Not Started | Not Started | - | - |
| LST-02 | Liste araçları ve sayfalama | Lists | `/lists/{id}/items` | Kullanıcı | Liste detayı | Not Started | Not Started | - | - |
| LST-03 | Satın Aldım (istek listesi) | Lists | POST `/lists/{id}/purchase` | Kullanıcı | Liste detayı | Not Started | Not Started | lists birim | - |
| LST-04 | Listeler arası taşıma ve çıkarma | Lists | `/lists/{id}/items/{variant}/move` | Kullanıcı | Liste detayı | Not Started | Not Started | lists birim | - |
| LST-05 | Koleksiyondan çoklu seçim | CollectionListPicker | `/lists/{id}/items/bulk` | Kullanıcı | Araç seçici | Not Started | Not Started | bulk birim | - |
| LST-06 | Liste kaydına kişisel fotoğraf | Lists | POST `/photos` | Kullanıcı | Liste detayı | Not Started | Not Started | - | - |
| LST-07 | Listeyi toplulukta paylaşma | Lists, PostComposer | POST `/community/content` | Kullanıcı | Paylaşım sayfası | Not Started | Not Started | - | - |

## F. İstatistikler

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| STA-01 | KPI kartları ve açıklamaları | Stats, kpiInfo | GET `/statistics` | Kullanıcı | İstatistikler | Not Started | Not Started | stats birim | - |
| STA-02 | Para birimine göre harcama ve fiyatsız kopyalar | Stats | `/statistics` | Kullanıcı | İstatistikler | Not Started | Not Started | stats birim | - |
| STA-03 | Altı grafik | Stats | `/statistics` | Kullanıcı | İstatistikler | Not Started | Not Started | stats birim | - |
| STA-04 | Karttan ve grafikten filtreli koleksiyona geçiş, geri temizleme | collectionHref | `/collection?stat=` | Kullanıcı | İstatistikler, Koleksiyon | Not Started | Not Started | collectionFilters birim | - |
| STA-05 | Seri tablosu: sahip olunan ve eksik araçlar | Stats | `stat=seriesScope`, seri uçları | Kullanıcı | İstatistikler | Not Started | Not Started | collectionFilters birim | - |

## G. Araç Ara (tarama)

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| SCN-01 | Kartonetli ve kartonetsiz yöntem seçimi | ScanMethod | - | Kullanıcı | Araç Ara | Not Started | Not Started | - | - |
| SCN-02 | Kamera, galeri, kamera değiştirme, fener | CameraModal | - | Kullanıcı | Kamera ekranı | Not Started | Not Started | - | Gerçek cihaz gerekir |
| SCN-03 | Rehber çizgileri ve bilgi ekranı; temiz fotoğraf | Scan, ScanArtwork | - | Kullanıcı | Kamera ekranı | Not Started | Not Started | fotoğraf birim | - |
| SCN-04 | Kamera izni reddinde galeri | Scan | - | Kullanıcı | Kamera ekranı | Not Started | Not Started | - | Gerçek cihaz gerekir |
| SCN-05 | Döndürme ve ortadan kırpma | ImageEditor | - | Kullanıcı | Fotoğraf düzenleme | Not Started | Not Started | fotoğraf birim | - |
| SCN-06 | Düşük çözünürlük ve ışık uyarısı | lib.js | - | Kullanıcı | Fotoğraf düzenleme | Not Started | Not Started | fotoğraf birim | - |
| SCN-07 | Cihaz içi OCR (etiket alanı, sonra tam fotoğraf, 60 sn sınır) | ocr/carded | yok | Kullanıcı | Kartonetli tarama | Not Started | Not Started | OCR birim | Yerel OCR modülü |
| SCN-08 | SKU, tam ad, ön ek, bulanık arama sırası | CardedScan | `/catalog?ocr*` | Kullanıcı | Kartonetli tarama | Not Started | Not Started | OCR birim | - |
| SCN-09 | OCR eşleşirse 0 yükleme ve 0 Gemini çağrısı | CardedScan | - | Kullanıcı | Kartonetli tarama | Not Started | Not Started | OCR birim | - |
| SCN-10 | İzinli tek Gemini denemesi, izin yoksa gönderim yok | CardedScan | POST `/recognitions` | Kullanıcı | Kartonetli tarama | Not Started | Not Started | OCR birim | Canlı Gemini çağrısı yapılmadı |
| SCN-11 | Elle ara, atla, fotoğrafı değiştir, yeniden tara | CardedScan | `/catalog?q=` | Kullanıcı | Kartonetli tarama | Not Started | Not Started | OCR birim | - |
| SCN-12 | Kota (429), bağlantı ve zaman aşımı durumları | CardedScan | - | Kullanıcı | Kartonetli tarama | Not Started | Not Started | OCR birim | - |
| SCN-13 | Kartonetsiz: en çok 3 açı, izin, aday ve gerekçeler | Scan | POST `/recognitions` | Kullanıcı | Kartonetsiz tarama | Not Started | Not Started | tarama birim | Canlı Gemini çağrısı yapılmadı |
| SCN-14 | Hiçbiri: doğrulama talebi | Scan | POST `/verifications` | Kullanıcı | Kartonetsiz tarama | Not Started | Not Started | tarama birim | - |
| SCN-15 | AI özellikleri ve mock etiketi | AiFeatures | - | Kullanıcı | Sonuç ekranı | Not Started | Not Started | - | - |
| SCN-16 | Sonuçtan koleksiyona, listeye veya detaya | Scan, CardedScan | - | Kullanıcı | Sonuç ekranı | Not Started | Not Started | addCollection birim | - |

## H. Fotoğraf katkısı ve Hot Point

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| PHO-01 | Araç detayından ve taramadan fotoğraf katkısı, iki ayrı onay | PhotoContribution | POST `/photo-contributions` | Kullanıcı | Katkı sayfası | Not Started | Not Started | katkı birim | - |
| PHO-02 | Fotoğraflarım, durum, silme ve izni geri çekme | Profile | `/my-photos`, DELETE `/photos/{id}` | Kullanıcı | Ayarlarım / Fotoğraflarım | Not Started | Not Started | - | - |
| PHO-03 | Hot Point toplamı ve geçmişi | Profile | `/hot-points`, `/hot-points/history` | Kullanıcı | Ayarlarım | Not Started | Not Started | - | - |

## I. Topluluk

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| COM-01 | Akış, sayfalama | SocialCommunity | `/community/content?latest=true` | Hepsi | Topluluk | Not Started | Not Started | - | - |
| COM-02 | Takip Ettiklerin | SocialCommunity | `following=true` | Kullanıcı | Topluluk | Not Started | Not Started | - | - |
| COM-03 | Keşfet: kişiler, 8 sıralama, para birimi, arama | SocialCommunity | `/community/explore` | Hepsi | Topluluk | Not Started | Not Started | - | - |
| COM-04 | Keşfet: garajlar ve listeler | SocialCommunity | `/community/discover` | Hepsi | Topluluk | Not Started | Not Started | - | - |
| COM-05 | Konular, kategori süzgeci | Forum | `/community/content`, `/community/categories` | Hepsi | Topluluk | Not Started | Not Started | - | - |
| COM-06 | Konu ve yanıtlar, yanıt yazma | Forum | `parent=`, POST `/community/content` | Hepsi okur, kullanıcı yazar | Konu ekranı | Not Started | Not Started | - | - |
| COM-07 | Paylaşım oluşturma, tür, kategori, fotoğraf ve izin | PostComposer | POST `/community/content` | Kullanıcı | Paylaşım sayfası | Not Started | Not Started | composer birim | - |
| COM-08 | Beğenme ve geri alma | TopicCard | PUT `/community/content/{id}/like` | Kullanıcı | Paylaşım kartı | Not Started | Not Started | like birim | - |
| COM-09 | İçerik şikâyeti | Forum | POST `/community/content/{id}/reports` | Kullanıcı | Şikâyet sayfası | Not Started | Not Started | - | - |
| COM-10 | Kendi paylaşımını düzenleme, fotoğrafını kaldırma, silme | MyContent | PUT/DELETE `/community/content/{id}` | Sahip | Profil / Paylaşımlar | Not Started | Not Started | - | - |
| COM-11 | Moderasyon kararına itiraz | MyContent | POST `/community/content/{id}/appeals` | Sahip | Profil / Paylaşımlar | Not Started | Not Started | - | - |
| COM-12 | Paylaşımdan araca, garaja, listeye geçiş | TopicCard | - | Hepsi | Paylaşım kartı | Not Started | Not Started | derin bağlantı birim | - |

## J. Profil ve garajlar

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| PRO-01 | Profil: kapak, sayaçlar, açıklama, sekmeler | SocialProfile | `/community/profiles/{username}` ve alt uçlar | Hepsi | Profil | Not Started | Not Started | - | - |
| PRO-02 | Gizli profil | PrivateProfile | `private` | Hepsi | Profil | Not Started | Not Started | - | - |
| PRO-03 | Takip, beğeni, engelleme | ProfileBody | PUT `/community/garages/{id}/{kind}` | Kullanıcı | Profil | Not Started | Not Started | - | - |
| PRO-04 | Takipçi ve takip edilen listeleri | ProfileBody | `/community/profiles/{id}/connections` | Hepsi | Profil | Not Started | Not Started | - | - |
| PRO-05 | Kapak seçme | ProfileCover | PUT `/community/mine/cover` | Sahip | Profil | Not Started | Not Started | - | - |
| PRO-06 | İzinli koleksiyon ve listeler sekmesi, paylaşılan liste | ProfileBody, PublicList | `/collection`, `/lists`, `/garages/{id}/vehicles?list=` | Hepsi | Profil | Not Started | Not Started | - | - |
| PRO-07 | Profil bilgileri, görünürlük, bölümler, tercihler, önizleme | GarageForm | PUT `/community/mine` | Kullanıcı | Ayarlarım / Profil | Not Started | Not Started | profil ayarı birim | - |
| PRO-08 | Bildirim türleri | GarageForm | `notificationPreferences` | Kullanıcı | Ayarlarım / Profil | Not Started | Not Started | profil ayarı birim | - |
| PRO-09 | Vitrin araçları (en çok 6) | GarageForm | `featured` | Kullanıcı | Araç seçici | Not Started | Not Started | profil ayarı birim | - |
| PRO-10 | Liste paylaşımı ve garaja bağlama | ProfileSettings | PUT `/community/lists/{id}`, `/space` | Kullanıcı | Ayarlarım / Liste paylaşımı | Not Started | Not Started | - | - |
| PRO-11 | Engellenen hesaplar | BlockedAccounts | `/community/blocks` | Kullanıcı | Ayarlarım | Not Started | Not Started | - | - |
| PRO-12 | Profil bağlantısını paylaşma | shareGarage | - | Kullanıcı | Sistem paylaşım menüsü | Not Started | Not Started | - | - |
| GAR-01 | Garaj oluşturma, düzenleme, silme (ana garaj silinmez) | GarageManager | `/community/spaces` | Kullanıcı | Garaj ayarları | Not Started | Not Started | - | - |
| GAR-02 | Garaj sayfası, arama, sayfalama | SpacePage | `/community/spaces/{id}`, `/vehicles` | Hepsi | Garaj | Not Started | Not Started | - | - |
| GAR-03 | Garaja koleksiyondan araç ekleme ve çıkarma | SpacePage | POST/PUT `/community/spaces/{id}/members` | Sahip | Garaj | Not Started | Not Started | - | - |
| GAR-04 | Garajın listeleri | SpaceLists | `/community/profiles/{id}/lists?space=` | Hepsi | Garaj | Not Started | Not Started | - | - |
| GAR-05 | Garajı toplulukta paylaşma | SpacePage | POST `/community/content` | Sahip | Paylaşım sayfası | Not Started | Not Started | - | - |

## K. Talepler, bildirimler ve yardım

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| REQ-01 | Doğrulama taleplerim, durum süzgeci, sayfalama | Requests | `/verifications` | Kullanıcı | Taleplerim | Not Started | Not Started | - | - |
| REQ-02 | Talep detayı, geçmiş ve önceki analizler | Requests | `/verifications/{id}`, `/recognitions/{id}` | Kullanıcı | Talep detayı | Not Started | Not Started | - | - |
| REQ-03 | Ek bilgi ve fotoğraf gönderme | Requests | POST `/verifications/{id}/supplements` | Kullanıcı | Talep detayı | Not Started | Not Started | - | - |
| NOT-01 | Uygulama bildirimleri ve okundu | Notifications | `/notifications` | Kullanıcı | Bildirimler | Not Started | Not Started | - | - |
| NOT-02 | Topluluk bildirimleri, tümünü okundu, hedefe gitme | CommunityNotices | `/community/notices` | Kullanıcı | Bildirimler | Not Started | Not Started | derin bağlantı birim | - |
| NOT-03 | Anlık bildirim (push) | Web'de yok | - | - | Yok | Not Applicable | Not Applicable | - | istekte isteğe bağlı, web'de yok, APNs ve FCM hesabı gerekir |
| HLP-01 | Yardım ve gizlilik | Help | - | Hepsi | Yardım | Not Started | Not Started | - | - |

## L. Yönetim ve moderasyon

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| ADM-01 | Admin paneli ve kurucu durumu | AdminHome | `/access/founder` | Admin, moderatör, kurucu | Yönetim | Not Started | Not Started | yetki birim | - |
| ADM-02 | Doğrulama talepleri: süzme, inceleme, karar, ilişkilendirme | Requests admin | `/admin/verifications*` | Admin + ModerationReview | Yönetim / Doğrulama | Not Started | Not Started | - | - |
| ADM-03 | Fotoğraf katkıları: onay ve ret | PhotoContributions | `/admin/photo-contributions*` | Admin + ModerationReview | Yönetim / Doğrulama | Not Started | Not Started | - | - |
| ADM-04 | Fotoğraf şikâyetleri: kaldırma ve çeşit düzeltme | Requests admin | `/admin/photo-reports`, `/admin/photos/{id}*` | Admin + ModerationReview | Yönetim / Doğrulama | Not Started | Not Started | - | - |
| ADM-05 | Bilgi düzeltme talepleri: onay ve ret | AdminCatalogChanges | `/admin/catalog-changes*` | CatalogManage | Yönetim / Doğrulama | Not Started | Not Started | - | - |
| ADM-06 | Üretici kaydıyla model ve çeşit ekleme | AdminCatalog | `/admin/catalog/*` | CatalogManage | Yönetim / Doğrulama | Not Started | Not Started | - | - |
| ADM-07 | İşlem geçmişi | Requests admin | `/admin/audit` | AuditRead | Yönetim / Doğrulama | Not Started | Not Started | - | - |
| ADM-08 | Kullanıcılar: arama, süzgeçler, sayfalama | AccessManagement | `/access/users` | UsersRead | Yönetim / Kullanıcılar | Not Started | Not Started | - | - |
| ADM-09 | Hesap işlemleri (uyarı, pasif, askı, kapatma, açma, topluluk kısıtı) | AccessEditor | PUT `/access/users/{id}/status` | UsersRestrict | Yönetim / Kullanıcılar | Not Started | Not Started | yetki birim | - |
| ADM-10 | Adminler ve yetki verme, kurucu koruması | AccessManagement | `/access/admins*` | AdminsRead okur, kurucu yazar | Yönetim / Adminler | Not Started | Not Started | yetki birim | - |
| ADM-11 | Hesap işlem geçmişi | AccessHistory | `/access/users/{id}/history` | UsersRead | Yönetim / Kullanıcılar | Not Started | Not Started | - | - |
| ADM-12 | Hesap itirazlarını sonuçlandırma | Appeals | `/access/appeals*` | UsersRestrict | Yönetim / Kullanıcılar | Not Started | Not Started | - | - |
| MOD-01 | Topluluk moderasyon kuyruğu ve kararlar | CommunityModeration | `/community/moderation*` | ModerationReview | Topluluk moderasyonu | Not Started | Not Started | yetki birim | - |
| MOD-02 | Kilitleme, yeniden incelemeye alma, şikâyet geçmişi | CommunityModeration | `/community/moderation/{id}` | ModerationReview | Topluluk moderasyonu | Not Started | Not Started | - | - |
| MOD-03 | Kategori yönetimi | CategoryEditor | PUT `/community/categories/{id}` | CommunityManage | Topluluk moderasyonu | Not Started | Not Started | yetki birim | - |
| MOD-04 | İçerik itirazları | ContentAppeals | `/community/content-appeals*` | ModerationReview | Topluluk moderasyonu | Not Started | Not Started | - | - |

## M. Platform gereksinimleri

| No | Özellik | Web ekranı | Uç / servis | Rol | Mobil ekran | iOS | Android | Test | Bağımlılık / engel |
|---|---|---|---|---|---|---|---|---|---|
| PLT-01 | `/u/{username}` ve `/garaj/{UUID}` bağlantıları | SocialProfile | - | Hepsi | Derin bağlantı | Not Started | Not Started | derin bağlantı birim | Universal Links ve App Links için alan adı gerekir |
| PLT-02 | Araç, liste, konu ve bildirim hedefleri | hash rotaları | - | Kullanıcı | Derin bağlantı | Not Started | Not Started | derin bağlantı birim | - |
| PLT-03 | Ekran okuyucu, yazı ölçeği, dokunma hedefi, azaltılmış hareket | UI_UX | - | Hepsi | Tüm ekranlar | Not Started | Not Started | bileşen birim | VoiceOver ve TalkBack elle denetim ister |
| PLT-04 | Zaman aşımı, iptal, yalnız GET için sınırlı yeniden deneme | lib.js | - | Hepsi | API istemcisi | Not Started | Not Started | API birim | - |
| PLT-05 | Çevrimdışı durum bilgisi | - | - | Hepsi | Hata durumu | Not Started | Not Started | API birim | Çevrimdışı yazma kuyruğu bilinçli olarak yok |

## Mobil için gereken backend değişikliği

Gerekçe geliştirmeden önce yazıldı: web oturumu `HttpOnly` cookie ile tarayıcıya bağlıdır. Sistem tarayıcısında açılan Google girişi, cookie'yi uygulamaya aktarmaz; Google gömülü WebView girişine izin vermez. Bu yüzden sınırlı bir mobil oturum uzantısı gerekir. Web cookie akışı, mevcut uçlar ve yetki kuralları değişmez. Ayrıntı: [MOBILE_ARCHITECTURE](MOBILE_ARCHITECTURE.md).
