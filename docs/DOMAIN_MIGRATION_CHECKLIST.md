# Kalıcı alan adına geçiş: hotcollect.app

Alan adı 31 Aralık 2026'da alındı. Uygulama kodunda yazılı değildir; Coolify'daki `HC_DOMAIN` ve yönetim ekranındaki **Marka ve hukuki bilgiler** ayarından gelir. Alan adını almak Google reklam onayı, indeksleme izni veya canlıya kurulum anlamına gelmez; bunlar ayrı adımlardır.

Geçiş boyunca `hotcollect.emrekaplanek.com` çalışmaya devam eder. Yeni adresin sertifikası ayrıdır; DNS hatası eski adresi etkilemez. Test adresi değişmez.

31 Aralık 2026 ölçümü: `hotcollect.app` Hostinger park sayfasında (`2.57.91.91`), DNS Hostinger'da, sunucunun adresi `178.210.178.186`.

## 1. DNS (Hostinger)

- [ ] Yenilemeyi ve iki adımlı doğrulamayı açın.
- [ ] DNS bölümünde kayıtlar:

| Tür | Ad | Değer |
|---|---|---|
| A | `@` | `178.210.178.186` (`2.57.91.91` yerine) |
| CNAME | `www` | `hotcollect.app` (zaten var) |

- [ ] `@` için AAAA kaydı eklemeyin; varsa silin.

## 2. Sunucu

Betikler push ile sunucuya gitmez; bir kez elle kurulur.

- [ ] Depodaki güncel `deploy/` dosyalarını sunucuda `/home/ek/hotcollect` altına kopyalayın ve orada `sudo bash connect` çalıştırın. Bu işlem çalışan siteyi yeniden başlatmaz.
- [ ] DNS yayıldıktan sonra Coolify → HotCollect → **production** → Shared Variables: `HC_DOMAIN` = `hotcollect.app` (başında `https://`, sonunda `/` yok).
- [ ] GitHub Actions → HotCollect VPS → `refresh-production`. Yeni sürüm kurmadan adresi açar; TLS sertifikasını Traefik kendisi alır.
- [ ] `https://hotcollect.app/health` yanıtına ve `https://www.hotcollect.app` adresinin köke yönlendiğine bakın.

`.app` adresleri tarayıcıda yalnız HTTPS ile açılır; sertifika hazır olmadan site görünmez. Coolify'da ayrıca bir "domain" alanı doldurmak gerekmez, bu kurulum onu okumaz.

## 3. Giriş

- [ ] [Google Cloud → Kimlik bilgileri](https://console.cloud.google.com/apis/credentials) → web istemcisi → yetkili yönlendirme adreslerine `https://hotcollect.app/signin-google` ekleyin. Eskilerini silmeyin.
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

Mobil uygulamanın sunucu adresi bilerek değiştirilmedi. `https://hotcollect.app/health` yanıt verip giriş denendikten sonra:

- [ ] GitHub → `mobile-release` ortamı: `EXPO_PUBLIC_API_URL=https://hotcollect.app`, istenirse `HOTCOLLECT_LINK_HOST=hotcollect.app`; yeni sürüm derleyin.
- [ ] Mağaza sayfalarında geliştirici sitesi, gizlilik ve destek adresleri.
- [ ] `https://hotcollect.app/app-ads.txt` AdMob tarafından okunuyor mu denetleyin.
- [ ] İndirme bağlantıları (`/downloads/`) şimdilik eski adreste kalır.

## 7. Eski adresi yönlendirme

- [ ] Yeni adres sorunsuz çalışınca ve eski adrese bağlı mobil sürüm kalmayınca eski adresten 301 yönlendirmesi kurun. Bu ayrı bir değişikliktir; `/api/`, `/webhooks/` ve `/downloads/` yolları eski uygulamalar için korunmalıdır.

## 8. SEO

Arama motoru işleri ayrı onay bekler: plan proje dosyalarındadır.

## 9. Gerçek reklamı açma

- [ ] AdSense sitesi "Hazır" durumda ve "onaylandı" işareti kondu.
- [ ] CMP hazır işareti kondu.
- [ ] Reklam ve ölçüm teşhisi ekranında web reklamı için kalan tek neden "Deneme modu açık".
- [ ] Deneme modunu kapatın.
- [ ] Standart üyeyle, onay vererek ve vermeyerek deneyin. Reklama tıklamayın.
- [ ] Sorun olursa **Acil durdurma**. Açık sayfalar en geç yaklaşık 1 dakikada öğrenir.
