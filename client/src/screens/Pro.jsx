import React, { useEffect, useState } from "react";
import { Check, Crown, Sparkles } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request } from "../lib";
import { useSite } from "../site";
import { trackOnce } from "../analytics";
import "../community.css";
import "../membership.css";

const lira = (v) =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2,
  }).format(v);
const day = (v) => new Date(v).toLocaleDateString("tr-TR");
const sources = {
  iyzico: "Web aboneliği",
  apple: "App Store aboneliği",
  google: "Google Play aboneliği",
  admin: "Yönetici tarafından açıldı",
};

// How many lifetime AI scans a Standard member has left; nothing for Pro.
export function AiRights({ link = true }) {
  const { membership: m } = useApp();
  if (typeof m?.aiLeft !== "number") return null;
  return (
    <p className="ai-rights">
      <span>
        Kalan yapay zekâ tarama hakkın:{" "}
        <strong>
          {m.aiLeft}/{m.aiLimit}
        </strong>
        {m.hotPoints > 0 && ` · ${m.hotPoints} Hot Point (tarama başına 1)`}
      </span>
      {link && <a href="#pro">Pro'ya yükselt</a>}
    </p>
  );
}

// Turns Hot Points into bonus scans. Nothing is shown until an administrator has set the rate.
export function ConvertPoints() {
  const { membership: m, act, busy } = useApp();
  const [scans, setScans] = useState(1);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const rate = m?.pointsPerScan;
  const most = rate ? Math.min(100, Math.floor(m.hotPoints / rate)) : 0;
  if (!rate) return null;
  if (most < 1)
    return (
      <p className="muted">
        {rate} Hot Point ile 1 tarama hakkı alabilirsin. Şu an {m.hotPoints}{" "}
        puanın var.
      </p>
    );
  return (
    <form
      className="community-form"
      onSubmit={async (e) => {
        e.preventDefault();
        // The key makes a repeated tap or a lost answer count once.
        if (
          await act(
            () => request("/hot-points/convert", { scans, key }),
            `${scans} tarama hakkı eklendi.`,
          )
        ) {
          setKey(crypto.randomUUID());
          setScans(1);
        }
      }}
    >
      <label>
        Hot Point ile tarama hakkı al ({rate} puan = 1 hak)
        <input
          type="number"
          min={1}
          max={most}
          required
          value={scans}
          onChange={(e) => {
            setScans(Number(e.target.value));
            setKey(crypto.randomUUID());
          }}
        />
      </label>
      <button disabled={busy}>{scans * rate} Hot Point kullan</button>
    </form>
  );
}

// Shown wherever a Standard member needs what only Pro offers.
export function ProOffer({ title, text }) {
  return (
    <section className="panel pro-offer" aria-label="Pro teklifi" role="status">
      <h3>{title}</h3>
      <p>{text}</p>
      <a className="button primary" href="#pro">
        <Crown size={18} aria-hidden="true" />
        Pro'ya yükselt
      </a>
    </section>
  );
}
export const NotRead = () => (
  <ProOffer
    title="Maalesef fotoğraf çözümlenemedi"
    text="Yapay zekâ destekli arama, yazısı okunamayan araçları gövdesinden, renginden ve jantından arar. Ücretsiz haklarını kullandın ve Hot Point'in yok. Onaylanan her fotoğraf katkın bir tarama daha kazandırır; Pro ile sınırsız tarayabilirsin."
  />
);

const standard = (limit) => [
  ["Koleksiyonuna sınırsız araç ekle"],
  ["Kartonet ve taban yazısını sınırsız oku", "Okuma kendi cihazında yapılır."],
  ["Katalog, listeler, istatistikler ve topluluk"],
  [
    limit === null
      ? "Sınırlı sayıda yapay zekâ taraması"
      : `Toplam ${limit} yapay zekâ taraması`,
    "Hak bir kez verilir. Bitince her tarama 1 Hot Point."],
];
const pro = [
  ["Sınırsız yapay zekâ taraması", "Yazısı okunamayan araçlar da aranır."],
  [
    "Telefonun ana ekranından hızlı tarama",
    "iPhone ve Android widget'ı: kartonetli ve kartonetsiz.",
  ],
  ["Reklamsız kullanım"],
  ["Standart plandaki her şey", "Sınırsız araç dahil."],
];
const Features = ({ items }) => (
  <ul>
    {items.map(([title, note]) => (
      <li key={title}>
        <Check size={18} aria-hidden="true" />
        <span>
          {title}
          {note && <small>{note}</small>}
        </span>
      </li>
    ))}
  </ul>
);

export default function Pro() {
  const { session, membership, revision } = useApp();
  const signedIn = session.authenticated;
  const pricing = useResource("/pricing", revision);
  const [buying, setBuying] = useState(false);
  const { scanLimit } = useSite();
  const isPro = membership?.plan === "Pro";
  const returned = new URLSearchParams(location.hash.split("?")[1]).get(
    "odeme",
  );
  const upgraded = returned === "tamam" && isPro;
  useEffect(() => {
    if (upgraded) trackOnce("premium_subscription_started");
  }, [upgraded]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Fiyatlandırma</h1>
          <p>İki planda da koleksiyonuna sınırsız araç ekleyebilirsin.</p>
        </div>
      </div>
      {returned === "tamam" && isPro && (
        <p className="panel" role="status">
          <strong>Ödemen alındı, Pro planın açıldı.</strong>
        </p>
      )}
      {returned === "bekliyor" && !isPro && (
        <p className="warning" role="status">
          Ödemen henüz doğrulanmadı. Kartından çekim yapıldıysa Pro planın bir
          saat içinde kendiliğinden açılır; yeniden ödeme yapma.
        </p>
      )}
      {isPro && <MyPro membership={membership} />}
      <Resource state={pricing}>
        {(p) => (
          <div className="plans">
            <section className="panel plan" aria-labelledby="plan-standard">
              <header>
                <h2 id="plan-standard">Standart</h2>
                {signedIn && membership && !isPro && (
                  <span className="plan-badge">Şu anki planın</span>
                )}
              </header>
              <div className="plan-price">
                <strong>Ücretsiz</strong>
              </div>
              <Features items={standard(membership?.scans?.limit ?? scanLimit)} />
              {!isPro && <AiRights link={false} />}
              {!isPro && <ConvertPoints />}
            </section>
            <section className="panel plan pro" aria-labelledby="plan-pro">
              <header>
                <h2 id="plan-pro">Pro</h2>
                {isPro ? (
                  <span className="plan-badge pro">Şu anki planın</span>
                ) : (
                  p.percent > 0 && (
                    <span className="plan-badge pro">%{p.percent} indirim</span>
                  )
                )}
              </header>
              <div className="plan-price">
                <strong>{lira(p.amount)}</strong> / yıl
                {p.percent > 0 && (
                  <p>
                    {p.showOldPrice ? (
                      <>
                        <span className="sr-only">Önceki fiyat</span>
                        <del>{lira(p.listAmount)}</del>
                      </>
                    ) : (
                      <span>
                        Lansman indirimi. Lansman sonrası {lira(p.listAmount)}.
                      </span>
                    )}
                  </p>
                )}
              </div>
              <Features items={pro} />
              {!isPro &&
                (!signedIn ? (
                  <a className="button primary" href="/auth/google">
                    Giriş yap ve Pro'ya yükselt
                  </a>
                ) : membership?.stores?.web ? (
                  <button className="primary" onClick={() => setBuying(true)}>
                    <Crown size={18} aria-hidden="true" />
                    Pro'ya yükselt
                  </button>
                ) : (
                  <>
                    <button className="primary" disabled>
                      <Crown size={18} aria-hidden="true" />
                      Pro'ya yükselt
                    </button>
                    <p role="status">
                      Ödeme henüz açılmadı. Açıldığında buradan Pro'ya
                      geçebileceksin.
                    </p>
                  </>
                ))}
            </section>
          </div>
        )}
      </Resource>
      {session.aiTrial && (
        <p className="muted">
          <Sparkles size={16} aria-hidden="true" /> Yapay zekâ taraması deneme
          aşamasında. Yoğun saatlerde Google'ın ücretsiz kullanım sınırı
          dolabilir; bu durumda tarama kısa süre bekletilir ve hakkından düşmez.
        </p>
      )}
      <p className="muted plan-terms">
        Üyelik bir yıllıktır.{" "}
        {pricing.data?.termsUrl && (
          <a href={pricing.data.termsUrl} target="_blank" rel="noreferrer">
            Satış sözleşmesi ve ön bilgilendirme
          </a>
        )}{" "}
        {pricing.data?.privacyUrl && (
          <a href={pricing.data.privacyUrl} target="_blank" rel="noreferrer">
            Gizlilik politikası
          </a>
        )}
      </p>
      {buying && (
        <Checkout pricing={pricing.data} close={() => setBuying(false)} />
      )}
    </>
  );
}

function MyPro({ membership: m }) {
  const { act, busy } = useApp();
  const s = m.subscription;
  const renew = (autoRenew) =>
    act(
      () => request("/membership/renewal", { autoRenew }, "PUT"),
      autoRenew ? "Otomatik yenileme açıldı." : "Otomatik yenileme kapatıldı.",
    );
  return (
    <section className="panel" aria-labelledby="my-pro">
      <h2 id="my-pro">Pro üyeliğin açık</h2>
      <p>
        {s ? sources[s.source] : "Yönetici hesapları her zaman Pro'dur."}
        {s?.paid_until && ` · ${day(s.paid_until)} tarihine kadar`}
        {s?.test && " · Deneme ödemesi"}
      </p>
      {s?.source === "iyzico" &&
        (s.auto_renew ? (
          <>
            <p>
              Otomatik yenileme açık. Üyeliğin bu tarihte yenilenir ve kartından
              o günkü yıllık ücret çekilir. 14 gün önce haber veririz.
            </p>
            <button disabled={busy} onClick={() => renew(false)}>
              Otomatik yenilemeyi kapat
            </button>
          </>
        ) : (
          <>
            <p>
              Otomatik yenileme kapalı; üyeliğin bu tarihte biter. Pro
              özelliklerin kesilmesin istiyorsan açık tutmanı öneririz.
              İstediğin zaman kapatabilirsin.
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => renew(true)}
            >
              Otomatik yenilemeyi aç (önerilir)
            </button>
          </>
        ))}
      {(s?.source === "apple" || s?.source === "google") && (
        <p>
          Yenilemeyi telefonundaki{" "}
          {s.source === "apple" ? "App Store" : "Google Play"} abonelik
          ayarlarından yönetebilirsin. Pro özelliklerin kesilmemesi için
          otomatik yenilemeyi açık tutmanı öneririz.
        </p>
      )}
    </section>
  );
}

function Checkout({ pricing, close }) {
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  return (
    <Modal title="Pro'ya yükselt" close={close}>
      <form
        className="community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          setSending(true);
          setError("");
          try {
            const { url } = await request("/membership/checkout", {
              ...f,
              acceptTerms: f.acceptTerms === "on",
            });
            location.assign(url);
          } catch (err) {
            setError(err.message);
            setSending(false);
          }
        }}
      >
        <p>
          Yıllık {lira(pricing.amount)}. Fatura ve ödeme için iyzico bu
          bilgileri ister; HotCollect saklamaz. Kart bilgini bir sonraki sayfada
          iyzico'nun formuna yazarsın.
        </p>
        {[
          ["name", "Ad", "given-name", 60],
          ["surname", "Soyad", "family-name", 60],
          ["phone", "Cep telefonu", "tel", 20, "tel"],
          ["identityNumber", "T.C. kimlik numarası", "off", 11, "numeric"],
          ["address", "Fatura adresi", "street-address", 300],
          ["city", "Şehir", "address-level1", 60],
          ["zipCode", "Posta kodu (isteğe bağlı)", "postal-code", 5, "numeric"],
        ].map(([name, label, auto, max, mode]) => (
          <label key={name}>
            {label}
            <input
              name={name}
              autoComplete={auto}
              maxLength={max}
              inputMode={mode}
              required={name !== "zipCode"}
            />
          </label>
        ))}
        <label className="community-check">
          <input type="checkbox" name="acceptTerms" required />
          <span>
            <a href={pricing.termsUrl} target="_blank" rel="noreferrer">
              Satış sözleşmesini ve ön bilgilendirme formunu
            </a>{" "}
            okudum, onaylıyorum.
          </span>
        </label>
        <p className="muted">
          Bu ödeme bir yıllık üyelik içindir. Otomatik yenilemeyi ödemeden sonra
          açabilirsin.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={sending}>
          {sending ? "Ödeme sayfası açılıyor…" : "Ödemeye geç"}
        </button>
      </form>
    </Modal>
  );
}
