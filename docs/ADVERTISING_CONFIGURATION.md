# Reklam ayarları

Genel bakış: [MONETIZATION_GUIDELINE](MONETIZATION_GUIDELINE.md).

## Nerede ne görünür

| Ortam | Web | Mobil |
|---|---|---|
| Yerel, geliştirme, test, belirlenmemiş | Kapalı veya "Reklam alanı" yazan boş kutu | Kapalı veya Google'ın örnek reklamı |
| Canlı, geçici adres | Kapalı veya boş kutu | Aşağıdaki mobil koşullara bağlı |
| Canlı, onaylı adres | Bütün koşullar tamamsa gerçek | Bütün koşullar tamamsa gerçek |

Kutu ve örnek reklam yalnız "Reklamlar açık" ve "Deneme modu" birlikte seçiliyse görünür. Bu durumda Google'a web isteği gitmez.

**Web'de gerçek reklam için hepsi gerekir:** canlı ortam, reklamlar açık, acil durdurma kapalı, deneme modu kapalı, AdSense ve elle yerleştirme açık, geçerli yayıncı kimliği ve birim, izinli listede tam eşleşen alan adı, o adres için işaretlenmiş Google onayı, hazır olduğu işaretlenmiş CMP, açık en az bir yer. Ardından kişiye göre: uygun üyelik ve verilmiş reklam çerezi onayı.

**Mobilde gerçek reklam için hepsi gerekir:** canlı ortam, reklamlar açık, acil durdurma ve deneme modu kapalı, platform açık, geçerli uygulama kimliği ve banner birimi, "mağazada yayında ve AdMob'da onaylı" işareti. Google'ın izin aracı (UMP) olumsuz yanıt verirse reklam istenmez. Alan adı aranmaz.

Alan adı karşılaştırması küçük harfe çevrilmiş tam adla yapılır; alt alan adı ayrı yazılır. `hotcollect.emrekaplanek.com` ve `hotcollect-test.emrekaplanek.com` listeye yazılsa bile izin almaz (`Deployment.TemporaryHosts`).

## Yönetim ekranı

Admin Paneli → **Reklamlar** (`AdsManage`).

| Ayar | Başlangıç | Anlamı |
|---|---|---|
| Reklamlar açık | Kapalı | Genel anahtar |
| Acil durdurma | Kapalı | Bütün platformlarda her reklamı durdurur, diğer ayarlara dokunmaz |
| Deneme modu | Açık | Gerçek reklam yerine kutu veya örnek reklam |
| Yöneticilere gösterme | Açık | Admin rolü reklam görmez. Genel anahtardan bağımsızdır |
| Pro üyelere gösterme | Açık | Ücretli üyeler reklam görmez |
| İzin verilen alan adları | Boş | Her satırda ayrı "Google onayladı" işareti |

Kaydetmeden çıkarken ekran uyarır. Gerçek reklamı açabilecek değişiklikler ayrıca onay ister. Değişen alanların adı, değiştiren kişi ve zaman ayar geçmişine yazılır; değerler yazılmaz.

## Reklam yerleri

| Anahtar | Yer | Web | Mobil | Başlangıç |
|---|---|---|---|---|
| `home` | Ana sayfa | ✓ | - | Kapalı |
| `catalog` | Katalog | ✓ | ✓ | Açık |
| `feed` | Katalogda araçların arasında | ✓ | 12. araçtan sonra bir kez | Kapalı |
| `detail` | Araç detayı | ✓ | ✓ | Açık |
| `collection` | Koleksiyon | ✓ | ✓ | Açık |
| `scan` | Tarama sonucu | ✓ | ✓ | Açık |

Web'de her yere ayrı reklam birimi, cihaz türü ve en az araç sayısı verilebilir. Giriş, yönetim, ayarlar, fiyatlandırma, hukuki sayfalar, kamera ve hata ekranlarında reklam yoktur. Telefonda tarama sonucundan çıkışta tam ekran reklam sıklığı ayrıca sınırlıdır: 3 taramada bir, en az 10 dakika arayla, günde en çok 4.

Reklam yüklenemezse yer kapanır ve uygulama çalışmaya devam eder. Betik sayfa ömründe bir kez yüklenir; otomatik yenileme yoktur.

## Teşhis

Admin Paneli → **Reklam ve ölçüm teşhisi** (`AdsManage` veya `SettingsManage`), "ayarlandı" ile "şu an etkin" durumunu ayrı gösterir ve kapalı olmasının bütün nedenlerini yazar. Google'a istek göndermez; gösterim veya tıklama oluşmaz.

## Google hesapları açılınca

| Bilgi | Nereden |
|---|---|
| Yayıncı kimliği (`ca-pub-…`) | AdSense → Hesap → Hesap bilgileri |
| Reklam birimi numarası | AdSense → Reklamlar → Reklam birimine göre |
| AdMob uygulama kimliği (`ca-app-pub-…~…`) | AdMob → Uygulamalar → Uygulama ayarları |
| Banner ve geçiş birimi (`ca-app-pub-…/…`) | AdMob → Uygulamalar → Reklam birimleri |

1. AdSense'e **kalıcı** alan adını ekleyin. Adresi yönetim ekranında izinli listeye yazın; "onaylandı" işaretini koymayın. `https://<alan>/ads.txt` artık yayıncı kaydını verir ve Google siteyi inceleyebilir.
2. Google onayı gelince işareti koyun.
3. AdMob'da iOS ve Android uygulamalarını ayrı ekleyin. Uygulama kimliklerini hem ekrana hem derleme ayarına (`HOTCOLLECT_ADMOB_IOS`, `HOTCOLLECT_ADMOB_ANDROID`) girin ve uygulamayı yeniden derleyin.
4. AdMob → Gizlilik ve mesajlar bölümünde izin mesajını yayınlayın.
5. Mağaza sayfasında geliştirici web sitesi olarak kalıcı alan adını yazın; AdMob `app-ads.txt` dosyasını oradan okur.
6. Kendi reklamınıza tıklamayın. Denemek için deneme modunu kullanın.

## ads.txt ve app-ads.txt

İkisi de oturumsuz, `text/plain`, 200 yanıtı verir ve 5 dakika saklanır. Kayıt yalnız canlı ortamda ve izinli adreste çıkar; diğer adreslerde yalnız açıklama satırı vardır. `ads.txt` web, `app-ads.txt` uygulama reklamlarını doğrular.

`ads.txt` için yalnız geçerli yayıncı kimliği ve listedeki adres yeter: reklam birimi numarası, onay işareti veya reklamların açık olması gerekmez. Google dosyayı onaydan önce okur. Gerçek reklam şartları değişmez.

## Ödüllü reklam: hazırlık

Ayarlar (tür, miktar, günlük sınır, bekleme, platform) ve `RewardedAdReward` hareket türü hazırdır. Ödül veren uç bilerek yoktur. Eklerken: Google'ın sunucu tarafı doğrulama (SSV) imzası denetlenmeli, `transaction_id` işlem anahtarı olarak `CreditService.Add` metoduna verilmeli, günlük sınır aynı kullanıcı kilidi altında sayılmalıdır. Uygulamadan gelen "izledim" bildirimi tek başına ödül vermemelidir.
