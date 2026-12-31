import React from "react";
import { useSite } from "../site";
import { CookieChoices } from "../CookieConsent";

// The texts describe what the application really does (docs/PRIVACY.md). Who runs it, where and how to reach them
// comes from the admin panel; whatever is still missing is shown as missing, never invented.
const P = ({ children }) => <p>{children}</p>;
const List = ({ items }) => (
  <ul>
    {items.map((x, i) => (
      <li key={i}>{x}</li>
    ))}
  </ul>
);

function owner(site) {
  const blank = (name) => `[${name} henüz girilmedi]`;
  return {
    brand: site.brand || "HotCollect",
    company: site.company || blank("Şirket unvanı"),
    address: site.address || blank("Adres"),
    email: site.email || blank("İletişim e-postası"),
    domain: site.domain || location.hostname,
  };
}
const Contact = ({ o }) => (
  <section>
    <h2>İletişim</h2>
    <P>
      {o.company}
      <br />
      {o.address}
      <br />
      {o.email}
    </P>
  </section>
);

function Privacy({ o }) {
  return (
    <>
      <section>
        <h2>Biz kimiz?</h2>
        <P>
          {o.brand}, {o.domain} adresinde ve mobil uygulamalarda sunulan, model
          araç koleksiyoncuları için bağımsız bir uygulamadır. Hizmeti{" "}
          {o.company} işletir.
        </P>
      </section>
      <section>
        <h2>Hangi bilgileri tutuyoruz?</h2>
        <List
          items={[
            "Hesap: Google veya Apple hesap kimliğin, adın, varsa profil fotoğrafının adresi ve Google'ın doğruladığı e-posta. Şifreni hiç görmeyiz.",
            "Koleksiyonun: araçların, kopyaların, notların, alış bilgilerin ve listelerin. Sen paylaşmadıkça yalnız sana görünür.",
            "Fotoğraflar: kendi araç fotoğrafların, katalog katkıların, topluluk fotoğrafların ve eksik araç bildirimlerin. Konum ve çekim bilgisi yüklemede silinir.",
            "Taramalar: yapay zekâya gönderdiğin fotoğraf ve sonucu.",
            "Tarama hakkı ve Hot Point hareketleri: ne zaman, neden eklendiği veya düştüğü.",
            "Oturum: giriş ve son kullanım zamanı ile kısa cihaz adı. Oturum kaydında IP adresi tutulmaz.",
            "Kullanım: uygulamayı açtığın günler ve cihazında yaptığın tarama sayısı.",
            "Üyelik: planın, ödeme sağlayıcısının abonelik numarası, tutar ve bitiş tarihi. Kart bilgin bize gelmez.",
          ]}
        />
      </section>
      <section>
        <h2>Fotoğraflar ve yapay zekâ</h2>
        <P>
          Kartonet ve taban yazısı önce cihazında okunur. Yapay zekâ taramasını
          onaylarsan fotoğraf Google Gemini'ye gönderilir. Bu fotoğraflar 30 gün
          saklanır, kötüye kullanımı önlemek için yetkili yöneticiler
          inceleyebilir ve sonra silinir. Açık bir doğrulama talebine bağlı
          tarama, talep sonuçlanana kadar kalır.
        </P>
        <P>
          Google'ın ücretsiz hizmeti kullanıldığında Google fotoğrafları kendi
          ürünlerini geliştirmek için kullanabilir. Bu durum tarama ekranındaki
          izin metninde ayrıca yazar.
        </P>
      </section>
      <section>
        <h2>Kimlerle paylaşılır?</h2>
        <List
          items={[
            "Google ve Apple ile giriş: kimliğini doğrulamak için.",
            "Google Gemini: yalnız onayladığın taramalar ile yöneticinin değerlendirdiği eksik araç bildirimlerinin fotoğrafları.",
            "iyzico, App Store ve Google Play: Pro üyelik ödemesi için. iyzico'nun istediği ad, telefon, kimlik numarası ve adres yalnız iletilir, bizde saklanmaz.",
            "Google AdSense (web) ve Google AdMob (mobil): reklamlar açıksa ve izin verdiysen. Reklamlar kişiselleştirilmez; Google yine de IP adresi ve cihaz bilgisi alır.",
            "Google Analytics: açıksa ve izin verdiysen, hangi ekranların kullanıldığı. Ad, e-posta, arama metni ve fotoğraf gönderilmez.",
            "Firebase: şu anda web sitesinde ve uygulamalarda çalışmıyor. Açılırsa bu metin önce güncellenir.",
          ]}
        />
        <P>
          Google hizmetleri verileri Türkiye dışındaki sunucularda işleyebilir.
        </P>
      </section>
      <section>
        <h2>Ne kadar saklanır, nasıl silinir?</h2>
        <P>
          Hesabını Ayarlarım → Hesap ve veri bölümünden kendin silebilirsin.
          Koleksiyonun, listelerin, fotoğrafların, taramaların, puan ve hak
          kayıtların hemen ve kalıcı olarak silinir. Denetim kayıtları kimliğin
          kaldırılarak kalır. Kısıtlı bir hesap silinirse, kısıtlamanın
          aşılmaması için yalnız giriş kimliği saklanır. Yedekler bu işlemle
          hemen temizlenmez.
        </P>
        <P>
          Bir oturum 7 gün kullanılmazsa veya 30 günü doldurursa geçersiz olur.
        </P>
      </section>
    </>
  );
}

function Cookies() {
  return (
    <>
      <section>
        <h2>Zorunlu</h2>
        <P>
          Bunlar olmadan giriş yapamaz veya seçimini hatırlayamayız; izin
          gerektirmez.
        </P>
        <List
          items={[
            "hotcollect.session: oturumun. En çok 30 gün.",
            "Giriş sırasında kısa süreli güvenlik çerezleri.",
            "hotcollect.consent: bu sayfadaki tercihin. 180 gün.",
            "Tarayıcı deposunda: yapay zekâ izninin son hâli, kaydettiğin filtreler ve son katalog görünümü.",
          ]}
        />
      </section>
      <section>
        <h2>Analitik</h2>
        <P>
          Google Analytics (_ga ve _ga_ ile başlayan çerezler). Yalnız izin
          verirsen yüklenir; izni geri aldığında çerezleri sileriz.
        </P>
      </section>
      <section>
        <h2>Reklam</h2>
        <P>
          Google AdSense çerezleri. Reklamlar açıksa ve izin verdiysen yüklenir.
          Pro üyelere reklam gösterilmez.
        </P>
      </section>
      <section>
        <h2>Tercih</h2>
        <P>
          Tema, sayfa boyutu ve çekim rehberi seçimin tarayıcı deposunda
          tutulur. İzin vermezsen seçimlerin yalnız o ziyaret boyunca geçerli
          olur.
        </P>
      </section>
      <a className="button" href="/#cookie-preferences">
        Çerez tercihlerimi değiştir
      </a>
    </>
  );
}

function Terms({ o }) {
  return (
    <>
      <section>
        <h2>Hizmet</h2>
        <P>
          {o.brand} koleksiyonunu kaydetmeni, katalogda aramanı ve istersen
          paylaşmanı sağlar. Bağımsız bir uygulamadır; Mattel veya başka bir
          üreticiyle bağlantısı yoktur. Markalar ve katalog görselleri hak
          sahiplerine aittir.
        </P>
      </section>
      <section>
        <h2>Hesabın ve paylaşımların</h2>
        <List
          items={[
            "Hesabından yapılan işlemlerden sen sorumlusun.",
            "Yalnız paylaşma hakkına sahip olduğun fotoğraf ve metinleri yükle.",
            "Topluluk kurallarına aykırı içerik kaldırılabilir, hesap kısıtlanabilir. Karara itiraz edebilirsin.",
          ]}
        />
      </section>
      <section>
        <h2>Yapay zekâ taraması, Hot Point ve haklar</h2>
        <P>
          Tarama sonuçları tahmindir; doğru aracı sen seçersin. Tarama hakları
          ve Hot Point uygulama içi haklardır: parayla alınıp satılamaz,
          başkasına devredilemez ve nakde çevrilemez. Sonuç alınamayan taramanın
          hakkı geri verilir.
        </P>
      </section>
      <section>
        <h2>Pro üyelik</h2>
        <P>
          Fiyat, süre ve yenileme koşulları{" "}
          <a href="/#pro">Fiyatlandırma sayfasında</a> ve satış sözleşmesinde
          yazar.
        </P>
      </section>
    </>
  );
}

function Kvkk({ o }) {
  return (
    <>
      <section>
        <h2>Veri sorumlusu</h2>
        <P>
          6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında veri
          sorumlusu {o.company}.
        </P>
      </section>
      <section>
        <h2>İşlenen veriler ve amaçları</h2>
        <List
          items={[
            "Kimlik ve iletişim (ad, doğrulanmış e-posta, giriş kimliği): hesabını açmak ve korumak.",
            "Koleksiyon ve içerik verileri: hizmeti sunmak.",
            "Görsel veriler (yüklediğin fotoğraflar): aracı tanımak, onaylarsan katalogda yayımlamak.",
            "İşlem güvenliği (oturum, denetim kayıtları): kötüye kullanımı önlemek.",
            "Müşteri işlem (üyelik ve ödeme kaydı): Pro üyeliğini yürütmek.",
            "Kullanım verileri: izin verirsen ürünü geliştirmek ve reklam göstermek.",
          ]}
        />
      </section>
      <section>
        <h2>Toplama yöntemi ve hukuki sebep</h2>
        <P>
          Veriler web sitesi ve mobil uygulama üzerinden elektronik ortamda
          toplanır. Hesap, koleksiyon ve üyelik verileri sözleşmenin kurulması
          ve ifası; güvenlik kayıtları meşru menfaat; yapay zekâ taraması,
          analitik ve reklam ise açık rıza sebebine dayanır. Bu eşleştirme
          yayından önce hukukçu tarafından doğrulanmalıdır.
        </P>
      </section>
      <section>
        <h2>Aktarım</h2>
        <P>
          Alıcılar ve aktarım amaçları{" "}
          <a href="/#privacy">Gizlilik politikasında</a> tek tek yazar. Google
          ve Apple hizmetlerinde veriler yurt dışına aktarılabilir.
        </P>
      </section>
      <section>
        <h2>Hakların</h2>
        <P>
          Kanunun 11. maddesine göre verilerinin işlenip işlenmediğini öğrenme,
          bilgi isteme, düzeltilmesini veya silinmesini isteme, aktarıldığı
          kişileri bilme, otomatik analiz sonucuna itiraz etme ve zararının
          giderilmesini isteme hakkın var. Başvurunu {o.email} adresine
          gönderebilirsin.
        </P>
      </section>
    </>
  );
}

const PAGES = {
  privacy: ["Gizlilik politikası", Privacy],
  cookies: ["Çerez politikası", Cookies],
  terms: ["Kullanım koşulları", Terms],
  kvkk: ["KVKK aydınlatma metni", Kvkk],
  "cookie-preferences": ["Çerez tercihleri", null],
};
export const LEGAL = Object.keys(PAGES);

export function LegalLinks() {
  return LEGAL.map((id) => (
    <a key={id} href={"/#" + id}>
      {PAGES[id][0]}
    </a>
  ));
}

export default function Legal({ page, notify }) {
  const { site } = useSite();
  const [title, Text] = PAGES[page];
  const o = owner(site);
  return (
    <article className="legal">
      <div className="page-heading">
        <h1>{title}</h1>
      </div>
      {Text ? (
        <>
          {!site.legalReviewed && (
            <p className="warning" role="note">
              Bu metin taslaktır. Yayından önce şirket bilgileri tamamlanmalı ve
              yetkili bir hukukçu tarafından incelenmelidir.
            </p>
          )}
          <Text o={o} />
          {page !== "cookies" && <Contact o={o} />}
        </>
      ) : (
        <section className="panel">
          <p>
            Tercihini istediğin zaman değiştirebilirsin. Zorunlu çerezler
            kapatılamaz. Ayrıntılar <a href="/#cookies">Çerez politikasında</a>.
          </p>
          <CookieChoices
            saved={() => notify("Çerez tercihlerin kaydedildi.")}
          />
        </section>
      )}
    </article>
  );
}
