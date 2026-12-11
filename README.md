# HotCollect

Hot Wheels için C# / ASP.NET Core 10 API, React 19 arayüzü ve SQLite veritabanı.

## Çalıştırma

.NET 10 SDK ve Node.js 22.12+ gerekir.

```sh
npm ci --prefix client
npm run build
ASPNETCORE_ENVIRONMENT=Development dotnet run --project src/HotCollect.Api --no-launch-profile --urls http://0.0.0.0:3000
```

.NET SDK bu Cloud bilgisayarında `/workspace/.dotnet` altına kuruludur. Gerekirse `export PATH="/workspace/.dotnet:$PATH"` kullanın. Diğer makinelerde standart SDK kurulumu yeterlidir.

## Deneme

Uygulama doğrudan **yerel modda** açılır; Google girişi şimdilik kapalıdır. Giriş veya demo başlatma düğmesi gerekmez. Mevcut tarayıcı kayıtları korunur. Demo yalnızca bu tarayıcının localStorage alanında saklanır; sunucuda oturum açmaz veya yetki denetimini atlamaz. Örnek araç/varyant kayıtları doğrulanmış katalog verisi değildir. Demoda kayıt/düzenleme/silme, adet, kondisyon, liste yönetimi, mükerrer birleştirme, istatistik, CSV/JSON dışa aktarma ve JSON geri yükleme denenebilir. XLSX dışa aktarma gerçek hesap modunda sunucudan üretilir. Fotoğraf tanıma, demo sonuç üretmez.

## Google OAuth ve Gemini

İleride Google girişini etkinleştirmek için `Authentication__Google__Enabled=true` tanımlayın (varsayılan kapalı).

Google Cloud Console'da OAuth onay ekranını ve **Web application** istemcisini oluşturun. Geliştirme modunda test kullanıcılarını ekleyin. Authorized redirect URI olarak `http://localhost:3000/signin-google` ve kullanacağınız HTTPS önizleme/üretim adresinin `/signin-google` yolunu tanımlayın. Port ve origin tam eşleşmelidir.

Sunucu ortamında aşağıdaki değişkenleri tanımlayın; gizli değerleri Git'e veya frontend'e koymayın:

| Değişken | İşlev |
| --- | --- |
| `Authentication__Google__Enabled` | Google girişini etkinleştirir; varsayılan `false` |
| `Authentication__Google__ClientId` | Google OAuth istemci kimliği |
| `Authentication__Google__ClientSecret` | Google OAuth gizli anahtarı |
| `Gemini__ApiKey` | Fotoğraf tanıma anahtarı |
| `Gemini__Model` | Varsayılan `gemini-2.5-flash` |
| `DataDirectory` | SQLite ve veri koruma anahtarları için kalıcı dizin |
| `TrustedProxies` | Güvenilen ters proxy IP'leri, virgülle ayrılır |

Yerel alternatif: `dotnet user-secrets --project src/HotCollect.Api set 'Authentication:Google:ClientId' '...'`; aynı şekilde ClientSecret ayarlanır. `.env` dosyası otomatik okunmaz. Üretimde HTTPS zorunludur; oturum çerezi güvenli modda gönderilir. HTTPS ters proxy kullanılırken yalnızca gerçek proxy adreslerini `TrustedProxies` ile güvenilir olarak tanımlayın.

## Özellikler ve sınırlar

- Google oturumu; her hesaba ayrı koleksiyon ve fotoğraflar. API oturumsuz erişime kapalıdır.
- Model/varyant/seri/yıl/renk/ürün kodu, adet, ambalaj, kondisyon, alış fiyatı, not ve fotoğraf.
- Koleksiyon, istek listesi, satılık/takas, ön sipariş ve özel listeler. Liste oluşturma/ad değiştirme/silme; çoklu liste üyeliği.
- Kişisel kayıt araması, filtreler, sıralama, mükerrer varyant birleştirme, istatistikler.
- CSV/XLSX dışa aktarma ve JSON yedekleme/geri yükleme; mevcut kimlikler üzerine yazılmaz.
- Gemini ile kart veya gövde + taban fotoğrafı; ambalaj yazısı/ürün kodu okuma, birden fazla aday ve kullanıcı onayı. Fotoğraflar ancak gönderim onayından sonra sağlayıcıya iletilir.

**Harici katalog ve gerçekleşmiş satış sağlayıcısı henüz bağlı değil.** Arama ekranı kişisel kayıtları arar. AI önerileri katalog eşleşmesi değildir. Fiyat veya değer geçmişi uydurulmaz. C# fiyatlama çekirdeği son 180 gündeki en az 5 doğrulanmış gerçekleşmiş satışta aynı varyant/kondisyon/ambalaj/para birimini karşılaştırıp medyan ve yüzde 25–75 aralığını hesaplar; sağlayıcı bağlanana kadar UI'a bağlı değildir. TRY/USD/EUR alış tutarları ayrı gösterilir; kur çevrimi yapılmaz.

Google/Gemini kimlik bilgileri bu ortamda yok; canlı hesap girişi ve tanıma doğruluğu test edilmiş değildir. Taban telif yılı çıkış yılı sayılmaz. [Carlect araştırması](docs/carlect-research.md).

Veriler `src/HotCollect.Api/App_Data` altında saklanır ve Git'e alınmaz. Bu dizin ile veri koruma anahtarları üretimde kalıcı diskte yedeklenmelidir. Kayıt fotoğrafı 1,5 MB, tarama fotoğrafı 4 MB/adet, toplam yazma isteği 14 MB ile sınırlıdır. Büyük koleksiyonlarda ayrı nesne depolama ve kayıt başına API gerekir.

## Test

```sh
dotnet test HotCollect.slnx
# Uygulama çalışırken, Python Playwright ve Chromium ile:
python scripts/browser_check.py
```

Tarayıcı testleri gerçek yerel demo akışını kullanır; Google ile giriş yaptığını iddia etmez. API test kimlik doğrulama yöntemi yalnızca test projesinde bulunur.

## Cloud ortamını yeniden açma

Kaynak kodu önce GitHub'a gönderin. Yeni makinede `bash scripts/setup-cloud.sh`, ardından `bash scripts/start-cloud.sh` çalıştırın. Başlangıç betiği dinleyici kontrolü yapar, çalışan servisi öldürmez. Port 3000 HTTP önizlemesi ortam ayarlarında etkin olmalıdır. Yayımlama veya bağlantı değişimi çalışan süreçlerin devam ettiğini garanti etmez.
