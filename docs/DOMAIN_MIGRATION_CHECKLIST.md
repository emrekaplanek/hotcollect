# Kalıcı alan adına geçiş: hotcollect.app

Canlı adres `hotcollect.app`, test adresi `hotcollect-test.emrekaplanek.com`. Reklam onayı ve indeksleme ayrı adımlardır.

## 1. DNS (Hostinger)

- [ ] Yenilemeyi ve iki adımlı doğrulamayı açın.
- [x] DNS kayıtları

| Tür | Ad | Değer |
|---|---|---|
| A | `@` | `178.210.178.186` (`2.57.91.91` yerine) |
| CNAME | `www` | `hotcollect.app` (zaten var) |

- [ ] `@` için AAAA kaydı eklemeyin; varsa silin.

## 2. Sunucu

Betikler push ile sunucuya gitmez; bir kez elle kurulur.

- [ ] Depodaki güncel `deploy/` dosyalarını sunucuda `/home/ek/hotcollect` altına kopyalayın ve orada `sudo bash connect` çalıştırın. Bu işlem çalışan siteyi yeniden başlatmaz.
- [x] Ana adres dağıtım betiğinde tanımlı. `HC_DOMAIN` boş kalabilir.
- [x] HTTPS, sağlık kontrolü ve www yönlendirmesi doğrulandı.

## 3. Giriş

- [x] Google OAuth canlı dönüş adresi `https://hotcollect.app/signin-google` olarak değiştirildi. Test ve yerel adresler korundu.
- [ ] OAuth onay ekranı → yetkili alan adları: `hotcollect.app`. Ana sayfa, gizlilik ve koşullar bağlantılarını metinler onaylanınca güncelleyin.
- [ ] Yeni adreste giriş ve çıkışı deneyin. Oturum çerezi adrese bağlıdır; herkes yeni adreste bir kez yeniden giriş yapar.

## 4. HotCollect yönetim ekranı (canlı)

Bu ekranlar canlıda, bu sürüm canlıya kurulduktan sonra görünür.

- [ ] **Marka ve hukuki bilgiler:** kalıcı alan adı `hotcollect.app`, marka, şirket, adres, e-posta.
- [ ] Hukuki metinleri inceletin, "incelendi" işaretini koyun, onay sürümünü artırın.
- [ ] **Analytics:** kalıcı mülkün kimliği. Geçici adresin kimliğini kalıcı alana yazmayın.
- [ ] **Reklamlar → Alan adları:** `hotcollect.app`. Google onayı gelmeden "onaylandı" işaretini koymayın. Geçici adresleri eklemeyin; eklenseler de çalışmazlar.
- [ ] Ödeme ekranındaki sözleşme ve gizlilik adresleri.

## 5. Google ve ödeme hesapları

- [ ] Search Console: DNS ile doğrulayın (Hostinger'a TXT kaydı). Site haritası SEO onayından sonra gönderilir.
- [ ] Analytics: `https://hotcollect.app` web veri akışı ([kılavuz](ANALYTICS_FIREBASE_GUIDE.md)).
- [ ] AdSense: siteyi ekleyin, `https://hotcollect.app/ads.txt` yayıncı kaydını gösteriyor mu bakın, incelemeyi başlatın.
- [ ] AdSense → Gizlilik ve mesajlar: izin mesajını bu site için yayınlayın.
- [ ] Firebase kullanılıyorsa yetkili alan adları.
- [ ] iyzico, App Store ve Google Play bildirim adresleri: `https://hotcollect.app/webhooks/iyzico`, `/apple`, `/google`.

## 6. Mobil

Yeni paketler için GitHub ortam değişkeni güncellendi.

- [ ] GitHub → `mobile-release` ortamı: `EXPO_PUBLIC_API_URL=https://hotcollect.app`, istenirse `HOTCOLLECT_LINK_HOST=hotcollect.app`; yeni sürüm derleyin.
- [ ] Mağaza sayfalarında geliştirici sitesi, gizlilik ve destek adresleri.
- [ ] `https://hotcollect.app/app-ads.txt` AdMob tarafından okunuyor mu denetleyin.
- [x] İndirme: `https://hotcollect.app/indir` sayfası, dosya `/downloads/hotcollect.apk`.

## 7. Eski adres

Eski canlı adres devreden çıkarıldı. Bu adresi kullanan mobil paketleri güncelleyin.

## 8. SEO

Site varsayılan olarak arama motorlarına kapalıdır: sunucu her yanıta `X-Robots-Tag: noindex` koyar. Başlık yalnız şu üçü birlikte doğruysa sayfalardan kalkar: ortam canlı, adres kayıtlı kalıcı alan adı, **Google ve açık sayfalar** ekranındaki "Google'da listelensin" açık. Test adresini ve eski adresleri hiçbir ayar açamaz.

- [ ] İçerik ve hukuki metinler hazır olunca, "Google'da listelensin" ayarını açın. Yeni sürüm kurmak gerekmez.
- [ ] Katalogdan üretilen sayfalar ayrı bir ayara bağlıdır: verinin yayınlama izni netleşmeden "Katalog verisinin kullanım izni netleşti" işaretlenmez.
- [ ] Search Console'da alan adını doğrulayın ve `https://hotcollect.app/sitemap.xml` adresini gönderin.

`robots.txt` ile tarama engellenmemelidir; Google sayfayı okuyamazsa `noindex` başlığını da göremez. Ayrıntılar: [SEO_GUIDE](SEO_GUIDE.md).

## 9. Gerçek reklamı açma

- [ ] AdSense sitesi "Hazır" durumda ve "onaylandı" işareti kondu.
- [ ] CMP hazır işareti kondu.
- [ ] Reklam ve ölçüm teşhisi ekranında web reklamı için kalan tek neden "Deneme modu açık".
- [ ] Deneme modunu kapatın.
- [ ] Standart üyeyle, onay vererek ve vermeyerek deneyin. Reklama tıklamayın.
- [ ] Sorun olursa **Acil durdurma**. Açık sayfalar en geç yaklaşık 1 dakikada öğrenir.
