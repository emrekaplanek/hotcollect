# Depo yapısı

Web, backend ve mobil aynı depodadır; bağımlılıkları, testleri, sürümleri ve yayınları ayrıdır.

| Alan | Yer | Araç | Çıktı |
|---|---|---|---|
| Backend | `src/HotCollect.Api`, testler `tests/` | .NET 10, NuGet (`packages.lock.json`) | Ortak Docker imajı |
| Web | `client/` | React, Vite, npm (`client/package-lock.json`) | `wwwroot`, aynı Docker imajının içinde |
| Mobil | `mobile/` | Expo, React Native, npm (`mobile/package-lock.json`) | iOS ve Android uygulaması |
| Veritabanı şeması | `migrations/` | Ek SQL dosyaları, backend içine gömülür | Backend ile yayımlanır |
| API sözleşmesi | `contracts/`, anlatım [API](API.md) | JSON | Backend ve mobil testleri okur |
| CI ve sürüm | `.github/workflows/`, `scripts/` | GitHub Actions, Python | [CI_CD](CI_CD.md), [RELEASES](RELEASES.md) |

## Sınırlar

- `client/` ve `mobile/` birbirinden dosya almaz, ortak npm paketi yoktur. Kökteki `package.json` yalnız kısayoldur, bağımlılık içermez.
- İş kuralları, yetki ve doğrulama yalnız backend'dedir. İstemciler veritabanına veya Gemini'ye bağlanmaz.
- Docker imajına yalnız `client/`, `src/HotCollect.Api/` ve `migrations/` girer. `.dockerignore` mobil kodu ve imzalama dosyalarını dışarıda bırakır, `scripts/check-image.sh` bunu imajın içinde doğrular.
- `mobile/ios` ve `mobile/android` üretilir, commit edilmez.

## Sözleşme değişikliği

`contracts/mobile-<sürüm>.json`, o sürümdeki uygulamanın çağırdığı adresleri ve okuduğu alanları tutar. Son dosya 1.5.0'dır (açık koleksiyon sayfası, arama motoru tercihi ve SEO ayarları).

- API değişikliği ek olmalı: alan ekleyin, var olan alanın adını, türünü veya anlamını değiştirmeyin.
- `MobileContractTests` eski istemcinin sabit gövdelerini yeni backend'e gönderir. Test kırılırsa dosyayı değil backend'i düzeltin.
- Mobil yeni bir adres kullanırsa yeni sürümün dosyasını ekleyin (örneğin `contracts/mobile-1.5.0.json`) ve `mobile/__tests__/contract.test.ts` içindeki yolu güncelleyin. Eski dosyalar kalır.
- Mobil, tanımadığı durum değerini ham metin olarak gösterir ve eksik alanı kapalı sayar. Örnek: eski sunucu `apple` alanını göndermez, düğme gizli kalır.
- En düşük sürüm denetimi yoktur; şu an gereken bir durum bulunmadı.
