# Carlect araştırması — 11 Aralık 2026

Önceki ortamda kamuya açık belgeler doğrudan okunarak aşağıdaki bulgular kaydedildi:

- [Resmî site](https://carlect.app/): kartlı araçlarda ambalaj fotoğrafı; açık araçlarda gövde ve taban fotoğrafları; taban tarih kodu çözme. Model/seri/yıl kontrolü ve kullanıcı onayı öneriliyor.
- [Gizlilik, bölüm 4](https://carlect.app/privacy): **Google Gemini API** tanıma sağlayıcısı; tarama görüntüleri ve istemleri işliyor. Firebase veritabanı/depolama/sunucu işlevleri için kullanılıyor. “Market values come from eBay data” ifadesi var.
- [Şartlar](https://carlect.app/terms): katalog birçok kaynaktan derleniyor, tedarikçiler açıklanmıyor. eBay verisinden türetilen değerler Carlect'in kendi tahmini; eBay tarafından doğrulanmıyor.
- [Google Play](https://play.google.com/store/apps/details?id=com.diecastcollector.diecast_collectors_app) ve [App Store](https://apps.apple.com/tr/app/carlect-diecast-scan-value/id6759272451?l=tr) önceki görevde HTTP 200 verdi.

## Doğrulanamayanlar

Katalog tedarikçisi, OCR motoru, görsel benzerlik modeli, fotoğrafı katalog kimliğine bağlama algoritması, eBay API ürünü ve gerçekleşmiş satış erişimi açıklanmıyor. eBay verisi kullanılması tek başına gerçekleşmiş satış kullandığını kanıtlamaz. Ayrı OCR + görsel benzerlik hattı bir tasarım önerisidir; doğrulanmış Carlect mimarisi değildir.

## HotCollect uygulaması

Gemini adaptörü, fotoğraftan adaylar, görünür yazı/ürün kodunu okuma ve kullanıcı onayı uygulanır. Sonuç katalog eşleşmesi olarak etiketlenmez. Lisanslı katalog ve izinli gerçekleşmiş satış kaynağı bağlanana kadar gerçek fiyat gösterilmez. Carlect kataloğu kopyalanmaz; şartları rakip veri seti oluşturmak için toplu alımı yasaklar. Kamuya açık erişim veri yeniden kullanım lisansı değildir. Demo varyantları sentetik ve açıkça örnek olarak işaretlidir.
