# Oturumsuz sayfalar ve arama motorları

Sayfaları mevcut sunucu üretir; giriş ve JavaScript gerekmez. Ziyaretçi ve arama motoru aynı yanıtı alır. Ayarlar: Yönetim → **Google ve açık sayfalar** (`SettingsManage`).

## Adresler

Her adres `/tr` veya `/en` ile başlar.

| Adres | İçerik |
|---|---|
| `/` | Tanıtım ve listeler |
| `/cars`, `/cars/{araç}`, `/cars/{araç}/{çeşit}-{kod}` | Araçlar, bir aracın çeşitleri, tek çeşit |
| `/years`, `/years/{yıl}` | Yazdırılabilir yıl listeleri |
| `/series/{seri}`, `/brands/{marka}` | Seri ve marka listeleri |
| `/treasure-hunt`, `/super-treasure-hunt` (`/{yıl}`) | Nadir araçlar |
| `/guides/{ad}`, `/collections/{ad}` | Rehberler ve seçilmiş listeler |
| `/features/photo-recognition`, `/features/collection-tracker` | Özellik tanıtımı |
| `/find?q=` | Ad veya ürün koduyla arama; hiçbir zaman listelenmez |
| `/collectors/{ad}` | Üyenin koleksiyonu; yalnız üye isterse |

Çeşidi sondaki 10 karakterlik kod belirler; önündeki sözler değişirse eski adres yenisine 301 ile gider. Bilinmeyen adres gerçek 404 verir.

## Bir sayfa ne zaman listelenir?

Sunucu her yanıta `X-Robots-Tag: noindex` koyar. Başlık yalnız bütün koşullar sağlanınca kalkar:

1. `Deployment__Stage` değeri `production`.
2. İstek, **Marka ve hukuki bilgiler** ekranında yazılı kalıcı alan adına geliyor (tam eşleşme).
3. "Google'da listelensin" açık.
4. Katalogdan üretilen sayfada "Katalog verisinin kullanım izni netleşti" işaretli.
5. Sayfanın kendine ait yeterli bilgisi var: seri ve yılda en az 10 çeşit, markada en az 5 araç. Yalnız jantı gibi bir ayrıntısı farklı çeşitler asıl çeşidin sayfasını gösterir.
6. Üye sayfasında üye "arama motorlarında çıkabilsin" tercihini açmış.

Test adresini ve geçici adresleri hiçbir ayar açamaz. Site haritası aynı kuralı kullanır ve kapalıyken 404 verir. `robots.txt` kapalıyken taramayı engellemez; arama motoru sayfayı okuyamazsa `noindex` bilgisini de göremez.

## Metinler

- Sayfa türünün başlığı ve açıklaması, tek bir sayfanın metni ve kapatılması ekrandan değişir. Boş alan hazır metni kullanır.
- Aynı aracın iki yazımı "Aynı olan adlar" bölümünde birleştirilir. Öneriler yalnız aynı sözlerden oluşan adlardır; birleştirmeyi yönetici yapar. Katalog kaydı değişmez.
- Rehberler taslak olarak gelir. Bilgileri kontrol edip "Yayında" anahtarını açmak yöneticinin işidir. Bir dil tamamlanmamışsa o dilde sayfa oluşmaz.

## Fotoğraf, paylaşım görseli ve kart

- Veri kaynağının fotoğrafları bu sayfalarda hiç kullanılmaz. Üye fotoğrafı yalnız onaylanmış, izni süren ve "Üye fotoğrafları açık sayfalarda görünsün" ayarı açıkken görünür.
- Paylaşım görselini sunucu yalnız yazıyla üretir (`/og.png`). Yazı tipi Plus Jakarta Sans, SIL Open Font License 1.1.
- Araç ve koleksiyon kartı (`/embed/…`) başka sitelere eklenebilir; oturum, form ve betik içermez. Bağlantısı `nofollow` taşır. Üye paylaşımı kapatınca kartı da kapanır.

## Önbellek

`/assets` bir yıl, açık sayfalar 5 dakika, site haritası 1 saat saklanır. Üye sayfası ve arama sonucu saklanmaz. Bu adreslerin istek sınırı ayrıdır: `RateLimits__PublicPerMinute` (varsayılan 600).
