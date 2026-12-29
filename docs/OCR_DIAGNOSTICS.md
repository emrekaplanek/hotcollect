# Kartonet OCR teşhis kayıtları

Web ve mobil kartonet OCR denemeleri `POST /api/v1/ocr-diagnostics` ile tek bir sonuç özeti gönderir. Oturum/güncel hesap erişimi zorunludur; ayrı kullanıcı bazlı limit dakikada 20 istektir. Bu limit Gemini kotasını kullanmaz. İstemci 5 saniyede gönderimi iptal eder; başarısız gönderim taramayı durdurmaz ve otomatik tekrar edilmez. Dolayısıyla ağ yoksa, uygulama kapanırsa veya limit dolarsa kaydın ulaşması garanti değildir.

## Kayıt içeriği

- Rastgele deneme UUID'si, sunucunun UTC kabul zamanı, şema sürümü 1.
- Platform: web/mobile; seçilen alan: label/full.
- Sonuç: matched, notext, nomatch, ocr_error, catalog_error, timeout, cancelled.
- OCR+katalog süresi (AI bekleme süresi dahil değil).
- Okuma geçiş sayısı, ayrıştırıcının kabul ettiği kod/model/uygun satır aday sayıları. Bunlar tüm ham OCR metninin satır/karakter sayısı değildir; geçişler arasında aynı aday tekrar sayılabilir.
- En fazla 100 katalog aramasının yöntemi (sku/model/prefix/fuzzy/loose), HTTP durumu ve en fazla 5 sonuç sayısı. HTTP 0, kullanılabilir HTTP yanıtı olmadığını belirtir.

Fotoğraf, dosya adı, EXIF, tam OCR metni, aday kelimeler, sorgu değerleri, kullanıcı kimliği/e-posta, token veya key saklanmaz. Beklenmeyen JSON alanları ve sınır dışı sayılar reddedilir. Kayıtlar **istemcinin bildirdiği teşhis verisidir**; güvenlik/audit kanıtı veya bağımsız sunucu ölçümü değildir. Bu özellik barkod çözümleyici eklemez; kartonetsiz akışa ve AI promptuna dokunmaz.

`kind` alanı kartonetli (`Carded`) ve kartonetsiz (`Loose`) taramayı ayırır; eski istemci göndermezse kartonetli sayılır.

## Saklama ve inceleme

Dosya: `DataDirectory/ocr-diagnostics/YYYY-MM-DD.jsonl`. Docker'da `/data/ocr-diagnostics/` mevcut `app-data` volume'undadır; normal container yeniden oluşturma sonrasında kalır. Lokal varsayılan backend `App_Data/ocr-diagnostics/` dizinidir. Web/public storage altında sunulmaz, mobil istemciye genel kayıt okuma yetkisi verilmez. Unix dizin/dosyaları uygulama kullanıcısıyla sınırlıdır.

Günlük en fazla yaklaşık 10 MiB yazılır (son kayıt boyutu kadar aşabilir). Daha fazlası o gün kaydedilmez. Sonraki kayıt yazımında son değiştirilme zamanı 30 günden eski dosyalar temizlenir. **Yeni kayıt gelmeyen ortamda zamanlanmış silme yoktur**; üretimde ayrıca retention işi gerekir. Tek uygulama süreci içindeki yazmalar sıraya alınır; çoklu replika için merkezi log altyapısına geçilmelidir.

Kısa sonuç ayrıca backend loguna `OCR diagnostic <UUID>` olarak yazılır. Fotoğraf/OCR metni konsola da yazılmaz. İşletim sistemi/Docker yetkisi olan geliştirici şu komutlarla inceleyebilir:

```sh
docker compose logs --since 30m app | rg 'OCR diagnostic'
docker compose exec -T app ls /data/ocr-diagnostics
# Listede bulunan günün adını kullan; UTC tarihi esas alınır.
docker compose exec -T app cat /data/ocr-diagnostics/YYYY-MM-DD.jsonl
```

Kaydın olmaması tek başına OCR'ın çalışmadığı anlamına gelmez. İstemci gönderimi, kota ve depolama uyarısı da kontrol edilmelidir. Kaynak fotoğraf ve OCR kelimeleri logda olmadığından yanlış okunan kelimeyi yalnız bu kayıttan yeniden oluşturmak mümkün değildir.

## Örneklerle test oturumu

1. Kullanıcının verdiği test fotoğrafı için beklenen model/ürün kodunu not et; kişisel görselleri Git'e ekleme.
2. Gemini iznini kapalı tut ve gerçek analiz çağrısı yapma.
3. Mevcut kartonetli tarama ekranından aynı fotoğrafı bir kez çalıştır; zamanını not et.
4. Deneme UUID'si ve UTC zamanıyla kayıtları eşleştir. notext/nomatch/katalog hatası/zaman aşımını ayır.
5. Yanlış kelimeyi araştırmak gerekiyorsa aynı kullanıcı örneğini kontrollü yerel testte incele; normal loglara ham OCR ekleme.
6. Katalogda beklenen gerçek varyantın varlığını salt okunur sorguyla doğrula. Aynı SKU'lu farklı varyantları birleştirme.
7. Her örnekte sonucu ve gerekli düzeltmeyi yaz. Fotoğraf verilmeden gerçek örnek testini tamamlanmış sayma.

Küçük yazı geliştirmesinden sonra `codes=0, models=0, lines>0, outcome=matched` geçerli bir sonuçtur: model satırı güvenli anchor kelimesiyle mevcut `fuzzy` katalog aramasına gitmiştir. Son arama `loose` ise hiçbir kelime net okunmamış, satırların tamamı katalog adlarıyla karşılaştırılmıştır. Bu sonuçlar kesin fiziksel varyant doğrulaması değildir. Piksel ön işleme görüntüleri veya OCR metni loglanmaz.
