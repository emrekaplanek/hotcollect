# HotCollect • Yeni bilgisayara kurulum

Bu dosya Codex ve kullanıcı için tek kurulum rehberidir. Komutlar **PowerShell 7** ve **Docker Desktop, Linux containers** içindir. İki depoyu yan yana kurun. Her adımda hata varsa durun. Yeni bir terminal açınca çalışma dizinini ve aşağıdaki yol değişkenlerini yeniden ayarlayın.

> **Codex’e verilecek görev**
> HotCollect README.md dosyasını izle. Önce depoları, Docker’ı, mevcut volume’ları, portları ve yedekleri kontrol et. Var olan kayıtları koru. Yedek varsa boş hedefe geri yükle. Yedek yoksa ve yeni kimliklerle sıfırdan kurulum istiyorsam içe aktar. Özel dosyaları veya parolaları gösterme. Google girişini, uygulamayı ve varsa yerel görsel sunucularını ayrı ayrı doğrula. Eksik kaynakları ve doğrulayamadığın adımları bildir.

## 1. Önce neyi taşıyacağını seç

| Amaç | Gerekenler |
|---|---|
| Yeni katalog, boş koleksiyon | İki Git deposu, internet, Google OAuth web istemcisi. Bölüm 3A. |
| Mevcut koleksiyon ve fotoğraflar | Eski makineden **tam** PostgreSQL yedeği, aynı Google hesabı ve OAuth ayarları. Bölüm 3B. |
| Yalnız eski katalog kimlikleri | Katalog yedeği ve ona ait doğrulama bilgileri. Bölüm 3B. Bu yedek kullanıcı kayıtlarını kapsamayabilir. |
| Yerel katalog görselleri | Ayrıca `photos.sqlite` ve `public/` veya izinli yeniden indirme. Bölüm 5. |

Git klonu veritabanını, kişisel fotoğrafları, oturum anahtarlarını, OAuth sırlarını ve indirilen arşivi getirmez. PostgreSQL'de `public.catalog_variants` kataloğu, `hotcollect` şeması kullanıcıları, koleksiyonları, fiziksel kopyaları, listeleri ve yüklenen fotoğrafları tutar. Bağlantılar kalıcı `variant_id` üzerinden kurulur. **Eski kullanıcı verisini yeni oluşturulmuş katalogla birleştirmeyin.** SKU, model adı veya renk aynı kimliği garanti etmez.

### Taşımadan önce eski bilgisayarda

Tam yedeği **eski hotmigrator deposunun kökünden** alın. Bu işlem çalışan PostgreSQL’den tutarlı bir anlık görüntü okur. Yedek sonrasındaki değişiklikler bu kopyaya girmez. Yeterli disk alanını kontrol edin. Yedekleri erişimi sınırlı ve şifreli bir ortamda taşıyın.

```powershell
$stamp = Get-Date -Format yyyyMMdd-HHmmss
$dump = "hotcollect-$stamp.dump"
docker compose exec -T db pg_dump -U hotmigrator -d hotmigrator -Fc -f "/tmp/$dump"
if ($LASTEXITCODE) { throw "Yedek alınamadı" }
docker compose cp "db:/tmp/$dump" "../$dump"
if ($LASTEXITCODE) { throw "Yedek kopyalanamadı" }
Get-FileHash -Algorithm SHA256 "../$dump"
docker compose exec -T db psql -X -U hotmigrator -d hotmigrator -c "SELECT count(*), md5(string_agg(variant_id::text, ',' ORDER BY variant_id)) AS ids FROM public.catalog_variants; SELECT (SELECT count(*) FROM hotcollect.collection_items) AS items, (SELECT count(*) FROM hotcollect.instances) AS copies, (SELECT count(*) FROM hotcollect.photos) AS photos;"
```

SHA-256 değerini, kimlik özetini ve kayıt sayılarını ayrı saklayın. Kopyayı doğruladıktan sonra yalnız bu komutun oluşturduğu geçici dosyayı `docker compose exec -T db rm "/tmp/$dump"` ile kaldırabilirsiniz. PowerShell üzerinden ikili yedeği metin olarak yönlendirmeyin. Eski makinede kurulumun devamını çalıştırmayın.

## 2. Yeni bilgisayar ve temiz klon

Git, Docker Desktop ve Compose v2, Python 3.11+ ve görsel hizmetleri için Node.js 24 ile npm gerekir. Uygulamanın .NET 10 ve Vite derlemesi Docker içinde yapılır. Docker Desktop çalışıyor olmalı. Python komutu `py -3` ise aşağıdaki `python` çağrılarını o şekilde kullanın.

```powershell
git --version
docker version
docker compose version
python --version
node --version
npm --version
docker ps --format 'table {{.Names}}\t{{.Ports}}'
docker volume ls
```

Aşağıdaki komutları yazılabilir bir üst dizinde çalıştırın. Codex HotCollect’i zaten klonladıysa onun üst dizininden başlayın ve ilgili klon satırını atlayın. Mevcut dizinlerde önce `git status -sb` ve `git remote -v` ile hedefi kontrol edin. Değişiklik varsa üzerine yazmayın.

```powershell
$root = (Get-Location).Path
git clone --branch main https://github.com/emrekaplanek/hotmigrator.git hotmigrator
git clone --branch main https://github.com/emrekaplanek/hotcollect.git hotcollect
$hm = Join-Path $root hotmigrator
$hc = Join-Path $root hotcollect
$cdn = Join-Path $hm cdn
git -C $hm rev-parse HEAD
git -C $hc rev-parse HEAD
Test-Path (Join-Path $cdn compose.yaml)
```

GitHub erişimi gerekirse yetkili hesabı kullanın. `cdn/` bulunamazsa HotMigrator’ın güncel `main` dalını kontrol edin. Yalnız temiz çalışma ağacında `git -C $hm pull --ff-only origin main` çalıştırın. Dosyalar hâlâ yoksa CDN kurulumu bekler. Katalog ve HotCollect bağımsız çalışır.

| Bileşen | Yerel erişim | Görev |
|---|---|---|
| HotMigrator `db` | `127.0.0.1:54329 → 5432` | PostgreSQL 17, kalıcı `hotmigrator_catalog-data` |
| HotMigrator `cli` | Port yok | Tek seferlik katalog denetimi ve içe aktarma |
| HotCollect `app` | `localhost:3000 → 8080` | React arayüzü, API, `hotcollect_app-data` içinde anahtarlar |
| CDN `router` | `127.0.0.1:8097 → 80` | NGINX, görsel yoluna göre önbellek seçer |
| CDN `edge1` ve `edge2` | İç ağda 80 | İki Varnish önbelleği |
| CDN `origin` | İç ağda 80 | NGINX, yalnız `public/` dizinini salt okunur sunar |

## 3. PostgreSQL ve katalog

Klasör adını `hotmigrator` olarak bırakın. Varsayılan Compose proje adını değiştirmeyin. `COMPOSE_PROJECT_NAME` gibi eski ortam değişkenleri varsa önce hangi projeye bağlandığınızı kontrol edin. **Mevcut volume veya tablolar varsa yeni kurulum varsayımıyla devam etmeyin.** Geçerli veritabanı zaten kullanılıyorsa yalnız sağlığını ve kataloğu doğrulayıp bölüm 4'e geçin.

```powershell
Set-Location $hm
python scripts/init-local.py
docker compose config --quiet
docker compose up -d --wait db
docker compose exec -T db pg_isready -U hotmigrator -d hotmigrator
docker compose exec -T db psql -X -U hotmigrator -d hotmigrator -c "SELECT schemaname, tablename FROM pg_tables WHERE schemaname IN ('public','hotcollect');"
```

Betik yeni kurulumda `hotmigrator/.env` içine rastgele `POSTGRES_PASSWORD` üretir. Eski volume varsa özgün parolayı koruyun. Dosyayı değiştirmek mevcut PostgreSQL rolünün parolasını değiştirmez. Aşağıdaki seçeneklerden **yalnız birini** uygulayın.

### 3A. Yeni katalog

Boş veritabanında yeni kimlikler üretilir. `inspect` sabit kaynak dosyalarını ağdan okur. `import --yes` yerel `db` servisine yazar. Aynı anda ikinci bir içe aktarma başlatmayın.

```powershell
docker compose build cli
python scripts/run-cli.py --docker inspect
if ($LASTEXITCODE) { throw "Katalog denetimi başarısız" }
python scripts/run-cli.py --docker import --yes
if ($LASTEXITCODE) { throw "İçe aktarma başarısız" }
```

### 3B. Mevcut kimlikleri veya tam veriyi geri yükleme

Önce yedeği güvenli biçimde yeni makineye getirin. Tam yedekte hem `public` hem `hotcollect` bulunmalıdır. Arşiv türü PostgreSQL custom dump olmalı. Aşağıdaki komutlar **yalnız boş hedef** içindir. Doğrulama özeti yoksa önce eski bilgisayardan alın.

```powershell
Set-Location $hm
$backup = (Resolve-Path (Read-Host 'Yedek dosyasının yolu')).Path
$expected = (Read-Host 'Kaynakta kaydedilen SHA-256').Trim()
if ((Get-FileHash -Algorithm SHA256 $backup).Hash -ne $expected) { throw "Yedek özeti farklı" }
$tables = docker compose exec -T db psql -XAt -U hotmigrator -d hotmigrator -c "SELECT count(*) FROM pg_tables WHERE schemaname IN ('public','hotcollect');"
if ($LASTEXITCODE -or $tables -ne '0') { throw "Hedef boş değil veya doğrulanamadı" }
$archive = '/tmp/' + [guid]::NewGuid().ToString() + '.dump'
docker compose cp $backup "db:$archive"
if ($LASTEXITCODE) { throw "Arşiv aktarılamadı" }
docker compose exec -T db pg_restore -l $archive | Select-String 'TABLE (public catalog_variants|hotcollect (collection_items|photos|instances)) '
if ($LASTEXITCODE) { throw "Arşiv okunamadı" }
```

Beklenen tablolar listelenmiyorsa devam etmeyin. Kaynak farklı bir paketle geldiyse HotMigrator’daki `docs/RESTORE-BACKUP.md` belgesindeki o pakete özel manifest ve parmak izi kurallarını da uygulayın.

```powershell
docker compose exec -T db pg_restore -U hotmigrator -d hotmigrator --single-transaction --exit-on-error --no-owner --no-privileges $archive
if ($LASTEXITCODE) { throw "Geri yükleme tamamlanamadı" }
docker compose exec -T db rm $archive
```

### Her iki yolun sonunda

```powershell
docker compose exec -T db psql -X -U hotmigrator -d hotmigrator -c "SELECT count(*) AS rows, count(DISTINCT variant_id) AS ids, count(DISTINCT source_path) AS sources, md5(string_agg(variant_id::text, ',' ORDER BY variant_id)) AS fingerprint FROM public.catalog_variants;"
```

Sabit kaynak sürümünün başlangıç değerleri 8.587 satır, 8.587 farklı kimlik ve 39 dosyadır. Sonradan kayıt eklenmiş yedeklerde kaynak makinenin sayıları ve aynı SQL ile üretilen özet esas alınır. Tam geri yüklemede eski bilgisayardaki kopya ve fotoğraf sayılarını da karşılaştırın. Yedeğin üzerine tekrar import gerekmez.

## 4. HotCollect ve Google girişi

```powershell
Set-Location $hc
python scripts/configure-local.py --source ../hotmigrator/.env
```

Betik `hotcollect/.env` dosyasını oluşturur. Mevcutsa üzerine yazmaz. Otomatik oluşturulan `ConnectionStrings__Catalog` değeri Docker Desktop üzerinden `host.docker.internal:54329` adresine, sınırlı yetkili `hotcollect_app` kullanıcısıyla `hotmigrator` veritabanına bağlanır. Sahip bağlantısı ayrı `ConnectionStrings__Migrations` alanındadır ve yalnız kısa süreli `migrate` adımına verilir; bu adım rolü oluşturur, eksik migration'ları uygular. `DataProtection__KeySecret` oturum anahtarlarını diskte şifreler. Eski bir `.env` dosyasını bu düzene geçirmek için `python scripts/configure-local.py --harden` çalıştırın. Parolayı komut satırına yazmayın. `.env.example` alan listesidir. Özel dosyanın üzerine kopyalamayın.

**Oturum için Google gerekir.** Girişsiz açılış sayfası ve sağlık denetimi OAuth olmadan çalışır. Gerçek koleksiyona erişmek için mevcut [Google Cloud](https://console.cloud.google.com/) projesindeki **Web application** istemcisini kullanın veya yeni bir web istemcisi oluşturun. Test durumunda ilgili hesabı test kullanıcılarına ekleyin. Yerel kaynak `http://localhost:3000`, dönüş adresi tam olarak `http://localhost:3000/signin-google` olmalıdır. [Google web akışı](https://developers.google.com/identity/protocols/oauth2/web-server) ve [izin ekranı](https://developers.google.com/workspace/guides/configure-oauth-consent) ayrıntılarına bakabilirsiniz.

İstemci JSON dosyasını depo dışında saklayın. Betik dönüş adresini doğrular ve `Authentication__Google__Enabled`, `Authentication__Google__ClientId` ve `Authentication__Google__ClientSecret` alanlarını özel dosyaya işler.

```powershell
$oauth = (Resolve-Path (Read-Host 'OAuth web istemcisinin JSON yolu')).Path
python scripts/configure-google.py --credentials $oauth
```

Gerekirse `hotcollect/.env` içine aşağıdaki alanları **birer kez** yazın. Örnek adresi gerçek yönetici ile değiştirin. Yetki verilmeyecekse adresleri boş bırakın.

```dotenv
HOTCOLLECT_PORT=3000
ASPNETCORE_ENVIRONMENT=Development
Authentication__AdminEmails=admin@example.test
Development__LoginEnabled=true
Development__ProfileOwnerEmail=admin@example.test
Gemini__MockEnabled=true
Gemini__ApiKey=
```

- Yönetici listesi virgülle ayrılır. Sabit Google subject listesi `Authentication__AdminUserIds` ile tanımlanabilir. Yerel profil seçimi için tek sahip adresi ayrıca `Authentication__AdminEmails` içinde bulunmalı ve Google tarafından doğrulanmalıdır. Görünen ad yeterli değildir.
- Yerel profilleri kullanmayacaksanız `Development__LoginEnabled=false` yapın. Yetkiler Google girişinde işlenir. Profil ve Ayarlar içinden yerel moda geçilir ve **Asıl hesabıma dön** ile geri dönülür. Yeni bilgisayarda oturum yeniden açılır. Tarayıcı çerezlerini ve eski oturum anahtarlarını taşımayın.
- Gemini anahtarı boşken örnek analiz kullanılır. Canlı analiz isteğe bağlıdır. Anahtar yalnız sunucuda tutulur. Model ve kota alanları `.env.example` içindedir. Örnek sonuçla katalog fotoğrafı yayımlanamaz.
- `.env`, OAuth JSON, yedek, kullanıcı fotoğrafı, tarayıcı oturumu ve özel bağlantı bilgilerini Git’e, sohbete veya günlüklere koymayın. Ayar kontrolü için değerleri yazdırmayan `config --quiet` kullanın.

```powershell
Set-Location $hc
docker compose config --quiet
docker compose up -d --build --wait app
docker compose ps
Invoke-RestMethod http://localhost:3000/health
Invoke-RestMethod http://localhost:3000/api/v1/session | Select-Object authenticated,google,developmentLogin
```

İlk açılışta gömülü SQL geçişleri kilit ve işlem altında `hotcollect` şemasını ve indeksleri ekler. Uygulama katalog içe aktarmaz. EF komutu gerekmez. `/health` sonucu `healthy` olmalı. Oturumsuz istekte `authenticated` ve `developmentLogin` kapalı, OAuth yapılandırıldıysa `google` açık olmalıdır. [HotCollect’i açın](http://localhost:3000), giriş yapın ve Katalog, Koleksiyonum, Listelerim ile Profil ekranlarını kontrol edin. Geri yükleme yaptıysanız aynı Google hesabındaki sayıları eski makineyle karşılaştırın.

## 5. Yerel görsel arşivi ve CDN

HotCollect yerel arşive isteğe bağlı bağlanır. Yalnızca kullanım izniniz olan görsellerle etkinleştirin. Bu bağlantı indirme başlatmaz ve PostgreSQL’e yazmaz. Arşiv kurulmadan da uygulama ortak temsili görselle çalışır.

```powershell
Set-Location $cdn
foreach ($file in 'compose.yaml','storage.mjs','sync.mjs','verify.mjs','package-lock.json','router.conf','default.vcl') {
  if (!(Test-Path $file)) { throw "Eksik CDN dosyası $file" }
}
npm ci
docker compose config --quiet
```

Varsayılan kök `hotmigrator/cdn/data` dizinidir. Başka bir dizin isterseniz yalnız `cdn/.env` dosyasına örneğin `IMAGE_ROOT=./arsiv` yazın. Docker ve Node aynı değeri kullanmalı. Kabukta önceden tanımlı `IMAGE_ROOT` dosyadaki değeri geçersiz kılabilir. Aşağıdaki komut etkin yolu betiğin kendisinden alır.

```powershell
$images = node --input-type=module -e "import {root} from './storage.mjs'; console.log(root)"
if ($LASTEXITCODE -or !$images) { throw "Görsel dizini çözülemedi" }
New-Item -ItemType Directory -Force -Path (Join-Path $images public) | Out-Null
```

**Arşiv taşıma.** Kaynakta senkronizasyon tamamlanana veya durana kadar bekleyin. Çalışan indiricinin SQLite dosyasını tek başına kopyalamayın. Eski kökten `public/`, `photos.sqlite` ve varsa `photos.sqlite-wal` ile `photos.sqlite-shm` dosyalarını birlikte, aynı dizin yapısıyla yeni boş köke taşıyın. `public/public` dizini oluşturmayın. Özel SQLite veritabanını `public/` içine koymayın. Eski eşlemelerin geçerli kalması için aynı PostgreSQL kimliklerini geri yükleyin. Yeni katalog kimlikleri oluşturduysanız izinli senkronizasyonla ilişkileri yeniden kurun.

**Yeni arşiv veya kaldığı yerden devam.** Önce sunucuları başlatın. Arşiv eksiksiz taşındıysa doğrudan doğrulamaya geçin.

```powershell
Set-Location $cdn
docker compose up -d origin edge1 edge2 router
docker compose ps
docker compose exec -T origin nginx -t
docker compose exec -T router nginx -t
```

Yalnız indirme izniniz varsa ve çalışan başka bir senkronizasyon yoksa `node sync.mjs` çalıştırın. İşlem ön planda kalır. `hotmigrator-db-1` içindeki katalogdan yolları okur, özeti doğru dosyaları atlar ve eksikleri yeniden dener. Erişim reddi, yönlendirme veya hız sınırında durursa sağlayıcı koşullarını ve bekleme süresini kontrol edin. Docker yeniden başlayınca bu Node işlemi kendiliğinden başlamaz. Görsel kullanım haklarını varsaymayın. Sunucuları internete açmayın.

### Doğrulama

İkinci terminalde `hotmigrator/cdn` dizinine geçin. İlk durum dosyası oluşana kadar `status.json` 404 dönebilir. Tam doğrulama bütün hazır görselleri okur. Büyük arşivde indirme bittikten sonra çalıştırın.

```powershell
Invoke-RestMethod http://127.0.0.1:8097/status.json
node verify.mjs
```

- `ready` doğrulanmış URL sayısı, `files` benzersiz dosya sayısı, `failed` hata sayısıdır. Tamlık için `ready = total` ve `failed = 0` beklenir. Tek dosyaya birden fazla URL işaret edebilir.
- `verify.mjs` hazır dosyaları HTTP üzerinden SHA-256 ile sınar ve önbellek dağılımını raporlar. `/status.json` doğrudan kaynağa gider. `/<64 haneli özet>.webp` isteklerinde router aynı yolu aynı Varnish düğümüne yönlendirir. `X-Edge` ve `X-Cache` başlıkları düğümü ve HIT/MISS durumunu gösterir.
- İsteğe bağlı `node verify.mjs --export > mapping.jsonl` ile kimlik, sıra, kaynak ve yerel adres eşlemesini dışa aktarabilirsiniz. Dosyayı özel tutun. Eşleme tek başına görsel yedeği değildir.

### HotCollect’i arşive bağlama

Önce CDN’i ve görsel dizinini hazırlayın. HotCollect’in özel `.env` dosyasına Windows için aşağıdaki iki satırı ekleyin. macOS ve Linux üzerinde `COMPOSE_FILE` ayırıcısı olarak noktalı virgül yerine `:` kullanın. Özel veri kökü kullanıyorsanız `HOTMIGRATOR_IMAGES` değerini `photos.sqlite` dosyasını ve `public` klasörünü içeren dizine ayarlayın. Göreli yol HotCollect deposundan başlar.

```dotenv
COMPOSE_FILE=compose.yaml;compose.images.yaml
HOTMIGRATOR_IMAGES=../hotmigrator/cdn/data
```

```powershell
Set-Location $hc
docker compose config --quiet
docker compose up -d --build --wait app
docker compose logs --tail 200 app | Select-String 'Local image index'
```

`Local image index ready` satırındaki sayı en az bir hazır görseli olan farklı katalog kimlikleridir. Bu sayı toplam dosya sayısından küçük olabilir. Dosyalar salt okunur bağlanır. Uygulama Docker Desktop üzerinden `host.docker.internal:8097` adresindeki NGINX’e erişir. Tarayıcı sadece HotCollect API’sine istek yapar. Başka bir Docker ağında uygulamanın erişebildiği güvenilir router adresini `LocalImages__Router` ortam ayarıyla verin. Adres `/` ile bitmelidir.

Onaylı fotoğraf varsa katalogda, araç detayında ve koleksiyon kartında önceliklidir. Kişisel fotoğraflar ilgili kullanıcıya özel kalır. Kayıtlı fotoğraf yoksa veya yüklenemezse `variant_id` ile eşleşen ilk hazır görsel kullanılır. Geçerli görsel bulunamazsa temsili araç gösterilir. Yeni dosyalar için tekrar derleme gerekmez. Sunucu arşivdeki değişikliği, açık sekme ise bekleyen kartları 30 saniye aralıklarla kontrol eder. Hazır görüntünün görünmesi yaklaşık bir dakika sürebilir.

Sorun olduğunda hem `photos.sqlite` hem `public` dizininin aynı arşivden geldiğini ve kimliklerin korunduğunu kontrol edin. Arşivi devreden çıkarmak için HotCollect’in özel dosyasından bu iki ayarı kaldırıp yalnız `app` servisini yeniden oluşturun. CDN ve arşiv yerinde kalır.

## 6. Sonraki açılışlar, güncelleme ve sorun giderme

Her terminalde bölüm 2'deki yol değişkenlerini yeniden oluşturun. Normal açılışta import ve restore tekrarlanmaz.

```powershell
Set-Location $hm
docker compose up -d --wait db
Set-Location $hc
docker compose up -d --wait app
# Görsel servisini kurduysanız
Set-Location $cdn
docker compose up -d
```

Güncellemeden önce durumu ve yedeği kontrol edin. Her depoda ayrı `git status -sb` ve temizse `git pull --ff-only origin main` kullanın. HotCollect değiştiğinde kendi klasöründe `docker compose up -d --build --wait app` çalıştırın. CLI değiştiğinde `docker compose build cli`, CDN kilit dosyası değiştiğinde `npm ci` uygulayın. Durdurmak için ilgili dizinde `docker compose stop` kullanın. **`down -v`, volume temizliği, `DROP`, `TRUNCATE` ve `pg_restore --clean` kullanmayın.**

| Belirti | Yapılacak kontrol |
|---|---|
| Docker veya kimlik bilgisi yardımcısı bulunamıyor | Docker Desktop’ı açın. Docker CLI ve yardımcı programların kurulu olduğu dizini PATH’e ekleyip terminali yeniden açın. |
| Port kullanımda | `docker ps` ile sahibini belirleyin. Başka servisi durdurmayın. Uygulama portu değişirse OAuth kaynak ve dönüş adresiyle `configure-google.py --callback` değerini de güncelleyin. |
| DB bağlantısı veya yetki hatası | `db` sağlığını, özgün parolayı ve iki özel dosyanın uyumunu kontrol edin. Docker Desktop içinde `localhost` uygulama konteynerinin kendisidir. Bu tarif `host.docker.internal` kullanır. Saf Linux Engine üzerinde ortak özel Docker ağı ve `db:5432` bağlantısı gerekebilir. |
| `catalog_variants` bulunamadı | Bölüm 3’teki katalog sorgusunu çalıştırın. Yanlış hedefe veya boş veritabanına bağlanmadığınızı doğrulayın. |
| Google düğmesi yok veya `redirect_uri_mismatch` | İstemcinin web türünü, üç Google ayarını, `localhost` yazımını, protokolü, portu, son eğik çizgiyi ve test kullanıcılarını kontrol edin. Ayar değişince app’i yeniden oluşturun. |
| CDN 404 veya 502 | `docker compose ps` ile dört servisi, etkin veri kökünü ve `public` bağını kontrol edin. `nginx -t` ve gerekirse `docker compose logs --tail 30 router edge1 edge2 origin` kullanın. |
| Uygulama açılmıyor | HotCollect kökünde `docker compose logs --tail 50 app` ve `/health` sonucunu inceleyin. Kişisel bilgi içerebilecek ham günlükleri paylaşmayın. |

## Web, backend ve mobili ayrı çalıştırma

Üç bölüm bağımsız derlenir, denetlenir ve sürümlenir: [depo yapısı](docs/REPOSITORY_STRUCTURE.md), [CI](docs/CI_CD.md), [sürümler](docs/RELEASES.md).

| Bölüm | Çalıştır | Derle | Test |
|---|---|---|---|
| Web ve backend (Docker) | `docker compose up -d --build --wait app` | `docker compose build app` | `scripts/check-image.sh hotcollect-app` |
| Backend (.NET 10 SDK) | `dotnet run --project src/HotCollect.Api` ve `ConnectionStrings__Catalog` | `dotnet build HotCollect.slnx` | `dotnet test HotCollect.slnx`, veritabanıyla `python3 scripts/test-postgres.py` |
| Web (Node 24) | `npm --prefix client run dev`, backend 3000'de açıkken | `npm --prefix client run build` | `npm --prefix client test` ve `npm --prefix client run test:e2e` |
| Mobil (Node 24) | [mobile/README](mobile/README.md) | [mobile/README](mobile/README.md) | `npm --prefix mobile run typecheck` ve `npm --prefix mobile test` |

İlk kullanımda `npm --prefix client ci` veya `npm --prefix mobile ci` gerekir. Biri diğerinin paketlerini istemez.

## Geliştirici kontrolleri

İsteğe bağlı .NET 10 SDK ile `dotnet test HotCollect.slnx` çalışır. PostgreSQL testleri yalnız ayrı `hotmigrator_test` veritabanında `python scripts/test-postgres.py` ile çalıştırılır. Normal uygulamanın bağlantısını test veritabanına yönlendirmeyin.

```powershell
Set-Location $hc
npm --prefix client ci
npm --prefix client run build
npm --prefix client run test:e2e -- landing.spec.js profile-access.spec.js images.spec.js
```

Tarayıcı testleri kurulu Chrome ve çalışan yerel uygulama ister. Profil ve detay testlerinde sentetik yanıtlar kullanılır. Kayıt ekleyip silebilen `garage.spec.js` testleri (admin kuyruğu dahil) gerçek veritabanına kayıt yazar. Bu yüzden yalnız `hotmigrator_test` veritabanına bağlı ayrı bir uygulama örneğinde çalışır: `HOTCOLLECT_E2E_ISOLATED=1`, `HOTCOLLECT_TEST_STORAGE` (depo dışındaki yetkili test oturumu) ve 3000 dışındaki bir `HOTCOLLECT_URL` verilmezse atlanır. Günlük kullanılan 3000 portundaki uygulamaya karşı asla çalıştırmayın; bu testlerin eski çalıştırmaları admin kuyruğunda "Admin tarayıcı testi" kayıtları bırakmıştı.

Teknik başvuru belgeleri [mimari ve veri](docs/ARCHITECTURE.md), [API](docs/API.md), [gizlilik](docs/PRIVACY.md) ve [arayüz](docs/UI_UX.md) konularını kapsar. Bu yerel kurulum canlı yayın için hazırlanmadı.

### Kartonet OCR geliştirme kontrolü

Kartonetli tarama Tesseract.js ile önce tarayıcıda çalışır. `npm ci` İngilizce model paketini de kurar; Vite build worker/model/WASM dosyalarını uygulamanın `/ocr/` yoluna ekler. Ayrı model indirme betiği veya dış CDN ayarı gerekmez. Yeni bağımlılıklardan sonra Docker imajını yeniden build edin. Fotoğraf OCR için yüklenmez; Google izni verilmişse ve yerel katalog adayı bulunamamışsa aynı fotoğraf Gemini'ye bir kez gönderilir. Kartonetsiz akış aynı kalır.

```powershell
node --test client/tests/card-text.test.mjs
npm --prefix client run test:e2e -- carded-ocr.spec.js
```

Bu ekran testleri API yanıtlarını taklit eder; gerçek Gemini kotası tüketmez ve gerçek koleksiyona yazmaz. Gerçek OCR testi sentetik kartonet yazısını cihazın tarayıcısında okur. iPhone Safari gerçek cihaz testi henüz yapılmamıştır.

### iOS ve Android uygulaması

Mobil uygulama `mobile/` altındadır, web bağımlılıklarını ve derlemesini etkilemez. Kurulum, adresler ve derleme: [mobile/README.md](mobile/README.md). Giriş uçları migration 017'yi gerektirir; `docker compose up -d --build --wait app` eksik geçişi uygular, mevcut kayıtları değiştirmez.

### Admin onaylı fotoğraf katkısı ve Hot Point

Kullanıcı araç eşleşmesini ve fotoğrafının ekosistemde kullanımını onaylar. Fotoğraf admin kuyruğuna gider; bu işlem Gemini kullanmaz. Admin paneli > Fotoğraf Katkıları üzerinden görseli ve varyantı inceleyip gerekçeyle onaylayın/reddedin. İlk uygun onay 1 Hot Point kazandırır; toplam Profil’de görünür. Aynı kullanıcı/varyant veya aynı görsel yeniden puan kazandırmaz. İzin geri çekilmesi fotoğrafı siler, kazanılmış puanı korur. Eski onaylara otomatik puan verilmez.

`migrations/002_photo_rewards.sql` yalnız HotCollect ödül tablosu ve kuyruk indeksini ekler. Katalog kimliklerini/verileri değiştirmez. Mevcut `Database__AutoMigrate=true` ile `docker compose up -d --build --wait app` başlangıcında001ve002 sıralı/idempotent uygulanır. Yeni ortam değişkeni gerekmez. Test: `python scripts/test-postgres.py`; arayüz: `npm --prefix client run test:e2e -- photo-contributions.spec.js`. Ekran testleri sentetik fotoğraf ve API yanıtları kullanır; gerçek Gemini veya üretim koleksiyonuna yazmaz. iPhone Safari gerçek cihaz doğrulaması yapılmamıştır.

### İstatistik filtrelerini doğrulama
İstatistik kartları/grafik çubukları/harcama ve seri ilerlemesi ilgili araçları Koleksiyonum’da açar. Aktif filtreyi × ile veya tümünü “Tüm filtreleri temizle” ile kaldırabilirsiniz. Bu geliştirme yeni migration veya ortam değişkeni gerektirmez. `python scripts/test-postgres.py` içindeki `StatisticsFilterTests` yalnız ayrı test veritabanında sentetik kayıtlarla kapsam/kopya/ownership kontrollerini yapar. Ekran kontrolleri: `npm --prefix client run test:e2e -- statistics-filters.spec.js --reporter=list --output=../artifacts/statistics-frontend`. Paralel geliştirmelerde farklı çıktı klasörleri kullanın.

### Karşılaştırma, başlangıç rehberi ve toplu işlemler

Katalog kartından veya araç detayından 2–4 çeşidi karşılaştırmaya seçin; alt çubuktaki **Karşılaştır** ile fotoğraf ve alanları yan yana açın. Koleksiyonum’da görünen sayfadan seçilen araçlar bir listeye birlikte eklenebilir. **Kopyaları düzenle** seçilen çeşitlerin tüm fiziksel kopyalarını gösterir; yalnız ambalaj ve kondisyonu değiştirir. Sürüm çakışmasında hiçbir kopya kaydedilmez; kapatıp yeniden seçin.

Kayıtlı filtreler ve ilk kullanım rehberinin kapatılması hesap başına bu tarayıcıya özeldir. Diğer → Yardım ve Gizlilik rehberi tekrar açar. Profil → Puan geçmişi yalnız kendi katkı puanlarınızı gösterir. Yardım sayfası giriş öncesi alt bilgiden de açılır. Hesap silme Ayarlarım → **Hesabımı Sil** ile yapılır. Veri aktarımı eklenmemiştir.

Bu geliştirme mevcut katalog/şemayı değiştirmez ve migration eklemez. Testler: `node --test client/tests/*.test.mjs`, `dotnet test HotCollect.slnx`, PostgreSQL için yalnız ayrı `hotmigrator_test` ile `python3 scripts/test-postgres.py`. Toplu işlemleri denemek için gerçek koleksiyonda sentetik kayıt oluşturmayın.

### Garaj paylaşımı, topluluk ve yönetim

Koleksiyonum → **Garaj paylaşım ayarları** (Araç Ekle yanında) ile görünürlük ve bildirim tercihleri ayarlanır. Adres otomatik oluşturulur. Yeni/ayarlanmamış garajlar görünür başlar; önceden seçilmiş özel ayarlar korunur. Takma ad otomatik olarak Google adından alınmaz. Topluluk ekranında keşfet, takip akışı ve konular bulunur. Liste detayındaki **Koleksiyonumdan Ekle** arama ve çoklu seçimle mevcut araçları listeye ekler; koleksiyon kayıtları korunur.

Admin Paneli → **Kullanıcılar**, **Adminler**, **Topluluk moderasyonu** ayrı alanlardır. Private `.env` içinde `Authentication__OwnerAdminEmail` kurucunun doğrulanmış Google e-postası olmalı. Değişken frontend'e gönderilmez. İlk kullanımda Google ile yeniden giriş yapın; kurucu kimliği pinlendikten sonra başka admin bunu yönetemez. Yeni admini mevcut doğrulanmış kullanıcıdan seçin. İzin durdurma her API isteğinde DB üzerinden uygulanır.

Docker'da `docker compose up -d --build --wait app`; normal uygulama portu ve veritabanı bağlantısı değişmez. Migration 006–013 `Database__AutoMigrate=true` ile yalnız eksik sürümler için uygulanır. Public adresler `/garaj/{slug}` ve `/u/{username}`; uygulama ters proxy arkasındaysa mevcut HTTPS/TrustedProxies ayarlarını koruyun.

Teknik davranışlar, izin matrisi, saklama/silme sınırları ve test kapsamı: [Topluluk implementasyonu](docs/COMMUNITY_IMPLEMENTATION.md). Ürün referansı: [Birleşik Faz 1+2](docs/COMMUNITY_PROMPT.md). [Faz 3](docs/COMMUNITY_TODO.md) yapılacaklar olarak kalır. İnceleme sırasında canlı Gemini kullanılmaz.

Koleksiyonum'da Kart / Tablo / Serilerim görünümü seçilir. Seri kartı tüm seri varyantlarını açar; sahip olunanlar ilk sırada ve tiklidir. Ana sayfa slider'ı 5 saniyede ilerler; odak/hover, duraklatma, sekmenin gizlenmesi ve reduced-motion tercihini dikkate alır. Beyaz ve koyu tema aynı token sistemini kullanır. Katalog ilk girişte indirilen veya onaylı görseli olan kayıtları gösterir; aramada görselsiz kayıtlar da gelir.

Topluluk doğrudan ana menüde (mobilde alt menüde) bulunur. Akış, Takip Ettiklerin, Keşfet ve Konular bölümleri vardır; paylaşım oluşturma alanı Akış ve Konular sekmelerindedir. Arama @kullanıcı adı, görünen ad ve garaj adıyla çalışır. Kullanıcı adı `/u/{username}` sosyal profili açar. Profilde paylaşımlar, garajlar, listeler, konular ve takip listeleri vardır. Koleksiyon özel envanterdir; garajlara araçlar açıkça seçilerek eklenir.


### Sosyal profil, garajlar ve paylaşımlar

Koleksiyonum → Garaj paylaşım ayarları → **Garajlarım** bölümünde yeni garaj oluşturun. Garaj kartını açıp **Koleksiyonumdan seç** ile araç ekleyin. Aynı araç birkaç garajda sergilenebilir; koleksiyonda tek ana kayıt kalır. İlk garaj boş oluşturulur; migration mevcut envanteri otomatik paylaşmaz. Garajı özel yapmak veya aracı garajdan çıkarmak koleksiyonunuzu etkilemez. Listeyi bir garaja bağlamak ile herkese açmak ayrı işlemlerdir.

Topluluk akışındaki paylaşım düğmesi veya koleksiyon/liste/garaj ekranındaki **Toplulukta paylaş** kısa metin, isteğe bağlı fotoğraf ve ilgili kayıt bağlantısıyla paylaşım oluşturur. Metin hemen yayımlanır (bağlantı, iletişim bilgisi ve küfür otomatik engellenir). Fotoğraf izni başlangıçta boş; fotoğraflı paylaşım admin fotoğrafı incelemeden yayımlanmaz. Gemini kullanmaz, Hot Point kazandırmaz. Paylaşımlarını Topluluk → Paylaşımlarım üzerinden düzenle/sil; fotoğraf iznini düzenleme formundan geri çek. Düzenleme hemen yayımlanır; yalnız moderatörün kaldırdığı içerik düzenlenince yeniden incelemeye girer.

Migration 012 additive'dir; yeni uygulama tabloları ve public araç görünümü ekler. Kaynak katalog ve kullanıcı envanteri korunur. Başlangıçta `Database__AutoMigrate=true` ile uygulanır: `docker compose up -d --build --wait app`. Port, secret veya yeni ortam değişkeni yoktur. Yerel frontend geliştirmede `npm --prefix client run dev -- --port 5190`, backend `dotnet run --project src/HotCollect.Api` (bağlantıyı gizli ortamdan verin); Vite API proxy'si Docker 3000'i kullanır.

Doğrulama: `python scripts/test-postgres.py` yalnız test DB; `npm --prefix client run test:e2e -- social-profile.spec.js social-community.spec.js community.spec.js`. Ekran testleri sentetik API yanıtlarıyla çalışır; gerçek cihaz/Safari veya canlı AI testi sayılmaz.


Ana sayfanın altındaki **Topluluktan** alanı en yeni üç onaylı paylaşımı gösterir; **Tümünü gör** sosyal akışı açar. **Akış** başlangıçta kronolojik onaylı içeriktir, kişiselleştirme algoritması değildir. **Takip Ettiklerin** sadece takip edilenlerin onaylı paylaşımlarını gösterir. **Keşfet** içinde Koleksiyoncular / Garajlar / Listeler ayrı gezilir; özel profil/garaj/liste yayımlanmaz. Bu ekleme migration veya yeni ortam değişkeni gerektirmez. Test: `npm --prefix client run test:e2e -- home-community.spec.js social-community.spec.js`.

Hesap itirazında açıklama yazdıktan sonra **İtiraz gönder** açılır; bekleyen itiraz gibi engeller formda açıklanır. Silinmiş hesap da kendi silme kararına itiraz gönderebilir; başvuru hesabı veya silinen verileri otomatik geri açmaz. **Hesap durumunu kontrol et** oturumu ve itiraz sonucunu birlikte yeniler; yeni başvuru göndermez. Test: `npm --prefix client run test:e2e -- account-appeal.spec.js`; backend doğrulaması `python scripts/test-postgres.py` ile ayrı test DB'dedir. Yeni migration veya yapılandırma yoktur.


### Hesapları pasife alma ve itiraz kararı

Admin → Kullanıcılar → **Pasife al** erişimi durdurur; ad/e-posta, koleksiyon, fotoğraf ve listeler korunur. **Yeniden aç** hesabı aktif eder. Kalıcı silme düğmesi kaldırılmıştır. Admin yetkisi pasife alırken durdurulmuşsa yeniden açma bu yetkiyi otomatik geri vermez; atama yine Kurucu Admin işidir.

Hesap itirazında açıklama yazıp **Kabul et ve hesabı aç** veya **Reddet** seçilir. Kabul aynı transaction içinde itirazı karara bağlar ve hesabı/topluluk erişimini açar; ret hesabın durumunu korur. Kullanıcının **Hesap durumunu kontrol et** düğmesi veya sonraki isteği yeni durumu alır. Eski sistemde sadece yanıt verilmiş başvurular yeniden karar kuyruğunda gösterilir.

Migration 013 yeni Inactive durumunu, itiraz decision/version alanlarını ekler. Eski Deleted kayıtlar kendiliğinden açılmaz. Eski silinmiş bir hesap açıkça kabul edilirse yalnız boş temel hesap alanları oluşturulur; silinmiş araç/fotoğraf geri getirilemez. Silinmiş e-postası olmayan kayıt rastgele e-postayla eşleştirilmez. İlgili kullanıcı Google hesabıyla giriş yapıp Hesap durumu ekranındaki hesap kimliğini paylaşabilir.

Güncelleme: `docker compose up -d --build --wait app`; mevcut AutoMigrate yalnız eksik sürümü uygular. Yeni ortam değişkeni yoktur. İlgili test sınıfları AccountLifecycleTests/AccountAppealTests/AccountAppealReviewTests ve kurucu korumasıdır; arayüz account-deactivation.spec.js/account-appeal-review.spec.js/account-appeal.spec.js. Tam test grubu gerekmedikçe çalıştırılmaz.

### Üyelik, ödeme ve reklam

Standart ve Pro planlar, ödeme bağlantıları ve reklamlar yönetim panelinden ayarlanır; adımlar: [MEMBERSHIP](docs/MEMBERSHIP.md). Reklam, Analytics, çerez onayı ve tarama hakkı: [MONETIZATION_GUIDELINE](docs/MONETIZATION_GUIDELINE.md). Oturumsuz sayfalar ve arama motorları: [SEO_GUIDE](docs/SEO_GUIDE.md). Migration 022 gerekir; eksik araç bildirimi 023, Hot Point ile tarama 024, ek haklar ve yeni ayarlar 025, oturumsuz sayfalar 026 ister. Hiçbiri var olan kayıtları silmez. İsteğe bağlı ortam değişkenleri: `Gemini__FreeTrialAccepted` (yalnız üretimde ücretsiz Gemini ile deneme için), `Deployment__Stage` (gerçek reklam yalnız `production` değerinde açılabilir).

### OCR testlerinde teşhis
Kartonetli tarama web ve mobilde fotoğraf/metin içermeyen teşhis özeti gönderir. Docker kayıtları mevcut volume içinde `/data/ocr-diagnostics/` altında kalır. İnceleme komutları, saklama sınırları ve Gemini çağırmadan örneklerle test akışı: [OCR_DIAGNOSTICS](docs/OCR_DIAGNOSTICS.md). Ek migration veya secret gerekmez. Mobilde bu davranış için güncel mobil development/store build'i gerekir; backend'i güncellemek eski mobil binary'ye kod eklemez.

## VPS dağıtımı

[İşletim kılavuzu](docs/VPS.md). GitHub Actions imajı üretir. VPS aynı GHCR digest'ini testten canlıya geçirir. Mobil paketler ayrı ve elle üretilir.

## Türkçe / English (web + native)

Üst bardaki dil seçici veya profil/ayarlar, sayfayı yenilemeden Türkçe ve İngilizce arasında geçiş yapar. Oturumlu tercih hesapta, ziyaretçi tercihi cihazda saklanır. Araç/model/seri isimleri ve kişisel içerikler çevrilmez. Migration **027** yalnız kullanıcı dil tercihi ve yönetilebilir içerik karşılıklarını ekler; katalog değişmez. Yeni environment variable gerekmez.

Mevcut `.env` ile `docker compose up -d --build --wait app` migration servisini tamamlayarak uygulamayı 3000 portunda başlatır. Web geliştirme: `npm --prefix client run dev -- --port 5199`; native: `npm --prefix mobile start`. Kaynak kontrolü: `npm --prefix client run i18n:check`; derleme: `npm --prefix client run build`; native tip kontrolü: `npm --prefix mobile run typecheck`. Ayrıntılı mimari, endpoint'ler, dil ekleme, cache/SEO ve yayın sınırları: [I18N](docs/I18N.md), [test raporu](docs/I18N_TEST_RESULTS.md).
