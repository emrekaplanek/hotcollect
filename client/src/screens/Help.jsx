import React from "react";
import GettingStarted from "./GettingStarted";
import { ReportProblem } from "./Problems";
import { useSite } from "../site";
import { LegalLinks } from "./Legal";
export default function Help() {
  const { scanLimit } = useSite();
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
          Kartonetsiz aramada önce taban yazısı okunur; yetmezse yapay zekâ
          gövde, renk ve jant ayrıntılarına bakar.
          Aydınlık ortamda, yansımayı azaltarak çekim yap. Sonuçları katalog
          bilgileriyle kontrol ederek doğru aracı sen seçersin.
        </p>
        <p>
          Standart planda {scanLimit === null ? "sınırlı sayıda" : `toplam ${scanLimit}`}{" "}
          yapay zekâ taraması vardır, Pro planda sınır yoktur. <a href="#pro">Planları karşılaştır</a>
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
          Aynı araç veya aynı görsel tekrar puan kazandırmaz. Ücretsiz
          yapay zekâ taramaların bitince her tarama için 1 Hot Point
          kullanabilirsin; sonuç alınamazsa puanın geri verilir. Puan parayla
          alınıp satılamaz.
        </p>
        <a href="#profile">Puan ve katkı geçmişimi gör →</a>
      </section>
      <section className="panel">
        <h2>Fotoğrafların ve verilerin</h2>
        <p>
          Kişisel fotoğrafların, notların ve alış bilgilerin hesabına özeldir.
          Koleksiyonun ve listelerin yalnız sen paylaşmayı açarsan görünür.
          Görsel analiz için Google Gemini’ye gönderim ayrı onay ister. Bu
          fotoğraflar 30 gün saklanır, kötüye kullanımı önlemek için yetkili
          yöneticiler inceleyebilir ve sonra silinir. Hepsini Taramalarım
          sayfasında görürsün.
          Katalogda fotoğraf yayımlamak için ayrıca paylaşım izni ve yönetici
          onayı gerekir.
        </p>
        <p>
          Katalogda bulamadığın bir aracı “Koleksiyonda eksik, bildir” ile
          gönderebilirsin. Fotoğraflarını yöneticiler inceler ve gerekirse Google
          Gemini ile değerlendirir; bildirim sonuçlanınca silinir. Yalnız izin
          verdiğin fotoğraflar katalogda yayımlanabilir.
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
          kullanım sözleşmesi değildir. Ayrıntılı metinler:
        </p>
        <p className="legal-links">
          <LegalLinks />
        </p>
      </section>
      <section className="panel">
        <h2>Destek ve kullanım bilgisi</h2>
        <ReportProblem />
        <p>
          HotCollect bağımsız bir koleksiyon uygulamasıdır. Katalog görselleri
          ve markalar ilgili hak sahiplerine aittir.
        </p>
      </section>
    </>
  );
}
