# Telefon kullanım geri bildirimleri — web ve native

Bu çalışma katalog verisini, kalıcı varyant kimliklerini, Gemini anahtarını/modelini ve üretim ayarlarını değiştirmez. Yeni migration veya API endpoint'i yoktur.

| Geri bildirim | Uygulama |
| --- | --- |
| İkinci açıya yönlendirme | Kartonetsiz ekranda Ön çapraz ve Alt görünüm kutuları; çekme/yükleme/değiştirme/silme. Bir fotoğraf yeterli, iki açı önerilir. İlk fotoğraftan sonra analiz butonuna otomatik atlama kaldırıldı. |
| Ters yükleme | Kutular yalnız cihazdaki görsel rehberdir. Sunucuya açı etiketi gönderilmez; bütün fotoğraflar mevcut analizden geçer. İlk fotoğrafın alt görünüm olması engellenmez. Üç fotoğraf sınırı korunur. |
| Uzun izin metni | Üç satır + Devamını oku/Daha az göster. Tam metin korunur; genişletme izin kutusunu değiştirmez. |
| Koleksiyon/katalog karışıklığı | Arama zaten genel katalogdadır. Yeni mesaj: Katalogda güvenilir bir eşleşme bulunamadı. AI model adı kesin teşhis değil öneri olarak gösterilir. |
| Jaguar MK1/MK2 | Alt görünüm önerilir; MK1 ve MK2 aynı model sayılmaz. Gerçek AI doğruluğunda iyileşme ölçülmüş değildir. Prompt değiştirilmedi; gerçek Gemini çağrılmadı. |
| Eksik adaylar | Mevcut ILIKE büyük/küçük harfe duyarsızdı. Model karşılaştırmasında boşluk/noktalama ve katalogdaki baştaki model yılı uyumu eklendi. SKU veya benzerlik nedeniyle kayıtlar birleştirilmez. En fazla beş sıralı aday korunur; tüm varyantlara sayfalı katalog aramasıyla ulaşılır. |
| İngilizce footer | Beş yasal bağlantı ve belge başlığı; native yasal bağlantılar. Tercih edilen dil URL'de korunur. |
| Koleksiyon butonları | Kompakt hizalama/padding; en az 44px dokunma alanı. |
| Boş profil sayfalaması | Web profil ve kendi paylaşımlarında gereksiz ileri/geri kaldırıldı. Native Steps zaten aynı kurala sahipti; testle doğrulanır. İkinci sayfada geri dönüş korunur. |
| Kapak değiştir | Telefon boyutunda erişilebilir isimli 44px ikon düğmesi; masaüstü etiketi korunur. Native de ikon düğmesidir. |
| Taslak uyarıları | Son kullanıcı belgelerindeki taslak banner'ı kaldırıldı. Admin legalReviewed ayarı ve yayın/gizlilik kapıları değiştirilmedi. Eksik şirket bilgileri uydurulmaz. Hukuki inceleme ayrıca gerekir. |
| Mobil admin | Dengeli kompakt araç kartları, ikonlar ve görünen ada göre arama. Mevcut rol ve permission filtreleri korunur. |
| Benzer katalog kayıtları | Her satırda mevcut VehicleImage öncelikleriyle küçük fotoğraf; tıklanınca onaylı ve mevcut yerel katalog fotoğraflarının galerisi. Kaynak URL'lerinden yeni görsel indirilmez. Web galeri modalı cam yüzeylerin stacking context'inden bağımsız portal kullanır. Native aynı galeri bileşenini araç detayında da kullanır. |

## Doğrulama

- Web: `mobile-feedback.spec.js`, ilgili fotoğraf bildirimi/profil/dil testleri; OCR worker ve API yanıtları sentetiktir. Google'a fotoğraf gönderilmez.
- Native: `mobile-feedback.test.tsx`, `flows`, `screens`, `localization`, `missing`; TypeScript ve iki platform JS export'u.
- Backend: `MobileFeedbackTests` ve mevcut Matcher senaryoları. Entegrasyon yalnız `hotmigrator_test`; normal uygulama veritabanı kullanılmaz.
- İlgili 11 backend senaryosu yalnız yerel `hotmigrator_test` bağlantısıyla doğrulandı. Tam entegrasyon ayrıca GitHub Actions'ın boş PostgreSQL servisinde çalıştırılır. Test sunucusu kaynak HTML dosyalarını kendi geçici web köküne kopyalar; önceki yerel Vite çıktısına bağımlı değildir. Sentetik katalog TH/STH senaryolarını içerir; Türkçe mesaj bekleyen testler `Accept-Language` belirtir. `backend.yml` isteğe bağlı `test_filter` alır; normal CI kapsamı değişmez.
- Kullanıcının isteğiyle `ci.yml all=true native=true` üzerinden web/backend ve yeniden kullanılabilir mobil workflow çalıştırılır. Mobil `api_url` girdisi yalnız derleme ayarıdır; repo/production ayarını değiştirmeden test backend'i seçilebilir. `mobile.yml` varsayılan dalda kayıtlı olmasa da genel CI üzerinden çağrılabilir.
- Gerçek iPhone Safari, kamera donanımı, VoiceOver/TalkBack ve gerçek Gemini doğruluğu doğrulanmış sayılmaz. iOS deneme çıktısı simülatör içindir; mağaza/cihaz IPA yayını değildir.
