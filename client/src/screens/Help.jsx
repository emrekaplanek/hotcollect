import React from "react";
import GettingStarted from "./GettingStarted";
export default function Help() {
  return (
    <>
      <div className="page-heading">
        <h1>Yardım ve Gizlilik</h1>
      </div>
      <GettingStarted force />
      <section className="panel">
        <h2>Fotoğrafla arama</h2>
        <p>
          Kartonetli aramada yazı ve ürün kodu önce tarayıcında okunur.
          Kartonetsiz aramada gövde, renk ve jant ayrıntıları kullanılır.
          Aydınlık ortamda, yansımayı azaltarak çekim yap. Sonuçları katalog
          bilgileriyle kontrol ederek doğru aracı sen seçersin.
        </p>
        <p>
          Yapay zekâ sonuçları tahmindir. Kamera açılmazsa galeriden fotoğraf
          seçebilir veya katalogda arayabilirsin.
        </p>
      </section>
      <section className="panel">
        <h2>Hot Point nasıl kazanılır?</h2>
        <p>
          Bir araç için ilk onaylanan fotoğraf katkın 1 Hot Point kazandırır.
          Aynı araç veya aynı görsel tekrar puan kazandırmaz. Puan, katalog
          katkını gösterir; uygulamada ödeme veya harcama işlevi yoktur.
        </p>
        <a href="#profile">Puan ve katkı geçmişimi gör →</a>
      </section>
      <section className="panel">
        <h2>Fotoğrafların ve verilerin</h2>
        <p>
          Kişisel fotoğrafların, notların ve alış bilgilerin hesabına özeldir.
          Koleksiyonun ve listelerin yalnız sen paylaşmayı açarsan görünür.
          Görsel analiz için Google Gemini’ye gönderim ayrı onay ister.
          Katalogda fotoğraf yayımlamak için ayrıca paylaşım izni ve yönetici
          onayı gerekir.
        </p>
        <p>
          Ayarlarım → Fotoğraflarım üzerinden fotoğrafını silebilir ve paylaşım
          iznini geri çekebilirsin. Bu işlem katalog aracını veya koleksiyon
          kayıtlarını silmez. Kazanılmış puan ve işlem kayıtları korunur.
        </p>
        <p>
          Hesabını Ayarlarım → Hesap ve veri bölümündeki Hesabımı Sil düğmesiyle
          silebilirsin; mobil uygulamada da aynı düğme vardır. Koleksiyonun,
          listelerin, fotoğrafların ve topluluk metinlerin hemen ve kalıcı
          olarak silinir. Denetim kayıtları kimliğin kaldırılarak saklanır.
        </p>
        <p>
          Bu sayfa mevcut uygulama davranışını açıklar; hukuken onaylanmış
          kullanım sözleşmesi değildir.
        </p>
      </section>
      <section className="panel">
        <h2>Destek ve kullanım bilgisi</h2>
        <p>
          Bir sorun bildirirken hangi ekranda olduğunu, beklediğin sonucu ve
          hata metnini belirt. Fotoğraf, hesap bilgisi veya kişisel notlarını
          herkese açık sorun kaydına ekleme.
        </p>
        <a
          className="button"
          href="https://github.com/emrekaplanek/hotcollect/issues"
          target="_blank"
          rel="noreferrer"
        >
          Teknik sorun bildir
        </a>
        <p>
          HotCollect bağımsız bir koleksiyon uygulamasıdır. Katalog görselleri
          ve markalar ilgili hak sahiplerine aittir.
        </p>
      </section>
    </>
  );
}
