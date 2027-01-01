> Genel CI varsayılan olarak native derleme yapmaz. Elle başlatırken `native=true` seçilirse Android APK ve iOS simülatör paketi de üretilir. Mağaza yayını ayrı [VPS ve mobil dağıtım](VPS.md) akışında kalır.

# CI

CI yalnız elle başlatılır. Push, pull request veya `main` birleştirmesi hiçbir iş başlatmaz. `ci.yml` başlatılan dalı `main` ile karşılaştırır ve yalnız gereken işleri çalıştırır. Kurallar `scripts/ci-changes.py` içindedir, denetimi `python3 scripts/test-ci-changes.py`.

Native paketli ve yalnız kontrol yapan çalışmalar ayrı concurrency grupları kullanır. Böylece backend/web kontrolünü tekrar başlatmak sürmekte olan Android/iOS derlemesini iptal etmez.

| Değişen yer | Backend | Web | Ortak imaj | Mobil JS | Android ve iOS derleme |
|---|---|---|---|---|---|
| `src/`, `migrations/` | ✓ | | ✓ | | |
| `tests/` | ✓ | | `tests/fixtures/` ise | | |
| `client/` | | ✓ | ✓ (`client/tests/` hariç) | | |
| `Dockerfile`, `.dockerignore`, `compose*` | | | ✓ | | |
| `mobile/` | | | | ✓ | ✓ (`mobile/__tests__/` hariç) |
| `localization/` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `scripts/i18n/` | | ✓ | | | |
| `contracts/` | ✓ | | | ✓ | |
| Bir alanın kendi iş akışı | o alan | o alan | o alan | o alan | mobil ise ✓ |
| `ci.yml`, `scripts/ci-changes.py` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Yalnız belge | | | | | |

Backend değişince eski mobil istemci uyumu backend işinin içinde denenir. Mobil derlemesi gerekmez.

## Zorunlu denetim

Birleştirmeden önce CI'ı dalın son commit'inde başlatın. Dal koruması kurulursa yalnız **CI sonucu** işini zorunlu yapın. CI başlatıldığında bu iş her zaman biter: atlanan iş sorun sayılmaz, başarısız veya iptal edilen iş engeller. Tek tek işleri zorunlu yapmayın, atlandıklarında beklemede kalabilirler. `main` dalında şu an koruma yoktur.

## İşler ne yapar?

| İş akışı | İçerik | Kapsamadığı |
|---|---|---|
| `backend.yml` | Kilitli restore, derleme, veritabansız testler, boş PostgreSQL 17 ile entegrasyon ve sözleşme testleri | Gerçek katalog, Google, Apple, Gemini |
| `web.yml` | `npm ci`, i18n kaynak/anahtar denetimi, birim testleri, derleme, sahte API yanıtlarıyla masaüstü ve telefon boyutunda ekran testleri | Safari, gerçek backend |
| `image.yml` | Ortak imaj, içerik denetimi, boş veritabanında `--migrate`, kısıtlı rolle açılış, `/health`, web ve API yanıtı | Var olan verinin yükseltilmesi |
| `mobile.yml` JS işi | TypeScript, Jest, iki platform için JS paketleme | Yerel derleme |
| `mobile.yml` Android işi | JDK 17, `expo prebuild`, `assembleRelease` (arm64, x86_64), [deneme APK'sı](RELEASES.md#deneme-paketleri) | Mağaza imzası, cihazda çalıştırma |
| `mobile.yml` iOS işi | macOS 26, Xcode 26.3, `pod install`, Release simülatör derlemesi, [deneme paketi](RELEASES.md#deneme-paketleri) | Apple imzası, iPhone derlemesi, cihazda çalıştırma |

iOS işi `macos-26-intel` kullanır; ARM runner havuzunun kapasite nedeniyle işi başlatmadan iptal ettiği çalışma sonrasında Intel havuzuna alındı. `ARCHS="arm64 x86_64"` korunur. [GitHub runner etiketleri](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).

Web'de lint veya tür denetimi komutu yoktur, bu yüzden CI'da da yoktur.

Katalog tablosu HotMigrator'a aittir. CI, `tests/fixtures/catalog.sql` ile sentetik bir tablo kurar. Bu dosyayı gerçek veritabanında çalıştırmayın.

## Elle çalıştırma

Actions sekmesinde **CI**, sonra **Run workflow** ve dal seçimi. Bütün işler için "Değişmeyen bölümleri de çalıştır" seçeneğini açın. `main` her zaman bütünüyle denetlenir. Aynı dalda yeniden başlatmak süren çalışmayı iptal eder. Backend, Web, Mobil ve Ortak imaj ayrıca kendi başına başlatılabilir. Düğme, iş akışı `main` dalına girdikten sonra görünür. Komutla:

```bash
gh workflow run ci.yml --ref <dal>
gh workflow run ci.yml --ref <dal> -f all=true -f native=true -f api_url=https://<test-backend>
```

## Önbellek ve çıktı

Önbellekler ayrıdır: NuGet (`packages.lock.json`), web npm, mobil npm, Gradle (işletim sistemi, JDK, kilit dosyası), CocoaPods (işletim sistemi, mimari, Xcode, kilit dosyası), Docker katmanları. Test sonuçları 7, deneme paketleri 30 gün saklanır. Ekran görüntüsü, iz kaydı veya ortam dosyası yüklenmez. CI hiçbir secret kullanmaz.

## Aynı denetimler bilgisayarda

```bash
dotnet test HotCollect.slnx
```

```bash
npm --prefix client test
```

```bash
docker build -t hotcollect-app:check .
```

```bash
scripts/check-image.sh hotcollect-app:check
```

Son komut kendi geçici ağını ve veritabanını kurup siler, Compose projesine dokunmaz. Mobil komutları: [mobile/README](../mobile/README.md).

Backend işi elle başlatılırken `test_filter` ile yalnız ilgili dotnet testleri seçilebilir; boş bırakılırsa mevcut kapsam korunur. Mobil işi `native=true` ile Android APK ve iOS simülatör paketini üretir. İsteğe bağlı `api_url`, deneme paketinin test backend adresidir; boşsa mevcut repo değişkeni kullanılır.
