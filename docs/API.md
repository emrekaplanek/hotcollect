# API sözleşmesi

Yeni endpoint prefix'i `/api/v1`. `/session` dışında cookie oturumu gerekir. UserId body/query'den alınmaz. Yazmalarda `Content-Type: application/json`, `X-HotCollect: 1` ve aynı Origin gerekir. Hatalar `{error,traceId}`; 400 validation,401 oturumsuz,403 rol/CSRF,404 sahiplik/kayıt,409 duplicate/concurrency,429 limit (`Retry-After` ile),502 provider geçersizliği,503 config,504 provider timeout. Özel yanıtlar no-store'dur.

## Oturum ve katalog

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/health` (prefix yok) | DB bağlantı kontrolü; anahtar dizini startup'ta doğrulanır |
| GET | `/session` | Oturum/rol/mock/dev-login göstergeleri; googleEnabled bayrağı, google yalnız iki OAuth değeri de hazırsa true; secret içermez |
| POST | `/development-login/{collector,second,admin,owner}` | Yalnız Development ve etkin profil seçimi ile izin verilen doğrulanmış Google yöneticisi. owner asıl oturuma döner. |
| POST | `/logout` | Web veya Bearer oturumunu sunucudan sil |
| GET | `/sessions` | Kendi açık oturumları: `[{id,kind:"web"/"mobile",device,created_at,last_used_at,current}]`. `device` boş olabilir |
| DELETE | `/sessions/{id}` | Kendi oturumunu uzaktan kapat; yoksa 404 |
| POST | `/sessions/revoke-others` | Bu oturum dışındaki tüm web ve mobil oturumları kapat → `{ended}` |
| GET | `/photo-storage` | `{used,limit}` bayt. Alan dolunca fotoğraf yüklemeleri 409 alır |
| GET | `/auth/mobile` (prefix yok) | Mobil giriş. `state` (16–128 karakter) ve `code_challenge` (S256, 43 karakter) zorunlu. Google hesap seçicisi, sonra `Mobile:CallbackUri` adresine `code`+`state` veya `error=google`+`state` |
| POST | `/account/delete` | `{confirmation:"HESABIMI SİL"}` → 204. Kendi hesabını kalıcı siler ve bütün oturumlarını kapatır. Kısıtlı hesap da çağırabilir. Kurucu 403 |
| POST | `/auth/mobile/apple` (prefix yok) | iOS. `{code,nonce,name}` → `{token}`. Kodu backend Apple ile değiştirir. Kapalıysa 503. `/session` yanıtındaki `apple` alanı açık olduğunu bildirir |
| POST | `/auth/mobile/token` | `{code,verifier}` → `{token}`. Kod 2 dakika geçerli ve tek kullanımlık. Sonraki isteklerde `Authorization: Bearer` |
| GET | `/catalog` | q,brand,model,year,series,color,type,rarity,owned=yes/no,wishlist=true,sort=name/year/brand,page,pageSize 1–60 |
| GET | `/catalog/facets` | Kaynaktaki filtre etiketleri |
| GET | `/catalog/{variantId}` | JSONB görünümü+source/ownership/fotoğraf katkı durumu |

Katalog sonucu `{items,total,page,pageSize,source,imageRightsVerified}`. Item `{variant_id,catalog,owned,photo_id}`. JSONB `catalog` null/eksik/boş değer ayrımını taşır. `images` URL'leri kullanım hakkı olmadığı için DTO'dan çıkarılır. SKU tekil anahtar değildir. `type` kaynak `segment` alanıdır; doğrulanmış gövde sınıfı değildir.

## Koleksiyon ve listeler

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/collection?q=&packaging=&rarity=&page=1` |24'lü sayfa; quantity fiziksel kopya sayısı. `rarity`: `rare` (Treasure Hunt + Super Treasure Hunt), `Treasure Hunt` veya `Super Treasure Hunt`; istatistik kartları bu filtrelerle koleksiyona bağlanır |
| POST | `/collection` | `{variantId,instance,addCopy}`; duplicate409; addCopy=true açık yeni kopya |
| GET | `/collection/{itemId}/instances` | Sahip olunan kaydın fiziksel kopyaları |
| DELETE | `/collection/{itemId}` | Çeşidi tüm fiziksel kopyalarıyla çıkarır; paylaşılan katalog fotoğrafları ayrılır, kişisel kopya fotoğrafları silinir |
| POST | `/collection/{itemId}/move` | `{targetListId}`; tek transaction: listeye ekle, koleksiyondan çıkar, kişisel kopya fotoğraflarını listeye taşı |
| PUT | `/instances/{instanceId}` | InstanceInput; version gerekir |
| DELETE | `/instances/{instanceId}?version=1` | Kopyayı sil; son kopyaysa ana kayıt çıkar |
| GET/POST | `/lists` | Listeleri oku / `{name,description}` oluştur |
| PUT/DELETE | `/lists/{id}` | Sahiplik denetimli düzenle/sil |
| GET | `/lists/{id}/items?page=1` |24'lü varyant listesi |
| POST | `/lists/{id}/items` | `{variantId}`; idempotent üyelik |
| DELETE | `/lists/{id}/items/{variantId}` | Koleksiyon etkilenmez |
| POST | `/lists/{id}/items/{variantId}/move` | `{targetListId}`; aracı ve kişisel liste fotoğraflarını tek transaction ile taşır; aynı liste 400 |
| POST | `/lists/{id}/purchase` | CollectionInput; wishlist→koleksiyon transaction |
| GET | `/statistics` | totals,spending,currency,charts,series,dateBasis |

InstanceInput: `{condition:'Unknown'|'Mint'|'Good'|'Worn',packaging:'Unknown'|'Carded'|'Loose',purchasePrice:null|number,currency:'TRY',purchaseDate:null|'YYYY-MM-DD',notes:'',version:1}`. Üç harf ISO biçimi, nonnegative fiyat,4000 karakter not sınırı. Liste açıklaması1000,adı80 karakter. Koleksiyon ana modüldür, liste endpoint'leri üzerinden silinip adlandırılamaz.

## AI / doğrulama

| Yöntem | Yol | Açıklama |
|---|---|---|
| POST | `/recognitions` | `{scanType:'Carded'|'Loose',images:[{mimeType,data(base64)}],aiConsent:true,useHotPoint?:bool}`;1–4görsel,4MB/adet,14MB toplam JSON |
| POST | `/verifications` | `{analysisId,description}`; tamamlanmış sahibi olunan analiz gerekir |
| GET | `/recognitions?page=1` | Saklanan kendi taramaları `{items,total,page,pageSize}`; fotoğraf içermez. `expires_at` null ise açık talep bekliyor. Silme ucu yoktur |
| GET | `/recognitions/{id}` | Kendi analizi; admin yalnız talebe bağlı analizleri açabilir |
| POST | `/verifications/{id}/supplements` | `{analysisId,description,version}`; ek analiz/açıklama aynı talepte tutulur |
| GET | `/verifications?page=1` | Kendi talepleri,24'lü |
| GET | `/verifications/{id}` | Talep+görseller+AI/matcher+geçmiş |
| GET | `/notifications` | Son100 bildirim |
| PUT | `/notifications/{id}/read` | Sahiplik denetimli okundu |

Recognition cevabı `{id,result:{ai:{features,isMock,model,tokens},matches:[{variantId,catalog,score,reasons,photoId}],catalogVerified:false,requiresUserConfirmation:true},cached}`. Maksimum5 ilgili matcher adayı. Gemini'nin candidateSuggestions değerleri ayrı features içindedir. Kullanıcı/fotoğraf/type hash bazında dedup. Mock hiçbir aday uydurmaz. Match puanı olasılık değildir.

## Eksik araç bildirimi

| Yöntem | Yol | Açıklama |
|---|---|---|
| POST | `/missing-vehicles` | `{packaging,sku,modelName,note,images[1–3],reviewConsent:true,shareConsent:true}`; iki izin de zorunlu. Saatte 5, açık 10 bildirim. Gemini çağrılmaz |
| GET | `/admin/catalog/missing-vehicles?status=Open&page=1` | `CatalogManage`; liste |
| GET | `/admin/catalog/missing-vehicles/{id}` | Bildirim, fotoğraf kimlikleri ve varsa Gemini önerisi |
| GET, POST, DELETE | `/admin/catalog/missing-vehicles/{id}/photos[/{photo}]` | Fotoğrafı gösterir, yönetici ek fotoğraf ekler veya kendi eklediğini siler; toplam 8 |
| POST | `/admin/catalog/missing-vehicles/{id}/evaluate` | Fotoğrafları Gemini'ye gönderen **tek** uç; yalnız yönetici düğmesiyle çalışır. Günlük sınır `Gemini:DailyAdminLimit` (50) |
| PUT | `/admin/catalog/missing-vehicles/{id}/review` | `decision`: Approved (yeni çeşit), Matched (var olan araç) veya Rejected. Bildirimin fotoğrafları karardan sonra silinir; seçilenler önce kataloğa kopyalanır |

## Üyelik, ödeme ve reklam

Kurallar: [MEMBERSHIP](MEMBERSHIP.md). `POST /recognitions` hakkı biten Standart üyede 402 ve `{error, code:"pro_required"}` döner. `/session` ek olarak `plan`, `ads` (Pro'da ve kapalıyken `null`) ve `aiTrial` verir. Ücretsiz hak bitince `useHotPoint:true` gönderilirse 1 Hot Point harcanır; gönderilmezse veya puan yoksa 402 sürer. `/membership` bakiyeyi `hotPoints` ile verir.

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/pricing` | Oturumsuz. `amount`, `listAmount`, `currency`, `percent`, `showOldPrice`, `termsUrl`, `privacyUrl` |
| GET | `/membership` | `plan`, `staff`, `subscription`, `aiLimit`, `aiUsed`, `aiLeft` (Pro'da `null`), `price`, `accountToken`, `stores {web, ios, android}` |
| PUT | `/membership/renewal` | `{autoRenew}`; yalnız web aboneliği |
| POST | `/membership/checkout` | Fatura bilgileri ve `acceptTerms`; ödeme sayfasının adresini döner. Bilgiler saklanmaz |
| POST | `/membership/store` | `{store:"apple"|"google", token}`; satın alma mağazayla doğrulanır, güncel üyelik döner |
| POST | `/ads/events` | `{platform, placement, kind:"impression"|"click"}`; yalnız günlük toplam tutulur |
| GET | `/access/summary` | Üye özeti (`UsersRead`) |
| GET | `/access/users?plan=Pro|Standard` | Plan süzgeci; satırlarda plan, AI kullanımı, kullanılan gün, araç ve liste sayıları |
| PUT | `/access/users/{id}/plan` | `{plan, reason, version, until}` (`PlansManage`) |
| GET/PUT | `/admin/ads`, `/admin/pricing`, `/admin/payments` | `{value, version}`; gizli anahtarlar geri dönmez. Eski `version` 409 alır |

| GET | `/config` | Oturumsuz. `ads` (live, test, off), `analytics` (kapalıysa `null`), `consentVersion`, `scanLimit`, `site` |
| POST | `/hot-points/convert` | `{scans, key}`; oran girilmediyse 409. Güncel üyelik döner |
| GET | `/access/users/{id}/credits?page=` | Haklar, puan ve hareketler (`UsersRead` veya `CreditsManage`) |
| POST | `/access/users/{id}/credits` | `{account:"scan"|"point", type, amount, reason, key}` (`CreditsManage`); aynı `key` ikinci kez işlemez |
| PUT | `/access/users/{id}/scan-limit` | `{limit, reason, version}`; `limit:null` kişisel limiti kaldırır |
| GET/PUT | `/admin/analytics`, `/admin/firebase`, `/admin/site` | `SettingsManage` |
| GET/PUT | `/admin/scan-rules` | `CreditsManage` |
| GET/PUT | `/admin/seo` | `SettingsManage`; genel ayarlar, sayfa metinleri, tek sayfa değişiklikleri, ad eşleştirmeleri |
| GET | `/admin/seo/report`, `/admin/seo/preview?path=` | `SettingsManage`; kapalı olma nedenleri, katalog eksikleri, bir sayfanın Google görünümü |
| GET | `/admin/seo/documents` | `SettingsManage` |
| PUT | `/admin/seo/documents/{id}` | `{kind, content:{tr,en}, cars, published, version}`; yeni belgede `version:0` |
| POST | `/admin/seo/documents/preview` | Metnin sayfada görünecek hali |
| GET | `/admin/keys` | `SettingsManage`; panelden ve ortamdan girilen anahtarların salt okunur listesi. Gizli değer hiç gönderilmez (`set`, bazılarında son 4 karakter `tail`); tanınmayan `A__B` değişkeninin yalnız adı görünür. Yönetici e-postaları `AdminsRead` ister |
| GET | `/admin/diagnostics`, `/admin/settings-history` | `AdsManage` veya `SettingsManage`; Google'a istek göndermez |

`/session` içindeki `ads` her platform için `mode` taşır: `live`, `test` veya `off`. Bilinmeyen değer kapalı sayılır.

API dışındaki yollar: `GET /odeme/{id}` (iyzico formu), `POST /webhooks/iyzico|apple|google`, `GET /ads.txt`, `GET /app-ads.txt`. Oturumsuz sayfalar: `/tr/…`, `/en/…`, `/robots.txt`, `/sitemap.xml`, `/sitemaps/{ad}.xml`, `/og.png?p=`, `/img/{kod}/{ad}-{320,640,1280}.webp`, `/embed/car/{kod}`, `/embed/collector/{ad}`; bkz. [SEO_GUIDE](SEO_GUIDE.md).

## Fotoğraflar

| Yöntem | Yol | Açıklama |
|---|---|---|
| POST | `/photos` | `{variantId,image,instanceId? ,listId?}`; kişisel kayıt hedefi zorunlu |
| POST | `/photo-contributions` | `{variantId,image,consent:true,variantConfirmed:true}`; reservation+güvenli decode → Pending; Gemini çağrılmaz |
| GET | `/photos/{id}` | JPEG; yalnız sahibi/admin veya aktif onaylı katalog |
| DELETE | `/photos/{id}` | Sahibi siler / izni geri çeker; bytes silinir |
| POST | `/photos/{id}/reports` | `{reason,notes}`; reason: Inappropriate,PersonalData,WrongVehicle,LowQuality,Copyright,Other |
| GET | `/hot-points` | Yalnız oturum sahibinin kullanılabilir `{total}` puanı (kazanılan − harcanan) |
| GET | `/my-photos` | Son100 fotoğrafın durumu; bytes içermez |

MIME JPEG/PNG/WebP; imza+decode ve boyut kontrolleri vardır. Yeni fotoğraflar metadata'sız JPEG'e çevrilir. Mock/unknown/servis hatası yayımlama yapmaz. Varyant başına tek aktif veya processing katalog katkısı DB partial unique index ile korunur.

## Admin (backend Admin rolü zorunlu)

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/admin/verifications?page=1&status=Pending` | Tüm talepler; isteğe bağlı durum filtresi |
| GET | `/admin/verifications/options?q=` | İlişkili talep seçimi için25hafif sonuç; yalnız admin |
| GET | `/admin/verifications/{id}` | AI gözlemleri/suggestions ile matcher ayrı |
| PUT | `/admin/verifications/{id}` | `{status,notes,variantId?,version,relatedId?}`; eşleştirmede variantId zorunlu |
| GET | `/admin/photo-contributions?page=1` | İzinli Pending katkılar,24kayıt; katalog bilgisi; görsel ayrı yetkili endpoint |
| PUT | `/admin/photo-contributions/{id}/review` | `{decision:Approved/Rejected,reason,confirmed:true}`; onayda doğrulama zorunlu, `reason` yalnız redde zorunlu (onayda isteğe bağlı not). `{status,hotPointsAwarded}` döner |
| GET | `/admin/photo-reports` | Son100 şikâyet+moderasyon |
| DELETE | `/admin/photos/{id}` | Body `{reason}`; kaldırma audit kaydı |
| PUT | `/admin/photos/{id}/variant` | `{variantId,reason}`; hedef reservation+yeniden moderasyon; belirsizlikte yayımlanmaz |
| GET | `/admin/audit` | Son100 yönetici işlemi |
| GET/POST | `/admin/catalog/models` | Model seç / `{brand?,modelName,vehicleType?,sourceUrl}` |
| POST | `/admin/catalog/variants` | `{sourceUrl,sourceRecordId,evidence,manufacturerVerified:true,modelId,catalog}` |

Admin kaynak bağlantısı HTTPS mattel.com veya alt alan adı olmalıdır. URL kaydedilir; otomatik veri toplama/üretici doğrulaması yapılmaz, admin belgeyi inceleyerek onaylar. Gemini önerisi kanıt sayılmaz. Sonuçlanan talep history+audit+notification yazar; kullanıcı koleksiyonuna otomatik kayıt yazmaz. İlişkilendirme yalnız açık admin işlemiyle olur; benzerlikten otomatik birleştirme yoktur.

Kaldırılan yerel garaj ve dışa aktarma uçları HTTP 404 döndürür.

## Yerel görseller

Oturum gereklidir. POST /api/v1/local-images/lookup gövdesi en fazla 100 variant_id içeren JSON dizisidir. Yanıt, kimlik başına SHA-256 veya null döndürür. GET /api/v1/local-images/{id}/{hash} yalnız güncel eşleşmede çalışır. CDN yanıtı WebP olmalı ve dosya özeti eşleşmelidir. Eşleşme yoksa veya CDN erişilemezse 404 döner. Tarayıcıya özgün URL, dosya yolu veya CDN adresi verilmez.

GET /api/v1/local-images/gallery/{id} oturum gerektirir. Tek araç çeşidine ait hazır SHA-256 değerlerini links.position sırasıyla, tekrarları kaldırarak döndürür. Eşleme yoksa boş dizi döner. Kartlar yalnız lookup üzerinden kapak ister. Detayda varsa onaylı fotoğraf dizinin önüne eklenir. Görsel uç noktası sadece o kimliğin dizisinde bulunan özetleri kabul eder.

### Kartonet OCR katalog sorgusu

Mevcut yetkili `GET /api/v1/catalog` isteğinde isteğe bağlı `ocrSku=CFH97` veya `ocrModel=...` kullanılır. Tam ad eşleşmezse istemci `ocrModel=...&ocrPrefix=true` ile ikinci adımda normalleştirilmiş başlığın ön ekini arar (en az 6 karakter; kısa başlık ve yeni yıl önce, en çok 5 aday, kullanıcı onayı gerekir). Son adım `ocrFuzzy=<kısmen okunan satır>&ocrAnchor=<emin okunan 4+ harfli kelime>`: başlığında anchor geçen kayıtlar, benzer karakterlerin (6/8, 0/o, 1/l…) yarım maliyet sayıldığı düzenleme mesafesine göre sıralanır; eşiği aşanlar elenir, en çok 5 aday döner. Fotoğraf veya tam OCR çıktısı kabul edilmez/gönderilmez. `ocrSku` üç harf + iki rakam biçiminde tam kodu eşleştirir ve modele önceliklidir. `ocrModel` normalleştirilmiş tam başlığı arar; genel Hot Wheels/telif/sayı girdileri ve yalnız seri olan satırlar ("SILVER SERIES") reddedilir, "HW ARMORED TRUCK" veya "... BLACK SERIES" kabul edilir. OCR sorguları ilk sayfada en fazla beş çeşidi, kalıcı kimlikleri ayrı olarak döndürür. Gemini çağrısı, analiz kaydı veya koleksiyon kaydı oluşturmaz. Elle arama mevcut `q` parametresini kullanmayı sürdürür. Veritabanı şeması değişmez.

OCR aramalarında başlıktaki aksanlar yok sayılır (`COUPE` = `Coupé`) ve sonuçlar yeniden eskiye sıralanır. `ocrModel` tam eşleşmesi 1–4 sonuç verirse ve ad en az 6 karakterse liste aynı adla başlayan daha uzun adlarla beşe tamamlanır. `ocrAnchor` 3–30 harftir; 3 harfli olanlarda satır en az 6 karakter olmalıdır. Tek kelimelik satırda benzerlik eşiği daha sıkıdır ("FIAT", "Fiat 500" önermez).

Harfle başlayan `ocrModel`, `ocrPrefix=true` iken başında yıl olan başlığı da bulur ("PAGANI ZONDA CINQUE", "2009 PAGANI ZONDA CINQUE").

`ocrLoose=satır|satır|...` net okunamamış en fazla 24 kısa satırı (her biri en çok 60 karakter, aşarsa 400) tek istekte tam katalog başlıklarıyla karşılaştırır. Anchor gerekmez, bu yüzden adlar neredeyse aynı olmalıdır: 8 karakter ve üzeri başlıkta fark en çok %22'dir. Daha kısa başlıkta fark yalnız benzer karakterlerdir (0/O, 1/L, H/M); ayrıca bir kez okunmuş çift harf ("DEORA I") ve en az iki rakamı doğru okunmuş 7 karakterlik adda tek harf ("BTW 2002") kabul edilir. Başındaki yıl hiç okunmamış başlık da bulunur ("FORD F-150 RAPTOR"). Katalogdaki bir seri adıyla aynı olan satır, aynı adda araç yoksa atlanır: "STREET BEASTS", "Street Beast" önermez. En yakın beş başlığın en yeni varyantları, en çok 5 kayıt döner; neredeyse eşit yakın başlıklar ('14 ve '64 Corvette Stingray) sırayla listelenir. `ocrLoose` bilmeyen eski sunucu parametreyi yok sayıp rastgele araç döndürür, bu yüzden yeni web ve mobil sürümden önce sunucu güncellenmelidir.

## Fotoğraf katkısı ve Hot Point
Katkı yüklemek yayına almaz. Kullanıcı araç eşleşmesi ve ekosistemde kullanım iznini ayrı, başlangıçta boş kutularla doğrular. Pending fotoğrafı yalnız sahibi/admin görebilir. Admin uygun içerik, kişisel veri yokluğu, kalite ve doğru varyantı doğrular. Karar, bildirim, audit ve puan tek transaction'dadır. Aynı onayın tekrarı409 verir. Red/geri çekilmiş izin puan kazandırmaz.

Onaylanan katkı 1 Hot Point kazandırır. `photo_rewards` ledger'ında fotoğraf kimliği, kullanıcı+variant ve kullanıcı+temizlenmiş fotoğraf SHA256 özeti unique'dir. Aynı kullanıcının aynı varyantı veya aynı görseli tekrar sunması ikinci puan kazandırmaz. İzin geri çekilmesi görseli kaldırır; önceden kazanılmış puanı silmez. Eski onaylı fotoğraflara geriye dönük puan verilmez. SKU birleşimi yapılmaz.

## İstatistikten koleksiyon filtreleme
`GET /collection` mevcut `q`, `packaging`, `rarity`, `page` parametrelerini korur. `stat` seçenekleri: `brand`, `year` (çıkış yılı), `series`, `monthly` (edinim ayı YYYY-MM), `yearly` (edinim yılı YYYY), `spending`, `unpriced`, `dateFallback`, `completedSeries`, `seriesScope`. `value` tam etiket/değer/para birimidir; JSON null etiketi için `missing=true`, boş metin için `value=` kullanılır. `seriesScope` ayrıca `scopeYear`/`scopeSegment` alır; eksik olan scope alanı NULL ile eşleşir. Seri tamamlama yalnız doğrulanmış ve kullanıcının tüm varyantlarına sahip olduğu kapsamları içerir.

Grafikler ve koleksiyon aynı edinim tarihini kullanır: satın alma tarihi, bilinmiyorsa fiziksel kopyanın eklenme tarihi. Harcama filtresi yalnız belirtilen para biriminde fiyat girilmiş kopyaları içerir. Ambalaj/tarih/fiyat filtreleri aynı fiziksel kopyada birlikte eşleşir. Her sonuç `quantity` (varyantın toplam kopyası) ve `matching_quantity` (filtreye uyan kopyalar) döndürür. Sorgular kullanıcıya özel, parametreli ve sunucuda sayfalıdır; şema değişikliği yoktur.

### Sayfalama
`GET /catalog`, `GET /collection` ve `GET /lists/{id}/items` `page` ve `pageSize` (1–200) alır; varsayılan `pageSize` 24'tür, aralık dışı değer 400 döner. Arayüz 30/50/80/100/200 seçeneklerini sunar ve seçimi tarayıcıda (`hotcollect-page-size`) hatırlar.

### Toplu koleksiyon işlemleri ve puan geçmişi

Şema/migration değişikliği yoktur. Tüm endpoint'ler mevcut kullanıcı doğrulaması ve yazma CSRF kontrolü altındadır.

- `POST /api/v1/lists/{id}/items/bulk`: `{ "variantIds": ["uuid", "uuid"] }`. 1–200 farklı kimlik, hedef listenin ve seçilen koleksiyon kayıtlarının sahipliği kontrol edilir. Tek transaction; mevcut üyelik tekrar eklenmez. Koleksiyondan çıkarmaz.
- `PUT /api/v1/instances/bulk`: `{ "instances": [{"id":"uuid","version":1}], "condition": "Good", "packaging": null }`. 1–200 farklı fiziksel kopya; null alan korunur. En az bir alan gerekir. Mevcut kondisyon/ambalaj enumları geçerlidir. Sabit sırada satır kilitleri, ownership ve optimistic version kontrolü; herhangi bir kopya bulunamaz/değişmişse tüm işlem rollback (404/409). Diğer kopya alanlarına dokunulmaz.
- `GET /api/v1/hot-points/history?page=1`: `{items:[{variant_id,title,points,created_at}],hasMore,page}`. Yalnız kullanıcının kendi ödülleri ve harcamaları; yapay zekâ taraması `points:-1`, `variant_id:null` döner; sayfa başına 20, tarih ve fotoğraf kimliği ile kararlı sıralama. Fotoğraf bytes/hash veya başka kullanıcının bilgilerini döndürmez.

### Teknik sorun bildirimi

- `POST /problem-reports` body `{message,client?:"web"|"ios"|"android",appVersion?}`. Oturum gerekir. Metin 10–2000 karakterdir. Hesap başına saatte en çok 5 bildirim alınır, fazlası 429 döner. Yanıt `{id,status}`.
- `GET /admin/problem-reports?status=Open|Resolved&page=1`: Admin rolü ve ModerationReview. `{items,total,page,pageSize}`. Kullanıcının adı döner, kimliği ve e-postası dönmez.
- `GET /admin/scans?q=&page=1` ve `GET /admin/scans/{id}`: Admin rolü ve ScansRead. `q` ad veya kullanıcı adında arar. Liste fotoğraf içermez; tek tarama fotoğrafları ve sonucu döner ve her çağrı işlem geçmişine `scan.view` yazar. Kimlik ve e-posta dönmez.
- `PUT /admin/problem-reports/{id}` body `{resolution?}` (en çok 1000 karakter). Bildirimi sonuçlandırır ve kullanıcıya bildirim gönderir. İkinci karar 409 döner. İşlem geçmişine yalnız durum ve yönetici yanıtı yazılır.

## Topluluk ve kullanıcı yönetimi

Anonim: `GET /community/explore?q=&sort=popular|week|month|new|fresh|size|rare|spending&currency=TRY&page=1`, `/community/address/{u|garaj}/{address}`, `/community/garages/{publicId}`, `/community/garages/{publicId}/vehicles?q=&page=1&list={uuid}`, `/community/compare?a={uuid}&b={uuid}&mode=common|onlyA|onlyB&page=1`, `/community/categories`, `/community/content?garage=&parent=&category=&page=1`, `/community/photos/{approvedPhotoId}`. Tüm yollar `/api/v1` altındadır. Özel profil/listeler 404 döner; public fotoğraf aktif izin gerektirir.

Authenticated: `GET/PUT /community/mine`; `GET /community/profiles/{publicId}/collection?q=&page=1` (yalnız `show_collection`; katalog bilgisi, fiyat/not yok); `/community/mine` body ayrıca `showCollection`, `showLists`, `shareCollection`, `searchVisible` (gönderilmeyen değişmez); `PUT /community/mine/username` body `{username}` (ilk giriş; `generated=false` yapar, alınmışsa 409); `GET /community/mine` yanıtındaki `guide_seen`, kullanım rehberi bildiriminin bu hesaba gösterilip gösterilmediğidir; `PUT /community/mine/guide-seen` (gövde `{}`) gösterildi olarak kaydeder, 204; `PUT /community/mine/cover` body `{cover}` (hazır kapak anahtarlarından biri: jdm, american-muscle, supercar, ralli, off-road, formula, le-mans, hot-rod, lowrider; geçersizse 400; profil yanıtı `cover` döner); `PUT /community/garages/{publicId}/{vote|follow|block}` body `{active:true|false}`; `GET /community/feed?page=1`; `PUT /community/lists/{id}` body `{public:true|false}`; `GET /community/blocks`; `GET /community/my-content?page=1`; `POST /community/content`; `PUT/DELETE /community/content/{id}`; silmede `?version=N&hide=true` yalnız garaj sahibinin yerel gizlemesidir. `POST /community/content/{id}/reports` body `{reason}`; `POST /community/content/{id}/appeals` body `{message}`. `GET /community/notices`, `PUT /community/notices/read`.

ModerationReview: `GET /community/moderation?status=PendingReview|Reported|Published|Rejected|Removed&page=1`, `GET /community/moderation/{id}`, `PUT /community/moderation/{id}` body `{decision,reason,version,locked?,pinned?,category?}`; karar Published/Rejected/Removed/Manage/PendingReview. `GET /community/content-appeals?page=1`, `PUT /community/content-appeals/{id}` body `{resolution}`. CommunityManage: `PUT /community/categories/{id}` body `{name,adminOnly,archived,position}`.

Erişim yönetimi: `GET /access/users` veya `/access/admins?q=&status=&role=&page=1`; `GET /access/users/{publicId}/history`; yalnız Owner `PUT /access/admins/{publicId}` body `{role,permissions,active,reason,version}`. UsersRestrict: `PUT /access/users/{publicId}/status` body `{action:Active|Suspended|Banned|CommunityRestrict|CommunityRestore|Warning,reason,version,until?}`. UsersDelete: `DELETE /access/users/{publicId}` JSON body `{confirmation:publicId,reason,version}` ve güncel Google auth. `GET /access/status`, `POST /access/appeals` body `{message}`; UsersRestrict ile `GET /access/appeals?page=1`, `PUT /access/appeals/{id}` body `{resolution}`.

Mevcut `POST /lists/{id}/items/bulk` `{variantIds:[uuid,...]}` koleksiyondan liste seçicide kullanılır. DB unique üyeliği korur; liste sahipliği backend'de kontrol edilir, koleksiyon silinmez.

`GET /collection/series?page=1` authenticated, kullanıcıya özel seri kartlarıdır: `{items:[{name,year,segment,total,owned,verified,progress}],hasMore,page}`. Altı kapsam/sayfa. `owned` benzersiz varyant sayısıdır; `progress` yalnız doğrulanmış seri kapsamı için hesaplanır, diğerlerinde null.

Devam güncellemesi: `/access/users` ve `/access/admins` için `from=YYYY-MM-DD`, `to=YYYY-MM-DD` (son gün dahil), `visibility=public|private|none`; q ayrıca kullanıcı adı/garaj adını arar. Varsayılan Deleted kayıtları hariç tutar. Owner `GET /access/founder` ile pin zamanını, doğrulanmış ve mevcut kimlik durumunu görür; e-posta/subject dönmez.

`GET /collection/series/vehicles?name=...&year=...&segment=...&page=1` aynı kapsamdaki tüm katalog varyantlarını sahip olunanlar önce olacak şekilde sayfalar. `GET /catalog?withImage=true` indirilen/onaylı fotoğrafı olan kayıtları seçer; q/OCR araması fotoğrafsızları dışlamaz. Facet release_year azalandır.

`GET /community/notices?page=1` artık `{items,hasMore,page}` döner; kayıtlar güvenli `destination` taşır, kaynağın güncel görünürlüğü denetlenir. GarageInput `notificationPreferences` sözlüğünde social/responses/moderation/account boolean değerlerini kabul eder; missing türler açık, socialNotifications ana anahtardır. Yeni/ayarlanmamış profiller otomatik public takma ad/adresle başlar; mevcut private seçimler korunur.

## Sosyal profil ve seçilmiş garajlar (migration 012)

- `/u/{username}` sosyal profildir; eski `/garaj/{slug}` adresleri profile yönlenir. `/garaj/{space UUID}` bağımsız garaj ekranıdır. Eski alias adresler tutulur.
- `GET /community/profiles/{username}` public kimlik ve sayaçlar; özel profil yalnız sahibine görünür.
- `GET /community/profiles/{publicId}/spaces|lists|connections` server pagination. Connections `followers=true`; lists `space={uuid}` alabilir. Yalnız paylaşılan listeler, açık ilişkilendirilmiş garajlar görünür.
- `GET/POST /community/spaces`, `PUT/DELETE /community/spaces/{id}` sahibi için; güncelleme/silme version ister. Ana garaj silinemez. En fazla 30 garaj.
- `GET /community/spaces/{id}/vehicles?q=&page=`, `PUT .../members {variantId,active}`, `POST .../members {variantIds}` (1–200, tek transaction, ownership, unique). Silinen koleksiyon kaydının vitrin referansı FK cascade ile kalkar. Koleksiyon hiçbir garaj silme işleminde silinmez.
- `PUT /community/lists/{id}/space {space:null|uuid}` listeyi bir garajla ilişkilendirir; yayımlamaz. Yayın izni mevcut ayrı endpoint'tedir.
- `GET /community/content` ek filtreler: `author={publicId}`, `following=true`, `topicsOnly=true`. Aynı içerik sistemi kullanılır; türler Discussion/Update/Vehicle/Showcase/Question/Guide.
- Mevcut `POST/PUT /community/content` isteğine `postType`, isteğe bağlı `variant`, `space`, `list`, `image:{mimeType,data}`, `photoConsent`, yeni paylaşımda zorunlu `rulesAccepted:true` (yoksa 400) ve düzenlemede `removePhoto` eklenmiştir. Metin otomatik kontrolden geçince hemen Published olur ve yanıt bildirimi gider; yeni image izin olmadan reddedilir, metadata temizlenir ve PendingReview olur; Rejected/Removed içeriğin düzenlemesi PendingReview olur. Gemini çağrılmaz. Okuma DTO'larında `author_picture`/`picture` yalnız açık profillerde Google avatar URL'sidir. Gizli/silinmiş hedeflerin bağlantıları public DTO'dan çıkarılır.
- `GET /community/content/{id}/image` yayımlanmış görsele veya sahibi/yetkili moderatöre erişim verir. Düzenleme eski yayını gizler. `PUT /community/moderation/{id}` fotoğraflı yayında ayrıca `photoReviewed:true` gerektirir.
- `PUT /community/content/{id}/like {active}` kullanıcı/içerik unique, idempotent, engelleme/kısıtlama ve rate limit uygulanır. Hot Point üretmez.
- Koleksiyon ekleme, profil kaydetme, liste yayımlama otomatik akış olayı üretmez. Eski feed endpoint'i yalnız takip edilenlerin onaylı açık paylaşımlarını döndürür.

`hotcollect.garages` geriye uyumluluk için profil kimliği tablosu olarak kalır. `garage_spaces`, `garage_space_items`, `content_media`, `content_likes` yenidir. `public_collection_items` görünümü eski public araç/karşılaştırma/istatistik endpoint'lerini seçilmiş açık garaj üyeliğine sınırlar. Katalog tablosu değiştirilmez.


### Ana sayfa akışı ve keşif
`GET /community/content?latest=true&pageSize=3&page=1` ana sayfa için kullanılır. pageSize 1–24; latest=true pinned önceliği yerine created_at DESC,id sırası kullanır. Varsayılan konu sıralamasında sabitlenmiş içerik davranışı korunur. Mevcut moderasyon/engelleme/görünürlük filtreleri değişmez. `following=true` aynı filtreleri takip edilen yazarlarla sınırlar.

`GET /community/discover?kind=spaces|lists&q=&page=1` en fazla 24 kayıt + hasMore döndürür. Kullanıcı kimliği public UUID/@username ile sınırlıdır; yalnız Active ve public profil, public garaj veya açıkça yayımlanmış liste görünür. Özel garaja bağlı liste elenir. Sorgular parametrik ve server pagination kullanır; yeni tablo/migration yoktur.

### Hesap itirazı uygunluğu
`GET /access/status` mevcut account/appeals/warnings yanında `appeal:{canSubmit,pending,reason}` döndürür. Askı/süresiz kapatma/silinmiş hesap/topluluk kısıtlamasında, bekleyen itiraz yoksa gönderim açılır. Silinmiş hesap için community_restricted bayrağından bağımsız başvuru hakkı vardır; yalnız kendi status/appeal uçlarına erişir, hesap otomatik açılmaz. Aktif/kısıtsız hesapta sebep açıkça döner. `POST /access/appeals` aynı kuralları DB transaction/user row lock ile tekrar uygular; eşzamanlı isteklerde tek pending kayıt oluşur. Bekleyen/kısıtsız durum 409, boş metin 400. Frontend hata metnini formda tutar, açıklama kaybolmaz.

İtiraz inceleme DTO'su (`GET /access/appeals`): `display_name`, `username`, `profile_name`, `account_status`, `status_reason`, `restricted_until`, `community_restricted`, `community_reason`, `community_until`, `account_created_at`, `public_id`, itiraz metni/tarihi. `verified_email` yalnız Owner/UsersRead için döner (`identity_visible`); endpoint ayrıca UsersRestrict gerektirir. Deleted için ad anonim, username/profile/email null'dır; silinmiş bilgiler yeniden oluşturulmaz. Provider kimliği ve koleksiyon ayrıntıları dönmez.


## Güncel hesap yaşam döngüsü (migration 013)
`Inactive` veri koruyan pasif hesaptır. `PUT /access/users/{publicId}/status` action=Inactive erişimi durdurur, admin grant'ini durdurur; kişisel veriyi silmez. Active yeniden açar. Eski DELETE endpoint'i uyumluluk için yalnız Inactive işlemine yönlenir ve UsersRestrict ister; kalıcı silmez. Kurucu korunur. Directory status=Inactive destekler; ad/e-posta ve eski kayıtlar korunur.

`PUT /access/appeals/{id}` artık `{decision:"Approved"|"Rejected",resolution,version,accountVersion}` ister. Eksik karar/sürüm 400, eşzamanlı/eski karar 409. UsersRestrict + hedef admin/kurucu koruması uygulanır. Karar ve hesap güncellemesi access advisory lock + row lock + transaction ile atomiktir. Kabul Active yapar, hesap/topluluk kısıtlarını temizler; admin grant'ini geri açmaz. Ret durumu değiştirmez. Audit ve kullanıcı bildirimi yazılır.

Queue Pending kayıtlar ve eski Resolved/decision=null metin yanıtlarını içerir; DTO status/decision/version/account_version taşır. Own status appeal geçmişinde decision/version vardır. Eski silinmiş hesabın kabulü boş hazır listeler, özel takma profil ve ana garajı idempotent kurar; geçmiş veriyi geri getirmez. Otomatik toplu geri açma/e-posta atama yoktur. Önceki yalnız resolution gövdesiyle sonuçlandırma davranışı artık geçerli değildir.

## Kartonet OCR teşhisi
`POST /api/v1/ocr-diagnostics`: oturumlu istemcinin sınırlı sayısal teşhis özeti; başarılı alım 204. Alanlar `id`, `platform`, `region`, `kind` (`Carded` veya `Loose`, isteğe bağlı), `outcome`, `durationMs`, `passes`, `codes`, `models`, `lines`, `searches:[{mode,status,count}]` (`mode`: sku, model, prefix, fuzzy, loose). Beklenmeyen alanlar reddedilir; fotoğraf veya OCR/sorgu metni kabul edilmez. Ayrı limit 20/dakika; Gemini çağrısı/kotası yoktur. İstemci bildirimi ve kalıcı günlük dosyaların sınırları: [OCR_DIAGNOSTICS](OCR_DIAGNOSTICS.md).

## Dil ve içerik çevirileri (027)
GET/PUT `/api/v1/preferences/locale`: oturum sahibinin `locale`/`localeVersion` tercihi. Yazma `{culture,version}`; eski sürüm 409 `locale_conflict`. `X-HotCollect-Locale` ve `Accept-Language` desteklenir; error code dilden bağımsızdır. GET `/api/v1/localization/content` İngilizce fallback ve sayfalama; GET/PUT `/api/v1/admin/localization` SettingsManage ister. Yeni içerik `kind,key,culture,title,description,version`; güncelleme 409 conflict ve audit. Ayrıntı [I18N](I18N.md).
## Admin sürüm bilgileri

`GET /api/v1/admin/release` — yalnız Admin; anonim 401, üye 403. `Cache-Control: no-store`.
Yanıt: `version`, `revision` (tam commit veya null), `stage` (`test`, `production`, `local`, `development`, `unknown`), `builtAt` ve `deployedAt` (ISO-8601 veya null). `deployedAt` bu imajın mevcut ortamda ilk aktivasyonudur; aynı sürümün restart'ında korunur. Kaynak: [VPS](VPS.md#admin-panelinde-sürüm-bilgileri). Mobil değişikliği gerektirmeyen ek bir endpoint'tir.
