# API sözleşmesi

Yeni endpoint prefix'i `/api/v1`. `/session` dışında cookie oturumu gerekir. UserId body/query'den alınmaz. Yazmalarda `Content-Type: application/json`, `X-HotCollect: 1` ve aynı Origin gerekir. Hatalar `{error,traceId}`; 400 validation,401 oturumsuz,403 rol/CSRF,404 sahiplik/kayıt,409 duplicate/concurrency,429 limit,502 provider geçersizliği,503 config,504 provider timeout. Özel yanıtlar no-store'dur.

## Oturum ve katalog

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/health` (prefix yok) | DB bağlantı kontrolü; anahtar dizini startup'ta doğrulanır |
| GET | `/session` | Oturum/rol/mock/dev-login göstergeleri; googleEnabled bayrağı, google yalnız iki OAuth değeri de hazırsa true; secret içermez |
| POST | `/development-login/{collector,second,admin,owner}` | Yalnız Development ve etkin profil seçimi ile izin verilen doğrulanmış Google yöneticisi. owner asıl oturuma döner. |
| POST | `/logout` | Cookie kapat |
| GET | `/catalog` | q,brand,model,year,series,color,type,rarity,owned=yes/no,wishlist=true,sort=name/year/brand,page,pageSize1–60 |
| GET | `/catalog/facets` | Kaynaktaki filtre etiketleri |
| GET | `/catalog/{variantId}` | JSONB görünümü+source/ownership/fotoğraf katkı durumu |

Katalog sonucu `{items,total,page,pageSize,source,imageRightsVerified}`. Item `{variant_id,catalog,owned,photo_id}`. JSONB `catalog` null/eksik/boş değer ayrımını taşır. `images` URL'leri kullanım hakkı olmadığı için DTO'dan çıkarılır. SKU tekil anahtar değildir. `type` kaynak `segment` alanıdır; doğrulanmış gövde sınıfı değildir.

## Koleksiyon ve listeler

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/collection?q=&packaging=&page=1` |24'lü sayfa; quantity fiziksel kopya sayısı |
| POST | `/collection` | `{variantId,instance,addCopy}`; duplicate409; addCopy=true açık yeni kopya |
| GET | `/collection/{itemId}/instances` | Sahip olunan kaydın fiziksel kopyaları |
| PUT | `/instances/{instanceId}` | InstanceInput; version gerekir |
| DELETE | `/instances/{instanceId}?version=1` | Kopyayı sil; son kopyaysa ana kayıt çıkar |
| GET/POST | `/lists` | Listeleri oku / `{name,description}` oluştur |
| PUT/DELETE | `/lists/{id}` | Sahiplik denetimli düzenle/sil |
| GET | `/lists/{id}/items?page=1` |24'lü varyant listesi |
| POST | `/lists/{id}/items` | `{variantId}`; idempotent üyelik |
| DELETE | `/lists/{id}/items/{variantId}` | Koleksiyon etkilenmez |
| POST | `/lists/{id}/purchase` | CollectionInput; wishlist→koleksiyon transaction |
| GET | `/statistics` | totals,spending,currency,charts,series,dateBasis |

InstanceInput: `{condition:'Unknown'|'Mint'|'Good'|'Worn',packaging:'Unknown'|'Carded'|'Loose',purchasePrice:null|number,currency:'TRY',purchaseDate:null|'YYYY-MM-DD',notes:'',version:1}`. Üç harf ISO biçimi, nonnegative fiyat,4000 karakter not sınırı. Liste açıklaması1000,adı80 karakter. Koleksiyon ana modüldür, liste endpoint'leri üzerinden silinip adlandırılamaz.

## AI / doğrulama

| Yöntem | Yol | Açıklama |
|---|---|---|
| POST | `/recognitions` | `{scanType:'Carded'|'Loose',images:[{mimeType,data(base64)}],aiConsent:true}`;1–4görsel,4MB/adet,14MB toplam JSON |
| POST | `/verifications` | `{analysisId,description}`; tamamlanmış sahibi olunan analiz gerekir |
| GET | `/recognitions/{id}` | Kendi analizi; admin yalnız talebe bağlı analizleri açabilir |
| POST | `/verifications/{id}/supplements` | `{analysisId,description,version}`; ek analiz/açıklama aynı talepte tutulur |
| GET | `/verifications?page=1` | Kendi talepleri,24'lü |
| GET | `/verifications/{id}` | Talep+görseller+AI/matcher+geçmiş |
| GET | `/notifications` | Son100 bildirim |
| PUT | `/notifications/{id}/read` | Sahiplik denetimli okundu |

Recognition cevabı `{id,result:{ai:{features,isMock,model,tokens},matches:[{variantId,catalog,score,reasons,photoId}],catalogVerified:false,requiresUserConfirmation:true},cached}`. Maksimum5 ilgili matcher adayı. Gemini'nin candidateSuggestions değerleri ayrı features içindedir. Kullanıcı/fotoğraf/type hash bazında dedup. Mock hiçbir aday uydurmaz. Match puanı olasılık değildir.

## Fotoğraflar

| Yöntem | Yol | Açıklama |
|---|---|---|
| POST | `/photos` | `{variantId,image,instanceId? ,listId?}`; kişisel kayıt hedefi zorunlu |
| POST | `/photo-contributions` | `{variantId,image,consent:true,aiConsent:true}`; reservation+moderasyon |
| GET | `/photos/{id}` | JPEG; yalnız sahibi/admin veya aktif onaylı katalog |
| DELETE | `/photos/{id}` | Sahibi siler / izni geri çeker; bytes silinir |
| POST | `/photos/{id}/reports` | `{reason,notes}`; reason: Inappropriate,PersonalData,WrongVehicle,LowQuality,Copyright,Other |
| GET | `/my-photos` | Son100 fotoğrafın durumu; bytes içermez |

MIME JPEG/PNG/WebP; imza+decode ve boyut kontrolleri vardır. Yeni fotoğraflar metadata'sız JPEG'e çevrilir. Mock/unknown/servis hatası yayımlama yapmaz. Varyant başına tek aktif veya processing katalog katkısı DB partial unique index ile korunur.

## Admin (backend Admin rolü zorunlu)

| Yöntem | Yol | Açıklama |
|---|---|---|
| GET | `/admin/verifications?page=1&status=Pending` | Tüm talepler; isteğe bağlı durum filtresi |
| GET | `/admin/verifications/options?q=` | İlişkili talep seçimi için25hafif sonuç; yalnız admin |
| GET | `/admin/verifications/{id}` | AI gözlemleri/suggestions ile matcher ayrı |
| PUT | `/admin/verifications/{id}` | `{status,notes,variantId?,version,relatedId?}`; eşleştirmede variantId zorunlu |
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
