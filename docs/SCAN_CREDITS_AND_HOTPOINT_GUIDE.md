# Tarama hakkı ve Hot Point

Genel bakış: [MONETIZATION_GUIDELINE](MONETIZATION_GUIDELINE.md).

## Kavramlar

| Kavram | Anlamı |
|---|---|
| Genel limit | Standart üyenin hesap ömründe bir kez aldığı tarama hakkı. Başlangıç 5, ayarlanabilir |
| Kişisel limit | Bir üye için genel limitin yerine geçer. Boşsa genel limit uygulanır |
| Ek hak | Tek seferlik eklenen, bitene kadar kalan taramalar |
| Kullanılan | Başarısızlar iade edildikten sonra standart limitten harcanan |
| Hot Point | Onaylanan fotoğraflardan kazanılan puan |

Limit günlük veya aylık yenilenmez; bu yüzden sıfırlanma zamanı yoktur. Pro üye ve yöneticinin hakkı sınırsızdır.

## Kurallar

1. Harcama sırası: standart hak, ek hak, sonra üye kabul ettiyse tarama başına 1 Hot Point.
2. Hak, Gemini çağrısından **önce** ayrılır; çağrı sırasında veritabanı işlemi açık tutulmaz. Hata, zaman aşımı veya iptalde aynı türden hak geri verilir. Yeniden başlatma yüzünden yarım kalan taramanın hakkı da iade edilir.
3. Saklı sonuç hak kullanmaz. Başarısız çağrı kendiliğinden tekrarlanmaz.
4. Aynı kullanıcının işlemleri veritabanı kilidiyle sıraya girer; bakiye iki kez harcanamaz ve eksiye düşemez.
5. Her işlemin tekrar anahtarı vardır; yinelenen istek ikinci kez işlemez.

## Yönetim

Admin Paneli → **Kullanıcılar ve planlar** → üye → **Haklar ve puanlar**. Görmek `UsersRead`, değiştirmek `CreditsManage` ister.

- **Hak veya puan ekle, düş, düzelt.** Açıklama zorunludur. Üyeye bildirim gider.
- **Kişisel limit koy veya kaldır.** Yalnız o üyeyi etkiler.
- **Geçmiş.** Yönetici işlemleri, taramalar, iadeler, fotoğraf puanları ve dönüşümler tek listede görünür.

Örnek: 5 hakkı olan üyeye 10 ek hak vermek, limitini 20 yapmak ve 500 Hot Point yüklemek birbirinden bağımsız üç işlemdir.

Admin Paneli → **Tarama hakkı ve Hot Point**: genel limit ve dönüşüm oranı. Genel limiti değiştirmek kişisel limiti olmayan herkesi etkiler ve onay ister. Limit düşürülürse kullanılmış taramalar geri alınmaz, kalan sıfırın altına inmez.

## Hot Point dönüşümü

Oran (1 tarama için kaç puan) boş başlar ve dönüşüm kapalıdır. Yönetici oranı girince üye Fiyatlandırma ekranında puanını ek hakka çevirebilir. Puan düşme ve hak ekleme tek işlemdir. Var olan "tarama başına 1 Hot Point" kuralı değişmedi. Oran 1'den büyük olursa dönüştürmek üyeye doğrudan harcamaktan pahalıya gelir; oranı belirlerken bunu düşünün.

## Veri

`balance_entries` yalnız ekleme alan hareket kaydıdır: tür, miktar, önceki ve yeni bakiye, açıklama, başvuru, yapan, zaman, tekrar anahtarı. Satırlar düzeltilmez; hata ters işlemle giderilir. Eski puan kazançları `photo_rewards`, puanla taramalar `ai_point_spends` tablosunda kalır ve toplamda sayılır; taşınmadılar, bu yüzden bakiyeler değişmedi. Hesap silinince hareketler de silinir.

Türler: `AdminGrant`, `AdminDeduction`, `AdminAdjustment`, `ScanConsumption`, `ScanRefund`, `HotPointConversion`. `RewardedAdReward`, `PromotionReward` ve `Expiration` ayrılmıştır, henüz kullanılmaz.
