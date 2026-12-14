# Google ile giriş: basit kurulum

Client ID, HotCollect'in Google'daki uygulama kimliğidir. Client Secret, yalnız sunucuda saklanan gizli anahtarıdır.

1. [Google Cloud Console](https://console.cloud.google.com/) sayfasına kendi Google hesabınla giriş yap.
2. Üstteki proje seçicisinden **Yeni proje / New project** seç; adını **HotCollect** koy ve o projeye geç.
3. **Google Auth Platform** bölümünü aç. İlk kurulumda **Get started / Başlayın** çıkarsa uygulama adını HotCollect yaz; destek ve iletişim e-postalarını doldur. Kişisel Gmail hesaplarıyla kullanmak için **External / Harici** seç.
4. **Audience / Kitle** bölümünde uygulama test modundaysa **Test users / Test kullanıcıları** alanına giriş yapacak hesabını ekle.
5. **Clients / İstemciler → Create client / İstemci oluştur** seç. Türü **Web application / Web uygulaması**, adı **HotCollect Local** olsun.
6. **Authorized JavaScript origins / Yetkili JavaScript kaynakları** alanına `http://localhost:3000`, **Authorized redirect URIs / Yetkili yönlendirme URI'ları** alanına tam olarak `http://localhost:3000/signin-google` yaz.
7. **Create / Oluştur** seç. Oluşturma ekranından **Download JSON / JSON indir** ile dosyayı hemen indir ve repository dışında güvenli bir yerde tut. Google güncel akışta secret'ı yalnız oluşturma sırasında gösterebilir. Client Secret'ı sohbete yapıştırma.

Google arayüzü diline göre başlıklar farklı görünebilir. Resmi kaynaklar: [Web istemcisi ve callback kurulumu](https://developers.google.com/identity/protocols/oauth2/web-server), [izin ekranı ve test kullanıcıları](https://developers.google.com/workspace/guides/configure-oauth-consent).14Aralık2026 tarihinde incelendi.

## HotCollect'e bağlama

İndirdiğin JSON dosyasının bilgisayarındaki yolunu Codex'e iletebilirsin. Kendin aktarmak için repository kökünde:

```sh
python3 scripts/configure-google.py --credentials "/dosyanin/bilgisayarindaki/yolu.json"
docker compose up -d
```

Betik Web application biçimini ve callback'i doğrular, veritabanı ayarlarını koruyarak private0600 `.env` dosyasını günceller. Önce uygulamadan çıkış yapıp giriş ekranındaki **Google ile giriş yap** düğmesini kullan. Özel `.env` içindeki `Authentication__AdminEmails` listesinde bulunan, Google tarafından doğrulanmış hesap yönetici rolüyle Admin Paneli'ne açılır. Listeye alınmayan kullanıcıların kendi garajı açılır. Gerçek Google oturumu, geçerli JSON sağlanmadan doğrulanamaz.

Google giriş düğmesine her basıldığında hesap seçimi istenir (`prompt=select_account`); belirli bir hesap için `login_hint` gönderilmez. [Google prompt belgeleri](https://developers.google.com/identity/openid-connect/openid-connect).

## Sık görülen durumlar

- `redirect_uri_mismatch`: Google istemcisindeki adres tam `http://localhost:3000/signin-google` olmalı. Port/path/protokol ve son slash farkı önemlidir. Uygulamayı localhost:3000 üzerinden aç.
- Erişim engellendi/test kullanıcı uyarısı: doğru projeyi, uygulama kitle ayarını ve test hesabını kontrol et.
- Google giriş düğmesi görünmüyor: üç sunucu ayarı da gerekli: Enabled=true, ClientId, ClientSecret. Secret'lar frontend'e yazılmaz.
- Admin görünmüyor: doğru Google hesabıyla giriş yap, izin listesini kontrol et; listede değişiklik yaptıysan çıkış/giriş yap. Profil sayfasında rol **Yönetici hesabı** olarak gösterilir.
- JSON indirilmediyse veya secret kaybolduysa Google istemcisinde yeni secret oluşturma/rotation seçeneğini kullanıp güvenli yapılandırmayı güncelle. Gizli değeri bulmak için Git veya loglara yazma.
