# HotCollect

Hot Wheels koleksiyoncuları için **.NET 10 + React 19 + PostgreSQL** responsive web uygulaması. Yerel Docker kurulumu mevcut HotMigrator kataloğunu kullanır; scraper/worker geliştirilmez. Üretim hazırlığı tamamlanmış değildir; ayrıntılı durum ve doğrulama sınırları [MVP raporunda](docs/MVP_STATUS.md).

## Docker ile çalıştırma (Mac)

Docker Desktop çalışır, HotMigrator PostgreSQL konteyneri `localhost:54329` üzerinde erişilebilir olmalıdır. Bu Compose yeni PostgreSQL başlatmaz, mevcut veritabanını silmez veya yeniden içe aktarmaz.

```sh
# Repository kökünde; mevcut .env varsa üzerine yazmaz.
python3 scripts/configure-local.py
# Üç aşamalı frontend/backend/çalıştırma imajı:
docker compose up -d --build
docker compose ps
```

Uygulama: **http://localhost:3000** — sağlık: `http://localhost:3000/health`.

Giriş yapılmamış ana sayfa, HotCollect'in katalog, koleksiyon kopyaları, listeler ve istatistik özelliklerini tanıtan responsive landing page'dir. Google ve yerel giriş düğmeleri sağ üsttedir; giriş sonrası kişisel garaj açılır. Tanıtımdaki araç çizimi özgün SVG illüstrasyonudur; katalog kaydı veya üretici fotoğrafı değildir.

Ana ekrandan **Yerel garajı aç** ile geliştirme hesabı açılır. Profil'den ikinci kullanıcı ve yönetici profiline geçilebilir. Bu hesaplar yalnız `Development` + `Development__LoginEnabled=true` iken vardır; OAuth hesabı değildir. Port yalnız `127.0.0.1` adresine bağlıdır. Production için bu modu kapatın, gerçek Google OAuth ve HTTPS yapılandırın.

Betik `../hotmigrator/.env` içindeki `POSTGRES_PASSWORD` değerini okuyarak bu repo içinde izinleri0600 olan, Git'ten dışlanmış `.env` üretir; parolayı yazdırmaz. Alternatif kaynak: `python3 scripts/configure-local.py --source /yerel/yol/.env`. HotMigrator reposuna yazmaz. Secret değerlerini terminal çıktısına, kaynak koda veya frontend'e eklemeyin.

Docker bağlantısında **host.docker.internal:54329**, Mac üzerinde çalışan backend'de **localhost:54329** kullanılır. Linux'ta `host.docker.internal` için host-gateway veya PostgreSQL'in ortak Docker ağı ayrıca yapılandırılmalıdır.

```sh
# Başlatma / güncelleme
docker compose up -d --build
# Yalnız uygulamayı durdurma; PostgreSQL ve veriler korunur
docker compose stop
# Kısa günlük
docker compose logs --tail 100 app
```

Katalog `public.catalog_variants`, yeni veriler ayrı **hotcollect** şemasındadır. Uygulama anahtarları/eski SQLite için `hotcollect_app-data` named volume kullanılır; yeni koleksiyon ve fotoğraflar PostgreSQL'dedir. **`docker compose down -v` kullanmayın**; volume'u ve oturum anahtarlarını siler. Mevcut eski volume root sahipliyse yalnız bu uygulamanın verisi için `docker compose exec -u root app chown -R app:app /data` düzeltmesi uygulanabilir; yeni imaj doğru sahiplikle hazırlanır.

## Yapılandırma

Compose `.env` okur; doğrudan `dotnet run` kendiliğinden okumaz. `ConnectionStrings__Catalog` gerekli; diğerleri [.env.example](.env.example). Secret store/user-secrets veya environment kullanılmalıdır.

| Değişken | Kullanım |
|---|---|
| `ConnectionStrings__Catalog` | Npgsql bağlantısı; normal veritabanı `hotmigrator` |
| `HOTCOLLECT_PORT` | Docker host portu, varsayılan3000 |
| `ASPNETCORE_ENVIRONMENT` | Yerel Development; production Production |
| `Database__AutoMigrate` | Docker'da true; yalnız additive SQL uygulanır |
| `Development__LoginEnabled` | Yerel profiller; production'da false |
| `Gemini__ApiKey` | Yalnız sunucuda Gemini Developer API anahtarı |
| `Gemini__Model` | Varsayılan `gemini-2.5-flash`; kalibre edilmiş seçim değildir |
| `Gemini__MockEnabled` | Anahtar yoksa development/testing için etiketli mock; production'da çalışmaz |
| `Gemini__Tier` | Free / Paid; production Paid gerektirir |
| `Gemini__ProductionTermsReviewed` | Production canlı AI kapısı; gerçek inceleme sonrası true |
| `Gemini__DailyUserLimit` | Kullanıcı başına son24saat sınırı, varsayılan30 |
| `Gemini__MinuteUserLimit` | Süreç başına kullanıcı/dakika sınırı, varsayılan10 |
| `Matcher__MinimumScore` | Aday alt eşiği25; gerçek veriyle henüz kalibre edilmedi |
| `Matcher__Weights__sku` | Örnek alan ağırlığı override; varsayılan35 |
| `Authentication__Google__Enabled` | Gerçek Google OAuth'u açar |
| `Authentication__Google__ClientId` / `ClientSecret` | Sunucu OAuth secret'ları |
| `Authentication__AdminUserIds` | Virgülle ayrılmış Google subject kimlikleri; frontend rol atayamaz |
| `Authentication__AdminEmails` | Google tarafından doğrulanmış e-postalar için yönetici izin listesi; yalnız sunucuda |
| `DataDirectory` | Docker `/data`, direkt çalıştırmada proje `App_Data` |
| `TrustedProxies` | HTTPS reverse proxy için gerçek güvenilir IP'ler; virgülle |

Google authorized redirect URI `http://localhost:3000/signin-google` veya production HTTPS origin + `/signin-google` olmalıdır. Google OAuth istemcisi özel yapılandırmaya bağlandı; canlı Google yönlendirmesi HTTP302 ve callback adresi doğrulandı. Gerçek kullanıcıyla giriş henüz tamamlanmadı. Gemini anahtarı sağlanmadı; gerçek tanıma doğruluğu ve moderasyon başarımı test edilmedi. Mock; bilinmeyen özellikler, boş eşleşmeler ve belirsiz moderasyon döndürür. Gerçek Gemini sonucu gibi gösterilmez, katalog fotoğrafı onaylayamaz.

### Google girişini etkinleştirme

Google Cloud'da **Web application** türünde OAuth istemcisi oluşturun. Authorized redirect URI olarak tam `http://localhost:3000/signin-google` adresini kaydedin; test modundaki uygulamada giriş yapacak hesabı test kullanıcılarına ekleyin. İstemci JSON dosyasını yerel makinenize indirin. İstemci gizli anahtarını sohbete veya Git'e koymayın.

```sh
python3 scripts/configure-google.py --credentials "/yerel/yol/client_secret.json"
docker compose up -d
```

Betik yalnız `web` istemcisini kabul eder, callback kaydını kontrol eder, mevcut veritabanı/Gemini ayarlarını korur ve OAuth değerlerini özel0600 `.env` dosyasına yazar. Başka port/origin için `--callback "https://ornek.test/signin-google"` kullanın; aynı adres Google istemcisinde kayıtlı olmalıdır.

Alternatif olarak `.env` içinde `Authentication__Google__Enabled=true`, `Authentication__Google__ClientId` ve `Authentication__Google__ClientSecret` tanımlanabilir. Üçü hazır olduğunda giriş ekranında **Google ile giriş yap** görünür. Yalnız bayrağın açılması yeterli değildir; kimlik bilgileri eksikse arayüz yapılandırma gerektiğini belirtir. Gerçek kullanıcıyla uçtan uca giriş, geçerli istemci sağlandıktan sonra ayrıca doğrulanmalıdır. Yerel geliştirme profilleri bu işlemle silinmez.

OAuth yardımcı betik kontrolleri: `python3 scripts/test-configure-google.py`. Sunucudaki yönlendirme/callback kontrolleri: `dotnet test HotCollect.slnx --filter 'FullyQualifiedName~Google'`; bu testler Google hesabıyla gerçek oturum açıldığını kanıtlamaz.

Google hesabını yönetici yapmak için özel `.env` dosyasında `Authentication__AdminEmails` değerine yönetici e-postasını yazın. Backend, Google'ın backchannel user-info yanıtındaki e-posta doğrulamasını ve hesap kimliğinin eşleşmesini kontrol eder. Google ile başarılı girişte izin listesindeki hesap `Admin` rolü alır ve `/#admin` ekranına yönlendirilir. E-posta veya rol frontend formundan kabul edilmez. İzin listesi değişiklikleri sonraki Google girişinde uygulanır; mevcut cookie oturumunda rol yenilemek için çıkış/giriş gerekir. Yönetici e-postalarını kaynak koda veya `.env.example` dosyasına koymayın.

Her Google giriş isteği `prompt=select_account` ile gönderilir; daha önce kullanılan Google hesabı olsa da kullanıcıdan hesap seçmesi istenir. Mevcut HotCollect oturumuyla normal sayfa ziyaretleri yeni Google giriş isteği başlatmaz.

Basit adımlar ve sorun çözme: [Google giriş rehberi](docs/GOOGLE_AUTH.md).

Görsellerin Gemini'ye gönderilmesi açıkça onaylanır. Genel katalogda fotoğraf paylaşma izni ayrıdır ve işaretsiz başlar. Free Tier'da yalnız kişisel veri içermeyen test görselleri kullanın. Production öncesi [veri işleme şartlarını](https://ai.google.dev/gemini-api/terms) ve [gizlilik taslağını](docs/PRIVACY.md) değerlendirin.

## Migration

`migrations/001_hotcollect.sql` uygulamaya embedded resource olarak gömülür; `Database__AutoMigrate=true` başlangıçta advisory lock + transaction altında idempotent uygulanır. EF kullanılmadığı için `dotnet ef database update` komutu yoktur. SQL; `hotcollect` şemasını ve katalog sorgu indekslerini ekler, katalog satırlarını silmez/değiştirmez. Admin'in açık üretici doğrulamalı yeni kayıt işlemi ayrı bir endpoint'tir; başlangıçta katalog seed edilmez.

Manuel uygulama örneği, parola içermeyen **libpq** ortam değişkenleri/PGPASSFILE önceden güvenli yapılandırılmışken:

```sh
psql -v ON_ERROR_STOP=1 --single-transaction -h localhost -p 54329 -U hotmigrator -d hotmigrator -f migrations/001_hotcollect.sql
```

Production'da migration rolü ile normal API rolünü ayırın; uygulama rolüne yalnız gereken izinleri verin. `public.catalog_variants` FK'leri kullanılan varyantların silinmesini engeller. HotMigrator importer permanent variant_id sözleşmesini korumalıdır.

## Docker dışında geliştirme

.NET10 SDK ve Node24 (veya Vite'ın desteklediği22.12+) gereklidir.

```sh
npm ci --prefix client
npm --prefix client run build
# Bağlantıyı önce environment / secret manager ile tanımlayın; parolayı komut satırına yazmayın.
ASPNETCORE_ENVIRONMENT=Development Database__AutoMigrate=true Development__LoginEnabled=true Gemini__MockEnabled=true dotnet run --project src/HotCollect.Api --no-launch-profile --urls http://localhost:3000
```

Frontend hot reload: `npm --prefix client run dev` → `http://localhost:5173`, API3000'e proxy. API'nin Origin/CSRF koruması nedeniyle Vite proxy için browser Origin backend'e uygun yeniden yazılmalıdır; yapılandırmada dev proxy bunu yapar. API ve statik frontend aynı origin3000'de çalışırken bu ek proxy gerekli değildir.

## Testler

```sh
# Eski API + saf unit testler; PostgreSQL opt-in testleri env yoksa skipped
# .NET10 SDK PATH'te olmalı
dotnet test HotCollect.slnx
# Ayrı test veritabanına karşı entegrasyon (yalnız hotmigrator_test kabul edilir)
python3 scripts/test-postgres.py
# DOTNET_CMD ile özel SDK yolu seçilebilir.
# Docker çalışırken, sistem Chrome kurulu olmalı:
npm --prefix client run test:e2e
# Build kontrolleri:
npm --prefix client run build
dotnet build HotCollect.slnx -c Release
```

Test betiği normal bağlantıyı **yalnız test subprocess'inde** hotmigrator_test'e çevirir. Test DB'de gerçek katalog sözleşmesinin fixture kopyası bulunmalıdır; testler normal uygulama bağlantısını değiştirmez. Test kullanıcıları rastgele `test-*` kimlikleridir. Katalogdan veri silinmez. Browser testleri varsayılan yerel geliştirme hesabında geçici liste, fiziksel kopya ve mock doğrulama talebi oluşturur; kendi test instance'ınızda çalıştırın. `HOTCOLLECT_URL` ile URL seçilebilir. Sonuçlar Git'ten dışlanan `artifacts/` altındadır.

Tarayıcı testleri Chrome masaüstü ve mobil emülasyondur. Fiziksel iOS Safari/Android Chrome, gerçek kamera/torch ve gerçek Gemini test edilmiş sayılmaz. [Detaylı sonuç ve eksikler](docs/MVP_STATUS.md).

## Korunan özellikler ve sınırlar

Önceki tarayıcı kayıtları `http://localhost:3000/?legacy=1` ile açılır. localStorage demo verileri gerçek üretici kataloğu değildir. SQLite JSON garaj ve CSV/XLSX/JSON yedek özellikleri eski API'de korunur. Yeni PostgreSQL garajına otomatik aktarılmaz; yanlış varyant ilişkilendirmemek için onaylı eşleme gerektirir.

Katalog fotoğraf URL'lerinin kullanım hakkı doğrulanmamıştır; kaynak URL'leri sunulmaz. Kullanıcı katkısı fotoğrafları onay koşullarını sağlamadan yayımlanmaz. Serilerin eksiksizliği doğrulanmadığı için kesin tamamlanma yüzdesi gösterilmez. Piyasa değeri, alım satım, ödeme, scraper ve native mobil uygulama geliştirilmedi. Eski kodda bulunan kullanılmayan satış medyanı yardımcı sınıfı yeni ürün akışına bağlanmadı.

[Mimari ve veri kararları](docs/ARCHITECTURE.md) · [UI/UX](docs/UI_UX.md) · [API](docs/API.md) · [Proje durumu](docs/MVP_STATUS.md).
