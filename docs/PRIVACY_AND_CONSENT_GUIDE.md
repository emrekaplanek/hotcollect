# Gizlilik ve çerez onayı

Genel bakış: [MONETIZATION_GUIDELINE](MONETIZATION_GUIDELINE.md). Saklama kuralları: [PRIVACY](PRIVACY.md).

> Metinler hukuki görüş değildir; bir hukukçu incelemesi henüz kayıtlı değildir. Sayfalar artık taslak uyarısı göstermez. Yönetimdeki inceleme işareti yalnız kayıttır. İşletmeci adı ve e-posta Marka ve hukuki bilgiler ekranından gelir; `/privacy.html` de bunları kullanır. Adres boşsa gösterilmez.

## Sayfalar

`#privacy`, `#cookies`, `#terms`, `#kvkk`, `#cookie-preferences`. Oturum gerekmez, alt bilgiden açılır. Mobil uygulama aynı sayfaları tarayıcıda açar; metin tek yerdedir (`client/src/screens/Legal.jsx`).

Marka, şirket, adres, e-posta ve kalıcı alan adı Admin Paneli → **Marka ve hukuki bilgiler** ekranından gelir (`SettingsManage`). Boş bilgi sayfada "[… henüz girilmedi]" olarak görünür.

## Çerez onayı

| Kategori | İçerik | Başlangıç |
|---|---|---|
| Zorunlu | Oturum, güvenlik, onay kaydı | Her zaman açık |
| Analitik | Google Analytics | Kapalı |
| Reklam | Google AdSense | Kapalı |
| Tercihler | Tema, sayfa boyutu, gösterilen ipuçları | Kapalı |

Ziyaretçi hepsini kabul edebilir, zorunlu olmayanları reddedebilir veya tek tek seçip kaydedebilir. Kararını sonradan Çerez tercihleri sayfasından değiştirir. Onay geri alınınca Google Analytics çerezleri ve kayıtlı tercihler silinir.

- Kayıt `hotcollect.consent` çerezindedir: `sürüm.analitik.reklam.tercih`, 180 gün. Sunucu bu çerezi yalnız sayfanın hangi betiğe izin vereceğine karar vermek için okur; kişiye bağlı kayıt tutulmaz.
- Onay sürümü artırılınca herkese yeniden sorulur. Metinlerde anlamlı değişiklik olunca artırın.
- Google Consent Mode v2 sinyalleri önce hepsi "reddedildi" olarak başlar. Reklam kişiselleştirme sinyalleri hiç açılmaz; yalnız kişiselleştirilmemiş reklam istenir.

## Google sertifikalı izin aracı (CMP)

Kendi çerez bandımız Google'ın AB, Birleşik Krallık ve İsviçre için istediği sertifikalı araç **değildir**. Gerçek web reklamından önce AdSense → Gizlilik ve mesajlar bölümündeki Google mesajını veya sertifikalı başka bir aracı kurun ve Reklamlar ekranında "CMP hazır" işaretini koyun. İşaret yoksa gerçek web reklamı açılmaz. Farklı bir sağlayıcı seçilirse sayfanın güvenlik kuralına onun adresi eklenmelidir; bu bir kod değişikliğidir.

## Mobil

- Uygulama Google'ın izin aracını (UMP) kullanır. Mesaj AdMob hesabında oluşturulur; üye kararını Ayarlarım'dan yeniden açabilir.
- iOS izleme izni (ATT) sorulmaz, çünkü reklam kimliği kullanılmaz ve kişiselleştirilmiş reklam istenmez. Bu değişirse izin metni ve yeni derleme gerekir.
- Mağaza formlarında reklam gösterimi ve üçüncü taraf verisi bildirilmelidir: [MOBILE_RELEASE_CHECKLIST](MOBILE_RELEASE_CHECKLIST.md).

## Hukukçuya sorulacaklar

- Veri sorumlusu bilgileri, VERBİS yükümlülüğü ve yurt dışına aktarım (Google, Gemini).
- Gemini izin kutusunun işaretli başlaması; KVKK ve GDPR'da açık rıza sayılmayabilir.
- Ücretsiz Gemini hizmetinin yaş ve bölge sınırları.
- Denetim kayıtları ve yedeklerin saklama süresi; bunların otomatik silinmesi henüz yoktur.
- Abonelik sözleşmesi ve cayma metinleri.
