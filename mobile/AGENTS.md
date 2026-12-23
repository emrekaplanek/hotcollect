# Mobil yönergeler

- Önce kökteki [AGENTS](../AGENTS.md), sonra [MOBILE_ARCHITECTURE](../docs/MOBILE_ARCHITECTURE.md). Özellik ekleyince veya web değişince [MOBILE_PARITY](../docs/MOBILE_PARITY.md) satırını güncelleyin. Yalnız çalışan uygulamada denenen satır `Verified` olur.
- Expo SDK 55, Xcode 26.3 nedeniyle sabittir. Paketleri `npx expo install` ile ekleyin. `ios/` ve `android/` üretilir; elle değiştirmeyin, ayarı `app.config.ts` içine yazın.
- `src/app` rotalar, `src/screens` ekran parçaları, `src/ui` ortak bileşen ve tema, `src/lib` API/oturum/kurallar. Renk ve ölçü yalnız `ui/theme.ts`.
- Bütün istekler `lib/api.ts` üzerinden gider. Yalnız GET yeniden denenir. Yazmalar `act` kilidinden geçer. İş kuralını ve yetkiyi backend uygular, menü gizlemek yetki değildir.
- Kimlik her zaman `variant_id`. Null, eksik ve boş değeri ayrı tutun; SKU veya adla birleştirmeyin.
- Kartonetli tarama: OCR cihazda, kataloğa yalnız isim/kod adayı gider. Fotoğraf yalnız izinle ve fotoğraf başına en çok bir Gemini denemesiyle gider. `lib/card-text.ts` kuralları `client/src/ocr/cardText.js` ile aynı kalmalı.
- iOS'ta bir Modal kapanırken diğeri açılamaz: `later()` kullanın veya Modal'ı diğerinin içine yerleştirin.
- Token yalnız SecureStore'da. Token, fotoğraf, OCR metni ve kişisel veri loglamayın.
- Testler: `npm run typecheck`, `npm test`. Gerçek veritabanına test kaydı yazmayın.
